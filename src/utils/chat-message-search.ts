import {
  parseInlineMarkdown,
  parseMarkdownBlocks,
  type InlineMarkdownToken,
  type TableColumnAlignment
} from './chat-markdown';
import type { ChatMessage } from './chat-drawer';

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
