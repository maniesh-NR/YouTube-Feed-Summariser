import type { ChatMessage, ChatThread } from '../chat-drawer';
import type { ChatBookmarksExportItem } from './collect-and-export';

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


