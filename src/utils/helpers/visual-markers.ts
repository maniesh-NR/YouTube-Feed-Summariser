import { parseTimestampToSeconds } from './primitives';

export type ParsedVisualMarker =
  | { kind: 'frame'; tsStr: string; seconds: number; caption: string }
  | { kind: 'img'; terms: string; caption: string }
  | { kind: 'image'; index: number; caption: string }
  | { kind: 'gen'; prompt: string; caption: string };

export function parseVisualMarkerToken(rawToken: string): ParsedVisualMarker | null {
  const clean = String(rawToken || '').trim();
  if (!clean) return null;

  const frameMatch = /^\[\[FRAME\s+\[?((?:(\d{1,2}):)?(\d{1,2}):(\d{2}))\]?(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(clean);
  if (frameMatch) {
    const tsStr = frameMatch[1].trim();
    const caption = (frameMatch[5] || `Video frame at ${tsStr}`).trim();
    return {
      kind: 'frame',
      tsStr,
      seconds: parseTimestampToSeconds(tsStr),
      caption
    };
  }

  const imgMatch = /^\[\[IMG\s+([^|\]]+)(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(clean);
  if (imgMatch) {
    const terms = imgMatch[1].trim();
    const caption = (imgMatch[2] || terms).trim();
    return { kind: 'img', terms, caption };
  }

  const aiImageMatch = /^\[\[IMAGE\s+(\d+)(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(clean);
  if (aiImageMatch) {
    const index = parseInt(aiImageMatch[1], 10);
    const caption = (aiImageMatch[2] || `Illustration ${index}`).trim();
    return { kind: 'image', index, caption };
  }

  const genMatch = /^\[\[GEN\s+([^|\]]+)(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(clean);
  if (genMatch) {
    const prompt = genMatch[1].trim();
    const caption = (genMatch[2] || prompt).trim();
    return { kind: 'gen', prompt, caption };
  }

  return null;
}

export function parseVisualMarkerFromLine(rawLine: string): ParsedVisualMarker | null {
  const normalized = String(rawLine || '')
    .trim()
    .replace(/^(?:[-*•]\s+|\d+\.\s+)/, '')
    .replace(/^\*\*|\*\*$/g, '')
    .replace(/[.。]+$/, '')
    .trim();
  return parseVisualMarkerToken(normalized);
}

export type SummaryVisualSegment =
  | { kind: 'markdown'; text: string }
  | ParsedVisualMarker;

export function tokenizeSummaryTextWithVisuals(text: string): SummaryVisualSegment[] {
  const src = String(text || '');
  if (!src.trim()) return [];
  const lines = src.split('\n');
  const segments: SummaryVisualSegment[] = [];
  let mdBuffer: string[] = [];

  const flushMd = () => {
    const joined = mdBuffer.join('\n').trim();
    if (joined) segments.push({ kind: 'markdown', text: joined });
    mdBuffer = [];
  };

  const inlineRegex = /\[\[(?:FRAME|IMG|IMAGE|GEN)\s+[^\]]+\]\]/gi;

  for (const rawLine of lines) {
    const standalone = parseVisualMarkerFromLine(rawLine);
    if (standalone) {
      flushMd();
      segments.push(standalone);
      continue;
    }

    inlineRegex.lastIndex = 0;
    if (inlineRegex.test(rawLine)) {
      inlineRegex.lastIndex = 0;
      let cursor = 0;
      let leftover = '';
      let m: RegExpExecArray | null;
      const foundTokens: ParsedVisualMarker[] = [];
      while ((m = inlineRegex.exec(rawLine)) !== null) {
        leftover += rawLine.slice(cursor, m.index);
        const parsed = parseVisualMarkerToken(m[0]);
        if (parsed) foundTokens.push(parsed);
        else leftover += m[0];
        cursor = inlineRegex.lastIndex;
      }
      leftover += rawLine.slice(cursor);
      const cleanLeft = leftover.replace(/\s{2,}/g, ' ').trim();
      if (cleanLeft && !/^[-*•]$/.test(cleanLeft)) {
        mdBuffer.push(cleanLeft);
      }
      if (foundTokens.length > 0) {
        flushMd();
        for (const tok of foundTokens) segments.push(tok);
      }
      continue;
    }

    mdBuffer.push(rawLine);
  }

  flushMd();
  return segments;
}

export function ensureFallbackVisualMarkers(summaryText: string, maxMarkers = 3): string {
  const src = String(summaryText || '').trim();
  if (!src) return '';
  if (/\[\[(?:FRAME|IMG|IMAGE|GEN)\s+[^\]]+\]\]/i.test(src)) {
    return src;
  }

  const limit = Math.max(1, Math.min(6, maxMarkers || 3));
  const lines = src.split('\n');
  const tsPattern = /\[((?:(\d{1,2}):)?(\d{1,2}):(\d{2}))\]/;
  const candidateLines: Array<{ lineIdx: number; tsStr: string; seconds: number; caption: string }> = [];
  const usedSeconds = new Set<number>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || line.startsWith('## Worth your time')) continue;
    const m = tsPattern.exec(line);
    if (!m) continue;
    const tsStr = m[1];
    const sec = parseTimestampToSeconds(tsStr);
    if (Array.from(usedSeconds).some((s) => Math.abs(s - sec) < 25)) continue;
    const captionRaw = line
      .replace(/^#{1,6}\s*/, '')
      .replace(/^[-*•]\s*/, '')
      .replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    const caption = captionRaw.length > 90
      ? captionRaw.slice(0, 87).trim() + '...'
      : (captionRaw || `Key moment at ${tsStr}`);
    candidateLines.push({ lineIdx: i, tsStr, seconds: sec, caption });
    usedSeconds.add(sec);
    if (candidateLines.length >= limit) break;
  }

  if (candidateLines.length === 0) {
    return `${src}\n\n[[FRAME 00:15 | Key visual overview from video]]`;
  }

  const insertAfter = new Map<number, string>();
  for (const c of candidateLines) {
    let targetIdx = c.lineIdx;
    // If the timestamp was on a heading line (`### [04:20] Topic`), place marker right after its following paragraph if present
    if (lines[c.lineIdx].trim().startsWith('#')) {
      for (let j = c.lineIdx + 1; j < lines.length; j++) {
        const nxt = lines[j].trim();
        if (!nxt) break;
        if (nxt.startsWith('#')) break;
        targetIdx = j;
        break;
      }
    }
    insertAfter.set(targetIdx, `[[FRAME ${c.tsStr} | ${c.caption}]]`);
  }

  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    out.push(lines[i]);
    if (insertAfter.has(i)) {
      out.push(insertAfter.get(i)!);
    }
  }
  return out.join('\n');
}
