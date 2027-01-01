import { parseTimestampToSeconds } from '../primitives';
import { formatMathSymbolsInText } from '../math-formatting';

export function cleanTextForSpeech(
  text: string,
  options: { skipSilence?: boolean } = { skipSilence: true }
): string {
  if (!text) return '';
  const skipSilence = options?.skipSilence !== false;
  let clean = text;

  if (skipSilence) {
    const silenceLineRegex =
      /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(\[(?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\]|\((?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\)|\.{3,}|[-_—]{2,})\s*$/gim;
    clean = clean.replace(silenceLineRegex, '');

    const standaloneSilenceRegex =
      /^\s*(\[(?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\]|\((?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\)|\.{3,})\s*$/gim;
    clean = clean.replace(standaloneSilenceRegex, '');

    clean = clean.replace(/\[(?:silence|pause|long pause|music|applause|laughter|no audio|blank)\]/gi, '');
    clean = clean.replace(/\((?:silence|pause|long pause|music|applause|laughter|no audio|blank)\)/gi, '');

    clean = clean.replace(/\.{3,}/g, '. ');
    clean = clean.replace(/[-_—]{2,}/g, ', ');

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

  clean = clean.replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]+\]\]/gi, '');
  clean = clean.replace(/<[^>]+>/g, '');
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
  clean = formatMathSymbolsInText(clean);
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

    const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
    if (!tsMatch) continue;

    const tsStr = trimmed.slice(0, trimmed.indexOf(']') + 1);
    const restText = trimmed.slice(tsStr.length).trim();
    const startSec = parseTimestampToSeconds(tsStr.slice(1, -1));

    const spokenLine = cleanTextForSpeech(trimmed, options);
    if (!spokenLine) continue;

    const charStart = currentOffset;
    const charEnd = currentOffset + spokenLine.length;
    currentOffset = charEnd + 1;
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

  return { cues, fullSpokenText: spokenParts.join(' ') };
}

export function findActiveCueByCharIndex(cues: TranscriptCue[], charIndex: number): TranscriptCue | null {
  if (!cues || cues.length === 0) return null;
  if (charIndex <= 0) return cues[0];

  for (let i = 0; i < cues.length; i++) {
    const cue = cues[i];
    if (charIndex >= cue.charStart && charIndex <= cue.charEnd) return cue;
    if (i < cues.length - 1 && charIndex > cue.charEnd && charIndex < cues[i + 1].charStart) return cue;
  }
  return charIndex > cues[cues.length - 1].charEnd ? cues[cues.length - 1] : cues[0];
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
  return findActiveCueByCharIndex(cues, Math.round(progress * totalChars));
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
    try { localStorage.setItem('ytais_transcript_speed_rate', String(safeRate)); } catch (_) {}
  }
  return safeRate;
}

// --- FEAT: Transcript Font Size Controls (A- / A+) & Reading Progress ---
export const TRANSCRIPT_FONT_SIZE_STEPS = [11, 12, 13, 14, 16] as const;
export type TranscriptFontSize = (typeof TRANSCRIPT_FONT_SIZE_STEPS)[number];
export const DEFAULT_TRANSCRIPT_FONT_SIZE: TranscriptFontSize = 12;

export function normalizeTranscriptFontSize(raw: unknown): TranscriptFontSize {
  const num = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(num)) return DEFAULT_TRANSCRIPT_FONT_SIZE;
  let nearest: TranscriptFontSize = DEFAULT_TRANSCRIPT_FONT_SIZE;
  let minDiff = Infinity;
  for (const step of TRANSCRIPT_FONT_SIZE_STEPS) {
    const diff = Math.abs(step - num);
    if (diff < minDiff) {
      minDiff = diff;
      nearest = step;
    }
  }
  return nearest;
}

export function stepTranscriptFontSize(current: unknown, delta: number): TranscriptFontSize {
  const norm = normalizeTranscriptFontSize(current);
  const idx = TRANSCRIPT_FONT_SIZE_STEPS.indexOf(norm);
  const dir = delta >= 0 ? 1 : -1;
  const nextIdx = Math.max(0, Math.min(TRANSCRIPT_FONT_SIZE_STEPS.length - 1, idx + dir));
  return TRANSCRIPT_FONT_SIZE_STEPS[nextIdx];
}

export function getTranscriptFontSize(): TranscriptFontSize {
  if (typeof window === 'undefined') return DEFAULT_TRANSCRIPT_FONT_SIZE;
  try {
    const saved = localStorage.getItem('ytais_transcript_font_size');
    if (saved) return normalizeTranscriptFontSize(saved);
  } catch (_) {}
  return DEFAULT_TRANSCRIPT_FONT_SIZE;
}

export function setTranscriptFontSize(size: unknown): TranscriptFontSize {
  const safe = normalizeTranscriptFontSize(size);
  if (typeof window !== 'undefined') {
    try { localStorage.setItem('ytais_transcript_font_size', String(safe)); } catch (_) {}
  }
  return safe;
}

export type TranscriptFontShortcutAction = 'dec' | 'inc' | 'reset' | null;

export function resolveTranscriptFontShortcutAction(eventLike: {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: EventTarget | { tagName?: string; isContentEditable?: boolean } | null;
} | null | undefined): TranscriptFontShortcutAction {
  if (!eventLike || eventLike.ctrlKey || eventLike.metaKey || eventLike.altKey) return null;
  const target = eventLike.target as { tagName?: string; isContentEditable?: boolean } | null | undefined;
  if (target) {
    const tag = String(target.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) {
      return null;
    }
  }
  const key = String(eventLike.key || '');
  if (key === '-' || key === '_') return 'dec';
  if (key === '+' || key === '=') return 'inc';
  if (key === '0') return 'reset';
  return null;
}

export interface TranscriptReadingProgress {
  percent: number;
  source: 'scroll' | 'playback' | 'none';
}

export function computeTranscriptReadingProgress(input: {
  scrollTop?: number;
  scrollHeight?: number;
  clientHeight?: number;
  activeCueIndex?: number;
  totalCues?: number;
} | null | undefined): TranscriptReadingProgress {
  if (!input) return { percent: 0, source: 'none' };
  const scrollTop = Math.max(0, Number(input.scrollTop) || 0);
  const scrollHeight = Math.max(0, Number(input.scrollHeight) || 0);
  const clientHeight = Math.max(0, Number(input.clientHeight) || 0);
  const maxScroll = Math.max(0, scrollHeight - clientHeight);
  if (maxScroll > 4 && scrollTop > 0) {
    const pct = Math.max(0, Math.min(100, Math.round((scrollTop / maxScroll) * 100)));
    return { percent: pct, source: 'scroll' };
  }
  const totalCues = Math.max(0, Math.floor(Number(input.totalCues) || 0));
  const activeCueIndex = Number.isFinite(input.activeCueIndex) ? Number(input.activeCueIndex) : -1;
  if (totalCues > 0 && activeCueIndex >= 0) {
    const ratio = totalCues === 1 ? 1 : (activeCueIndex + 1) / totalCues;
    return { percent: Math.max(0, Math.min(100, Math.round(ratio * 100))), source: 'playback' };
  }
  if (maxScroll > 4) return { percent: 0, source: 'scroll' };
  return { percent: 0, source: 'none' };
}

export interface TranscriptProgressScrubCue {
  lineIndex: number;
  tsStr: string;
  startSec: number;
  text: string;
}

export interface TranscriptProgressScrubTarget {
  ratio: number;
  percent: number;
  scrollTop: number;
  cueIndex: number;
  cue: TranscriptProgressScrubCue | null;
  tooltipLabel: string;
}

export function resolveTranscriptProgressScrubTarget(input: {
  ratio?: number;
  cues?: Array<{ lineIndex?: number; tsStr?: string; startSec?: number; text?: string }>;
  scrollHeight?: number;
  clientHeight?: number;
} | null | undefined): TranscriptProgressScrubTarget {
  if (!input) return { ratio: 0, percent: 0, scrollTop: 0, cueIndex: -1, cue: null, tooltipLabel: '0%' };
  const rawRatio = Number(input.ratio);
  const ratio = Number.isFinite(rawRatio) ? Math.max(0, Math.min(1, rawRatio)) : 0;
  const percent = Math.round(ratio * 100);
  const scrollHeight = Math.max(0, Number(input.scrollHeight) || 0);
  const clientHeight = Math.max(0, Number(input.clientHeight) || 0);
  const maxScroll = Math.max(0, scrollHeight - clientHeight);
  const scrollTop = Math.round(ratio * maxScroll);
  const cues = Array.isArray(input.cues) ? input.cues : [];
  if (cues.length === 0) {
    return { ratio, percent, scrollTop, cueIndex: -1, cue: null, tooltipLabel: `${percent}%` };
  }
  const cueIndex = Math.max(0, Math.min(cues.length - 1, ratio >= 1 ? cues.length - 1 : Math.floor(ratio * cues.length)));
  const rawCue = cues[cueIndex];
  const cue: TranscriptProgressScrubCue = {
    lineIndex: Number.isFinite(rawCue?.lineIndex) ? Number(rawCue.lineIndex) : cueIndex,
    tsStr: String(rawCue?.tsStr || ''),
    startSec: Number.isFinite(rawCue?.startSec) ? Number(rawCue.startSec) : 0,
    text: String(rawCue?.text || '').replace(/\s+/g, ' ').trim()
  };
  const snippet = cue.text.length > 44 ? `${cue.text.slice(0, 41)}...` : cue.text;
  const prefix = cue.tsStr ? `${cue.tsStr} ` : `${percent}% `;
  return {
    ratio,
    percent,
    scrollTop,
    cueIndex,
    cue,
    tooltipLabel: snippet ? `${prefix}${snippet}` : (cue.tsStr || `${percent}%`)
  };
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
    if (cues[i].startSec <= clamped) bestIdx = i;
    else break;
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
