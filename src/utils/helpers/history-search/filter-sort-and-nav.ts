import { normalizeSummaryPersona } from '../summary-personas';
import {
  HISTORY_FILTER_TAGS,
  collectNormalizedTurns,
  extractHistoryItemTags,
  normalizeHistoryFilterTags,
  normalizeHistoryModeValue,
  normalizeHistorySortOrder,
  type FilteredHistoryEntry,
  type HistoryFilterOptions,
  type HistoryMatchSource,
  type HistorySearchableItem,
  type HistorySortOptions
} from './types-and-facets';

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

export function filterHistoryItems<T extends HistorySearchableItem>(
  items: readonly T[] | null | undefined,
  options?: HistoryFilterOptions | null
): Array<FilteredHistoryEntry<T>> {
  const list = Array.isArray(items) ? items : [];
  const rawQuery = String(options?.query || '').trim().toLowerCase();
  const tokens = rawQuery ? rawQuery.split(/\s+/).filter(Boolean) : [];
  const modeFilter = String(options?.mode || 'all').trim().toLowerCase();
  const personaRaw = String(options?.persona || 'all').trim().toLowerCase();
  const personaFilter = personaRaw && personaRaw !== 'all' ? normalizeSummaryPersona(personaRaw) : 'all';
  const requiredTags = normalizeHistoryFilterTags(options?.tags);

  const out: Array<FilteredHistoryEntry<T> & { _origIdx: number }> = [];

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!item || typeof item !== 'object') continue;

    const itemMode = normalizeHistoryModeValue(item.mode);
    if (modeFilter && modeFilter !== 'all' && itemMode !== modeFilter) {
      continue;
    }

    const itemPersona = item.persona ? normalizeSummaryPersona(item.persona) : '';
    if (personaFilter !== 'all' && itemPersona !== personaFilter) {
      continue;
    }

    const tags = extractHistoryItemTags(item);
    if (requiredTags.length > 0 && !requiredTags.every((t) => tags.includes(t))) {
      continue;
    }

    if (tokens.length === 0) {
      out.push({
        item,
        tags,
        matchedIn: [],
        qaSnippet: '',
        matchScore: 0,
        _origIdx: i
      });
      continue;
    }

    const titleLower = String(item.title || '').toLowerCase();
    const channelLower = String(item.channel || '').toLowerCase();
    const contentLower = [item.text, item.summary, item.transcript]
      .filter((v) => typeof v === 'string' && v.trim())
      .join('\n')
      .toLowerCase();
    const notesText = Array.isArray(item.notes)
      ? item.notes
          .map((n: string | { text?: string }) => (typeof n === 'string' ? n : String(n?.text || '')))
          .filter(Boolean)
          .join('\n')
      : '';
    const metaLower = [item.model, item.persona, item.mode, notesText]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    const turns = collectNormalizedTurns(item);
    const qaLower = turns.map((t) => t.allVersionsText).join('\n').toLowerCase();
    const tagTextLower = tags
      .map((id) => HISTORY_FILTER_TAGS.find((d) => d.id === id)?.label || id)
      .join(' ')
      .toLowerCase();

    let allTokensMatch = true;
    const matchedSources = new Set<HistoryMatchSource>();
    let matchScore = 0;

    for (const token of tokens) {
      let tokenMatched = false;
      if (titleLower.includes(token)) {
        tokenMatched = true;
        matchedSources.add('title');
        matchScore += 60;
      }
      if (qaLower.includes(token)) {
        tokenMatched = true;
        matchedSources.add('qa');
        matchScore += 42;
      }
      if (channelLower.includes(token)) {
        tokenMatched = true;
        matchedSources.add('channel');
        matchScore += 30;
      }
      if (contentLower.includes(token)) {
        tokenMatched = true;
        matchedSources.add('content');
        matchScore += 22;
      }
      if (metaLower.includes(token) || tagTextLower.includes(token)) {
        tokenMatched = true;
        matchedSources.add('model');
        matchScore += 14;
      }
      if (!tokenMatched) {
        allTokensMatch = false;
        break;
      }
    }

    if (!allTokensMatch) {
      continue;
    }

    if (rawQuery.includes(' ')) {
      if (titleLower.includes(rawQuery)) matchScore += 35;
      else if (qaLower.includes(rawQuery)) matchScore += 25;
      else if (contentLower.includes(rawQuery)) matchScore += 15;
    }

    let qaSnippet = '';
    if (matchedSources.has('qa') && turns.length > 0) {
      const sortedTurns = turns.slice().sort((a, b) => Number(b.starred) - Number(a.starred));
      for (const turn of sortedTurns) {
        const qHit = tokens.find((tk) => turn.q.toLowerCase().includes(tk));
        if (qHit) {
          qaSnippet = buildClippedMatchSnippet(turn.q, qHit, turn.starred ? '★ Q: ' : 'Q: ');
          break;
        }
        const aHit = tokens.find((tk) => turn.allVersionsText.toLowerCase().includes(tk));
        if (aHit) {
          qaSnippet = buildClippedMatchSnippet(turn.a || turn.allVersionsText, aHit, turn.starred ? '★ A: ' : 'A: ');
          break;
        }
      }
    }

    out.push({
      item,
      tags,
      matchedIn: Array.from(matchedSources),
      qaSnippet,
      matchScore,
      _origIdx: i
    });
  }

  if (tokens.length > 0) {
    out.sort((a, b) => b.matchScore - a.matchScore || a._origIdx - b._origIdx);
  }

  return out.map(({ _origIdx: _, ...rest }) => rest);
}

export const MAX_PINNED_HISTORY_IDS = 200;

export function normalizePinnedHistoryIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of raw) {
    const clean = typeof entry === 'string' ? entry.trim() : '';
    if (!clean || clean === '__proto__' || clean === 'constructor' || clean === 'prototype') continue;
    if (!seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
      if (out.length >= MAX_PINNED_HISTORY_IDS) break;
    }
  }
  return out;
}

export function togglePinnedHistoryId(
  pinnedIds: readonly string[] | null | undefined,
  videoId: unknown
): { pinnedIds: string[]; pinned: boolean } {
  const current = normalizePinnedHistoryIds(pinnedIds);
  const id = typeof videoId === 'string' ? videoId.trim() : '';
  if (!id) return { pinnedIds: current, pinned: false };
  if (current.includes(id)) {
    return {
      pinnedIds: current.filter((x) => x !== id),
      pinned: false
    };
  }
  return {
    pinnedIds: [id, ...current].slice(0, MAX_PINNED_HISTORY_IDS),
    pinned: true
  };
}

function resolveHistoryItemTimestamp(item: HistorySearchableItem | null | undefined): number {
  if (!item || typeof item !== 'object') return 0;
  const candidates = [item.timestamp, item.ts, item.updatedAt];
  for (const cand of candidates) {
    if (typeof cand === 'number' && Number.isFinite(cand) && cand > 0) {
      return cand;
    }
  }
  return 0;
}

function resolveHistoryItemQaCount(item: HistorySearchableItem | null | undefined): number {
  if (!item || typeof item !== 'object') return 0;
  return collectNormalizedTurns(item).length;
}

export function sortHistoryEntriesWithPins<T extends HistorySearchableItem>(
  entries: readonly FilteredHistoryEntry<T>[] | null | undefined,
  pinnedIds: readonly string[] | null | undefined,
  options?: HistorySortOptions | null
): Array<FilteredHistoryEntry<T> & { pinned: boolean }> {
  const list = Array.isArray(entries) ? entries : [];
  const pinSet = new Set(normalizePinnedHistoryIds(pinnedIds));
  const pinned: Array<FilteredHistoryEntry<T> & { pinned: boolean }> = [];
  const unpinned: Array<FilteredHistoryEntry<T> & { pinned: boolean }> = [];
  for (const entry of list) {
    if (!entry || !entry.item) continue;
    const itemId = String(entry.item.id || entry.item.videoId || '').trim();
    const isPinned = Boolean(itemId && pinSet.has(itemId));
    const withPin = { ...entry, pinned: isPinned };
    if (isPinned) pinned.push(withPin);
    else unpinned.push(withPin);
  }
  const hasExplicitSort = Boolean(options && (options.sortBy !== undefined || options.sortOrder !== undefined));
  if (hasExplicitSort) {
    const sortMode = normalizeHistorySortOrder(options?.sortBy ?? options?.sortOrder);
    const hasQuery = Boolean(options?.hasQuery);
    const compareEntries = (
      a: FilteredHistoryEntry<T> & { pinned: boolean },
      b: FilteredHistoryEntry<T> & { pinned: boolean }
    ): number => {
      const tsA = resolveHistoryItemTimestamp(a.item);
      const tsB = resolveHistoryItemTimestamp(b.item);
      const titleA = String(a.item?.title || '');
      const titleB = String(b.item?.title || '');
      const titleCmp = titleA.localeCompare(titleB, undefined, { sensitivity: 'base' });
      if (sortMode === 'oldest') {
        return tsA - tsB || titleCmp;
      }
      if (sortMode === 'title_asc') {
        return titleCmp || tsB - tsA;
      }
      if (sortMode === 'most_qa') {
        const qaDiff = resolveHistoryItemQaCount(b.item) - resolveHistoryItemQaCount(a.item);
        return qaDiff || b.matchScore - a.matchScore || tsB - tsA || titleCmp;
      }
      if (hasQuery) {
        return b.matchScore - a.matchScore || tsB - tsA || titleCmp;
      }
      return tsB - tsA || titleCmp;
    };
    pinned.sort(compareEntries);
    unpinned.sort(compareEntries);
  }
  return [...pinned, ...unpinned];
}

export function resolveHistoryBulkTargets<T extends HistorySearchableItem>(
  items: readonly T[] | null | undefined,
  selectedIds: readonly string[] | null | undefined
): { targets: T[]; mode: 'selected' | 'all_filtered'; selectedCount: number } {
  const list = Array.isArray(items) ? items : [];
  const selectedSet = new Set(normalizePinnedHistoryIds(selectedIds));
  if (selectedSet.size === 0) {
    return { targets: list.slice(), mode: 'all_filtered', selectedCount: 0 };
  }
  const selectedItems = list.filter((item) => {
    const itemId = String(item?.id || item?.videoId || '').trim();
    return Boolean(itemId && selectedSet.has(itemId));
  });
  if (selectedItems.length > 0) {
    return {
      targets: selectedItems,
      mode: 'selected',
      selectedCount: selectedItems.length
    };
  }
  return { targets: list.slice(), mode: 'all_filtered', selectedCount: 0 };
}

export interface HistoryKeyboardNavEventLike {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  defaultPrevented?: boolean;
  targetTagName?: string;
  targetInputType?: string;
  isGripOrResizeTarget?: boolean;
}

export type HistoryKeyboardNavAction =
  | { action: 'move'; delta: number }
  | { action: 'activate' }
  | { action: 'none' };

export function stepHistorySelectionIndex(
  currentIndex: number,
  itemCount: number,
  delta: number
): number {
  const count = Math.max(0, Math.floor(Number(itemCount) || 0));
  if (count <= 0) return -1;
  const step = Math.trunc(Number(delta) || 0);
  const cur = Number.isFinite(currentIndex) ? Math.trunc(currentIndex) : -1;
  if (step === 0) {
    return cur >= 0 && cur < count ? cur : 0;
  }
  if (cur < 0 || cur >= count) {
    return step > 0 ? 0 : count - 1;
  }
  return (((cur + step) % count) + count) % count;
}

export function resolveHistoryKeyboardNavAction(
  ev: HistoryKeyboardNavEventLike | null | undefined
): HistoryKeyboardNavAction {
  if (
    !ev ||
    ev.defaultPrevented ||
    ev.isComposing ||
    ev.ctrlKey ||
    ev.metaKey ||
    ev.altKey ||
    ev.isGripOrResizeTarget
  ) {
    return { action: 'none' };
  }
  const key = String(ev.key || '');
  const tag = String(ev.targetTagName || '').toLowerCase();
  const inputType = String(ev.targetInputType || '').toLowerCase();

  if (tag === 'select') {
    return { action: 'none' };
  }
  if (key === 'ArrowDown') {
    return { action: 'move', delta: 1 };
  }
  if (key === 'ArrowUp') {
    return { action: 'move', delta: -1 };
  }
  if (key === 'Enter') {
    if (tag === 'button' || tag === 'a') return { action: 'none' };
    if (tag === 'input' && inputType === 'checkbox') return { action: 'none' };
    return { action: 'activate' };
  }
  return { action: 'none' };
}

export function formatHistorySearchCountBadge(opts: {
  isFiltering?: boolean;
  filteredCount?: number;
  totalCount?: number;
}): string {
  const filtered = Math.max(0, Math.floor(Number(opts?.filteredCount) || 0));
  const total = Math.max(filtered, Math.floor(Number(opts?.totalCount) || 0));
  if (!opts?.isFiltering) {
    return `${total} saved`;
  }
  if (filtered === 0) {
    return '0 matches';
  }
  return `${filtered} of ${total}`;
}

