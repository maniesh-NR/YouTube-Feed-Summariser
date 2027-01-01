import { clampFiniteNumber } from '../settings-export';
import { classifySpeechSynthesisError } from '../tts-audio';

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

