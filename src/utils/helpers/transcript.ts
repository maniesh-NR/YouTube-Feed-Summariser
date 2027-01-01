import { parseTimestampToSeconds } from './primitives';
import { formatMathSymbolsInText } from './math-formatting';

export function cleanTextForSpeech(
  text: string,
  options: { skipSilence?: boolean } = { skipSilence: true }
): string {
  if (!text) return '';
  const skipSilence = options?.skipSilence !== false;
  let clean = text;

  if (skipSilence) {
    // 1. Filter out lines that are purely silence / pause / music / applause markers
    const silenceLineRegex =
      /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(\[(?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\]|\((?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\)|\.{3,}|[-_—]{2,})\s*$/gim;
    clean = clean.replace(silenceLineRegex, '');

    // 2. Filter out standalone silence / pause markers without timestamps
    const standaloneSilenceRegex =
      /^\s*(\[(?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\]|\((?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\)|\.{3,})\s*$/gim;
    clean = clean.replace(standaloneSilenceRegex, '');

    // 3. Remove inline silence / pause tokens
    clean = clean.replace(/\[(?:silence|pause|long pause|music|applause|laughter|no audio|blank)\]/gi, '');
    clean = clean.replace(/\((?:silence|pause|long pause|music|applause|laughter|no audio|blank)\)/gi, '');

    // 4. Collapse extended pause punctuation (e.g. ".....", "---")
    clean = clean.replace(/\.{3,}/g, '. ');
    clean = clean.replace(/[-_—]{2,}/g, ', ');

    // 5. Filter timestamped lines whose remaining body has no meaningful words
    const lines = clean.split('\n');
    const processedLines: string[] = [];

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(line);
      if (tsMatch) {
        const rest = tsMatch[4].trim();
        if (!rest || /^(?:\[.*?\]|\(.*?\)|[-_.\s]+)$/.test(rest)) {
          continue;
        }
        processedLines.push(line);
      } else {
        processedLines.push(line);
      }
    }
    clean = processedLines.join('\n');
  }

  // Strip visual markers
  clean = clean.replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]+\]\]/gi, '');
  // Strip HTML / script tags
  clean = clean.replace(/<[^>]+>/g, '');
  // Convert timestamps like [01:15] or [1:02:30] to spoken phrases
  clean = clean.replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, (_match, h, m, s) => {
    const hrs = h ? parseInt(h, 10) : 0;
    const mins = parseInt(m, 10);
    const secs = parseInt(s, 10);
    const parts: string[] = [];
    if (hrs > 0) parts.push(`${hrs} hour${hrs > 1 ? 's' : ''}`);
    if (mins > 0) parts.push(`${mins} minute${mins > 1 ? 's' : ''}`);
    if (secs > 0) parts.push(`${secs} second${secs > 1 ? 's' : ''}`);
    return parts.length ? `at ${parts.join(' ')}` : '';
  });
  // Format LaTeX/scientific symbols (e.g., $100^\circ\text{C}$ -> 100°C)
  clean = formatMathSymbolsInText(clean);
  // Strip markdown formatting symbols
  clean = clean.replace(/#{1,6}\s+/g, '');
  clean = clean.replace(/\*\*([^*]+)\*\*/g, '$1');
  clean = clean.replace(/\*([^*]+)\*/g, '$1');
  clean = clean.replace(/`([^`]+)`/g, '$1');
  clean = clean.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  clean = clean.replace(/https?:\/\/\S+/g, '');
  clean = clean.replace(/^[-*•]\s+/gm, '');
  return clean.replace(/\s+/g, ' ').trim();
}

export interface TranscriptCue {
  lineIndex: number;
  rawLine: string;
  tsStr: string;
  startSec: number;
  text: string;
  spokenText: string;
  charStart: number;
  charEnd: number;
}

export function parseTranscriptCues(
  transcriptText: string,
  options: { skipSilence?: boolean } = { skipSilence: true }
): { cues: TranscriptCue[]; fullSpokenText: string } {
  if (!transcriptText) return { cues: [], fullSpokenText: '' };
  const lines = transcriptText.split('\n');
  const cues: TranscriptCue[] = [];
  const spokenParts: string[] = [];
  let currentOffset = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    // Matches timestamp format: [01:15] or [1:02:30]
    const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
    if (!tsMatch) continue;

    const tsStr = trimmed.slice(0, trimmed.indexOf(']') + 1);
    const restText = trimmed.slice(tsStr.length).trim();
    const startSec = parseTimestampToSeconds(tsStr.slice(1, -1));

    const spokenLine = cleanTextForSpeech(trimmed, options);
    if (!spokenLine) continue;

    const charStart = currentOffset;
    const charEnd = currentOffset + spokenLine.length;
    currentOffset = charEnd + 1; // plus space separator
    spokenParts.push(spokenLine);

    cues.push({
      lineIndex: i,
      rawLine,
      tsStr,
      startSec,
      text: restText,
      spokenText: spokenLine,
      charStart,
      charEnd
    });
  }

  const fullSpokenText = spokenParts.join(' ');
  return { cues, fullSpokenText };
}

export function findActiveCueByCharIndex(cues: TranscriptCue[], charIndex: number): TranscriptCue | null {
  if (!cues || cues.length === 0) return null;
  if (charIndex <= 0) return cues[0];

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (charIndex >= cue.charStart && charIndex <= cue.charEnd) {
      return cue;
    }
    if (i < cues.length - 1 && charIndex > cue.charEnd && charIndex < cues[i + 1].charStart) {
      return cue;
    }
  }

  if (charIndex > cues[cues.length - 1].charEnd) {
    return cues[cues.length - 1];
  }
  return cues[0];
}

export function findActiveCueByTime(
  cues: TranscriptCue[],
  currentTimeSec: number,
  totalDurationSec: number
): TranscriptCue | null {
  if (!cues || cues.length === 0) return null;
  if (totalDurationSec <= 0 || currentTimeSec <= 0) return cues[0];

  const progress = Math.min(1, Math.max(0, currentTimeSec / totalDurationSec));
  const totalChars = cues[cues.length - 1].charEnd;
  const targetChar = Math.round(progress * totalChars);

  return findActiveCueByCharIndex(cues, targetChar);
}

// --- FEAT: Transcript Playback Speed Presets ---
export const TRANSCRIPT_SPEED_PRESETS = [1, 1.25, 1.5, 2] as const;

export function getTranscriptSpeedRate(defaultRate = 1.0): number {
  if (typeof window === 'undefined') return defaultRate;
  try {
    const saved = localStorage.getItem('ytais_transcript_speed_rate');
    if (saved) {
      const num = parseFloat(saved);
      if (Number.isFinite(num) && num > 0) return num;
    }
  } catch (_) {}
  return defaultRate;
}

export function setTranscriptSpeedRate(rate: number): number {
  const safeRate = Number.isFinite(rate) && rate > 0 ? Math.max(0.25, Math.min(4.0, rate)) : 1.0;
  if (typeof window !== 'undefined') {
    try {
      localStorage.setItem('ytais_transcript_speed_rate', String(safeRate));
    } catch (_) {}
  }
  return safeRate;
}

// --- FEAT-01: Interactive Timestamp Cue Sync Lookup ---
export function findTranscriptCueIndexForSeconds(
  cues: Array<{ startSec: number }>,
  targetSec: number
): number {
  if (!Array.isArray(cues) || cues.length === 0 || !Number.isFinite(targetSec)) return -1;
  const clamped = Math.max(0, Math.floor(targetSec));
  let bestIdx = 0;
  for (let i = 0; i < cues.length; i++) {
    if (cues[i].startSec <= clamped) {
      bestIdx = i;
    } else {
      break;
    }
  }
  return bestIdx;
}

export interface ResolvedPlaybackCue {
  cueIndex: number;
  cue: TranscriptCue | null;
  changed: boolean;
}

export function resolveTranscriptPlaybackCue(
  cues: TranscriptCue[],
  targetSec: number,
  prevCueIndex = -1
): ResolvedPlaybackCue {
  const cueIndex = findTranscriptCueIndexForSeconds(cues, targetSec);
  if (cueIndex < 0 || !cues[cueIndex]) {
    return { cueIndex: -1, cue: null, changed: false };
  }
  return {
    cueIndex,
    cue: cues[cueIndex],
    changed: cueIndex !== prevCueIndex
  };
}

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
        if (escaped) {
          escaped = false;
        } else if (ch === '\\') {
          escaped = true;
        } else if (ch === '"') {
          inString = false;
        }
        continue;
      }
      if (ch === '"') {
        inString = true;
      } else if (ch === '[') {
        depth++;
      } else if (ch === ']') {
        depth--;
        if (depth === 0) {
          endBracket = i;
          break;
        }
      }
    }
    if (endBracket === -1) continue;
    const rawArrayStr = src.slice(startBracket, endBracket + 1);
    try {
      const parsed = JSON.parse(rawArrayStr);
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
          const score = (tr: CaptionTrackInfo) => {
            const isEn = tr.languageCode === 'en' || tr.languageCode.startsWith('en-');
            const isManual = tr.kind !== 'asr';
            return (isEn ? 4 : 0) + (isManual ? 2 : 0);
          };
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
    const startMs = Math.max(0, Math.round(Number(ev.tStartMs) || 0));
    segs.push({ startMs, text });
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
  if (!clean) return false;
  return SPONSOR_OR_PROMO_REGEX.test(clean);
}

export function stripSponsorAndPromoFromText(text: string): string {
  const raw = String(text || '');
  if (!raw.trim()) return '';
  const keptLines: string[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (isSponsorOrPromoLine(trimmed)) continue;
    const sentences = trimmed
      .split(/(?<=[.!?])\s+/)
      .map((s) => s.trim())
      .filter((s) => s && !isSponsorOrPromoLine(s));
    if (sentences.length > 0) {
      keptLines.push(sentences.join(' '));
    }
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

  let lines = normalized
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 4) {
    lines = normalized
      .split(/(?<=[.!?])\s+/)
      .map((l) => l.trim())
      .filter(Boolean);
  }
  if (lines.length < 4) {
    return normalized.slice(0, cap).trim();
  }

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
    if (collected.length > 0) {
      sections.push(`${labels[s]}\n${collected.join('\n')}`);
    }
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
  const lines = raw.split('\n');
  const parsed: Array<{ startSec: number; text: string }> = [];

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
    if (!tsMatch) continue;
    const tsStr = trimmed.slice(1, trimmed.indexOf(']'));
    const text = trimmed.slice(trimmed.indexOf(']') + 1).trim();
    if (!text) continue;
    const startSec = parseTimestampToSeconds(tsStr);
    parsed.push({ startSec, text });
  }

  return parsed.map((cue, idx) => {
    const next = parsed[idx + 1];
    const endSec = next && next.startSec > cue.startSec
      ? next.startSec
      : cue.startSec + defaultDur;
    return {
      index: idx + 1,
      startSec: cue.startSec,
      endSec,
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
    .map(
      (cue) =>
        `${cue.index}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(cue.endSec)}\n${cue.text}`
    )
    .join('\n\n');
}

export function formatTranscriptAsVtt(
  transcriptText: string,
  options: { defaultCueDurationSec?: number } = {}
): string {
  const cues = parseSubtitleCuesFromTranscript(transcriptText, options);
  if (cues.length === 0) return '';
  const body = cues
    .map(
      (cue) =>
        `${formatVttTimestamp(cue.startSec)} --> ${formatVttTimestamp(cue.endSec)}\n${cue.text}`
    )
    .join('\n\n');
  return `WEBVTT\n\n${body}`;
}

export interface TranscriptStats {
  wordCount: number;
  readingMinutes: number;
  label: string;
}

export function computeTranscriptStats(
  transcriptText: string,
  wordsPerMinute = 200
): TranscriptStats {
  const wpm = Number.isFinite(wordsPerMinute) && wordsPerMinute > 0 ? wordsPerMinute : 200;
  const raw = String(transcriptText || '');
  if (!raw.trim()) {
    return { wordCount: 0, readingMinutes: 0, label: '0 words' };
  }
  const bodyLines: string[] = [];
  for (const rawLine of raw.split(/\r?\n/)) {
    const t = rawLine.trim();
    if (!t || t.startsWith('#')) continue;
    const stripped = t.replace(/^\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]\s*/, '').trim();
    if (stripped) bodyLines.push(stripped);
  }
  const joined = bodyLines.join(' ').trim();
  const wordCount = joined ? joined.split(/\s+/).filter(Boolean).length : 0;
  if (wordCount === 0) {
    return { wordCount: 0, readingMinutes: 0, label: '0 words' };
  }
  const readingMinutes = Math.max(1, Math.round(wordCount / wpm));
  const formattedWords = wordCount.toLocaleString('en-US');
  const wordNoun = wordCount === 1 ? 'word' : 'words';
  const timePart = wordCount < wpm ? '<1 min read' : `${readingMinutes} min read`;
  return {
    wordCount,
    readingMinutes,
    label: `${formattedWords} ${wordNoun} · ${timePart}`
  };
}

