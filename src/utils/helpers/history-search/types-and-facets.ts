import { normalizeFollowUpTurn } from '../followup-versions';
import { normalizeSummaryPersona, type SummaryPersona } from '../summary-personas';

export type HistoryTagId = 'starred' | 'has_qa' | 'fact_checked' | 'has_visuals';
export type HistoryModeFilter = 'all' | 'summary' | 'transcript' | 'podcast';
export type HistorySortOrder = 'newest' | 'oldest' | 'title_asc' | 'most_qa';
export type HistoryMatchSource = 'title' | 'channel' | 'content' | 'qa' | 'model';

export interface HistoryFilterTagDef {
  id: HistoryTagId;
  label: string;
  shortLabel: string;
}

export interface HistorySortOptionDef {
  id: HistorySortOrder;
  label: string;
  shortLabel: string;
}

export const HISTORY_FILTER_TAGS: readonly HistoryFilterTagDef[] = [
  { id: 'starred', label: '★ Starred', shortLabel: 'Starred' },
  { id: 'has_qa', label: 'Has Q&A', shortLabel: 'Q&A' },
  { id: 'fact_checked', label: 'Fact-Checked', shortLabel: 'Fact-Checked' },
  { id: 'has_visuals', label: 'Visuals', shortLabel: 'Visuals' }
] as const;

export const HISTORY_SORT_OPTIONS: readonly HistorySortOptionDef[] = [
  { id: 'newest', label: 'Sort: Newest', shortLabel: 'Newest' },
  { id: 'oldest', label: 'Sort: Oldest', shortLabel: 'Oldest' },
  { id: 'title_asc', label: 'Sort: Title A–Z', shortLabel: 'Title A–Z' },
  { id: 'most_qa', label: 'Sort: Most Q&A', shortLabel: 'Most Q&A' }
] as const;

export interface HistorySearchableTurn {
  q?: string;
  a?: string;
  question?: string;
  answer?: string;
  starred?: boolean;
  model?: string;
  versions?: Array<{ question?: string; answer?: string; q?: string; a?: string }>;
  activeVersionIndex?: number;
}

export interface HistorySearchableItem {
  id?: string;
  videoId?: string;
  title?: string;
  channel?: string;
  mode?: string;
  model?: string;
  persona?: string;
  summary?: string;
  text?: string;
  transcript?: string;
  turns?: HistorySearchableTurn[];
  notes?: Array<string | { text?: string }>;
  images?: Record<string, unknown> | null;
  fact?: { text?: string } | null;
  factCheck?: { summary?: string; claims?: unknown[] } | null;
  hasFactCheck?: boolean;
  hasVisuals?: boolean;
  hasStarred?: boolean;
  hasQa?: boolean;
  tags?: unknown[];
  timestamp?: number;
  ts?: number;
  updatedAt?: number;
}

export interface HistoryFilterOptions {
  query?: string;
  mode?: HistoryModeFilter | string;
  persona?: SummaryPersona | 'all' | string;
  tags?: HistoryTagId[];
  sortBy?: HistorySortOrder | string;
}

export interface HistorySortOptions {
  sortBy?: HistorySortOrder | string;
  sortOrder?: HistorySortOrder | string;
  hasQuery?: boolean;
}

export interface HistoryFacetCounts {
  total: number;
  modes: Record<HistoryModeFilter, number>;
  tags: Record<HistoryTagId, number>;
  personas: Record<string, number>;
}

export interface FilteredHistoryEntry<T extends HistorySearchableItem = HistorySearchableItem> {
  item: T;
  tags: HistoryTagId[];
  matchedIn: HistoryMatchSource[];
  qaSnippet: string;
  matchScore: number;
}

const VALID_TAG_IDS: readonly HistoryTagId[] = ['starred', 'has_qa', 'fact_checked', 'has_visuals'];
const VISUAL_MARKER_RE = /\[\[(?:FRAME|IMG|GEN|IMAGE)\s+/i;

export function normalizeHistorySortOrder(rawSort: unknown): HistorySortOrder {
  const clean = String(rawSort || '').trim().toLowerCase();
  if (clean === 'oldest') return 'oldest';
  if (clean === 'title_asc' || clean === 'title') return 'title_asc';
  if (clean === 'most_qa' || clean === 'qa') return 'most_qa';
  return 'newest';
}

export function normalizeHistoryModeValue(rawMode: unknown): 'summary' | 'transcript' | 'podcast' {
  const clean = String(rawMode || '').trim().toLowerCase();
  if (clean === 'transcript') return 'transcript';
  if (clean === 'podcast') return 'podcast';
  return 'summary';
}

export function normalizeHistoryFilterTags(rawTags: unknown): HistoryTagId[] {
  if (!Array.isArray(rawTags)) return [];
  const out: HistoryTagId[] = [];
  for (const raw of rawTags) {
    const clean = String(raw || '').trim().toLowerCase() as HistoryTagId;
    if ((VALID_TAG_IDS as readonly string[]).includes(clean) && !out.includes(clean)) {
      out.push(clean);
    }
  }
  return out;
}

function collectNormalizedTurns(item: HistorySearchableItem) {
  const rawTurns = Array.isArray(item?.turns) ? item.turns : [];
  const out: Array<{
    q: string;
    a: string;
    allVersionsText: string;
    starred: boolean;
  }> = [];

  for (const raw of rawTurns) {
    if (!raw || typeof raw !== 'object') continue;
    const norm = normalizeFollowUpTurn(raw as any);
    const active = norm.versions[norm.activeVersionIndex];
    const q = String(active?.question || norm.q || '').trim();
    const a = String(active?.answer || norm.a || '').trim();
    const versionPieces: string[] = [];
    if (q) versionPieces.push(q);
    if (a) versionPieces.push(a);
    for (const v of norm.versions) {
      if (v?.question && v.question !== q) versionPieces.push(v.question);
      if (v?.answer && v.answer !== a) versionPieces.push(v.answer);
    }
    const starred = norm.starred === true || (raw as HistorySearchableTurn).starred === true;
    if (q || a || versionPieces.length > 0 || starred) {
      out.push({
        q,
        a,
        allVersionsText: versionPieces.join('\n'),
        starred
      });
    }
  }
  return out;
}

export function extractHistoryItemTags(item: HistorySearchableItem | null | undefined): HistoryTagId[] {
  if (!item || typeof item !== 'object') return [];
  const tagSet = new Set<HistoryTagId>();

  if (Array.isArray(item.tags)) {
    for (const t of normalizeHistoryFilterTags(item.tags)) {
      tagSet.add(t);
    }
  }

  const turns = collectNormalizedTurns(item);
  if (turns.length > 0 || item.hasQa === true) {
    tagSet.add('has_qa');
  }
  if (turns.some((t) => t.starred) || item.hasStarred === true) {
    tagSet.add('starred');
  }

  const fact = item.fact && typeof item.fact === 'object' ? item.fact : null;
  const fc = item.factCheck && typeof item.factCheck === 'object' ? item.factCheck : null;
  if (
    item.hasFactCheck === true ||
    Boolean(fact?.text && String(fact.text).trim()) ||
    Boolean(fc?.summary && String(fc.summary).trim()) ||
    (Array.isArray(fc?.claims) && fc.claims.length > 0)
  ) {
    tagSet.add('fact_checked');
  }

  const bodyText = String(item.text ?? item.summary ?? '');
  const hasImagesMap = Boolean(
    item.images && typeof item.images === 'object' && Object.keys(item.images).length > 0
  );
  if (item.hasVisuals === true || hasImagesMap || VISUAL_MARKER_RE.test(bodyText)) {
    tagSet.add('has_visuals');
  }

  return VALID_TAG_IDS.filter((id) => tagSet.has(id));
}

export function computeHistoryFacetCounts(
  items: readonly HistorySearchableItem[] | null | undefined
): HistoryFacetCounts {
  const list = Array.isArray(items) ? items : [];
  const counts: HistoryFacetCounts = {
    total: list.length,
    modes: {
      all: list.length,
      summary: 0,
      transcript: 0,
      podcast: 0
    },
    tags: {
      starred: 0,
      has_qa: 0,
      fact_checked: 0,
      has_visuals: 0
    },
    personas: {}
  };

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const mode = normalizeHistoryModeValue(item.mode);
    counts.modes[mode] = (counts.modes[mode] || 0) + 1;

    const personaKey = item.persona ? normalizeSummaryPersona(item.persona) : '';
    if (personaKey) {
      counts.personas[personaKey] = (counts.personas[personaKey] || 0) + 1;
    }

    const tags = extractHistoryItemTags(item);
    for (const tag of tags) {
      counts.tags[tag] = (counts.tags[tag] || 0) + 1;
    }
  }

  return counts;
}

function buildClippedMatchSnippet(rawText: string, token: string, prefix = ''): string {
  const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  const idx = token ? clean.toLowerCase().indexOf(token) : 0;
  if (idx <= 24) {
    const clipped = clean.length > 96 ? `${clean.slice(0, 95).trimEnd()}…` : clean;
    return `${prefix}${clipped}`;
  }
  const start = Math.max(0, idx - 24);
  const end = Math.min(clean.length, start + 94);
  return `${prefix}${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`;
}

export function hasActiveHistoryFilters(options?: HistoryFilterOptions | null): boolean {
  if (!options || typeof options !== 'object') return false;
  if (String(options.query || '').trim().length > 0) return true;
  const mode = String(options.mode || 'all').trim().toLowerCase();
  if (mode && mode !== 'all') return true;
  const persona = String(options.persona || 'all').trim().toLowerCase();
  if (persona && persona !== 'all') return true;
  if (normalizeHistoryFilterTags(options.tags).length > 0) return true;
  if (options.sortBy && normalizeHistorySortOrder(options.sortBy) !== 'newest') return true;
  return false;
}
export { collectNormalizedTurns };
