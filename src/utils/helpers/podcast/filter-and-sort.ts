import type { PodcastTurn } from './script-and-hosts';

export type PodcastTurnSortOrder = 'chronological' | 'reverse' | 'speaker' | 'topic' | 'timestamp';
export type PodcastTurnCategory = 'all' | 'hosts' | 'qa' | 'timestamped';

export interface PodcastTurnSortOption {
  value: PodcastTurnSortOrder;
  label: string;
}

export interface PodcastCategoryCountOption {
  value: PodcastTurnCategory;
  label: string;
  count: number;
}

export interface HighlightSegment {
  text: string;
  match: boolean;
}

export const PODCAST_TURN_SORT_OPTIONS: PodcastTurnSortOption[] = [
  { value: 'chronological', label: 'Chronological' },
  { value: 'reverse', label: 'Newest first' },
  { value: 'speaker', label: 'Speaker (A–Z)' },
  { value: 'topic', label: 'Topic (A–Z)' },
  { value: 'timestamp', label: 'Timestamp' }
];

export const PODCAST_TURN_CATEGORY_OPTIONS: Array<{ value: PodcastTurnCategory; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'hosts', label: 'Host Dialogue' },
  { value: 'qa', label: 'Listener Q&A' },
  { value: 'timestamped', label: 'Timestamped' }
];

export interface PodcastTopicOption {
  topic: string;
  label: string;
  count: number;
}

export interface PodcastTurnFilterOptions {
  query?: string;
  speaker?: string;
  topic?: string;
  category?: PodcastTurnCategory | string;
  sortBy?: PodcastTurnSortOrder | string;
  onlyUserQa?: boolean;
}

export interface PodcastTurnFilterMatch {
  turn: PodcastTurn;
  index: number;
  topic: string;
}

export interface PodcastTurnFilterResult {
  matches: PodcastTurnFilterMatch[];
  totalCount: number;
  matchCount: number;
  hasActiveFilter: boolean;
  hasActiveSort: boolean;
  sortBy: PodcastTurnSortOrder;
  category: PodcastTurnCategory;
}

const PODCAST_TOPIC_STOPWORDS = new Set([
  'about', 'above', 'across', 'after', 'again', 'against', 'along', 'already', 'also',
  'always', 'among', 'another', 'around', 'because', 'become', 'becomes', 'before',
  'behind', 'being', 'below', 'between', 'both', 'bring', 'built', 'cannot', 'could',
  'does', 'doing', 'done', 'down', 'during', 'each', 'early', 'either', 'else', 'even',
  'ever', 'every', 'first', 'from', 'full', 'further', 'getting', 'give', 'given',
  'going', 'good', 'great', 'happens', 'have', 'having', 'here', 'high', 'however',
  'into', 'itself', 'just', 'keep', 'kind', 'know', 'large', 'last', 'later', 'least',
  'less', 'like', 'likely', 'line', 'little', 'long', 'look', 'made', 'make', 'makes',
  'many', 'maybe', 'mean', 'means', 'might', 'more', 'most', 'much', 'must', 'name',
  'near', 'need', 'needs', 'never', 'next', 'none', 'nothing', 'often', 'once', 'only',
  'open', 'other', 'others', 'over', 'part', 'parts', 'people', 'point', 'pretty',
  'quite', 'rather', 'real', 'really', 'right', 'same', 'saying', 'says', 'second',
  'seem', 'seems', 'seen', 'several', 'should', 'show', 'shows', 'side', 'since',
  'small', 'some', 'something', 'sometimes', 'start', 'still', 'such', 'sure', 'take',
  'takes', 'talk', 'talking', 'tell', 'than', 'that', 'their', 'them', 'then', 'there',
  'these', 'they', 'thing', 'things', 'think', 'this', 'those', 'though', 'through',
  'time', 'today', 'together', 'told', 'took', 'toward', 'turn', 'turns', 'under',
  'until', 'upon', 'used', 'using', 'very', 'video', 'want', 'ways', 'well', 'were',
  'what', 'when', 'where', 'which', 'while', 'will', 'with', 'within', 'without',
  'word', 'work', 'works', 'would', 'year', 'years', 'your', 'yours'
]);

export function normalizePodcastTurnSortOrder(raw: unknown): PodcastTurnSortOrder {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'reverse' || v === 'newest') return 'reverse';
  if (v === 'speaker') return 'speaker';
  if (v === 'topic') return 'topic';
  if (v === 'timestamp' || v === 'time') return 'timestamp';
  return 'chronological';
}

export function normalizePodcastTurnCategory(raw: unknown): PodcastTurnCategory {
  const v = String(raw || '').trim().toLowerCase();
  if (v === 'hosts' || v === 'host') return 'hosts';
  if (v === 'qa' || v === 'user' || v === 'listener') return 'qa';
  if (v === 'timestamped' || v === 'timestamps' || v === 'timed') return 'timestamped';
  return 'all';
}

export function computePodcastCategoryCounts(
  turns: PodcastTurn[] | null | undefined
): PodcastCategoryCountOption[] {
  const list = Array.isArray(turns) ? turns : [];
  let hosts = 0;
  let qa = 0;
  let timestamped = 0;
  for (const turn of list) {
    if (!turn) continue;
    if (turn.isUser || turn.isResponse) qa += 1;
    else hosts += 1;
    if (typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec)) timestamped += 1;
  }
  return [
    { value: 'all', label: 'All', count: list.length },
    { value: 'hosts', label: 'Host Dialogue', count: hosts },
    { value: 'qa', label: 'Listener Q&A', count: qa },
    { value: 'timestamped', label: 'Timestamped', count: timestamped }
  ];
}

export function splitPodcastTextByQuery(text: string, query: string): HighlightSegment[] {
  const source = String(text ?? '');
  const q = String(query ?? '').trim();
  if (!source || !q) return [{ text: source, match: false }];
  const srcLower = source.toLowerCase();
  const qLower = q.toLowerCase();
  const segments: HighlightSegment[] = [];
  let cursor = 0;
  while (cursor < source.length) {
    const idx = srcLower.indexOf(qLower, cursor);
    if (idx === -1) {
      segments.push({ text: source.slice(cursor), match: false });
      break;
    }
    if (idx > cursor) {
      segments.push({ text: source.slice(cursor, idx), match: false });
    }
    segments.push({ text: source.slice(idx, idx + q.length), match: true });
    cursor = idx + q.length;
  }
  return segments.length > 0 ? segments : [{ text: source, match: false }];
}

function formatPodcastTopicLabel(key: string): string {
  const clean = String(key || '').trim();
  if (!clean) return '';
  return clean
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function tokenizePodcastTopicText(text: string): string[] {
  const matches = String(text || '').toLowerCase().match(/[a-z][a-z0-9'-]{3,}/g) || [];
  const tokens: string[] = [];
  for (const raw of matches) {
    const clean = raw.replace(/^['-]+|['-]+$/g, '');
    if (clean.length < 4) continue;
    if (PODCAST_TOPIC_STOPWORDS.has(clean)) continue;
    tokens.push(clean);
  }
  return tokens;
}

export function extractPodcastTopics(
  turns: PodcastTurn[] | null | undefined,
  maxTopics = 8
): PodcastTopicOption[] {
  const list = Array.isArray(turns) ? turns : [];
  if (list.length === 0) return [];
  const limit = Math.max(1, Math.min(20, Math.floor(maxTopics || 8)));

  const explicitCounts = new Map<string, { label: string; count: number }>();
  for (const turn of list) {
    if (!turn) continue;
    const rawTopic = String(turn.topic || '').trim();
    if (!rawTopic) continue;
    const key = rawTopic.toLowerCase();
    const prev = explicitCounts.get(key);
    if (prev) prev.count += 1;
    else explicitCounts.set(key, { label: rawTopic, count: 1 });
  }

  if (explicitCounts.size > 0) {
    return Array.from(explicitCounts.entries())
      .map(([topic, meta]) => ({ topic, label: meta.label, count: meta.count }))
      .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
      .slice(0, limit);
  }

  const docFreq = new Map<string, number>();
  const termFreq = new Map<string, number>();
  for (const turn of list) {
    if (!turn || !turn.text) continue;
    const tokens = tokenizePodcastTopicText(turn.text);
    const seen = new Set<string>();
    for (const tok of tokens) {
      termFreq.set(tok, (termFreq.get(tok) || 0) + 1);
      if (!seen.has(tok)) {
        seen.add(tok);
        docFreq.set(tok, (docFreq.get(tok) || 0) + 1);
      }
    }
  }

  const allEntries = Array.from(docFreq.entries()).map(([topic, count]) => ({
    topic,
    label: formatPodcastTopicLabel(topic),
    count,
    totalFreq: termFreq.get(topic) || count
  }));

  const multiTurn = allEntries.filter((item) => item.count >= 2);
  const pool = multiTurn.length >= 2 ? multiTurn : allEntries;
  return pool
    .sort((a, b) => b.count - a.count || b.totalFreq - a.totalFreq || b.topic.length - a.topic.length || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map(({ topic, label, count }) => ({ topic, label, count }));
}

export function resolvePodcastTurnTopic(
  turn: PodcastTurn | null | undefined,
  topicOptions: PodcastTopicOption[] = []
): string {
  if (!turn) return '';
  const explicit = String(turn.topic || '').trim();
  if (explicit) return explicit;
  const textLower = String(turn.text || '').toLowerCase();
  if (!textLower || !Array.isArray(topicOptions) || topicOptions.length === 0) return '';
  for (const opt of topicOptions) {
    if (opt?.topic && textLower.includes(opt.topic)) {
      return opt.label;
    }
  }
  return '';
}

function formatPodcastTurnTsForSort(sec: number): string {
  const total = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const rem = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  }
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function filterPodcastEpisodeTurns(
  turns: PodcastTurn[] | null | undefined,
  options: PodcastTurnFilterOptions = {}
): PodcastTurnFilterResult {
  const list = Array.isArray(turns) ? turns : [];
  const q = String(options.query || '').trim().toLowerCase();
  const speakerRaw = String(options.speaker || 'all').trim();
  const speakerLower = speakerRaw.toLowerCase();
  const topicRaw = String(options.topic || 'all').trim();
  const topicLower = topicRaw.toLowerCase();
  const category = normalizePodcastTurnCategory(options.category);
  const onlyUserQa = Boolean(options.onlyUserQa);
  const sortBy = normalizePodcastTurnSortOrder(options.sortBy);
  const hasSpeakerFilter = speakerLower !== '' && speakerLower !== 'all';
  const hasTopicFilter = topicLower !== '' && topicLower !== 'all';
  const hasCategoryFilter = category !== 'all';
  const hasActiveFilter = Boolean(q) || hasSpeakerFilter || hasTopicFilter || hasCategoryFilter || onlyUserQa;
  const hasActiveSort = sortBy !== 'chronological';

  const topicOptions = extractPodcastTopics(list);
  const matches: PodcastTurnFilterMatch[] = [];

  for (let i = 0; i < list.length; i++) {
    const turn = list[i];
    if (!turn) continue;
    const resolvedTopic = resolvePodcastTurnTopic(turn, topicOptions);
    if (onlyUserQa && !turn.isUser && !turn.isResponse) continue;
    if (category === 'hosts' && (turn.isUser || turn.isResponse)) continue;
    if (category === 'qa' && !turn.isUser && !turn.isResponse) continue;
    if (category === 'timestamped' && (typeof turn.timestampSec !== 'number' || !Number.isFinite(turn.timestampSec))) continue;
    if (hasSpeakerFilter) {
      if (speakerLower === '__user__') {
        if (!turn.isUser && !turn.isResponse) continue;
      } else if (String(turn.speaker || '').toLowerCase() !== speakerLower) {
        continue;
      }
    }
    if (hasTopicFilter) {
      const explicitLower = String(turn.topic || '').trim().toLowerCase();
      const textLower = String(turn.text || '').toLowerCase();
      const resolvedLower = resolvedTopic.toLowerCase();
      if (explicitLower !== topicLower && resolvedLower !== topicLower && !textLower.includes(topicLower)) {
        continue;
      }
    }
    if (q) {
      const tsLabel =
        typeof turn.timestampSec === 'number' && Number.isFinite(turn.timestampSec)
          ? formatPodcastTurnTsForSort(turn.timestampSec)
          : '';
      const haystack = `${turn.speaker || ''} ${turn.role || ''} ${turn.text || ''} ${resolvedTopic} ${tsLabel}`.toLowerCase();
      if (!haystack.includes(q)) continue;
    }
    matches.push({ turn, index: i, topic: resolvedTopic });
  }

  if (sortBy === 'reverse') {
    matches.sort((a, b) => b.index - a.index);
  } else if (sortBy === 'speaker') {
    matches.sort((a, b) =>
      String(a.turn.speaker || '').localeCompare(String(b.turn.speaker || '')) || a.index - b.index
    );
  } else if (sortBy === 'topic') {
    matches.sort((a, b) => {
      const ta = a.topic || '';
      const tb = b.topic || '';
      if (ta && !tb) return -1;
      if (!ta && tb) return 1;
      return ta.localeCompare(tb) || a.index - b.index;
    });
  } else if (sortBy === 'timestamp') {
    matches.sort((a, b) => {
      const hasA = typeof a.turn.timestampSec === 'number' && Number.isFinite(a.turn.timestampSec);
      const hasB = typeof b.turn.timestampSec === 'number' && Number.isFinite(b.turn.timestampSec);
      if (hasA && !hasB) return -1;
      if (!hasA && hasB) return 1;
      if (hasA && hasB && a.turn.timestampSec !== b.turn.timestampSec) {
        return a.turn.timestampSec! - b.turn.timestampSec!;
      }
      return a.index - b.index;
    });
  }

  return {
    matches,
    totalCount: list.length,
    matchCount: matches.length,
    hasActiveFilter,
    hasActiveSort,
    sortBy,
    category
  };
}
