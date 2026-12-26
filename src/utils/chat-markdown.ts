export type MarkdownBlock =
  | { type: 'code'; lang: string; code: string; closed: boolean }
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'blockquote'; lines: string[] }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[]; start: number }
  | { type: 'hr' }
  | { type: 'paragraph'; lines: string[] }
  | { type: 'spacer' };

export type InlineMarkdownToken =
  | { type: 'text'; value: string }
  | { type: 'code'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'italic'; value: string }
  | { type: 'link'; label: string; href: string };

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
 * Pure block-level Markdown parser designed for safe JSX rendering (zero innerHTML).
 * Supports fenced code blocks (including unclosed fences while streaming), headings,
 * blockquotes, unordered/ordered lists, horizontal rules, paragraphs, and blank spacers.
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
    const openFence = /^\s*```([a-zA-Z0-9_+#.-]*)\s*$/.exec(line);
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
    if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = /^(#{1,3})\s+(.+)$/.exec(trimmed);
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
    if (/^>\s?/.test(trimmed)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i].trim())) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', lines: quoteLines });
      continue;
    }

    // Unordered list (-, *, •)
    if (/^[-*•]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*•]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Ordered list (1. ...)
    const olFirst = /^(\d+)\.\s+(.+)$/.exec(trimmed);
    if (olFirst) {
      const start = Math.max(1, Number.parseInt(olFirst[1], 10) || 1);
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^(\d+)\.\s+(.+)$/.exec(lines[i].trim());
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
        /^\s*```([a-zA-Z0-9_+#.-]*)\s*$/.test(cur) ||
        /^(?:---+|\*\*\*+|___+)$/.test(curTrim) ||
        /^(#{1,3})\s+(.+)$/.test(curTrim) ||
        /^>\s?/.test(curTrim) ||
        /^[-*•]\s+/.test(curTrim) ||
        /^(\d+)\.\s+(.+)$/.test(curTrim)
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
 * Supports inline `code`, [label](https://...) links, **bold**, and *italic*.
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
