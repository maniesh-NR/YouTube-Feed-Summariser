import { parseTimestampToSeconds } from '../primitives';
import { formatMathSymbolsInText } from '../math-formatting';
import { splitTextByHighlightTokens } from '../command-palette/core-and-shortcuts';

export interface CaptionTrackInfo {
  baseUrl: string;
  languageCode: string;
  kind: string;
}

export interface TranscriptSegmentItem {
  startMs: number;
  text: string;
}

export function decodeBasicEntities(input: string): string {
  return String(input || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_m, dec) => {
      const code = parseInt(dec, 10);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    })
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
    });
}

export function extractCaptionTracksFromHtml(html: string): CaptionTrackInfo[] {
  const src = String(html || '');
  if (!src) return [];
  const markerRe = /"captionTracks"\s*:\s*\[/g;
  let match: RegExpExecArray | null;
  while ((match = markerRe.exec(src)) !== null) {
    const startBracket = match.index + match[0].length - 1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let endBracket = -1;
    for (let i = startBracket; i < src.length && i < startBracket + 250000; i++) {
      const ch = src[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '[') depth++;
      else if (ch === ']') {
        depth--;
        if (depth === 0) {
          endBracket = i;
          break;
        }
      }
    }
    if (endBracket === -1) continue;
    try {
      const parsed = JSON.parse(src.slice(startBracket, endBracket + 1));
      if (!Array.isArray(parsed) || parsed.length === 0) continue;
      const tracks: CaptionTrackInfo[] = parsed
        .filter((t) => t && typeof t.baseUrl === 'string' && t.baseUrl.length > 0)
        .map((t) => ({
          baseUrl: decodeBasicEntities(String(t.baseUrl).replace(/\\u0026/g, '&').replace(/\\\//g, '/')),
          languageCode: String(t.languageCode || '').toLowerCase(),
          kind: String(t.kind || '').toLowerCase()
        }));
      if (tracks.length > 0) {
        return tracks.sort((a, b) => {
          const score = (tr: CaptionTrackInfo) =>
            (tr.languageCode === 'en' || tr.languageCode.startsWith('en-') ? 4 : 0) + (tr.kind !== 'asr' ? 2 : 0);
          return score(b) - score(a);
        });
      }
    } catch {
      continue;
    }
  }
  return [];
}

export function parseJson3TranscriptEvents(jsonData: any): TranscriptSegmentItem[] {
  const events = Array.isArray(jsonData?.events) ? jsonData.events : [];
  const segs: TranscriptSegmentItem[] = [];
  for (const ev of events) {
    if (!ev || !Array.isArray(ev.segs)) continue;
    const text = ev.segs
      .map((s: any) => String(s?.utf8 || ''))
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    segs.push({ startMs: Math.max(0, Math.round(Number(ev.tStartMs) || 0)), text });
  }
  return segs;
}

export function parseXmlTranscriptEvents(xmlText: string): TranscriptSegmentItem[] {
  const xml = String(xmlText || '');
  if (!xml) return [];
  const segs: TranscriptSegmentItem[] = [];
  const tagRe = /<(?:text|p)\b([^>]*)>([\s\S]*?)<\/(?:text|p)>/gi;
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(xml)) !== null) {
    const attrs = m[1] || '';
    const innerRaw = (m[2] || '').replace(/<[^>]+>/g, ' ');
    const text = decodeBasicEntities(innerRaw).replace(/\s+/g, ' ').trim();
    if (!text) continue;
    const startSecMatch = /\bstart="([\d.]+)"/i.exec(attrs);
    const startMsMatch = /\bt="(\d+)"/i.exec(attrs);
    const startMs = startMsMatch
      ? Math.max(0, parseInt(startMsMatch[1], 10) || 0)
      : Math.max(0, Math.round((parseFloat(startSecMatch?.[1] || '0') || 0) * 1000));
    segs.push({ startMs, text });
  }
  return segs;
}

const SPONSOR_OR_PROMO_REGEX =
  /\b(?:sponsored\s+by|this\s+video\s+is\s+(?:sponsored|brought\s+to\s+you)\s+by|brought\s+to\s+you\s+by|today'?s\s+sponsor|paid\s+(?:promotion|sponsorship|partnership|collab(?:oration)?)|includes?\s+paid\s+promotion|use\s+(?:code|promo\s+code|coupon)|discount\s+code|promo\s+code|\d+%\s*off\b|patreon\.com|join\s+(?:my|our)\s+patreon|support\s+(?:me|us)\s+on\s+patreon|channel\s+memberships?|check\s+out\s+(?:my|our)\s+merch|merch\s+(?:store|drop|link|shop)|teespring|spreadshirt|affiliate\s+links?|sign\s+up\s+(?:using|with)\s+(?:my|the)\s+link|link\s+in\s+(?:the\s+)?description\s+below|subscribe\s+and\s+hit\s+the\s+bell|NordVPN|Surfshark|Squarespace|Skillshare|Brilliant\.org|Audible|Honey|Raid\s+Shadow\s+Legends)\b/i;

export function isSponsorOrPromoLine(line: string): boolean {
  const clean = String(line || '').replace(/\s+/g, ' ').trim();
  return Boolean(clean) && SPONSOR_OR_PROMO_REGEX.test(clean);
}

export function stripSponsorAndPromoFromText(text: string): string {
  const raw = String(text || '');
  if (!raw.trim()) return '';
  const keptLines: string[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || isSponsorOrPromoLine(trimmed)) continue;
    const sentences = trimmed
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s && !isSponsorOrPromoLine(s));
    if (sentences.length > 0) keptLines.push(sentences.join(' '));
  }
  return keptLines.join('\n').trim();
}

export function sampleTranscriptForOverview(transcriptText: string, maxChars = 15000): string {
  const normalized = String(transcriptText || '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  if (!normalized) return '';
  const cap = Math.max(800, Math.round(Number(maxChars) || 15000));
  if (normalized.length <= cap) return normalized;

  let lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length < 4) {
    lines = normalized.split(/(?<=[.!?])\s+/).map((l) => l.trim()).filter(Boolean);
  }
  if (lines.length < 4) return normalized.slice(0, cap).trim();

  const labels = ['[OPENING]', '[EARLY-MID]', '[LATE-MID]', '[CONCLUSION]'];
  const anchorRatios = [0, 0.28, 0.62, 0.85];
  const perSectionBudget = Math.max(200, Math.floor((cap - 140) / labels.length));
  const usedLineIndices = new Set<number>();
  const sections: string[] = [];

  for (let s = 0; s < labels.length; s++) {
    let idx = Math.floor(anchorRatios[s] * lines.length);
    if (s === labels.length - 1) {
      let startTail = lines.length - 1;
      let tailChars = Math.min(perSectionBudget, lines[startTail].length + 1);
      while (
        startTail > 0 &&
        !usedLineIndices.has(startTail - 1) &&
        tailChars + lines[startTail - 1].length + 1 <= perSectionBudget
      ) {
        startTail--;
        tailChars += lines[startTail].length + 1;
      }
      idx = startTail;
    }
    const collected: string[] = [];
    let chars = 0;
    while (idx < lines.length && chars + lines[idx].length + 1 <= perSectionBudget) {
      if (!usedLineIndices.has(idx)) {
        usedLineIndices.add(idx);
        collected.push(lines[idx]);
        chars += lines[idx].length + 1;
      }
      idx++;
    }
    if (collected.length === 0 && s === labels.length - 1 && !usedLineIndices.has(lines.length - 1)) {
      usedLineIndices.add(lines.length - 1);
      collected.push(lines[lines.length - 1].slice(0, Math.max(80, perSectionBudget - 4)).trim());
    }
    if (collected.length > 0) sections.push(`${labels[s]}\n${collected.join('\n')}`);
  }

  const joined = sections.join('\n\n').trim();
  return joined.length > cap ? joined.slice(0, cap).trim() : joined || normalized.slice(0, cap).trim();
}

export function formatSrtTimestamp(seconds: number): string {
  const safeMs = Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) * 1000));
  const hrs = Math.floor(safeMs / 3600000);
  const mins = Math.floor((safeMs % 3600000) / 60000);
  const secs = Math.floor((safeMs % 60000) / 1000);
  const ms = safeMs % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export function formatVttTimestamp(seconds: number): string {
  return formatSrtTimestamp(seconds).replace(',', '.');
}

function parseSubtitleCuesFromTranscript(
  transcriptText: string,
  options: { defaultCueDurationSec?: number } = {}
): Array<{ index: number; startSec: number; endSec: number; text: string }> {
  const raw = String(transcriptText || '');
  if (!raw.trim()) return [];
  const defaultDur = Math.max(1, Number(options.defaultCueDurationSec) || 5);
  const parsed: Array<{ startSec: number; text: string }> = [];

  for (const rawLine of raw.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    if (!/^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.test(trimmed)) continue;
    const bracketEnd = trimmed.indexOf(']');
    const tsStr = trimmed.slice(1, bracketEnd);
    const text = trimmed.slice(bracketEnd + 1).trim();
    if (!text) continue;
    parsed.push({ startSec: parseTimestampToSeconds(tsStr), text });
  }

  return parsed.map((cue, idx) => {
    const next = parsed[idx + 1];
    return {
      index: idx + 1,
      startSec: cue.startSec,
      endSec: next && next.startSec > cue.startSec ? next.startSec : cue.startSec + defaultDur,
      text: cue.text
    };
  });
}

export function formatTranscriptAsSrt(
  transcriptText: string,
  options: { defaultCueDurationSec?: number } = {}
): string {
  const cues = parseSubtitleCuesFromTranscript(transcriptText, options);
  if (cues.length === 0) return '';
  return cues
    .map((cue) => `${cue.index}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(cue.endSec)}\n${cue.text}`)
    .join('\n\n');
}

export function formatTranscriptAsVtt(
  transcriptText: string,
  options: { defaultCueDurationSec?: number } = {}
): string {
  const cues = parseSubtitleCuesFromTranscript(transcriptText, options);
  if (cues.length === 0) return '';
  const body = cues
    .map((cue) => `${formatVttTimestamp(cue.startSec)} --> ${formatVttTimestamp(cue.endSec)}\n${cue.text}`)
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export interface TranscriptStats {
  wordCount: number;
  readingMinutes: number;
  label: string;
}

export function computeTranscriptStats(transcriptText: string, wordsPerMinute = 200): TranscriptStats {
  const wpm = Number.isFinite(wordsPerMinute) && wordsPerMinute > 0 ? wordsPerMinute : 200;
  const raw = String(transcriptText || '');
  if (!raw.trim()) return { wordCount: 0, readingMinutes: 0, label: '0 words' };
  const bodyLines: string[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const t = rawLine.trim();
    if (!t || t.startsWith('#')) continue;
    const stripped = t.replace(/^\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]\s*/, '').trim();
    if (stripped) bodyLines.push(stripped);
  }
  const joined = bodyLines.join(' ').trim();
  const wordCount = joined ? joined.split(/\s+/).filter(Boolean).length : 0;
  if (wordCount === 0) return { wordCount: 0, readingMinutes: 0, label: '0 words' };
  const readingMinutes = Math.max(1, Math.round(wordCount / wpm));
  const formattedWords = wordCount.toLocaleString('en-US');
  const wordNoun = wordCount === 1 ? 'word' : 'words';
  const timePart = wordCount < wpm ? '<1 min read' : `${readingMinutes} min read`;
  return { wordCount, readingMinutes, label: `${formattedWords} ${wordNoun} · ${timePart}` };
}

export interface FilteredTranscriptCopyResult {
  text: string;
  lineCount: number;
}

export function buildFilteredTranscriptCopyText(
  rawText: string,
  query = '',
  options: { filterOnly?: boolean; hidePromos?: boolean } = {}
): FilteredTranscriptCopyResult {
  const activeText = formatMathSymbolsInText(String(rawText || ''));
  const filterOnly = Boolean(options?.filterOnly);
  const hidePromos = Boolean(options?.hidePromos);
  const q = String(query || '').trim();
  const qLower = q.toLowerCase();
  const kept: string[] = [];
  for (const rawLine of activeText.split('\n')) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const isHeading = trimmed.startsWith('#');
    if (hidePromos && !isHeading && isSponsorOrPromoLine(trimmed)) continue;
    if (qLower && (filterOnly || !isHeading)) {
      const matched = splitTextByHighlightTokens(trimmed, q).some((seg) => seg.match);
      if (!matched) continue;
    } else if (!qLower && isHeading) {
      kept.push(trimmed);
      continue;
    }
    if (!qLower || !isHeading || filterOnly) {
      kept.push(trimmed);
    }
  }
  return { text: kept.join('\n'), lineCount: kept.length };
}

