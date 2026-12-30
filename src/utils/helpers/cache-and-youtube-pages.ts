import { clampPitch } from './primitives';
import {
  normalizeHistoryPageScope,
  normalizeHistoryTabVisibility,
  type HistoryPageScope
} from './settings-export';

const CACHE_KEY_PREFIXES = ['sum:', 'sut:', 'trn:', 'trt:'];
const SCOPED_PERSONA_KEY_SEGMENTS = ['technical:', 'quiz:', 'chronological:', 'executive:'];

export function getCacheKeyPrefix(mode: 'summary' | 'transcript', source: 'video' | 'text'): string {
  if (mode === 'transcript') {
    return source === 'text' ? 'trt:' : 'trn:';
  }
  return source === 'text' ? 'sut:' : 'sum:';
}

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
  const combined = [
    ...(Array.isArray(cacheIndexKeys) ? cacheIndexKeys : []),
    ...(Array.isArray(allKeys) ? allKeys : [])
  ];
  for (let i = 0; i < combined.length; i++) {
    const id = extractVideoIdFromCacheKey(combined[i]);
    if (id) seenIds.add(id);
  }
  return seenIds.size;
}

/**
 * Detects whether YouTube is currently rendering in Dark or Light mode.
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

export function getDraftStorageKey(videoId: string): string {
  return 'draft:' + videoId;
}

export function getGranularTtsRates(): number[] {
  return [0.5, 0.75, 1.0, 1.25, 1.5, 1.75, 2.0];
}

export function getSpeedIndicatorType(rate: number): 'speed-normal' | 'speed-boost' | 'speed-slow' {
  if (Math.abs(rate - 1.0) < 0.01) return 'speed-normal';
  if (rate > 1.0) return 'speed-boost';
  return 'speed-slow';
}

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
    return new Array(barCount).fill(0.08);
  }

  const bars: number[] = [];
  const baseFreq = 3.2 * rate;

  for (let i = 0; i < barCount; i++) {
    const normIdx = i / (barCount - 1);
    const formantCenter = 0.35 * Math.sqrt(pitch);
    const formantWidth = 0.28;
    const formantDist = Math.abs(normIdx - formantCenter);
    const formantWeight = Math.exp(-Math.pow(formantDist / formantWidth, 2));

    const harmonic1 = Math.sin(t * baseFreq * 2.1 + i * 0.8) * 0.5 + 0.5;
    const harmonic2 = Math.sin(t * baseFreq * 4.3 - i * 1.2) * 0.3 + 0.3;
    const harmonic3 = Math.cos(t * baseFreq * 1.1 + i * 0.4) * 0.2 + 0.2;
    const attackBoost = pulse * (0.3 + 0.7 * Math.sin(i * 0.5));

    let amp = (formantWeight * 0.5 + 0.25) * (harmonic1 * 0.45 + harmonic2 * 0.35 + harmonic3 * 0.2) + attackBoost;
    amp = Math.max(0.08, Math.min(1.0, amp * volume));
    bars.push(Math.round(amp * 100) / 100);
  }

  return bars;
}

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
