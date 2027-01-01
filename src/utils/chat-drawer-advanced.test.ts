import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  DEFAULT_CHAT_DRAWER_WIDTH,
  DEFAULT_CHAT_ROLE_ID,
  MAX_CHAT_DRAWER_WIDTH,
  MAX_CHAT_MESSAGE_VERSIONS,
  MAX_PROMPT_TEMPLATES,
  MIN_CHAT_DRAWER_WIDTH,
  PRESET_CHAT_PROMPT_TEMPLATES,
  addCustomPromptTemplate,
  appendChatMessageVersion,
  applyPromptTemplate,
  branchChatThreadFromMessage,
  clampChatDrawerWidth,
  cleanupEmptyChatThreads,
  cleanupUnpinnedChatThreads,
  countChatThreadCleanupCandidates,
  createChatThread,
  deriveBranchThreadTitle,
  filterChatThreads,
  formatChatMessageIsoTimestamp,
  formatChatMessageTimestamp,
  getAllPromptTemplates,
  getChatMessageVersions,
  matchSlashCommandTemplates,
  normalizeChatHistory,
  normalizePromptTemplates,
  normalizeSlashCommand,
  parseSlashCommandQuery,
  prepareInPlaceRegeneratePlan,
  removeCustomPromptTemplate,
  replaceActiveChatMessageVersion,
  resolveChatDrawerShortcutAction,
  selectChatMessageVersion,
  type ChatMessage
} from './chat-drawer.ts';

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
