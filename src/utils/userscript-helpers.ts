import {
  cleanDeArrowEmojis,
  cleanDeArrowUnformattedTitle,
  formatDeArrowTitle
} from './helpers/dearrow-format';
import {
  sanitizeYouTubeVideoId,
  safeWatchUrl,
  safeExternalUrl,
  resolveImagePreviewState
} from './helpers/security-urls';

import { clampPitch, formatSecondsToTimestamp } from './helpers/primitives';
import { formatMathSymbolsInText } from './helpers/math-formatting';

import {
  FREE_TEXT_MODELS,
  FREE_FACT_CHECK_MODELS,
  FREE_LIVE_MODELS,
  DECISION_COORDINATOR_MODEL
} from './helpers/model-catalog';
import {
  SUMMARY_PERSONA_PRESETS,
  resolveSummaryPersonaPromptSuffix
} from './helpers/summary-personas';
import { normalizeFollowUpTurn, normalizeFollowUpTurnsList, type NormalizedFollowUpTurn } from './helpers/followup-versions';
import {
  normalizeHistoryPageScope,
  normalizeHistoryTabVisibility,
  normalizeOutputLanguage,
  type HistoryPageScope
} from './helpers/settings-export';

export * from './helpers/window-bounds';
export * from './helpers/accent-theme';
export * from './helpers/dearrow-format';
export * from './helpers/security-urls';
export * from './helpers/overlay-dialogs';
export * from './helpers/storage-retention';
export * from './helpers/primitives';
export * from './helpers/math-formatting';
export * from './helpers/podcast';
export * from './helpers/batch-export';
export * from './helpers/model-catalog';
export * from './helpers/summary-personas';
export * from './helpers/formatting-prefs';
export * from './helpers/storyboard';
export * from './helpers/followup-versions';
export * from './helpers/transcript';
export * from './helpers/alt-titles';
export * from './helpers/response-ratings';
export * from './helpers/long-video-chapters';
export * from './helpers/summary-export';
export * from './helpers/visual-markers';
export * from './helpers/tts-audio';
export * from './helpers/video-frames';
export * from './helpers/settings-export';
export * from './helpers/media-playback';
export * from './helpers/history-search';
export * from './helpers/command-palette';


export function getCacheKeyPrefix(mode: 'summary' | 'transcript', source: 'video' | 'text'): string {
  if (mode === 'transcript') {
    return source === 'text' ? 'trt:' : 'trn:';
  }
  return source === 'text' ? 'sut:' : 'sum:';
}

export function resolveNextModelDown(currentModel: string, fallbackLadder: string[], availableModels: string[]): string | null {
  const isAsk = String(currentModel || '').toLowerCase().includes('ask');
  let startIdx = 0;
  if (!isAsk) {
    let idx = fallbackLadder.indexOf(currentModel);
    if (idx === -1) {
      idx = fallbackLadder.findIndex((m) => !m.includes('pro'));
      if (idx === -1) idx = 0;
    }
    startIdx = idx + 1;
  }
  for (let i = startIdx; i < fallbackLadder.length; i++) {
    const candidate = fallbackLadder[i];
    if (availableModels.length === 0 || availableModels.includes(candidate) || availableModels.includes(candidate + '-preview')) {
      return candidate;
    }
  }
  return null;
}

export interface AskFallbackDecision {
  shouldFallback: boolean;
  nextModel: string | null;
  reason: 'cancelled' | 'no_key' | 'no_eligible_model' | 'ladder_fallback';
  note?: string;
}

export function resolveAskFallbackPlan(options: {
  currentModel: string;
  fallbackLadder: string[];
  availableModels: string[];
  hasApiKey: boolean;
  cancelled?: boolean;
  errorMessage?: string;
}): AskFallbackDecision {
  if (options.cancelled) {
    return { shouldFallback: false, nextModel: null, reason: 'cancelled' };
  }
  if (!options.hasApiKey) {
    return { shouldFallback: false, nextModel: null, reason: 'no_key' };
  }
  const nextModel = resolveNextModelDown(
    options.currentModel,
    options.fallbackLadder,
    options.availableModels
  );
  if (!nextModel) {
    return { shouldFallback: false, nextModel: null, reason: 'no_eligible_model' };
  }
  const firstLine = (options.errorMessage || 'YouTube Ask failed').split('\n')[0];
  return {
    shouldFallback: true,
    nextModel,
    reason: 'ladder_fallback',
    note: `⚠ YouTube Ask failed (${firstLine}). Automatically proceeding with ${nextModel}.`
  };
}

// Speech cleanup & transcript cue lookup extracted to ./helpers/transcript.ts

/**
 * Detects whether YouTube is currently rendering in Dark or Light mode.
 * Checks YouTube's root <html> attribute (html[dark]), ytd-app[dark],
 * theme attributes, and body attributes.
 */
export function detectYouTubeTheme(doc?: any): 'dark' | 'light' {
  const targetDoc = doc || (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return 'dark';

  const docEl = targetDoc.documentElement;
  if (docEl) {
    if (typeof docEl.hasAttribute === 'function' && docEl.hasAttribute('dark')) return 'dark';
    if (typeof docEl.getAttribute === 'function') {
      const darkAttr = docEl.getAttribute('dark');
      if (darkAttr !== null && darkAttr !== 'false') return 'dark';
      const themeAttr = docEl.getAttribute('theme');
      if (themeAttr === 'dark') return 'dark';
    }
    if (docEl.classList && docEl.classList.contains && (docEl.classList.contains('dark') || docEl.classList.contains('yt-dark'))) {
      return 'dark';
    }
  }

  if (typeof targetDoc.querySelector === 'function') {
    if (targetDoc.querySelector('html[dark]')) return 'dark';
    if (targetDoc.querySelector('ytd-app[dark]')) return 'dark';
    const ytdApp = targetDoc.querySelector('ytd-app');
    if (ytdApp && typeof ytdApp.hasAttribute === 'function' && ytdApp.hasAttribute('dark')) return 'dark';
    if (targetDoc.body && typeof targetDoc.body.hasAttribute === 'function' && targetDoc.body.hasAttribute('dark')) return 'dark';
  }

  return 'light';
}

/**
 * Resolves the effective reader view theme based on user's manual selection,
 * sync toggle state, and detected YouTube theme.
 */
export function resolveReaderTheme(
  manualTheme: 'system' | 'light' | 'sepia' | 'dark' | string,
  syncWithYouTube: boolean,
  detectedYtTheme: 'dark' | 'light'
): 'light' | 'sepia' | 'dark' | 'system' {
  if (syncWithYouTube) {
    return detectedYtTheme;
  }
  if (['light', 'sepia', 'dark', 'system'].includes(manualTheme)) {
    return manualTheme as 'light' | 'sepia' | 'dark' | 'system';
  }
  return 'system';
}

/**
 * Bounded memory cache with LRU eviction to prevent runaway memory usage
 * in long-lived YouTube SPA sessions.
 */
export class BoundedMemoryCache<K, V> {
  private map = new Map<K, V>();
  private readonly maxCapacity: number;

  constructor(maxCapacity = 500) {
    this.maxCapacity = Math.max(1, maxCapacity);
  }

  get(key: K): V | undefined {
    if (!this.map.has(key)) return undefined;
    const value = this.map.get(key)!;
    // Refresh access order (delete and re-insert)
    this.map.delete(key);
    this.map.set(key, value);
    return value;
  }

  set(key: K, value: V): this {
    if (this.map.has(key)) {
      this.map.delete(key);
    } else if (this.map.size >= this.maxCapacity) {
      const oldestKey = this.map.keys().next().value;
      if (oldestKey !== undefined) {
        this.map.delete(oldestKey);
      }
    }
    this.map.set(key, value);
    return this;
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  delete(key: K): boolean {
    return this.map.delete(key);
  }

  clear(): void {
    this.map.clear();
  }

  get size(): number {
    return this.map.size;
  }

  keys(): IterableIterator<K> {
    return this.map.keys();
  }

  values(): IterableIterator<V> {
    return this.map.values();
  }

  entries(): IterableIterator<[K, V]> {
    return this.map.entries();
  }

  forEach(callbackfn: (value: V, key: K, map: Map<K, V>) => void, thisArg?: any): void {
    this.map.forEach(callbackfn, thisArg);
  }

  [Symbol.iterator](): IterableIterator<[K, V]> {
    return this.map[Symbol.iterator]();
  }
}

/**
 * Returns the storage key for auto-saved follow-up chat drafts.
 */
export function getDraftStorageKey(videoId: string): string {
  return 'draft:' + videoId;
}

/**
 * Returns granular TTS playback speed presets with 0.25x steps.
 */
export function getGranularTtsRates(): number[] {
  return [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
}

/**
 * Determines the visual indicator style type based on playback speed setting.
 */
export function getSpeedIndicatorType(rate: number): 'speed-normal' | 'speed-boost' | 'speed-slow' {
  if (Math.abs(rate - 1.0) < 0.01) return 'speed-normal';
  if (rate > 1.0) return 'speed-boost';
  return 'speed-slow';
}


// Single-video JSON export formatters extracted to ./helpers/summary-export.ts

/**
 * Calculates normalized amplitudes (0.0 to 1.0) for a dynamic speech waveform visualizer.
 * Models human voice frequency spectrum, pitch shifting, playback speed cadence,
 * and syllable attack pulses.
 */
export function computeWaveformAmplitudes(options: {
  isPlaying: boolean;
  volume?: number;
  pitch?: number;
  rate?: number;
  timestamp?: number;
  barCount?: number;
  boundaryPulse?: number;
}): number[] {
  const barCount = Math.max(4, options.barCount || 12);
  const volume = options.volume !== undefined ? Math.max(0, Math.min(1, options.volume)) : 1.0;
  const pitch = options.pitch !== undefined ? clampPitch(options.pitch) : 1.0;
  const rate = options.rate !== undefined ? Math.max(0.25, Math.min(3, options.rate)) : 1.0;
  const t = (options.timestamp !== undefined ? options.timestamp : Date.now()) / 1000;
  const pulse = Math.max(0, Math.min(1, options.boundaryPulse || 0));

  if (!options.isPlaying || volume === 0) {
    // Resting flatline
    return new Array(barCount).fill(0.08);
  }

  const bars: number[] = [];
  const baseFreq = 3.2 * rate;

  for (let i = 0; i < barCount; i++) {
    const normIdx = i / (barCount - 1); // 0 (bass) to 1 (treble)

    // Speech formant model: Human speech has formant energy peaks around low-mid frequencies
    // Shift formant peaks up or down according to pitch
    const formantCenter = 0.35 * Math.sqrt(pitch);
    const formantWidth = 0.28;
    const formantDist = Math.abs(normIdx - formantCenter);
    const formantWeight = Math.exp(-Math.pow(formantDist / formantWidth, 2));

    // Dynamic wave oscillations representing voice harmonics & prosody
    const harmonic1 = Math.sin(t * baseFreq * 2.1 + i * 0.8) * 0.5 + 0.5;
    const harmonic2 = Math.sin(t * baseFreq * 4.3 - i * 1.2) * 0.3 + 0.3;
    const harmonic3 = Math.cos(t * baseFreq * 1.1 + i * 0.4) * 0.2 + 0.2;

    // Boundary pulse creates syllable attack
    const attackBoost = pulse * (0.3 + 0.7 * Math.sin(i * 0.5));

    // Combine formants, harmonics, rhythm, and syllable pulse
    let amp = (formantWeight * 0.5 + 0.25) * (harmonic1 * 0.45 + harmonic2 * 0.35 + harmonic3 * 0.2) + attackBoost;

    // Apply speech volume and clamp
    amp = Math.max(0.08, Math.min(1.0, amp * volume));
    bars.push(Math.round(amp * 100) / 100);
  }

  return bars;
}

// History visibility & page scope normalizers extracted to ./helpers/settings-export.ts

export function extractYouTubePathAndSearch(pathnameOrUrl: unknown): string {
  const raw = String(pathnameOrUrl || '').trim();
  if (!raw) return '/';
  if (/^https?:\/\//i.test(raw)) {
    try {
      const parsed = new URL(raw);
      return `${parsed.pathname || '/'}${parsed.search || ''}`;
    } catch {
      return raw;
    }
  }
  return raw.startsWith('/') ? raw : `/${raw}`;
}

export function isYouTubeVideoPage(pathnameOrUrl: unknown): boolean {
  const path = extractYouTubePathAndSearch(pathnameOrUrl).toLowerCase();
  return (
    path.startsWith('/watch') ||
    path.startsWith('/shorts') ||
    path.startsWith('/live') ||
    /[?&]v=[a-z0-9_-]{6,}/i.test(path)
  );
}

export function isYouTubeHomeFeedPage(pathnameOrUrl: unknown): boolean {
  const path = extractYouTubePathAndSearch(pathnameOrUrl).toLowerCase();
  if (isYouTubeVideoPage(path)) return false;
  const pathOnly = path.split('?')[0].split('#')[0] || '/';
  return pathOnly === '/' || pathOnly === '' || pathOnly.startsWith('/feed');
}

export function isPageInFullscreen(docOverride?: Document | null): boolean {
  const doc: any = docOverride ?? (typeof document !== 'undefined' ? document : null);
  if (!doc) return false;
  if (
    doc.fullscreenElement ||
    doc.webkitFullscreenElement ||
    doc.mozFullScreenElement ||
    doc.msFullscreenElement ||
    doc.fullscreen === true ||
    doc.webkitIsFullScreen === true
  ) {
    return true;
  }
  try {
    if (
      typeof doc.querySelector === 'function' &&
      doc.querySelector(
        'ytd-app[fullscreen], ytd-watch-flexy:not([hidden])[fullscreen], .html5-video-player.ytp-fullscreen, [data-sim-fullscreen="true"]'
      )
    ) {
      return true;
    }
  } catch {
    // Ignore selector errors in minimal document shims
  }
  return false;
}

export function shouldShowHistoryTab(options: {
  visibility: unknown;
  cachedCount: number;
  activeTabCount: number;
  showHistoryBottomTab?: boolean;
  pageScope?: HistoryPageScope | string;
  currentPage?: string;
  isHomeFeedPage?: boolean;
  isFullscreen?: boolean;
}): boolean {
  if (options.isFullscreen) return false;
  if (options.showHistoryBottomTab === false) return false;
  const scope = normalizeHistoryPageScope(options.pageScope);
  if (scope === 'home_only') {
    if (typeof options.isHomeFeedPage === 'boolean') {
      if (!options.isHomeFeedPage) return false;
    } else if (typeof options.currentPage === 'string' && options.currentPage.trim().length > 0) {
      if (!isYouTubeHomeFeedPage(options.currentPage)) return false;
    }
  }
  const visibility = normalizeHistoryTabVisibility(options.visibility);
  if (options.cachedCount <= 0) return false;
  if (visibility === 'never') return false;
  if (visibility === 'with_tabs') return options.activeTabCount > 0;
  return true;
}

// Response rating helpers extracted to ./helpers/response-ratings.ts


// Alt-title card mode & sanitization helpers extracted to ./helpers/alt-titles.ts

export function normalizeCompactOptionsMap(raw: unknown): Record<string, boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, boolean> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && typeof v === 'boolean') {
      out[k] = v;
    }
  }
  return out;
}

export function extractVideoIdFromHref(href: string): string | null {
  if (!href || typeof href !== 'string') return null;
  const watchMatch = /[?&]v=([a-zA-Z0-9_-]{8,32})/.exec(href);
  if (watchMatch) return watchMatch[1];
  const shortsMatch = /\/shorts\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
  if (shortsMatch) return shortsMatch[1];
  const liveMatch = /\/live\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
  if (liveMatch) return liveMatch[1];
  return null;
}

export function pruneTimestampIndex(
  index: Record<string, number>,
  maxEntries: number,
  protectedKeys: Set<string> = new Set()
): { kept: Record<string, number>; evicted: string[] } {
  const safeMax = Math.max(1, Math.floor(maxEntries));
  const cleaned: Record<string, number> = {};
  for (const [k, v] of Object.entries(index || {})) {
    if (k && k !== '__proto__' && k !== 'constructor' && k !== 'prototype' && typeof v === 'number' && Number.isFinite(v)) {
      cleaned[k] = v;
    }
  }
  const entries = Object.entries(cleaned).sort((a, b) => a[1] - b[1]);
  const evicted: string[] = [];
  if (entries.length > safeMax) {
    let remainingCount = entries.length;
    for (const [key] of entries) {
      if (remainingCount <= safeMax) break;
      if (protectedKeys.has(key)) continue;
      delete cleaned[key];
      evicted.push(key);
      remainingCount--;
    }
  }
  return { kept: cleaned, evicted };
}

export function computeDecorrelatedJitterDelay(
  prevDelayMs: number,
  baseMs = 2000,
  maxMs = 60000,
  retryAfterMs = 0,
  randomSample = Math.random()
): number {
  const safeBase = Math.max(250, baseMs);
  const safePrev = Math.max(safeBase, prevDelayMs || safeBase);
  const safeMax = Math.max(safeBase, maxMs);
  const upper = Math.min(safeMax, safePrev * 3);
  const sample = Math.max(0, Math.min(1, Number.isFinite(randomSample) ? randomSample : 0.5));
  const jittered = Math.round(safeBase + sample * Math.max(0, upper - safeBase));
  if (retryAfterMs > 0) {
    return Math.min(safeMax, Math.max(jittered, Math.round(retryAfterMs)));
  }
  return jittered;
}

export interface MutationSignalInput {
  type: 'childList' | 'characterData' | 'attributes';
  inNoiseSubtree: boolean;
  inTitleOrDeArrowSubtree: boolean;
  attributeName?: string | null;
  hasFeedOrDeArrowNodes?: boolean;
}

export function isRelevantMutationSignal(sig: MutationSignalInput): boolean {
  if (!sig) return false;
  if (sig.type === 'attributes') {
    if (sig.attributeName === 'data-dearrow' || sig.attributeName === 'data-dearrow-title') {
      return true;
    }
    if (sig.attributeName === 'style' || sig.attributeName === 'class') {
      return Boolean(!sig.inNoiseSubtree && sig.inTitleOrDeArrowSubtree);
    }
    return false;
  }
  if (sig.inNoiseSubtree && !sig.inTitleOrDeArrowSubtree) {
    return false;
  }
  if (sig.type === 'characterData') {
    return Boolean(sig.inTitleOrDeArrowSubtree);
  }
  if (sig.type === 'childList') {
    return Boolean(sig.hasFeedOrDeArrowNodes || (sig.inTitleOrDeArrowSubtree && !sig.inNoiseSubtree));
  }
  return false;
}

// Transcript cue sync lookup extracted to ./helpers/transcript.ts; channel title rules & auto-title decisions extracted to ./helpers/alt-titles.ts

const CACHE_KEY_PREFIXES = ['sum:', 'sut:', 'trn:', 'trt:'];
const SCOPED_PERSONA_KEY_SEGMENTS = ['technical:', 'quiz:', 'chronological:', 'executive:'];

export function extractVideoIdFromCacheKey(key: string): string {
  if (!key || typeof key !== 'string') return '';
  if (!CACHE_KEY_PREFIXES.some((p) => key.startsWith(p))) return '';
  const rest = key.slice(4);
  for (const seg of SCOPED_PERSONA_KEY_SEGMENTS) {
    if (rest.startsWith(seg)) {
      return rest.slice(seg.length);
    }
  }
  return rest;
}

export function countUniqueCachedVideoIds(
  allKeys: string[],
  cacheIndexKeys: string[] = []
): number {
  const seenIds = new Set<string>();
  const combined = [...(Array.isArray(cacheIndexKeys) ? cacheIndexKeys : []), ...(Array.isArray(allKeys) ? allKeys : [])];
  for (let i = 0; i < combined.length; i++) {
    const id = extractVideoIdFromCacheKey(combined[i]);
    if (id) seenIds.add(id);
  }
  return seenIds.size;
}

// Background alt-title deferral helper extracted to ./helpers/alt-titles.ts

// Summary persona presets extracted to ./helpers/summary-personas.ts

// Chapter parsing, long-video chunking & Obsidian Markdown export helpers extracted to ./helpers/long-video-chapters.ts and ./helpers/summary-export.ts


// Caption track parsing, sponsor stripping, transcript title extraction & watch metadata helpers extracted to ./helpers/transcript.ts and ./helpers/alt-titles.ts

export function extractGeminiNonThoughtText(parts: Array<{ text?: string; thought?: boolean } | null | undefined>): string {
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => p && !p.thought && typeof p.text === 'string')
    .map((p) => p!.text!)
    .join('')
    .trim();
}

// Theme mode and UI/generated text formatting helpers extracted to ./helpers/formatting-prefs.ts

export function buildFollowUpModelCandidates(options: {
  selectedModel?: string;
  fallbackLadder?: string[];
  availableModels?: string[] | null;
}): string[] {
  const opts = options || {};
  const isTextEligible = (m: string) => {
    const lower = String(m || '').trim().toLowerCase();
    if (!lower) return false;
    return !/(?:transcribe|translate|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm|decision-)/.test(lower);
  };

  const ladder = Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : [];
  const selected = String(opts.selectedModel || '').trim();
  const isAskSelected = selected.toLowerCase().includes('ask');

  const ordered: string[] = [];
  const pushUnique = (model: string) => {
    const clean = String(model || '').trim();
    if (clean && !ordered.includes(clean)) {
      ordered.push(clean);
    }
  };

  if (selected && (isAskSelected || isTextEligible(selected))) {
    pushUnique(selected);
  }

  let startIdx = 0;
  if (selected && !isAskSelected) {
    const idx = ladder.indexOf(selected);
    if (idx !== -1) {
      startIdx = idx + 1;
    } else {
      startIdx = 0;
    }
  }

  for (let i = startIdx; i < ladder.length; i++) {
    const candidate = String(ladder[i] || '').trim();
    if (candidate && isTextEligible(candidate)) {
      pushUnique(candidate);
    }
  }

  // If the chosen model is at the bottom of the ladder (or had no downward rungs),
  // wrap around to earlier ladder rungs so users never dead-end on a 404/unavailable rung.
  if (ordered.length <= 1 && ladder.length > 0) {
    for (let i = 0; i < ladder.length; i++) {
      const candidate = String(ladder[i] || '').trim();
      if (candidate && isTextEligible(candidate)) {
        pushUnique(candidate);
      }
    }
  }

  const avail = Array.isArray(opts.availableModels)
    ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
    : [];
  if (avail.length === 0) {
    return ordered;
  }

  const availSet = new Set(avail);
  const filtered: string[] = [];
  for (const candidate of ordered) {
    if (candidate.toLowerCase().includes('ask')) {
      filtered.push(candidate);
      continue;
    }
    if (availSet.has(candidate)) {
      if (!filtered.includes(candidate)) filtered.push(candidate);
    } else if (availSet.has(candidate + '-preview')) {
      if (!filtered.includes(candidate + '-preview')) filtered.push(candidate + '-preview');
    } else if (candidate === selected && !filtered.includes(candidate)) {
      // Always keep the user's explicit selected model first so it is tried or visibly triggers fallback
      filtered.push(candidate);
    }
  }
  if (filtered.length <= 1 && ladder.length > 0) {
    for (const candidate of ladder) {
      if (!candidate || !isTextEligible(candidate)) continue;
      if (availSet.has(candidate) && !filtered.includes(candidate)) {
        filtered.push(candidate);
      } else if (availSet.has(candidate + '-preview') && !filtered.includes(candidate + '-preview')) {
        filtered.push(candidate + '-preview');
      }
    }
  }
  return filtered.length > 0 ? filtered : ordered;
}

// TTS/voice mode, validation, and error classification helpers extracted to ./helpers/tts-audio.ts
// normalizeOutputLanguage extracted to ./helpers/settings-export.ts

export function buildFactCheckModelCandidates(options: {
  explicitModel?: string;
  factModel?: string;
  primaryModel?: string;
  defaultModel?: string;
  factPreferred?: string[];
  fallbackLadder?: string[];
  textModels?: string[];
  availableModels?: string[] | null;
}): string[] {
  const opts = options || {};
  const isFactEligible = (m: string) => {
    const lower = String(m || '').trim().toLowerCase();
    if (!lower) return false;
    return !/(?:ask|transcribe|translate|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm|decision-)/.test(lower);
  };

  const orderedBase: string[] = [];
  const pushUnique = (list: string[], model: string) => {
    const clean = String(model || '').trim();
    if (clean && isFactEligible(clean) && !list.includes(clean)) {
      list.push(clean);
    }
  };

  if (opts.explicitModel) pushUnique(orderedBase, opts.explicitModel);
  if (opts.factModel) pushUnique(orderedBase, opts.factModel);
  for (const m of Array.isArray(opts.factPreferred) ? opts.factPreferred : []) pushUnique(orderedBase, m);
  if (opts.primaryModel) pushUnique(orderedBase, opts.primaryModel);
  if (opts.defaultModel) pushUnique(orderedBase, opts.defaultModel);
  for (const m of Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : []) pushUnique(orderedBase, m);
  for (const m of Array.isArray(opts.textModels) ? opts.textModels : []) pushUnique(orderedBase, m);

  const avail = Array.isArray(opts.availableModels)
    ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
    : [];
  if (avail.length === 0) {
    return orderedBase;
  }

  const availSet = new Set(avail);
  const resolved: string[] = [];
  for (const m of orderedBase) {
    if (availSet.has(m)) {
      pushUnique(resolved, m);
    } else if (availSet.has(m + '-preview')) {
      pushUnique(resolved, m + '-preview');
    }
  }

  const discovered = avail
    .filter((m) => /^(?:gemini|gemma)-/i.test(m) && isFactEligible(m) && !resolved.includes(m))
    .sort((a, b) => {
      const rank = (name: string) => {
        const lower = name.toLowerCase();
        if (lower.includes('flash') && !lower.includes('lite')) return 0;
        if (lower.includes('flash')) return 1;
        if (lower.includes('pro')) return 2;
        return 3;
      };
      return rank(a) - rank(b);
    });
  for (const m of discovered) {
    pushUnique(resolved, m);
  }

  return resolved.length > 0 ? resolved : orderedBase;
}

// Storyboard parsing and thumbnail fallback helpers extracted to ./helpers/storyboard.ts

// Visual marker parsing and fallback helpers extracted to ./helpers/visual-markers.ts

export type SummaryWindowTitleMode = 'ai' | 'original';

export function resolveSummaryWindowDisplayTitle(options: {
  mode?: SummaryWindowTitleMode | string | null;
  aiTitle?: string | null;
  originalTitle?: string | null;
  fallbackTitle?: string | null;
}): {
  mode: SummaryWindowTitleMode;
  displayTitle: string;
  hasAiTitle: boolean;
  hasOriginalTitle: boolean;
} {
  const aiTitle = String(options?.aiTitle || '').trim();
  const originalTitle = String(options?.originalTitle || '').trim();
  const fallbackTitle = String(options?.fallbackTitle || '').trim() || 'Video summary';
  const requested: SummaryWindowTitleMode = options?.mode === 'original' ? 'original' : 'ai';
  if (requested === 'original') {
    return {
      mode: 'original',
      displayTitle: originalTitle || aiTitle || fallbackTitle,
      hasAiTitle: Boolean(aiTitle),
      hasOriginalTitle: Boolean(originalTitle)
    };
  }
  const resolvedMode: SummaryWindowTitleMode = aiTitle ? 'ai' : 'original';
  return {
    mode: resolvedMode,
    displayTitle: aiTitle || originalTitle || fallbackTitle,
    hasAiTitle: Boolean(aiTitle),
    hasOriginalTitle: Boolean(originalTitle)
  };
}

export function normalizeAutoFactCheckSetting(val: unknown): boolean {
  return val !== false;
}

// Follow-up versioning, minimize audio policy, and model catalog extracted to ./helpers/followup-versions.ts & ./helpers/model-catalog.ts

// --- SMART GEMINI API ERROR CLASSIFICATION ---

export type GeminiErrorKind =
  | 'RATE_LIMIT'
  | 'TOOL_LIMIT'
  | 'VIDEO_LIMIT'
  | 'UNSUPPORTED_FEATURE'
  | 'QUOTA_EXHAUSTED'
  | 'MODEL_UNAVAILABLE'
  | 'AUTH'
  | 'NETWORK'
  | 'UNKNOWN';

export interface GeminiErrorClassification {
  kind: GeminiErrorKind;
  shouldDropFileData: boolean;
  shouldDropTools: boolean;
  shouldCooldownModel: boolean;
  userFriendlyMessage: string;
}

export function classifyGeminiApiError(
  statusOrErr: unknown,
  rawText = ''
): GeminiErrorClassification {
  const errObj = statusOrErr && typeof statusOrErr === 'object' ? (statusOrErr as Record<string, any>) : null;
  const status = typeof statusOrErr === 'number' ? statusOrErr : Number(errObj?.status || 0);
  const msg = String(errObj?.message || '');
  const violations = Array.isArray(errObj?.violations) ? errObj.violations.join(' ') : '';
  const combined = `${msg} ${String(errObj?.raw || '')} ${rawText} ${violations}`.toLowerCase();
  const retryMs = typeof errObj?.retryMs === 'number' ? errObj.retryMs : 0;

  if (status === 401 || /api key not valid|invalid api key|permission_denied.*api key|unauthenticated/.test(combined)) {
    return {
      kind: 'AUTH',
      shouldDropFileData: false,
      shouldDropTools: false,
      shouldCooldownModel: false,
      userFriendlyMessage: 'Invalid or missing Gemini API key. Check your API key in Settings.'
    };
  }

  if (
    /youtubevideoinput|8\s*hour|video\s*input\s*(limit|hour|quota)|file_data.*(?:unsupported|invalid|not supported)|gemma.*file_data/.test(combined)
  ) {
    return {
      kind: 'VIDEO_LIMIT',
      shouldDropFileData: true,
      shouldDropTools: false,
      shouldCooldownModel: false,
      userFriendlyMessage: 'Direct video stream limit or format unsupported on this model — retrying with transcript context.'
    };
  }

  if (
    /searchgrounding|grounding.*quota|google_search.*(?:unsupported|quota|not enabled)|google_maps.*unsupported|tool.*(?:unsupported|not supported|quota)/.test(combined)
  ) {
    return {
      kind: 'TOOL_LIMIT',
      shouldDropFileData: false,
      shouldDropTools: true,
      shouldCooldownModel: false,
      userFriendlyMessage: 'Search or grounding tool unavailable for this request — retrying directly.'
    };
  }

  if (
    status === 400 &&
    /developer instruction|systeminstruction|speechmetadata|thinking|resolution|multimodal|unsupported|invalid argument/.test(combined)
  ) {
    return {
      kind: 'UNSUPPORTED_FEATURE',
      shouldDropFileData: /file_data|multimodal|video|media/.test(combined),
      shouldDropTools: /tool|search|map|function|code/.test(combined),
      shouldCooldownModel: false,
      userFriendlyMessage: 'Model parameter adjusted automatically for compatibility.'
    };
  }

  if (status === 404 || status === 503 || /not found|overloaded|model.*unavailable|does not support generatecontent/.test(combined)) {
    return {
      kind: 'MODEL_UNAVAILABLE',
      shouldDropFileData: false,
      shouldDropTools: false,
      shouldCooldownModel: true,
      userFriendlyMessage: 'This model is currently unavailable — switching to next free model.'
    };
  }

  if (status === 429) {
    const isDailyOrTierHard =
      /perday|daily.*quota|daily.*limit|billing|protier|plan.*exhausted|insufficient.*quota|resource has been exhausted.*day/.test(combined) ||
      retryMs > 120000;
    if (isDailyOrTierHard) {
      return {
        kind: 'QUOTA_EXHAUSTED',
        shouldDropFileData: false,
        shouldDropTools: false,
        shouldCooldownModel: true,
        userFriendlyMessage: 'Model quota limit reached — automatically trying next free model.'
      };
    }
    return {
      kind: 'RATE_LIMIT',
      shouldDropFileData: false,
      shouldDropTools: /tool|search|ground/.test(combined),
      shouldCooldownModel: true,
      userFriendlyMessage: 'Rate limit reached briefly on this model — try another free model or retry in a few seconds.'
    };
  }

  if (/timed out|network error|failed to fetch|offline/.test(combined)) {
    return {
      kind: 'NETWORK',
      shouldDropFileData: false,
      shouldDropTools: false,
      shouldCooldownModel: false,
      userFriendlyMessage: 'Temporary network error contacting Gemini — please retry or switch models.'
    };
  }

  return {
    kind: 'UNKNOWN',
    shouldDropFileData: false,
    shouldDropTools: false,
    shouldCooldownModel: false,
    userFriendlyMessage: msg || rawText || `Request failed (${status || 'error'}).`
  };
}

// Natural TTS WAV/PCM synthesis, voice ranking, and custom voice profiles extracted to ./helpers/tts-audio.ts

// --- FOLLOW-UP CHAT DELETION HELPERS ---

export function deleteFollowUpTurnAtIndex(turns: any[], idx: number): NormalizedFollowUpTurn[] {
  const normList = normalizeFollowUpTurnsList(turns);
  if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
    return normList;
  }
  return [...normList.slice(0, idx), ...normList.slice(idx + 1)];
}

export function clearFollowUpTurns(): NormalizedFollowUpTurn[] {
  return [];
}

// --- TRANSLATE & TRANSLATED TRANSCRIPT PROMPTS ---

export function buildTranslatePrompt(
  text: string,
  targetLanguage: string,
  mode: 'summary' | 'transcript' = 'summary'
): string {
  const lang = normalizeOutputLanguage(targetLanguage);
  const clipped = String(text || '').slice(0, 60000);
  if (mode === 'transcript') {
    return buildTranslatedTranscriptPrompt(clipped, lang);
  }
  return `Translate the following YouTube video summary accurately into ${lang}.
Preserve all Markdown headings, bullet lists, [MM:SS] / [H:MM:SS] timestamps, URLs, and [[FRAME ...]] / [[IMG ...]] / [[GEN ...]] / [[IMAGE ...]] visual markers exactly as formatted.
Do not add commentary or omit sections.

TEXT TO TRANSLATE:
"""
${clipped}
"""`;
}

export function buildTranslatedTranscriptPrompt(
  transcriptText: string,
  targetLanguage: string
): string {
  const lang = normalizeOutputLanguage(targetLanguage);
  const clipped = String(transcriptText || '').slice(0, 60000);
  return `Translate every spoken line in this YouTube transcript faithfully into ${lang}.
Preserve every [MM:SS] or [H:MM:SS] timestamp prefix and speaker label verbatim at the start of each line.
Keep natural meaning and tone; do not summarize or skip lines.

TRANSCRIPT TO TRANSLATE:
"""
${clipped}
"""`;
}

export function buildLiveTranslateSetupPayload(targetLanguage: string): Record<string, any> {
  const lang = normalizeOutputLanguage(targetLanguage);
  return {
    setup: {
      model: 'models/gemini-3.5-live-translate-preview',
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName: 'Kore' }
          }
        }
      },
      outputAudioTranscription: {},
      systemInstruction: {
        parts: [
          {
            text: `Translate all incoming speech accurately and naturally into ${lang}. Output only the translated speech.`
          }
        ]
      }
    }
  };
}

// --- REAL-TIME LIVE CONVERSATION PAYLOAD ---

export function buildLiveFollowUpSetupPayload(
  modelIdOrOpts:
    | string
    | {
        model?: string;
        modelId?: string;
        title?: string;
        summaryContext?: string;
        systemInstruction?: string;
        voiceName?: string;
        thinkingLevel?: string;
      },
  opts: {
    title?: string;
    summaryContext?: string;
    systemInstruction?: string;
    voiceName?: string;
    thinkingLevel?: string;
  } = {}
): Record<string, any> {
  const resolvedOpts =
    typeof modelIdOrOpts === 'object' && modelIdOrOpts !== null && !Array.isArray(modelIdOrOpts)
      ? modelIdOrOpts
      : (opts || {});
  const rawModel =
    typeof modelIdOrOpts === 'object' && modelIdOrOpts !== null && !Array.isArray(modelIdOrOpts)
      ? (modelIdOrOpts.model || modelIdOrOpts.modelId || FREE_LIVE_MODELS[0])
      : modelIdOrOpts;
  const cleanModel = String(rawModel || FREE_LIVE_MODELS[0]).replace(/^models\//, '').trim() || FREE_LIVE_MODELS[0];
  const isExtendedThinking = cleanModel.includes('extended-thinking');
  const genConfig: Record<string, any> = {
    responseModalities: ['AUDIO'],
    speechConfig: {
      voiceConfig: {
        prebuiltVoiceConfig: { voiceName: String(resolvedOpts.voiceName || 'Kore').trim() || 'Kore' }
      }
    }
  };
  if (isExtendedThinking) {
    genConfig.thinkingConfig = {
      thinkingLevel: String(resolvedOpts.thinkingLevel || 'medium').trim() || 'medium'
    };
  }
  const baseInstruction =
    String(resolvedOpts.systemInstruction || '').trim() ||
    'You are having a concise, factual real-time voice conversation about a YouTube video. Cite timestamps [MM:SS] when helpful and skip sponsor segments.';
  const extraParts: string[] = [];
  if (!String(resolvedOpts.systemInstruction || '').trim()) {
    if (resolvedOpts.title) extraParts.push(`Video title: ${String(resolvedOpts.title).slice(0, 200)}`);
    if (resolvedOpts.summaryContext) extraParts.push(`Summary context: ${String(resolvedOpts.summaryContext).slice(0, 4000)}`);
  }
  const fullInstruction = extraParts.length > 0 ? `${baseInstruction}\n\n${extraParts.join('\n')}` : baseInstruction;
  return {
    setup: {
      model: `models/${cleanModel}`,
      generationConfig: genConfig,
      outputAudioTranscription: {},
      inputAudioTranscription: {},
      systemInstruction: {
        parts: [
          {
            text: fullInstruction
          }
        ]
      }
    }
  };
}

// --- GEMINI-DECISION-1 PROCESS COORDINATOR ---

export function buildDecisionRequestBody(
  task: 'summary' | 'translation' | 'tts' | 'followup' | 'factcheck',
  candidates: string[],
  criteria: Record<string, string | number | boolean> = {}
): Record<string, any> {
  const cleanCandidates = Array.from(
    new Set((Array.isArray(candidates) ? candidates : []).map((c) => String(c || '').trim()).filter(Boolean))
  );
  // Sort criteria keys alphabetically (lexicographical ASCII) for Decisions API schema conformance
  const sortedKeys = Object.keys(criteria || {})
    .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
    .filter(Boolean)
    .sort();
  const normalizedCriteria: Record<string, string> = {};
  for (const k of sortedKeys) {
    normalizedCriteria[k] = String((criteria as Record<string, any>)[k]);
  }

  return {
    model: DECISION_COORDINATOR_MODEL,
    questions: {
      route: {
        type: 'CHOICE',
        prompt: `Select the best available free Gemini model candidate for task "${task}" given runtime constraints.`,
        choices: cleanCandidates.length > 0 ? cleanCandidates : [...FREE_TEXT_MODELS],
        criteria: normalizedCriteria
      }
    }
  };
}

export function parseDecisionChoice(res: any, candidates: string[]): string | null {
  const validSet = new Set((Array.isArray(candidates) ? candidates : []).map((c) => String(c || '').trim()));
  const rawChoice =
    res?.answers?.route?.choice ??
    res?.answers?.route?.value ??
    res?.decisions?.[0]?.answer ??
    res?.choice ??
    res?.selected ??
    '';
  const picked = String(rawChoice || '').replace(/^models\//, '').trim();
  if (picked && (validSet.size === 0 || validSet.has(picked))) {
    return picked;
  }
  return candidates[0] || null;
}

export type DeArrowComparisonVerdict = 'SAME_FORMATTED_COPY' | 'DISTINCT_DEARROW_TITLE';

export const DEARROW_COMPARISON_CHOICES: DeArrowComparisonVerdict[] = [
  'SAME_FORMATTED_COPY',
  'DISTINCT_DEARROW_TITLE'
];

export function normalizeTitleForComparison(title: string): string {
  const withoutEmoji = cleanDeArrowEmojis(String(title || ''));
  const withoutMarkers = cleanDeArrowUnformattedTitle(withoutEmoji);
  return withoutMarkers
    .replace(/[“”„‟]/g, '"')
    .replace(/[‘’‚‛]/g, "'")
    .replace(/['"`]/g, '')
    .replace(/[!?,.:;~—–\-_|/\\()[\]{}<>*#@$%^&+=]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function isDeArrowTitleSameAsOriginal(
  originalTitle: string,
  dearrowTitle: string
): boolean {
  const rawOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
  const rawDa = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
  if (!rawOrig || !rawDa) return false;
  if (rawOrig.toLowerCase() === rawDa.toLowerCase()) return true;
  const normOrig = normalizeTitleForComparison(rawOrig);
  const normDa = normalizeTitleForComparison(rawDa);
  if (!normOrig || !normDa) return false;
  if (normOrig === normDa) return true;
  const autoFormattedOrig = normalizeTitleForComparison(
    formatDeArrowTitle(rawOrig, { formatMode: 'sentence', cleanEmojis: true })
  );
  if (autoFormattedOrig && autoFormattedOrig === normDa) return true;
  return false;
}

export function buildDeArrowComparisonDecisionBody(
  originalTitle: string,
  dearrowTitle: string,
  criteria: Record<string, string | number | boolean> = {}
): Record<string, any> {
  const rawOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
  const rawDa = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
  const mergedCriteria: Record<string, string | number | boolean> = {
    ...(criteria || {}),
    dearrow_title: rawDa.slice(0, 220),
    normalized_match: String(isDeArrowTitleSameAsOriginal(rawOrig, rawDa)),
    original_title: rawOrig.slice(0, 220)
  };
  const sortedKeys = Object.keys(mergedCriteria)
    .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
    .filter(Boolean)
    .sort();
  const normalizedCriteria: Record<string, string> = {};
  for (const k of sortedKeys) {
    normalizedCriteria[k] = String(mergedCriteria[k]);
  }

  return {
    model: DECISION_COORDINATOR_MODEL,
    questions: {
      dearrow_comparison: {
        type: 'CHOICE',
        prompt: `Compare Original YouTube title ("${rawOrig}") vs DeArrow title ("${rawDa}"). Choose SAME_FORMATTED_COPY if DeArrow only changed capitalization, punctuation, or emojis while keeping essentially the same wording; choose DISTINCT_DEARROW_TITLE if DeArrow provides genuinely distinct non-clickbait replacement wording.`,
        choices: [...DEARROW_COMPARISON_CHOICES],
        criteria: normalizedCriteria
      }
    }
  };
}

export function parseDeArrowComparisonChoice(
  res: any,
  originalTitle = '',
  dearrowTitle = ''
): DeArrowComparisonVerdict {
  const rawChoice =
    res?.answers?.dearrow_comparison?.choice ??
    res?.answers?.dearrow_comparison?.value ??
    res?.answers?.route?.choice ??
    res?.answers?.route?.value ??
    res?.decisions?.[0]?.answer ??
    res?.choice ??
    res?.selected ??
    '';
  const normalized = String(rawChoice || '').trim().toUpperCase();
  if (normalized === 'SAME_FORMATTED_COPY' || normalized === 'DISTINCT_DEARROW_TITLE') {
    return normalized as DeArrowComparisonVerdict;
  }
  return isDeArrowTitleSameAsOriginal(originalTitle, dearrowTitle)
    ? 'SAME_FORMATTED_COPY'
    : 'DISTINCT_DEARROW_TITLE';
}

// Representative video frame & heatmap helpers extracted to ./helpers/video-frames.ts
// Settings export & import helpers extracted to ./helpers/settings-export.ts
// Exclusive media targeting, TTS playback timing, keyboard shortcuts & translated TTS progress extracted to ./helpers/media-playback.ts

export const MAX_FOLLOWUP_DRAFT_CHARS = 8000;

export function resolveFollowUpModelBudgetTokens(modelId = ''): number {
  const clean = String(modelId || '').replace(/^models\//, '').trim().toLowerCase();
  if (!clean) return 12000;
  if (clean.includes('ask')) return 8000;
  if (clean.includes('3.5-flash-lite') || clean.includes('3.1-flash-lite')) return 10000;
  if (clean.includes('3.8-flash') || clean.includes('3-flash') || clean.includes('3.8-live')) return 16000;
  if (clean.includes('gemma')) return 10000;
  return 12000;
}

export function estimateFollowUpPromptTokens(text = ''): number {
  if (typeof text !== 'string') return 0;
  const trimmed = text.trim();
  if (!trimmed) return 0;
  const cjkMatches = trimmed.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjkLen = Math.max(0, trimmed.length - cjkCount);
  return Math.max(1, cjkCount + Math.ceil(nonCjkLen / 4));
}

export interface FollowUpUsageMetrics {
  modelId: string;
  draftChars: number;
  maxDraftChars: number;
  draftPct: number;
  draftOverLimit: boolean;
  draftTokens: number;
  contextTokens: number;
  historyTokens: number;
  totalPromptTokens: number;
  budgetTokens: number;
  budgetPct: number;
  level: 'normal' | 'elevated' | 'critical';
  statusLabel: string;
}

export function computeFollowUpUsageMetrics(opts: {
  draftText?: string;
  summaryText?: string;
  turns?: Array<{ q?: string; a?: string }>;
  historyLimit?: number;
  modelId?: string;
} = {}): FollowUpUsageMetrics {
  const modelId = String(opts?.modelId || '').trim() || 'gemini-3.8-flash';
  const draftRaw = typeof opts?.draftText === 'string' ? opts.draftText : '';
  const draftChars = draftRaw.length;
  const maxDraftChars = MAX_FOLLOWUP_DRAFT_CHARS;
  const draftPct = Math.min(100, Math.round((draftChars / maxDraftChars) * 100));
  const draftOverLimit = draftChars > maxDraftChars;
  const draftTokens = estimateFollowUpPromptTokens(draftRaw);

  const summaryCap = modelId.toLowerCase().includes('ask') ? 5000 : 8000;
  const summarySlice =
    typeof opts?.summaryText === 'string' ? opts.summaryText.trim().slice(0, summaryCap) : '';
  const contextTokens = estimateFollowUpPromptTokens(summarySlice);

  const historyLimit =
    typeof opts?.historyLimit === 'number' && opts.historyLimit > 0 ? Math.floor(opts.historyLimit) : 6;
  const rawTurns = Array.isArray(opts?.turns) ? opts.turns.slice(-historyLimit) : [];
  let historyTokens = 0;
  for (const t of rawTurns) {
    if (!t) continue;
    historyTokens += estimateFollowUpPromptTokens(String(t.q || ''));
    historyTokens += estimateFollowUpPromptTokens(String(t.a || ''));
  }

  const totalPromptTokens = draftTokens + contextTokens + historyTokens;
  const budgetTokens = resolveFollowUpModelBudgetTokens(modelId);
  const budgetPct = Math.min(100, Math.round((totalPromptTokens / budgetTokens) * 100));
  const level: 'normal' | 'elevated' | 'critical' =
    draftOverLimit || budgetPct >= 90
      ? 'critical'
      : draftPct >= 80 || budgetPct >= 65
      ? 'elevated'
      : 'normal';
  const statusLabel = draftOverLimit
    ? 'Over limit'
    : level === 'critical'
    ? 'Near limit'
    : level === 'elevated'
    ? 'High'
    : 'Ready';

  return {
    modelId,
    draftChars,
    maxDraftChars,
    draftPct,
    draftOverLimit,
    draftTokens,
    contextTokens,
    historyTokens,
    totalPromptTokens,
    budgetTokens,
    budgetPct,
    level,
    statusLabel
  };
}

export interface FollowUpThreadSearchMatch {
  turnIndex: number;
  field: 'question' | 'answer';
  globalIndex: number;
}

export function findFollowUpThreadMatches(
  turns: Array<{ q?: string; a?: string; question?: string; answer?: string; versions?: any[]; activeVersionIndex?: number }>,
  rawQuery = ''
): { query: string; totalMatches: number; matches: FollowUpThreadSearchMatch[] } {
  const query = String(rawQuery || '').trim();
  if (!query || !Array.isArray(turns) || turns.length === 0) {
    return { query, totalMatches: 0, matches: [] };
  }
  const qLower = query.toLowerCase();
  const qLen = qLower.length;
  const matches: FollowUpThreadSearchMatch[] = [];

  const scanField = (text: string, turnIndex: number, field: 'question' | 'answer') => {
    const lower = String(text || '').toLowerCase();
    let cursor = 0;
    while (cursor < lower.length) {
      const idx = lower.indexOf(qLower, cursor);
      if (idx === -1) break;
      matches.push({ turnIndex, field, globalIndex: matches.length });
      cursor = idx + qLen;
    }
  };

  for (let i = 0; i < turns.length; i++) {
    const raw = turns[i];
    if (!raw) continue;
    const norm = normalizeFollowUpTurn(raw);
    const active = norm.versions[norm.activeVersionIndex];
    scanField(active?.question || norm.q || '', i, 'question');
    scanField(active?.answer || norm.a || '', i, 'answer');
  }

  return { query, totalMatches: matches.length, matches };
}

export function stepFollowUpMatchIndex(currentIndex: number, totalMatches: number, delta: number): number {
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

export function resolveFollowUpSearchSummary(activeIndex: number, totalMatches: number, rawQuery = ''): string {
  const query = String(rawQuery || '').trim();
  if (!query) return '';
  if (!Number.isFinite(totalMatches) || totalMatches <= 0) return 'No matches';
  const total = Math.floor(totalMatches);
  const clamped = Math.max(0, Math.min(total - 1, Math.floor(activeIndex)));
  return `${clamped + 1} of ${total}`;
}
