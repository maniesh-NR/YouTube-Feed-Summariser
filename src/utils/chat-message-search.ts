import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
  type InlineMarkdownToken,
  type TableColumnAlignment
} from './chat-markdown';
import type { ChatMessage, ChatThread } from './chat-drawer';

export interface SearchTextSegment {
  text: string;
  isMatch: boolean;
  localMatchIndex: number;
}

export type HighlightedInlineToken =
  | { type: 'text' | 'code' | 'bold' | 'italic' | 'strike'; segments: SearchTextSegment[] }
  | { type: 'link'; href: string; segments: SearchTextSegment[] };

export type HighlightedMarkdownBlock =
  | { type: 'code'; lang: string; code: string; closed: boolean; codeSegments: SearchTextSegment[] }
  | { type: 'heading'; level: 1 | 2 | 3; tokens: HighlightedInlineToken[] }
  | { type: 'blockquote'; lines: HighlightedInlineToken[][] }
  | { type: 'checklist'; items: Array<{ checked: boolean; tokens: HighlightedInlineToken[] }> }
  | { type: 'ul'; items: HighlightedInlineToken[][] }
  | { type: 'ol'; start: number; items: HighlightedInlineToken[][] }
  | {
      type: 'table';
      headers: HighlightedInlineToken[][];
      alignments: TableColumnAlignment[];
      rows: HighlightedInlineToken[][][];
    }
  | { type: 'hr' }
  | { type: 'paragraph'; lines: HighlightedInlineToken[][] }
  | { type: 'spacer' };

export interface ThreadMessageMatch {
  msgId: string;
  msgIndex: number;
  role: 'user' | 'model';
  localIndex: number;
  globalIndex: number;
}

export interface ThreadMessageMatchBucket {
  count: number;
  startGlobalIndex: number;
}

export interface ThreadMessageSearchResult {
  query: string;
  totalMatches: number;
  matches: ThreadMessageMatch[];
  perMessageCounts: Record<string, ThreadMessageMatchBucket>;
}

export interface CrossThreadMessageHit {
  threadId: string;
  threadTitle: string;
  msgId: string;
  msgIndex: number;
  role: 'user' | 'model';
  matchCount: number;
  snippet: string;
  snippetSegments: SearchTextSegment[];
  timestamp: number;
}

export interface CrossThreadSearchGroup {
  threadId: string;
  threadTitle: string;
  totalMatches: number;
  hits: CrossThreadMessageHit[];
}

export interface CrossThreadSearchResult {
  query: string;
  totalMatches: number;
  totalMessages: number;
  groups: CrossThreadSearchGroup[];
}

/**
 * Splits a plain string into non-overlapping case-insensitive substring match segments.
 * Local match indices start at `startIndex`.
 */
export function splitTextBySearchQuery(
  text: string,
  rawQuery: string,
  startIndex = 0
): SearchTextSegment[] {
  const value = String(text ?? '');
  const query = String(rawQuery || '').trim();
  if (!value || !query) {
    return value ? [{ text: value, isMatch: false, localMatchIndex: -1 }] : [];
  }

  const lowerValue = value.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const qLen = lowerQuery.length;
  const segments: SearchTextSegment[] = [];
  let cursor = 0;
  let matchIdx = Math.max(0, Math.floor(startIndex));

  while (cursor < value.length) {
    const foundAt = lowerValue.indexOf(lowerQuery, cursor);
    if (foundAt === -1) {
      segments.push({ text: value.slice(cursor), isMatch: false, localMatchIndex: -1 });
      break;
    }
    if (foundAt > cursor) {
      segments.push({ text: value.slice(cursor, foundAt), isMatch: false, localMatchIndex: -1 });
    }
    segments.push({
      text: value.slice(foundAt, foundAt + qLen),
      isMatch: true,
      localMatchIndex: matchIdx
    });
    matchIdx += 1;
    cursor = foundAt + qLen;
  }

  return segments;
}

function tokenizeHighlightedInline(
  text: string,
  query: string,
  counter: { nextLocalIdx: number }
): HighlightedInlineToken[] {
  const rawTokens: InlineMarkdownToken[] = parseInlineMarkdown(text);
  return rawTokens.map((tok) => {
    const sourceText = tok.type === 'link' ? tok.label : tok.value;
    const segments = splitTextBySearchQuery(sourceText, query, counter.nextLocalIdx);
    for (const seg of segments) {
      if (seg.isMatch) counter.nextLocalIdx += 1;
    }
    if (tok.type === 'link') {
      return { type: 'link', href: tok.href, segments };
    }
    return { type: tok.type, segments };
  });
}

/**
 * Parses Markdown once and pre-assigns deterministic local match indices across every visible
 * block and inline span (zero innerHTML). Ensures rendered `<mark>` counts and global search
 * navigation stay 100% consistent.
 */
export function buildHighlightedMarkdownBlocks(
  rawText: string,
  rawQuery: string
): { blocks: HighlightedMarkdownBlock[]; totalMatches: number } {
  const query = String(rawQuery || '').trim();
  const parsed = parseMarkdownBlocks(rawText);
  const counter = { nextLocalIdx: 0 };

  const blocks: HighlightedMarkdownBlock[] = parsed.map((block) => {
    if (block.type === 'spacer') return { type: 'spacer' };
    if (block.type === 'hr') return { type: 'hr' };
    if (block.type === 'code') {
      const codeSegments = splitTextBySearchQuery(block.code, query, counter.nextLocalIdx);
      for (const seg of codeSegments) {
        if (seg.isMatch) counter.nextLocalIdx += 1;
      }
      return {
        type: 'code',
        lang: block.lang,
        code: block.code,
        closed: block.closed,
        codeSegments
      };
    }
    if (block.type === 'heading') {
      return {
        type: 'heading',
        level: block.level,
        tokens: tokenizeHighlightedInline(block.text, query, counter)
      };
    }
    if (block.type === 'blockquote') {
      return {
        type: 'blockquote',
        lines: block.lines.map((ln) => tokenizeHighlightedInline(ln, query, counter))
      };
    }
    if (block.type === 'checklist') {
      return {
        type: 'checklist',
        items: block.items.map((item) => ({
          checked: item.checked,
          tokens: tokenizeHighlightedInline(item.text, query, counter)
        }))
      };
    }
    if (block.type === 'ul') {
      return {
        type: 'ul',
        items: block.items.map((item) => tokenizeHighlightedInline(item, query, counter))
      };
    }
    if (block.type === 'ol') {
      return {
        type: 'ol',
        start: block.start,
        items: block.items.map((item) => tokenizeHighlightedInline(item, query, counter))
      };
    }
    if (block.type === 'table') {
      return {
        type: 'table',
        headers: block.headers.map((h) => tokenizeHighlightedInline(h, query, counter)),
        alignments: block.alignments,
        rows: block.rows.map((row) =>
          row.map((cell) => tokenizeHighlightedInline(cell, query, counter))
        )
      };
    }
    return {
      type: 'paragraph',
      lines: block.lines.map((ln) => tokenizeHighlightedInline(ln, query, counter))
    };
  });

  return { blocks, totalMatches: counter.nextLocalIdx };
}

/**
 * Scans all messages in an active conversation thread and returns indexed match coordinates
 * aligned with Markdown-rendered visible highlights.
 */
export function findThreadMessageMatches(
  messages: ChatMessage[],
  rawQuery: string
): ThreadMessageSearchResult {
  const query = String(rawQuery || '').trim();
  if (!query || !Array.isArray(messages) || messages.length === 0) {
    return {
      query,
      totalMatches: 0,
      matches: [],
      perMessageCounts: {}
    };
  }

  const matches: ThreadMessageMatch[] = [];
  const perMessageCounts: Record<string, ThreadMessageMatchBucket> = {};
  let globalIndex = 0;

  for (let msgIndex = 0; msgIndex < messages.length; msgIndex += 1) {
    const msg = messages[msgIndex];
    if (!msg || typeof msg.content !== 'string' || !msg.content) continue;
    const { totalMatches } = buildHighlightedMarkdownBlocks(msg.content, query);
    if (totalMatches <= 0) continue;

    perMessageCounts[msg.id] = {
      count: totalMatches,
      startGlobalIndex: globalIndex
    };
    for (let localIndex = 0; localIndex < totalMatches; localIndex += 1) {
      matches.push({
        msgId: msg.id,
        msgIndex,
        role: msg.role,
        localIndex,
        globalIndex
      });
      globalIndex += 1;
    }
  }

  return {
    query,
    totalMatches: matches.length,
    matches,
    perMessageCounts
  };
}

export function stepThreadSearchMatchIndex(
  currentIndex: number,
  totalMatches: number,
  delta: number
): number {
  if (!Number.isFinite(totalMatches) || totalMatches <= 0) return -1;
  const total = Math.floor(totalMatches);
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const base =
    Number.isFinite(currentIndex) && currentIndex >= 0 && currentIndex < total
      ? Math.floor(currentIndex)
      : step < 0
      ? 0
      : -1;
  return (((base + step) % total) + total) % total;
}

export function resolveThreadSearchSummary(
  activeIndex: number,
  totalMatches: number,
  rawQuery: string
): string {
  const query = String(rawQuery || '').trim();
  if (!query) return '';
  if (!Number.isFinite(totalMatches) || totalMatches <= 0) return 'No matches';
  const total = Math.floor(totalMatches);
  const clamped = Math.max(0, Math.min(total - 1, Math.floor(activeIndex)));
  return `${clamped + 1} of ${total}`;
}

/**
 * Strips light Markdown syntax while preserving identifiers (e.g. inline_code) and returns
 * a compact single-line excerpt centered around the first case-insensitive match.
 */
export function buildSearchSnippet(
  rawText: string,
  rawQuery: string,
  radius = 48
): { snippet: string; segments: SearchTextSegment[] } {
  const cleaned = String(rawText ?? '')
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

  const query = String(rawQuery || '').trim();
  const safeRadius = Number.isFinite(radius) && radius >= 12 ? Math.floor(radius) : 48;
  if (!cleaned) return { snippet: '', segments: [] };
  if (!query) {
    const snippet = cleaned.length > safeRadius * 2 ? `${cleaned.slice(0, safeRadius * 2 - 1).trimEnd()}…` : cleaned;
    return { snippet, segments: splitTextBySearchQuery(snippet, '') };
  }

  const lowerCleaned = cleaned.toLowerCase();
  const lowerQuery = query.toLowerCase();
  const hitIdx = lowerCleaned.indexOf(lowerQuery);
  if (hitIdx === -1) {
    const snippet = cleaned.length > safeRadius * 2 ? `${cleaned.slice(0, safeRadius * 2 - 1).trimEnd()}…` : cleaned;
    return { snippet, segments: splitTextBySearchQuery(snippet, query) };
  }

  const start = Math.max(0, hitIdx - safeRadius);
  const end = Math.min(cleaned.length, hitIdx + lowerQuery.length + safeRadius);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < cleaned.length ? '…' : '';
  const snippet = `${prefix}${cleaned.slice(start, end).trim()}${suffix}`;
  return {
    snippet,
    segments: splitTextBySearchQuery(snippet, query)
  };
}

/**
 * Searches messages across all conversation threads using a fast substring pre-filter
 * before exact Markdown-aligned match counting. Groups hits by thread with the active
 * thread prioritized first.
 */
export function findCrossThreadMessageMatches(
  threads: ChatThread[],
  rawQuery: string,
  options: { activeThreadId?: string } = {}
): CrossThreadSearchResult {
  const query = String(rawQuery || '').trim();
  if (!query || !Array.isArray(threads) || threads.length === 0) {
    return { query, totalMatches: 0, totalMessages: 0, groups: [] };
  }

  const lowerQuery = query.toLowerCase();
  const activeId = options.activeThreadId || '';
  const rawGroups: Array<{ group: CrossThreadSearchGroup; isActive: boolean; updatedAt: number }> = [];
  let totalMatches = 0;
  let totalMessages = 0;

  for (const thread of threads) {
    if (!thread || !Array.isArray(thread.messages) || thread.messages.length === 0) continue;
    const hits: CrossThreadMessageHit[] = [];
    let threadMatchTotal = 0;

    for (let msgIndex = 0; msgIndex < thread.messages.length; msgIndex += 1) {
      const msg = thread.messages[msgIndex];
      if (!msg || typeof msg.content !== 'string' || !msg.content) continue;
      if (!msg.content.toLowerCase().includes(lowerQuery)) continue;

      const { totalMatches: count } = buildHighlightedMarkdownBlocks(msg.content, query);
      if (count <= 0) continue;

      const { snippet, segments } = buildSearchSnippet(msg.content, query, 46);
      hits.push({
        threadId: thread.id,
        threadTitle: thread.title,
        msgId: msg.id,
        msgIndex,
        role: msg.role,
        matchCount: count,
        snippet,
        snippetSegments: segments,
        timestamp: msg.timestamp
      });
      threadMatchTotal += count;
    }

    if (hits.length > 0) {
      totalMatches += threadMatchTotal;
      totalMessages += hits.length;
      rawGroups.push({
        isActive: thread.id === activeId,
        updatedAt: typeof thread.updatedAt === 'number' ? thread.updatedAt : 0,
        group: {
          threadId: thread.id,
          threadTitle: thread.title,
          totalMatches: threadMatchTotal,
          hits
        }
      });
    }
  }

  rawGroups.sort((a, b) => {
    if (a.isActive !== b.isActive) return a.isActive ? -1 : 1;
    if (b.group.totalMatches !== a.group.totalMatches) {
      return b.group.totalMatches - a.group.totalMatches;
    }
    return b.updatedAt - a.updatedAt;
  });

  return {
    query,
    totalMatches,
    totalMessages,
    groups: rawGroups.map((entry) => entry.group)
  };
}

