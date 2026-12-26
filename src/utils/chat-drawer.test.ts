import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_CHAT_ROLE_ID,
  DEFAULT_THREAD_TITLE,
  MAX_CHAT_MESSAGES,
  MAX_CHAT_THREADS,
  MAX_THREAD_TITLE_CHARS,
  MAX_VIDEO_SUMMARY_CONTEXT_CHARS,
  PRESET_CHAT_ROLES,
  addCustomRole,
  buildChatHistoryPayload,
  buildVideoChatContext,
  createChatThread,
  deleteChatThread,
  deriveThreadTitleFromMessage,
  formatChatThreadExportMarkdown,
  migrateLegacyHistoryToThreads,
  normalizeChatHistory,
  normalizeChatPrefs,
  normalizeChatThreads,
  normalizeCustomRoles,
  parseSseChunkBuffer,
  removeCustomRole,
  renameChatThread,
  resolveActiveChatRole,
  sanitizeMarkdownFilename
} from './chat-drawer.ts';

test('normalizeChatHistory filters invalid entries and bounds message count', () => {
  const noisy = [
    null,
    { role: 'system', content: 'ignored' },
    { role: 'user', content: '   ' },
    ...Array.from({ length: MAX_CHAT_MESSAGES + 5 }, (_, i) => ({
      id: `m_${i}`,
      role: i % 2 === 0 ? 'user' : 'model',
      content: `msg ${i}`,
      timestamp: 1000 + i
    }))
  ];
  const out = normalizeChatHistory(noisy);
  assert.equal(out.length, MAX_CHAT_MESSAGES);
  assert.equal(out[0].id, 'm_5');
});

test('custom role CRUD validates, deduplicates preset IDs, and falls back safely', () => {
  assert.equal(addCustomRole([], '', 'instr').added, null);
  assert.equal(addCustomRole([], 'Reviewer', '').added, null);

  const created = addCustomRole([], 'Code Reviewer', 'Check bugs concisely.', 1234);
  assert.ok(created.added);
  assert.equal(created.roles.length, 1);
  assert.equal(resolveActiveChatRole(created.roles, created.added.id).label, 'Code Reviewer');

  const normalized = normalizeCustomRoles([
    { id: PRESET_CHAT_ROLES[0].id, label: 'Collision', instruction: 'should rename' },
    { id: 'dup', label: 'First', instruction: 'one' },
    { id: 'dup', label: 'Second', instruction: 'two' },
    { label: 'Missing Instr' }
  ]);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].label, 'Collision');
  assert.notEqual(normalized[0].id, PRESET_CHAT_ROLES[0].id);

  const removed = removeCustomRole(created.roles, created.added.id);
  assert.equal(removed.removed, true);
  assert.equal(resolveActiveChatRole(removed.roles, created.added.id).id, DEFAULT_CHAT_ROLE_ID);
});

test('buildVideoChatContext truncates long summaries and buildChatHistoryPayload excludes errors', () => {
  assert.equal(buildVideoChatContext(null), null);
  assert.equal(buildVideoChatContext({ videoId: 'only_id' }), null);

  const ctx = buildVideoChatContext({
    videoId: 'v1',
    title: '  Title  ',
    channel: 'Channel',
    summary: 'X'.repeat(MAX_VIDEO_SUMMARY_CONTEXT_CHARS + 200)
  });
  assert.ok(ctx);
  assert.equal(ctx.title, 'Title');
  assert.equal(ctx.summary?.length, MAX_VIDEO_SUMMARY_CONTEXT_CHARS);

  const payload = buildChatHistoryPayload([
    { id: '1', role: 'user', content: 'Hi', timestamp: 1 },
    { id: '2', role: 'model', content: 'API Error', timestamp: 2, error: true },
    { id: '3', role: 'model', content: 'Real reply', timestamp: 3 }
  ]);
  assert.deepEqual(payload, [
    { role: 'user', content: 'Hi' },
    { role: 'model', content: 'Real reply' }
  ]);
});

test('parseSseChunkBuffer handles split chunks, CRLF, fallbackFrom, and malformed JSON gracefully', () => {
  const first = parseSseChunkBuffer(
    '',
    'data: {"type":"start","model":"gemini-3.8-flash","fallbackFrom":"gemini-helium"}\r\n\r\ndata: {"type":"del'
  );
  assert.equal(first.events.length, 1);
  assert.deepEqual(first.events[0], {
    type: 'start',
    model: 'gemini-3.8-flash',
    fallbackFrom: 'gemini-helium'
  });

  const second = parseSseChunkBuffer(
    first.rest,
    'ta","text":"Hello ","model":"gemini-3.8-flash"}\n\ndata: {bad json}\n\ndata: {"type":"done","reply":"Hello ","model":"gemini-3.8-flash","fallbackFrom":"gemini-helium"}\n\n'
  );
  assert.equal(second.events.length, 2);
  assert.deepEqual(second.events[0], { type: 'delta', text: 'Hello ', model: 'gemini-3.8-flash' });
  assert.deepEqual(second.events[1], {
    type: 'done',
    model: 'gemini-3.8-flash',
    fallbackFrom: 'gemini-helium',
    reply: 'Hello '
  });
  assert.equal(second.rest, '');
});

test('normalizeChatPrefs defaults cleanly including activeThreadId', () => {
  assert.deepEqual(normalizeChatPrefs(null), {
    activeRoleId: DEFAULT_CHAT_ROLE_ID,
    includeVideoContext: true,
    activeThreadId: ''
  });
  assert.deepEqual(
    normalizeChatPrefs({ activeRoleId: 'custom_1', includeVideoContext: false, activeThreadId: 'thread_abc' }),
    {
      activeRoleId: 'custom_1',
      includeVideoContext: false,
      activeThreadId: 'thread_abc'
    }
  );
});

test('thread helpers derive titles, migrate legacy history, deduplicate, rename, and never leave 0 threads', () => {
  assert.equal(deriveThreadTitleFromMessage('   '), DEFAULT_THREAD_TITLE);
  assert.equal(deriveThreadTitleFromMessage('Explain   solid-state   sodium'), 'Explain solid-state sodium');
  const longTitle = deriveThreadTitleFromMessage('A'.repeat(MAX_THREAD_TITLE_CHARS + 20));
  assert.equal(longTitle.length, MAX_THREAD_TITLE_CHARS);
  assert.ok(longTitle.endsWith('…'));

  const migratedEmpty = migrateLegacyHistoryToThreads([], DEFAULT_CHAT_ROLE_ID, 5000);
  assert.equal(migratedEmpty.length, 1);
  assert.equal(migratedEmpty[0].title, DEFAULT_THREAD_TITLE);

  const migrated = migrateLegacyHistoryToThreads(
    [{ id: 'm1', role: 'user', content: 'First question about fusion', timestamp: 1000 }],
    'preset_socratic',
    6000
  );
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].title, 'First question about fusion');
  assert.equal(migrated[0].roleId, 'preset_socratic');

  const noisyThreads = [
    null,
    { id: 't1', title: 'Older', updatedAt: 100, messages: [] },
    { id: 't1', title: 'Duplicate ID should drop', updatedAt: 999, messages: [] },
    ...Array.from({ length: MAX_CHAT_THREADS + 5 }, (_, i) => ({
      id: `bulk_${i}`,
      title: `Bulk ${i}`,
      updatedAt: 200 + i,
      messages: []
    }))
  ];
  const normalized = normalizeChatThreads(noisyThreads);
  assert.equal(normalized.length, MAX_CHAT_THREADS);
  assert.equal(normalized[0].id, `bulk_${MAX_CHAT_THREADS + 4}`);

  const renamed = renameChatThread(normalized, normalized[0].id, '  Renamed Thread  ');
  assert.equal(renamed[0].title, 'Renamed Thread');

  const delOne = deleteChatThread(
    [createChatThread({ id: 'a', now: 1 }), createChatThread({ id: 'b', now: 2 })],
    'a',
    DEFAULT_CHAT_ROLE_ID,
    3
  );
  assert.equal(delOne.removed, true);
  assert.equal(delOne.threads.length, 1);
  assert.equal(delOne.nextActiveId, 'b');

  const delLast = deleteChatThread([createChatThread({ id: 'only', now: 1 })], 'only', 'preset_factcheck', 99);
  assert.equal(delLast.removed, true);
  assert.equal(delLast.threads.length, 1);
  assert.notEqual(delLast.threads[0].id, 'only');
  assert.equal(delLast.threads[0].roleId, 'preset_factcheck');
});

test('sanitizeMarkdownFilename and formatChatThreadExportMarkdown produce valid Markdown export', () => {
  assert.equal(sanitizeMarkdownFilename('Battery Tech: 2026 / Deep Dive!'), 'battery-tech-2026-deep-dive.md');
  assert.equal(sanitizeMarkdownFilename('!!!'), 'ai-chat-export.md');

  const emptyThread = createChatThread({ id: 'empty_t', title: 'Empty', now: 1000 });
  const emptyMd = formatChatThreadExportMarkdown(emptyThread, PRESET_CHAT_ROLES[0], null, '2026-12-26T00:00:00.000Z');
  assert.match(emptyMd, /No messages in this conversation yet/);

  const populated = createChatThread({
    id: 'pop_t',
    title: 'Sodium Batteries "Review"',
    now: 1700000000000,
    messages: [
      { id: 'u1', role: 'user', content: 'Compare sodium vs lithium.', timestamp: 1700000000000 },
      {
        id: 'm1',
        role: 'model',
        content: 'Sodium is cheaper and abundant.',
        timestamp: 1700000005000,
        model: 'gemini-3.8-flash',
        fallbackFrom: 'gemini-helium'
      },
      {
        id: 'm2',
        role: 'model',
        content: 'Temporary outage.',
        timestamp: 1700000009000,
        error: true,
        model: 'gemini-3.5-flash-lite'
      }
    ]
  });
  const md = formatChatThreadExportMarkdown(
    populated,
    PRESET_CHAT_ROLES[0],
    { videoId: 'v1', title: 'Battery Video', channel: 'Energy Lab' },
    '2026-12-26T00:00:00.000Z'
  );
  assert.match(md, /^---\nexport_type: ai_chat_thread/m);
  assert.match(md, /version: "2\.13\.0"/);
  assert.match(md, /Video Context:\*\* Battery Video — Energy Lab/);
  assert.match(md, /### Assistant `gemini-3\.8-flash` \(fallback from `gemini-helium`\)/);
  assert.match(md, /### Assistant \(Error\) `gemini-3\.5-flash-lite`/);
});
