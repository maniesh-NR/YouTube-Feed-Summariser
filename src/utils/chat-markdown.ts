export type TableColumnAlignment = 'left' | 'center' | 'right' | 'none';

export type MarkdownBlock =
  | { type: 'code'; lang: string; code: string; closed: boolean }
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'checklist'; items: Array<{ checked: boolean; text: string }> }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[]; start: number }
  | { type: 'table'; headers: string[]; alignments: TableColumnAlignment[]; rows: string[][] }
  | { type: 'hr' }
  | { type: 'paragraph'; lines: string[] }
  | { type: 'spacer' };

export type InlineMarkdownToken =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'strike'; value: string }
  | { type: 'link'; label: string; href: string };

const CHECKLIST_LINE_RE = /^[-*•]\s+\[([ xX])\]\s+(.*)$/;
const FENCE_OPEN_RE = /^\s*```([a-zA-Z0-9_+#.-]*)\s*$/;
const HR_RE = /^(?:---+|\*\*\*+|___+)$/;
const HEADING_RE = /^(#{1,3})\s+(.+)$/;
const BLOCKQUOTE_RE = /^>\s?/;
const UL_RE = /^[-*•]\s+/;
const OL_RE = /^(\d+)\.\s+(.+)$/;

/**
 * Strictly allows only credential-free http/https absolute URLs.
 * Rejects javascript:, data:, vbscript:, file:, blob:, protocol-relative, and malformed URLs.
 */
export function isSafeMarkdownUrl(rawUrl: string): string | null {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.startsWith('//')) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

/**
 * Splits a Markdown table row into trimmed cell strings while preserving pipes inside `inline code`
 * spans and escaped `\|` sequences.
 */
export function splitMarkdownTableCells(rawRow: string): string[] {
  let s = String(rawRow || '').trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);

  const cells: string[] = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < s.length; i += 1) {
    const ch = s[i];
    if (ch === '\\' && s[i + 1] === '|') {
      cur += '|';
      i += 1;
      continue;
    }
    if (ch === '`') {
      inCode = !inCode;
      cur += ch;
      continue;
    }
    if (ch === '|' && !inCode) {
      cells.push(cur.trim());
      cur = '';
      continue;
    }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function parseTableSeparatorRow(rawLine: string, expectedCols: number): TableColumnAlignment[] | null {
  const trimmed = String(rawLine || '').trim();
  if (!trimmed.includes('|') || !trimmed.includes('-')) return null;
  const cells = splitMarkdownTableCells(trimmed);
  if (cells.length !== expectedCols || cells.length === 0) return null;

  const alignments: TableColumnAlignment[] = [];
  for (const cell of cells) {
    if (!/^:?-{2,}:?$/.test(cell)) return null;
    const left = cell.startsWith(':');
    const right = cell.endsWith(':');
    if (left && right) alignments.push('center');
    else if (left) alignments.push('left');
    else if (right) alignments.push('right');
    else alignments.push('none');
  }
  return alignments;
}

function isMarkdownTableStart(lines: string[], index: number): boolean {
  if (index + 1 >= lines.length) return false;
  const headerLine = lines[index].trim();
  if (!headerLine || !headerLine.includes('|')) return false;
  const headers = splitMarkdownTableCells(headerLine);
  if (headers.length === 0 || headers.every((c) => c === '')) return false;
  return parseTableSeparatorRow(lines[index + 1], headers.length) !== null;
}

/**
 * Pure block-level Markdown parser designed for safe JSX rendering (zero innerHTML).
 * Supports fenced code blocks (including unclosed fences while streaming), GFM tables,
 * task checklists, headings, blockquotes, unordered/ordered lists, horizontal rules,
 * paragraphs, and blank spacers.
 */
export function parseMarkdownBlocks(rawText: string): MarkdownBlock[] {
  const normalized = String(rawText || '').replace(/\r\n?/g, '\n');
  if (!normalized) return [];

  const lines = normalized.split('\n');
  const blocks: MarkdownBlock[] = [];

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    // Fenced code block: ```lang ... ```
    const openFence = FENCE_OPEN_RE.exec(line);
    if (openFence) {
      const lang = openFence[1] || '';
      const codeLines: string[] = [];
      let closed = false;
      i += 1;
      while (i < lines.length) {
        if (/^\s*```\s*$/.test(lines[i])) {
          closed = true;
          i += 1;
          break;
        }
        codeLines.push(lines[i]);
        i += 1;
      }
      blocks.push({ type: 'code', lang, code: codeLines.join('\n'), closed });
      continue;
    }

    // Blank spacer line
    if (!trimmed) {
      if (blocks.length > 0 && blocks[blocks.length - 1].type !== 'spacer') {
        blocks.push({ type: 'spacer' });
      }
      i += 1;
      continue;
    }

    // Horizontal rule
    if (HR_RE.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // GFM Pipe Table
    if (isMarkdownTableStart(lines, i)) {
      const headers = splitMarkdownTableCells(trimmed);
      const alignments = parseTableSeparatorRow(lines[i + 1], headers.length) || headers.map(() => 'none');
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length) {
        const rowTrim = lines[i].trim();
        if (!rowTrim || !rowTrim.includes('|')) break;
        if (FENCE_OPEN_RE.test(lines[i]) || HR_RE.test(rowTrim) || HEADING_RE.test(rowTrim)) break;
        const parsedCells = splitMarkdownTableCells(rowTrim);
        const normalizedRow = headers.map((_, idx) => parsedCells[idx] ?? '');
        rows.push(normalizedRow);
        i += 1;
      }
      blocks.push({ type: 'table', headers, alignments, rows });
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = HEADING_RE.exec(trimmed);
    if (headingMatch) {
      blocks.push({
        type: 'heading',
        level: headingMatch[1].length as 1 | 2 | 3,
        text: headingMatch[2].trim()
      });
      i += 1;
      continue;
    }

    // Blockquote (> ...)
    if (BLOCKQUOTE_RE.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && BLOCKQUOTE_RE.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(BLOCKQUOTE_RE, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // GFM Task Checklist (- [ ] / - [x])
    if (CHECKLIST_LINE_RE.test(trimmed)) {
      const items: Array<{ checked: boolean; text: string }> = [];
      while (i < lines.length) {
        const m = CHECKLIST_LINE_RE.exec(lines[i].trim());
        if (!m) break;
        items.push({
          checked: m[1].toLowerCase() === 'x',
          text: m[2].trim()
        });
        i += 1;
      }
      blocks.push({ type: 'checklist', items });
      continue;
    }

    // Unordered list (-, *, •)
    if (UL_RE.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length) {
        const curTrim = lines[i].trim();
        if (!UL_RE.test(curTrim) || CHECKLIST_LINE_RE.test(curTrim)) break;
        items.push(curTrim.replace(UL_RE, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list (1. ...)
    const olFirst = OL_RE.exec(trimmed);
    if (olFirst) {
      const start = Math.max(1, Number.parseInt(olFirst[1], 10) || 1);
      const items: string[] = [];
      while (i < lines.length) {
        const m = OL_RE.exec(lines[i].trim());
        if (!m) break;
        items.push(m[2]);
        i += 1;
      }
      blocks.push({ type: 'ol', items, start });
      continue;
    }

    // Paragraph (consecutive plain lines)
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrim = cur.trim();
      if (
        !curTrim ||
        FENCE_OPEN_RE.test(cur) ||
        HR_RE.test(curTrim) ||
        isMarkdownTableStart(lines, i) ||
        HEADING_RE.test(curTrim) ||
        BLOCKQUOTE_RE.test(curTrim) ||
        UL_RE.test(curTrim) ||
        OL_RE.test(curTrim)
      ) {
        break;
      }
      paraLines.push(cur);
      i += 1;
    }
    blocks.push({ type: 'paragraph', lines: paraLines });
  }

  while (blocks.length > 0 && blocks[blocks.length - 1].type === 'spacer') {
    blocks.pop();
  }
  return blocks;
}

/**
 * Deterministic single-pass inline Markdown tokenizer (no innerHTML, no backtracking regexes).
 * Supports inline `code`, [label](https://...) links, ~~strike~~, **bold**, and *italic*.
 * Unsafe link schemes (e.g. javascript:, data:) degrade cleanly to plain text labels.
 */
export function parseInlineMarkdown(text: string): InlineMarkdownToken[] {
  const input = String(text || '');
  if (!input) return [];

  const tokens: InlineMarkdownToken[] = [];
  let plain = '';
  let i = 0;

  const flushPlain = () => {
    if (plain) {
      tokens.push({ type: 'text', value: plain });
      plain = '';
    }
  };

  while (i < input.length) {
    const ch = input[i];

    // Inline code: `...`
    if (ch === '`') {
      const end = input.indexOf('`', i + 1);
      if (end > i + 1) {
        flushPlain();
        tokens.push({ type: 'code', value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    // Markdown link: [label](url) with balanced parentheses
    if (ch === '[') {
      const closeBracket = input.indexOf(']', i + 1);
      if (closeBracket > i + 1 && input[closeBracket + 1] === '(') {
        let depth = 1;
        let closeParen = -1;
        for (let p = closeBracket + 2; p < input.length; p += 1) {
          if (input[p] === '(') depth += 1;
          else if (input[p] === ')') {
            depth -= 1;
            if (depth === 0) {
              closeParen = p;
              break;
            }
          }
        }
        if (closeParen > closeBracket + 2) {
          const label = input.slice(i + 1, closeBracket);
          const rawUrl = input.slice(closeBracket + 2, closeParen);
          const safeHref = isSafeMarkdownUrl(rawUrl);
          flushPlain();
          if (safeHref) {
            tokens.push({ type: 'link', label, href: safeHref });
          } else {
            tokens.push({ type: 'text', value: label });
          }
          i = closeParen + 1;
          continue;
        }
      }
    }

    // Strikethrough: ~~...~~
    if (ch === '~' && input[i + 1] === '~') {
      const end = input.indexOf('~~', i + 2);
      if (end > i + 2) {
        flushPlain();
        tokens.push({ type: 'strike', value: input.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    // Bold: **...**
    if (ch === '*' && input[i + 1] === '*') {
      const end = input.indexOf('**', i + 2);
      if (end > i + 2) {
        flushPlain();
        tokens.push({ type: 'bold', value: input.slice(i + 2, end) });
        i = end + 2;
        continue;
      }
    }

    // Italic: *...* (must not begin/end immediately with space)
    if (ch === '*' && input[i + 1] !== '*' && input[i + 1] && input[i + 1] !== ' ') {
      const end = input.indexOf('*', i + 1);
      if (end > i + 1 && input[end - 1] !== ' ') {
        flushPlain();
        tokens.push({ type: 'italic', value: input.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }

    plain += ch;
    i += 1;
  }

  flushPlain();
  return tokens;
}
