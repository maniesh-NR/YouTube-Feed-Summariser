import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CHAT_BACKUP_APP_ID,
  CHAT_BACKUP_APP_VERSION,
  CHAT_BACKUP_EXPORT_TYPE,
  CHAT_BACKUP_SCHEMA_VERSION,
  MAX_CHAT_THREADS,
  applyChatBackupRestore,
  buildChatBackupPayload,
  formatBackupRestoreSummary,
  parseAndValidateChatBackupJson,
  sanitizeBackupJsonFilename,
  serializeChatBackupJson,
  type ChatPromptTemplate,
  type ChatSystemRole,
  type ChatThread
} from './chat-drawer';

const mkThread = (id: string, title: string, updatedAt: number, msgText = 'Hello'): ChatThread => ({
  id,
  title,
  roleId: 'preset_research',
  messages: [
    { id: `${id}_m1`, role: 'user', content: msgText, timestamp: updatedAt - 10 },
    { id: `${id}_m2`, role: 'model', content: `Reply to ${msgText}`, timestamp: updatedAt }
  ],
  createdAt: updatedAt - 100,
  updatedAt
});

const mkRole = (id: string, label: string): ChatSystemRole => ({
  id,
  label,
  instruction: `Instruction for ${label}`
});

const mkTemplate = (id: string, command: string, title: string): ChatPromptTemplate => ({
  id,
  command,
  title,
  prompt: `Run ${title}`
});

test('buildChatBackupPayload & serializeChatBackupJson emit versioned schema metadata', () => {
  const payload = buildChatBackupPayload({
    threads: [mkThread('t1', 'First', 2000), mkThread('t2', 'Second', 3000)],
    customRoles: [mkRole('custom_1', 'Analyst')],
    customPromptTemplates: [mkTemplate('tpl_1', 'brief', 'Brief Summary')],
    activeThreadId: 't2',
    selectedModel: 'gemini-helium',
    exportedAt: '2026-12-27T00:00:00.000Z'
  });

  assert.equal(payload.app, CHAT_BACKUP_APP_ID);
  assert.equal(payload.export_type, CHAT_BACKUP_EXPORT_TYPE);
  assert.equal(payload.version, CHAT_BACKUP_APP_VERSION);
  assert.equal(payload.schemaVersion, CHAT_BACKUP_SCHEMA_VERSION);
  assert.equal(payload.meta.threadCount, 2);
  assert.equal(payload.meta.messageCount, 4);
  assert.equal(payload.meta.customRoleCount, 1);
  assert.equal(payload.meta.customTemplateCount, 1);
  assert.equal(payload.meta.activeThreadId, 't2');
  assert.equal(payload.threads[0].id, 't2'); // sorted newest first

  const json = serializeChatBackupJson(payload);
  const parsed = parseAndValidateChatBackupJson(json);
  assert.equal(parsed.ok, true);
  assert.equal(parsed.backup?.threads.length, 2);
  assert.equal(parsed.backup?.customRoles.length, 1);
  assert.equal(parsed.backup?.customPromptTemplates.length, 1);
});

test('sanitizeBackupJsonFilename produces clean date-stamped json filename', () => {
  const name = sanitizeBackupJsonFilename('My Backup / *Test*');
  assert.match(name, /^my-backup-test-\d{4}-\d{2}-\d{2}\.json$/);
});

test('parseAndValidateChatBackupJson rejects empty, malformed, wrong schema, empty threads, and prototype keys', () => {
  assert.equal(parseAndValidateChatBackupJson('   ').ok, false);
  assert.equal(parseAndValidateChatBackupJson('{bad json').ok, false);
  assert.equal(parseAndValidateChatBackupJson('[]').ok, false);
  assert.equal(parseAndValidateChatBackupJson(JSON.stringify({ export_type: 'other_backup', threads: [mkThread('t1', 'A', 1)] })).ok, false);
  assert.equal(parseAndValidateChatBackupJson(JSON.stringify({ schemaVersion: 99, threads: [mkThread('t1', 'A', 1)] })).ok, false);
  assert.equal(parseAndValidateChatBackupJson(JSON.stringify({ threads: [] })).ok, false);
  assert.equal(parseAndValidateChatBackupJson('{"threads":[{"id":"t1","title":"A","roleId":"r","messages":[{"id":"m","role":"user","content":"hi","timestamp":1}],"createdAt":1,"updatedAt":1}],"__proto__":{"polluted":true}}').ok, false);
});

test('applyChatBackupRestore merge mode adds new threads, updates newer, keeps newer existing, and deduplicates roles/templates', () => {
  const existingThreads = [
    mkThread('t_same_keep', 'Existing Newer', 5000, 'keep me'),
    mkThread('t_same_update', 'Existing Older', 1000, 'old')
  ];
  const incomingBackup = buildChatBackupPayload({
    threads: [
      mkThread('t_same_keep', 'Incoming Older', 2000, 'older'),
      mkThread('t_same_update', 'Incoming Newer', 9000, 'fresh'),
      mkThread('t_new', 'Brand New', 4000, 'new')
    ],
    customRoles: [mkRole('custom_1', 'Dup'), mkRole('custom_2', 'New Role')],
    customPromptTemplates: [mkTemplate('tpl_a', 'brief', 'Dup'), mkTemplate('tpl_b', 'risks', 'Risks')]
  });

  const res = applyChatBackupRestore({
    existingThreads,
    existingRoles: [mkRole('custom_1', 'Existing')],
    existingTemplates: [mkTemplate('tpl_a', 'brief', 'Existing')],
    backup: incomingBackup,
    mode: 'merge',
    activeThreadId: 't_same_keep'
  });

  assert.equal(res.addedThreads, 1);
  assert.equal(res.updatedThreads, 1);
  assert.equal(res.skippedThreads, 1);
  assert.equal(res.threads.length, 3);
  assert.equal(res.threads.find((t) => t.id === 't_same_keep')?.title, 'Existing Newer');
  assert.equal(res.threads.find((t) => t.id === 't_same_update')?.title, 'Incoming Newer');
  assert.equal(res.addedRoles, 1);
  assert.equal(res.customRoles.length, 2);
  assert.equal(res.addedTemplates, 1);
  assert.equal(res.customPromptTemplates.length, 2);
  assert.equal(res.nextActiveThreadId, 't_same_keep');
  assert.equal(
    formatBackupRestoreSummary(res),
    'Merged 1 new, 1 updated, 1 kept · 1 role · 1 template.'
  );
});

test('applyChatBackupRestore replace mode replaces threads/roles/templates and enforces MAX_CHAT_THREADS cap', () => {
  const manyThreads = Array.from({ length: MAX_CHAT_THREADS + 5 }, (_, i) =>
    mkThread(`t_${i}`, `Thread ${i}`, 1000 + i)
  );
  const backup = buildChatBackupPayload({
    threads: manyThreads,
    customRoles: [mkRole('custom_only', 'Only Role')],
    customPromptTemplates: [mkTemplate('tpl_only', 'only', 'Only Tpl')],
    activeThreadId: `t_${MAX_CHAT_THREADS + 4}`
  });

  const res = applyChatBackupRestore({
    existingThreads: [mkThread('old', 'Old', 100)],
    existingRoles: [mkRole('old_role', 'Old Role')],
    existingTemplates: [mkTemplate('old_tpl', 'old', 'Old Tpl')],
    backup,
    mode: 'replace'
  });

  assert.equal(res.mode, 'replace');
  assert.equal(res.threads.length, MAX_CHAT_THREADS);
  assert.equal(res.customRoles.length, 1);
  assert.equal(res.customRoles[0].id, 'custom_only');
  assert.equal(res.customPromptTemplates.length, 1);
  assert.equal(res.customPromptTemplates[0].command, 'only');
  assert.equal(res.nextActiveThreadId, `t_${MAX_CHAT_THREADS + 4}`);
  assert.match(formatBackupRestoreSummary(res), /^Replaced with 25 threads/);
});
