import { clampFiniteNumber } from './settings-export';
import { classifySpeechSynthesisError } from './tts-audio';
import { parseTranscriptCues, type TranscriptCue } from './transcript';

export interface MediaWindowPlaybackSnapshot {
  id: string;
  hasActiveTts?: boolean;
  hasActivePodcast?: boolean;
}

export interface ExclusiveMediaStopPlan {
  stopSelfTts: boolean;
  stopSelfPodcast: boolean;
  stopOtherTtsIds: string[];
  stopOtherPodcastIds: string[];
}

export function resolveExclusiveMediaStopTargets(options: {
  starterId: string;
  kind: 'tts' | 'podcast';
  windows?: MediaWindowPlaybackSnapshot[] | null;
}): ExclusiveMediaStopPlan {
  const starterId = String(options?.starterId || '');
  const kind = options?.kind === 'podcast' ? 'podcast' : 'tts';
  const windows = Array.isArray(options?.windows) ? options.windows : [];
  let selfSnapshot: MediaWindowPlaybackSnapshot | null = null;
  const stopOtherTtsIds: string[] = [];
  const stopOtherPodcastIds: string[] = [];
  const seenOtherTts = new Set<string>();
  const seenOtherPodcast = new Set<string>();

  for (const w of windows) {
    if (!w || !w.id) continue;
    const wid = String(w.id);
    if (wid === starterId) {
      selfSnapshot = w;
      continue;
    }
    if (w.hasActiveTts && !seenOtherTts.has(wid)) {
      seenOtherTts.add(wid);
      stopOtherTtsIds.push(wid);
    }
    if (w.hasActivePodcast && !seenOtherPodcast.has(wid)) {
      seenOtherPodcast.add(wid);
      stopOtherPodcastIds.push(wid);
    }
  }

  const stopSelfTts =
    kind === 'podcast' && (selfSnapshot ? Boolean(selfSnapshot.hasActiveTts) : true);
  const stopSelfPodcast =
    kind === 'tts' && (selfSnapshot ? Boolean(selfSnapshot.hasActivePodcast) : true);

  return {
    stopSelfTts,
    stopSelfPodcast,
    stopOtherTtsIds,
    stopOtherPodcastIds
  };
}

export function splitTextIntoTtsSentences(text: unknown): string[] {
  const clean = String(text || '').trim();
  if (!clean) return [];
  const matches = clean.match(/[^.!?\n]+[.!?\n]*/g);
  if (!matches || matches.length === 0) return [clean];
  const sentences = matches.map((s) => s.trim()).filter(Boolean);
  return sentences.length > 0 ? sentences : [clean];
}

export function computeSteppedTtsSentenceIndex(options: {
  sentenceCount: number;
  currentIndex: number;
  delta: number;
}): { valid: boolean; targetIndex: number } {
  const count =
    typeof options?.sentenceCount === 'number' && Number.isFinite(options.sentenceCount)
      ? Math.floor(options.sentenceCount)
      : 0;
  if (count <= 0) {
    return { valid: false, targetIndex: 0 };
  }
  const cur =
    typeof options?.currentIndex === 'number' && Number.isFinite(options.currentIndex)
      ? Math.floor(options.currentIndex)
      : 0;
  const delta =
    typeof options?.delta === 'number' && Number.isFinite(options.delta)
      ? Math.trunc(options.delta)
      : 0;
  const boundedCur = Math.max(0, Math.min(count - 1, cur));
  const targetIndex = Math.max(0, Math.min(count - 1, boundedCur + delta));
  return { valid: true, targetIndex };
}

export interface TtsProgressRateRecalculation {
  previousRate: number;
  nextRate: number;
  progressFraction: number;
  estMs: number;
  elapsedBeforePauseMs: number;
  segmentStartedAt: number;
}

export function recalculateTtsProgressOnRateChange(options: {
  totalChars: number;
  previousRate: number;
  nextRate: number;
  elapsedBeforePauseMs: number;
  segmentStartedAt: number;
  nowMs: number;
  isPlaying: boolean;
}): TtsProgressRateRecalculation {
  const previousRate = clampFiniteNumber(options?.previousRate, 0.5, 2.0, 1.0);
  const nextRate = clampFiniteNumber(options?.nextRate, 0.5, 2.0, 1.0);
  const totalChars =
    typeof options?.totalChars === 'number' && Number.isFinite(options.totalChars) && options.totalChars > 0
      ? options.totalChars
      : 1;
  const baseElapsed =
    typeof options?.elapsedBeforePauseMs === 'number' &&
    Number.isFinite(options.elapsedBeforePauseMs) &&
    options.elapsedBeforePauseMs > 0
      ? options.elapsedBeforePauseMs
      : 0;
  const nowMs =
    typeof options?.nowMs === 'number' && Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const isPlaying = Boolean(options?.isPlaying);
  const segStart =
    typeof options?.segmentStartedAt === 'number' &&
    Number.isFinite(options.segmentStartedAt) &&
    options.segmentStartedAt > 0
      ? options.segmentStartedAt
      : 0;

  const prevEstMs = Math.max(1000, (totalChars / 14) * (1000 / previousRate));
  const activeElapsed = isPlaying && segStart > 0 ? Math.max(0, nowMs - segStart) : 0;
  const progressFraction = Math.min(1, Math.max(0, (baseElapsed + activeElapsed) / prevEstMs));
  const nextEstMs = Math.max(1000, (totalChars / 14) * (1000 / nextRate));

  return {
    previousRate,
    nextRate,
    progressFraction,
    estMs: nextEstMs,
    elapsedBeforePauseMs: progressFraction * nextEstMs,
    segmentStartedAt: isPlaying ? nowMs : 0
  };
}

export interface VoiceResultLifecycle {
  transcript: string;
  hasTranscript: boolean;
  shouldFinalizeListening: boolean;
}

export function resolveVoiceResultLifecycle(options?: {
  continuous?: boolean;
  transcript?: unknown;
}): VoiceResultLifecycle {
  const transcript = String(options?.transcript || '').trim();
  return {
    transcript,
    hasTranscript: transcript.length > 0,
    shouldFinalizeListening: options?.continuous !== true
  };
}

export interface TestBootstrapBounds {
  min: number;
  max: number;
}

export const TEST_BOOTSTRAP_CONFIG_ALLOWLIST: Record<string, TestBootstrapBounds> = {
  heartbeatMs: { min: 50, max: 60000 },
  staleMs: { min: 100, max: 120000 },
  askConcurrency: { min: 1, max: 10 },
  askLoadMs: { min: 200, max: 120000 },
  askStableMs: { min: 50, max: 30000 },
  askAnswerMs: { min: 500, max: 300000 },
  askSendEventsMs: { min: 50, max: 60000 },
  askSendEnterMs: { min: 50, max: 60000 },
  askSendSubmitMs: { min: 50, max: 60000 },
  askSendForcedClickMs: { min: 50, max: 60000 },
  askSendChipsMs: { min: 50, max: 60000 },
  askSendTimeoutMs: { min: 100, max: 120000 }
};

export interface ResolvedTestBootstrapConfig {
  appliedKeys: string[];
  rejectedKeys: string[];
  overrides: Record<string, number>;
}

export function resolveTestBootstrapConfig(
  rawBootstrap: unknown,
  _baseConfig?: Record<string, unknown>
): ResolvedTestBootstrapConfig {
  if (!rawBootstrap || typeof rawBootstrap !== 'object' || Array.isArray(rawBootstrap)) {
    return { appliedKeys: [], rejectedKeys: [], overrides: {} };
  }
  const appliedKeys: string[] = [];
  const rejectedKeys: string[] = [];
  const overrides: Record<string, number> = {};
  const entries = Object.entries(rawBootstrap as Record<string, unknown>);

  for (const [key, val] of entries) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      rejectedKeys.push(key);
      continue;
    }
    const bounds = Object.prototype.hasOwnProperty.call(TEST_BOOTSTRAP_CONFIG_ALLOWLIST, key)
      ? TEST_BOOTSTRAP_CONFIG_ALLOWLIST[key]
      : null;
    if (!bounds) {
      rejectedKeys.push(key);
      continue;
    }
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      rejectedKeys.push(key);
      continue;
    }
    const normalized = Math.floor(val);
    if (normalized < bounds.min || normalized > bounds.max) {
      rejectedKeys.push(key);
      continue;
    }
    overrides[key] = normalized;
    appliedKeys.push(key);
  }

  return { appliedKeys, rejectedKeys, overrides };
}

export interface TtsSpeechErrorDisplayDecision {
  shouldSurface: boolean;
  code: string;
  isCancellation: boolean;
  message: string;
  toastMessage: string;
}

export function resolveTtsSpeechErrorDisplay(options: {
  errorOrEvent: unknown;
  isCurrentSession: boolean;
}): TtsSpeechErrorDisplayDecision {
  const cls = classifySpeechSynthesisError(options?.errorOrEvent);
  const isCurrent = Boolean(options?.isCurrentSession);
  const shouldSurface = isCurrent && !cls.isCancellation && Boolean(cls.message);
  return {
    shouldSurface,
    code: cls.code,
    isCancellation: cls.isCancellation,
    message: cls.message,
    toastMessage: shouldSurface ? `⚠ ${cls.message}` : ''
  };
}

export function isPodcastPrefetchEntryInFlight(entry: unknown): boolean {
  if (!entry || typeof entry !== 'object') return false;
  const rec = entry as Record<string, unknown>;
  if (typeof rec.waiters === 'number' && rec.waiters > 0) return true;
  if (typeof rec.inFlight === 'boolean') return rec.inFlight;
  if (rec.settled === true) return false;
  return Boolean(rec.controller);
}

export function hasInFlightPodcastPrefetch(prefetch: unknown): boolean {
  if (!prefetch) return false;
  const values =
    typeof (prefetch as Map<unknown, unknown>).values === 'function'
      ? Array.from((prefetch as Map<unknown, unknown>).values())
      : Array.isArray(prefetch)
        ? prefetch
        : [];
  return values.some((entry) => isPodcastPrefetchEntryInFlight(entry));
}

export function hasActiveWindowPodcastMedia(state: {
  podcastStatus?: unknown;
  podcastAudioEl?: unknown;
  podcastUtterance?: unknown;
  podcastFallbackTimer?: unknown;
  _podcastPlaybackAbortCtrl?: unknown;
  audioWaitersCount?: number;
  podcastAudioPrefetch?: unknown;
}): boolean {
  if (!state || typeof state !== 'object') return false;
  const status = String(state.podcastStatus || 'idle');
  if (status !== 'idle') return true;
  if (
    state.podcastAudioEl ||
    state.podcastUtterance ||
    state.podcastFallbackTimer ||
    state._podcastPlaybackAbortCtrl
  ) {
    return true;
  }
  if (typeof state.audioWaitersCount === 'number' && state.audioWaitersCount > 0) {
    return true;
  }
  return hasInFlightPodcastPrefetch(state.podcastAudioPrefetch);
}

export function shouldPausePodcastForVoiceInput(podcastStatus: unknown): boolean {
  return podcastStatus === 'playing';
}

export type WindowShortcutCommand =
  | { target: 'none'; preventDefault: false }
  | {
      target: 'tts';
      action:
        | 'toggle'
        | 'rewind'
        | 'skip'
        | 'volume_up'
        | 'volume_down'
        | 'rate_step'
        | 'pitch_step'
        | 'mute';
      delta?: number;
      seconds?: number;
      preventDefault: true;
    }
  | {
      target: 'podcast';
      action: 'toggle' | 'step_turn';
      delta?: number;
      preventDefault: true;
    };

export function resolveWindowKeyboardShortcut(options: {
  mode?: unknown;
  key?: string;
  code?: string;
  isEditable?: boolean;
  isWindowHandleFocused?: boolean;
  hasOpenDialog?: boolean;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  hasPodcastEpisode?: boolean;
}): WindowShortcutCommand {
  if (
    options?.hasOpenDialog ||
    options?.isEditable ||
    options?.isWindowHandleFocused ||
    options?.ctrlKey ||
    options?.metaKey ||
    options?.altKey
  ) {
    return { target: 'none', preventDefault: false };
  }

  const mode = String(options?.mode || 'summary').toLowerCase();
  const key = String(options?.key || '');
  const code = String(options?.code || '');
  const lowerKey = key.toLowerCase();

  if (mode === 'podcast') {
    if (!options?.hasPodcastEpisode) {
      return { target: 'none', preventDefault: false };
    }
    if (code === 'Space' || key === ' ' || lowerKey === 'k') {
      return { target: 'podcast', action: 'toggle', preventDefault: true };
    }
    if (key === 'ArrowLeft' || lowerKey === 'j') {
      return { target: 'podcast', action: 'step_turn', delta: -1, preventDefault: true };
    }
    if (key === 'ArrowRight' || lowerKey === 'l') {
      return { target: 'podcast', action: 'step_turn', delta: 1, preventDefault: true };
    }
    return { target: 'none', preventDefault: false };
  }

  if (code === 'Space' || key === ' ' || lowerKey === 'k') {
    return { target: 'tts', action: 'toggle', preventDefault: true };
  }
  if (key === 'ArrowLeft' || lowerKey === 'j') {
    return { target: 'tts', action: 'rewind', seconds: lowerKey === 'j' ? 10 : 5, preventDefault: true };
  }
  if (key === 'ArrowRight' || lowerKey === 'l') {
    return { target: 'tts', action: 'skip', seconds: lowerKey === 'l' ? 10 : 5, preventDefault: true };
  }
  if (key === 'ArrowUp') {
    return { target: 'tts', action: 'volume_up', delta: 0.1, preventDefault: true };
  }
  if (key === 'ArrowDown') {
    return { target: 'tts', action: 'volume_down', delta: -0.1, preventDefault: true };
  }
  if (key === '[' || key === ']') {
    return { target: 'tts', action: 'rate_step', delta: key === ']' ? 1 : -1, preventDefault: true };
  }
  if (key === '{' || key === '}') {
    return { target: 'tts', action: 'pitch_step', delta: key === '}' ? 0.05 : -0.05, preventDefault: true };
  }
  if (lowerKey === 'm') {
    return { target: 'tts', action: 'mute', preventDefault: true };
  }
  return { target: 'none', preventDefault: false };
}

export function resolveActiveTtsSourceText(options: {
  text?: unknown;
  translatedText?: unknown;
  translationActive?: boolean;
}): string {
  const translated = typeof options?.translatedText === 'string' ? options.translatedText : '';
  const original = typeof options?.text === 'string' ? options.text : '';
  return options?.translationActive && translated ? translated : original;
}

export function computeTtsSentenceOffsets(fullBase: unknown, sentences: unknown): number[] {
  const base = String(fullBase || '');
  const list = Array.isArray(sentences) ? sentences : [];
  const offsets: number[] = [];
  let cursor = 0;
  for (const item of list) {
    const s = String(item || '');
    const idx = s ? base.indexOf(s, cursor) : -1;
    if (idx >= 0) {
      offsets.push(idx);
      cursor = idx + s.length;
    } else {
      offsets.push(cursor);
      cursor += s.length;
    }
  }
  return offsets;
}

export function findSentenceIndexForCharOffset(offsets: unknown, absChar: number): number {
  const list = Array.isArray(offsets) ? offsets : [];
  if (list.length === 0) return 0;
  const target = typeof absChar === 'number' && Number.isFinite(absChar) ? absChar : 0;
  let found = 0;
  for (let i = 0; i < list.length; i++) {
    const off = typeof list[i] === 'number' && Number.isFinite(list[i]) ? list[i] : 0;
    if (off <= target) found = i;
    else break;
  }
  return found;
}

export interface TranslatedTranscriptTtsProgress {
  visible: boolean;
  isPlaying: boolean;
  isPaused: boolean;
  isLoading: boolean;
  currentSegment: number;
  totalSegments: number;
  percent: number;
  activeTimestamp: string;
  targetLanguage: string;
  ariaLabel: string;
  summaryText: string;
}

export function computeTranslatedTranscriptTtsProgress(options: {
  mode?: unknown;
  translationActive?: boolean;
  translatedText?: unknown;
  ttsStatus?: unknown;
  activeLineIndex?: number | null;
  activeTimestamp?: string | null;
  cues?: TranscriptCue[] | null;
  targetLanguage?: unknown;
  skipSilence?: boolean;
} = {}): TranslatedTranscriptTtsProgress {
  const opts = options || {};
  const mode = String(opts.mode || '').toLowerCase();
  const translationActive = Boolean(opts.translationActive);
  const translatedStr = typeof opts.translatedText === 'string' ? opts.translatedText : '';
  const targetLanguage = typeof opts.targetLanguage === 'string' ? opts.targetLanguage.trim() : '';
  const rawStatus = String(opts.ttsStatus || 'idle').toLowerCase();
  const isPlaying = rawStatus === 'playing';
  const isPaused = rawStatus === 'paused';
  const isLoading = rawStatus === 'loading';

  const empty: TranslatedTranscriptTtsProgress = {
    visible: false,
    isPlaying,
    isPaused,
    isLoading,
    currentSegment: 0,
    totalSegments: 0,
    percent: 0,
    activeTimestamp: '',
    targetLanguage,
    ariaLabel: 'Translated transcript TTS progress',
    summaryText: ''
  };

  if (mode !== 'transcript' || !translationActive) {
    return empty;
  }

  let cues: TranscriptCue[] = Array.isArray(opts.cues) && opts.cues.length > 0 ? opts.cues : [];
  if (cues.length === 0 && translatedStr.trim()) {
    const parsed = parseTranscriptCues(translatedStr, {
      skipSilence: opts.skipSilence !== false
    });
    cues = parsed.cues;
  }

  const totalSegments = cues.length;
  if (totalSegments === 0) {
    return empty;
  }

  let currentSegment = 0;
  let activeTimestamp = typeof opts.activeTimestamp === 'string' ? opts.activeTimestamp.trim() : '';

  if (isPlaying || isPaused) {
    let matchedIdx = -1;
    if (typeof opts.activeLineIndex === 'number' && Number.isFinite(opts.activeLineIndex)) {
      matchedIdx = cues.findIndex((c) => c.lineIndex === opts.activeLineIndex);
    }
    if (matchedIdx < 0 && activeTimestamp) {
      matchedIdx = cues.findIndex((c) => c.tsStr === activeTimestamp);
    }
    if (matchedIdx >= 0) {
      currentSegment = matchedIdx + 1;
      if (!activeTimestamp && cues[matchedIdx].tsStr) {
        activeTimestamp = cues[matchedIdx].tsStr;
      }
    } else {
      currentSegment = 1;
      if (!activeTimestamp && cues[0]?.tsStr) {
        activeTimestamp = cues[0].tsStr;
      }
    }
  } else if (isLoading) {
    currentSegment = 0;
    activeTimestamp = cues[0]?.tsStr || activeTimestamp;
  }

  const percent =
    totalSegments > 0 && currentSegment > 0
      ? Math.max(0, Math.min(100, Math.round((currentSegment / totalSegments) * 100)))
      : 0;

  const langPrefix = targetLanguage ? `${targetLanguage} · ` : '';
  const tsSuffix = activeTimestamp && (isPlaying || isPaused) ? ` · ${activeTimestamp}` : '';
  const stateLabel = isLoading
    ? 'Preparing TTS'
    : isPaused
    ? 'Paused TTS'
    : isPlaying
    ? 'Playing TTS'
    : 'Translated TTS';
  const summaryText = isLoading
    ? `${langPrefix}Generating ${totalSegments} segs`
    : `${langPrefix}${currentSegment}/${totalSegments}${tsSuffix}`;
  const ariaLabel = `${stateLabel}${targetLanguage ? ` (${targetLanguage})` : ''}: segment ${currentSegment} of ${totalSegments} (${percent}%)`;

  return {
    visible: true,
    isPlaying,
    isPaused,
    isLoading,
    currentSegment,
    totalSegments,
    percent,
    activeTimestamp,
    targetLanguage,
    ariaLabel,
    summaryText
  };
}
