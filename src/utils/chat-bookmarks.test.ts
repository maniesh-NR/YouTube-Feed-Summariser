import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatBookmarkedMessageExcerpt,
  toggleChatMessageStar,
  collectBookmarkedMessages,
  countBookmarkedMessages,
  sanitizeBookmarksExportFilename,
  formatBookmarksExportMarkdown,
  buildBookmarksExportPayload,
  serializeBookmarksExportJson,
  parseAndValidateBookmarksExportJson,
  mergeImportedBookmarksIntoThreads,
  formatBookmarksImportSummary
} from './chat-bookmarks';
import {
  branchChatThreadFromMessage,
  normalizeChatHistory,
  type ChatMessage,
  type ChatThread
} from './chat-drawer';

test('formatBookmarkedMessageExcerpt strips markdown and truncates with ellipsis', () => {
  const md = '## Summary\n- **Key point** with `inline_code` and [link](https://example.com)\n> quote line';
  assert.equal(
    formatBookmarkedMessageExcerpt(md, 120),
    'Summary Key point with inline_code and link quote line'
  );
  const longText = 'Alpha beta gamma '.repeat(20);
  const truncated = formatBookmarkedMessageExcerpt(longText, 40);
  assert.ok(truncated.length <= 40);
  assert.ok(truncated.endsWith('…'));
});

test('toggleChatMessageStar toggles immutably and removes starred key when unstarred', () => {
  const initial: ChatMessage[] = [
    { id: 'm1', role: 'user', content: 'First', timestamp: 100 },
    { id: 'm2', role: 'model', content: 'Second', timestamp: 200 }
  ];

  const starredRes = toggleChatMessageStar(initial, 'm2');
  assert.equal(starredRes.found, true);
  assert.equal(starredRes.starred, true);
  assert.equal(starredRes.messages[1].starred, true);
  assert.equal(initial[1].starred, undefined);

  const unstarredRes = toggleChatMessageStar(starredRes.messages, 'm2');
  assert.equal(unstarredRes.found, true);
  assert.equal(unstarredRes.starred, false);
  assert.equal('starred' in unstarredRes.messages[1], false);

  const missingRes = toggleChatMessageStar(initial, 'missing');
  assert.equal(missingRes.found, false);
  assert.equal(missingRes.starred, false);
  assert.equal(missingRes.messages, initial);
});

test('collectBookmarkedMessages filters by scope and query and sorts newest first', () => {
  const threads: ChatThread[] = [
    {
      id: 't1',
      title: 'React Architecture',
      roleId: 'preset_research',
      createdAt: 10,
      updatedAt: 300,
      messages: [
        { id: 'a1', role: 'user', content: 'Explain Solid signals', timestamp: 100, starred: true },
        { id: 'a2', role: 'model', content: 'Not starred reply', timestamp: 150 }
      ]
    },
    {
      id: 't2',
      title: 'Podcast Notes',
      roleId: 'preset_research',
      createdAt: 20,
      updatedAt: 500,
      messages: [
        {
          id: 'b1',
          role: 'model',
          content: '**Key takeaway**: audio caching saves bandwidth',
          timestamp: 400,
          starred: true,
          model: 'gemini-2.5-flash'
        }
      ]
    }
  ];

  const all = collectBookmarkedMessages(threads, { scope: 'all' });
  assert.equal(all.length, 2);
  assert.equal(all[0].msgId, 'b1');
  assert.equal(all[1].msgId, 'a1');
  assert.equal(all[0].model, 'gemini-2.5-flash');
  assert.equal(countBookmarkedMessages(threads, { scope: 'all' }), 2);

  const currentOnly = collectBookmarkedMessages(threads, { scope: 'current', activeThreadId: 't1' });
  assert.equal(currentOnly.length, 1);
  assert.equal(currentOnly[0].msgId, 'a1');
  assert.equal(countBookmarkedMessages(threads, { scope: 'current', activeThreadId: 't1' }), 1);

  const byQuery = collectBookmarkedMessages(threads, { scope: 'all', query: 'bandwidth' });
  assert.equal(byQuery.length, 1);
  assert.equal(byQuery[0].threadId, 't2');

  const byThreadTitle = collectBookmarkedMessages(threads, { scope: 'all', query: 'architecture' });
  assert.equal(byThreadTitle.length, 1);
  assert.equal(byThreadTitle[0].msgId, 'a1');
});

test('normalizeChatHistory and branchChatThreadFromMessage preserve starred flag', () => {
  const normalized = normalizeChatHistory([
    { id: 'u1', role: 'user', content: 'Hello', timestamp: 1000, starred: true },
    { id: 'm1', role: 'model', content: 'Hi', timestamp: 2000, starred: false },
    { id: 'm2', role: 'model', content: 'Note', timestamp: 3000, starred: 'yes' }
  ]);
  assert.equal(normalized[0].starred, true);
  assert.equal('starred' in normalized[1], false);
  assert.equal('starred' in normalized[2], false);

  const parent: ChatThread = {
    id: 'parent',
    title: 'Original',
    roleId: 'preset_research',
    createdAt: 1000,
    updatedAt: 2000,
    messages: normalized
  };
  const branched = branchChatThreadFromMessage(parent, 'm1', { now: 5000 });
  assert.ok(branched);
  assert.equal(branched.newThread.messages[0].starred, true);
  assert.equal('starred' in branched.newThread.messages[1], false);
});

test('formatBookmarksExportMarkdown outputs frontmatter, full content, and handles empty list', () => {
  const entries = [
    {
      threadId: 't1',
      threadTitle: 'Quantum "Notes"',
      msgId: 'm1',
      role: 'model' as const,
      content: 'Full **answer** with `inline_code` and details.',
      excerpt: 'Full answer...',
      timestamp: Date.UTC(2026, 11, 27, 12, 0, 0),
      model: 'gemini-2.5-flash'
    }
  ];

  const md = formatBookmarksExportMarkdown(entries, {
    scope: 'all',
    query: 'quantum',
    exportedAtIso: '2026-12-27T12:30:00.000Z'
  });

  assert.ok(md.startsWith('---\nexport_type: ai_chat_bookmarks\n'));
  assert.ok(md.includes('version: "2.13.0"'));
  assert.ok(md.includes('bookmark_count: 1'));
  assert.ok(md.includes('exported_at: "2026-12-27T12:30:00.000Z"'));
  assert.ok(md.includes('filter_query: "quantum"'));
  assert.ok(md.includes('scope: "all"'));
  assert.ok(md.includes('**Model**: `gemini-2.5-flash`'));
  assert.ok(md.includes('Full **answer** with `inline_code` and details.'));

  const emptyMd = formatBookmarksExportMarkdown([], {
    scope: 'current',
    exportedAtIso: '2026-12-27T12:30:00.000Z'
  });
  assert.ok(emptyMd.includes('bookmark_count: 0'));
  assert.ok(emptyMd.includes('No bookmarked messages match this export.'));
});

test('buildBookmarksExportPayload, serializeBookmarksExportJson, and sanitizeBookmarksExportFilename', () => {
  assert.equal(sanitizeBookmarksExportFilename('md', 'all'), 'ai-chat-bookmarks.md');
  assert.equal(sanitizeBookmarksExportFilename('json', 'all'), 'ai-chat-bookmarks.json');
  assert.equal(sanitizeBookmarksExportFilename('md', 'current'), 'ai-chat-bookmarks-thread.md');
  assert.equal(sanitizeBookmarksExportFilename('json', 'current'), 'ai-chat-bookmarks-thread.json');

  const entries = [
    {
      threadId: 't2',
      threadTitle: 'Systems Design',
      msgId: 'u9',
      role: 'user' as const,
      content: 'Compare queues vs streams',
      excerpt: 'Compare queues vs streams',
      timestamp: Date.UTC(2026, 10, 15, 8, 15, 0)
    }
  ];

  const payload = buildBookmarksExportPayload(entries, {
    scope: 'current',
    query: 'queues',
    exportedAtIso: '2026-12-27T12:30:00.000Z'
  });
  assert.equal(payload.export_type, 'ai_chat_bookmarks');
  assert.equal(payload.schema_version, 1);
  assert.equal(payload.app_version, '2.13.0');
  assert.equal(payload.scope, 'current');
  assert.equal(payload.query, 'queues');
  assert.equal(payload.bookmark_count, 1);
  assert.equal(payload.bookmarks[0].timestampIso, '2026-11-15T08:15:00.000Z');
  assert.equal('model' in payload.bookmarks[0], false);

  const parsed = JSON.parse(
    serializeBookmarksExportJson(entries, { scope: 'current', exportedAtIso: '2026-12-27T12:30:00.000Z' })
  );
  assert.equal(parsed.bookmark_count, 1);
  assert.equal(parsed.bookmarks[0].msgId, 'u9');
});

test('parseAndValidateBookmarksExportJson rejects invalid JSON/schema and deduplicates items', () => {
  assert.equal(parseAndValidateBookmarksExportJson('').ok, false);
  assert.equal(parseAndValidateBookmarksExportJson('{bad json').ok, false);
  assert.equal(parseAndValidateBookmarksExportJson(JSON.stringify({ export_type: 'other', bookmarks: [] })).ok, false);
  assert.equal(parseAndValidateBookmarksExportJson(JSON.stringify({ export_type: 'ai_chat_bookmarks' })).ok, false);

  const valid = parseAndValidateBookmarksExportJson(
    JSON.stringify({
      export_type: 'ai_chat_bookmarks',
      bookmarks: [
        { threadId: 't1', threadTitle: 'One', msgId: 'm1', role: 'model', content: 'Hello', timestamp: 1000, model: 'gemini-2.5-flash' },
        { threadId: 't1', threadTitle: 'One', msgId: 'm1', role: 'model', content: 'Duplicate', timestamp: 1000 },
        { threadId: 't1', msgId: 'bad', role: 'system', content: 'Skip role', timestamp: 1000 }
      ]
    })
  );
  assert.equal(valid.ok, true);
  assert.equal(valid.bookmarks.length, 1);
  assert.equal(valid.skippedCount, 2);
  assert.equal(valid.bookmarks[0].model, 'gemini-2.5-flash');
});

test('mergeImportedBookmarksIntoThreads stars existing messages, restores missing ones, and creates missing threads', () => {
  const existing: ChatThread[] = [
    {
      id: 't1',
      title: 'Existing Thread',
      roleId: 'preset_research',
      createdAt: 100,
      updatedAt: 200,
      messages: [
        { id: 'm_already', role: 'user', content: 'Already starred', timestamp: 100, starred: true },
        { id: 'm_plain', role: 'model', content: 'Not starred yet', timestamp: 150 }
      ]
    }
  ];

  const imported = [
    { threadId: 't1', threadTitle: 'Existing Thread', msgId: 'm_already', role: 'user' as const, content: 'Already starred', timestamp: 100, timestampIso: '' },
    { threadId: 't1', threadTitle: 'Existing Thread', msgId: 'm_plain', role: 'model' as const, content: 'Not starred yet', timestamp: 150, timestampIso: '' },
    { threadId: 't1', threadTitle: 'Existing Thread', msgId: 'm_restored', role: 'model' as const, content: 'Recovered reply', timestamp: 250, timestampIso: '', model: 'gemini-2.5-pro' },
    { threadId: 't_new', threadTitle: 'Recovered Thread', msgId: 'm_n1', role: 'user' as const, content: 'New thread question', timestamp: 300, timestampIso: '' }
  ];

  const res = mergeImportedBookmarksIntoThreads(existing, imported, { fallbackRoleId: 'preset_socratic' });
  assert.equal(res.alreadyStarredCount, 1);
  assert.equal(res.starredExistingCount, 1);
  assert.equal(res.restoredMessageCount, 2);
  assert.equal(res.createdThreadCount, 1);
  assert.equal(res.totalApplied, 3);
  assert.equal(existing[0].messages[1].starred, undefined); // original untouched

  const t1 = res.threads.find((t) => t.id === 't1')!;
  assert.equal(t1.messages.length, 3);
  assert.equal(t1.messages.find((m) => m.id === 'm_plain')?.starred, true);
  assert.equal(t1.messages.find((m) => m.id === 'm_restored')?.starred, true);
  assert.equal(t1.messages.find((m) => m.id === 'm_restored')?.model, 'gemini-2.5-pro');

  const tNew = res.threads.find((t) => t.id === 't_new')!;
  assert.equal(tNew.title, 'Recovered Thread');
  assert.equal(tNew.roleId, 'preset_socratic');
  assert.equal(tNew.messages[0].starred, true);

  assert.equal(
    formatBookmarksImportSummary(res),
    'Merged 3 bookmarks (1 starred, 2 restored in 1 new thread, 1 already starred).'
  );
  assert.equal(
    formatBookmarksImportSummary({
      threads: res.threads,
      starredExistingCount: 0,
      restoredMessageCount: 0,
      createdThreadCount: 0,
      alreadyStarredCount: 2,
      totalApplied: 0
    }),
    'All 2 bookmarks already starred.'
  );
});


