export function formatSecondsToTimestamp(seconds: number): string {
  const s = Math.floor(seconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function parseTimestampToSeconds(tsStr: string): number {
  const parts = tsStr.trim().split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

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

export function cleanTextForSpeech(
  text: string,
  options: { skipSilence?: boolean } = { skipSilence: true }
): string {
  if (!text) return '';
  const skipSilence = options?.skipSilence !== false;
  let clean = text;

  if (skipSilence) {
    // 1. Filter out lines that are purely silence / pause / music / applause markers
    const silenceLineRegex = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(\[(?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\]|\((?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\)|\.{3,}|[-_—]{2,})\s*$/gim;
    clean = clean.replace(silenceLineRegex, '');

    // 2. Filter out standalone silence / pause markers without timestamps
    const standaloneSilenceRegex = /^\s*(\[(?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\]|\((?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\)|\.{3,})\s*$/gim;
    clean = clean.replace(standaloneSilenceRegex, '');

    // 3. Remove inline silence / pause tokens
    clean = clean.replace(/\[(?:silence|pause|long pause|music|applause|laughter|no audio|blank)\]/gi, '');
    clean = clean.replace(/\((?:silence|pause|long pause|music|applause|laughter|no audio|blank)\)/gi, '');

    // 4. Collapse extended pause punctuation (e.g. ".....", "---")
    clean = clean.replace(/\.{3,}/g, '. ');
    clean = clean.replace(/[-_—]{2,}/g, ', ');

    // 5. Detect timestamp gaps > 3 seconds between consecutive timestamped transcript lines
    const lines = clean.split('\n');
    const processedLines: string[] = [];
    let prevTsSec = -1;

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(line);
      if (tsMatch) {
        const hrs = tsMatch[1] ? parseInt(tsMatch[1], 10) : 0;
        const mins = parseInt(tsMatch[2], 10);
        const secs = parseInt(tsMatch[3], 10);
        const currentTsSec = hrs * 3600 + mins * 60 + secs;
        const rest = tsMatch[4].trim();

        // If line has no meaningful words (just filler/empty), skip it
        if (!rest || /^(?:\[.*?\]|\(.*?\)|[-_.\s]+)$/.test(rest)) {
          continue;
        }

        prevTsSec = currentTsSec;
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

/**
 * Validates and clamps voice pitch within [0.5, 2.0], defaulting to 1.0.
 */
export function clampPitch(val: unknown): number {
  const num = typeof val === 'number' ? val : parseFloat(String(val));
  if (isNaN(num) || !isFinite(num)) return 1.0;
  const clamped = Math.max(0.5, Math.min(2.0, num));
  return Math.round(clamped * 100) / 100;
}

export interface SummaryExportPayload {
  generator: string;
  version: string;
  exportedAt: string;
  metadata: {
    videoId: string;
    videoTitle: string;
    channel: string;
    videoUrl: string;
    mode: 'summary' | 'transcript' | string;
    source: 'video' | 'text' | string;
    processingMode: 'fast' | 'deep' | string;
    persona?: SummaryPersona | string;
    model: string;
    ttsSettings?: {
      rate: number;
      volume: number;
      pitch: number;
      voice: string;
    };
  };
  content: {
    rawText: string;
    formattedText?: string;
    factCheck?: string | null;
    citations?: Array<{ uri: string; title: string }>;
    followUpQuestions?: Array<{ question: string; answer: string; sources?: Array<{ uri: string; title: string }> }>;
    ratings?: {
      main: ResponseRatingRecord | null;
      followUps: Record<string, ResponseRatingRecord>;
    };
  };
}

/**
 * Formats a transcript summary and rich metadata into an indented JSON file string.
 */
export function formatSummaryExportJson(data: {
  videoId: string;
  videoTitle?: string;
  channel?: string;
  mode?: string;
  source?: string;
  processingMode?: string;
  persona?: SummaryPersona | string;
  model?: string;
  text?: string;
  formattedText?: string;
  factCheck?: string | null;
  citations?: Array<{ uri: string; title: string }>;
  followUpQuestions?: Array<{ question: string; answer: string; sources?: Array<{ uri: string; title: string }> }>;
  ttsRate?: number;
  ttsVolume?: number;
  ttsPitch?: number;
  ttsVoice?: string;
  ratings?: {
    main: ResponseRatingRecord | null;
    followUps: Record<string, ResponseRatingRecord>;
  };
}): string {
  const payload: SummaryExportPayload = {
    generator: 'YouTube Feed Summariser (Gemini)',
    version: '2.12.0',
    exportedAt: new Date().toISOString(),
    metadata: {
      videoId: data.videoId,
      videoTitle: data.videoTitle || data.videoId || 'Untitled Video',
      channel: data.channel || 'YouTube Creator',
      videoUrl: safeWatchUrl(data.videoId) || '',
      mode: data.mode || 'summary',
      source: data.source || 'video',
      processingMode: data.processingMode || 'fast',
      persona: normalizeSummaryPersona(data.persona),
      model: data.model || 'gemini-3.8-flash',
      ttsSettings: {
        rate: typeof data.ttsRate === 'number' ? data.ttsRate : 1.0,
        volume: typeof data.ttsVolume === 'number' ? data.ttsVolume : 1.0,
        pitch: clampPitch(data.ttsPitch),
        voice: data.ttsVoice || 'ai:Kore'
      }
    },
    content: {
      rawText: data.text || '',
      formattedText: data.formattedText,
      factCheck: data.factCheck || null,
      citations: data.citations || [],
      followUpQuestions: data.followUpQuestions || [],
      ...(data.ratings ? { ratings: data.ratings } : {})
    }
  };

  return JSON.stringify(payload, null, 2);
}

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

export type HistoryTabVisibility = 'always' | 'with_tabs' | 'never';
export type HistoryPageScope = 'all_pages' | 'home_only';

export function normalizeHistoryTabVisibility(val: unknown): HistoryTabVisibility {
  if (val === 'always' || val === 'with_tabs' || val === 'never') {
    return val;
  }
  return 'always';
}

export function normalizeHistoryPageScope(val: unknown): HistoryPageScope {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'home_only' || s === 'home' || s === 'feed_only') {
    return 'home_only';
  }
  return 'all_pages';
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

export type ResponseRatingValue = 'up' | 'down' | null;

export interface ResponseRatingRecord {
  videoId: string;
  targetType: 'summary' | 'transcript' | 'followup';
  targetId: string;
  rating: 'up' | 'down';
  note?: string;
  updatedAt: number;
}

export function normalizeResponseRating(val: unknown): ResponseRatingValue {
  if (val === 'up' || val === 'down') return val;
  return null;
}

export function buildResponseRatingKey(
  videoId: string,
  targetType: 'summary' | 'transcript' | 'followup' | string,
  targetId = 'main'
): string {
  return `${videoId}:${targetType}:${targetId || 'main'}`;
}

export function applyResponseRating(
  ratingsMap: Record<string, ResponseRatingRecord>,
  options: {
    videoId: string;
    targetType: 'summary' | 'transcript' | 'followup';
    targetId?: string;
    rating: 'up' | 'down';
    note?: string;
    timestamp?: number;
  }
): {
  nextMap: Record<string, ResponseRatingRecord>;
  record: ResponseRatingRecord | null;
} {
  const targetId = options.targetId || 'main';
  const key = buildResponseRatingKey(options.videoId, options.targetType, targetId);
  const existing = ratingsMap[key];
  const nextMap = { ...ratingsMap };

  if (existing && existing.rating === options.rating && options.note === undefined) {
    delete nextMap[key];
    return { nextMap, record: null };
  }

  const record: ResponseRatingRecord = {
    videoId: options.videoId,
    targetType: options.targetType,
    targetId,
    rating: options.rating,
    note: options.note !== undefined ? options.note : existing?.note,
    updatedAt: options.timestamp ?? Date.now()
  };
  nextMap[key] = record;
  return { nextMap, record };
}

const SUPERSCRIPT_CHAR_MAP: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
  '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
  '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
  'n': 'ⁿ', 'i': 'ⁱ'
};

const SUBSCRIPT_CHAR_MAP: Record<string, string> = {
  '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
  '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
  '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
  'a': 'ₐ', 'e': 'ₑ', 'o': 'ₒ', 'x': 'ₓ', 'h': 'ₕ',
  'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ', 'n': 'ₙ', 'p': 'ₚ',
  's': 'ₛ', 't': 'ₜ'
};

const LATEX_COMMAND_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\\(?:text|mathrm|textbf|textit|mathbf|mathit|mathsf|mathtt|ce|units|operatorname)\{([^{}]*)\}/g, '$1'],
  [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2'],
  [/\\sqrt\{([^{}]+)\}/g, '√$1'],
  [/\\(?:approx|asymp)\b/g, '≈'],
  [/\\simeq\b/g, '≃'],
  [/\\cong\b/g, '≅'],
  [/\\equiv\b/g, '≡'],
  [/\\sim\b/g, '~'],
  [/\\pm\b/g, '±'],
  [/\\mp\b/g, '∓'],
  [/\\times\b/g, '×'],
  [/\\cdot\b/g, '·'],
  [/\\div\b/g, '÷'],
  [/\\(?:leq|le)\b/g, '≤'],
  [/\\(?:geq|ge)\b/g, '≥'],
  [/\\(?:neq|ne)\b/g, '≠'],
  [/\\ll\b/g, '≪'],
  [/\\gg\b/g, '≫'],
  [/\\(?:rightarrow|to)\b/g, '→'],
  [/\\(?:leftarrow|gets)\b/g, '←'],
  [/\\leftrightarrow\b/g, '↔'],
  [/\\(?:Rightarrow|implies)\b/g, '⇒'],
  [/\\(?:Leftrightarrow|iff)\b/g, '⇔'],
  [/\\infty\b/g, '∞'],
  [/\\partial\b/g, '∂'],
  [/\\nabla\b/g, '∇'],
  [/\\sum\b/g, '∑'],
  [/\\prod\b/g, '∏'],
  [/\\int\b/g, '∫'],
  [/\\propto\b/g, '∝'],
  [/\\in\b/g, '∈'],
  [/\\notin\b/g, '∉'],
  [/\\subseteq\b/g, '⊆'],
  [/\\subset\b/g, '⊂'],
  [/\\cup\b/g, '∪'],
  [/\\cap\b/g, '∩'],
  [/\\emptyset\b/g, '∅'],
  [/\\forall\b/g, '∀'],
  [/\\exists\b/g, '∃'],
  [/\\therefore\b/g, '∴'],
  [/\\because\b/g, '∵'],
  [/\\angle\b/g, '∠'],
  [/\\triangle\b/g, '△'],
  [/\\(?:degree|deg|circ)\b/g, '°'],
  [/\\alpha\b/g, 'α'],
  [/\\beta\b/g, 'β'],
  [/\\gamma\b/g, 'γ'],
  [/\\delta\b/g, 'δ'],
  [/\\(?:varepsilon|epsilon)\b/g, 'ε'],
  [/\\zeta\b/g, 'ζ'],
  [/\\eta\b/g, 'η'],
  [/\\(?:vartheta|theta)\b/g, 'θ'],
  [/\\iota\b/g, 'ι'],
  [/\\kappa\b/g, 'κ'],
  [/\\lambda\b/g, 'λ'],
  [/\\(?:mu|micro)\b/g, 'μ'],
  [/\\nu\b/g, 'ν'],
  [/\\xi\b/g, 'ξ'],
  [/\\pi\b/g, 'π'],
  [/\\rho\b/g, 'ρ'],
  [/\\sigma\b/g, 'σ'],
  [/\\tau\b/g, 'τ'],
  [/\\upsilon\b/g, 'υ'],
  [/\\(?:varphi|phi)\b/g, 'φ'],
  [/\\chi\b/g, 'χ'],
  [/\\psi\b/g, 'ψ'],
  [/\\omega\b/g, 'ω'],
  [/\\Gamma\b/g, 'Γ'],
  [/\\Delta\b/g, 'Δ'],
  [/\\Theta\b/g, 'Θ'],
  [/\\Lambda\b/g, 'Λ'],
  [/\\Xi\b/g, 'Ξ'],
  [/\\Pi\b/g, 'Π'],
  [/\\Sigma\b/g, 'Σ'],
  [/\\Phi\b/g, 'Φ'],
  [/\\Psi\b/g, 'Ψ'],
  [/\\Omega\b/g, 'Ω'],
  [/\\hbar\b/g, 'ℏ'],
  [/\\ell\b/g, 'ℓ'],
  [/\\AA\b/g, 'Å'],
  [/\\%/g, '%'],
  [/\\\$/g, '$'],
  [/\\&/g, '&'],
  [/\\(?:left|right)\b/g, ''],
  [/\\[,;:! ]/g, ' ']
];

function mapUnicodeScript(raw: string, map: Record<string, string>, fallbackPrefix: string): string {
  const chars = Array.from(raw);
  if (chars.length > 0 && chars.every((ch) => map[ch] !== undefined)) {
    return chars.map((ch) => map[ch]).join('');
  }
  return raw.length > 1 ? `${fallbackPrefix}(${raw})` : `${fallbackPrefix}${raw}`;
}

function convertLatexFragment(fragment: string): string {
  let out = fragment.trim();
  // Degree shortcuts first
  out = out.replace(/\^\s*\{\s*\\(?:circ|degree|deg)\s*\}/g, '°');
  out = out.replace(/\^\s*\\(?:circ|degree|deg)\b/g, '°');
  // Apply command replacements iteratively for nested \text{} / \frac{}
  for (let pass = 0; pass < 3; pass++) {
    const prev = out;
    for (const [re, rep] of LATEX_COMMAND_REPLACEMENTS) {
      out = out.replace(re, rep);
    }
    if (out === prev) break;
  }
  // Superscripts & subscripts
  out = out.replace(/\^\{([^{}]+)\}/g, (_m, inner) => mapUnicodeScript(inner, SUPERSCRIPT_CHAR_MAP, '^'));
  out = out.replace(/\^([0-9+\-=ni])/g, (_m, ch) => SUPERSCRIPT_CHAR_MAP[ch] || `^${ch}`);
  out = out.replace(/_\{([^{}]+)\}/g, (_m, inner) => mapUnicodeScript(inner, SUBSCRIPT_CHAR_MAP, '_'));
  out = out.replace(/_([0-9+\-=aehklmnopstx])/g, (_m, ch) => SUBSCRIPT_CHAR_MAP[ch] || `_${ch}`);
  // Clean remaining empty/redundant grouping braces inside math
  out = out.replace(/\{([^{}]*)\}/g, '$1');
  out = out.replace(/\s*°\s*/g, '°');
  out = out.replace(/\s{2,}/g, ' ').trim();
  return out;
}

/**
 * Formats inline/display LaTeX math & scientific symbols (such as $100^\circ\text{C}$ -> 100°C)
 * into clean Unicode text while preserving currency amounts like "$100 to $200".
 */
export function formatMathSymbolsInText(text: string): string {
  if (!text) return '';
  let out = String(text);

  // 1. Display math $$...$$ and \[...\]
  out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner) => convertLatexFragment(inner));
  out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner) => convertLatexFragment(inner));

  // 2. Inline math \(...\)
  out = out.replace(/\\\(([^\n]+?)\\\)/g, (_m, inner) => convertLatexFragment(inner));

  // 3. Inline math $...$ (guard against currency amounts like "$100 to $200")
  out = out.replace(/\$([^$\n]+?)\$/g, (match, inner) => {
    if (!inner || /^\s|\s$/.test(inner)) return match;
    const hasMathSignal =
      /[\\^{}_=<>~±×÷≈≠≤≥°]/.test(inner) ||
      /^[A-Za-z](?:\d+|['’])?$/.test(inner);
    if (!hasMathSignal) return match;
    return convertLatexFragment(inner);
  });

  // 4. Bare LaTeX scientific symbols outside $...$ (e.g., 100^\circ\text{C}, \approx, \pm)
  out = out.replace(/\^\s*\{\s*\\(?:circ|degree|deg)\s*\}/g, '°');
  out = out.replace(/\^\s*\\(?:circ|degree|deg)\b/g, '°');
  if (/\\(?:text|mathrm|textbf|textit|ce|approx|pm|times|div|leq|geq|neq|degree|circ|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|Delta|Sigma|Omega)\b/.test(out)) {
    for (const [re, rep] of LATEX_COMMAND_REPLACEMENTS) {
      out = out.replace(re, rep);
    }
    out = out.replace(/\s*°\s*/g, '°');
  }

  return out;
}

export interface WindowBounds {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type WindowSizeTier = 'compact' | 'medium' | 'wide';

export type ResizeDirection = 'n' | 's' | 'e' | 'w' | 'nw' | 'ne' | 'sw' | 'se';

export function clampWindowBounds(
  bounds: WindowBounds,
  viewport: { width: number; height: number },
  minWidth = 340,
  minHeight = 300
): WindowBounds {
  const vw = Math.max(280, viewport.width || 1280);
  const vh = Math.max(320, viewport.height || 800);
  const marginX = vw < 400 ? 8 : 12;
  const effMinW = Math.min(minWidth, Math.max(240, vw - marginX * 2));
  const effMinH = Math.min(minHeight, Math.max(220, vh - 64));
  const maxW = Math.max(effMinW, vw - marginX * 2);
  const maxH = Math.max(effMinH, vh - 64);

  const width = Math.round(Math.max(effMinW, Math.min(maxW, bounds.width)));
  const height = Math.round(Math.max(effMinH, Math.min(maxH, bounds.height)));
  const maxLeft = Math.max(marginX, vw - width - marginX);
  const maxTop = Math.max(12, vh - height - 52);
  const left = Math.round(Math.max(marginX, Math.min(maxLeft, bounds.left)));
  const top = Math.round(Math.max(12, Math.min(maxTop, bounds.top)));

  return { left, top, width, height };
}

export function computeDefaultWindowBounds(
  viewport: { width: number; height: number },
  cascadeIndex = 0,
  preferred?: Partial<WindowBounds> | null
): WindowBounds {
  const vw = Math.max(280, viewport.width || 1280);
  const vh = Math.max(320, viewport.height || 800);
  const marginX = vw < 400 ? 8 : 16;
  const maxDefaultW = Math.max(240, vw - marginX * 2);
  const minDefaultW = Math.min(360, maxDefaultW);
  const defaultWidth = preferred?.width ?? Math.min(920, Math.max(minDefaultW, vw - (vw < 400 ? 16 : 64)));
  const defaultHeight = preferred?.height ?? Math.min(760, Math.max(Math.min(380, vh - 72), vh - 110));
  const step = vw < 400 ? (Math.max(0, cascadeIndex) % 4) * 12 : (Math.max(0, cascadeIndex) % 5) * 28;
  const baseLeft = preferred?.left ?? Math.max(marginX, Math.round((vw - defaultWidth) / 2) + (vw < 400 ? 0 : step - 28));
  const baseTop = preferred?.top ?? Math.max(12, Math.round((vh - defaultHeight - 44) / 2) + step - (vw < 400 ? 0 : 28));

  return clampWindowBounds(
    { left: baseLeft, top: baseTop, width: defaultWidth, height: defaultHeight },
    { width: vw, height: vh }
  );
}

export function applyKeyboardWindowAdjustment(
  bounds: WindowBounds,
  mode: 'move' | 'resize',
  dir: ResizeDirection | null,
  key: string,
  shiftKey: boolean,
  viewport: { width: number; height: number },
  minWidth = 340,
  minHeight = 300
): { handled: boolean; bounds: WindowBounds } {
  const step = shiftKey ? 48 : 16;
  let dx = 0;
  let dy = 0;
  if (key === 'ArrowLeft') dx = -step;
  else if (key === 'ArrowRight') dx = step;
  else if (key === 'ArrowUp') dy = -step;
  else if (key === 'ArrowDown') dy = step;
  else return { handled: false, bounds };

  const vw = Math.max(280, viewport.width || 1280);
  const vh = Math.max(320, viewport.height || 800);
  const marginX = vw < 400 ? 8 : 12;
  const effMinW = Math.min(minWidth, Math.max(240, vw - marginX * 2));
  const effMinH = Math.min(minHeight, Math.max(220, vh - 64));

  if (mode === 'move') {
    return {
      handled: true,
      bounds: clampWindowBounds(
        {
          left: bounds.left + dx,
          top: bounds.top + dy,
          width: bounds.width,
          height: bounds.height
        },
        viewport,
        minWidth,
        minHeight
      )
    };
  }

  const edge = dir || 'se';
  const next: WindowBounds = { ...bounds };

  if (edge.includes('e')) {
    next.width = bounds.width + dx;
  }
  if (edge.includes('s')) {
    next.height = bounds.height + dy;
  }
  if (edge.includes('w')) {
    const maxWFromLeft = bounds.width + Math.max(0, bounds.left - marginX);
    const proposedW = Math.max(effMinW, Math.min(maxWFromLeft, bounds.width - dx));
    next.left = bounds.left + (bounds.width - proposedW);
    next.width = proposedW;
  }
  if (edge.includes('n')) {
    const maxHFromTop = bounds.height + Math.max(0, bounds.top - 12);
    const proposedH = Math.max(effMinH, Math.min(maxHFromTop, bounds.height - dy));
    next.top = bounds.top + (bounds.height - proposedH);
    next.height = proposedH;
  }

  return {
    handled: true,
    bounds: clampWindowBounds(next, viewport, minWidth, minHeight)
  };
}

export function classifyWindowSizeTier(width: number): WindowSizeTier {
  if (width < 540) return 'compact';
  if (width < 780) return 'medium';
  return 'wide';
}

export function getAdaptiveWindowFlags(width: number, height: number) {
  const tier = classifyWindowSizeTier(width);
  return {
    tier,
    isCompact: tier === 'compact',
    isMedium: tier === 'medium',
    isWide: tier === 'wide',
    isShort: height < 460,
    useOverflowHeaderMenu: width < 540,
    collapseOptionsRow: width < 540,
    compactTtsBar: width < 780,
    singleColumnAdvPanel: width < 580
  };
}

export type AdaptiveWindowFlags = ReturnType<typeof getAdaptiveWindowFlags>;

export type FeedCardTitleMode = 'ai' | 'dearrow' | 'original' | 'music';

export function normalizeAltTitlesEnabled(val: unknown): boolean {
  if (val === false || val === 'false' || val === 0) return false;
  return true;
}

export function resolveFeedCardTitleMode(options: {
  isMusic?: boolean;
  hasDeArrowTitle?: boolean;
  altTitlesEnabled?: boolean;
  manualOverride?: 'ai' | 'dearrow' | 'original' | null;
}): FeedCardTitleMode {
  if (options.isMusic) return 'music';
  if (options.manualOverride === 'ai') return 'ai';
  if (options.manualOverride === 'dearrow') {
    return options.hasDeArrowTitle ? 'dearrow' : 'original';
  }
  if (options.manualOverride === 'original') {
    return 'original';
  }
  if (options.hasDeArrowTitle) return 'dearrow';
  return options.altTitlesEnabled !== false ? 'ai' : 'original';
}

export function resolveNextFeedCardTitleModeOnToggle(options: {
  currentMode: FeedCardTitleMode;
  hasDeArrowTitle?: boolean;
}): 'ai' | 'dearrow' | 'original' {
  if (options.currentMode === 'ai') {
    return options.hasDeArrowTitle ? 'dearrow' : 'original';
  }
  return 'ai';
}

export function resolveDeArrowButtonClickResult(options: {
  currentMode: FeedCardTitleMode;
  dearrowToggledOriginal?: boolean;
  hasDeArrowTitle?: boolean;
}): {
  nextMode: 'dearrow' | 'original';
  nextDearrowToggledOriginal: boolean;
} {
  if (!options.hasDeArrowTitle) {
    return { nextMode: 'original', nextDearrowToggledOriginal: false };
  }
  if (options.currentMode === 'ai') {
    return { nextMode: 'dearrow', nextDearrowToggledOriginal: false };
  }
  const nextOrig = options.currentMode === 'original' ? false : !Boolean(options.dearrowToggledOriginal);
  return {
    nextMode: nextOrig ? 'original' : 'dearrow',
    nextDearrowToggledOriginal: nextOrig
  };
}

export function applyAiMadePrefix(titleText: string, _isAiGenerated: boolean): string {
  const clean = String(titleText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const stripped = clean.replace(/^(?:\[AI\s*made\]\s*:?\s*)+/i, '').trim();
  if (!stripped) return '';
  return stripped.length > 150 ? stripped.slice(0, 147).trim() + '...' : stripped;
}

export function sanitizeGeneratedAltTitle(
  rawTitle: string,
  fallbackTitle = '',
  options?: { isAiGenerated?: boolean }
): string {
  let cleaned = String(rawTitle || '')
    .replace(/^(?:(?:Alternative\s+)?Title|Headline|Overview)\s*:\s*/i, '')
    .replace(/^["'“”#*`]+|["'“”#*`]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip outer quotes a second time if nested inside markdown
  cleaned = cleaned.replace(/^["'“”#*`]+|["'“”#*`]+$/g, '').trim();
  const candidate = cleaned || String(fallbackTitle || '').replace(/\s+/g, ' ').trim();
  if (!candidate) return '';
  return applyAiMadePrefix(candidate, Boolean(options?.isAiGenerated));
}

export function shouldCacheGeneratedAltTitle(
  generated: string,
  originalTitle: string,
  generatedFromContent: boolean
): boolean {
  if (!generatedFromContent) return false;
  const cleanGen = String(generated || '').replace(/\s+/g, ' ').trim();
  const cleanOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
  if (!cleanGen || cleanGen.length < 5) return false;
  if (cleanOrig && cleanGen.toLowerCase() === cleanOrig.toLowerCase()) return false;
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

// --- FEAT-02: Per-Channel Auto-Title Rules ---
export type ChannelTitleRule = 'default' | 'exempt' | 'force_ai';

export function normalizeChannelRuleKey(channelName: string): string {
  const cleaned = String(channelName || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!cleaned || cleaned === '__proto__' || cleaned === 'constructor' || cleaned === 'prototype') {
    return '';
  }
  return cleaned;
}

export function normalizeChannelTitleRules(raw: unknown): Record<string, 'exempt' | 'force_ai'> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, 'exempt' | 'force_ai'> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const key = normalizeChannelRuleKey(k);
    if (!key) continue;
    if (v === 'exempt' || v === 'force_ai') {
      out[key] = v;
    }
  }
  return out;
}

export function setChannelTitleRuleInMap(
  rules: Record<string, 'exempt' | 'force_ai'>,
  channelName: string,
  rule: ChannelTitleRule
): Record<string, 'exempt' | 'force_ai'> {
  const next = normalizeChannelTitleRules(rules);
  const key = normalizeChannelRuleKey(channelName);
  if (!key) return next;
  if (rule === 'exempt' || rule === 'force_ai') {
    next[key] = rule;
  } else {
    delete next[key];
  }
  return next;
}

export type AltTitleGenerationMode = 'on' | 'off' | 'manual';

export function normalizeAltTitleMode(val: unknown): AltTitleGenerationMode {
  if (val === false) return 'off';
  if (val === true) return 'on';
  const s = String(val ?? '').trim().toLowerCase();
  if (s === 'off' || s === 'false' || s === 'disabled') return 'off';
  if (s === 'manual' || s === 'click' || s === 'on_demand') return 'manual';
  return 'on';
}

export function resolveAutoTitleDecision(options: {
  altTitlesEnabled?: boolean;
  altTitleMode?: AltTitleGenerationMode | string;
  isMusic?: boolean;
  hasDeArrowTitle?: boolean;
  dearrowSameAsOriginal?: boolean;
  channelName?: string;
  channelRules?: Record<string, 'exempt' | 'force_ai'>;
  manualOverride?: 'ai' | 'dearrow' | 'original' | null;
}): {
  mode: FeedCardTitleMode;
  rule: ChannelTitleRule;
  shouldAutoFetchAi: boolean;
} {
  const key = normalizeChannelRuleKey(options.channelName || '');
  const rule: ChannelTitleRule = (key && options.channelRules?.[key]) || 'default';
  const globalMode: AltTitleGenerationMode =
    options.altTitleMode !== undefined
      ? normalizeAltTitleMode(options.altTitleMode)
      : options.altTitlesEnabled === false
      ? 'off'
      : 'on';
  const effectiveHasDeArrow = Boolean(options.hasDeArrowTitle && !options.dearrowSameAsOriginal);

  if (options.manualOverride === 'ai') {
    return { mode: 'ai', rule, shouldAutoFetchAi: true };
  }
  if (options.manualOverride === 'dearrow') {
    return { mode: options.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
  }
  if (options.manualOverride === 'original') {
    return { mode: 'original', rule, shouldAutoFetchAi: false };
  }

  if (rule === 'exempt') {
    if (options.isMusic) return { mode: 'music', rule, shouldAutoFetchAi: false };
    return { mode: options.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
  }

  if (rule === 'force_ai' && globalMode === 'on') {
    return { mode: 'ai', rule, shouldAutoFetchAi: true };
  }

  if (options.isMusic) {
    return { mode: 'music', rule, shouldAutoFetchAi: false };
  }
  if (effectiveHasDeArrow) {
    return { mode: 'dearrow', rule, shouldAutoFetchAi: false };
  }
  if (globalMode !== 'on') {
    return { mode: options.hasDeArrowTitle ? 'dearrow' : 'original', rule, shouldAutoFetchAi: false };
  }
  return { mode: 'ai', rule, shouldAutoFetchAi: true };
}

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

export function shouldDeferBackgroundAltTitleFetch(options: {
  isExplicitCall?: boolean;
  hasCachedAltTitle?: boolean;
  hasTranscriptInMemoryOrMock?: boolean;
  pageLoadSettled?: boolean;
  isIntersectingViewport?: boolean;
}): {
  action: 'fetch_now' | 'defer_until_load' | 'observe_visibility';
  reason: string;
} {
  if (options.hasCachedAltTitle || options.hasTranscriptInMemoryOrMock || options.isExplicitCall) {
    return { action: 'fetch_now', reason: options.isExplicitCall ? 'explicit' : 'zero_network_cache' };
  }
  if (!options.pageLoadSettled) {
    return { action: 'defer_until_load', reason: 'page_loading' };
  }
  if (options.isIntersectingViewport === false) {
    return { action: 'observe_visibility', reason: 'offscreen' };
  }
  return { action: 'fetch_now', reason: 'visible_after_load' };
}

// --- FEAT-03: Summary Persona & Output Format Presets ---
export type SummaryPersona = 'executive' | 'technical' | 'quiz' | 'chronological';

export interface SummaryPersonaPreset {
  id: SummaryPersona;
  label: string;
  shortLabel: string;
  description: string;
  systemDirective: string;
  promptAppendix: string;
}

export const SUMMARY_PERSONA_PRESETS: Record<SummaryPersona, SummaryPersonaPreset> = {
  executive: {
    id: 'executive',
    label: 'Executive Brief',
    shortLabel: 'Executive',
    description: 'High-signal thesis, core takeaways, and concise bottom-line verdict.',
    systemDirective:
      'Adopt an Executive Brief persona: lead with the bottom-line thesis, eliminate filler, and isolate the top 3-5 high-leverage insights.',
    promptAppendix: ''
  },
  technical: {
    id: 'technical',
    label: 'Deep Technical / Code',
    shortLabel: 'Technical',
    description: 'Architecture mechanics, APIs/commands, equations, benchmarks, and edge cases.',
    systemDirective:
      'Adopt a Principal Systems Engineer persona: preserve exact formulas, metrics, code/CLI patterns, architecture trade-offs, and quantitative bounds without oversimplification.',
    promptAppendix:
      '\nFormat emphasis (Deep Technical / Code): Include "## Technical architecture & mechanics" with concrete formulas, parameters, code or protocol specifics, and trade-offs.'
  },
  quiz: {
    id: 'quiz',
    label: 'Study Quiz & Flashcards',
    shortLabel: 'Study Quiz',
    description: 'Concept recap plus active-recall self-test questions with concise answers.',
    systemDirective:
      'Adopt an Interactive Tutor persona: explain core mental models clearly and finish with active-recall flashcards and conceptual check questions.',
    promptAppendix:
      '\nFormat emphasis (Study Quiz & Flashcards): Include a "## Study Flashcards & Self-Test" section with 4 focused Q&A pairs covering the hardest concepts in the video.'
  },
  chronological: {
    id: 'chronological',
    label: 'Chronological Timeline',
    shortLabel: 'Timeline',
    description: 'Strict time-indexed walkthrough with [MM:SS] markers for rapid chapter navigation.',
    systemDirective:
      'Adopt a Chronological Indexer persona: trace the video sequentially from opening premise to conclusion with explicit [MM:SS] markers on every topic shift.',
    promptAppendix:
      '\nFormat emphasis (Chronological Timeline): Structure the walkthrough strictly in chronological [MM:SS] order so every transition has an accurate clickable timestamp.'
  }
};

export function normalizeSummaryPersona(raw: unknown): SummaryPersona {
  if (raw === 'technical' || raw === 'quiz' || raw === 'chronological' || raw === 'executive') {
    return raw;
  }
  return 'executive';
}

export function resolveSummaryPersonaInstruction(
  persona: SummaryPersona | string,
  transcriptMode: 'fast' | 'deep' = 'fast'
): string {
  const safePersona = normalizeSummaryPersona(persona);
  const preset = SUMMARY_PERSONA_PRESETS[safePersona];
  const base =
    transcriptMode === 'deep'
      ? `You are an expert analytical researcher. Produce an exhaustive, deep, and highly detailed summary in English.\nProvide a thorough chronological walkthrough with precise timestamps [MM:SS] for every distinct topic change.\nDelve deeply into specific claims, quantitative figures, underlying mechanics, formulas, and arguments.\nInclude rich context, nuance, technical distinctions, and direct quotes where significant.\nEnsure comprehensive coverage so no important insight is omitted.`
      : `You are an expert executive summarizer. Produce an ultra-fast, high-signal, concise summary in English.\nPrioritize brevity, punchy takeaways, and rapid consumption (< 2 minutes reading time).\nFocus strictly on the core thesis and top 3-5 crucial insights.\nEliminate all filler, pleasantries, and tangential elaboration.\nDeliver maximum information density in the shortest reading time.`;
  if (safePersona === 'executive' && transcriptMode === 'fast') {
    return base;
  }
  return `${base}\n${preset.systemDirective}`;
}

export function resolveSummaryPersonaPromptSuffix(persona: SummaryPersona | string): string {
  const safePersona = normalizeSummaryPersona(persona);
  return SUMMARY_PERSONA_PRESETS[safePersona].promptAppendix;
}

// --- FEAT-04: Chapter-Aware Long-Video Synthesis Chunking (>45 min) ---
export interface VideoChapter {
  index: number;
  title: string;
  startSec: number;
  endSec: number | null;
  tsStr: string;
}

export interface TranscriptChunk {
  index: number;
  title: string;
  startSec: number;
  endSec: number;
  tsStr: string;
  text: string;
  estimatedChars: number;
  lineCount: number;
}

export interface LongVideoChunkPlan {
  isLongVideoChunked: boolean;
  totalDurationSec: number;
  thresholdSec: number;
  chapters: VideoChapter[];
  chunks: TranscriptChunk[];
}

export function parseVideoChaptersFromDescription(
  descriptionText: string,
  totalDurationSec = 0
): VideoChapter[] {
  if (!descriptionText || typeof descriptionText !== 'string') return [];
  const rawList: Array<{ startSec: number; title: string }> = [];
  const seenSec = new Set<number>();
  const lines = descriptionText.split('\n');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    const m =
      /^(?:#{1,4}\s*)?(?:[-*•]\s*)?\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?\s*(?:[-–—:|]\s*|\s+)(.+)$/.exec(
        trimmed
      );
    if (!m) continue;
    const rawTs = m[1];
    const startSec = parseTimestampToSeconds(rawTs);
    if (!Number.isFinite(startSec) || startSec < 0) continue;
    const cleanTitle = m[2]
      .replace(/^#{1,6}\s*/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleanTitle || cleanTitle.length > 140) continue;
    if (seenSec.has(startSec)) continue;
    seenSec.add(startSec);
    rawList.push({ startSec, title: cleanTitle });
  }

  rawList.sort((a, b) => a.startSec - b.startSec);
  return rawList.map((item, idx) => {
    const next = rawList[idx + 1];
    const endSec = next
      ? next.startSec
      : totalDurationSec > item.startSec
      ? Math.floor(totalDurationSec)
      : null;
    return {
      index: idx,
      title: item.title,
      startSec: item.startSec,
      endSec,
      tsStr: `[${formatSecondsToTimestamp(item.startSec)}]`
    };
  });
}

export function extractSummaryChapters(
  summaryText: string,
  descriptionChapters: VideoChapter[] = [],
  totalDurationSec = 0
): VideoChapter[] {
  if (Array.isArray(descriptionChapters) && descriptionChapters.length >= 2) {
    return descriptionChapters.map((ch, idx) => ({ ...ch, index: idx }));
  }
  if (!summaryText || typeof summaryText !== 'string') return [];
  const headingLines = summaryText
    .split('\n')
    .filter((line) => /^\s*#{2,4}\s*\[?(?:(?:\d{1,2}:)?\d{1,2}:\d{2})\]?/.test(line));
  if (headingLines.length >= 2) {
    return parseVideoChaptersFromDescription(headingLines.join('\n'), totalDurationSec);
  }
  return Array.isArray(descriptionChapters) ? descriptionChapters.slice() : [];
}

export function buildLongVideoTranscriptChunks(
  transcriptText: string,
  options: {
    thresholdSec?: number;
    maxChunkSec?: number;
    chapters?: VideoChapter[];
    totalDurationSec?: number;
  } = {}
): LongVideoChunkPlan {
  const thresholdSec = Math.max(60, Math.floor(options.thresholdSec ?? 2700)); // Default 45 minutes
  const maxChunkSec = Math.max(120, Math.floor(options.maxChunkSec ?? 1200)); // Default 20-min windows
  const text = String(transcriptText || '');
  const lines = text.split('\n').filter((l) => l.trim().length > 0);

  let maxLineSec = 0;
  const parsedLines: Array<{ sec: number; line: string }> = [];
  let lastSec = 0;

  for (const rawLine of lines) {
    const m = /^\[((?:\d{1,2}:)?\d{1,2}:\d{2})\]/.exec(rawLine.trim());
    if (m) {
      const sec = parseTimestampToSeconds(m[1]);
      if (Number.isFinite(sec) && sec >= 0) {
        lastSec = sec;
        if (sec > maxLineSec) maxLineSec = sec;
      }
    }
    parsedLines.push({ sec: lastSec, line: rawLine });
  }

  const totalDurationSec = Math.max(
    Math.floor(options.totalDurationSec || 0),
    maxLineSec
  );

  const providedChapters = Array.isArray(options.chapters)
    ? [...options.chapters].sort((a, b) => a.startSec - b.startSec).map((ch, idx, arr) => ({
        index: idx,
        title: ch.title,
        startSec: ch.startSec,
        endSec: arr[idx + 1]
          ? arr[idx + 1].startSec
          : totalDurationSec > ch.startSec
          ? totalDurationSec
          : ch.endSec,
        tsStr: ch.tsStr || `[${formatSecondsToTimestamp(ch.startSec)}]`
      }))
    : [];

  if (totalDurationSec <= thresholdSec) {
    const singleChapter: VideoChapter[] =
      providedChapters.length > 0
        ? providedChapters
        : [];
    return {
      isLongVideoChunked: false,
      totalDurationSec,
      thresholdSec,
      chapters: singleChapter,
      chunks: [
        {
          index: 0,
          title: providedChapters[0]?.title || 'Full Transcript',
          startSec: 0,
          endSec: totalDurationSec,
          tsStr: providedChapters[0]?.tsStr || '[00:00]',
          text,
          estimatedChars: text.length,
          lineCount: lines.length
        }
      ]
    };
  }

  // Long video (> thresholdSec): use chapters when >= 2, else uniform maxChunkSec windows
  let effectiveChapters: VideoChapter[] = providedChapters;
  if (effectiveChapters.length < 2) {
    effectiveChapters = [];
    const windowCount = Math.max(2, Math.ceil((totalDurationSec + 1) / maxChunkSec));
    for (let i = 0; i < windowCount; i++) {
      const startSec = i * maxChunkSec;
      const endSec = Math.min(totalDurationSec, (i + 1) * maxChunkSec);
      if (startSec > totalDurationSec && i > 0) break;
      effectiveChapters.push({
        index: i,
        title: `Segment ${i + 1} (${formatSecondsToTimestamp(startSec)}–${formatSecondsToTimestamp(endSec)})`,
        startSec,
        endSec,
        tsStr: `[${formatSecondsToTimestamp(startSec)}]`
      });
    }
  }

  const buckets: string[][] = effectiveChapters.map(() => []);
  for (const item of parsedLines) {
    let targetIdx = 0;
    for (let i = 0; i < effectiveChapters.length; i++) {
      if (item.sec >= effectiveChapters[i].startSec) {
        targetIdx = i;
      } else {
        break;
      }
    }
    buckets[targetIdx].push(item.line);
  }

  const chunks: TranscriptChunk[] = [];
  for (let i = 0; i < effectiveChapters.length; i++) {
    const ch = effectiveChapters[i];
    const bucketLines = buckets[i];
    if (bucketLines.length === 0 && parsedLines.length > 0) continue;
    const chunkText = bucketLines.join('\n');
    chunks.push({
      index: chunks.length,
      title: ch.title,
      startSec: ch.startSec,
      endSec: ch.endSec ?? totalDurationSec,
      tsStr: ch.tsStr,
      text: chunkText,
      estimatedChars: chunkText.length,
      lineCount: bucketLines.length
    });
  }

  if (chunks.length === 0) {
    chunks.push({
      index: 0,
      title: effectiveChapters[0]?.title || 'Segment 1',
      startSec: 0,
      endSec: totalDurationSec,
      tsStr: '[00:00]',
      text,
      estimatedChars: text.length,
      lineCount: lines.length
    });
  }

  return {
    isLongVideoChunked: true,
    totalDurationSec,
    thresholdSec,
    chapters: effectiveChapters,
    chunks
  };
}

export function buildChunkMapPrompt(
  videoTitle: string,
  chunk: TranscriptChunk,
  totalChunks: number,
  persona: SummaryPersona | string = 'executive'
): string {
  const safePersona = normalizeSummaryPersona(persona);
  const preset = SUMMARY_PERSONA_PRESETS[safePersona];
  return [
    `Analyze chapter ${chunk.index + 1} of ${totalChunks} for "${videoTitle}": "${chunk.title}" starting at ${chunk.tsStr}.`,
    `Persona focus: ${preset.label} — ${preset.description}`,
    `Extract the exact claims, arguments, equations, metrics, and concrete takeaways from this segment with accurate [MM:SS] or [H:MM:SS] timestamps.`,
    `Do not invent timestamps or omit technical specifics. Keep output under 350 words.`,
    `\nCHAPTER TRANSCRIPT (${chunk.tsStr}):\n${chunk.text}`
  ].join('\n');
}

export function buildChunkReducePrompt(
  videoTitle: string,
  chunkSummaries: Array<{ title: string; tsStr: string; summary: string }>,
  persona: SummaryPersona | string = 'executive',
  transcriptMode: 'fast' | 'deep' = 'fast',
  includeVisuals = true
): string {
  const safePersona = normalizeSummaryPersona(persona);
  const sectionsText = chunkSummaries
    .map((cs, idx) => `### Chapter ${idx + 1}: ${cs.tsStr} ${cs.title}\n${cs.summary}`)
    .join('\n\n');
  const suffix = resolveSummaryPersonaPromptSuffix(safePersona);
  const detailLabel = transcriptMode === 'deep' ? 'thorough, exhaustive synthesis' : 'crisp executive synthesis';

  return [
    `Synthesize these ${chunkSummaries.length} chapter analyses of the long video "${videoTitle}" into a single coherent ${detailLabel}.`,
    `Preserve exact chapter timestamps using "### [MM:SS] Chapter Title" headings under "## Detailed summary", plus "## TL;DR", "## Key takeaways", "## Notable details", and "## Worth your time?".`,
    includeVisuals
      ? `Visuals: include up to 4 marker lines placed directly after key paragraphs using "[[FRAME mm:ss | Short caption]]" for key video timestamps and "[[IMG generic search terms | Short caption]]" for technical diagrams.`
      : '',
    suffix ? suffix.trim() : '',
    `\nCHAPTER ANALYSES:\n${sectionsText}`
  ]
    .filter(Boolean)
    .join('\n');
}

// --- FEAT-06: Offline Obsidian / Markdown Bundle Export ---
function linkifyTimestampsForObsidian(text: string, videoId: string): string {
  if (!text) return '';
  const baseUrl = safeWatchUrl(videoId);
  if (!baseUrl) return text;
  return text.replace(/\[((?:\d{1,2}:)?\d{1,2}:\d{2})\](?!\()/g, (_m, ts) => {
    const sec = parseTimestampToSeconds(ts);
    return `[${ts}](${baseUrl}&t=${sec}s)`;
  });
}

export function formatSummaryExportMarkdown(data: {
  videoId: string;
  videoTitle?: string;
  channel?: string;
  duration?: string;
  mode?: string;
  source?: string;
  processingMode?: string;
  persona?: SummaryPersona | string;
  model?: string;
  text?: string;
  chapters?: VideoChapter[];
  factCheck?: string | null;
  citations?: Array<{ uri: string; title: string }>;
  followUpQuestions?: Array<{
    question: string;
    answer: string;
    model?: string;
    sources?: Array<{ uri: string; title: string }>;
    imageUri?: string;
  }>;
  ratings?: {
    main: ResponseRatingRecord | null;
    followUps: Record<string, ResponseRatingRecord>;
  };
  exportedAt?: string;
}): string {
  const videoId = data.videoId || 'unknown';
  const title = data.videoTitle || videoId || 'Untitled Video';
  const channel = data.channel || 'YouTube Creator';
  const videoUrl = safeWatchUrl(videoId) || '';
  const mode = data.mode || 'summary';
  const source = data.source || 'video';
  const processingMode = data.processingMode || 'fast';
  const persona = normalizeSummaryPersona(data.persona);
  const model = data.model || 'gemini-3.8-flash';
  const exportedAt = data.exportedAt || new Date().toISOString();

  const lines: string[] = [
    '---',
    `title: ${JSON.stringify(title)}`,
    `channel: ${JSON.stringify(channel)}`,
    `video_id: ${JSON.stringify(videoId)}`,
    `url: ${JSON.stringify(videoUrl)}`,
    ...(data.duration ? [`duration: ${JSON.stringify(data.duration)}`] : []),
    `mode: ${JSON.stringify(mode)}`,
    `source: ${JSON.stringify(source)}`,
    `processing_mode: ${JSON.stringify(processingMode)}`,
    `persona: ${JSON.stringify(persona)}`,
    `model: ${JSON.stringify(model)}`,
    `exported_at: ${JSON.stringify(exportedAt)}`,
    'tags:',
    '  - youtube-summary',
    `  - persona-${persona}`,
    `  - mode-${mode}`,
    '---',
    '',
    `# ${title}`,
    '',
    `> **Channel:** ${channel} | **Source:** ${videoUrl ? `[Watch on YouTube](${videoUrl})` : 'YouTube'} | **Persona:** ${SUMMARY_PERSONA_PRESETS[persona].label} | **Model:** \`${model}\``,
    ''
  ];

  const cleanBody = linkifyTimestampsForObsidian(
    formatMathSymbolsInText(String(data.text || ''))
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .trim(),
    videoId
  );

  const chapters =
    Array.isArray(data.chapters) && data.chapters.length > 0
      ? data.chapters
      : extractSummaryChapters(String(data.text || ''));

  if (chapters.length > 0) {
    lines.push('## Chapters', '');
    for (const ch of chapters) {
      const cleanTs = ch.tsStr.replace(/[\[\]]/g, '');
      lines.push(
        videoUrl
          ? `- [${cleanTs}](${videoUrl}&t=${ch.startSec}s) — ${formatMathSymbolsInText(ch.title)}`
          : `- ${cleanTs} — ${formatMathSymbolsInText(ch.title)}`
      );
    }
    lines.push('');
  }

  if (cleanBody) {
    lines.push(cleanBody, '');
  }

  if (data.factCheck && data.factCheck.trim()) {
    lines.push('## Fact-Check & Verification', '');
    lines.push(linkifyTimestampsForObsidian(formatMathSymbolsInText(data.factCheck.trim()), videoId), '');
  }

  if (data.citations && data.citations.length > 0) {
    lines.push('## Sources & Citations', '');
    for (const c of data.citations) {
      const label = (c.title || c.uri).replace(/[\[\]]/g, '');
      const safeHref = safeExternalUrl(c.uri);
      lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
    }
    lines.push('');
  }

  if (data.followUpQuestions && data.followUpQuestions.length > 0) {
    lines.push('## Follow-Up Q&A', '');
    data.followUpQuestions.forEach((turn, idx) => {
      lines.push(`### Q${idx + 1}: ${formatMathSymbolsInText(turn.question)}`, '');
      if (turn.model) {
        lines.push(`*Model:* \`${turn.model}\``, '');
      }
      lines.push(linkifyTimestampsForObsidian(formatMathSymbolsInText(turn.answer), videoId), '');
      if (turn.imageUri) {
        const preview = resolveImagePreviewState(turn.imageUri, { allowSafeSvgDiagram: true });
        if (preview.valid && preview.src) {
          lines.push(`![Generated Diagram](${preview.src})`, '');
        } else if (/^data:image\/svg\+xml;charset=utf-8,[A-Za-z0-9_.~%-]+$/i.test(String(turn.imageUri).trim())) {
          lines.push(`![Generated Diagram](${String(turn.imageUri).trim()})`, '');
        }
      }
      if (turn.sources && turn.sources.length > 0) {
        lines.push('**Grounded Sources:**');
        for (const s of turn.sources) {
          const label = (s.title || s.uri).replace(/[\[\]]/g, '');
          const safeHref = safeExternalUrl(s.uri);
          lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
        }
        lines.push('');
      }
    });
  }

  const mainRating = data.ratings?.main || null;
  const followUpEntries = Object.entries(data.ratings?.followUps || {});
  if (mainRating || followUpEntries.length > 0) {
    lines.push('## Quality Ratings & Notes', '');
    if (mainRating) {
      const badge = mainRating.rating === 'up' ? '👍 Helpful' : '👎 Needs improvement';
      lines.push(`- **Main ${mode}:** ${badge}${mainRating.note ? ` — "${formatMathSymbolsInText(mainRating.note)}"` : ''}`);
    }
    for (const [turnKey, r] of followUpEntries) {
      const badge = r.rating === 'up' ? '👍 Helpful' : '👎 Needs improvement';
      lines.push(`- **Follow-up (${turnKey}):** ${badge}${r.note ? ` — "${formatMathSymbolsInText(r.note)}"` : ''}`);
    }
    lines.push('');
  }

  lines.push('---', `*Exported by YouTube Feed Summariser (Gemini) on ${exportedAt}*`, '');
  return lines.join('\n');
}

// --- FEAT-07: Interactive Multi-Host Podcast Studio (NotebookLM-Style) ---
export type GeminiPrebuiltVoice = 'Kore' | 'Puck' | 'Zephyr' | 'Fenrir' | 'Charon';

export interface PodcastHost {
  id: string;
  name: string;
  role: string;
  voiceName: GeminiPrebuiltVoice;
  pitch: number;
  style: string;
  color: string;
}

export interface PodcastTurn {
  id: string;
  speaker: string;
  role: string;
  voiceName: string;
  pitch: number;
  text: string;
  isUser?: boolean;
  isResponse?: boolean;
  isVoiceInput?: boolean;
  timestampSec?: number | null;
}

export interface PodcastEpisode {
  episodeId?: string;
  title: string;
  hostCount: number;
  hosts: PodcastHost[];
  turns: PodcastTurn[];
  createdAt: number;
  updatedAt?: number;
  isComplete?: boolean;
  generatedParts?: number;
  totalParts?: number;
}

const DEFAULT_PODCAST_HOST_POOL: Array<Omit<PodcastHost, 'id'>> = [
  {
    name: 'Alex',
    role: 'Lead Moderator',
    voiceName: 'Kore',
    pitch: 1.04,
    style: 'Warm, articulate, curious podcast host keeping pacing crisp',
    color: '#38bdf8'
  },
  {
    name: 'Sam',
    role: 'Deep-Dive Analyst',
    voiceName: 'Puck',
    pitch: 0.94,
    style: 'Analytical co-host translating complex mechanics into clear analogies',
    color: '#a855f7'
  },
  {
    name: 'Maya',
    role: 'Critical Skeptic',
    voiceName: 'Zephyr',
    pitch: 1.12,
    style: 'Sharp investigative voice probing assumptions, benchmarks, and edge cases',
    color: '#34d399'
  },
  {
    name: 'Jordan',
    role: 'Applied Strategist',
    voiceName: 'Fenrir',
    pitch: 0.86,
    style: 'Grounded practitioner connecting insights to real-world workflows',
    color: '#fbbf24'
  },
  {
    name: 'Priya',
    role: 'Systems Synthesizer',
    voiceName: 'Charon',
    pitch: 1.0,
    style: 'Calm synthesizer highlighting broader context and long-term implications',
    color: '#f472b6'
  },
  {
    name: 'Leo',
    role: 'Counterpoint Producer',
    voiceName: 'Puck',
    pitch: 0.9,
    style: 'Energetic producer surfacing listener questions and practical takeaways',
    color: '#fb7185'
  }
];

export function normalizePodcastHostCount(raw: unknown, min = 2, max = 6): number {
  const safeMin = Math.max(2, Math.floor(min));
  const safeMax = Math.max(safeMin, Math.floor(max));
  const n = typeof raw === 'number' ? raw : parseInt(String(raw ?? ''), 10);
  if (!Number.isFinite(n)) return safeMin;
  return Math.max(safeMin, Math.min(safeMax, Math.floor(n)));
}

export function buildDefaultPodcastHosts(
  hostCount: unknown,
  customHosts?: Array<Partial<PodcastHost>>
): PodcastHost[] {
  const count = normalizePodcastHostCount(hostCount);
  const hosts: PodcastHost[] = [];
  for (let i = 0; i < count; i++) {
    const preset = DEFAULT_PODCAST_HOST_POOL[i % DEFAULT_PODCAST_HOST_POOL.length];
    const suffix = i >= DEFAULT_PODCAST_HOST_POOL.length ? ` ${Math.floor(i / DEFAULT_PODCAST_HOST_POOL.length) + 1}` : '';
    const custom = Array.isArray(customHosts) ? customHosts[i] : undefined;
    const validVoice: GeminiPrebuiltVoice =
      custom?.voiceName && ['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'].includes(custom.voiceName)
        ? (custom.voiceName as GeminiPrebuiltVoice)
        : preset.voiceName;
    const cleanName = typeof custom?.name === 'string' && custom.name.trim()
      ? custom.name.trim().slice(0, 32)
      : `${preset.name}${suffix}`;
    const cleanRole = typeof custom?.role === 'string' && custom.role.trim()
      ? custom.role.trim().slice(0, 48)
      : preset.role;
    hosts.push({
      id: `host_${i + 1}`,
      name: cleanName,
      role: cleanRole,
      voiceName: validVoice,
      pitch: clampPitch(typeof custom?.pitch === 'number' ? custom.pitch : preset.pitch),
      style: preset.style,
      color: custom?.color || preset.color
    });
  }
  return hosts;
}

export function buildPodcastScriptPrompt(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const rosterDesc = hosts
    .map((h, idx) => `${idx + 1}. ${h.name} (${h.role}) — ${h.style}`)
    .join('\n');
  const turnTarget = Math.max(8, Math.min(20, hosts.length * 4));

  return [
    `Create an engaging, deeply informed NotebookLM-style podcast episode discussing the video "${options.videoTitle || 'Untitled Video'}".`,
    `Use ALL ${hosts.length} hosts below so every single host contributes distinct, balanced turns:`,
    rosterDesc,
    '',
    `Guidelines:`,
    `- Write ${turnTarget} natural spoken dialogue turns grounded strictly in the provided video summary.`,
    `- Keep each turn crisp (2–4 sentences), conversational, and reactive (hosts agree, build analogies, probe caveats, and reference timestamps like [MM:SS] naturally without reading brackets robotically).`,
    `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own name when starting a turn (NO "Alex:", "Alex here,", "This is Maya,", or "As Sam,"). Put speaker attribution ONLY in the JSON "speaker" field and write strictly the spoken script inside "text" (natural improvised reactions directly about the script content are encouraged).`,
    `- Include every host by exact first name in the "speaker" field: ${hosts.map((h) => h.name).join(', ')}.`,
    `- Return valid JSON only (no extra prose) matching this exact schema:`,
    `{"title":"Episode title","turns":[{"speaker":"${hosts[0].name}","text":"Spoken dialogue...","timestampSec":0}]}`,
    '',
    `VIDEO SUMMARY:`,
    `"""`,
    String(options.summaryText || '').slice(0, 12000),
    `"""`
  ].join('\n');
}

export function buildPodcastInteractionPrompt(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
  recentTurns: PodcastTurn[];
  listenerQuery: string;
  isVoice?: boolean;
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const recentCtx = (options.recentTurns || [])
    .slice(-5)
    .map((t) => `${t.speaker}: ${t.text}`)
    .join('\n');

  return [
    `You are hosting a live interactive NotebookLM-style podcast about "${options.videoTitle || 'Untitled Video'}".`,
    `Active Host Panel (${hosts.length} hosts):`,
    ...hosts.map((h) => `- ${h.name} (${h.role})`),
    '',
    `RECENT SHOW CONTEXT:`,
    recentCtx || '(Beginning of episode)',
    '',
    `LISTENER ${options.isVoice ? 'VOICE ' : ''}INTERRUPTION / QUESTION:`,
    `"${String(options.listenerQuery || '').trim()}"`,
    '',
    `Instructions:`,
    `- Respond immediately as 2 to ${Math.min(hosts.length, 3)} of the active hosts acknowledging the listener directly ("Great question from our listener…") and answering accurately using the video summary.`,
    `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own name when starting a turn (NO "Alex:", "This is Sam,", or "Maya here,"). Follow the script naturally with only brief improvised remarks directly related to the answer.`,
    `- Keep it natural, conversational, and concise (2–4 dialogue turns total).`,
    `- Return valid JSON only matching:`,
    `{"turns":[{"speaker":"${hosts[0].name}","text":"Spoken answer..."}]}`,
    '',
    `VIDEO SUMMARY:`,
    `"""`,
    String(options.summaryText || '').slice(0, 10000),
    `"""`
  ].join('\n');
}

function matchPodcastHost(speakerRaw: string, hosts: PodcastHost[], fallbackIdx: number): PodcastHost {
  const cleaned = String(speakerRaw || '').replace(/[\[\]:*]/g, '').trim().toLowerCase();
  if (cleaned) {
    const exact = hosts.find((h) => h.name.toLowerCase() === cleaned);
    if (exact) return exact;
    const partial = hosts.find(
      (h) => cleaned.includes(h.name.toLowerCase()) || h.name.toLowerCase().includes(cleaned)
    );
    if (partial) return partial;
    const hostNumMatch = /^host\s*#?\s*(\d+)$/i.exec(cleaned);
    if (hostNumMatch) {
      const idx = parseInt(hostNumMatch[1], 10) - 1;
      if (idx >= 0 && idx < hosts.length) return hosts[idx];
    }
  }
  return hosts[fallbackIdx % hosts.length];
}

function extractTimestampSecFromText(text: string): number | null {
  const m = /\[((?:\d{1,2}:)?\d{1,2}:\d{2})\]/.exec(String(text || ''));
  if (!m) return null;
  const sec = parseTimestampToSeconds(m[1]);
  return Number.isFinite(sec) ? sec : null;
}

function escapeRegexLiteral(str: string): string {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sanitizeSpokenTurnText(raw: string, hostNames?: string[]): string {
  let cleaned = formatMathSymbolsInText(String(raw || ''))
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .replace(/^\s*\[?\s*(?:\*{1,2})?[A-Za-z][A-Za-z0-9 _.-]{0,28}(?:\*{1,2})?\s*\]?\s*:\s*/, '')
    .replace(/\s+/g, ' ')
    .trim();

  const names = Array.isArray(hostNames)
    ? hostNames.map((n) => String(n || '').trim()).filter(Boolean)
    : [];
  const escapedNames = names.map(escapeRegexLiteral).filter(Boolean);
  if (escapedNames.length > 0) {
    const alt = escapedNames.join('|');
    const selfIntroRe = new RegExp(
      `^(?:(?:hey|hi|hello|okay|ok|well|so|yeah|yes|right),?\\s+)?(?:(?:this\\s+is|i['’]?m|it['’]?s|i\\s+am|speaking\\s+as)\\s+(?:${alt})|(?:${alt})\\s+(?:here|speaking))[,:;!—–\\-.\\s]+`,
      'i'
    );
    for (let pass = 0; pass < 2; pass++) {
      const next = cleaned.replace(selfIntroRe, '').trim();
      if (!next || next === cleaned) break;
      cleaned = next;
    }
    const repeatedLabelRe = new RegExp(`^\\s*\\[?(?:${alt})\\]?\\s*[:\\-—]+\\s*`, 'i');
    cleaned = cleaned.replace(repeatedLabelRe, '').trim();
  }

  return cleaned.replace(/\s+/g, ' ').trim();
}

export function parsePodcastScriptResponse(
  rawText: string,
  hosts: PodcastHost[],
  options: { episodeTitle?: string; markAsResponse?: boolean } = {}
): { title: string; turns: PodcastTurn[] } {
  const safeHosts = Array.isArray(hosts) && hosts.length >= 2 ? hosts : buildDefaultPodcastHosts(2);
  const hostNames = safeHosts.map((h) => h.name);
  const raw = String(rawText || '').trim();
  const defaultTitle = options.episodeTitle || 'Audio Deep Dive';

  if (!raw) {
    return { title: defaultTitle, turns: [] };
  }

  // 1. Try JSON parsing (raw or extracted fenced block / outermost object)
  let jsonCandidate = raw;
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
  if (fenced) {
    jsonCandidate = fenced[1].trim();
  } else {
    const firstBrace = raw.indexOf('{');
    const lastBrace = raw.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      jsonCandidate = raw.slice(firstBrace, lastBrace + 1);
    }
  }

  try {
    const parsed = JSON.parse(jsonCandidate);
    const rawTurns = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.turns) ? parsed.turns : null;
    if (rawTurns && rawTurns.length > 0) {
      const turns: PodcastTurn[] = [];
      rawTurns.forEach((item: any, idx: number) => {
        const text = sanitizeSpokenTurnText(item?.text || item?.line || item?.content || '', hostNames);
        if (!text) return;
        const host = matchPodcastHost(item?.speaker || item?.host || '', safeHosts, idx);
        const tsSec =
          typeof item?.timestampSec === 'number' && Number.isFinite(item.timestampSec)
            ? Math.max(0, Math.floor(item.timestampSec))
            : extractTimestampSecFromText(item?.text || '');
        turns.push({
          id: `pod_turn_${idx + 1}_${Date.now().toString(36)}`,
          speaker: host.name,
          role: host.role,
          voiceName: host.voiceName,
          pitch: host.pitch,
          text,
          isResponse: Boolean(options.markAsResponse),
          timestampSec: tsSec
        });
      });
      if (turns.length > 0) {
        return {
          title: typeof parsed?.title === 'string' && parsed.title.trim() ? parsed.title.trim() : defaultTitle,
          turns
        };
      }
    }
  } catch (_) {}

  // 2. Fallback: labeled lines ("Alex: ...", "**Sam:** ...", "[Maya]: ...")
  const turns: PodcastTurn[] = [];
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (line.startsWith('{') || line.startsWith('}') || line.startsWith('```')) continue;
    const m = /^\[?([A-Za-z][A-Za-z0-9 _.-]{0,28})\]?\s*:\s*(.+)$/.exec(line.replace(/\*\*/g, ''));
    const rawSpeaker = m ? m[1] : '';
    const rawSpeech = m ? m[2] : line;
    const cleanSpeech = sanitizeSpokenTurnText(rawSpeech, hostNames);
    if (!cleanSpeech || cleanSpeech.length < 4) continue;
    const host = matchPodcastHost(rawSpeaker, safeHosts, turns.length);
    turns.push({
      id: `pod_turn_${turns.length + 1}`,
      speaker: host.name,
      role: host.role,
      voiceName: host.voiceName,
      pitch: host.pitch,
      text: cleanSpeech,
      isResponse: Boolean(options.markAsResponse),
      timestampSec: extractTimestampSecFromText(cleanSpeech)
    });
  }

  return { title: defaultTitle, turns };
}

function stripInlineMarkdown(str: string): string {
  if (!str) return '';
  return formatMathSymbolsInText(str)
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .trim();
}

function extractSummaryKeyInsights(summaryText: string): Array<{ text: string; timestampSec: number | null }> {
  const formatted = formatMathSymbolsInText(String(summaryText || ''))
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '');
  const lines = formatted
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const insights: Array<{ text: string; timestampSec: number | null }> = [];
  for (const line of lines) {
    if (/^#{1,6}\s*(?:TL;?DR|Key takeaways|Detailed summary|Concise summary|Notable details|Worth your time\??)$/i.test(line)) {
      continue;
    }
    const clean = stripInlineMarkdown(line.replace(/^[-*•]\s+/, '').replace(/^#{1,6}\s+/, '')).trim();
    if (clean.length < 18) continue;
    insights.push({
      text: clean,
      timestampSec: extractTimestampSecFromText(line)
    });
  }
  if (insights.length === 0 && formatted.trim()) {
    insights.push({ text: formatted.trim().slice(0, 260), timestampSec: 0 });
  }
  return insights;
}

export function buildDeterministicPodcastEpisode(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
}): PodcastEpisode {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const title = (options.videoTitle || 'Video Deep Dive').trim();
  const insights = extractSummaryKeyInsights(options.summaryText);
  const turns: PodcastTurn[] = [];

  const introHost = hosts[0];
  turns.push({
    id: 'pod_turn_1',
    speaker: introHost.name,
    role: introHost.role,
    voiceName: introHost.voiceName,
    pitch: introHost.pitch,
    text: `Welcome back to Deep Dive Studio! Today our panel is breaking down "${title}". ${insights[0] ? insights[0].text : 'Let us unpack the core thesis right away.'}`,
    timestampSec: insights[0]?.timestampSec ?? 0
  });

  const maxDiscussionTurns = Math.max(hosts.length + 1, insights.length);
  for (let i = 1; i < maxDiscussionTurns; i++) {
    const host = hosts[i % hosts.length];
    const insight = insights[i % Math.max(1, insights.length)];
    let spoken = '';
    if (i === 1) {
      spoken = `From the ${host.role.toLowerCase()} lens, the standout point here is: ${insight?.text || title}.`;
    } else if (i % hosts.length === 2) {
      spoken = `Hold on — let us stress-test that claim. Specifically, the video notes: ${insight?.text || 'every benchmark still depends on real-world constraints.'}`;
    } else if (i % hosts.length === 3) {
      spoken = `Practically speaking, look closely at how this lands in day-to-day workflows: ${insight?.text || 'execution efficiency is the real differentiator.'}`;
    } else {
      spoken = `Building on that point, another critical detail from the summary is: ${insight?.text || 'this shifts long-term expectations.'}`;
    }
    turns.push({
      id: `pod_turn_${turns.length + 1}`,
      speaker: host.name,
      role: host.role,
      voiceName: host.voiceName,
      pitch: host.pitch,
      text: spoken,
      timestampSec: insight?.timestampSec ?? null
    });
  }

  const wrapHost = hosts[hosts.length - 1];
  turns.push({
    id: `pod_turn_${turns.length + 1}`,
    speaker: wrapHost.name,
    role: wrapHost.role,
    voiceName: wrapHost.voiceName,
    pitch: wrapHost.pitch,
    text: `That wraps our full breakdown — jump in anytime with a text or voice question if you want us to zoom into any point!`,
    timestampSec: null
  });

  return {
    title: `Podcast: ${title}`,
    hostCount: hosts.length,
    hosts,
    turns,
    createdAt: Date.now(),
    isComplete: true,
    generatedParts: 1,
    totalParts: 1
  };
}

export function splitSummaryIntoPodcastSections(
  summaryText: string,
  maxBatchChars = 1400
): string[] {
  const clean = String(summaryText || '')
    .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
    .trim();
  if (!clean) return [''];
  const cap = Math.max(500, Math.floor(maxBatchChars || 1400));
  if (clean.length <= cap) return [clean];

  const blocks = clean
    .split(/(?=\n#{1,4}\s+)/)
    .map((b) => b.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buf = '';

  const pushOversizedBlock = (block: string) => {
    const lines = block.split('\n');
    for (const line of lines) {
      const addition = buf ? `${buf}\n${line}` : line;
      if (addition.length > cap && buf) {
        chunks.push(buf.trim());
        buf = line;
      } else {
        buf = addition;
      }
    }
  };

  for (const block of blocks) {
    if (block.length > cap) {
      if (buf) {
        chunks.push(buf.trim());
        buf = '';
      }
      pushOversizedBlock(block);
    } else if (!buf) {
      buf = block;
    } else if (buf.length + 2 + block.length <= cap) {
      buf = `${buf}\n\n${block}`;
    } else {
      chunks.push(buf.trim());
      buf = block;
    }
  }
  if (buf.trim()) chunks.push(buf.trim());

  if (chunks.length > 1 && chunks[chunks.length - 1].length < Math.floor(cap * 0.28)) {
    const last = chunks.pop()!;
    chunks[chunks.length - 1] = `${chunks[chunks.length - 1]}\n\n${last}`.trim();
  }
  return chunks.length > 0 ? chunks : [clean];
}

export function buildPodcastScriptPartPrompt(options: {
  videoTitle: string;
  sectionText: string;
  partIndex: number;
  totalParts: number;
  hosts: PodcastHost[];
  previousTurns?: PodcastTurn[];
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const partIdx = Math.max(0, Math.floor(options.partIndex || 0));
  const totalParts = Math.max(1, Math.floor(options.totalParts || 1));
  if (totalParts === 1) {
    return buildPodcastScriptPrompt({
      videoTitle: options.videoTitle,
      summaryText: options.sectionText,
      hosts
    });
  }
  if (partIdx === 0) {
    const rosterDesc = hosts
      .map((h, idx) => `${idx + 1}. ${h.name} (${h.role}) — ${h.style}`)
      .join('\n');
    const turnTarget = Math.max(6, Math.min(12, hosts.length * 3));
    return [
      `Create PART 1 of ${totalParts} of an engaging NotebookLM-style podcast episode discussing "${options.videoTitle || 'Untitled Video'}".`,
      `This Part 1 must thoroughly cover EVERY detail in SECTION 1 below (later parts will cover later sections seamlessly, so do NOT wrap up the episode yet).`,
      `Host Panel:`,
      rosterDesc,
      '',
      `Guidelines:`,
      `- Write ${turnTarget} natural spoken dialogue turns covering every fact, caveat, example, and [MM:SS] timestamp in Section 1.`,
      `- End naturally transitioning toward the next part of the video rather than signing off.`,
      `- CRITICAL VOICE RULE: Hosts must NEVER say or announce their own names at the start of a turn (NO "Alex:", "Alex here,", "This is Maya,", etc.). Only follow the spoken script (brief natural improvised reactions tied directly to the content are great).`,
      `- Put exact host first names ONLY in JSON "speaker": ${hosts.map((h) => h.name).join(', ')}.`,
      `- Return valid JSON only:`,
      `{"title":"Episode title","turns":[{"speaker":"${hosts[0].name}","text":"Spoken dialogue...","timestampSec":0}]}`,
      '',
      `SECTION 1 OF ${totalParts}:`,
      `"""`,
      String(options.sectionText || ''),
      `"""`
    ].join('\n');
  }
  return buildPodcastContinuationPrompt(options);
}

export function buildPodcastContinuationPrompt(options: {
  videoTitle: string;
  sectionText: string;
  partIndex: number;
  totalParts: number;
  hosts: PodcastHost[];
  previousTurns?: PodcastTurn[];
}): string {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const partIdx = Math.max(1, Math.floor(options.partIndex || 1));
  const totalParts = Math.max(partIdx + 1, Math.floor(options.totalParts || 2));
  const isFinal = partIdx >= totalParts - 1;
  const recentCtx = (options.previousTurns || [])
    .slice(-4)
    .map((t) => `${t.speaker}: ${t.text}`)
    .join('\n');
  const turnTarget = Math.max(6, Math.min(12, hosts.length * 3));

  return [
    `Continue the live NotebookLM-style podcast about "${options.videoTitle || 'Untitled Video'}" with PART ${partIdx + 1} of ${totalParts}.`,
    `Pick up seamlessly after the preceding conversation without re-introducing the show or hosts.`,
    `Host Panel: ${hosts.map((h) => `${h.name} (${h.role})`).join(', ')}`,
    '',
    `RECENT TURNS JUST SPOKEN:`,
    recentCtx || '(Continuing live discussion)',
    '',
    `Guidelines:`,
    `- Write ${turnTarget} natural spoken dialogue turns covering EVERY insight, datum, nuance, and [MM:SS] timestamp in SECTION ${partIdx + 1} below.`,
    isFinal
      ? `- Because this is the final section, conclude cleanly in the last turn inviting listener questions.`
      : `- Keep momentum flowing smoothly toward the next section without closing the episode.`,
    `- CRITICAL VOICE RULE: Hosts must NEVER announce or say their own names when starting a turn (NO "Alex:", "This is Sam,", or "Maya here,"). Stick to natural spoken dialogue strictly related to the script.`,
    `- Return valid JSON only matching:`,
    `{"turns":[{"speaker":"${hosts[partIdx % hosts.length].name}","text":"Spoken continuation...","timestampSec":0}]}`,
    '',
    `SECTION ${partIdx + 1} OF ${totalParts}:`,
    `"""`,
    String(options.sectionText || ''),
    `"""`
  ].join('\n');
}

export function buildDeterministicPodcastEpisodePart(options: {
  videoTitle: string;
  sectionText: string;
  partIndex: number;
  totalParts: number;
  hosts: PodcastHost[];
  startTurnNumber?: number;
}): { title: string; turns: PodcastTurn[] } {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const partIdx = Math.max(0, Math.floor(options.partIndex || 0));
  const totalParts = Math.max(1, Math.floor(options.totalParts || 1));
  const isFirst = partIdx === 0;
  const isFinal = partIdx >= totalParts - 1;
  const title = (options.videoTitle || 'Video Deep Dive').trim();
  const insights = extractSummaryKeyInsights(options.sectionText);
  const turns: PodcastTurn[] = [];
  const baseSeq = Math.max(1, Math.floor(options.startTurnNumber || 1));

  if (isFirst) {
    const introHost = hosts[0];
    turns.push({
      id: `pod_turn_${baseSeq}`,
      speaker: introHost.name,
      role: introHost.role,
      voiceName: introHost.voiceName,
      pitch: introHost.pitch,
      text: `Welcome back! Today we are breaking down "${title}". ${insights[0] ? insights[0].text : 'Let us unpack the core thesis right away.'}`,
      timestampSec: insights[0]?.timestampSec ?? 0
    });
  }

  const startOffset = isFirst ? 1 : 0;
  for (let i = startOffset; i < insights.length; i++) {
    const ins = insights[i];
    const host = hosts[(partIdx + i) % hosts.length];
    const mod = (partIdx + i) % 4;
    let spoken = '';
    if (mod === 1) {
      spoken = `Digging deeper into that section: ${ins.text}`;
    } else if (mod === 2) {
      spoken = `Worth stress-testing that claim carefully — specifically, the video details that ${ins.text}`;
    } else if (mod === 3) {
      spoken = `In practical terms, notice what happens next: ${ins.text}`;
    } else {
      spoken = `Another key detail from this part of the video: ${ins.text}`;
    }
    turns.push({
      id: `pod_turn_${baseSeq + turns.length}`,
      speaker: host.name,
      role: host.role,
      voiceName: host.voiceName,
      pitch: host.pitch,
      text: spoken,
      timestampSec: ins.timestampSec ?? null
    });
  }

  if (turns.length === 0) {
    const host = hosts[partIdx % hosts.length];
    turns.push({
      id: `pod_turn_${baseSeq}`,
      speaker: host.name,
      role: host.role,
      voiceName: host.voiceName,
      pitch: host.pitch,
      text: `Continuing through "${title}", this section adds important supporting context to the overall breakdown.`,
      timestampSec: null
    });
  }

  if (isFinal) {
    const wrapHost = hosts[hosts.length - 1];
    turns.push({
      id: `pod_turn_${baseSeq + turns.length}`,
      speaker: wrapHost.name,
      role: wrapHost.role,
      voiceName: wrapHost.voiceName,
      pitch: wrapHost.pitch,
      text: `That brings together every part of our breakdown — jump in anytime with a text or voice question if you want to explore any detail further!`,
      timestampSec: null
    });
  }

  return {
    title: `Podcast: ${title}`,
    turns
  };
}

export function appendPodcastEpisodeTurns(
  episode: PodcastEpisode,
  newTurns: PodcastTurn[],
  meta: { generatedParts?: number; totalParts?: number; isComplete?: boolean } = {}
): PodcastEpisode {
  const existing = Array.isArray(episode?.turns) ? episode.turns : [];
  const hostNames = (episode?.hosts || []).map((h) => h.name);
  const startLen = existing.length;
  const sanitizedAdditions = (Array.isArray(newTurns) ? newTurns : [])
    .map((t, idx) => ({
      ...t,
      id: t?.id && !existing.some((e) => e.id === t.id)
        ? t.id
        : `pod_turn_${startLen + idx + 1}_${Date.now().toString(36)}`,
      text: sanitizeSpokenTurnText(t?.text || '', hostNames)
    }))
    .filter((t) => Boolean(t.text));

  const generatedParts =
    typeof meta.generatedParts === 'number'
      ? meta.generatedParts
      : (episode.generatedParts ?? 1);
  const totalParts =
    typeof meta.totalParts === 'number'
      ? meta.totalParts
      : (episode.totalParts ?? generatedParts);
  const isComplete =
    typeof meta.isComplete === 'boolean'
      ? meta.isComplete
      : generatedParts >= totalParts;

  return {
    ...episode,
    turns: [...existing, ...sanitizedAdditions],
    generatedParts,
    totalParts,
    isComplete
  };
}

export function buildDeterministicPodcastInteractionResponse(options: {
  videoTitle: string;
  summaryText: string;
  hosts: PodcastHost[];
  listenerQuery: string;
  isVoice?: boolean;
}): { userTurn: PodcastTurn; responseTurns: PodcastTurn[] } {
  const hosts = Array.isArray(options.hosts) && options.hosts.length >= 2
    ? options.hosts
    : buildDefaultPodcastHosts(2);
  const query = String(options.listenerQuery || '').trim();
  const insights = extractSummaryKeyInsights(options.summaryText);
  const queryWords = query
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 4);

  let bestInsight = insights[0] || { text: `the core takeaways from "${options.videoTitle || 'this video'}"`, timestampSec: 0 };
  let bestScore = -1;
  for (const ins of insights) {
    const low = ins.text.toLowerCase();
    let score = 0;
    for (const w of queryWords) {
      if (low.includes(w)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      bestInsight = ins;
    }
  }

  const uid = Date.now().toString(36);
  const userTurn: PodcastTurn = {
    id: `pod_user_${uid}`,
    speaker: 'You (Listener)',
    role: options.isVoice ? 'Voice Question' : 'Text Question',
    voiceName: 'Kore',
    pitch: 1.0,
    text: query,
    isUser: true,
    isVoiceInput: Boolean(options.isVoice),
    timestampSec: null
  };

  const lead = hosts[0];
  const partner = hosts[1] || hosts[0];
  const third = hosts.length >= 3 ? hosts[2] : null;

  const responseTurns: PodcastTurn[] = [
    {
      id: `pod_resp_1_${uid}`,
      speaker: lead.name,
      role: lead.role,
      voiceName: lead.voiceName,
      pitch: lead.pitch,
      text: `Great question! Pausing right here to address what you asked about "${query.slice(0, 80)}${query.length > 80 ? '…' : ''}". Based on the video summary: ${bestInsight.text}`,
      isResponse: true,
      timestampSec: bestInsight.timestampSec
    },
    {
      id: `pod_resp_2_${uid}`,
      speaker: partner.name,
      role: partner.role,
      voiceName: partner.voiceName,
      pitch: partner.pitch,
      text: `To add to ${lead.name}'s point on that: it connects directly back to the video's main argument around ${insights[Math.min(1, insights.length - 1)]?.text || 'practical real-world trade-offs'}.`,
      isResponse: true,
      timestampSec: insights[Math.min(1, insights.length - 1)]?.timestampSec ?? null
    }
  ];

  if (third) {
    responseTurns.push({
      id: `pod_resp_3_${uid}`,
      speaker: third.name,
      role: third.role,
      voiceName: third.voiceName,
      pitch: third.pitch,
      text: `And one caveat to watch for: keep testing those assumptions against your own workload before jumping back into the rest of the episode!`,
      isResponse: true,
      timestampSec: null
    });
  }

  return { userTurn, responseTurns };
}

export function splicePodcastInteractionTurns(
  turns: PodcastTurn[],
  insertAfterIndex: number,
  userTurn: PodcastTurn,
  responseTurns: PodcastTurn[]
): { nextTurns: PodcastTurn[]; firstResponseIndex: number } {
  const safeTurns = Array.isArray(turns) ? turns.slice() : [];
  const validIdx =
    Number.isFinite(insertAfterIndex) && insertAfterIndex >= 0 && insertAfterIndex < safeTurns.length
      ? Math.floor(insertAfterIndex)
      : safeTurns.length - 1;
  const insertAt = validIdx + 1;
  const inserted = [userTurn, ...(Array.isArray(responseTurns) ? responseTurns : [])];
  safeTurns.splice(insertAt, 0, ...inserted);
  return {
    nextTurns: safeTurns,
    firstResponseIndex: responseTurns.length > 0 ? insertAt + 1 : insertAt
  };
}

export function buildGeminiMultiSpeakerTtsBody(
  turns: Array<{ speaker: string; text: string }>,
  hosts: PodcastHost[]
): Record<string, unknown> {
  const safeHosts = Array.isArray(hosts) && hosts.length >= 2 ? hosts : buildDefaultPodcastHosts(2);
  const primaryTwo = safeHosts.slice(0, 2);
  const parts = (turns || []).slice(0, 6).map((t, i) => {
    const matched = matchPodcastHost(t.speaker, safeHosts, i);
    const assigned = primaryTwo.find((h) => h.name === matched.name) || primaryTwo[i % 2];
    return {
      text: `${assigned.name}: ${String(t.text || '').trim()}`,
      speechMetadata: {
        speaker: assigned.name,
        style: matched.style || assigned.style
      }
    };
  });

  return {
    contents: [{ role: 'user', parts }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        multiSpeakerVoiceConfig: {
          speakerVoiceConfigs: primaryTwo.map((h) => ({
            speaker: h.name,
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: h.voiceName }
            }
          }))
        }
      }
    }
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
    } catch (_) {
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

const SPONSOR_OR_PROMO_REGEX = /\b(?:sponsored\s+by|this\s+video\s+is\s+(?:sponsored|brought\s+to\s+you)\s+by|brought\s+to\s+you\s+by|today'?s\s+sponsor|paid\s+(?:promotion|sponsorship|partnership|collab(?:oration)?)|includes?\s+paid\s+promotion|use\s+(?:code|promo\s+code|coupon)|discount\s+code|promo\s+code|\d+%\s*off\b|patreon\.com|join\s+(?:my|our)\s+patreon|support\s+(?:me|us)\s+on\s+patreon|channel\s+memberships?|check\s+out\s+(?:my|our)\s+merch|merch\s+(?:store|drop|link|shop)|teespring|spreadshirt|affiliate\s+links?|sign\s+up\s+(?:using|with)\s+(?:my|the)\s+link|link\s+in\s+(?:the\s+)?description\s+below|subscribe\s+and\s+hit\s+the\s+bell|NordVPN|Surfshark|Squarespace|Skillshare|Brilliant\.org|Audible|Honey|Raid\s+Shadow\s+Legends)\b/i;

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
  return joined.length > cap ? joined.slice(0, cap).trim() : (joined || normalized.slice(0, cap).trim());
}

const DIALOGUE_OPENER_RE =
  /^(?:(?:hey|hi|hello|yo|what'?s\s+up)(?:\s+(?:everyone|everybody|guys|folks|there|y'?all|all))?|welcome\s+back(?:\s+to\s+[^.!?,:;]+)?|welcome\s+(?:everyone|everybody|guys|folks)(?:\s+to\s+[^.!?,:;]+)?|good\s+(?:morning|afternoon|evening)(?:\s+(?:everyone|guys))?|alright(?:\s+(?:guys|everyone|folks|so))?|okay\s+so|so\s+yeah|you\s+know\s+what|before\s+we\s+(?:begin|start|get\s+started|jump\s+in|dive\s+in)[^.!?]*|don'?t\s+forget\s+to\s+(?:like|subscribe|hit\s+the\s+bell)[^.!?]*|if\s+you\s+(?:enjoy(?:ed)?|like(?:d)?)\s+(?:this|the)\s+video[^.!?]*|let'?s\s+(?:jump|dive|get)\s+(?:right\s+|straight\s+)?in(?:to\s+it)?)[,!.\s—–-]*/i;

const PURE_BANTER_LINE_RE =
  /^(?:(?:thanks?|thank\s+you)\s+(?:so\s+much\s+)?for\s+watching|see\s+(?:you|ya)\s+(?:all\s+)?(?:in\s+the\s+next|next\s+time)|let\s+me\s+know\s+what\s+you\s+(?:guys\s+)?think|leave\s+a\s+comment|subscribe\s+to|hit\s+that\s+(?:like|subscribe)|yeah\s+(?:totally|right|exactly|i\s+(?:know|think\s+so))|oh\s+(?:my\s+god|man|wow)|haha+|wait\s+(?:a\s+second|what|hold\s+on)|no\s+way\s+dude|bro\s+what)/i;

function cleanTranscriptSentenceForTitle(rawLine: string): string {
  let s = String(rawLine || '')
    .replace(/^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*/, '')
    .replace(/^>>+\s*/, '')
    .replace(/^(?:\[[A-Za-z0-9 _.-]{1,24}\]|[A-Z][A-Za-z0-9 ._-]{0,24})\s*:\s+/, '')
    .replace(/\[(?:music|applause|laughter|cheering|inaudible|silence)\]/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Strip outer quote marks if a whole line is a quote snippet
  s = s.replace(/^["'“”]+|["'“”]+$/g, '').trim();
  for (let pass = 0; pass < 3; pass++) {
    const next = s.replace(DIALOGUE_OPENER_RE, '').trim();
    if (next === s) break;
    if (next.length < 15) return '';
    s = next;
  }
  if (PURE_BANTER_LINE_RE.test(s)) return '';
  if (s.length > 0 && /^[a-z]/.test(s)) {
    s = s.charAt(0).toUpperCase() + s.slice(1);
  }
  return s;
}

const TITLE_STOPWORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'from', 'they', 'have', 'been', 'were',
  'was', 'are', 'will', 'would', 'could', 'should', 'about', 'into', 'over', 'after',
  'before', 'between', 'under', 'above', 'just', 'like', 'really', 'actually', 'going',
  'gonna', 'wanna', 'what', 'when', 'where', 'which', 'while', 'here', 'there', 'their',
  'them', 'then', 'than', 'some', 'more', 'most', 'very', 'also', 'even', 'only', 'such',
  'your', 'you', 'guys', 'everyone', 'everybody', 'today', 'video', 'look', 'wait',
  'right', 'well', 'know', 'think', 'make', 'made', 'much', 'many', 'does', 'done'
]);

function tokenizeTitleKeywords(text: string): string[] {
  const matches = String(text || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  const out: string[] = [];
  for (let i = 0; i < matches.length; i++) {
    const tok = matches[i];
    if (!TITLE_STOPWORDS.has(tok) && !/^\d+$/.test(tok)) {
      out.push(tok);
    }
  }
  return out;
}

export function extractDescriptiveTitleFromTranscript(
  transcriptText: string,
  options?: { maxChars?: number; variantIndex?: number }
): string {
  const raw = String(transcriptText || '');
  if (!raw.trim()) return '';
  const maxCap = Math.max(60, Math.min(150, Math.round(Number(options?.maxChars) || 145)));
  const variantIdx = Math.max(0, Math.floor(Number(options?.variantIndex) || 0));

  // 1. Structured summary path: prioritize TL;DR / Key takeaways overview instead of raw dialogue
  const rawLines = raw.split(/\r?\n/);
  const hasStructuredSummary = rawLines.some((l) =>
    /^##\s*(?:tl;dr|key\s+takeaways|detailed\s+summary|overview)\b/i.test(l.trim())
  );
  if (hasStructuredSummary) {
    const tldrLines: string[] = [];
    const takeawayLines: string[] = [];
    const detailLines: string[] = [];
    let activeSection = '';
    for (const rawLine of rawLines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (/^##\s+/i.test(trimmed)) {
        const heading = trimmed.replace(/^##\s+/, '').toLowerCase();
        if (heading.includes('tl;dr') || heading.includes('overview')) activeSection = 'tldr';
        else if (heading.includes('takeaway')) activeSection = 'takeaway';
        else if (heading.includes('detailed')) activeSection = 'detail';
        else activeSection = 'other';
        continue;
      }
      if (trimmed.startsWith('###') || /^\[\[(?:FRAME|IMG|GEN|IMAGE)\b/i.test(trimmed)) continue;
      const cleaned = trimmed
        .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, ' ')
        .replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, ' ')
        .replace(/^[-*•]\s+/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      if (cleaned.length <= 15 || isSponsorOrPromoLine(cleaned)) continue;
      if (activeSection === 'tldr') tldrLines.push(cleaned);
      else if (activeSection === 'takeaway') takeawayLines.push(cleaned);
      else if (activeSection === 'detail') detailLines.push(cleaned);
    }
    const preferred = tldrLines.length > 0 ? tldrLines : takeawayLines;
    if (preferred.length > 0) {
      if (variantIdx > 0) {
        const allFacets = Array.from(new Set([...tldrLines, ...takeawayLines, ...detailLines]));
        if (allFacets.length > 1) {
          const facetStart = variantIdx % allFacets.length;
          const ordered = [
            allFacets[facetStart],
            ...allFacets.filter((_, i) => i !== facetStart)
          ];
          const altPair = ordered.slice(0, 2).join('; ').replace(/\s+/g, ' ').trim();
          return altPair.length > maxCap ? altPair.slice(0, maxCap - 3).trim() + '...' : altPair;
        }
      }
      const combined = preferred.slice(0, 2).join('; ').replace(/\s+/g, ' ').trim();
      return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
    }
  }

  // 2. Large-window transcript path: sample across the whole video (up to 16,000 chars) rather than just first few cues
  const windowedSource =
    raw.length > 16000 && !/\[(?:OPENING|EARLY-MID|LATE-MID|CONCLUSION)\]/.test(raw)
      ? sampleTranscriptForOverview(raw, 16000)
      : raw;
  const lines = windowedSource.split(/\r?\n/);

  const rawFiltered: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;
    if (/^\[(?:OPENING|EARLY-MID|LATE-MID|CONCLUSION)\]$/i.test(trimmed)) continue;
    const noTs = trimmed.replace(/^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*/, '').trim();
    if (!noTs || noTs.length <= 15) continue;
    if (noTs.startsWith('##') || noTs.startsWith('[') || noTs.includes('...truncated...')) continue;
    if (isSponsorOrPromoLine(noTs)) continue;
    if (PURE_BANTER_LINE_RE.test(noTs)) continue;
    const cleaned = cleanTranscriptSentenceForTitle(trimmed);
    if (!cleaned || cleaned.length <= 15 || isSponsorOrPromoLine(cleaned) || PURE_BANTER_LINE_RE.test(cleaned)) {
      continue;
    }
    rawFiltered.push(cleaned);
  }
  if (!rawFiltered.length) return '';

  // For short 1-3 substantive-line transcripts, preserve all substantive clauses in order (or rotate when regenerating)
  if (rawFiltered.length <= 3) {
    const seqLines =
      variantIdx > 0 && rawFiltered.length > 1
        ? [
            rawFiltered[variantIdx % rawFiltered.length],
            ...rawFiltered.filter((_, i) => i !== variantIdx % rawFiltered.length)
          ]
        : rawFiltered;
    const combined = seqLines.join('; ').replace(/\s+/g, ' ').trim();
    return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
  }

  // 3. Sophisticated multi-factor representative segment selection across corpus TF-salience, technical/metric density & discourse role
  const nonDialogue = rawFiltered.filter((l) => !/\?\s*$/.test(l) || l.length >= 45);
  const pool = nonDialogue.length >= 3 ? nonDialogue : rawFiltered;

  const lineTokenSets = pool.map((line) => new Set(tokenizeTitleKeywords(line)));
  const termFreq = new Map<string, number>();
  for (let i = 0; i < lineTokenSets.length; i++) {
    lineTokenSets[i].forEach((tok) => {
      termFreq.set(tok, (termFreq.get(tok) || 0) + 1);
    });
  }

  const scoreLine = (line: string, idx: number): number => {
    let score = 0;
    if (line.length >= 35 && line.length <= 125) score += 4;
    else if (line.length > 125) score += 2;
    else score += 1;

    // Bounded TF-IDF salience: rewards recurring domain topics (df >= 2) while dampening ubiquitous boilerplate (>35% of cues)
    const tokens = Array.from(lineTokenSets[idx] || []);
    const ubiquitousCutoff = Math.max(4, Math.floor(pool.length * 0.35));
    let tfSum = 0;
    for (let t = 0; t < tokens.length; t++) {
      const freq = termFreq.get(tokens[t]) || 0;
      if (freq > ubiquitousCutoff) {
        tfSum += 0.1;
      } else if (freq >= 2) {
        tfSum += Math.min(freq, 4) * 1.6;
      } else {
        tfSum += 0.15;
      }
    }
    score += tfSum / Math.max(1, Math.sqrt(tokens.length + 1));

    if (/\d/.test(line)) score += 3;
    if (
      /\b(?:benchmarks?|architectures?|systems?|models?|protocols?|experiments?|analys[ei]s|methods?|results?|summary|conclusions?|efficiency|latency|batter(?:y|ies)|chips?|quantum|algorithms?|diffusion|simulations?|shaders?|solvers?|consensus|procedural|throughput|thermal|aerogel|silica|percent|%|°C|ms|GHz|FPS|GPU|WebGPU|Wh\/kg)\b/i.test(
        line
      )
    ) {
      score += 4;
    }
    if (
      /\b(?:overall|in\s+summary|in\s+conclusion|confirm(?:s|ed|ing)?|demonstrat(?:e|es|ed|ing)|outperform(?:s|ed|ing)?|synthesiz(?:e|es|ed|ing)|comput(?:e|es|ing)|achiev(?:e|es|ed|ing)|reduc(?:e|es|ed|ing)|combin(?:e|es|ed|ing)|compar(?:e|es|ed|ing))\b/i.test(
        line
      )
    ) {
      score += 3;
    }
    if (idx === 0 && pool.length >= 6) {
      score -= 1.5;
    }
    if (
      /\b(?:I'm|I was|you guys|gonna|wanna|kinda|literally|basically|honestly|yeah|haha|dude|bro|wow|look at|crazy|insane)\b/i.test(
        line
      )
    ) {
      score -= 5;
    }
    if (/[?!]$/.test(line)) score -= 3;
    return score;
  };

  const scores = pool.map((line, i) => scoreLine(line, i));
  const regionCount = 3;
  const candidatePool: number[] = [];

  let anchorIdx = 0;
  for (let i = 1; i < scores.length; i++) {
    if (scores[i] > scores[anchorIdx]) anchorIdx = i;
  }
  candidatePool.push(anchorIdx);

  for (let r = 0; r < regionCount; r++) {
    const start = Math.floor((r * pool.length) / regionCount);
    const end = Math.max(start + 1, Math.floor(((r + 1) * pool.length) / regionCount));
    let bestIdx = start;
    for (let i = start; i < end; i++) {
      if (scores[i] > scores[bestIdx]) bestIdx = i;
    }
    if (!candidatePool.includes(bestIdx)) candidatePool.push(bestIdx);
  }

  // Prioritize by descending representative score, filter near-duplicate segments (Jaccard >= 0.55), then pack up to budget
  candidatePool.sort((a, b) => scores[b] - scores[a] || a - b);

  // When regenerating (variantIdx > 0), expand ranked candidate ordering across all scored segments
  let orderedCandidates = candidatePool;
  if (variantIdx > 0 && pool.length > 1) {
    const fullRanked = pool
      .map((_, i) => i)
      .sort((a, b) => scores[b] - scores[a] || a - b);
    const merged = [...candidatePool];
    for (const idx of fullRanked) {
      if (!merged.includes(idx)) merged.push(idx);
    }
    const anchorOffset = variantIdx % merged.length;
    orderedCandidates = [
      merged[anchorOffset],
      ...merged.filter((_, i) => i !== anchorOffset)
    ];
  }

  const jaccardSimilarity = (aIdx: number, bIdx: number): number => {
    const aSet = lineTokenSets[aIdx];
    const bSet = lineTokenSets[bIdx];
    if (!aSet || !bSet || (aSet.size === 0 && bSet.size === 0)) return 0;
    let inter = 0;
    aSet.forEach((tok) => {
      if (bSet.has(tok)) inter++;
    });
    const union = aSet.size + bSet.size - inter;
    return union > 0 ? inter / union : 0;
  };

  const acceptedIndices: number[] = [];
  let packedLength = 0;
  for (const idx of orderedCandidates) {
    const candidate = pool[idx];
    const isRedundant = acceptedIndices.some(
      (prevIdx) =>
        pool[prevIdx].toLowerCase() === candidate.toLowerCase() || jaccardSimilarity(prevIdx, idx) >= 0.55
    );
    if (isRedundant) continue;
    const projectedLen = packedLength === 0 ? candidate.length : packedLength + 2 + candidate.length;
    if (acceptedIndices.length === 0 || projectedLen <= maxCap) {
      acceptedIndices.push(idx);
      packedLength = projectedLen;
      if (acceptedIndices.length >= 3) break;
    }
  }

  // Present selected representative segments in chronological video flow order (or anchor-first when regenerating variant)
  if (variantIdx === 0) {
    acceptedIndices.sort((a, b) => a - b);
  }

  let combined = '';
  for (const idx of acceptedIndices) {
    const clause = pool[idx];
    const next = combined ? `${combined}; ${clause}` : clause;
    if (next.length <= maxCap) {
      combined = next;
    } else if (!combined) {
      combined = clause.slice(0, maxCap - 3).trim() + '...';
      break;
    } else {
      break;
    }
  }
  return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
}

export function dedupeAdjacentTitleDuplicate(titleText: string): string {
  const clean = String(titleText || '').replace(/\s+/g, ' ').trim();
  if (clean.length < 13) return clean;
  const isSubstantial = (s: string) => s.length >= 8 || (s.length >= 6 && /\s/.test(s));
  // Check exact half-split ("Title Title" or "TitleTitle")
  const midExact = Math.floor(clean.length / 2);
  if (clean.length % 2 === 0 && midExact >= 6) {
    const first = clean.slice(0, midExact).trim();
    const second = clean.slice(midExact).trim();
    if (isSubstantial(first) && first === second) return first;
  }
  const spaceMid = clean.indexOf(' ', Math.floor(clean.length / 2) - 2);
  if (spaceMid >= 6 && spaceMid <= Math.floor(clean.length / 2) + 2) {
    const first = clean.slice(0, spaceMid).trim();
    const second = clean.slice(spaceMid + 1).trim();
    if (isSubstantial(first) && first === second) return first;
  }
  return clean;
}

export function shouldTriggerFeedCardMenuPoll(options: {
  hitOwnControl?: boolean;
  inGuideSidebar?: boolean;
  isMenuButton?: boolean;
  hasVideoId?: boolean;
}): boolean {
  if (!options || options.hitOwnControl || options.inGuideSidebar) return false;
  return Boolean(options.isMenuButton && options.hasVideoId);
}

export function buildAltTitleModelCandidates(options: {
  factPreferred?: string[];
  fallbackLadder?: string[];
  textModels?: string[];
  availableModels?: string[] | null;
}): string[] {
  const opts = options || {};
  const isTitleTextModel = (m: string) => {
    const lower = String(m || '').trim().toLowerCase();
    if (!lower) return false;
    return !/(?:ask|transcribe|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm)/.test(lower);
  };

  const orderedBase: string[] = [];
  const pushUnique = (list: string[], model: string) => {
    const clean = String(model || '').trim();
    if (clean && isTitleTextModel(clean) && !list.includes(clean)) {
      list.push(clean);
    }
  };

  const ladder = Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : [];
  const factPref = Array.isArray(opts.factPreferred) ? opts.factPreferred : [];
  const textModels = Array.isArray(opts.textModels) ? opts.textModels : [];

  // 1. Walk non-pro rungs down fallbackLadder first (preserving descending Flash ladder order)
  for (const m of ladder) {
    if (!String(m).toLowerCase().includes('pro')) pushUnique(orderedBase, m);
  }
  // 2. Any remaining factPreferred models
  for (const m of factPref) pushUnique(orderedBase, m);
  // 3. Remaining fallbackLadder rungs (including Pro fallbacks)
  for (const m of ladder) pushUnique(orderedBase, m);
  // 4. Remaining general text models
  for (const m of textModels) pushUnique(orderedBase, m);

  const avail = Array.isArray(opts.availableModels)
    ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
    : [];
  if (avail.length === 0) {
    return orderedBase;
  }

  const availSet = new Set(avail);
  const filtered: string[] = [];
  for (const m of orderedBase) {
    if (availSet.has(m)) {
      pushUnique(filtered, m);
    } else if (availSet.has(m + '-preview')) {
      pushUnique(filtered, m + '-preview');
    }
  }

  // Discover any live Gemini generateContent text/flash models exposed by the API key
  // (e.g. gemini-2.5-flash, gemini-2.5-pro) when hardcoded preview aliases are unavailable
  const discovered = avail
    .filter((m) => /^gemini-/i.test(m) && isTitleTextModel(m) && !filtered.includes(m))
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
    pushUnique(filtered, m);
  }

  return filtered.length > 0 ? filtered : orderedBase;
}

export interface WatchMetadataInfo {
  title: string;
  shortDescription: string;
  author: string;
  lengthSeconds: number;
  keywords: string[];
  visitorData: string;
  innertubeApiKey: string;
  clientVersion: string;
  isAiGenerated: boolean;
}

export function isMeaningfulDescriptionForTitle(desc: string): boolean {
  const nonPromo = stripSponsorAndPromoFromText(String(desc || ''));
  const cleaned = nonPromo
    .replace(/https?:\/\/\S+/gi, ' ')
    .replace(/(^|\s)#[\w-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length >= 35;
}

export function isWatchHtmlTaggedAiGenerated(html: string): boolean {
  const src = String(html || '');
  if (!src) return false;
  if (/"containsSyntheticMedia"\s*:\s*true/i.test(src)) return true;
  if (/"isAiGenerated"\s*:\s*true/i.test(src)) return true;
  if (/AI:\s*Content was made with AI/i.test(src)) return true;
  if (/Altered or synthetic content/i.test(src)) return true;
  if (/Sound or visuals were significantly edited or digitally generated/i.test(src)) return true;
  return false;
}

export function hasAiMadeBadgeInRoot(rootEl: ParentNode | null | undefined): boolean {
  if (!rootEl || typeof (rootEl as any).querySelectorAll !== 'function') return false;
  const selector = [
    'badge-shape',
    'yt-metadata-badge-renderer',
    'yt-badge-supported-renderer',
    'ytd-badge-supported-renderer',
    'yt-badge-view-model',
    '.ytBadgeShapeHost',
    '.ytBadgeSupportedRendererHost',
    '.ytMetadataBadgeRendererHost',
    '.badge-shape-wiz',
    '[aria-label*="made with AI" i]',
    '[aria-label*="synthetic content" i]'
  ].join(', ');
  const nodes = (rootEl as ParentNode).querySelectorAll(selector);
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i] as any;
    if (!el) continue;
    if (
      typeof el.closest === 'function' &&
      el.closest('#yt-ai-summary-host, [data-ytais-item], .yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-music-exempt-icon, .yt-win-title-switch-btn, .yt-win-title-regen-btn, .yt-ai-synthetic-thumb-label, .cbShowOriginal, .cbTitleButton')
    ) {
      continue;
    }
    const aria = String(el.getAttribute?.('aria-label') || '').trim();
    if (
      /^AI\s*:\s*Content was made with AI/i.test(aria) ||
      /\bContent was made with AI\b/i.test(aria) ||
      /\bAltered or synthetic content\b/i.test(aria) ||
      /\b(?:made|generated|created)\s+with\s+AI\b/i.test(aria)
    ) {
      return true;
    }
    const tag = String(el.tagName || '').toLowerCase();
    const isBadgeEl =
      tag === 'badge-shape' ||
      tag === 'yt-metadata-badge-renderer' ||
      el.classList?.contains?.('ytBadgeShapeHost') ||
      el.classList?.contains?.('ytMetadataBadgeRendererHost');
    if (isBadgeEl) {
      const badgeTxtEl = el.querySelector?.('.ytBadgeShapeText, .badge-shape-wiz__text, .badge-shape__text');
      const badgeTxt = String(badgeTxtEl ? badgeTxtEl.textContent : el.textContent || '')
        .replace(/\s+/g, ' ')
        .trim();
      if (/^AI$/i.test(badgeTxt)) {
        if (
          /\bAI\b/i.test(aria) ||
          tag === 'yt-metadata-badge-renderer' ||
          Boolean(
            el.closest?.(
              'yt-metadata-badge-renderer, ytd-badge-supported-renderer, yt-badge-supported-renderer, .ytMetadataBadgeRendererHost, .ytBadgeSupportedRendererHost, .ytBadgeSupportedRendererBadgeShape'
            )
          )
        ) {
          return true;
        }
      }
    }
  }
  return false;
}

export function extractWatchMetadataFromPlayerData(playerData: any): {
  title: string;
  shortDescription: string;
  author: string;
  lengthSeconds: number;
  keywords: string[];
  isAiGenerated: boolean;
} {
  const vd = playerData?.videoDetails || {};
  const mf = playerData?.microformat?.playerMicroformatRenderer || {};
  const title = decodeBasicEntities(String(vd.title || mf.title?.simpleText || '').trim());
  const shortDescription = decodeBasicEntities(String(vd.shortDescription || mf.description?.simpleText || '').trim());
  const author = decodeBasicEntities(String(vd.author || mf.ownerChannelName || '').trim());
  const lengthSeconds = Math.max(0, Number(vd.lengthSeconds ?? mf.lengthSeconds) || 0);
  const keywords = Array.isArray(vd.keywords)
    ? vd.keywords.map((k: unknown) => String(k || '').trim()).filter(Boolean).slice(0, 15)
    : [];
  const isAiGenerated = Boolean(
    vd.containsSyntheticMedia === true ||
      mf.containsSyntheticMedia === true ||
      vd.isAiGenerated === true ||
      mf.isAiGenerated === true
  );
  return { title, shortDescription, author, lengthSeconds, keywords, isAiGenerated };
}

export function extractWatchMetadataFromHtml(html: string): WatchMetadataInfo {
  const src = String(html || '');
  const empty: WatchMetadataInfo = {
    title: '',
    shortDescription: '',
    author: '',
    lengthSeconds: 0,
    keywords: [],
    visitorData: '',
    innertubeApiKey: '',
    clientVersion: '',
    isAiGenerated: false
  };
  if (!src) return empty;

  const visitorData = /"VISITOR_DATA"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
  const innertubeApiKey = /"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
  const clientVersion = /"INNERTUBE_CONTEXT_CLIENT_VERSION"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
  let isAiGenerated = isWatchHtmlTaggedAiGenerated(src);

  let title = '';
  let shortDescription = '';
  let author = '';
  let lengthSeconds = 0;
  let keywords: string[] = [];

  const vdMarker = /"videoDetails"\s*:\s*\{/g;
  let vdMatch: RegExpExecArray | null;
  while ((vdMatch = vdMarker.exec(src)) !== null) {
    const startBrace = vdMatch.index + vdMatch[0].length - 1;
    let depth = 0;
    let inString = false;
    let escaped = false;
    let endBrace = -1;
    for (let i = startBrace; i < src.length && i < startBrace + 150000; i++) {
      const ch = src[i];
      if (inString) {
        if (escaped) escaped = false;
        else if (ch === '\\') escaped = true;
        else if (ch === '"') inString = false;
        continue;
      }
      if (ch === '"') inString = true;
      else if (ch === '{') depth++;
      else if (ch === '}') {
        depth--;
        if (depth === 0) {
          endBrace = i;
          break;
        }
      }
    }
    if (endBrace !== -1) {
      try {
        const parsed = JSON.parse(src.slice(startBrace, endBrace + 1));
        if (parsed && typeof parsed === 'object') {
          title = decodeBasicEntities(String(parsed.title || '').trim());
          shortDescription = decodeBasicEntities(String(parsed.shortDescription || '').trim());
          author = decodeBasicEntities(String(parsed.author || '').trim());
          lengthSeconds = Math.max(0, Number(parsed.lengthSeconds) || 0);
          keywords = Array.isArray(parsed.keywords)
            ? parsed.keywords.map((k: unknown) => String(k || '').trim()).filter(Boolean).slice(0, 15)
            : [];
          if (parsed.containsSyntheticMedia === true || parsed.isAiGenerated === true) {
            isAiGenerated = true;
          }
          if (title || shortDescription || author) break;
        }
      } catch (_) {
        continue;
      }
    }
  }

  if (!shortDescription) {
    const metaDesc =
      /<meta[^>]+(?:name|property)=["'](?:og:description|description)["'][^>]+content=["']([^"']*)["']/i.exec(src)?.[1] ||
      /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:og:description|description)["']/i.exec(src)?.[1] ||
      '';
    shortDescription = decodeBasicEntities(metaDesc.trim());
  }

  if (!title) {
    const metaTitle =
      /<meta[^>]+(?:name|property)=["'](?:og:title|title)["'][^>]+content=["']([^"']*)["']/i.exec(src)?.[1] ||
      /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:og:title|title)["']/i.exec(src)?.[1] ||
      '';
    title = decodeBasicEntities(metaTitle.trim());
  }

  return {
    title,
    shortDescription,
    author,
    lengthSeconds,
    keywords,
    visitorData,
    innertubeApiKey,
    clientVersion,
    isAiGenerated
  };
}

export function extractGeminiNonThoughtText(parts: Array<{ text?: string; thought?: boolean } | null | undefined>): string {
  if (!Array.isArray(parts)) return '';
  return parts
    .filter((p) => p && !p.thought && typeof p.text === 'string')
    .map((p) => p!.text!)
    .join('')
    .trim();
}

export type AppThemeMode = 'system' | 'light' | 'dark';
export type EffectiveTheme = 'light' | 'dark';

export function normalizeAppThemeMode(val: unknown): AppThemeMode {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'light' || s === 'dark' || s === 'system') {
    return s;
  }
  return 'system';
}

export function resolveEffectiveAppTheme(mode: unknown, systemPrefersDark: boolean): EffectiveTheme {
  const normalized = normalizeAppThemeMode(mode);
  if (normalized === 'light') return 'light';
  if (normalized === 'dark') return 'dark';
  return systemPrefersDark ? 'dark' : 'light';
}

export type UiFontFamily = 'system' | 'dm-sans' | 'serif' | 'mono';
export type UiDensity = 'compact' | 'comfortable' | 'relaxed';

export interface UiFormattingPrefs {
  fontFamily: UiFontFamily;
  fontSizePx: number;
  density: UiDensity;
}

export type GeneratedFontFamily = 'sans' | 'serif' | 'mono';
export type GeneratedParagraphSpacing = 'compact' | 'normal' | 'relaxed';

export interface GeneratedTextFormattingPrefs {
  fontFamily: GeneratedFontFamily;
  fontSizePx: number;
  lineHeight: number;
  paragraphSpacing: GeneratedParagraphSpacing;
  richFormatting: boolean;
}

export const DEFAULT_UI_FORMATTING_PREFS: UiFormattingPrefs = {
  fontFamily: 'system',
  fontSizePx: 14,
  density: 'comfortable'
};

export const DEFAULT_GENERATED_TEXT_PREFS: GeneratedTextFormattingPrefs = {
  fontFamily: 'sans',
  fontSizePx: 14,
  lineHeight: 1.6,
  paragraphSpacing: 'normal',
  richFormatting: true
};

export function normalizeUiFormattingPrefs(raw: unknown): UiFormattingPrefs {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const ff = String(obj.fontFamily || '').trim().toLowerCase();
  const fontFamily: UiFontFamily =
    ff === 'dm-sans' || ff === 'serif' || ff === 'mono' || ff === 'system' ? (ff as UiFontFamily) : 'system';
  const parsedSize = typeof obj.fontSizePx === 'number' ? obj.fontSizePx : parseFloat(String(obj.fontSizePx ?? ''));
  const fontSizePx = Number.isFinite(parsedSize) ? Math.max(11, Math.min(18, Math.round(parsedSize))) : 14;
  const den = String(obj.density || '').trim().toLowerCase();
  const density: UiDensity =
    den === 'compact' || den === 'comfortable' || den === 'relaxed' ? (den as UiDensity) : 'comfortable';
  return { fontFamily, fontSizePx, density };
}

export function normalizeGeneratedTextPrefs(raw: unknown): GeneratedTextFormattingPrefs {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const ff = String(obj.fontFamily || '').trim().toLowerCase();
  const fontFamily: GeneratedFontFamily =
    ff === 'serif' || ff === 'mono' || ff === 'sans' ? (ff as GeneratedFontFamily) : 'sans';
  const parsedSize = typeof obj.fontSizePx === 'number' ? obj.fontSizePx : parseFloat(String(obj.fontSizePx ?? ''));
  const fontSizePx = Number.isFinite(parsedSize) ? Math.max(12, Math.min(22, Math.round(parsedSize))) : 14;
  const parsedLh = typeof obj.lineHeight === 'number' ? obj.lineHeight : parseFloat(String(obj.lineHeight ?? ''));
  const lineHeight = Number.isFinite(parsedLh)
    ? Math.max(1.3, Math.min(2.0, Math.round(parsedLh * 100) / 100))
    : 1.6;
  const sp = String(obj.paragraphSpacing || '').trim().toLowerCase();
  const paragraphSpacing: GeneratedParagraphSpacing =
    sp === 'compact' || sp === 'normal' || sp === 'relaxed' ? (sp as GeneratedParagraphSpacing) : 'normal';
  const richFormatting = obj.richFormatting === false || obj.richFormatting === 'false' ? false : true;
  return { fontFamily, fontSizePx, lineHeight, paragraphSpacing, richFormatting };
}

export function resolveFormattingCssVars(
  uiRaw: unknown,
  genRaw: unknown
): {
  ui: UiFormattingPrefs;
  gen: GeneratedTextFormattingPrefs;
  vars: Record<string, string>;
} {
  const ui = normalizeUiFormattingPrefs(uiRaw);
  const gen = normalizeGeneratedTextPrefs(genRaw);

  const uiFontMap: Record<UiFontFamily, string> = {
    system: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'dm-sans': '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
    serif: '"Georgia", "Source Serif 4", Cambria, "Times New Roman", serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  };
  const genFontMap: Record<GeneratedFontFamily, string> = {
    sans: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: '"Georgia", "Source Serif 4", Cambria, "Times New Roman", serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  };
  const densityPadMap: Record<UiDensity, string> = {
    compact: '8px',
    comfortable: '12px',
    relaxed: '16px'
  };
  const paraGapMap: Record<GeneratedParagraphSpacing, string> = {
    compact: '6px',
    normal: '11px',
    relaxed: '18px'
  };

  return {
    ui,
    gen,
    vars: {
      '--yt-ui-font': uiFontMap[ui.fontFamily],
      '--yt-ui-font-size': `${ui.fontSizePx}px`,
      '--yt-ui-density-pad': densityPadMap[ui.density],
      '--yt-gen-font': genFontMap[gen.fontFamily],
      '--yt-gen-font-size': `${gen.fontSizePx}px`,
      '--yt-gen-line-height': String(gen.lineHeight),
      '--yt-gen-para-gap': paraGapMap[gen.paragraphSpacing]
    }
  };
}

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

export type PodcastSynthesisMode = 'gemini_tts' | 'webspeech';
export type VoiceInputEngine = 'browser' | 'gemini';

export function normalizePodcastSynthesisMode(val: unknown): PodcastSynthesisMode {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'webspeech' || s === 'browser') return 'webspeech';
  return 'gemini_tts';
}

export function normalizeVoiceInputEngine(val: unknown): VoiceInputEngine {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'gemini' || s === 'transcribe') return 'gemini';
  return 'browser';
}

export interface SentencePlaybackValidation {
  valid: boolean;
  startIndex: number;
  remainingText: string;
}

export function validateSentencePlaybackInput(
  sentences: unknown,
  startIndex: unknown
): SentencePlaybackValidation {
  if (!Array.isArray(sentences) || sentences.length === 0) {
    return { valid: false, startIndex: 0, remainingText: '' };
  }
  if (typeof startIndex !== 'number' || !Number.isFinite(startIndex)) {
    return { valid: false, startIndex: 0, remainingText: '' };
  }
  const idx = Math.floor(startIndex);
  if (idx < 0 || idx >= sentences.length) {
    return { valid: false, startIndex: 0, remainingText: '' };
  }
  const remainingText = sentences
    .slice(idx)
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter(Boolean)
    .join(' ')
    .trim();
  if (!remainingText) {
    return { valid: false, startIndex: idx, remainingText: '' };
  }
  return { valid: true, startIndex: idx, remainingText };
}

export function isTtsPlaybackSessionCurrent(options: {
  sessionId: number;
  activeSessionId: number;
  closed?: boolean;
  utterance?: unknown;
  activeUtterance?: unknown;
  audioEl?: unknown;
  activeAudioEl?: unknown;
}): boolean {
  if (!options || options.closed) return false;
  if (typeof options.sessionId !== 'number' || options.sessionId !== options.activeSessionId) {
    return false;
  }
  if (options.utterance !== undefined && options.utterance !== options.activeUtterance) {
    return false;
  }
  if (options.audioEl !== undefined && options.audioEl !== options.activeAudioEl) {
    return false;
  }
  return true;
}

export interface SpeechSynthesisErrorClassification {
  code: string;
  isCancellation: boolean;
  message: string;
}

export function classifySpeechSynthesisError(errOrEvent: unknown): SpeechSynthesisErrorClassification {
  const raw =
    typeof errOrEvent === 'string'
      ? errOrEvent
      : String((errOrEvent as any)?.error || (errOrEvent as any)?.message || '');
  const code = raw.trim().toLowerCase();
  if (code === 'canceled' || code === 'cancelled' || code === 'interrupted') {
    return { code: code === 'cancelled' ? 'canceled' : code, isCancellation: true, message: '' };
  }
  if (code === 'not-allowed') {
    return {
      code: 'not-allowed',
      isCancellation: false,
      message: 'Speech playback was blocked by browser autoplay policy. Click Listen to retry.'
    };
  }
  if (code === 'audio-busy' || code === 'audio-hardware') {
    return {
      code,
      isCancellation: false,
      message: 'Browser speech audio output is busy or unavailable.'
    };
  }
  if (code === 'synthesis-unavailable' || code === 'synthesis-failed') {
    return {
      code,
      isCancellation: false,
      message: 'Browser speech synthesis is unavailable right now.'
    };
  }
  if (code === 'language-unavailable' || code === 'voice-unavailable') {
    return {
      code,
      isCancellation: false,
      message: 'Selected browser speech voice or language is unavailable.'
    };
  }
  if (code === 'network') {
    return {
      code: 'network',
      isCancellation: false,
      message: 'Browser speech synthesis failed due to a network error.'
    };
  }
  return {
    code: code || 'unknown',
    isCancellation: false,
    message: 'Browser speech playback failed.'
  };
}

export type VoiceInputCapabilityReason =
  | 'browser_ready'
  | 'gemini_not_implemented'
  | 'speech_recognition_unsupported';

export interface VoiceInputCapability {
  available: boolean;
  engine: VoiceInputEngine;
  reason: VoiceInputCapabilityReason;
  message: string;
  buttonTitle: string;
}

export function resolveVoiceInputCapability(options: {
  engine?: VoiceInputEngine | string;
  hasSpeechRecognition?: boolean;
}): VoiceInputCapability {
  const engine = normalizeVoiceInputEngine(options?.engine);
  if (engine === 'gemini') {
    return {
      available: false,
      engine,
      reason: 'gemini_not_implemented',
      message:
        'Gemini audio transcription is not yet implemented. Switch Voice Question Input Engine to Browser Web Speech Recognition in Settings.',
      buttonTitle: 'Voice input unavailable — Gemini audio transcription is not yet implemented'
    };
  }
  if (!options?.hasSpeechRecognition) {
    return {
      available: false,
      engine,
      reason: 'speech_recognition_unsupported',
      message: 'Voice input is unavailable because this browser does not support Web Speech Recognition.',
      buttonTitle: 'Voice input unavailable — browser speech recognition is not supported'
    };
  }
  return {
    available: true,
    engine,
    reason: 'browser_ready',
    message: '',
    buttonTitle: 'Voice input (Browser Web Speech Recognition)'
  };
}

export interface VoiceRecognitionErrorClassification {
  code: 'permission_denied' | 'audio_capture' | 'no_speech' | 'network' | 'aborted' | 'error';
  isCancellation: boolean;
  message: string;
}

export function classifyVoiceRecognitionError(errOrCode: unknown): VoiceRecognitionErrorClassification {
  const raw =
    typeof errOrCode === 'string'
      ? errOrCode
      : String((errOrCode as any)?.error || (errOrCode as any)?.name || (errOrCode as any)?.message || '');
  const norm = raw.trim().toLowerCase();
  if (norm === 'not-allowed' || norm === 'service-not-allowed' || norm === 'notallowederror' || norm.includes('permission')) {
    return {
      code: 'permission_denied',
      isCancellation: false,
      message: 'Microphone permission was denied. Allow microphone access in browser settings and try again.'
    };
  }
  if (norm === 'audio-capture' || norm === 'notfounderror' || norm.includes('microphone')) {
    return {
      code: 'audio_capture',
      isCancellation: false,
      message: 'Microphone unavailable or audio capture failed.'
    };
  }
  if (norm === 'no-speech') {
    return {
      code: 'no_speech',
      isCancellation: false,
      message: 'No speech detected. Please speak closer to the microphone and try again.'
    };
  }
  if (norm === 'network') {
    return {
      code: 'network',
      isCancellation: false,
      message: 'Browser speech recognition failed due to a network error.'
    };
  }
  if (norm === 'aborted') {
    return {
      code: 'aborted',
      isCancellation: true,
      message: 'Voice recognition stopped.'
    };
  }
  return {
    code: 'error',
    isCancellation: false,
    message: 'Voice recognition failed. Please type your question or try again.'
  };
}

export function normalizeOutputLanguage(val: unknown): string {
  const clean = String(val || '').replace(/[\r\n<>]/g, '').trim();
  return clean ? clean.slice(0, 48) : 'English';
}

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

export interface StoryboardLevelConfig {
  levelIdx: number;
  w: number;
  h: number;
  count: number;
  cols: number;
  rows: number;
  intervalMs: number;
  name: string;
  sigh: string;
}

export interface StoryboardConfig {
  baseUrl: string;
  level: StoryboardLevelConfig;
}

export function parseStoryboardSpecString(specStr: string): StoryboardConfig | null {
  const raw = String(specStr || '').trim();
  if (!raw || !raw.includes('|')) return null;
  const unescaped = raw
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/');
  const parts = unescaped.split('|');
  const baseUrl = (parts[0] || '').trim();
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) return null;

  const levels: StoryboardLevelConfig[] = [];
  for (let i = 1; i < parts.length; i++) {
    const fields = parts[i].split('#');
    if (fields.length < 7) continue;
    const w = parseInt(fields[0], 10);
    const h = parseInt(fields[1], 10);
    const count = parseInt(fields[2], 10);
    const cols = parseInt(fields[3], 10);
    const rows = parseInt(fields[4], 10);
    const intervalMs = parseInt(fields[5], 10);
    const name = fields[6] || '';
    const sigh = fields[7] || '';
    if (
      !Number.isFinite(w) || w <= 0 ||
      !Number.isFinite(h) || h <= 0 ||
      !Number.isFinite(cols) || cols <= 0 ||
      !Number.isFinite(rows) || rows <= 0 ||
      !Number.isFinite(intervalMs) || intervalMs <= 0
    ) {
      continue;
    }
    levels.push({
      levelIdx: i - 1,
      w,
      h,
      count: Number.isFinite(count) && count > 0 ? count : cols * rows,
      cols,
      rows,
      intervalMs,
      name,
      sigh
    });
  }
  if (!levels.length) return null;
  const best = levels[levels.length - 1];
  return { baseUrl, level: best };
}

export interface StoryboardFrameInfo {
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
  col: number;
  row: number;
  cols: number;
  rows: number;
  bgSize: string;
  bgPosX: string;
  bgPosY: string;
}

export function computeStoryboardFrameInfo(config: StoryboardConfig, seconds: number): StoryboardFrameInfo {
  const { baseUrl, level } = config;
  const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const rawIdx = Math.floor((safeSec * 1000) / Math.max(1, level.intervalMs));
  const maxIdx = level.count > 0 ? level.count - 1 : rawIdx;
  const idx = Math.max(0, Math.min(maxIdx, rawIdx));
  const cols = Math.max(1, level.cols || 1);
  const rows = Math.max(1, level.rows || 1);
  const perSheet = cols * rows;
  const sheetIdx = Math.floor(idx / perSheet);
  const inSheetIdx = idx % perSheet;
  const col = inSheetIdx % cols;
  const row = Math.floor(inSheetIdx / cols);

  const name = (level.name || 'M$M').replace('$M', String(sheetIdx));
  let url = baseUrl.replace('$L', String(level.levelIdx)).replace('$N', name);
  if (level.sigh && !/[?&]sigh=/.test(url)) {
    url += (url.includes('?') ? '&' : '?') + `sigh=${encodeURIComponent(level.sigh)}`;
  }

  const pctX = cols > 1 ? Math.round((col / (cols - 1)) * 10000) / 100 : 0;
  const pctY = rows > 1 ? Math.round((row / (rows - 1)) * 10000) / 100 : 0;

  return {
    url,
    x: col * level.w,
    y: row * level.h,
    w: level.w,
    h: level.h,
    col,
    row,
    cols,
    rows,
    bgSize: `${cols * 100}% ${rows * 100}%`,
    bgPosX: `${pctX}%`,
    bgPosY: `${pctY}%`
  };
}

export function getVideoThumbnailFallbackUrl(
  videoId: string,
  seconds = 0,
  durationSeconds = 0
): string {
  const validId = sanitizeYouTubeVideoId(videoId);
  if (!validId) return '';
  const cleanId = encodeURIComponent(validId);
  const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  let slot = 2;
  if (durationSeconds > 0) {
    const ratio = safeSec / durationSeconds;
    slot = ratio < 0.34 ? 1 : ratio < 0.68 ? 2 : 3;
  } else if (safeSec > 0) {
    slot = (Math.floor(safeSec / 45) % 3) + 1;
  }
  return `https://i.ytimg.com/vi/${cleanId}/hq${slot}.jpg`;
}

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

export interface FollowUpTurnVersion {
  question: string;
  answer: string;
  model: string;
  fallbackFrom?: string;
  createdAt?: number;
}

export interface NormalizedFollowUpTurn {
  q: string;
  a: string;
  model: string;
  versions: FollowUpTurnVersion[];
  activeVersionIndex: number;
}

export function normalizeFollowUpTurn(raw: any): NormalizedFollowUpTurn {
  const rawVersions = Array.isArray(raw?.versions) ? raw.versions : [];
  const baseQuestion = String(raw?.q ?? raw?.question ?? '').trim();
  const baseAnswer = String(raw?.a ?? raw?.answer ?? '');
  const baseModel = String(raw?.model || '').trim() || 'Gemini';

  const versions: FollowUpTurnVersion[] =
    rawVersions.length > 0
      ? rawVersions.map((v: any) => ({
          question: String(v?.question ?? v?.q ?? baseQuestion).trim() || baseQuestion,
          answer: String(v?.answer ?? v?.a ?? ''),
          model: String(v?.model || baseModel).trim() || baseModel,
          ...(v?.fallbackFrom ? { fallbackFrom: String(v.fallbackFrom) } : {}),
          ...(typeof v?.createdAt === 'number' ? { createdAt: v.createdAt } : {})
        }))
      : [
          {
            question: baseQuestion,
            answer: baseAnswer,
            model: baseModel,
            ...(raw?.fallbackFrom ? { fallbackFrom: String(raw.fallbackFrom) } : {})
          }
        ];

  const rawIdx = typeof raw?.activeVersionIndex === 'number' ? Math.floor(raw.activeVersionIndex) : versions.length - 1;
  const activeVersionIndex = Math.max(0, Math.min(versions.length - 1, rawIdx));
  const active = versions[activeVersionIndex];

  return {
    q: active.question,
    a: active.answer,
    model: active.model,
    versions,
    activeVersionIndex
  };
}

export function normalizeFollowUpTurnsList(turns: any[]): NormalizedFollowUpTurn[] {
  return (Array.isArray(turns) ? turns : []).map((t) => normalizeFollowUpTurn(t));
}

export function getActiveFollowUpVersion(turn: any): FollowUpTurnVersion {
  const norm = normalizeFollowUpTurn(turn);
  return norm.versions[norm.activeVersionIndex];
}

export function appendFollowUpTurnVersion(
  turn: any,
  version: FollowUpTurnVersion
): NormalizedFollowUpTurn {
  const norm = normalizeFollowUpTurn(turn);
  const cleanVer: FollowUpTurnVersion = {
    question: String(version?.question ?? norm.q).trim() || norm.q,
    answer: String(version?.answer ?? ''),
    model: String(version?.model || norm.model).trim() || norm.model,
    ...(version?.fallbackFrom ? { fallbackFrom: String(version.fallbackFrom) } : {}),
    createdAt: typeof version?.createdAt === 'number' ? version.createdAt : Date.now()
  };
  const nextVersions = [...norm.versions, cleanVer];
  const nextIdx = nextVersions.length - 1;
  return {
    q: cleanVer.question,
    a: cleanVer.answer,
    model: cleanVer.model,
    versions: nextVersions,
    activeVersionIndex: nextIdx
  };
}

export function stepFollowUpTurnVersion(
  turn: any,
  delta: number
): NormalizedFollowUpTurn {
  const norm = normalizeFollowUpTurn(turn);
  const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
  const nextIdx = Math.max(0, Math.min(norm.versions.length - 1, norm.activeVersionIndex + step));
  const active = norm.versions[nextIdx];
  return {
    q: active.question,
    a: active.answer,
    model: active.model,
    versions: norm.versions,
    activeVersionIndex: nextIdx
  };
}

export function normalizeContinueAudioOnMinimize(val: unknown): boolean {
  if (val === false || val === 0) return false;
  if (typeof val === 'string') {
    const s = val.trim().toLowerCase();
    if (s === 'false' || s === '0' || s === 'off' || s === 'no') return false;
  }
  return true;
}

export function shouldStopPlaybackOnMinimize(
  continueAudioOnMinimize: unknown,
  skipCommit = false
): boolean {
  if (skipCommit) return true;
  return !normalizeContinueAudioOnMinimize(continueAudioOnMinimize);
}

export interface PastelAccentPreset {
  id: string;
  name: string;
  hex: string;
}

export const PASTEL_ACCENT_PRESETS: PastelAccentPreset[] = [
  { id: 'powder-blue', name: 'Powder Blue', hex: '#93C5FD' },
  { id: 'periwinkle', name: 'Periwinkle', hex: '#A5B4FC' },
  { id: 'soft-lavender', name: 'Soft Lavender', hex: '#C4B5FD' },
  { id: 'orchid-pink', name: 'Orchid Pink', hex: '#F0ABFC' },
  { id: 'blush-rose', name: 'Blush Rose', hex: '#FDA4AF' },
  { id: 'warm-peach', name: 'Warm Peach', hex: '#FDBA74' },
  { id: 'buttercream', name: 'Buttercream', hex: '#FDE047' },
  { id: 'mint-sage', name: 'Mint Sage', hex: '#86EFAC' },
  { id: 'seafoam', name: 'Seafoam', hex: '#6EE7B7' },
  { id: 'ice-aqua', name: 'Ice Aqua', hex: '#67E8F9' },
  { id: 'sky-mist', name: 'Sky Mist', hex: '#7DD3FC' },
  { id: 'dusty-lilac', name: 'Dusty Lilac', hex: '#D8B4FE' }
];

export const ACCENT_CSS_VAR_KEYS = [
  '--md-sys-color-primary',
  '--md-sys-color-on-primary',
  '--md-sys-color-primary-container',
  '--md-sys-color-on-primary-container',
  '--md-sys-color-secondary-container',
  '--md-sys-color-on-secondary-container',
  '--yt-spec-call-to-action',
  '--yt-spec-10-percent-layer',
  '--yt-accent-tint',
  '--yt-accent-tint-strong',
  '--yt-accent-border',
  '--yt-accent-border-strong'
] as const;

export function normalizeAccentColorHex(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s || s.toLowerCase() === 'default') return '';
  const m6 = /^#?([0-9a-f]{6})$/i.exec(s);
  if (m6) return `#${m6[1].toUpperCase()}`;
  const m3 = /^#?([0-9a-f]{3})$/i.exec(s);
  if (m3) {
    const [r, g, b] = m3[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return '';
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = normalizeAccentColorHex(hex);
  if (!clean) return null;
  const n = parseInt(clean.slice(1), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return {
    h: Math.round((h / 6) * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((Number(h) || 0) % 360 + 360) % 360;
  const sat = Math.max(0, Math.min(100, Number(s) || 0)) / 100;
  const lit = Math.max(0, Math.min(100, Number(l) || 0)) / 100;
  const a = sat * Math.min(lit, 1 - lit);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const color = lit - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * color);
  };
  return rgbToHex(f(0), f(8), f(4));
}

export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const linear = [rgb.r, rgb.g, rgb.b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

export function colorWheelPointToHex(nx: number, ny: number, lightness = 76): string {
  const x = Number.isFinite(nx) ? nx : 0;
  const y = Number.isFinite(ny) ? ny : 0;
  const radius = Math.min(1, Math.hypot(x, y));
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const sat = Math.round(radius * 100);
  const lit = Math.max(40, Math.min(92, lightness));
  return hslToHex(deg, sat, lit);
}

export function hexToColorWheelPoint(hex: string): { nx: number; ny: number } {
  const rgb = hexToRgb(hex);
  if (!rgb) return { nx: 0, ny: 0 };
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const r = Math.max(0, Math.min(1, hsl.s / 100));
  const rad = (hsl.h * Math.PI) / 180;
  return {
    nx: Number((r * Math.cos(rad)).toFixed(4)),
    ny: Number((r * Math.sin(rad)).toFixed(4))
  };
}

export interface MaterialAccentPalette {
  seedHex: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tintSoft: string;
  tintStrong: string;
  borderSoft: string;
  borderStrong: string;
}

export function resolveMaterialAccentPalette(
  accentHex: unknown,
  effectiveTheme: EffectiveTheme
): MaterialAccentPalette | null {
  const seedHex = normalizeAccentColorHex(accentHex);
  if (!seedHex) return null;
  const rgb = hexToRgb(seedHex);
  if (!rgb) return null;
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const isLight = effectiveTheme === 'light';

  let primary = seedHex;
  let onPrimary = '#FFFFFF';
  let primaryContainer = seedHex;
  let onPrimaryContainer = '#0F172A';
  let secondaryContainer = seedHex;
  let onSecondaryContainer = '#0F172A';

  if (isLight) {
    const sat = Math.min(90, Math.max(hsl.s < 8 ? 0 : 48, hsl.s));
    let lit = 40;
    primary = hslToHex(hsl.h, sat, lit);
    while (
      lit > 16 &&
      (getContrastRatio(primary, '#FFFFFF') < 4.7 || getContrastRatio(primary, '#F3F3FA') < 4.55)
    ) {
      lit -= 2;
      primary = hslToHex(hsl.h, sat, lit);
    }
    onPrimary = getContrastRatio(primary, '#FFFFFF') >= getContrastRatio(primary, '#111318') ? '#FFFFFF' : '#111318';

    primaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(92, Math.max(58, hsl.s)), 89);
    onPrimaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(85, Math.max(48, hsl.s)), 15);
    if (getContrastRatio(onPrimaryContainer, primaryContainer) < 7.0) {
      onPrimaryContainer = '#0F172A';
    }

    secondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 8 : Math.min(58, Math.max(28, hsl.s * 0.65)), 90);
    onSecondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(68, Math.max(36, hsl.s * 0.6)), 18);
    if (getContrastRatio(onSecondaryContainer, secondaryContainer) < 6.5) {
      onSecondaryContainer = '#111318';
    }
  } else {
    const sat = hsl.s < 8 ? 8 : Math.min(92, Math.max(52, hsl.s));
    let lit = Math.max(72, Math.min(86, hsl.l >= 68 && hsl.l <= 88 ? hsl.l : 78));
    primary = hslToHex(hsl.h, sat, lit);
    while (lit < 90 && getContrastRatio(primary, '#282A31') < 5.2) {
      lit += 2;
      primary = hslToHex(hsl.h, sat, lit);
    }
    const darkInk = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(82, Math.max(42, sat)), 13);
    onPrimary = getContrastRatio(primary, darkInk) >= 7.0 ? darkInk : '#090D12';

    primaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(72, Math.max(34, sat * 0.78)), 25);
    onPrimaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(94, Math.max(62, sat)), 90);
    if (getContrastRatio(onPrimaryContainer, primaryContainer) < 6.0) {
      onPrimaryContainer = '#F8FAFC';
    }

    secondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(48, Math.max(22, sat * 0.5)), 27);
    onSecondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(84, Math.max(46, sat * 0.72)), 90);
    if (getContrastRatio(onSecondaryContainer, secondaryContainer) < 6.0) {
      onSecondaryContainer = '#F8FAFC';
    }
  }

  const pRgb = hexToRgb(primary) || rgb;
  return {
    seedHex,
    primary,
    onPrimary,
    primaryContainer,
    onPrimaryContainer,
    secondaryContainer,
    onSecondaryContainer,
    tintSoft: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${isLight ? '0.12' : '0.16'})`,
    tintStrong: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${isLight ? '0.20' : '0.24'})`,
    borderSoft: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.48)`,
    borderStrong: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.68)`
  };
}

export function resolveAccentCssVars(
  accentHex: unknown,
  effectiveTheme: EffectiveTheme
): Record<string, string> {
  const palette = resolveMaterialAccentPalette(accentHex, effectiveTheme);
  if (!palette) return {};
  return {
    '--md-sys-color-primary': palette.primary,
    '--md-sys-color-on-primary': palette.onPrimary,
    '--md-sys-color-primary-container': palette.primaryContainer,
    '--md-sys-color-on-primary-container': palette.onPrimaryContainer,
    '--md-sys-color-secondary-container': palette.secondaryContainer,
    '--md-sys-color-on-secondary-container': palette.onSecondaryContainer,
    '--yt-spec-call-to-action': palette.primary,
    '--yt-spec-10-percent-layer': palette.tintSoft,
    '--yt-accent-tint': palette.tintSoft,
    '--yt-accent-tint-strong': palette.tintStrong,
    '--yt-accent-border': palette.borderSoft,
    '--yt-accent-border-strong': palette.borderStrong
  };
}

// --- CANONICAL FREE MODEL LISTS (NO PAID MODELS) ---

export const FREE_TEXT_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it'
] as const;

export const FREE_FACT_CHECK_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it'
] as const;

export const FREE_TRANSCRIBE_MODELS = [
  'gemini-3.5-transcribe',
  'gemini-3.5-transcribe-live',
  'gemini-3.5-live-translate-preview'
] as const;

export const FREE_IMAGE_MODELS = ['gemini-3.1-flash-lite-image'] as const;

export const IMAGE_MODEL_DISPLAY_NAMES: Record<string, string> = {
  'gemini-3.1-flash-lite-image': 'Nano Banana 2 Lite'
};

export const FREE_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
  'gemini-2.5-pro-preview-tts'
] as const;

export const FREE_TRANSLATE_MODELS = [
  'gemini-3.5-live-translate-preview',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview'
] as const;

export const FREE_LIVE_MODELS = [
  'gemini-3.8-live',
  'gemini-3.8-live-extended-thinking'
] as const;

export const DECISION_COORDINATOR_MODEL = 'gemini-decision-1';

export const TRANSLATE_TARGET_LANGUAGES = [
  'English',
  'Spanish',
  'French',
  'German',
  'Japanese',
  'Korean',
  'Chinese (Simplified)',
  'Portuguese',
  'Hindi',
  'Arabic',
  'Italian',
  'Russian'
] as const;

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

// --- NATURAL TTS WAV/PCM SYNTHESIS & VOICE DESIGN ---

export function parsePcmSampleRate(mimeType = ''): number {
  const m = /(?:^|;)\s*rate=(\d+)/i.exec(String(mimeType || ''));
  const parsed = m ? parseInt(m[1], 10) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 192000 ? parsed : 24000;
}

function decodeBase64ToBytes(b64: string): Uint8Array {
  const clean = String(b64 || '').replace(/\s+/g, '');
  if (typeof Buffer !== 'undefined') {
    return Uint8Array.from(Buffer.from(clean, 'base64'));
  }
  const bin = atob(clean);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes).toString('base64');
  }
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

export function ensurePlayableWavBase64(
  base64Data: string,
  mimeType = ''
): { base64: string; mimeType: string } {
  const cleanB64 = String(base64Data || '').replace(/\s+/g, '');
  const cleanMime = String(mimeType || '').trim().toLowerCase();
  if (!cleanB64) {
    return { base64: '', mimeType: cleanMime || 'audio/wav' };
  }

  // Compressed or already RIFF/WAV
  if (
    cleanB64.startsWith('UklGR') ||
    /(?:audio\/wav|audio\/x-wav|audio\/mp3|audio\/mpeg|audio\/ogg|audio\/webm|audio\/aac|audio\/flac)/.test(cleanMime)
  ) {
    return { base64: cleanB64, mimeType: cleanMime || 'audio/wav' };
  }

  // Headerless raw PCM (audio/L16;codec=pcm;rate=24000, audio/pcm, or empty mime) -> prepend 44-byte RIFF/WAVE header
  const pcmBytes = decodeBase64ToBytes(cleanB64);
  const sampleRate = parsePcmSampleRate(cleanMime);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const wav = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wav.buffer);

  // "RIFF"
  view.setUint8(0, 0x52); view.setUint8(1, 0x49); view.setUint8(2, 0x46); view.setUint8(3, 0x46);
  view.setUint32(4, 36 + pcmBytes.length, true);
  // "WAVE"
  view.setUint8(8, 0x57); view.setUint8(9, 0x41); view.setUint8(10, 0x56); view.setUint8(11, 0x45);
  // "fmt "
  view.setUint8(12, 0x66); view.setUint8(13, 0x6d); view.setUint8(14, 0x74); view.setUint8(15, 0x20);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  // "data"
  view.setUint8(36, 0x64); view.setUint8(37, 0x61); view.setUint8(38, 0x74); view.setUint8(39, 0x61);
  view.setUint32(40, pcmBytes.length, true);
  wav.set(pcmBytes, 44);

  return {
    base64: encodeBytesToBase64(wav),
    mimeType: 'audio/wav'
  };
}

export function extractAudioPartFromGeminiResponse(
  res: any
): { data: string; mimeType: string } | null {
  const candidates = Array.isArray(res?.candidates) ? res.candidates : [];
  for (const cand of candidates) {
    const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
    for (const part of parts) {
      const inline = part?.inlineData || part?.inline_data;
      if (inline?.data && typeof inline.data === 'string' && inline.data.trim()) {
        return {
          data: inline.data.trim(),
          mimeType: String(inline.mimeType || inline.mime_type || 'audio/wav').trim()
        };
      }
    }
  }
  return null;
}

export function buildTtsRequestBody(
  modelId: string,
  text: string,
  opts: {
    voiceName?: string;
    stylePrompt?: string;
    includeSpeechMetadata?: boolean;
  } = {}
): Record<string, any> {
  const cleanModel = String(modelId || '').toLowerCase();
  const voiceName = String(opts.voiceName || 'Kore').trim() || 'Kore';
  const stylePrompt = String(opts.stylePrompt || '').trim();
  const includeMeta = opts.includeSpeechMetadata !== false && !cleanModel.startsWith('gemini-2.5-');

  const part: Record<string, any> = {
    text: String(text || '').slice(0, 6000)
  };
  if (includeMeta) {
    part.speechMetadata = {
      style: stylePrompt || 'Natural, warm, articulate and engaging narrator'
    };
  } else if (stylePrompt) {
    part.text = `[Voice direction: ${stylePrompt}]\n\n${part.text}`;
  }

  return {
    contents: [{ role: 'user', parts: [part] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName }
        }
      }
    }
  };
}

export function rankBrowserSpeechVoices<T extends { name?: string; lang?: string; localService?: boolean }>(
  voices: T[],
  preferredLang = 'en'
): T[] {
  const list = Array.isArray(voices) ? voices.slice() : [];
  const langPrefix = String(preferredLang || 'en').toLowerCase().split(/[-_]/)[0];

  const scoreVoice = (v: T): number => {
    const name = String(v?.name || '').toLowerCase();
    const lang = String(v?.lang || '').toLowerCase();
    let score = 0;
    if (/natural|online|neural|wavenet|studio|aria|jenny|guy|enhanced|premium/.test(name)) score += 50;
    if (/google/.test(name)) score += 35;
    if (v?.localService === false) score += 15;
    if (lang.startsWith(langPrefix)) score += 20;
    if (/microsoft\s+(?:david|zira|mark|hazel|george|susan|heera|ravi|sabina|hortense)|espeak|festival|desktop/.test(name)) {
      score -= 45;
    }
    return score;
  };

  return list.sort((a, b) => {
    const diff = scoreVoice(b) - scoreVoice(a);
    if (diff !== 0) return diff;
    return String(a?.name || '').localeCompare(String(b?.name || ''));
  });
}

export interface CustomVoiceProfile {
  id: string;
  name: string;
  baseVoiceName: string;
  stylePrompt: string;
}

export function normalizeCustomVoiceProfiles(list: unknown): CustomVoiceProfile[] {
  if (!Array.isArray(list)) return [];
  const out: CustomVoiceProfile[] = [];
  const seen = new Set<string>();
  const validBases = ['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, any>;
    const name = String(rec.name || '').trim().slice(0, 48);
    const stylePrompt = String(rec.stylePrompt || rec.prompt || '').trim().slice(0, 260);
    if (!name || !stylePrompt) continue;
    const rawBase = String(rec.baseVoiceName || 'Kore').trim();
    const baseVoiceName = validBases.includes(rawBase) ? rawBase : 'Kore';
    const rawId = String(rec.id || '').trim();
    const slug = rawId.startsWith('design:')
      ? rawId
      : 'design:' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ id: slug, name, baseVoiceName, stylePrompt });
  }
  return out.slice(0, 20);
}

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

// --- REPRESENTATIVE VIDEO FRAME & YOUTUBE HEATMAP ("MOST REPLAYED") HELPERS ---

export interface HeatmapMarker {
  startMs: number;
  durationMs: number;
  intensityScore: number;
}

export interface MostReplayedPoint {
  seconds: number;
  tsStr: string;
  score: number;
  durationMs: number;
  source: 'most_replayed';
}

export interface CandidateVideoFrame {
  id: string;
  seconds: number;
  tsStr: string;
  label: string;
  kind: 'summary_frame' | 'chapter' | 'transcript_cue' | 'storyboard_sample';
}

export interface ParsedFrameDecision {
  choice: string;
  isNoBestFrame: boolean;
  candidate: CandidateVideoFrame | null;
}

export interface ResolvedVideoFrameSelection {
  seconds: number;
  tsStr: string;
  source: 'decision_model' | 'most_replayed' | 'candidate_fallback' | 'storyboard_fallback';
  reason: string;
  label: string;
  heatmapScore?: number;
  storyboardFrame: StoryboardFrameInfo | null;
  fallbackUrl: string;
}

export const NO_BEST_FRAME_CHOICE = 'NO_BEST_FRAME';

function extractBalancedJsonObjectFromIndex(src: string, startBrace: number, maxLen = 180000): string | null {
  if (!src || startBrace < 0 || src[startBrace] !== '{') return null;
  let depth = 0;
  let inString = false;
  let escaped = false;
  const limit = Math.min(src.length, startBrace + maxLen);
  for (let i = startBrace; i < limit; i++) {
    const ch = src[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) {
        return src.slice(startBrace, i + 1);
      }
    }
  }
  return null;
}

function collectHeatmapMarkersFromValue(node: unknown, out: HeatmapMarker[], depth = 0): void {
  if (!node || typeof node !== 'object' || depth > 14) return;
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      collectHeatmapMarkersFromValue(node[i], out, depth + 1);
    }
    return;
  }
  const obj = node as Record<string, any>;
  // Direct / normalized marker or heatMarkerRenderer or markersList item
  const hm = obj.heatMarkerRenderer && typeof obj.heatMarkerRenderer === 'object' ? obj.heatMarkerRenderer : obj;
  const rawStart =
    hm.timeRangeStartMillis !== undefined
      ? hm.timeRangeStartMillis
      : hm.startMillis !== undefined
        ? hm.startMillis
        : hm.startMs;
  const rawScore =
    hm.heatMarkerIntensityScoreNormalized !== undefined
      ? hm.heatMarkerIntensityScoreNormalized
      : hm.intensityScoreNormalized !== undefined
        ? hm.intensityScoreNormalized
        : hm.intensityScore;
  const rawDur =
    hm.markerDurationMillis !== undefined
      ? hm.markerDurationMillis
      : hm.durationMillis !== undefined
        ? hm.durationMillis
        : hm.durationMs;

  if (rawStart !== undefined && rawScore !== undefined) {
    const startMs = Number(rawStart);
    const score = Number(rawScore);
    const durationMs = Number(rawDur || 0);
    if (Number.isFinite(startMs) && startMs >= 0 && Number.isFinite(score) && score >= 0) {
      out.push({
        startMs,
        durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0,
        intensityScore: Math.max(0, Math.min(1, score))
      });
    }
  }

  // Recurse selectively
  const markerType = String(obj.markerType || '');
  if (markerType && markerType !== 'MARKER_TYPE_HEATMAP' && Array.isArray(obj.markers)) {
    return;
  }
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    const val = obj[keys[i]];
    if (val && typeof val === 'object') {
      collectHeatmapMarkersFromValue(val, out, depth + 1);
    }
  }
}

export function parseYouTubeHeatmapFromHtmlOrData(htmlOrData: unknown): HeatmapMarker[] {
  const rawList: HeatmapMarker[] = [];
  if (!htmlOrData) return rawList;

  if (typeof htmlOrData === 'object') {
    collectHeatmapMarkersFromValue(htmlOrData, rawList, 0);
  } else {
    const src = String(htmlOrData || '');
    if (
      src &&
      (src.includes('MARKER_TYPE_HEATMAP') ||
        src.includes('heatMarkerRenderer') ||
        src.includes('intensityScoreNormalized') ||
        src.includes('heatMarkerIntensityScoreNormalized'))
    ) {
      const markerRegex = /"(?:macroMarkersListEntity|markersList|heatMarkersRenderer|frameworkUpdates)"\s*:\s*/g;
      let match: RegExpExecArray | null;
      while ((match = markerRegex.exec(src)) !== null) {
        let pos = match.index + match[0].length;
        while (pos < src.length && /\s/.test(src[pos])) pos++;
        if (src[pos] === '{') {
          const jsonStr = extractBalancedJsonObjectFromIndex(src, pos, 220000);
          if (jsonStr) {
            try {
              const parsed = JSON.parse(jsonStr);
              collectHeatmapMarkersFromValue(parsed, rawList, 0);
              if (rawList.length > 0) break;
            } catch (_) {}
          }
        }
      }

      if (rawList.length === 0) {
        const itemRegex = /\{"(?:heatMarkerRenderer|startMillis|timeRangeStartMillis)"[^}]*(?:intensityScoreNormalized|heatMarkerIntensityScoreNormalized)[^}]*\}/g;
        let m: RegExpExecArray | null;
        while ((m = itemRegex.exec(src)) !== null) {
          try {
            const parsedItem = JSON.parse(m[0]);
            collectHeatmapMarkersFromValue(parsedItem, rawList, 0);
          } catch (_) {}
        }
      }
    }
  }

  if (rawList.length === 0) return [];
  const byStart = new Map<number, HeatmapMarker>();
  for (const item of rawList) {
    const key = Math.round(item.startMs);
    const prev = byStart.get(key);
    if (!prev || item.intensityScore > prev.intensityScore) {
      byStart.set(key, item);
    }
  }
  return Array.from(byStart.values()).sort((a, b) => a.startMs - b.startMs);
}

export function findMostReplayedHeatmapTimestamp(
  markersInput: unknown,
  durationSeconds = 0
): MostReplayedPoint | null {
  const markers: HeatmapMarker[] = Array.isArray(markersInput)
    ? (markersInput as any[])
        .map((m) => {
          const startMs = Number(m?.startMs ?? m?.startMillis ?? m?.timeRangeStartMillis);
          const durationMs = Number(m?.durationMs ?? m?.durationMillis ?? m?.markerDurationMillis ?? 0);
          const intensityScore = Number(
            m?.intensityScore ?? m?.intensityScoreNormalized ?? m?.heatMarkerIntensityScoreNormalized
          );
          if (!Number.isFinite(startMs) || startMs < 0 || !Number.isFinite(intensityScore) || intensityScore < 0) {
            return null;
          }
          return {
            startMs,
            durationMs: Number.isFinite(durationMs) && durationMs > 0 ? durationMs : 0,
            intensityScore: Math.max(0, Math.min(1, intensityScore))
          };
        })
        .filter((x): x is HeatmapMarker => Boolean(x))
        .sort((a, b) => a.startMs - b.startMs)
    : parseYouTubeHeatmapFromHtmlOrData(markersInput);

  if (!markers.length) return null;

  let best: HeatmapMarker | null = null;
  for (let i = 0; i < markers.length; i++) {
    const cur = markers[i];
    if (!best) {
      best = cur;
      continue;
    }
    if (cur.intensityScore > best.intensityScore) {
      best = cur;
    } else if (cur.intensityScore === best.intensityScore && best.startMs === 0 && cur.startMs > 0) {
      // Break ties away from 0:00 intro start bucket toward actual mid-video replay peak
      best = cur;
    }
  }
  if (!best) return null;

  let seconds = Math.max(0, Math.round(best.startMs / 1000));
  if (durationSeconds > 5 && seconds >= durationSeconds) {
    seconds = Math.max(0, Math.floor(durationSeconds - 2));
  }
  return {
    seconds,
    tsStr: formatSecondsToTimestamp(seconds),
    score: Math.round(best.intensityScore * 1000) / 1000,
    durationMs: best.durationMs,
    source: 'most_replayed'
  };
}

export function extractCandidateVideoFrames(options: {
  transcript?: string;
  summary?: string;
  chapters?: Array<{ startSec: number; title?: string; tsStr?: string }>;
  durationSeconds?: number;
  maxCandidates?: number;
}): CandidateVideoFrame[] {
  const opts = options || {};
  const maxCandidates = Math.max(1, Math.min(10, Math.floor(Number(opts.maxCandidates) || 6)));
  const durationSeconds = Math.max(0, Number(opts.durationSeconds) || 0);
  const minGapSec = durationSeconds > 0 && durationSeconds < 90 ? 6 : 14;

  const rawCandidates: Array<{ seconds: number; label: string; kind: CandidateVideoFrame['kind'] }> = [];
  const pushCandidate = (seconds: number, label: string, kind: CandidateVideoFrame['kind']) => {
    const sec = Math.max(0, Math.round(seconds));
    if (durationSeconds > 6 && sec >= durationSeconds) return;
    if (rawCandidates.some((c) => Math.abs(c.seconds - sec) < minGapSec)) return;
    const cleanLabel = String(label || '')
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 120);
    rawCandidates.push({
      seconds: sec,
      label: cleanLabel || `Video moment at ${formatSecondsToTimestamp(sec)}`,
      kind
    });
  };

  // 1. Explicit [[FRAME MM:SS | ...]] visual markers from summary
  const summaryLines = String(opts.summary || '').split('\n');
  for (let i = 0; i < summaryLines.length; i++) {
    const vm = parseVisualMarkerFromLine(summaryLines[i]);
    if (vm && vm.kind === 'frame') {
      pushCandidate(vm.seconds, vm.caption, 'summary_frame');
    }
  }

  // 2. Chapters or summary section headings ### [MM:SS] Title
  const chaptersList =
    Array.isArray(opts.chapters) && opts.chapters.length > 0
      ? opts.chapters
      : opts.summary
        ? extractSummaryChapters(opts.summary, [], durationSeconds)
        : [];
  for (let i = 0; i < chaptersList.length; i++) {
    const ch = chaptersList[i];
    if (ch && Number.isFinite(ch.startSec) && (ch.startSec > 0 || chaptersList.length === 1)) {
      if (!isSponsorOrPromoLine(ch.title || '')) {
        pushCandidate(ch.startSec, ch.title || '', 'chapter');
      }
    }
  }

  // 3. Substantive non-sponsor transcript cues evenly sampled across timeline
  const cleanTx = stripSponsorAndPromoFromText(String(opts.transcript || '')) || String(opts.transcript || '');
  const parsedTx = parseTranscriptCues(cleanTx, { skipSilence: true });
  const cues = (parsedTx?.cues || []).filter(
    (c) => c && c.text && c.text.length >= 16 && !isSponsorOrPromoLine(c.text)
  );
  if (cues.length > 0) {
    const step = Math.max(1, Math.floor(cues.length / Math.max(1, maxCandidates)));
    for (let i = 0; i < cues.length && rawCandidates.length < maxCandidates; i += step) {
      if (cues[i].startSec === 0 && cues.length > 1) continue;
      pushCandidate(cues[i].startSec, cues[i].text, 'transcript_cue');
    }
    // Backfill if skipped 0s or gaps left fewer items
    for (let i = 0; i < cues.length && rawCandidates.length < maxCandidates; i++) {
      pushCandidate(cues[i].startSec, cues[i].text, 'transcript_cue');
    }
  }

  // 4. Storyboard timeline fallback samples if transcript/chapters yielded fewer than 2 candidates
  if (rawCandidates.length === 0 && durationSeconds > 10) {
    for (const frac of [0.22, 0.5, 0.78]) {
      pushCandidate(Math.round(durationSeconds * frac), `Scene at ${Math.round(frac * 100)}%`, 'storyboard_sample');
    }
  }

  const sliced = rawCandidates.slice(0, maxCandidates).sort((a, b) => a.seconds - b.seconds);
  return sliced.map((c, idx) => ({
    id: `frame_${idx}`,
    seconds: c.seconds,
    tsStr: formatSecondsToTimestamp(c.seconds),
    label: c.label,
    kind: c.kind
  }));
}

export function buildBestFrameDecisionBody(options: {
  videoTitle?: string;
  aiTitle?: string;
  candidates?: CandidateVideoFrame[];
  heatmapPeak?: MostReplayedPoint | null;
  durationSeconds?: number;
  hasStoryboard?: boolean;
  extraCriteria?: Record<string, string | number | boolean>;
}): Record<string, any> {
  const opts = options || {};
  const candidates = Array.isArray(opts.candidates) ? opts.candidates : [];
  const rawOrigTitle = String(opts.videoTitle || '').replace(/\s+/g, ' ').trim();
  const rawAiTitle = String(opts.aiTitle || '').replace(/\s+/g, ' ').trim();
  const candidateIds = candidates.map((c) => c.id).filter(Boolean);
  const choices = Array.from(new Set([...candidateIds, NO_BEST_FRAME_CHOICE]));
  const candidateSummary = candidates
    .map((c) => `${c.id}@${c.tsStr}: ${c.label.slice(0, 72)}`)
    .join(' | ')
    .slice(0, 480);

  const mergedCriteria: Record<string, string | number | boolean> = {
    ...(opts.extraCriteria || {}),
    ai_title: rawAiTitle.slice(0, 200),
    candidate_count: candidates.length,
    candidate_frames: candidateSummary || 'none',
    duration_seconds: Math.max(0, Math.round(Number(opts.durationSeconds) || 0)),
    has_heatmap_peak: Boolean(opts.heatmapPeak),
    has_storyboard: Boolean(opts.hasStoryboard),
    heatmap_peak_ts: opts.heatmapPeak?.tsStr || '',
    original_title: rawOrigTitle.slice(0, 200)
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
      thumbnail_frame: {
        type: 'CHOICE',
        prompt: `Select the single candidate frame ID that best visually represents the video and its factual title ("${rawAiTitle || rawOrigTitle}"). Choose ${NO_BEST_FRAME_CHOICE} if there is no particular standout visual frame that uniquely represents the video (for example uniform commentary/talking-head segments), so YouTube's most replayed / most viewed heatmap segment is used instead.`,
        choices,
        criteria: normalizedCriteria
      }
    }
  };
}

export function parseBestFrameDecisionChoice(
  res: any,
  candidates: CandidateVideoFrame[] = []
): ParsedFrameDecision {
  const list = Array.isArray(candidates) ? candidates : [];
  const rawChoice =
    res?.answers?.thumbnail_frame?.choice ??
    res?.answers?.thumbnail_frame?.value ??
    res?.answers?.route?.choice ??
    res?.answers?.route?.value ??
    res?.decisions?.[0]?.answer ??
    res?.choice ??
    res?.selected ??
    '';
  const cleaned = String(rawChoice || '').trim();
  if (!cleaned || cleaned.toUpperCase() === NO_BEST_FRAME_CHOICE) {
    return {
      choice: NO_BEST_FRAME_CHOICE,
      isNoBestFrame: true,
      candidate: null
    };
  }
  const byId = list.find((c) => c.id.toLowerCase() === cleaned.toLowerCase());
  if (byId) {
    return {
      choice: byId.id,
      isNoBestFrame: false,
      candidate: byId
    };
  }
  const byTs = list.find((c) => c.tsStr === cleaned || c.tsStr === cleaned.replace(/[\[\]]/g, ''));
  if (byTs) {
    return {
      choice: byTs.id,
      isNoBestFrame: false,
      candidate: byTs
    };
  }
  return {
    choice: NO_BEST_FRAME_CHOICE,
    isNoBestFrame: true,
    candidate: null
  };
}

export function resolveRepresentativeVideoFrame(options: {
  videoId: string;
  videoTitle?: string;
  aiTitle?: string;
  decisionResult?: any;
  candidates?: CandidateVideoFrame[];
  heatmapMarkers?: unknown;
  durationSeconds?: number;
  storyboardConfig?: StoryboardConfig | null;
}): ResolvedVideoFrameSelection {
  const opts = options || ({} as any);
  const videoId = String(opts.videoId || '').trim();
  const durationSeconds = Math.max(0, Number(opts.durationSeconds) || 0);
  const candidates = Array.isArray(opts.candidates) ? opts.candidates : [];
  const heatmapPeak = opts.heatmapMarkers
    ? findMostReplayedHeatmapTimestamp(opts.heatmapMarkers, durationSeconds)
    : null;

  let seconds = 0;
  let source: ResolvedVideoFrameSelection['source'] = 'storyboard_fallback';
  let reason = '';
  let label = '';
  let heatmapScore: number | undefined = undefined;

  const parsedDecision =
    opts.decisionResult !== undefined && opts.decisionResult !== null
      ? parseBestFrameDecisionChoice(opts.decisionResult, candidates)
      : null;

  if (parsedDecision && !parsedDecision.isNoBestFrame && parsedDecision.candidate) {
    seconds = parsedDecision.candidate.seconds;
    source = 'decision_model';
    label = parsedDecision.candidate.label;
    reason = `gemini-decision-1 selected ${parsedDecision.candidate.tsStr}: ${parsedDecision.candidate.label}`;
  } else if (heatmapPeak) {
    seconds = heatmapPeak.seconds;
    source = 'most_replayed';
    heatmapScore = heatmapPeak.score;
    const matchedCue = candidates.find((c) => Math.abs(c.seconds - heatmapPeak.seconds) <= 20);
    label = matchedCue?.label || 'Most replayed segment';
    reason =
      parsedDecision?.isNoBestFrame
        ? `No single standout frame — fell back to most replayed (${heatmapPeak.tsStr})`
        : `Most replayed segment from YouTube heatmap (${heatmapPeak.tsStr})`;
  } else if (candidates.length > 0 && !(parsedDecision?.isNoBestFrame)) {
    const preferred =
      candidates.find((c) => c.kind === 'summary_frame') ||
      candidates[Math.min(candidates.length - 1, Math.floor(candidates.length / 2))] ||
      candidates[0];
    seconds = preferred.seconds;
    source = 'candidate_fallback';
    label = preferred.label;
    reason = `Representative candidate frame (${preferred.tsStr})`;
  } else if (candidates.length > 0) {
    // Explicit NO_BEST_FRAME when video has no heatmap graph -> pick middle candidate instead of 0:00
    const mid = candidates[Math.min(candidates.length - 1, Math.floor(candidates.length / 2))];
    seconds = mid.seconds;
    source = 'candidate_fallback';
    label = mid.label;
    reason = `Mid-video candidate frame (${mid.tsStr})`;
  } else {
    seconds = durationSeconds > 0 ? Math.max(2, Math.round(durationSeconds * 0.45)) : 45;
    source = 'storyboard_fallback';
    label = 'Mid-video frame';
    reason = `Mid-video storyboard frame (${formatSecondsToTimestamp(seconds)})`;
  }

  const tsStr = formatSecondsToTimestamp(seconds);
  const storyboardFrame = opts.storyboardConfig
    ? computeStoryboardFrameInfo(opts.storyboardConfig, seconds)
    : null;
  const fallbackUrl = getVideoThumbnailFallbackUrl(videoId, seconds, durationSeconds);

  return {
    seconds,
    tsStr,
    source,
    reason,
    label,
    ...(typeof heatmapScore === 'number' ? { heatmapScore } : {}),
    storyboardFrame,
    fallbackUrl
  };
}

// --- DEARROW TITLE FORMATTING & DOM DETECTION (ADAPTED FROM ajayyy/DeArrow) ---

const DEARROW_TITLE_LOWER_WORDS = new Set([
  'a', 'an', 'the', 'and', 'but', 'or', 'nor', 'for', 'yet', 'so',
  'as', 'at', 'by', 'in', 'of', 'on', 'per', 'to', 'via', 'vs', 'v'
]);

const DEARROW_ACRONYM_ALLOW_SINGLE = new Set(['A', 'I']);

export function cleanDeArrowEmojis(title: string): string {
  const raw = String(title || '');
  if (!raw.trim()) return '';
  try {
    const cleaned = raw
      .replace(/\s+(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)+(?=\s|$)/gu, ' ')
      .replace(/(?=\p{Extended_Pictographic}|☆)(?=[^🅰🆎🅱🆑🅾])\S(?:\uFE0F?\uFE0E?\p{Emoji_Modifier}?\u200D?)*/gu, '')
      .replace(/[\uFE0E\uFE0F\u200D]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.length > 0 ? cleaned : raw.trim();
  } catch {
    return raw.replace(/\s+/g, ' ').trim();
  }
}

export function cleanDeArrowUnformattedTitle(title: string): string {
  return String(title || '')
    .replace(/(^|\s)>(\S)/g, '$1$2')
    .replace(/\s+/g, ' ')
    .trim();
}

function isDeArrowStrictAcronym(word: string): boolean {
  return /^[^\p{L}]*(\S\.)+(\S)?$/u.test(word);
}

function isDeArrowCompoundAcronym(word: string): boolean {
  const core = word.replace(/^[^\p{L}\d]+|[^\p{L}\d]+$/gu, '');
  if (!core) return false;
  if (isDeArrowStrictAcronym(core)) return true;
  if (/^[A-Z]{2,5}(?:[-/][A-Z0-9]{1,5})+$/.test(core)) return true;
  if (/^[A-Z0-9]{2,5}[-/]\d+[A-Za-z]?$/.test(core)) return true;
  if (/^(?:JWST|NASA|RISC|ARM|CPU|GPU|API|SDK|LLM|RAG|TTS|FPS|DNA|RNA|CLI|HTML|CSS|JSON|SQL|USB|LED|OLED|HDMI|NVME|PCIe|GPT|HTTP|HTTPS|WiFi)$/i.test(core)) {
    return core === core.toUpperCase() || /^(?:PCIe|WiFi)$/.test(core);
  }
  return core.length >= 2 && core.length <= 4 && /^[A-Z0-9]+$/.test(core) && /[A-Z]/.test(core);
}

export function cleanDeArrowPunctuation(title: string): string {
  let trimmed = String(title || '').replace(/\s+/g, ' ').trim();
  if (!trimmed) return '';
  const words = trimmed.split(' ');
  const lastWord = words[words.length - 1] || '';
  const keepLast =
    isDeArrowStrictAcronym(lastWord) && lastWord.endsWith('.');
  if (!keepLast) {
    let qCount = 0;
    let cutIdx = trimmed.length - 1;
    while (cutIdx >= 0) {
      const ch = trimmed[cutIdx];
      if (ch === '?') {
        qCount++;
        cutIdx--;
      } else if (ch === '!' || ch === '.' || ch === ' ') {
        cutIdx--;
      } else {
        break;
      }
    }
    trimmed = trimmed.slice(0, cutIdx + 1).trim();
    if (qCount > 0 && trimmed) {
      trimmed += '?';
    }
  }
  // Clean mid-title exclamation runs (`Word! Next` -> `Word. Next` or strip excess `!!`)
  const outWords = trimmed
    .split(' ')
    .map((w, idx, arr) => {
      if (idx === arr.length - 1) return w;
      if (/!{2,}$/.test(w) || (idx < arr.length - 1 && /!$/.test(w) && !/^[-:;~—–|]$/.test(arr[idx + 1]))) {
        return w.replace(/!+$/, '.');
      }
      return w;
    })
    .filter(Boolean);
  return outWords.join(' ').replace(/\s+/g, ' ').trim();
}

export function formatDeArrowTitle(
  title: string,
  options: {
    cleanEmojis?: boolean;
    formatMode?: 'original' | 'clean' | 'sentence' | 'title';
  } = {}
): string {
  let out = String(title || '');
  if (!out.trim()) return '';
  if (options.cleanEmojis !== false) {
    out = cleanDeArrowEmojis(out);
  }
  out = cleanDeArrowUnformattedTitle(out);
  out = cleanDeArrowPunctuation(out);
  if (!out) return '';

  const mode = options.formatMode || 'clean';
  const words = out.split(' ');
  const multiAlphaWords = words.filter((w) => {
    const letters = w.replace(/[^A-Za-z]/g, '');
    return letters.length >= 3;
  });
  const allCapsWords = multiAlphaWords.filter((w) => {
    const core = w.replace(/^[^A-Za-z]+|[^A-Za-z]+$/g, '');
    return core === core.toUpperCase() && !isDeArrowCompoundAcronym(w);
  });
  const isMostlyShouting =
    multiAlphaWords.length >= 2 && allCapsWords.length / multiAlphaWords.length >= 0.5;

  if (mode === 'original' || (mode === 'clean' && !isMostlyShouting)) {
    return out;
  }

  const effectiveMode = mode === 'clean' ? 'sentence' : mode;
  const formatted = words.map((word, idx) => {
    if (DEARROW_ACRONYM_ALLOW_SINGLE.has(word)) return word;
    if (isDeArrowCompoundAcronym(word)) return word;
    const isStart = idx === 0 || /^[-:;~—–|]$/.test(words[idx - 1]) || /[:?.!]$/.test(words[idx - 1]);
    const isEnd = idx === words.length - 1;
    const lowerCore = word.toLowerCase();
    if (effectiveMode === 'title') {
      if (!isStart && !isEnd && DEARROW_TITLE_LOWER_WORDS.has(lowerCore)) {
        return lowerCore;
      }
      return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
    }
    // sentence mode
    if (isStart) {
      return word.replace(/[A-Za-z][A-Za-z']*/, (m) => m.charAt(0).toUpperCase() + m.slice(1).toLowerCase());
    }
    // Preserve intentional mixed/capitalized single words unless shouting
    if (!isMostlyShouting && /^[A-Z][a-z]/.test(word)) {
      return word;
    }
    return lowerCore;
  });

  return formatted.join(' ').replace(/\s+/g, ' ').trim();
}

export interface DeArrowDomSnapshot {
  hasCbCustomTitle: boolean;
  cbCustomTitleText: string;
  cbCustomTitleHidden: boolean;
  originalTitleText: string;
  originalTitleHidden: boolean;
  hasTitleButtonContainer: boolean;
  hasShowOriginalButton: boolean;
  hasOriginalShownClass: boolean;
  hasAutoFormatClass?: boolean;
  hasCasualClass?: boolean;
  showOriginalTitleAttr?: string;
  explicitDeArrowTitleAttr?: string;
  hasExplicitDeArrowAttr?: boolean;
  ytaisDearrowDataset?: boolean;
}

export interface DeArrowDomClassification {
  hasDeArrowTitle: boolean;
  reason:
    | 'custom_title_active'
    | 'custom_title_toggled_original'
    | 'explicit_attr'
    | 'legacy_button_marker'
    | 'thumbnail_only_empty_custom'
    | 'thumbnail_only_formatted_marker'
    | 'none';
  isShowingOriginalOverlay: boolean;
  detectedDeArrowTitle: string;
  detectedOriginalTitle: string;
}

export function classifyDeArrowDomState(snapshot: DeArrowDomSnapshot): DeArrowDomClassification {
  const norm = (s: unknown) => String(s || '').replace(/\s+/g, ' ').trim();
  const customTxt = norm(snapshot?.cbCustomTitleText);
  const origTxt = norm(snapshot?.originalTitleText);
  const explicitAttr = norm(snapshot?.explicitDeArrowTitleAttr);
  const showOrigTitleLower = norm(snapshot?.showOriginalTitleAttr).toLowerCase();
  const isShowFormattedAttr = showOrigTitleLower.includes('show formatted');

  if (explicitAttr && explicitAttr.toLowerCase() !== 'true') {
    return {
      hasDeArrowTitle: true,
      reason: 'explicit_attr',
      isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
      detectedDeArrowTitle: explicitAttr,
      detectedOriginalTitle: origTxt
    };
  }

  if (snapshot?.hasCbCustomTitle) {
    if (!snapshot.cbCustomTitleHidden && customTxt.length > 0) {
      return {
        hasDeArrowTitle: true,
        reason: 'custom_title_active',
        isShowingOriginalOverlay: false,
        detectedDeArrowTitle: customTxt,
        detectedOriginalTitle: origTxt
      };
    }

    // Real DeArrow sets `.cbCustomTitle { display: none }` in TWO distinct cases:
    // 1. User clicked "Show Original Details": `.cbCustomTitle` keeps non-empty custom text differing from original
    // 2. Thumbnail-only video (`showOriginalTitle()` in DeArrow): `.cbCustomTitle` is an EMPTY shallow clone
    if (
      customTxt.length > 0 &&
      (!origTxt || customTxt.toLowerCase() !== origTxt.toLowerCase()) &&
      !isShowFormattedAttr
    ) {
      return {
        hasDeArrowTitle: true,
        reason: 'custom_title_toggled_original',
        isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass || !snapshot.originalTitleHidden),
        detectedDeArrowTitle: customTxt,
        detectedOriginalTitle: origTxt
      };
    }

    return {
      hasDeArrowTitle: false,
      reason: 'thumbnail_only_empty_custom',
      isShowingOriginalOverlay: false,
      detectedDeArrowTitle: '',
      detectedOriginalTitle: origTxt
    };
  }

  if (snapshot?.hasTitleButtonContainer || snapshot?.hasShowOriginalButton) {
    // When no `.cbCustomTitle` is present and DeArrow left `Show Formatted` + `.cbOriginalShown`,
    // only thumbnail / auto-format placeholder was injected rather than a custom DeArrow title
    if (snapshot.hasOriginalShownClass && isShowFormattedAttr && !snapshot.hasExplicitDeArrowAttr && !snapshot.ytaisDearrowDataset) {
      return {
        hasDeArrowTitle: false,
        reason: 'thumbnail_only_formatted_marker',
        isShowingOriginalOverlay: false,
        detectedDeArrowTitle: '',
        detectedOriginalTitle: origTxt
      };
    }

    return {
      hasDeArrowTitle: true,
      reason: 'legacy_button_marker',
      isShowingOriginalOverlay: Boolean(snapshot.hasOriginalShownClass),
      detectedDeArrowTitle: origTxt,
      detectedOriginalTitle: origTxt
    };
  }

  if (snapshot?.hasExplicitDeArrowAttr || snapshot?.ytaisDearrowDataset) {
    return {
      hasDeArrowTitle: true,
      reason: 'explicit_attr',
      isShowingOriginalOverlay: Boolean(snapshot?.hasOriginalShownClass),
      detectedDeArrowTitle: explicitAttr || origTxt,
      detectedOriginalTitle: origTxt
    };
  }

  return {
    hasDeArrowTitle: false,
    reason: 'none',
    isShowingOriginalOverlay: false,
    detectedDeArrowTitle: '',
    detectedOriginalTitle: origTxt
  };
}

// --- SETTINGS EXPORT & IMPORT HELPERS ---

export const SETTINGS_EXPORT_FORMAT = 'yt-feed-summariser-settings';
export const SETTINGS_EXPORT_VERSION = 1;

export interface ExportedApiKeyEntry {
  id: string;
  name: string;
  key: string;
}

export interface ImportedSummaryDefaults {
  transcriptMode?: 'fast' | 'deep';
  fc?: boolean;
  autoFactCheck?: boolean;
  src?: boolean;
  img?: boolean;
  gen?: boolean;
  gsearch?: boolean;
  gmaps?: boolean;
  code?: boolean;
  fallback?: boolean;
  txFallback?: boolean;
  think?: '' | 'low' | 'medium' | 'high';
  mres?: '' | 'MEDIA_RESOLUTION_LOW' | 'MEDIA_RESOLUTION_MEDIUM' | 'MEDIA_RESOLUTION_HIGH';
  retries?: number;
  factModel?: string;
  imgModel?: string;
  imgAspect?: string;
}

export interface ExportableSettingsData {
  appThemeMode?: AppThemeMode;
  uiAccentColor?: string;
  uiFormatting?: UiFormattingPrefs;
  genFormatting?: GeneratedTextFormattingPrefs;
  defaultReadabilityTheme?: 'system' | 'light' | 'sepia' | 'dark';
  syncYouTubeTheme?: boolean;
  defaultSummaryModel?: string;
  defaultSummarySource?: 'video' | 'text';
  summaryPersona?: SummaryPersona;
  outputLanguage?: string;
  autoStartSummary?: boolean;
  decisionCoordinatorEnabled?: boolean;
  translateModel?: string;
  translateTargetLang?: string;
  liveFollowUpModel?: string;
  summaryDefaults?: ImportedSummaryDefaults;
  altTitleMode?: AltTitleGenerationMode;
  channelTitleRules?: Record<string, 'exempt' | 'force_ai'>;
  defaultPodcastHostCount?: number;
  defaultPodcastHosts?: PodcastHost[];
  podcastSynthesisMode?: PodcastSynthesisMode;
  defaultPodcastRate?: number;
  continueAudioOnMinimize?: boolean;
  followAlong?: boolean;
  defaultSkipSilence?: boolean;
  voiceInputEngine?: VoiceInputEngine;
  transcribeModel?: string;
  translatedTranscriptEnabled?: boolean;
  selectedTtsModel?: string;
  defaultTtsVoice?: string;
  defaultTtsRate?: number;
  defaultTtsPitch?: number;
  defaultTtsVolume?: number;
  customVoiceProfiles?: CustomVoiceProfile[];
  showHistoryBottomTab?: boolean;
  historyPageScope?: HistoryPageScope;
  historyTabVisibility?: HistoryTabVisibility;
  customModels?: string[];
}

export interface SettingsExportPayload {
  format: typeof SETTINGS_EXPORT_FORMAT;
  version: number;
  exportedAt: string;
  appVersion: string;
  includesApiKeys: boolean;
  settings: ExportableSettingsData;
  apiKeys?: ExportedApiKeyEntry[];
  lastKeyId?: string;
}

export type SettingsImportParseResult =
  | {
      ok: true;
      formatVersion: number;
      includesApiKeys: boolean;
      hasApiKeys: boolean;
      settings: ExportableSettingsData;
      appliedKeys: string[];
      apiKeys: ExportedApiKeyEntry[];
      lastKeyId: string;
    }
  | {
      ok: false;
      error: string;
    };

const FORBIDDEN_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function stripUnsafeObjectKeys(input: unknown): unknown {
  if (Array.isArray(input)) {
    return input.map((item) => stripUnsafeObjectKeys(item));
  }
  if (!input || typeof input !== 'object') {
    return input;
  }
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(input as Record<string, unknown>)) {
    if (FORBIDDEN_OBJECT_KEYS.has(key)) continue;
    out[key] = stripUnsafeObjectKeys((input as Record<string, unknown>)[key]);
  }
  return out;
}

function clampFiniteNumber(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : parseFloat(String(val ?? ''));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function normalizeExportedApiKeys(rawKeys: unknown): ExportedApiKeyEntry[] {
  if (!Array.isArray(rawKeys)) return [];
  const seenSecrets = new Set<string>();
  const seenIds = new Set<string>();
  const out: ExportedApiKeyEntry[] = [];
  for (let i = 0; i < rawKeys.length; i++) {
    const entry = rawKeys[i] as Record<string, unknown> | null | undefined;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const keySecret = typeof entry.key === 'string' ? entry.key.trim() : '';
    if (!keySecret || seenSecrets.has(keySecret)) continue;
    seenSecrets.add(keySecret);

    const rawId = typeof entry.id === 'string' ? entry.id.trim().replace(/[^a-zA-Z0-9_-]/g, '') : '';
    let id = rawId || `k_imp_${out.length + 1}`;
    while (seenIds.has(id)) {
      id = `${id}_${out.length + 1}`;
    }
    seenIds.add(id);

    const rawName = typeof entry.name === 'string' ? entry.name.trim() : '';
    out.push({
      id,
      name: rawName.slice(0, 64) || `Key ${out.length + 1}`,
      key: keySecret
    });
  }
  return out;
}

function sanitizeImportedCustomModels(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = item.trim();
    if (!clean || clean.length > 100 || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 50) break;
  }
  return out;
}

function sanitizeSummaryDefaultsObject(raw: unknown): ImportedSummaryDefaults | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;
  const out: ImportedSummaryDefaults = {};
  if ('transcriptMode' in src) {
    out.transcriptMode = src.transcriptMode === 'deep' ? 'deep' : 'fast';
  }
  const boolKeys = [
    'fc',
    'autoFactCheck',
    'src',
    'img',
    'gen',
    'gsearch',
    'gmaps',
    'code',
    'fallback',
    'txFallback'
  ] as const;
  for (const k of boolKeys) {
    if (k in src && typeof src[k] === 'boolean') {
      out[k] = src[k] as boolean;
    }
  }
  if ('think' in src) {
    const t = String(src.think || '');
    out.think = t === 'low' || t === 'medium' || t === 'high' ? t : '';
  }
  if ('mres' in src) {
    const m = String(src.mres || '');
    out.mres =
      m === 'MEDIA_RESOLUTION_LOW' || m === 'MEDIA_RESOLUTION_MEDIUM' || m === 'MEDIA_RESOLUTION_HIGH'
        ? m
        : '';
  }
  if ('retries' in src) {
    out.retries = Math.round(clampFiniteNumber(src.retries, 0, 5, 2));
  }
  if ('factModel' in src && typeof src.factModel === 'string') {
    const fm = src.factModel.trim();
    out.factModel = !fm || (FREE_FACT_CHECK_MODELS as readonly string[]).includes(fm) ? fm : '';
  }
  if ('imgModel' in src) {
    out.imgModel = FREE_IMAGE_MODELS[0];
  }
  if ('imgAspect' in src && typeof src.imgAspect === 'string') {
    const asp = src.imgAspect.trim();
    out.imgAspect = ['', '16:9', '1:1', '4:3', '9:16'].includes(asp) ? asp : '';
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeSettingsObject(
  rawSettings: Record<string, unknown>,
  options?: { partial?: boolean }
): { settings: ExportableSettingsData; appliedKeys: string[] } {
  const partial = Boolean(options?.partial);
  const src = rawSettings || {};
  const has = (k: string) => !partial || Object.prototype.hasOwnProperty.call(src, k);
  const out: ExportableSettingsData = {};
  const appliedKeys: string[] = [];
  const customModelsList = has('customModels') ? sanitizeImportedCustomModels(src.customModels) : [];

  if (has('appThemeMode')) {
    out.appThemeMode = normalizeAppThemeMode(src.appThemeMode);
    appliedKeys.push('appThemeMode');
  }
  if (has('uiAccentColor')) {
    out.uiAccentColor = normalizeAccentColorHex(src.uiAccentColor);
    appliedKeys.push('uiAccentColor');
  }
  if (has('uiFormatting')) {
    out.uiFormatting = normalizeUiFormattingPrefs(src.uiFormatting);
    appliedKeys.push('uiFormatting');
  }
  if (has('genFormatting')) {
    out.genFormatting = normalizeGeneratedTextPrefs(src.genFormatting);
    appliedKeys.push('genFormatting');
  }
  if (has('defaultReadabilityTheme')) {
    const rt = String(src.defaultReadabilityTheme || '').toLowerCase();
    out.defaultReadabilityTheme =
      rt === 'light' || rt === 'sepia' || rt === 'dark' ? rt : 'system';
    appliedKeys.push('defaultReadabilityTheme');
  }
  if (has('syncYouTubeTheme')) {
    out.syncYouTubeTheme = src.syncYouTubeTheme !== false;
    appliedKeys.push('syncYouTubeTheme');
  }

  if (has('customModels')) {
    out.customModels = customModelsList;
    appliedKeys.push('customModels');
  }
  if (has('defaultSummaryModel')) {
    const rawMod = typeof src.defaultSummaryModel === 'string' ? src.defaultSummaryModel.trim() : '';
    const isAllowedBuiltin =
      rawMod === 'Ask' || (FREE_TEXT_MODELS as readonly string[]).includes(rawMod);
    const isCustom = rawMod && customModelsList.includes(rawMod);
    out.defaultSummaryModel = isAllowedBuiltin || isCustom ? rawMod : FREE_TEXT_MODELS[0];
    appliedKeys.push('defaultSummaryModel');
  }
  if (has('defaultSummarySource')) {
    out.defaultSummarySource = src.defaultSummarySource === 'text' ? 'text' : 'video';
    appliedKeys.push('defaultSummarySource');
  }
  if (has('summaryPersona')) {
    out.summaryPersona = normalizeSummaryPersona(src.summaryPersona);
    appliedKeys.push('summaryPersona');
  }
  if (has('outputLanguage')) {
    out.outputLanguage = normalizeOutputLanguage(src.outputLanguage || 'English');
    appliedKeys.push('outputLanguage');
  }
  if (has('autoStartSummary')) {
    out.autoStartSummary = Boolean(src.autoStartSummary);
    appliedKeys.push('autoStartSummary');
  }
  if (has('decisionCoordinatorEnabled')) {
    out.decisionCoordinatorEnabled = src.decisionCoordinatorEnabled !== false;
    appliedKeys.push('decisionCoordinatorEnabled');
  }
  if (has('translateModel')) {
    const tm = typeof src.translateModel === 'string' ? src.translateModel.trim() : '';
    out.translateModel = (FREE_TRANSLATE_MODELS as readonly string[]).includes(tm)
      ? tm
      : FREE_TRANSLATE_MODELS[0];
    appliedKeys.push('translateModel');
  }
  if (has('translateTargetLang')) {
    out.translateTargetLang = normalizeOutputLanguage(src.translateTargetLang || 'Spanish');
    appliedKeys.push('translateTargetLang');
  }
  if (has('liveFollowUpModel')) {
    const lm = typeof src.liveFollowUpModel === 'string' ? src.liveFollowUpModel.trim() : '';
    out.liveFollowUpModel = (FREE_LIVE_MODELS as readonly string[]).includes(lm)
      ? lm
      : FREE_LIVE_MODELS[0];
    appliedKeys.push('liveFollowUpModel');
  }
  if (has('summaryDefaults')) {
    const sd = sanitizeSummaryDefaultsObject(src.summaryDefaults);
    if (sd) {
      out.summaryDefaults = sd;
      appliedKeys.push('summaryDefaults');
    }
  }

  if (has('altTitleMode')) {
    out.altTitleMode = normalizeAltTitleMode(src.altTitleMode);
    appliedKeys.push('altTitleMode');
  }
  if (has('channelTitleRules')) {
    out.channelTitleRules = normalizeChannelTitleRules(src.channelTitleRules);
    appliedKeys.push('channelTitleRules');
  }

  const hostCount = has('defaultPodcastHostCount')
    ? normalizePodcastHostCount(src.defaultPodcastHostCount)
    : undefined;
  if (hostCount !== undefined) {
    out.defaultPodcastHostCount = hostCount;
    appliedKeys.push('defaultPodcastHostCount');
  }
  if (has('defaultPodcastHosts')) {
    const cnt = hostCount ?? (Array.isArray(src.defaultPodcastHosts) ? normalizePodcastHostCount(src.defaultPodcastHosts.length) : 2);
    out.defaultPodcastHosts = buildDefaultPodcastHosts(cnt, src.defaultPodcastHosts as Array<Partial<PodcastHost>>);
    appliedKeys.push('defaultPodcastHosts');
  }
  if (has('podcastSynthesisMode')) {
    out.podcastSynthesisMode = normalizePodcastSynthesisMode(src.podcastSynthesisMode);
    appliedKeys.push('podcastSynthesisMode');
  }
  if (has('defaultPodcastRate')) {
    out.defaultPodcastRate = Math.round(clampFiniteNumber(src.defaultPodcastRate, 0.75, 2.0, 1.0) * 100) / 100;
    appliedKeys.push('defaultPodcastRate');
  }
  if (has('continueAudioOnMinimize')) {
    out.continueAudioOnMinimize = normalizeContinueAudioOnMinimize(src.continueAudioOnMinimize);
    appliedKeys.push('continueAudioOnMinimize');
  }

  if (has('followAlong')) {
    out.followAlong = src.followAlong !== false;
    appliedKeys.push('followAlong');
  }
  if (has('defaultSkipSilence')) {
    out.defaultSkipSilence = src.defaultSkipSilence !== false;
    appliedKeys.push('defaultSkipSilence');
  }
  if (has('voiceInputEngine')) {
    out.voiceInputEngine = normalizeVoiceInputEngine(src.voiceInputEngine);
    appliedKeys.push('voiceInputEngine');
  }
  if (has('transcribeModel')) {
    const trm = typeof src.transcribeModel === 'string' ? src.transcribeModel.trim() : '';
    out.transcribeModel = (FREE_TRANSCRIBE_MODELS as readonly string[]).includes(trm)
      ? trm
      : FREE_TRANSCRIBE_MODELS[0];
    appliedKeys.push('transcribeModel');
  }
  if (has('translatedTranscriptEnabled')) {
    out.translatedTranscriptEnabled = src.translatedTranscriptEnabled === true;
    appliedKeys.push('translatedTranscriptEnabled');
  }
  if (has('selectedTtsModel')) {
    const ttsm = typeof src.selectedTtsModel === 'string' ? src.selectedTtsModel.trim() : '';
    out.selectedTtsModel = (FREE_TTS_MODELS as readonly string[]).includes(ttsm)
      ? ttsm
      : FREE_TTS_MODELS[0];
    appliedKeys.push('selectedTtsModel');
  }
  if (has('defaultTtsVoice')) {
    const v = typeof src.defaultTtsVoice === 'string' ? src.defaultTtsVoice.trim() : '';
    out.defaultTtsVoice = v || 'ai:Kore';
    appliedKeys.push('defaultTtsVoice');
  }
  if (has('defaultTtsRate')) {
    out.defaultTtsRate = Math.round(clampFiniteNumber(src.defaultTtsRate, 0.5, 2.0, 1.0) * 100) / 100;
    appliedKeys.push('defaultTtsRate');
  }
  if (has('defaultTtsPitch')) {
    out.defaultTtsPitch = clampPitch(src.defaultTtsPitch);
    appliedKeys.push('defaultTtsPitch');
  }
  if (has('defaultTtsVolume')) {
    out.defaultTtsVolume = Math.round(clampFiniteNumber(src.defaultTtsVolume, 0, 1, 1.0) * 100) / 100;
    appliedKeys.push('defaultTtsVolume');
  }
  if (has('customVoiceProfiles')) {
    out.customVoiceProfiles = normalizeCustomVoiceProfiles(src.customVoiceProfiles);
    appliedKeys.push('customVoiceProfiles');
  }

  if (has('showHistoryBottomTab')) {
    out.showHistoryBottomTab = src.showHistoryBottomTab !== false;
    appliedKeys.push('showHistoryBottomTab');
  }
  if (has('historyPageScope')) {
    out.historyPageScope = normalizeHistoryPageScope(src.historyPageScope);
    appliedKeys.push('historyPageScope');
  }
  if (has('historyTabVisibility')) {
    out.historyTabVisibility = normalizeHistoryTabVisibility(src.historyTabVisibility);
    appliedKeys.push('historyTabVisibility');
  }

  return { settings: out, appliedKeys };
}

export function buildSettingsExportPayload(
  settingsInput: ExportableSettingsData & {
    apiKeys?: ExportedApiKeyEntry[];
    lastKeyId?: string;
  },
  options?: {
    includeApiKeys?: boolean;
    exportedAt?: string;
    appVersion?: string;
  }
): SettingsExportPayload {
  const includeKeys = Boolean(options?.includeApiKeys);
  const safeInput = (stripUnsafeObjectKeys(settingsInput || {}) || {}) as Record<string, unknown>;
  const { settings } = sanitizeSettingsObject(safeInput, { partial: false });

  const payload: SettingsExportPayload = {
    format: SETTINGS_EXPORT_FORMAT,
    version: SETTINGS_EXPORT_VERSION,
    exportedAt: options?.exportedAt || new Date().toISOString(),
    appVersion: options?.appVersion || '2.12.0',
    includesApiKeys: includeKeys,
    settings
  };

  if (includeKeys) {
    payload.apiKeys = normalizeExportedApiKeys(safeInput.apiKeys);
    const lkid = typeof safeInput.lastKeyId === 'string' ? safeInput.lastKeyId.trim() : '';
    if (lkid) {
      payload.lastKeyId = lkid;
    }
  }

  return payload;
}

export function parseSettingsImportPayload(rawInput: unknown): SettingsImportParseResult {
  let parsed: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return { ok: false, error: 'Settings import JSON is empty.' };
    }
    if (trimmed.length > 524288) {
      return { ok: false, error: 'Settings file exceeds the 512 KB size limit.' };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch (_) {
      return { ok: false, error: 'Invalid JSON syntax in imported settings file.' };
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Imported data must be a JSON object.' };
  }

  const cleanRoot = stripUnsafeObjectKeys(parsed) as Record<string, unknown>;
  if (
    typeof cleanRoot.format === 'string' &&
    cleanRoot.format !== SETTINGS_EXPORT_FORMAT
  ) {
    return {
      ok: false,
      error: `Unrecognized settings format "${cleanRoot.format}". Expected "${SETTINGS_EXPORT_FORMAT}".`
    };
  }

  const rawVersion = typeof cleanRoot.version === 'number' ? cleanRoot.version : 1;
  if (rawVersion > SETTINGS_EXPORT_VERSION) {
    return {
      ok: false,
      error: `Unsupported settings export version (${rawVersion}). Please update first.`
    };
  }

  const settingsCandidate =
    cleanRoot.settings && typeof cleanRoot.settings === 'object' && !Array.isArray(cleanRoot.settings)
      ? (cleanRoot.settings as Record<string, unknown>)
      : cleanRoot;

  const { settings, appliedKeys } = sanitizeSettingsObject(settingsCandidate, { partial: true });
  const apiKeys = Array.isArray(cleanRoot.apiKeys) ? normalizeExportedApiKeys(cleanRoot.apiKeys) : [];
  const lastKeyId = typeof cleanRoot.lastKeyId === 'string' ? cleanRoot.lastKeyId.trim() : '';

  if (appliedKeys.length === 0 && apiKeys.length === 0) {
    return {
      ok: false,
      error: 'No valid YouTube Feed Summariser settings found in imported JSON.'
    };
  }

  return {
    ok: true,
    formatVersion: rawVersion,
    includesApiKeys: Boolean(cleanRoot.includesApiKeys) || apiKeys.length > 0,
    hasApiKeys: apiKeys.length > 0,
    settings,
    appliedKeys,
    apiKeys,
    lastKeyId
  };
}

export function mergeImportedApiKeys(
  existingKeys: unknown,
  importedKeys: unknown
): ExportedApiKeyEntry[] {
  const existing = normalizeExportedApiKeys(existingKeys);
  const incoming = normalizeExportedApiKeys(importedKeys);
  if (incoming.length === 0) return existing;

  const bySecret = new Map<string, ExportedApiKeyEntry>();
  const usedIds = new Set<string>();
  const result: ExportedApiKeyEntry[] = [];

  for (const item of existing) {
    usedIds.add(item.id);
    const clone = { ...item };
    bySecret.set(clone.key, clone);
    result.push(clone);
  }

  for (const imp of incoming) {
    const matched = bySecret.get(imp.key);
    if (matched) {
      if (imp.name && !/^Key \d+$/.test(imp.name)) {
        matched.name = imp.name;
      }
      continue;
    }
    let nextId = imp.id || `k_imp_${result.length + 1}`;
    while (usedIds.has(nextId)) {
      nextId = `${nextId}_${result.length + 1}`;
    }
    usedIds.add(nextId);
    const created: ExportedApiKeyEntry = {
      id: nextId,
      name: imp.name || `Key ${result.length + 1}`,
      key: imp.key
    };
    bySecret.set(created.key, created);
    result.push(created);
  }

  return result;
}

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

// --- H-01: External URL Validation, Watch ID Sanitization & Safe Image Preview Helpers ---

export interface SafeExternalUrlOptions {
  allowRelativeWatchPath?: boolean;
  allowEmbeddedCredentials?: boolean;
}

export function sanitizeYouTubeVideoId(rawId: unknown): string | null {
  if (typeof rawId !== 'string') return null;
  const trimmed = rawId.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return null;
  return trimmed;
}

export function safeWatchUrl(
  rawId: unknown,
  options: { tSec?: number | null } = {}
): string | null {
  const validId = sanitizeYouTubeVideoId(rawId);
  if (!validId) return null;
  const base = `https://www.youtube.com/watch?v=${encodeURIComponent(validId)}`;
  if (typeof options?.tSec === 'number' && Number.isFinite(options.tSec) && options.tSec > 0) {
    return `${base}&t=${Math.floor(options.tSec)}s`;
  }
  return base;
}

export function safeExternalUrl(
  rawUrl: unknown,
  options: SafeExternalUrlOptions = {}
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
  if (trimmed.startsWith('//') || trimmed.startsWith('\\')) return null;

  if (options?.allowRelativeWatchPath === true && trimmed.startsWith('/watch?')) {
    try {
      const rel = new URL(trimmed, 'https://www.youtube.com');
      if (rel.pathname !== '/watch') return null;
      const vid = rel.searchParams.get('v');
      if (vid !== null && !sanitizeYouTubeVideoId(vid)) return null;
      return `/watch${rel.search}${rel.hash}`;
    } catch {
      return null;
    }
  }

  if (!/^https?:\/\//i.test(trimmed)) return null;

  if (!options?.allowEmbeddedCredentials) {
    const afterScheme = trimmed.replace(/^https?:\/\//i, '');
    const authority = afterScheme.split(/[/?#\\]/)[0] || '';
    if (!authority || authority.includes('@')) return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    if (!options?.allowEmbeddedCredentials && (parsed.username || parsed.password)) return null;
    if (!parsed.hostname) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function isSafeHttpUrl(
  rawUrl: unknown,
  options: SafeExternalUrlOptions = {}
): boolean {
  return safeExternalUrl(rawUrl, options) !== null;
}

export function isSafeLocalSchematicDataUri(rawUrl: unknown): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (!/^data:image\/svg\+xml;charset=utf-8,/i.test(trimmed)) return false;
  const payloadRaw = trimmed.slice('data:image/svg+xml;charset=utf-8,'.length);
  if (!payloadRaw) return false;
  try {
    const decoded = decodeURIComponent(payloadRaw).trim();
    if (!decoded.startsWith('<svg') || !decoded.endsWith('</svg>')) return false;
    if (/<\s*(?:script|foreignObject|iframe|object|embed)\b/i.test(decoded)) return false;
    if (/\bon[a-z]+\s*=/i.test(decoded)) return false;
    if (/(?:javascript:|vbscript:|data:text\/html)/i.test(decoded)) return false;
    if (/\b(?:xlink:)?href\s*=/i.test(decoded)) return false;
    return true;
  } catch {
    return false;
  }
}

export function isSafeGeneratedImageUrl(
  rawUrl: unknown,
  options: { allowSafeSvgDiagram?: boolean } = {}
): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
  if (/^data:/i.test(trimmed)) {
    if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(trimmed)) {
      return true;
    }
    if (options?.allowSafeSvgDiagram === true && isSafeLocalSchematicDataUri(trimmed)) {
      return true;
    }
    return false;
  }
  return safeExternalUrl(trimmed) !== null;
}

export function buildCommonsSearchUrl(terms: unknown): string {
  const clean = typeof terms === 'string' && terms.trim() ? terms.trim() : 'diagram';
  return `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(clean)}&title=Special:MediaSearch&type=image`;
}

export interface ResolvedCommonsVisualAsset {
  ok: boolean;
  useFallback: boolean;
  thumbUrl: string | null;
  fileUrl: string;
  searchPageUrl: string;
  artist: string;
  license: string;
}

export function resolveCommonsVisualAsset(
  rawAsset: { thumbUrl?: unknown; fileUrl?: unknown; artist?: unknown; license?: unknown } | null | undefined,
  terms?: unknown
): ResolvedCommonsVisualAsset {
  const searchPageUrl = buildCommonsSearchUrl(terms);
  const safeThumb = safeExternalUrl(rawAsset?.thumbUrl);
  if (!safeThumb) {
    return {
      ok: false,
      useFallback: true,
      thumbUrl: null,
      fileUrl: searchPageUrl,
      searchPageUrl,
      artist: '',
      license: ''
    };
  }
  const safeFile = safeExternalUrl(rawAsset?.fileUrl) || searchPageUrl;
  const artist =
    typeof rawAsset?.artist === 'string' && rawAsset.artist.trim()
      ? rawAsset.artist.trim()
      : 'Wikimedia Commons';
  const license =
    typeof rawAsset?.license === 'string' && rawAsset.license.trim()
      ? rawAsset.license.trim()
      : 'CC';
  return {
    ok: true,
    useFallback: false,
    thumbUrl: safeThumb,
    fileUrl: safeFile,
    searchPageUrl,
    artist,
    license
  };
}

export interface ImagePreviewState {
  valid: boolean;
  src: string | null;
  canOpenLightbox: boolean;
  isDataUri: boolean;
  reason: 'ok' | 'empty' | 'unsafe-url';
  caption: string;
}

export function resolveImagePreviewState(
  rawUrl: unknown,
  options: { caption?: unknown; allowSafeSvgDiagram?: boolean } = {}
): ImagePreviewState {
  const caption =
    typeof options?.caption === 'string' && options.caption.trim()
      ? options.caption.trim()
      : 'Generated illustration';
  if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
    return {
      valid: false,
      src: null,
      canOpenLightbox: false,
      isDataUri: false,
      reason: 'empty',
      caption
    };
  }
  const trimmed = rawUrl.trim();
  if (!isSafeGeneratedImageUrl(trimmed, { allowSafeSvgDiagram: Boolean(options?.allowSafeSvgDiagram) })) {
    return {
      valid: false,
      src: null,
      canOpenLightbox: false,
      isDataUri: false,
      reason: 'unsafe-url',
      caption
    };
  }
  return {
    valid: true,
    src: trimmed,
    canOpenLightbox: true,
    isDataUri: /^data:/i.test(trimmed),
    reason: 'ok',
    caption
  };
}

export function openSafeExternalWindow(
  winObj: { open?: (url: string, target?: string, features?: string) => any } | null | undefined,
  rawUrl: unknown,
  options: SafeExternalUrlOptions = {}
): { opened: boolean; url: string | null; popup: any; reason: 'ok' | 'invalid-url' | 'no-opener' } {
  const safeUrl = safeExternalUrl(rawUrl, options);
  if (!safeUrl) {
    return { opened: false, url: null, popup: null, reason: 'invalid-url' };
  }
  if (!winObj || typeof winObj.open !== 'function') {
    return { opened: false, url: safeUrl, popup: null, reason: 'no-opener' };
  }
  const popup = winObj.open(safeUrl, '_blank', 'noopener,noreferrer');
  if (popup && typeof popup === 'object') {
    try {
      popup.opener = null;
    } catch {
      // Cross-origin popup proxies may block opener assignment
    }
  }
  return { opened: true, url: safeUrl, popup: popup || null, reason: 'ok' };
}

// --- H-02: Log Redaction, Production Debug Hygiene & Safe Diagnostic Helpers ---

const SENSITIVE_OBJECT_KEYS = new Set([
  'outerhtml',
  'innerhtml',
  'htmlsnippet',
  'key',
  'apikey',
  'api_key',
  'token',
  'access_token',
  'authorization',
  'x-goog-api-key',
  'secret'
]);

export function redactSensitiveLogText(value: unknown): string {
  if (value === null || value === undefined) return '';
  let text = '';
  if (value instanceof Error) {
    text = value.message || value.name || 'Error';
  } else if (typeof value === 'string') {
    text = value;
  } else {
    try {
      text = String(value);
    } catch {
      return '[Unserializable]';
    }
  }
  if (!text) return '';
  return text
    .replace(/([?&](?:key|api_key|apikey|token|access_token|secret)=)([^&\s"'`<>)\]]+)/gi, '$1[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}\b/g, '[REDACTED_KEY]')
    .replace(
      /((?:Authorization|x-goog-api-key)\s*[:=]\s*)(?:Bearer\s+)?([^\s"',;}\]]+)/gi,
      '$1[REDACTED]'
    );
}

export function sanitizeLogArg(value: unknown, depth = 0): unknown {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactSensitiveLogText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Error) {
    const name = value.name || 'Error';
    const msg = redactSensitiveLogText(value.message || '');
    return msg ? `${name}: ${msg}` : name;
  }
  if (depth >= 3) return '[Object]';
  if (Array.isArray(value)) {
    return value.slice(0, 20).map((item) => sanitizeLogArg(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      const lowerKey = k.toLowerCase();
      if (SENSITIVE_OBJECT_KEYS.has(lowerKey)) {
        out[k] = lowerKey.includes('html') ? '[OMITTED_HTML]' : '[REDACTED]';
        continue;
      }
      out[k] = sanitizeLogArg(v, depth + 1);
    }
    return out;
  }
  return redactSensitiveLogText(value);
}

export function buildSafeAskSendTimeoutDiagnostic(options: {
  tried?: unknown;
  textareaChars?: unknown;
  sendDisabled?: unknown;
  sendAriaDisabled?: unknown;
  formFound?: unknown;
} = {}): {
  tried: string;
  textareaChars: number;
  send: { disabled: boolean | null; ariaDisabled: string | null };
  formFound: boolean;
  domDumpSuppressed: true;
} {
  const charsNum =
    typeof options?.textareaChars === 'number' && Number.isFinite(options.textareaChars)
      ? Math.max(0, Math.floor(options.textareaChars))
      : 0;
  return {
    tried: typeof options?.tried === 'string' && options.tried ? options.tried : 'none',
    textareaChars: charsNum,
    send: {
      disabled: typeof options?.sendDisabled === 'boolean' ? options.sendDisabled : null,
      ariaDisabled:
        options?.sendAriaDisabled !== undefined && options?.sendAriaDisabled !== null
          ? redactSensitiveLogText(options.sendAriaDisabled)
          : null
    },
    formFound: Boolean(options?.formFound),
    domDumpSuppressed: true
  };
}

export interface AsyncContextExpectation {
  opSeq?: number;
  genToken?: number;
  videoId?: unknown;
  mode?: unknown;
  source?: unknown;
  sourceText?: unknown;
  targetLang?: unknown;
  persona?: unknown;
  episodeId?: unknown;
}

export interface AsyncContextSnapshot extends AsyncContextExpectation {
  closed?: boolean;
  aborted?: boolean;
}

export function createPodcastEpisodeId(genToken: unknown = 0, nowMs: number = Date.now()): string {
  const seq =
    typeof genToken === 'number' && Number.isFinite(genToken)
      ? Math.max(0, Math.floor(genToken))
      : 0;
  const ts =
    typeof nowMs === 'number' && Number.isFinite(nowMs)
      ? Math.max(0, Math.floor(nowMs))
      : Date.now();
  return `pod_ep_${seq}_${ts.toString(36)}`;
}

export function isAsyncContextMatch(
  expected: AsyncContextExpectation | null | undefined,
  current: AsyncContextSnapshot | null | undefined
): boolean {
  if (!expected || !current) return false;
  if (current.closed || current.aborted) return false;
  if (expected.opSeq !== undefined && current.opSeq !== expected.opSeq) return false;
  if (expected.genToken !== undefined && current.genToken !== expected.genToken) return false;
  if (expected.videoId !== undefined && current.videoId !== expected.videoId) return false;
  if (expected.mode !== undefined && current.mode !== expected.mode) return false;
  if (expected.source !== undefined && current.source !== expected.source) return false;
  if (expected.sourceText !== undefined && current.sourceText !== expected.sourceText) return false;
  if (expected.targetLang !== undefined && current.targetLang !== expected.targetLang) return false;
  if (expected.persona !== undefined && current.persona !== expected.persona) return false;
  if (expected.episodeId !== undefined && (!current.episodeId || current.episodeId !== expected.episodeId)) {
    return false;
  }
  return true;
}

export function shouldSuppressAsyncWorkflowError(err: unknown, isOwnerCurrent: boolean): boolean {
  if (!isOwnerCurrent) return true;
  if (!err || typeof err !== 'object') return false;
  const e = err as { name?: unknown; code?: unknown; message?: unknown };
  const msg = String(e.message || '').trim();
  return (
    e.name === 'AbortError' ||
    e.code === 'ABORTED' ||
    e.code === 'ERR_CANCELED' ||
    /^(Aborted|Ask job was cancelled|Operation aborted)$/i.test(msg)
  );
}

export function canPodcastInteractionPlayOnCompletion(state: {
  closed?: boolean;
  mode?: unknown;
  isOpen?: boolean;
  continueAudioOnMinimize?: boolean;
} | null | undefined): boolean {
  if (!state || state.closed) return false;
  if (state.mode !== 'podcast') return false;
  return Boolean(state.isOpen) || Boolean(state.continueAudioOnMinimize);
}

// --- H-03 & M-02: Non-Overlapping Dialog Tiers, Overlay Priority Stack, Escape Arbitration & Incremental Rendering ---

export type DialogTierKey =
  | 'floating_window'
  | 'dock'
  | 'quick_menu'
  | 'history'
  | 'settings_modal'
  | 'lightbox'
  | 'confirm_dialog'
  | 'global_toast';

export type DialogPlatform = 'userscript' | 'simulator';

export interface DialogTierBounds {
  readonly base: number;
  readonly max: number;
}

export const DIALOG_Z_INDEX_TIERS: Readonly<Record<DialogPlatform, Readonly<Record<DialogTierKey, DialogTierBounds>>>> =
  Object.freeze({
    userscript: Object.freeze({
      floating_window: Object.freeze({ base: 2147481000, max: 2147481999 }),
      dock: Object.freeze({ base: 2147482000, max: 2147482099 }),
      quick_menu: Object.freeze({ base: 2147482100, max: 2147482199 }),
      history: Object.freeze({ base: 2147482200, max: 2147482399 }),
      settings_modal: Object.freeze({ base: 2147482400, max: 2147482599 }),
      lightbox: Object.freeze({ base: 2147482700, max: 2147482799 }),
      confirm_dialog: Object.freeze({ base: 2147482900, max: 2147482999 }),
      global_toast: Object.freeze({ base: 2147483600, max: 2147483640 })
    }),
    simulator: Object.freeze({
      floating_window: Object.freeze({ base: 30, max: 49 }),
      dock: Object.freeze({ base: 55, max: 69 }),
      quick_menu: Object.freeze({ base: 70, max: 79 }),
      history: Object.freeze({ base: 80, max: 99 }),
      settings_modal: Object.freeze({ base: 100, max: 119 }),
      lightbox: Object.freeze({ base: 120, max: 139 }),
      confirm_dialog: Object.freeze({ base: 140, max: 149 }),
      global_toast: Object.freeze({ base: 160, max: 199 })
    })
  });

export function computeTieredOverlayZIndex(
  tier: DialogTierKey | string,
  offset = 0,
  platform: DialogPlatform | string = 'userscript'
): number {
  const plat: DialogPlatform = platform === 'simulator' ? 'simulator' : 'userscript';
  const platTiers = DIALOG_Z_INDEX_TIERS[plat];
  const spec =
    Object.prototype.hasOwnProperty.call(platTiers, tier)
      ? platTiers[tier as DialogTierKey]
      : platTiers.floating_window;
  const maxOffset = Math.max(0, spec.max - spec.base);
  const safeOffset =
    typeof offset === 'number' && Number.isFinite(offset)
      ? Math.max(0, Math.min(maxOffset, Math.floor(offset)))
      : 0;
  return spec.base + safeOffset;
}

export function getOverlayTierPriority(tier: DialogTierKey | string): number {
  switch (tier) {
    case 'confirm_dialog':
      return 6;
    case 'lightbox':
      return 5;
    case 'settings_modal':
      return 4;
    case 'history':
      return 3;
    case 'quick_menu':
      return 2;
    case 'dock':
      return 1;
    default:
      return 0;
  }
}

export type OverlayAriaKind =
  | 'confirm'
  | 'confirm_dialog'
  | 'lightbox'
  | 'settings'
  | 'settings_modal'
  | 'history'
  | 'quick_menu';

export function resolveOverlayAriaAttrs(
  kind: OverlayAriaKind | string,
  platform: DialogPlatform | string = 'userscript'
): { role: 'alertdialog' | 'dialog'; ariaModal: 'true' | 'false' } {
  const plat: DialogPlatform = platform === 'simulator' ? 'simulator' : 'userscript';
  if (kind === 'confirm' || kind === 'confirm_dialog') {
    return { role: 'alertdialog', ariaModal: 'true' };
  }
  if (kind === 'lightbox') {
    return { role: 'dialog', ariaModal: 'true' };
  }
  if (kind === 'settings' || kind === 'settings_modal') {
    return { role: 'dialog', ariaModal: plat === 'simulator' ? 'true' : 'false' };
  }
  return { role: 'dialog', ariaModal: 'false' };
}

export interface OverlayStackEntryLike {
  id?: string | null;
  tier: DialogTierKey | string;
  zIndex?: number;
  seq?: number;
  connected?: boolean;
}

export function sortOverlayStackByPriority<T extends OverlayStackEntryLike>(
  entries: ReadonlyArray<T> | null | undefined
): T[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const connected = entries.filter((entry) => Boolean(entry) && entry.connected !== false);
  return connected.slice().sort((a, b) => {
    const pDiff = getOverlayTierPriority(b.tier) - getOverlayTierPriority(a.tier);
    if (pDiff !== 0) return pDiff;
    const zA = typeof a.zIndex === 'number' && Number.isFinite(a.zIndex) ? a.zIndex : 0;
    const zB = typeof b.zIndex === 'number' && Number.isFinite(b.zIndex) ? b.zIndex : 0;
    if (zB !== zA) return zB - zA;
    const sA = typeof a.seq === 'number' && Number.isFinite(a.seq) ? a.seq : 0;
    const sB = typeof b.seq === 'number' && Number.isFinite(b.seq) ? b.seq : 0;
    return sB - sA;
  });
}

export function getTopmostConnectedOverlay<T extends OverlayStackEntryLike>(
  entries: ReadonlyArray<T> | null | undefined
): T | null {
  const sorted = sortOverlayStackByPriority(entries);
  return sorted.length > 0 ? sorted[0] : null;
}

export interface EscapeDismissInput {
  defaultPrevented?: boolean;
  isComposing?: boolean;
  activeTagName?: string | null;
  inInlineTurnEdit?: boolean;
  inTranscriptSearch?: boolean;
  hasTranscriptSearchQuery?: boolean;
  inRatingNote?: boolean;
  hasOpenRatingNote?: boolean;
  openPopoverKind?: 'overflow' | 'export' | 'menu' | string | null;
  openOverlays?: ReadonlyArray<OverlayStackEntryLike> | null;
  inReadabilityMode?: boolean;
  hasActiveWindow?: boolean;
}

export type EscapeDismissAction =
  | 'ignore'
  | 'close_overlay'
  | 'close_popover'
  | 'cancel_turn_edit'
  | 'clear_transcript_search'
  | 'close_rating_note'
  | 'exit_readability'
  | 'minimize_window';

export function resolveEscapeDismissTarget(state: EscapeDismissInput | null | undefined): {
  action: EscapeDismissAction;
  reason: string;
  overlayId: string | null;
  popoverKind: string | null;
} {
  if (!state || state.defaultPrevented || state.isComposing) {
    return { action: 'ignore', reason: 'composing_or_prevented', overlayId: null, popoverKind: null };
  }
  if (String(state.activeTagName || '').trim().toLowerCase() === 'select') {
    return { action: 'ignore', reason: 'native_select_open', overlayId: null, popoverKind: null };
  }
  const topOverlay = getTopmostConnectedOverlay(state.openOverlays);
  if (topOverlay && (topOverlay.tier === 'confirm_dialog' || topOverlay.tier === 'lightbox')) {
    return {
      action: 'close_overlay',
      reason: 'blocking_overlay',
      overlayId: topOverlay.id ? String(topOverlay.id) : null,
      popoverKind: null
    };
  }
  if (state.openPopoverKind) {
    return {
      action: 'close_popover',
      reason: 'open_popover',
      overlayId: null,
      popoverKind: String(state.openPopoverKind)
    };
  }
  if (state.inInlineTurnEdit) {
    return {
      action: 'cancel_turn_edit',
      reason: 'inline_turn_edit',
      overlayId: null,
      popoverKind: null
    };
  }
  if (state.inTranscriptSearch && state.hasTranscriptSearchQuery) {
    return {
      action: 'clear_transcript_search',
      reason: 'transcript_search',
      overlayId: null,
      popoverKind: null
    };
  }
  if (state.inRatingNote || state.hasOpenRatingNote) {
    return {
      action: 'close_rating_note',
      reason: 'rating_note',
      overlayId: null,
      popoverKind: null
    };
  }
  if (topOverlay) {
    return {
      action: 'close_overlay',
      reason: 'top_overlay',
      overlayId: topOverlay.id ? String(topOverlay.id) : null,
      popoverKind: null
    };
  }
  if (state.inReadabilityMode) {
    return {
      action: 'exit_readability',
      reason: 'readability_mode',
      overlayId: null,
      popoverKind: null
    };
  }
  if (state.hasActiveWindow) {
    return {
      action: 'minimize_window',
      reason: 'active_window',
      overlayId: null,
      popoverKind: null
    };
  }
  return {
    action: 'ignore',
    reason: 'nothing_open',
    overlayId: null,
    popoverKind: null
  };
}

export function resolveFocusTrapStep(options: {
  totalFocusable: number;
  activeIndex: number;
  shiftKey?: boolean;
}): { shouldTrap: boolean; targetIndex: number } {
  const total =
    typeof options?.totalFocusable === 'number' && Number.isFinite(options.totalFocusable)
      ? Math.max(0, Math.floor(options.totalFocusable))
      : 0;
  const active =
    typeof options?.activeIndex === 'number' && Number.isFinite(options.activeIndex)
      ? Math.floor(options.activeIndex)
      : -1;
  const shiftKey = Boolean(options?.shiftKey);
  if (total <= 0) {
    return { shouldTrap: true, targetIndex: -1 };
  }
  if (active < 0 || active >= total) {
    return { shouldTrap: true, targetIndex: shiftKey ? total - 1 : 0 };
  }
  if (!shiftKey && active === total - 1) {
    return { shouldTrap: true, targetIndex: 0 };
  }
  if (shiftKey && active === 0) {
    return { shouldTrap: true, targetIndex: total - 1 };
  }
  return { shouldTrap: false, targetIndex: -1 };
}

export type RenderAllAction = 'skip_closed' | 'dock_only' | 'mount_modal' | 'update_incremental';

export function resolveRenderAllAction(state: {
  closed?: boolean;
  isOpen?: boolean;
  isMaximized?: boolean;
  hasMountedDom?: boolean;
  forceRebuild?: boolean;
} | null | undefined): RenderAllAction {
  if (!state || state.closed) return 'skip_closed';
  if (!state.isOpen && !state.isMaximized) return 'dock_only';
  if (state.forceRebuild || !state.hasMountedDom) return 'mount_modal';
  return 'update_incremental';
}

export function resolvePreserveBodyScrollTop(options: {
  prevScrollTop?: number;
  resetScroll?: boolean;
  scrollToBottom?: boolean;
} | null | undefined): number | null {
  if (options?.resetScroll) return 0;
  if (options?.scrollToBottom) return null;
  const raw = options?.prevScrollTop;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
}

// --- Execution 4C-3 (M-03, M-04 & ASYNC-OBS-02): Storage Classification, Index Reconciliation, Bounded Eviction & Migration ---

export const STORAGE_SCHEMA_VERSION = 1;
export const CACHE_MAX_BYTES = 4 * 1024 * 1024; // ~4 MiB approx serialized chars for summary/transcript cache
export const MAX_CACHE_ENTRY_BYTES = 750 * 1024; // ~750 KiB approx per-entry guard
export const MAX_PODCAST_CACHE = 40;
export const PODCAST_MAX_BYTES = 2 * 1024 * 1024; // ~2 MiB approx serialized chars for podcast cache
export const MAX_PODCAST_ENTRY_BYTES = 256 * 1024; // ~256 KiB approx per-entry guard
export const MAX_AI_MADE_CACHE = 500;
export const MAX_MODELS_CACHE_KEYS = 25;
export const STALE_WINDOW_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MODELS_CACHE_PRUNE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const MANAGED_SUMMARY_CACHE_PREFIXES = ['sum:', 'sut:', 'trn:', 'trt:'] as const;

export type StorageRetentionClass = 'A' | 'B' | 'C' | 'D' | 'E' | 'unknown';

export interface StorageNamespaceClassification {
  retentionClass: StorageRetentionClass;
  namespace: string;
  managed: boolean;
  regenerable: boolean;
  protectedByDefault: boolean;
}

const PROTECTED_CLASS_A_EXACT_KEYS = new Set([
  'keys',
  'lastKeyId',
  'gemini_api_key',
  'response_ratings',
  'channel_title_rules',
  'custom_voice_profiles',
  'podcast_default_hosts',
  'customModels',
  'chat_index',
  'draft_index',
  'yt_sim_api_keys',
  'yt_response_ratings',
  'yt_channel_title_rules',
  'yt_custom_voice_profiles',
  'yt_default_podcast_hosts',
  'yt_custom_models',
  'yt_summariser_chat_index',
  'yt_summariser_draft_index'
]);

const SETTINGS_CLASS_B_EXACT_KEYS = new Set([
  'opts',
  'autoStart',
  'lastModel',
  'lastSource',
  'summary_persona',
  'output_language',
  'app_theme_mode',
  'ui_accent_color',
  'ui_formatting_prefs',
  'gen_formatting_prefs',
  'lastReadabilityTheme',
  'sync_yt_theme',
  'alt_title_mode',
  'alt_titles_enabled',
  'podcast_host_count',
  'podcast_default_rate',
  'podcast_synthesis_mode',
  'voice_input_engine',
  'transcribe_model',
  'translated_transcript_enabled',
  'translate_model',
  'translate_target_lang',
  'tts_model',
  'live_followup_model',
  'decision_coordinator_enabled',
  'lastTtsVoice',
  'lastTtsRate',
  'lastTtsPitch',
  'lastTtsVolume',
  'continue_audio_on_minimize',
  'yt_follow_along',
  'history_tab_visibility',
  'show_history_bottom_tab',
  'history_page_scope',
  'lastWindowBounds',
  'lastHistoryBounds',
  'lastQuickMenuBounds',
  'lastSettingsBounds',
  'debug_mode',
  'ytais_storage_schema',
  'yt_summariser_storage_schema',
  'lastTtsPitch'
]);

export function classifyStorageNamespace(key: string): StorageNamespaceClassification {
  const k = String(key || '');
  if (!k) {
    return {
      retentionClass: 'unknown',
      namespace: 'empty',
      managed: false,
      regenerable: false,
      protectedByDefault: true
    };
  }
  if (
    PROTECTED_CLASS_A_EXACT_KEYS.has(k) ||
    k.startsWith('chat:') ||
    k.startsWith('draft:') ||
    k.startsWith('yt_summariser_chat_') ||
    k.startsWith('yt_summariser_draft_')
  ) {
    return {
      retentionClass: 'A',
      namespace: k.includes(':') ? k.slice(0, k.indexOf(':') + 1) : k,
      managed: true,
      regenerable: false,
      protectedByDefault: true
    };
  }
  if (SETTINGS_CLASS_B_EXACT_KEYS.has(k) || k.startsWith('yt_')) {
    if (
      k.startsWith('yt_summariser_cache_') ||
      k.startsWith('yt_summariser_pod_') ||
      k.startsWith('yt_summariser_ai_made_')
    ) {
      // handled below
    } else {
      return {
        retentionClass: 'B',
        namespace: k,
        managed: true,
        regenerable: false,
        protectedByDefault: true
      };
    }
  }
  if (k.startsWith('win:') || k === 'sync_ping' || k === 'yt_summariser_open_windows') {
    return {
      retentionClass: 'C',
      namespace: k.startsWith('win:') ? 'win:' : k,
      managed: true,
      regenerable: false,
      protectedByDefault: true
    };
  }
  if (
    k.startsWith('pod:') ||
    k === 'pod_index' ||
    k === 'pod_meta' ||
    k.startsWith('yt_summariser_pod_')
  ) {
    return {
      retentionClass: 'E',
      namespace: 'pod:',
      managed: true,
      regenerable: true,
      protectedByDefault: false
    };
  }
  if (
    MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p)) ||
    k === 'cache_index' ||
    k === 'cache_meta' ||
    k.startsWith('yt_summariser_cache_')
  ) {
    return {
      retentionClass: 'D',
      namespace: k.includes(':') ? k.slice(0, k.indexOf(':') + 1) : k,
      managed: true,
      regenerable: true,
      protectedByDefault: false
    };
  }
  if (
    k.startsWith('ai_made:') ||
    k === 'ai_made_index' ||
    k.startsWith('yt_summariser_ai_made_') ||
    k.startsWith('alt_title:') ||
    k === 'alt_title_index' ||
    k === 'models_cache'
  ) {
    return {
      retentionClass: 'D',
      namespace: k.includes(':') ? k.slice(0, k.indexOf(':') + 1) : k,
      managed: true,
      regenerable: true,
      protectedByDefault: false
    };
  }
  return {
    retentionClass: 'unknown',
    namespace: 'unknown',
    managed: false,
    regenerable: false,
    protectedByDefault: true
  };
}

/**
 * Estimates approximate serialized character payload size (NOT exact physical browser disk/quota bytes).
 */
export function estimateSerializedBytes(key: string, value: unknown): number {
  const keyLen = typeof key === 'string' ? key.length : 0;
  if (value === undefined) return keyLen;
  if (typeof value === 'string') return keyLen + value.length;
  if (typeof value === 'number' || typeof value === 'boolean') return keyLen + String(value).length;
  if (value === null) return keyLen + 4;
  try {
    const serialized = JSON.stringify(value);
    return keyLen + (typeof serialized === 'string' ? serialized.length : 16);
  } catch {
    return keyLen + 64;
  }
}

export function normalizeTimestampValue(val: unknown, fallback = 0): number {
  if (typeof val === 'number' && Number.isFinite(val) && val > 0) {
    return val;
  }
  if (val && typeof val === 'object' && !Array.isArray(val)) {
    const ts = (val as { ts?: unknown; updatedAt?: unknown }).ts ?? (val as { updatedAt?: unknown }).updatedAt;
    if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
      return ts;
    }
  }
  return typeof fallback === 'number' && Number.isFinite(fallback) && fallback >= 0 ? fallback : 0;
}

export function normalizeIndexMap(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
    out[k] = normalizeTimestampValue(v, 0);
  }
  return out;
}

export function hasPodcastUserInteractions(episode: unknown): boolean {
  if (!episode || typeof episode !== 'object') return false;
  const turns = (episode as { turns?: unknown }).turns;
  if (!Array.isArray(turns)) return false;
  return turns.some(
    (t) => Boolean(t && typeof t === 'object' && ((t as any).isUser === true || (t as any).isVoiceInput === true || (t as any).isResponse === true))
  );
}

export function classifyPodcastRetention(
  episode: unknown,
  isActiveWindow = false
): 'active_protected' | 'user_content_protected' | 'regenerable' {
  if (isActiveWindow) return 'active_protected';
  if (hasPodcastUserInteractions(episode)) return 'user_content_protected';
  return 'regenerable';
}

function computeStableLegacyPodcastHash(seed: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

export function normalizeLegacyPodcastEpisode<T extends Record<string, any>>(
  raw: unknown,
  videoId: string
): { episode: (T & { episodeId: string; updatedAt: number }) | null; migrated: boolean } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { episode: null, migrated: false };
  }
  const ep = raw as Record<string, any>;
  if (!Array.isArray(ep.turns)) {
    return { episode: null, migrated: false };
  }

  let migrated = false;
  const createdAt = normalizeTimestampValue(ep.createdAt, 0);
  const existingEpisodeId = typeof ep.episodeId === 'string' ? ep.episodeId.trim() : '';
  let episodeId = existingEpisodeId;
  if (!episodeId) {
    const firstTurnText = typeof ep.turns[0]?.text === 'string' ? ep.turns[0].text.slice(0, 64) : '';
    const seed = `${videoId || ''}|${String(ep.title || '')}|${createdAt}|${ep.turns.length}|${firstTurnText}`;
    episodeId = `pod_legacy_${computeStableLegacyPodcastHash(seed)}`;
    migrated = true;
  }

  const existingUpdatedAt = normalizeTimestampValue(ep.updatedAt, 0);
  const updatedAt = existingUpdatedAt > 0 ? existingUpdatedAt : createdAt;
  if (typeof ep.updatedAt !== 'number' || !Number.isFinite(ep.updatedAt) || ep.updatedAt < 0) {
    migrated = true;
  }

  if (!migrated) {
    return {
      episode: ep as T & { episodeId: string; updatedAt: number },
      migrated: false
    };
  }

  return {
    episode: Object.assign({}, ep, {
      episodeId,
      updatedAt
    }) as T & { episodeId: string; updatedAt: number },
    migrated: true
  };
}

export function isActiveWindowRecordForProtection(
  winMeta: unknown,
  nowMs: number = Date.now(),
  staleTtlMs: number = STALE_WINDOW_TTL_MS
): boolean {
  if (!winMeta || typeof winMeta !== 'object' || Array.isArray(winMeta)) return false;
  const meta = winMeta as { busy?: unknown; status?: unknown; hb?: unknown; created?: unknown };
  if (meta.busy === true || meta.status === 'loading') return true;
  const lastActivity = normalizeTimestampValue(meta.hb, normalizeTimestampValue(meta.created, 0));
  if (lastActivity > 0 && nowMs - lastActivity > Math.max(60000, staleTtlMs)) {
    return false;
  }
  return true;
}

export function compactOversizedCacheEntry<T extends Record<string, any>>(
  entry: T,
  maxEntryBytes: number = MAX_CACHE_ENTRY_BYTES,
  key = ''
): { entry: T; bytes: number; compacted: boolean; fits: boolean } {
  const initialBytes = estimateSerializedBytes(key, entry);
  if (initialBytes <= maxEntryBytes || !entry || typeof entry !== 'object') {
    return {
      entry,
      bytes: initialBytes,
      compacted: false,
      fits: initialBytes <= maxEntryBytes
    };
  }

  const cloned: Record<string, any> = Object.assign({}, entry);
  let compacted = false;
  if (cloned.images && typeof cloned.images === 'object' && !Array.isArray(cloned.images)) {
    const trimmedImages: Record<string, any> = {};
    let removedHeavyImage = false;
    for (const [imgKey, imgVal] of Object.entries(cloned.images)) {
      if (estimateSerializedBytes(imgKey, imgVal) <= 2048) {
        trimmedImages[imgKey] = imgVal;
      } else {
        removedHeavyImage = true;
      }
    }
    if (removedHeavyImage) {
      compacted = true;
      cloned.images = Object.keys(trimmedImages).length > 0 ? trimmedImages : null;
      const existingNotes = Array.isArray(cloned.notes) ? cloned.notes.slice() : [];
      const omitNote = 'Note: Heavy embedded images were omitted from persistent cache to stay within entry size limit.';
      if (!existingNotes.includes(omitNote)) {
        existingNotes.push(omitNote);
      }
      cloned.notes = existingNotes;
    }
  }

  const nextBytes = estimateSerializedBytes(key, cloned);
  return {
    entry: cloned as T,
    bytes: nextBytes,
    compacted,
    fits: nextBytes <= maxEntryBytes
  };
}

export interface BoundedEvictionResult {
  kept: Record<string, number>;
  keptBytesMap: Record<string, number>;
  evicted: string[];
  keptCount: number;
  keptBytes: number;
  evictedBytes: number;
  protectedRemainingCount: number;
  status: 'ok' | 'evicted' | 'all_protected';
}

export function planBoundedEviction(options: {
  index: Record<string, number>;
  entryBytes?: Record<string, number> | null;
  maxEntries: number;
  maxBytes?: number;
  protectedKeys?: Iterable<string>;
  skipKeys?: Iterable<string>;
  defaultEntryBytes?: number;
}): BoundedEvictionResult {
  const maxEntries = Math.max(1, Math.floor(options.maxEntries || 1));
  const maxBytes = typeof options.maxBytes === 'number' && options.maxBytes > 0 ? Math.floor(options.maxBytes) : 0;
  const defaultBytes = typeof options.defaultEntryBytes === 'number' && options.defaultEntryBytes > 0 ? options.defaultEntryBytes : 512;
  const protectedSet = new Set<string>(options.protectedKeys || []);
  const skipSet = new Set<string>(options.skipKeys || []);

  const kept = normalizeIndexMap(options.index);
  const keptBytesMap: Record<string, number> = {};
  let totalBytes = 0;
  for (const key of Object.keys(kept)) {
    const rawB = options.entryBytes && typeof options.entryBytes[key] === 'number' && Number.isFinite(options.entryBytes[key]) && options.entryBytes[key] > 0
      ? Math.floor(options.entryBytes[key])
      : defaultBytes;
    keptBytesMap[key] = rawB;
    totalBytes += rawB;
  }

  let remainingCount = Object.keys(kept).length;
  const needsCountTrim = remainingCount > maxEntries;
  const needsBytesTrim = maxBytes > 0 && totalBytes > maxBytes;

  if (!needsCountTrim && !needsBytesTrim) {
    return {
      kept,
      keptBytesMap,
      evicted: [],
      keptCount: remainingCount,
      keptBytes: totalBytes,
      evictedBytes: 0,
      protectedRemainingCount: Object.keys(kept).filter((k) => protectedSet.has(k)).length,
      status: 'ok'
    };
  }

  const sorted = Object.entries(kept).sort((a, b) => {
    const diff = a[1] - b[1];
    if (diff !== 0) return diff;
    return a[0].localeCompare(b[0]);
  });

  const evicted: string[] = [];
  let evictedBytes = 0;
  for (const [key] of sorted) {
    if (remainingCount <= maxEntries && (maxBytes <= 0 || totalBytes <= maxBytes)) break;
    if (protectedSet.has(key) || skipSet.has(key)) continue;
    const b = keptBytesMap[key] || 0;
    delete kept[key];
    delete keptBytesMap[key];
    totalBytes = Math.max(0, totalBytes - b);
    evictedBytes += b;
    remainingCount--;
    evicted.push(key);
  }

  const stillOverBudget = remainingCount > maxEntries || (maxBytes > 0 && totalBytes > maxBytes);
  return {
    kept,
    keptBytesMap,
    evicted,
    keptCount: remainingCount,
    keptBytes: totalBytes,
    evictedBytes,
    protectedRemainingCount: Object.keys(kept).filter((k) => protectedSet.has(k)).length,
    status: stillOverBudget ? 'all_protected' : evicted.length > 0 ? 'evicted' : 'ok'
  };
}

export function extractVideoIdFromManagedCacheKey(key: string): string {
  if (!key || typeof key !== 'string') return '';
  if (!MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => key.startsWith(p))) return '';
  const rest = key.slice(4);
  if (!rest) return '';
  const colonIdx = rest.indexOf(':');
  if (colonIdx > 0 && colonIdx < rest.length - 1) {
    return rest.slice(colonIdx + 1);
  }
  return rest;
}

export function isValidManagedCachePayload(entry: unknown): boolean {
  return Boolean(
    entry &&
      typeof entry === 'object' &&
      !Array.isArray(entry) &&
      typeof (entry as { text?: unknown }).text === 'string' &&
      ((entry as { text: string }).text).length > 0
  );
}

export function reconcileCacheIndexSnapshot(options: {
  rawIndex: unknown;
  rawEntryBytes?: unknown;
  allStorageKeys?: string[] | null;
  readValue: (key: string) => unknown;
  openWindowIds?: Iterable<string>;
  nowMs?: number;
}): {
  index: Record<string, number>;
  entryBytes: Record<string, number>;
  totalBytes: number;
  adopted: string[];
  pruned: string[];
  openProtectedCount: number;
  mutated: boolean;
} {
  const nowMs = typeof options.nowMs === 'number' && Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const prevIdx = normalizeIndexMap(options.rawIndex);
  const rawBytes = options.rawEntryBytes && typeof options.rawEntryBytes === 'object' && !Array.isArray(options.rawEntryBytes)
    ? (options.rawEntryBytes as Record<string, unknown>)
    : {};
  const openSet = new Set<string>(options.openWindowIds || []);

  const index: Record<string, number> = {};
  const entryBytes: Record<string, number> = {};
  const pruned: string[] = [];
  const adopted: string[] = [];
  let mutated = !options.rawIndex || typeof options.rawIndex !== 'object' || Array.isArray(options.rawIndex);

  for (const [k, ts] of Object.entries(prevIdx)) {
    if (!MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) {
      pruned.push(k);
      mutated = true;
      continue;
    }
    const val = options.readValue(k);
    if (!isValidManagedCachePayload(val)) {
      pruned.push(k);
      mutated = true;
      continue;
    }
    const payload = val as Record<string, unknown>;
    const resolvedTs = ts > 0 ? ts : normalizeTimestampValue(payload.ts2, normalizeTimestampValue(payload.ts, nowMs));
    if (resolvedTs !== ts) mutated = true;
    index[k] = resolvedTs;
    const prevByteVal = rawBytes[k];
    entryBytes[k] =
      typeof prevByteVal === 'number' && Number.isFinite(prevByteVal) && prevByteVal > 0
        ? Math.floor(prevByteVal)
        : estimateSerializedBytes(k, payload);
  }

  if (Array.isArray(options.allStorageKeys)) {
    for (const k of options.allStorageKeys) {
      if (!k || k in index || !MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) continue;
      const val = options.readValue(k);
      if (!isValidManagedCachePayload(val)) continue;
      const payload = val as Record<string, unknown>;
      index[k] = normalizeTimestampValue(payload.ts2, normalizeTimestampValue(payload.ts, nowMs));
      entryBytes[k] = estimateSerializedBytes(k, payload);
      adopted.push(k);
      mutated = true;
    }
  }

  let totalBytes = 0;
  let openProtectedCount = 0;
  for (const k of Object.keys(index)) {
    totalBytes += entryBytes[k] || 0;
    const vid = extractVideoIdFromManagedCacheKey(k);
    if (vid && openSet.has(vid)) {
      openProtectedCount++;
    }
  }

  return {
    index,
    entryBytes,
    totalBytes,
    adopted,
    pruned,
    openProtectedCount,
    mutated
  };
}

export function planCacheClear(options: {
  allStorageKeys: string[];
  rawIndex: unknown;
  rawEntryBytes?: unknown;
  readValue: (key: string) => unknown;
  openWindowIds: Iterable<string>;
  prevInvalidationSeq?: number;
  nowMs?: number;
}): {
  deleteCacheKeys: string[];
  preservedCacheKeys: string[];
  nextCacheIndex: Record<string, number>;
  nextCacheEntryBytes: Record<string, number>;
  deletePodKeys: string[];
  preservedPodKeys: string[];
  nextInvalidationSeq: number;
} {
  const nowMs = typeof options.nowMs === 'number' && Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
  const openSet = new Set<string>(options.openWindowIds || []);
  const prevIdx = normalizeIndexMap(options.rawIndex);
  const rawBytes = options.rawEntryBytes && typeof options.rawEntryBytes === 'object' && !Array.isArray(options.rawEntryBytes)
    ? (options.rawEntryBytes as Record<string, unknown>)
    : {};

  const candidateCacheKeys = new Set<string>();
  for (const k of options.allStorageKeys || []) {
    if (MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) candidateCacheKeys.add(k);
  }
  for (const k of Object.keys(prevIdx)) {
    if (MANAGED_SUMMARY_CACHE_PREFIXES.some((p) => k.startsWith(p))) candidateCacheKeys.add(k);
  }

  const deleteCacheKeys: string[] = [];
  const preservedCacheKeys: string[] = [];
  const nextCacheIndex: Record<string, number> = {};
  const nextCacheEntryBytes: Record<string, number> = {};

  for (const k of candidateCacheKeys) {
    const vid = extractVideoIdFromManagedCacheKey(k);
    if (vid && openSet.has(vid)) {
      const val = options.readValue(k);
      if (isValidManagedCachePayload(val)) {
        const payload = val as Record<string, unknown>;
        preservedCacheKeys.push(k);
        const existingTs = prevIdx[k] || 0;
        nextCacheIndex[k] = existingTs > 0 ? existingTs : normalizeTimestampValue(payload.ts2, normalizeTimestampValue(payload.ts, nowMs));
        const prevB = rawBytes[k];
        nextCacheEntryBytes[k] =
          typeof prevB === 'number' && Number.isFinite(prevB) && prevB > 0
            ? Math.floor(prevB)
            : estimateSerializedBytes(k, payload);
      }
    } else {
      deleteCacheKeys.push(k);
    }
  }

  const deletePodKeys: string[] = [];
  const preservedPodKeys: string[] = [];
  for (const k of options.allStorageKeys || []) {
    if (!k.startsWith('pod:')) continue;
    const vid = k.slice(4);
    const val = options.readValue(k);
    const retention = classifyPodcastRetention(val, Boolean(vid && openSet.has(vid)));
    if (retention === 'regenerable') {
      deletePodKeys.push(k);
    } else {
      preservedPodKeys.push(k);
    }
  }

  const prevSeq = typeof options.prevInvalidationSeq === 'number' && Number.isFinite(options.prevInvalidationSeq)
    ? Math.max(0, Math.floor(options.prevInvalidationSeq))
    : 0;

  return {
    deleteCacheKeys,
    preservedCacheKeys,
    nextCacheIndex,
    nextCacheEntryBytes,
    deletePodKeys,
    preservedPodKeys,
    nextInvalidationSeq: prevSeq + 1
  };
}

export function pruneModelsCacheMap(
  rawCache: unknown,
  validKeyIds: Iterable<string> | null = null,
  maxEntries: number = MAX_MODELS_CACHE_KEYS,
  nowMs: number = Date.now(),
  maxAgeMs: number = MODELS_CACHE_PRUNE_TTL_MS
): { cache: Record<string, { ts: number; ids: string[] }>; prunedCount: number } {
  const validSet = validKeyIds ? new Set<string>(validKeyIds) : null;
  const cleaned: Record<string, { ts: number; ids: string[] }> = {};
  let prunedCount = 0;

  if (rawCache && typeof rawCache === 'object' && !Array.isArray(rawCache)) {
    for (const [k, v] of Object.entries(rawCache as Record<string, unknown>)) {
      if (!k || k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      if (!v || typeof v !== 'object' || Array.isArray(v)) {
        prunedCount++;
        continue;
      }
      const ts = normalizeTimestampValue((v as { ts?: unknown }).ts, 0);
      const ids = Array.isArray((v as { ids?: unknown }).ids)
        ? (v as { ids: unknown[] }).ids.filter((id): id is string => typeof id === 'string' && id.length > 0)
        : [];
      if (ts <= 0 || (maxAgeMs > 0 && nowMs - ts > maxAgeMs)) {
        prunedCount++;
        continue;
      }
      if (validSet && validSet.size > 0 && !validSet.has(k)) {
        prunedCount++;
        continue;
      }
      cleaned[k] = { ts, ids };
    }
  }

  const safeMax = Math.max(1, Math.floor(maxEntries || MAX_MODELS_CACHE_KEYS));
  const keys = Object.keys(cleaned);
  if (keys.length > safeMax) {
    keys.sort((a, b) => {
      const diff = cleaned[a].ts - cleaned[b].ts;
      return diff !== 0 ? diff : a.localeCompare(b);
    });
    let rem = keys.length;
    for (const oldKey of keys) {
      if (rem <= safeMax) break;
      delete cleaned[oldKey];
      prunedCount++;
      rem--;
    }
  }

  return { cache: cleaned, prunedCount };
}

export function evaluateStorageMigrationState(
  rawSchema: unknown,
  targetVersion: number = STORAGE_SCHEMA_VERSION
): {
  action: 'run_fresh' | 'recover_interrupted' | 'noop_current' | 'defer_future';
  currentVersion: number;
  targetVersion: number;
} {
  if (!rawSchema || typeof rawSchema !== 'object' || Array.isArray(rawSchema)) {
    return { action: 'run_fresh', currentVersion: 0, targetVersion };
  }
  const s = rawSchema as { version?: unknown; status?: unknown };
  const ver = typeof s.version === 'number' && Number.isFinite(s.version) ? Math.floor(s.version) : 0;
  if (ver > targetVersion) {
    return { action: 'defer_future', currentVersion: ver, targetVersion };
  }
  if (s.status === 'in_progress') {
    return { action: 'recover_interrupted', currentVersion: ver, targetVersion };
  }
  if (ver === targetVersion && s.status === 'complete') {
    return { action: 'noop_current', currentVersion: ver, targetVersion };
  }
  return { action: 'run_fresh', currentVersion: ver, targetVersion };
}










