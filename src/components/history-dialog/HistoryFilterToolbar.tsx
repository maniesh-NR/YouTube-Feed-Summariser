import { For, Show, type Component } from 'solid-js';
import { Search, Trash2, X } from 'lucide-solid';
import {
  HISTORY_FILTER_TAGS,
  HISTORY_SORT_OPTIONS,
  SUMMARY_PERSONA_PRESETS,
  formatHistorySearchCountBadge,
  normalizeHistorySortOrder,
  type HistoryFacetCounts,
  type HistoryModeFilter,
  type HistorySortOrder,
  type HistoryTagId
} from '../../utils/userscript-helpers';
import type { HistoryItem } from '../SimulatorTypes';

interface HistoryFilterToolbarProps {
  historySearch: string;
  setHistorySearch: (search: string) => void;
  setSearchInputRef: (el: HTMLInputElement) => void;
  activeKeyboardItemId?: string;
  modeFilter: HistoryModeFilter;
  setModeFilter: (mode: HistoryModeFilter) => void;
  personaFilter: string;
  setPersonaFilter: (persona: string) => void;
  selectedTags: HistoryTagId[];
  toggleTag: (tagId: HistoryTagId) => void;
  sortBy: HistorySortOrder;
  setSortBy: (sort: HistorySortOrder) => void;
  facetCounts: HistoryFacetCounts;
  anyFilterActive: boolean;
  resetAllFilters: () => void;
  filteredCount: number;
  totalCount?: number;
  allVisibleSelected: boolean;
  toggleSelectAllVisible: () => void;
  selectedCount: number;
  bulkTargets: HistoryItem[];
  clearSelection: () => void;
  hasBulkDelete: boolean;
  onBulkDelete: (ids: string[], triggerEl?: HTMLElement | null) => void;
}

export const HistoryFilterToolbar: Component<HistoryFilterToolbarProps> = (props) => {
  let localInputEl: HTMLInputElement | undefined;
  return (
    <div class="px-5 py-3 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] space-y-2.5">
      <div class="flex items-center gap-2 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] focus-within:border-[var(--md-sys-color-primary)] rounded-full px-3.5 py-1.5 yt-history-search-bar">
        <Search class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] shrink-0 pointer-events-none" aria-hidden="true" />
        <input
          ref={(el) => {
            localInputEl = el;
            props.setSearchInputRef(el);
          }}
          type="text"
          value={props.historySearch}
          onInput={(e) => props.setHistorySearch(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape' && props.historySearch) {
              e.preventDefault();
              e.stopPropagation();
              props.setHistorySearch('');
            }
          }}
          aria-label="Search saved summary history"
          aria-controls="yt-sim-history-listbox"
          aria-activedescendant={
            props.activeKeyboardItemId ? `yt-history-card-${props.activeKeyboardItemId}` : undefined
          }
          placeholder="Search titles, channels, summaries, or Q&A..."
          class="flex-1 min-w-0 bg-transparent text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none yt-history-search-input"
        />
        <Show when={props.historySearch}>
          <button
            type="button"
            data-testid="history-search-clear-btn"
            aria-keyshortcuts="Escape"
            onClick={() => {
              props.setHistorySearch('');
              localInputEl?.focus();
            }}
            class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer shrink-0 yt-history-search-clear-btn"
            title="Clear search (Esc)"
            aria-label="Clear history search"
          >
            <X class="w-3.5 h-3.5" aria-hidden="true" />
            <kbd class="hidden sm:inline font-mono text-[9px] opacity-80">Esc</kbd>
          </button>
        </Show>
        <span
          aria-live="polite"
          data-testid="history-search-count"
          class={`px-2 py-0.5 rounded-full text-[10px] font-mono tabular-nums shrink-0 border transition-colors yt-history-search-count ${
            props.anyFilterActive
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 font-semibold active'
              : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)]'
          }`}
        >
          {formatHistorySearchCountBadge({ isFiltering: props.anyFilterActive, filteredCount: props.filteredCount, totalCount: props.totalCount ?? props.filteredCount })}
        </span>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] yt-history-filter-bar">
        <div class="flex items-center gap-1 flex-wrap" role="group" aria-label="Filter history by mode">
          {(
            [
              { id: 'all', label: 'All', count: props.facetCounts.modes.all },
              { id: 'summary', label: 'Summary', count: props.facetCounts.modes.summary },
              { id: 'transcript', label: 'Transcript', count: props.facetCounts.modes.transcript },
              { id: 'podcast', label: 'Podcast', count: props.facetCounts.modes.podcast }
            ] as const
          ).map((m) => (
            <button
              type="button"
              data-history-mode={m.id}
              aria-pressed={props.modeFilter === m.id}
              onClick={() => props.setModeFilter(m.id)}
              class={`px-2 py-1 rounded-lg border font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums yt-history-mode-btn ${
                props.modeFilter === m.id
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/60'
                  : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              {m.label} ({m.count})
            </button>
          ))}
        </div>

        <div class="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filter history by tags and persona">
          <For each={HISTORY_FILTER_TAGS}>
            {(tagDef) => {
              const active = () => props.selectedTags.includes(tagDef.id);
              const count = () => props.facetCounts.tags[tagDef.id] || 0;
              return (
                <button
                  type="button"
                  data-history-tag={tagDef.id}
                  aria-pressed={active()}
                  onClick={() => props.toggleTag(tagDef.id)}
                  class={`px-2 py-1 rounded-lg border font-medium transition-colors cursor-pointer whitespace-nowrap tabular-nums yt-history-tag-btn ${
                    active()
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/60'
                      : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  {tagDef.label}
                  <Show when={count() > 0}><span class="ml-1 opacity-80">({count()})</span></Show>
                </button>
              );
            }}
          </For>

          <select
            value={props.personaFilter}
            onChange={(e) => props.setPersonaFilter(e.currentTarget.value)}
            aria-label="Filter history by persona"
            class="bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-history-persona-select cursor-pointer"
          >
            <option value="all">All Personas</option>
            <For each={Object.values(SUMMARY_PERSONA_PRESETS)}>
              {(preset) => (
                <option value={preset.id}>
                  {preset.shortLabel}{props.facetCounts.personas[preset.id] ? ` (${props.facetCounts.personas[preset.id]})` : ''}
                </option>
              )}
            </For>
          </select>

          <select
            data-testid="history-sort-select"
            value={props.sortBy}
            onChange={(e) => props.setSortBy(normalizeHistorySortOrder(e.currentTarget.value))}
            aria-label="Sort history entries"
            class="bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-history-sort-select cursor-pointer"
          >
            <For each={HISTORY_SORT_OPTIONS}>{(opt) => <option value={opt.id}>{opt.label}</option>}</For>
          </select>

          <Show when={props.anyFilterActive}>
            <button
              type="button"
              data-testid="history-reset-filters-btn"
              onClick={props.resetAllFilters}
              class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-highest)] font-medium cursor-pointer whitespace-nowrap yt-history-reset-filters-btn"
              title="Reset search and tag filters"
            >
              Reset
            </button>
          </Show>
        </div>
      </div>

      <Show when={props.filteredCount > 0}>
        <div class="flex items-center justify-between gap-2 pt-1 flex-wrap text-[11px] yt-history-selection-bar">
          <div class="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              data-testid="history-select-all-btn"
              onClick={props.toggleSelectAllVisible}
              class="px-2.5 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] font-medium cursor-pointer whitespace-nowrap yt-history-select-all-btn"
            >
              {props.allVisibleSelected ? 'Deselect All' : `Select All (${props.filteredCount})`}
            </button>
            <Show when={props.selectedCount > 0}>
              <span data-testid="history-selected-count" class="text-[var(--md-sys-color-primary)] font-semibold tabular-nums">
                {props.selectedCount} selected
              </span>
              <button
                type="button"
                data-testid="history-clear-selection-btn"
                onClick={props.clearSelection}
                class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer whitespace-nowrap"
              >
                Clear Selection
              </button>
            </Show>
          </div>
          <Show when={props.selectedCount > 0 && props.hasBulkDelete}>
            <button
              type="button"
              data-testid="history-bulk-delete-btn"
              onClick={(e) => props.onBulkDelete(props.bulkTargets.map((item) => item.id), e.currentTarget)}
              class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/40 hover:opacity-90 font-semibold cursor-pointer whitespace-nowrap yt-history-bulk-delete-btn"
            >
              <Trash2 class="w-3.5 h-3.5" />
              <span>Delete Selected ({props.selectedCount})</span>
            </button>
          </Show>
        </div>
      </Show>
    </div>
  );
};
