import type { ChatMessage, ChatThread } from '../chat-drawer';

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

