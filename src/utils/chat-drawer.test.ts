import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_CHAT_DRAWER_WIDTH,
  DEFAULT_CHAT_ROLE_ID,
  DEFAULT_THREAD_TITLE,
  MAX_CHAT_DRAWER_WIDTH,
  MAX_CHAT_MESSAGES,
  MAX_CHAT_THREADS,
  MAX_THREAD_TITLE_CHARS,
  MAX_VIDEO_SUMMARY_CONTEXT_CHARS,
  MIN_CHAT_DRAWER_WIDTH,
  PRESET_CHAT_ROLES,
  addCustomRole,
  buildChatHistoryPayload,
  buildVideoChatContext,
  clampChatDrawerWidth,
  createChatThread,
  deleteChatMessage,
  cleanupEmptyChatThreads,
  cleanupUnpinnedChatThreads,
  countChatThreadCleanupCandidates,
  deleteChatThread,
  deriveBranchThreadTitle,
  branchChatThreadFromMessage,
  deriveThreadTitleFromMessage,
  filterChatThreads,
  formatChatMessageIsoTimestamp,
  formatChatMessageTimestamp,
  formatChatThreadExportMarkdown,
  migrateLegacyHistoryToThreads,
  normalizeChatHistory,
  normalizeChatPrefs,
  normalizeChatThreads,
  normalizeCustomRoles,
  parseSseChunkBuffer,
  prepareEditAndResendMessages,
  prepareInPlaceRegeneratePlan,
  removeCustomRole,
  renameChatThread,
  resolveActiveChatRole,
  resolveChatDrawerShortcutAction,
  resolveSelectedChatVideoContext,
  sanitizeMarkdownFilename,
  sortChatThreads,
  MAX_CHAT_MESSAGE_VERSIONS,
  appendChatMessageVersion,
  getChatMessageVersions,
  replaceActiveChatMessageVersion,
  selectChatMessageVersion,
  togglePinChatThread,
  PRESET_CHAT_PROMPT_TEMPLATES,
  MAX_PROMPT_TEMPLATES,
  normalizeSlashCommand,
  normalizePromptTemplates,
  getAllPromptTemplates,
  addCustomPromptTemplate,
  removeCustomPromptTemplate,
  parseSlashCommandQuery,
  matchSlashCommandTemplates,
  applyPromptTemplate,
  type ChatMessage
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

test('normalizeChatPrefs defaults cleanly including activeThreadId, selectedContextVideoId, selectedModel, and drawerWidth', () => {
  assert.deepEqual(normalizeChatPrefs(null), {
    activeRoleId: DEFAULT_CHAT_ROLE_ID,
    includeVideoContext: true,
    activeThreadId: '',
    selectedContextVideoId: 'auto',
    drawerWidth: DEFAULT_CHAT_DRAWER_WIDTH,
    selectedModel: 'gemini-helium'
  });
  assert.deepEqual(
    normalizeChatPrefs({
      activeRoleId: 'custom_1',
      includeVideoContext: false,
      activeThreadId: 'thread_abc',
      selectedContextVideoId: 'D_fusion_breakthrough',
      drawerWidth: 520.4,
      selectedModel: 'gemini-3.8-flash'
    }),
    {
      activeRoleId: 'custom_1',
      includeVideoContext: false,
      activeThreadId: 'thread_abc',
      selectedContextVideoId: 'D_fusion_breakthrough',
      drawerWidth: 520,
      selectedModel: 'gemini-3.8-flash'
    }
  );
  assert.equal(
    normalizeChatPrefs({ selectedModel: 'invalid-model' }).selectedModel,
    'gemini-helium'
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

test('filterChatThreads matches title, videoTitle, and message content case-insensitively', () => {
  const threads = [
    createChatThread({
      id: 't_riscv',
      title: 'RISC-V Architecture',
      videoTitle: 'Server CPUs 2026',
      messages: [{ id: 'u1', role: 'user', content: 'Compare pipelines and vector width.', timestamp: 1 }],
      now: 100
    }),
    createChatThread({
      id: 't_sodium',
      title: 'Solid-State Batteries',
      videoTitle: 'Energy Lab Deep Dive',
      messages: [{ id: 'u2', role: 'user', content: 'What is the energy density in Wh/kg?', timestamp: 2 }],
      now: 200
    })
  ];

  assert.equal(filterChatThreads(threads, '').length, 2);
  assert.deepEqual(
    filterChatThreads(threads, 'architecture').map((t) => t.id),
    ['t_riscv']
  );
  assert.deepEqual(
    filterChatThreads(threads, 'ENERGY LAB').map((t) => t.id),
    ['t_sodium']
  );
  assert.deepEqual(
    filterChatThreads(threads, 'vector width').map((t) => t.id),
    ['t_riscv']
  );
  assert.equal(filterChatThreads(threads, 'nonexistent query').length, 0);
});

test('prepareEditAndResendMessages updates edited user message and drops later turns', () => {
  const msgs = [
    { id: 'u1', role: 'user' as const, content: 'Original Q1', timestamp: 100 },
    { id: 'm1', role: 'model' as const, content: 'Original A1', timestamp: 110, model: 'gemini-helium' },
    { id: 'u2', role: 'user' as const, content: 'Original Q2', timestamp: 200 },
    { id: 'm2', role: 'model' as const, content: 'Original A2', timestamp: 210, model: 'gemini-helium' }
  ];

  assert.equal(prepareEditAndResendMessages(msgs, 'u1', '   ', 'preset_research', 500), null);
  assert.equal(prepareEditAndResendMessages(msgs, 'm1', 'Cannot edit model', 'preset_research', 500), null);
  assert.equal(prepareEditAndResendMessages(msgs, 'missing', 'Updated', 'preset_research', 500), null);

  const branchFirst = prepareEditAndResendMessages(msgs, 'u1', '  Revised Q1  ', 'preset_socratic', 900);
  assert.ok(branchFirst);
  assert.equal(branchFirst.prompt, 'Revised Q1');
  assert.equal(branchFirst.historyBeforeEdited.length, 0);
  assert.equal(branchFirst.updatedMessages.length, 1);
  assert.equal(branchFirst.updatedMessages[0].content, 'Revised Q1');
  assert.equal(branchFirst.updatedMessages[0].roleId, 'preset_socratic');

  const branchSecond = prepareEditAndResendMessages(msgs, 'u2', 'Revised Q2', 'preset_research', 950);
  assert.ok(branchSecond);
  assert.deepEqual(
    branchSecond.historyBeforeEdited.map((m) => m.id),
    ['u1', 'm1']
  );
  assert.deepEqual(
    branchSecond.updatedMessages.map((m) => ({ id: m.id, content: m.content })),
    [
      { id: 'u1', content: 'Original Q1' },
      { id: 'm1', content: 'Original A1' },
      { id: 'u2', content: 'Revised Q2' }
    ]
  );
});

test('sortChatThreads, togglePinChatThread, and deleteChatMessage manage favorites and single messages', () => {
  const older = createChatThread({ id: 't_old', title: 'Older', now: 100 });
  const newer = createChatThread({ id: 't_new', title: 'Newer', now: 500 });
  const pinnedOlder = normalizeChatThreads([
    { ...older, pinned: true },
    newer
  ]);
  assert.deepEqual(
    pinnedOlder.map((t) => t.id),
    ['t_old', 't_new']
  );
  assert.equal(pinnedOlder[0].pinned, true);
  assert.equal(pinnedOlder[1].pinned, undefined);

  const initial = sortChatThreads([older, newer]);
  assert.deepEqual(
    initial.map((t) => t.id),
    ['t_new', 't_old']
  );

  const afterPin = togglePinChatThread(initial, 't_old');
  assert.deepEqual(
    afterPin.map((t) => t.id),
    ['t_old', 't_new']
  );
  assert.equal(afterPin[0].pinned, true);

  const afterUnpin = togglePinChatThread(afterPin, 't_old');
  assert.deepEqual(
    afterUnpin.map((t) => t.id),
    ['t_new', 't_old']
  );
  assert.equal(afterUnpin[1].pinned, undefined);

  const untouched = togglePinChatThread(initial, 'missing_id');
  assert.equal(untouched, initial);

  const msgs = [
    { id: 'u1', role: 'user' as const, content: 'Q1', timestamp: 10 },
    { id: 'm1', role: 'model' as const, content: 'A1', timestamp: 20 },
    { id: 'u2', role: 'user' as const, content: 'Q2', timestamp: 30 }
  ];
  const missDel = deleteChatMessage(msgs, 'nonexistent');
  assert.equal(missDel.removed, false);
  assert.equal(missDel.messages.length, 3);

  const hitDel = deleteChatMessage(msgs, 'm1');
  assert.equal(hitDel.removed, true);
  assert.deepEqual(
    hitDel.messages.map((m) => m.id),
    ['u1', 'u2']
  );
});

test('resolveSelectedChatVideoContext handles auto active window vs explicit cached summary choice', () => {
  const candidates = [
    {
      videoId: 'v_open',
      title: 'Open Video',
      channel: 'Lab A',
      summary: 'Open summary',
      source: 'open' as const
    },
    {
      videoId: 'v_cached',
      title: 'Cached Video',
      channel: 'Lab B',
      summary: 'Cached summary',
      source: 'cached' as const
    }
  ];

  // Auto follows active open window
  assert.equal(resolveSelectedChatVideoContext(candidates, 'auto', 'v_open')?.videoId, 'v_open');
  // Explicit cached selection works even if another window or no window is open
  assert.equal(resolveSelectedChatVideoContext(candidates, 'v_cached', 'v_open')?.videoId, 'v_cached');
  assert.equal(resolveSelectedChatVideoContext([candidates[1]], 'v_cached', null)?.videoId, 'v_cached');
  // Auto with only cached items and no open window returns null
  assert.equal(resolveSelectedChatVideoContext([candidates[1]], 'auto', null), null);
  // Missing selected ID falls back to active open window
  assert.equal(resolveSelectedChatVideoContext(candidates, 'deleted_id', 'v_open')?.videoId, 'v_open');
});

test('formatChatMessageTimestamp and formatChatMessageIsoTimestamp format valid and invalid values', () => {
  assert.equal(formatChatMessageTimestamp(0), '');
  assert.equal(formatChatMessageTimestamp(Number.NaN), '');
  assert.equal(formatChatMessageIsoTimestamp(0), '');

  const sameDayNow = Date.UTC(2026, 11, 25, 22, 0, 0);
  const sameDayMsg = Date.UTC(2026, 11, 25, 20, 15, 0);
  const sameDayLabel = formatChatMessageTimestamp(sameDayMsg, sameDayNow);
  assert.ok(sameDayLabel.length > 0);
  assert.match(formatChatMessageIsoTimestamp(sameDayMsg), /^2026-12-25 20:15:00 UTC$/);

  const olderMsg = Date.UTC(2026, 10, 10, 14, 30, 0);
  const olderLabel = formatChatMessageTimestamp(olderMsg, sameDayNow);
  assert.ok(olderLabel.includes(','), `Expected date + time for non-today timestamp, got: ${olderLabel}`);
});

test('clampChatDrawerWidth bounds width across defaults, extremes, and viewport sizes', () => {
  assert.equal(clampChatDrawerWidth(undefined), DEFAULT_CHAT_DRAWER_WIDTH);
  assert.equal(clampChatDrawerWidth(Number.NaN), DEFAULT_CHAT_DRAWER_WIDTH);
  assert.equal(clampChatDrawerWidth(120), MIN_CHAT_DRAWER_WIDTH);
  assert.equal(clampChatDrawerWidth(1600), MAX_CHAT_DRAWER_WIDTH);
  assert.equal(clampChatDrawerWidth(540, 1440), 540);
  assert.equal(clampChatDrawerWidth(780, 640), 608);
});

test('resolveChatDrawerShortcutAction handles global toggle and open-drawer Alt+Shift shortcuts', () => {
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'C', altKey: true, shiftKey: true, isOpen: false }),
    'toggle_drawer'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'c', altKey: true, shiftKey: true, isOpen: true }),
    'toggle_drawer'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'N', altKey: true, shiftKey: true, isOpen: false }),
    'none'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'N', altKey: true, shiftKey: true, isOpen: true }),
    'new_thread'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'f', altKey: true, shiftKey: true, isOpen: true }),
    'focus_search'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'R', altKey: true, shiftKey: true, isOpen: true }),
    'rename_thread'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'P', altKey: true, shiftKey: true, isOpen: true }),
    'toggle_pin'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'C', altKey: true, shiftKey: true, ctrlKey: true, isOpen: true }),
    'none'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'c', altKey: false, shiftKey: true, isOpen: true }),
    'none'
  );
});

test('prepareInPlaceRegeneratePlan targets exact assistant message index and builds history before paired user turn', () => {
  const messages: ChatMessage[] = [
    { id: 'u1', role: 'user', content: 'First question', timestamp: 100 },
    { id: 'm1', role: 'model', content: 'Old answer', timestamp: 200, error: true, retryPrompt: 'First question' },
    { id: 'u2', role: 'user', content: 'Second question', timestamp: 300 },
    { id: 'm2', role: 'model', content: 'Second answer', timestamp: 400 }
  ];

  // Retrying earlier failed reply targets index 1 and sends empty history before u1
  const earlierPlan = prepareInPlaceRegeneratePlan(messages, 'm1');
  assert.deepEqual(earlierPlan, {
    targetIdx: 1,
    targetMsgId: 'm1',
    prompt: 'First question',
    historyBeforeUser: [],
    isError: true,
    previousContent: 'Old answer'
  });

  // Regenerating latest reply targets index 3 and sends u1+m1 as history before u2
  const latestPlan = prepareInPlaceRegeneratePlan(messages, 'm2');
  assert.equal(latestPlan?.targetIdx, 3);
  assert.equal(latestPlan?.prompt, 'Second question');
  assert.equal(latestPlan?.isError, false);
  assert.deepEqual(latestPlan?.historyBeforeUser.map((m) => m.id), ['u1', 'm1']);

  // Rejects user messages and missing IDs
  assert.equal(prepareInPlaceRegeneratePlan(messages, 'u1'), null);
  assert.equal(prepareInPlaceRegeneratePlan(messages, 'missing'), null);
});

test('chat reply version switcher appends, updates active slot, switches cleanly, caps count, and persists through normalization', () => {
  const base: ChatMessage = {
    id: 'm1',
    role: 'model',
    content: 'Version 1 answer',
    timestamp: 1000,
    model: 'gemini-helium',
    retryPrompt: 'Explain RISC-V'
  };

  assert.equal(getChatMessageVersions(base).length, 1);

  const v2 = appendChatMessageVersion(base, {
    content: 'Version 2 draft',
    timestamp: 2000,
    model: 'gemini-3.8-flash',
    fallbackFrom: 'gemini-helium'
  });
  assert.equal(v2.versions?.length, 2);
  assert.equal(v2.activeVersionIndex, 1);
  assert.equal(v2.content, 'Version 2 draft');
  assert.equal(v2.fallbackFrom, 'gemini-helium');

  // Streaming delta updates active version in place without inflating version count
  const v2Final = replaceActiveChatMessageVersion(v2, {
    content: 'Version 2 final',
    timestamp: 2100,
    model: 'gemini-3.8-flash',
    fallbackFrom: 'gemini-helium'
  });
  assert.equal(v2Final.versions?.length, 2);
  assert.equal(v2Final.content, 'Version 2 final');

  // Switch back to version 1 and verify fallbackFrom clears cleanly
  const backToV1 = selectChatMessageVersion(v2Final, 0);
  assert.equal(backToV1.activeVersionIndex, 0);
  assert.equal(backToV1.content, 'Version 1 answer');
  assert.equal(backToV1.model, 'gemini-helium');
  assert.equal(backToV1.fallbackFrom, undefined);

  // Clamp out-of-range indices
  assert.equal(selectChatMessageVersion(v2Final, -5).activeVersionIndex, 0);
  assert.equal(selectChatMessageVersion(v2Final, 99).activeVersionIndex, 1);

  // Round-trip through normalizeChatHistory preserves versions and selected index
  const restored = normalizeChatHistory([backToV1])[0];
  assert.equal(restored.versions?.length, 2);
  assert.equal(restored.activeVersionIndex, 0);
  assert.equal(restored.content, 'Version 1 answer');

  // Cap versions at MAX_CHAT_MESSAGE_VERSIONS
  let many = base;
  for (let i = 2; i <= MAX_CHAT_MESSAGE_VERSIONS + 4; i++) {
    many = appendChatMessageVersion(many, {
      content: `Version ${i}`,
      timestamp: i * 1000,
      model: 'gemini-helium'
    });
  }
  assert.equal(many.versions?.length, MAX_CHAT_MESSAGE_VERSIONS);
  assert.equal(many.activeVersionIndex, MAX_CHAT_MESSAGE_VERSIONS - 1);
  assert.equal(many.content, `Version ${MAX_CHAT_MESSAGE_VERSIONS + 4}`);
});

test('filterChatThreads pinnedOnly and bulk thread cleanup helpers handle edge cases safely', () => {
  const tPinned = createChatThread({
    id: 't_pin',
    title: 'RISC-V Notes',
    pinned: true,
    messages: [{ id: 'm1', role: 'user', content: 'ISA details', timestamp: 1 }],
    now: 100
  });
  const tPopulated = createChatThread({
    id: 't_pop',
    title: 'Memory Bandwidth',
    messages: [{ id: 'm2', role: 'user', content: 'HBM3E vs DDR5', timestamp: 2 }],
    now: 200
  });
  const tEmpty = createChatThread({
    id: 't_empty',
    title: 'New conversation',
    messages: [],
    now: 300
  });
  const all = [tPinned, tPopulated, tEmpty];

  assert.deepEqual(filterChatThreads(all, '', { pinnedOnly: true }).map((t) => t.id), ['t_pin']);
  assert.deepEqual(filterChatThreads(all, 'hbm3e', { pinnedOnly: true }), []);
  assert.deepEqual(filterChatThreads(all, 'isa', { pinnedOnly: true }).map((t) => t.id), ['t_pin']);

  assert.deepEqual(countChatThreadCleanupCandidates(all), {
    emptyCount: 1,
    unpinnedCount: 2,
    pinnedCount: 1
  });

  // Remove empty threads while active is the empty thread -> switches active cleanly
  const emptyRes = cleanupEmptyChatThreads(all, 't_empty', DEFAULT_CHAT_ROLE_ID, 400);
  assert.equal(emptyRes.removedCount, 1);
  assert.deepEqual(emptyRes.threads.map((t) => t.id), ['t_pin', 't_pop']);
  assert.equal(emptyRes.nextActiveId, 't_pin');

  // When all threads are empty, preserves active thread rather than deleting everything
  const e1 = createChatThread({ id: 'e1', messages: [], now: 10 });
  const e2 = createChatThread({ id: 'e2', messages: [], now: 20 });
  const allEmptyRes = cleanupEmptyChatThreads([e1, e2], 'e2', DEFAULT_CHAT_ROLE_ID, 30);
  assert.equal(allEmptyRes.removedCount, 1);
  assert.deepEqual(allEmptyRes.threads.map((t) => t.id), ['e2']);
  assert.equal(allEmptyRes.nextActiveId, 'e2');

  // Clear unpinned threads keeps pinned favorite thread
  const unpinnedRes = cleanupUnpinnedChatThreads(all, 't_pop', DEFAULT_CHAT_ROLE_ID, 500);
  assert.equal(unpinnedRes.removedCount, 2);
  assert.deepEqual(unpinnedRes.threads.map((t) => t.id), ['t_pin']);
  assert.equal(unpinnedRes.nextActiveId, 't_pin');

  // Clear unpinned when NONE are pinned creates a fresh default thread
  const nonePinnedRes = cleanupUnpinnedChatThreads([tPopulated, tEmpty], 't_pop', DEFAULT_CHAT_ROLE_ID, 600);
  assert.equal(nonePinnedRes.removedCount, 2);
  assert.equal(nonePinnedRes.threads.length, 1);
  assert.equal(nonePinnedRes.threads[0].messages.length, 0);
  assert.equal(nonePinnedRes.nextActiveId, nonePinnedRes.threads[0].id);
});

test('prompt template normalization, CRUD, duplicate/preset guards, and slash command matching work cleanly', () => {
  assert.equal(normalizeSlashCommand('  /ELI 5!! '), 'eli-5');
  assert.equal(normalizeSlashCommand('///___'), '');
  assert.equal(normalizeSlashCommand('Deep_Dive'), 'deep_dive');

  // Normalization rejects invalid items, preset collisions, and duplicates
  const normalized = normalizePromptTemplates([
    null,
    { command: 'tldr', title: 'Override preset', prompt: 'Should be rejected' },
    { command: '/ELI5', title: 'Explain Simply', prompt: 'Explain {{topic}} like I am 5.' },
    { command: 'eli5', title: 'Duplicate', prompt: 'Should be skipped' },
    { command: 'bad', title: '', prompt: 'Missing title' },
    { command: 'summary', title: 'Short Summary', prompt: 'Summarize in 3 bullets.' }
  ]);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].command, 'eli5');
  assert.equal(normalized[1].command, 'summary');

  // Rejects preset collision and duplicate command
  const presetCollide = addCustomPromptTemplate(normalized, {
    command: '/quiz',
    title: 'My Quiz',
    prompt: 'Make a quiz.'
  });
  assert.equal(presetCollide.added, null);
  assert.match(presetCollide.error || '', /built-in/i);

  const dupCollide = addCustomPromptTemplate(normalized, {
    command: 'ELI5',
    title: 'Dup ELI5',
    prompt: 'Another explain'
  });
  assert.equal(dupCollide.added, null);
  assert.match(dupCollide.error || '', /already exists/i);

  // Rejects empty/invalid command
  const invalidCmd = addCustomPromptTemplate(normalized, {
    command: '!!!',
    title: 'Bad',
    prompt: 'Prompt'
  });
  assert.equal(invalidCmd.added, null);

  // Adds custom template and enforces max count
  const addedRes = addCustomPromptTemplate(
    normalized,
    { command: '/outline', title: 'Outline Notes', prompt: 'Create a structured outline.' },
    1000
  );
  assert.ok(addedRes.added);
  assert.equal(addedRes.added?.command, 'outline');
  assert.equal(addedRes.templates.length, 3);

  let full = addedRes.templates;
  for (let i = 0; i < MAX_PROMPT_TEMPLATES; i++) {
    const r = addCustomPromptTemplate(full, {
      command: `cmd${i}`,
      title: `Command ${i}`,
      prompt: `Run ${i}`
    }, 2000 + i);
    full = r.templates;
  }
  assert.equal(full.length, MAX_PROMPT_TEMPLATES);

  // Removes custom template by id or command, never removes presets
  const removeRes = removeCustomPromptTemplate(addedRes.templates, 'outline');
  assert.equal(removeRes.removed, true);
  assert.equal(removeRes.templates.length, 2);
  const removePreset = removeCustomPromptTemplate(PRESET_CHAT_PROMPT_TEMPLATES, 'tldr');
  assert.equal(removePreset.removed, false);
  assert.equal(removePreset.templates.length, PRESET_CHAT_PROMPT_TEMPLATES.length);

  // Slash command query parser & matcher
  assert.deepEqual(parseSlashCommandQuery('hello /quiz'), { active: false, query: '', trailingArgs: '' });
  assert.deepEqual(parseSlashCommandQuery('/quiz now'), { active: false, query: '', trailingArgs: '' });
  assert.deepEqual(parseSlashCommandQuery('/'), { active: true, query: '', trailingArgs: '' });
  assert.deepEqual(parseSlashCommandQuery('/EL'), { active: true, query: 'el', trailingArgs: '' });

  const allTemplates = getAllPromptTemplates(addedRes.templates);
  assert.equal(matchSlashCommandTemplates(allTemplates, '/').length, PRESET_CHAT_PROMPT_TEMPLATES.length + 3);
  const qMatches = matchSlashCommandTemplates(allTemplates, '/q');
  assert.deepEqual(qMatches.map((t) => t.command), ['quiz', 'critique']);
  const titleMatch = matchSlashCommandTemplates(allTemplates, '/simply');
  assert.deepEqual(titleMatch.map((t) => t.command), ['eli5']);
  assert.equal(matchSlashCommandTemplates(allTemplates, 'not-a-slash').length, 0);

  // Applying template replaces {{topic}} or appends trailing focus
  assert.equal(applyPromptTemplate(normalized[0], 'quantum tunneling'), 'Explain quantum tunneling like I am 5.');
  assert.equal(applyPromptTemplate(normalized[1]), 'Summarize in 3 bullets.');
  assert.equal(applyPromptTemplate(normalized[1], 'battery chemistry'), 'Summarize in 3 bullets.\n\nFocus: battery chemistry');
});

test('deriveBranchThreadTitle formats and bounds branch thread titles cleanly', () => {
  assert.equal(deriveBranchThreadTitle('Quantum Computing'), 'Branch: Quantum Computing');
  // Avoids nested "Branch: Branch: ..."
  assert.equal(deriveBranchThreadTitle('Branch: Quantum Computing'), 'Branch: Quantum Computing');
  // Bounds to MAX_THREAD_TITLE_CHARS (64)
  const longTitle = 'A'.repeat(80);
  const branched = deriveBranchThreadTitle(longTitle);
  assert.ok(branched.startsWith('Branch: '));
  assert.ok(branched.length <= 64);
  // Fallback to DEFAULT_THREAD_TITLE if empty
  assert.equal(deriveBranchThreadTitle(''), 'Branch: New conversation');
});

test('branchChatThreadFromMessage forks thread messages up to target message and assigns fresh IDs', () => {
  const parent = createChatThread({
    id: 't_parent',
    title: 'Distributed Systems Lecture',
    roleId: 'role_custom_1',
    videoTitle: 'Byzantine Fault Tolerance',
    messages: [
      { id: 'm1', role: 'user', content: 'What is Raft?', timestamp: 1000 },
      { id: 'm2', role: 'model', content: 'Raft is a consensus algorithm.', timestamp: 2000, model: 'gemini-2.5-flash' },
      { id: 'm3', role: 'user', content: 'How does leader election work?', timestamp: 3000 },
      { id: 'm4', role: 'model', content: 'Candidates request votes.', timestamp: 4000, model: 'gemini-2.5-flash' },
      { id: 'm5', role: 'user', content: 'What about network partitions?', timestamp: 5000 }
    ],
    now: 1000
  });

  // Branch from m2 (first assistant reply)
  const branchAtM2 = branchChatThreadFromMessage(parent, 'm2', { now: 10000 });
  assert.ok(branchAtM2);
  assert.equal(branchAtM2.branchedCount, 2);
  assert.equal(branchAtM2.newThread.title, 'Branch: Distributed Systems Lecture');
  assert.equal(branchAtM2.newThread.roleId, 'role_custom_1');
  assert.equal(branchAtM2.newThread.videoTitle, 'Byzantine Fault Tolerance');
  assert.equal(branchAtM2.newThread.messages.length, 2);
  assert.equal(branchAtM2.newThread.messages[0].content, 'What is Raft?');
  assert.equal(branchAtM2.newThread.messages[1].content, 'Raft is a consensus algorithm.');
  // Message IDs must be newly generated and distinct from parent messages
  assert.notEqual(branchAtM2.newThread.messages[0].id, 'm1');
  assert.notEqual(branchAtM2.newThread.messages[1].id, 'm2');

  // Branch from m3 (user question)
  const branchAtM3 = branchChatThreadFromMessage(parent, 'm3', { now: 10000, customTitle: 'Custom Fork' });
  assert.ok(branchAtM3);
  assert.equal(branchAtM3.branchedCount, 3);
  assert.equal(branchAtM3.newThread.title, 'Custom Fork');
  assert.equal(branchAtM3.newThread.messages.length, 3);
  assert.equal(branchAtM3.newThread.messages[2].content, 'How does leader election work?');

  // Non-existent target message returns null
  assert.equal(branchChatThreadFromMessage(parent, 'nonexistent_id'), null);
  // Empty thread returns null
  const emptyParent = createChatThread({ id: 'empty', title: 'Empty' });
  assert.equal(branchChatThreadFromMessage(emptyParent, 'm1'), null);
});



