export interface SearchableFeedVideo {
  id: string;
  title: string;
  originalTitle?: string;
  dearrowTitle?: string;
  aiTitle?: string;
  channel: string;
  badge: string;
  views?: string;
  duration?: string;
  durationSeconds?: number;
  isMusic?: boolean;
  isAiGenerated?: boolean;
  heatmapMarkers?: Array<{ startMs: number; durationMs: number; intensityScore: number }>;
}

export type FeedSortOption =
  | 'default'
  | 'views_desc'
  | 'duration_desc'
  | 'duration_asc'
  | 'title_asc'
  | 'channel_asc';

export type FeedTypeFilter =
  | 'all'
  | 'dearrow'
  | 'ai_generated'
  | 'music'
  | 'has_heatmap'
  | 'clickbait';

export interface FeedSearchPrefs {
  query: string;
  sortBy: FeedSortOption;
  topic: string;
  typeFilter: FeedTypeFilter;
}

export const FEED_SEARCH_PREFS_STORAGE_KEY = 'yt_sim_feed_search_prefs_v1';

export const DEFAULT_FEED_SEARCH_PREFS: FeedSearchPrefs = Object.freeze({
  query: '',
  sortBy: 'default',
  topic: 'all',
  typeFilter: 'all'
});

const VALID_SORT_OPTIONS = new Set<FeedSortOption>([
  'default',
  'views_desc',
  'duration_desc',
  'duration_asc',
  'title_asc',
  'channel_asc'
]);

const VALID_TYPE_FILTERS = new Set<FeedTypeFilter>([
  'all',
  'dearrow',
  'ai_generated',
  'music',
  'has_heatmap',
  'clickbait'
]);

export function normalizeFeedSortOption(raw: unknown): FeedSortOption {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return VALID_SORT_OPTIONS.has(val as FeedSortOption) ? (val as FeedSortOption) : 'default';
}

export function normalizeFeedTypeFilter(raw: unknown): FeedTypeFilter {
  const val = typeof raw === 'string' ? raw.trim() : '';
  return VALID_TYPE_FILTERS.has(val as FeedTypeFilter) ? (val as FeedTypeFilter) : 'all';
}

export function normalizeFeedSearchPrefs(raw: unknown): FeedSearchPrefs {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_FEED_SEARCH_PREFS };
  }
  const obj = raw as Record<string, unknown>;
  const query = typeof obj.query === 'string' ? obj.query.slice(0, 200) : '';
  const topicRaw = typeof obj.topic === 'string' ? obj.topic.trim() : '';
  return {
    query,
    sortBy: normalizeFeedSortOption(obj.sortBy),
    topic: topicRaw || 'all',
    typeFilter: normalizeFeedTypeFilter(obj.typeFilter)
  };
}

export function hasActiveFeedSearchPrefs(prefs: FeedSearchPrefs): boolean {
  return Boolean(
    prefs.query.trim().length > 0 ||
      prefs.sortBy !== 'default' ||
      (prefs.topic && prefs.topic !== 'all') ||
      prefs.typeFilter !== 'all'
  );
}

export function normalizeFeedSearchTerms(query: string): string[] {
  const normalized = String(query ?? '').trim().toLowerCase();
  if (!normalized) return [];
  return normalized.split(/\s+/).filter(Boolean);
}

export function buildSearchableVideoText(video: SearchableFeedVideo): string {
  return [
    video.title,
    video.originalTitle,
    video.dearrowTitle,
    video.aiTitle,
    video.channel,
    video.badge
  ]
    .filter((value): value is string => typeof value === 'string' && value.trim().length > 0)
    .join(' ')
    .toLowerCase();
}

export function parseViewsCount(viewsText?: string): number {
  if (!viewsText || typeof viewsText !== 'string') return 0;
  const match = /([\d,.]+)\s*([KMB])?\b/i.exec(viewsText);
  if (!match) return 0;
  const num = parseFloat(match[1].replace(/,/g, ''));
  if (!Number.isFinite(num) || num < 0) return 0;
  const suffix = (match[2] || '').toUpperCase();
  if (suffix === 'B') return Math.round(num * 1_000_000_000);
  if (suffix === 'M') return Math.round(num * 1_000_000);
  if (suffix === 'K') return Math.round(num * 1_000);
  return Math.round(num);
}

export function parseDurationSecondsFallback(video: SearchableFeedVideo): number {
  if (typeof video.durationSeconds === 'number' && Number.isFinite(video.durationSeconds) && video.durationSeconds >= 0) {
    return video.durationSeconds;
  }
  if (typeof video.duration !== 'string') return 0;
  const parts = video.duration.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function looksClickbaitTitle(title: string): boolean {
  const s = String(title || '');
  if (!s) return false;
  if (/!{2,}|\?!|!\?/.test(s)) return true;
  const capsWords = s.match(/\b[A-Z]{4,}\b/g) || [];
  if (capsWords.length >= 2) return true;
  return /[\u{1F300}-\u{1FAFF}]/u.test(s);
}

export function collectFeedTopics(videos: SearchableFeedVideo[]): string[] {
  const seen = new Set<string>();
  const topics: string[] = [];
  for (const video of videos) {
    const badge = (video.badge || '').trim();
    if (!badge || seen.has(badge)) continue;
    seen.add(badge);
    topics.push(badge);
  }
  return topics.sort((a, b) => a.localeCompare(b));
}

export function matchesFeedTypeFilter(video: SearchableFeedVideo, filter: FeedTypeFilter): boolean {
  switch (filter) {
    case 'dearrow':
      return Boolean(video.dearrowTitle && video.dearrowTitle.trim().length > 0);
    case 'ai_generated':
      return Boolean(video.isAiGenerated);
    case 'music':
      return Boolean(video.isMusic);
    case 'has_heatmap':
      return Boolean(Array.isArray(video.heatmapMarkers) && video.heatmapMarkers.length > 0);
    case 'clickbait':
      return looksClickbaitTitle(video.originalTitle || video.title);
    case 'all':
    default:
      return true;
  }
}

export function filterMockVideos<T extends SearchableFeedVideo>(videos: T[], query: string): T[] {
  if (!Array.isArray(videos) || videos.length === 0) return [];
  const terms = normalizeFeedSearchTerms(query);
  if (terms.length === 0) return videos;

  return videos.filter((video) => {
    const haystack = buildSearchableVideoText(video);
    return terms.every((term) => haystack.includes(term));
  });
}

export function filterAndSortMockVideos<T extends SearchableFeedVideo>(
  videos: T[],
  prefs: Partial<FeedSearchPrefs>
): T[] {
  if (!Array.isArray(videos) || videos.length === 0) return [];
  const norm = normalizeFeedSearchPrefs(prefs);
  const terms = normalizeFeedSearchTerms(norm.query);

  const filtered = videos.filter((video) => {
    if (norm.topic !== 'all' && (video.badge || '').trim() !== norm.topic) {
      return false;
    }
    if (!matchesFeedTypeFilter(video, norm.typeFilter)) {
      return false;
    }
    if (terms.length > 0) {
      const haystack = buildSearchableVideoText(video);
      if (!terms.every((term) => haystack.includes(term))) {
        return false;
      }
    }
    return true;
  });

  if (norm.sortBy === 'default') return filtered;

  return [...filtered].sort((a, b) => {
    switch (norm.sortBy) {
      case 'views_desc':
        return parseViewsCount(b.views) - parseViewsCount(a.views) || a.id.localeCompare(b.id);
      case 'duration_desc':
        return parseDurationSecondsFallback(b) - parseDurationSecondsFallback(a) || a.id.localeCompare(b.id);
      case 'duration_asc':
        return parseDurationSecondsFallback(a) - parseDurationSecondsFallback(b) || a.id.localeCompare(b.id);
      case 'title_asc':
        return (a.originalTitle || a.title).localeCompare(b.originalTitle || b.title);
      case 'channel_asc':
        return a.channel.localeCompare(b.channel) || (a.originalTitle || a.title).localeCompare(b.originalTitle || b.title);
      default:
        return 0;
    }
  });
}
