import {
  DEFAULT_CHAT_ROLE_ID,
  MAX_CHAT_THREADS,
  MAX_CUSTOM_ROLES,
  MAX_PROMPT_TEMPLATES,
  normalizeChatThreads,
  normalizeCustomRoles,
  normalizePromptTemplates,
  sortChatThreads,
  type ChatPromptTemplate,
  type ChatSystemRole,
  type ChatThread
} from './chat-drawer';

export const CHAT_BACKUP_APP_ID = 'youtube-feed-summariser';
export const CHAT_BACKUP_EXPORT_TYPE = 'ai_chat_backup';
export const CHAT_BACKUP_SCHEMA_VERSION = 1;
export const CHAT_BACKUP_APP_VERSION = '2.13.0';

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export type ChatBackupRestoreMode = 'merge' | 'replace';

export interface ChatBackupPayload {
  app: typeof CHAT_BACKUP_APP_ID;
  export_type: typeof CHAT_BACKUP_EXPORT_TYPE;
  version: string;
  schemaVersion: number;
  exportedAt: string;
  threads: ChatThread[];
  customRoles: ChatSystemRole[];
  customPromptTemplates: ChatPromptTemplate[];
  meta: {
    activeThreadId?: string;
    selectedModel?: string;
    threadCount: number;
    messageCount: number;
    customRoleCount: number;
    customTemplateCount: number;
  };
}

export interface ChatBackupParseResult {
  ok: boolean;
  error?: string;
  backup?: ChatBackupPayload;
}

export interface ChatBackupRestoreResult {
  threads: ChatThread[];
  customRoles: ChatSystemRole[];
  customPromptTemplates: ChatPromptTemplate[];
  nextActiveThreadId: string;
  addedThreads: number;
  updatedThreads: number;
  skippedThreads: number;
  addedRoles: number;
  addedTemplates: number;
  mode: ChatBackupRestoreMode;
}

function hasUnsafePrototypeKey(value: unknown, seen = new WeakSet<object>()): boolean {
  if (!value || typeof value !== 'object') return false;
  if (seen.has(value as object)) return false;
  seen.add(value as object);
  if (Array.isArray(value)) {
    for (const item of value) {
      if (hasUnsafePrototypeKey(item, seen)) return true;
    }
    return false;
  }
  const obj = value as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (DANGEROUS_KEYS.has(key)) return true;
    if (hasUnsafePrototypeKey(obj[key], seen)) return true;
  }
  return false;
}

export function sanitizeBackupJsonFilename(prefix = 'ai-chat-backup'): string {
  const safePrefix = String(prefix || 'ai-chat-backup')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'ai-chat-backup';
  const dateStamp = new Date().toISOString().slice(0, 10);
  return `${safePrefix}-${dateStamp}.json`;
}

export function buildChatBackupPayload(input: {
  threads: ChatThread[];
  customRoles?: ChatSystemRole[];
  customPromptTemplates?: ChatPromptTemplate[];
  activeThreadId?: string;
  selectedModel?: string;
  exportedAt?: string;
}): ChatBackupPayload {
  const threads = sortChatThreads(normalizeChatThreads(input.threads || [])).slice(0, MAX_CHAT_THREADS);
  const customRoles = normalizeCustomRoles(input.customRoles || []).slice(0, MAX_CUSTOM_ROLES);
  const customPromptTemplates = normalizePromptTemplates(input.customPromptTemplates || []).slice(
    0,
    MAX_PROMPT_TEMPLATES
  );
  const messageCount = threads.reduce((sum, t) => sum + t.messages.length, 0);
  const exportedAt =
    typeof input.exportedAt === 'string' && input.exportedAt.trim()
      ? input.exportedAt.trim()
      : new Date().toISOString();

  return {
    app: CHAT_BACKUP_APP_ID,
    export_type: CHAT_BACKUP_EXPORT_TYPE,
    version: CHAT_BACKUP_APP_VERSION,
    schemaVersion: CHAT_BACKUP_SCHEMA_VERSION,
    exportedAt,
    threads,
    customRoles,
    customPromptTemplates,
    meta: {
      ...(input.activeThreadId ? { activeThreadId: input.activeThreadId } : {}),
      ...(input.selectedModel ? { selectedModel: input.selectedModel } : {}),
      threadCount: threads.length,
      messageCount,
      customRoleCount: customRoles.length,
      customTemplateCount: customPromptTemplates.length
    }
  };
}

export function serializeChatBackupJson(payload: ChatBackupPayload): string {
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateChatBackupJson(rawText: string): ChatBackupParseResult {
  const trimmed = String(rawText || '').trim();
  if (!trimmed) {
    return { ok: false, error: 'Backup JSON is empty. Paste valid JSON or choose a backup file.' };
  }
  if (trimmed.length > 5_000_000) {
    return { ok: false, error: 'Backup file exceeds the 5 MB safety limit.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please check the backup contents.' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup JSON must be an object containing a threads array.' };
  }

  if (hasUnsafePrototypeKey(parsed)) {
    return { ok: false, error: 'Backup rejected due to unsafe property keys.' };
  }

  const obj = parsed as Record<string, unknown>;
  if (obj.export_type !== undefined && obj.export_type !== CHAT_BACKUP_EXPORT_TYPE) {
    return {
      ok: false,
      error: `Unsupported backup type "${String(obj.export_type).slice(0, 40)}". Expected "${CHAT_BACKUP_EXPORT_TYPE}".`
    };
  }

  if (obj.schemaVersion !== undefined) {
    const schemaNum = Number(obj.schemaVersion);
    if (!Number.isInteger(schemaNum) || schemaNum < 1 || schemaNum > CHAT_BACKUP_SCHEMA_VERSION) {
      return {
        ok: false,
        error: `Unsupported backup schema version (${String(obj.schemaVersion).slice(0, 20)}).`
      };
    }
  }

  if (!Array.isArray(obj.threads)) {
    return { ok: false, error: 'Backup JSON is missing a valid "threads" array.' };
  }

  const threads = sortChatThreads(normalizeChatThreads(obj.threads)).slice(0, MAX_CHAT_THREADS);
  if (threads.length === 0) {
    return { ok: false, error: 'No valid conversation threads were found in this backup.' };
  }

  const customRoles = normalizeCustomRoles(obj.customRoles || []).slice(0, MAX_CUSTOM_ROLES);
  const customPromptTemplates = normalizePromptTemplates(obj.customPromptTemplates || []).slice(
    0,
    MAX_PROMPT_TEMPLATES
  );

  const metaObj =
    obj.meta && typeof obj.meta === 'object' && !Array.isArray(obj.meta)
      ? (obj.meta as Record<string, unknown>)
      : {};

  const backup = buildChatBackupPayload({
    threads,
    customRoles,
    customPromptTemplates,
    activeThreadId:
      typeof metaObj.activeThreadId === 'string' && metaObj.activeThreadId.trim()
        ? metaObj.activeThreadId.trim().slice(0, 80)
        : undefined,
    selectedModel:
      typeof metaObj.selectedModel === 'string' && metaObj.selectedModel.trim()
        ? metaObj.selectedModel.trim().slice(0, 80)
        : undefined,
    exportedAt:
      typeof obj.exportedAt === 'string' && obj.exportedAt.trim()
        ? obj.exportedAt.trim()
        : new Date().toISOString()
  });

  return { ok: true, backup };
}

export function applyChatBackupRestore(input: {
  existingThreads: ChatThread[];
  existingRoles: ChatSystemRole[];
  existingTemplates: ChatPromptTemplate[];
  backup: ChatBackupPayload;
  mode: ChatBackupRestoreMode;
  activeThreadId?: string;
  fallbackRoleId?: string;
}): ChatBackupRestoreResult {
  const mode: ChatBackupRestoreMode = input.mode === 'replace' ? 'replace' : 'merge';
  const fallbackRoleId = input.fallbackRoleId || DEFAULT_CHAT_ROLE_ID;

  const incomingThreads = sortChatThreads(normalizeChatThreads(input.backup.threads)).slice(
    0,
    MAX_CHAT_THREADS
  );
  const incomingRoles = normalizeCustomRoles(input.backup.customRoles || []).slice(
    0,
    MAX_CUSTOM_ROLES
  );
  const incomingTemplates = normalizePromptTemplates(
    input.backup.customPromptTemplates || []
  ).slice(0, MAX_PROMPT_TEMPLATES);

  if (mode === 'replace') {
    const nextThreads = incomingThreads.length > 0 ? incomingThreads : input.existingThreads;
    const desiredActive = input.backup.meta.activeThreadId;
    const nextActiveThreadId = nextThreads.some((t) => t.id === desiredActive)
      ? (desiredActive as string)
      : nextThreads[0]?.id || input.activeThreadId || '';
    return {
      threads: nextThreads,
      customRoles: incomingRoles.slice(0, MAX_CUSTOM_ROLES),
      customPromptTemplates: incomingTemplates.slice(0, MAX_PROMPT_TEMPLATES),
      nextActiveThreadId,
      addedThreads: nextThreads.length,
      updatedThreads: 0,
      skippedThreads: 0,
      addedRoles: incomingRoles.length,
      addedTemplates: incomingTemplates.length,
      mode: 'replace'
    };
  }

  // Merge mode: match by thread id, prefer newer updatedAt (or more messages on timestamp tie).
  const byId = new Map<string, ChatThread>();
  for (const existing of normalizeChatThreads(input.existingThreads)) {
    byId.set(existing.id, existing);
  }

  let addedThreads = 0;
  let updatedThreads = 0;
  let skippedThreads = 0;

  for (const candidate of incomingThreads) {
    const current = byId.get(candidate.id);
    if (!current) {
      byId.set(candidate.id, {
        ...candidate,
        roleId: candidate.roleId || fallbackRoleId
      });
      addedThreads++;
    } else if (
      candidate.updatedAt > current.updatedAt ||
      (candidate.updatedAt === current.updatedAt && candidate.messages.length > current.messages.length)
    ) {
      byId.set(candidate.id, {
        ...candidate,
        roleId: candidate.roleId || current.roleId || fallbackRoleId
      });
      updatedThreads++;
    } else {
      skippedThreads++;
    }
  }

  const mergedThreads = sortChatThreads(Array.from(byId.values())).slice(0, MAX_CHAT_THREADS);

  const existingRoles = normalizeCustomRoles(input.existingRoles);
  const roleIds = new Set(existingRoles.map((r) => r.id));
  const mergedRoles = [...existingRoles];
  let addedRoles = 0;
  for (const role of incomingRoles) {
    if (mergedRoles.length >= MAX_CUSTOM_ROLES) break;
    if (!roleIds.has(role.id)) {
      roleIds.add(role.id);
      mergedRoles.push(role);
      addedRoles++;
    }
  }

  const existingTemplates = normalizePromptTemplates(input.existingTemplates);
  const templateKeys = new Set(existingTemplates.map((t) => t.command.toLowerCase()));
  const mergedTemplates = [...existingTemplates];
  let addedTemplates = 0;
  for (const tpl of incomingTemplates) {
    if (mergedTemplates.length >= MAX_PROMPT_TEMPLATES) break;
    const key = tpl.command.toLowerCase();
    if (!templateKeys.has(key)) {
      templateKeys.add(key);
      mergedTemplates.push(tpl);
      addedTemplates++;
    }
  }

  const preferredActive = input.activeThreadId || input.backup.meta.activeThreadId;
  const nextActiveThreadId = mergedThreads.some((t) => t.id === preferredActive)
    ? (preferredActive as string)
    : mergedThreads[0]?.id || '';

  return {
    threads: mergedThreads,
    customRoles: mergedRoles,
    customPromptTemplates: mergedTemplates,
    nextActiveThreadId,
    addedThreads,
    updatedThreads,
    skippedThreads,
    addedRoles,
    addedTemplates,
    mode: 'merge'
  };
}

export function formatBackupRestoreSummary(res: ChatBackupRestoreResult): string {
  const parts: string[] = [];
  if (res.mode === 'replace') {
    parts.push(`Replaced with ${res.threads.length} ${res.threads.length === 1 ? 'thread' : 'threads'}`);
  } else {
    parts.push(
      `Merged ${res.addedThreads} new, ${res.updatedThreads} updated${res.skippedThreads > 0 ? `, ${res.skippedThreads} kept` : ''}`
    );
  }
  if (res.addedRoles > 0) {
    parts.push(`${res.addedRoles} ${res.addedRoles === 1 ? 'role' : 'roles'}`);
  }
  if (res.addedTemplates > 0) {
    parts.push(`${res.addedTemplates} ${res.addedTemplates === 1 ? 'template' : 'templates'}`);
  }
  return `${parts.join(' · ')}.`;
}
