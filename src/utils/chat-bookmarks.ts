import type { ChatMessage, ChatThread } from './chat-drawer';

export interface ChatBookmarkEntry {
  threadId: string;
  threadTitle: string;
  msgId: string;
  role: 'user' | 'model';
  content: string;
  excerpt: string;
  timestamp: number;
  model?: string;
}

export interface CollectBookmarksOptions {
  scope?: 'all' | 'current';
  activeThreadId?: string;
  query?: string;
}

export function formatBookmarkedMessageExcerpt(content: string, maxLen = 120): string {
  const safeMax = Number.isFinite(maxLen) && maxLen > 8 ? Math.floor(maxLen) : 120;
  const cleaned = String(content || '')
    .replace(/```[\s\S]*?```/g, (block) => {
      const inner = block.replace(/^```[^\n]*\n?/, '').replace(/```$/, '');
      return ` ${inner.trim()} `;
    })
    .replace(/`([^`]*)`/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s+/gm, '')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1')
    .replace(/(\*\*|__|~~)/g, '')
    .replace(/(^|\s)[*_]+(?=\S)/g, '$1')
    .replace(/(?<=\S)[*_]+(?=\s|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (cleaned.length <= safeMax) return cleaned;
  return `${cleaned.slice(0, safeMax - 1).trimEnd()}…`;
}

export function toggleChatMessageStar(
  messages: ChatMessage[],
  msgId: string
): { messages: ChatMessage[]; starred: boolean; found: boolean } {
  if (!Array.isArray(messages) || !msgId) {
    return { messages: Array.isArray(messages) ? messages : [], starred: false, found: false };
  }
  let found = false;
  let nextStarred = false;
  const nextMessages = messages.map((msg) => {
    if (msg.id !== msgId) return msg;
    found = true;
    if (msg.starred) {
      nextStarred = false;
      const { starred: _removed, ...rest } = msg;
      return rest;
    }
    nextStarred = true;
    return { ...msg, starred: true };
  });
  return {
    messages: found ? nextMessages : messages,
    starred: nextStarred,
    found
  };
}

export function countBookmarkedMessages(
  threads: ChatThread[],
  options: { scope?: 'all' | 'current'; activeThreadId?: string } = {}
): number {
  if (!Array.isArray(threads)) return 0;
  const scope = options.scope === 'current' ? 'current' : 'all';
  const activeId = options.activeThreadId || '';
  let count = 0;
  for (const thread of threads) {
    if (!thread || !Array.isArray(thread.messages)) continue;
    if (scope === 'current' && thread.id !== activeId) continue;
    for (const msg of thread.messages) {
      if (msg && msg.starred === true) count++;
    }
  }
  return count;
}

export function collectBookmarkedMessages(
  threads: ChatThread[],
  options: CollectBookmarksOptions = {}
): ChatBookmarkEntry[] {
  if (!Array.isArray(threads)) return [];
  const scope = options.scope === 'current' ? 'current' : 'all';
  const activeId = options.activeThreadId || '';
  const query = String(options.query || '').trim().toLowerCase();

  const entries: ChatBookmarkEntry[] = [];
  for (const thread of threads) {
    if (!thread || !Array.isArray(thread.messages)) continue;
    if (scope === 'current' && thread.id !== activeId) continue;
    for (const msg of thread.messages) {
      if (!msg || msg.starred !== true) continue;
      const excerpt = formatBookmarkedMessageExcerpt(msg.content);
      if (query) {
        const hay = `${thread.title}\n${excerpt}\n${msg.content}\n${msg.model || ''}`.toLowerCase();
        if (!hay.includes(query)) continue;
      }
      entries.push({
        threadId: thread.id,
        threadTitle: thread.title,
        msgId: msg.id,
        role: msg.role,
        content: msg.content,
        excerpt,
        timestamp: msg.timestamp,
        ...(msg.model ? { model: msg.model } : {})
      });
    }
  }

  return entries.sort((a, b) => b.timestamp - a.timestamp);
}

export const BOOKMARKS_EXPORT_APP_VERSION = '2.13.0';
export const BOOKMARKS_EXPORT_SCHEMA_VERSION = 1;

export interface ChatBookmarksExportOptions {
  scope?: 'all' | 'current';
  scopeLabel?: string;
  query?: string;
  exportedAtIso?: string;
}

export interface ChatBookmarksExportItem {
  threadId: string;
  threadTitle: string;
  msgId: string;
  role: 'user' | 'model';
  content: string;
  timestamp: number;
  timestampIso: string;
  model?: string;
}

export interface ChatBookmarksExportPayload {
  export_type: 'ai_chat_bookmarks';
  schema_version: number;
  app_version: string;
  exported_at: string;
  scope: 'all' | 'current';
  query: string;
  bookmark_count: number;
  bookmarks: ChatBookmarksExportItem[];
}

function resolveExportIso(exportedAtIso?: string): string {
  if (typeof exportedAtIso === 'string' && exportedAtIso.trim()) {
    const parsed = Date.parse(exportedAtIso);
    if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  }
  return new Date().toISOString();
}

function escapeYamlDoubleQuoted(value: string): string {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r?\n/g, ' ');
}

function formatUtcTimestamp(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '';
  try {
    return new Date(ms).toISOString().replace('T', ' ').slice(0, 19) + ' UTC';
  } catch {
    return '';
  }
}

export function sanitizeBookmarksExportFilename(
  ext: 'md' | 'json',
  scope: 'all' | 'current' = 'all'
): string {
  const safeExt = ext === 'json' ? 'json' : 'md';
  const suffix = scope === 'current' ? '-thread' : '';
  return `ai-chat-bookmarks${suffix}.${safeExt}`;
}

export function formatBookmarksExportMarkdown(
  entries: ChatBookmarkEntry[],
  options: ChatBookmarksExportOptions = {}
): string {
  const list = Array.isArray(entries) ? entries : [];
  const scope = options.scope === 'current' ? 'current' : 'all';
  const scopeLabel = options.scopeLabel || (scope === 'current' ? 'Current thread' : 'All threads');
  const query = String(options.query || '').trim();
  const exportedAt = resolveExportIso(options.exportedAtIso);

  const frontmatter = [
    '---',
    'export_type: ai_chat_bookmarks',
    `version: "${BOOKMARKS_EXPORT_APP_VERSION}"`,
    `scope: "${escapeYamlDoubleQuoted(scope)}"`,
    `bookmark_count: ${list.length}`,
    `exported_at: "${exportedAt}"`,
    ...(query ? [`filter_query: "${escapeYamlDoubleQuoted(query)}"`] : []),
    '---'
  ];

  const headerLines = [
    '',
    '# Starred AI Chat Bookmarks',
    '',
    `- **Scope**: ${scopeLabel}`,
    `- **Bookmarks**: ${list.length}`,
    ...(query ? [`- **Filter**: \`${query.replace(/`/g, "'")}\``] : []),
    `- **Exported**: ${formatUtcTimestamp(Date.parse(exportedAt))}`
  ];

  if (list.length === 0) {
    return [...frontmatter, ...headerLines, '', '_No bookmarked messages match this export._', ''].join('\n');
  }

  const sections: string[] = [];
  for (let i = 0; i < list.length; i++) {
    const entry = list[i];
    const speaker = entry.role === 'user' ? 'User' : 'Assistant';
    const ts = formatUtcTimestamp(entry.timestamp);
    const metaParts = [
      `**Thread**: ${entry.threadTitle || 'Untitled thread'}`,
      `**Speaker**: ${speaker}`,
      ...(entry.model ? [`**Model**: \`${entry.model}\``] : []),
      ...(ts ? [`**Saved**: ${ts}`] : [])
    ];
    sections.push(
      '',
      '---',
      '',
      `## ${i + 1}. ${entry.threadTitle || 'Untitled thread'} (${speaker})`,
      '',
      metaParts.join(' · '),
      '',
      String(entry.content || '').trim()
    );
  }

  return [...frontmatter, ...headerLines, ...sections, ''].join('\n');
}

export function buildBookmarksExportPayload(
  entries: ChatBookmarkEntry[],
  options: ChatBookmarksExportOptions = {}
): ChatBookmarksExportPayload {
  const list = Array.isArray(entries) ? entries : [];
  const scope = options.scope === 'current' ? 'current' : 'all';
  const query = String(options.query || '').trim();
  const exportedAt = resolveExportIso(options.exportedAtIso);

  const bookmarks: ChatBookmarksExportItem[] = list.map((entry) => ({
    threadId: entry.threadId,
    threadTitle: entry.threadTitle,
    msgId: entry.msgId,
    role: entry.role,
    content: entry.content,
    timestamp: entry.timestamp,
    timestampIso: Number.isFinite(entry.timestamp) && entry.timestamp > 0
      ? new Date(entry.timestamp).toISOString()
      : '',
    ...(entry.model ? { model: entry.model } : {})
  }));

  return {
    export_type: 'ai_chat_bookmarks',
    schema_version: BOOKMARKS_EXPORT_SCHEMA_VERSION,
    app_version: BOOKMARKS_EXPORT_APP_VERSION,
    exported_at: exportedAt,
    scope,
    query,
    bookmark_count: bookmarks.length,
    bookmarks
  };
}

export function serializeBookmarksExportJson(
  entries: ChatBookmarkEntry[],
  options: ChatBookmarksExportOptions = {}
): string {
  return JSON.stringify(buildBookmarksExportPayload(entries, options), null, 2);
}

export interface ChatBookmarksImportParseResult {
  ok: boolean;
  bookmarks: ChatBookmarksExportItem[];
  skippedCount: number;
  error?: string;
}

export interface ChatBookmarksMergeResult {
  threads: ChatThread[];
  starredExistingCount: number;
  restoredMessageCount: number;
  createdThreadCount: number;
  alreadyStarredCount: number;
  totalApplied: number;
}

const MAX_IMPORT_BOOKMARK_ITEMS = 500;
const MAX_IMPORT_TITLE_CHARS = 64;
const MAX_IMPORT_CONTENT_CHARS = 12000;
const MAX_IMPORT_THREADS = 25;
const MAX_IMPORT_MESSAGES = 60;

export function parseAndValidateBookmarksExportJson(rawJson: string): ChatBookmarksImportParseResult {
  const text = String(rawJson || '').trim();
  if (!text) {
    return { ok: false, bookmarks: [], skippedCount: 0, error: 'Paste or select a bookmarks JSON file first.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, bookmarks: [], skippedCount: 0, error: 'Invalid JSON syntax.' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, bookmarks: [], skippedCount: 0, error: 'Bookmarks JSON must be an object.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.export_type !== 'ai_chat_bookmarks') {
    return {
      ok: false,
      bookmarks: [],
      skippedCount: 0,
      error: 'Unrecognized file format. Expected export_type "ai_chat_bookmarks".'
    };
  }
  if (!Array.isArray(obj.bookmarks)) {
    return { ok: false, bookmarks: [], skippedCount: 0, error: 'Missing "bookmarks" array in JSON file.' };
  }

  const bookmarks: ChatBookmarksExportItem[] = [];
  const seen = new Set<string>();
  let skippedCount = 0;

  for (const raw of obj.bookmarks.slice(0, MAX_IMPORT_BOOKMARK_ITEMS)) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      skippedCount++;
      continue;
    }
    const item = raw as Record<string, unknown>;
    const threadId = typeof item.threadId === 'string' ? item.threadId.trim().slice(0, 80) : '';
    const msgId = typeof item.msgId === 'string' ? item.msgId.trim().slice(0, 80) : '';
    const role = item.role === 'user' || item.role === 'model' ? item.role : null;
    const content = typeof item.content === 'string' ? item.content.slice(0, MAX_IMPORT_CONTENT_CHARS) : '';
    if (!threadId || !msgId || !role || !content.trim()) {
      skippedCount++;
      continue;
    }
    const dedupeKey = `${threadId}::${msgId}`;
    if (seen.has(dedupeKey)) {
      skippedCount++;
      continue;
    }
    seen.add(dedupeKey);

    const threadTitle =
      (typeof item.threadTitle === 'string' && item.threadTitle.trim().slice(0, MAX_IMPORT_TITLE_CHARS)) ||
      'Imported bookmarks';
    const rawTs = typeof item.timestamp === 'number' && Number.isFinite(item.timestamp) && item.timestamp > 0
      ? Math.floor(item.timestamp)
      : Date.now();
    const model = typeof item.model === 'string' && item.model.trim() ? item.model.trim().slice(0, 80) : undefined;

    bookmarks.push({
      threadId,
      threadTitle,
      msgId,
      role,
      content,
      timestamp: rawTs,
      timestampIso: new Date(rawTs).toISOString(),
      ...(model ? { model } : {})
    });
  }

  if (bookmarks.length === 0) {
    return {
      ok: false,
      bookmarks: [],
      skippedCount,
      error: 'No valid bookmarked messages found in this JSON file.'
    };
  }

  return { ok: true, bookmarks, skippedCount };
}

export function mergeImportedBookmarksIntoThreads(
  existingThreads: ChatThread[],
  items: ChatBookmarksExportItem[],
  options: {
    fallbackRoleId?: string;
    maxThreads?: number;
    maxMessages?: number;
  } = {}
): ChatBookmarksMergeResult {
  const maxThreads = options.maxThreads && options.maxThreads > 0 ? options.maxThreads : MAX_IMPORT_THREADS;
  const maxMessages = options.maxMessages && options.maxMessages > 0 ? options.maxMessages : MAX_IMPORT_MESSAGES;
  const fallbackRoleId = options.fallbackRoleId || 'preset_research';

  const clonedThreads: ChatThread[] = (Array.isArray(existingThreads) ? existingThreads : []).map((t) => ({
    ...t,
    messages: Array.isArray(t.messages) ? t.messages.map((m) => ({ ...m })) : []
  }));
  const byId = new Map<string, ChatThread>();
  for (const t of clonedThreads) {
    byId.set(t.id, t);
  }

  let starredExistingCount = 0;
  let restoredMessageCount = 0;
  let createdThreadCount = 0;
  let alreadyStarredCount = 0;

  for (const item of Array.isArray(items) ? items : []) {
    let thread = byId.get(item.threadId);
    if (!thread) {
      thread = {
        id: item.threadId,
        title: item.threadTitle || 'Imported bookmarks',
        roleId: fallbackRoleId,
        messages: [],
        createdAt: item.timestamp,
        updatedAt: item.timestamp
      };
      clonedThreads.push(thread);
      byId.set(thread.id, thread);
      createdThreadCount++;
    }

    const existingMsg = thread.messages.find((m) => m.id === item.msgId);
    if (existingMsg) {
      if (existingMsg.starred === true) {
        alreadyStarredCount++;
      } else {
        existingMsg.starred = true;
        starredExistingCount++;
      }
      continue;
    }

    const restoredMsg: ChatMessage = {
      id: item.msgId,
      role: item.role,
      content: item.content,
      timestamp: item.timestamp,
      starred: true,
      ...(item.model ? { model: item.model } : {})
    };
    thread.messages.push(restoredMsg);
    thread.messages.sort((a, b) => a.timestamp - b.timestamp);
    if (thread.messages.length > maxMessages) {
      // Keep starred messages prioritized when trimming excess
      const unstarredIdx = thread.messages.findIndex((m) => !m.starred);
      if (unstarredIdx >= 0) {
        thread.messages.splice(unstarredIdx, 1);
      } else {
        thread.messages = thread.messages.slice(-maxMessages);
      }
    }
    if (item.timestamp > thread.updatedAt) {
      thread.updatedAt = item.timestamp;
    }
    restoredMessageCount++;
  }

  const sorted = clonedThreads.sort((a, b) => {
    const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
    if (pinDiff !== 0) return pinDiff;
    return (b.updatedAt || 0) - (a.updatedAt || 0);
  });

  // Preserve threads that contain imported bookmarks if capping to maxThreads
  const importedThreadIds = new Set((Array.isArray(items) ? items : []).map((i) => i.threadId));
  let finalThreads = sorted;
  if (sorted.length > maxThreads) {
    const kept: ChatThread[] = [];
    for (const t of sorted) {
      if (kept.length < maxThreads || importedThreadIds.has(t.id)) {
        kept.push(t);
      }
    }
    finalThreads = kept.slice(0, maxThreads);
    if (finalThreads.length < kept.length) {
      // Drop oldest un-imported first
      finalThreads = [
        ...kept.filter((t) => importedThreadIds.has(t.id)),
        ...kept.filter((t) => !importedThreadIds.has(t.id))
      ].slice(0, maxThreads);
    }
  }

  return {
    threads: finalThreads,
    starredExistingCount,
    restoredMessageCount,
    createdThreadCount,
    alreadyStarredCount,
    totalApplied: starredExistingCount + restoredMessageCount
  };
}

export function formatBookmarksImportSummary(result: ChatBookmarksMergeResult): string {
  if (result.totalApplied === 0 && result.alreadyStarredCount > 0) {
    return `All ${result.alreadyStarredCount} bookmark${result.alreadyStarredCount === 1 ? '' : 's'} already starred.`;
  }
  const parts: string[] = [];
  if (result.starredExistingCount > 0) {
    parts.push(`${result.starredExistingCount} starred`);
  }
  if (result.restoredMessageCount > 0) {
    const threadNote =
      result.createdThreadCount > 0
        ? ` in ${result.createdThreadCount} new thread${result.createdThreadCount === 1 ? '' : 's'}`
        : '';
    parts.push(`${result.restoredMessageCount} restored${threadNote}`);
  }
  if (result.alreadyStarredCount > 0) {
    parts.push(`${result.alreadyStarredCount} already starred`);
  }
  return `Merged ${result.totalApplied} bookmark${result.totalApplied === 1 ? '' : 's'}${parts.length ? ` (${parts.join(', ')})` : ''}.`;
}


