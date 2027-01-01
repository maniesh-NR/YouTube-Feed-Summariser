import { For, Show, type Component } from 'solid-js';
import { ArrowUpDown, RotateCcw, Search, X } from 'lucide-solid';
import {
  normalizeFeedSortOption,
  normalizeFeedTypeFilter,
  type FeedSearchPrefs
} from '../../utils/feed-search';

interface FeedSearchFilterBarProps {
  feedSearchPrefs: FeedSearchPrefs;
  availableTopics: string[];
  filteredCount: number;
  totalCount: number;
  hasActiveSearch: boolean;
  onUpdateFeedPrefs: (patch: Partial<FeedSearchPrefs>) => void;
  onResetFeedPrefs: () => void;
  searchInputRef: (el: HTMLInputElement) => void;
  onFocusSearchInput: () => void;
}

export const FeedSearchFilterBar: Component<FeedSearchFilterBarProps> = (props) => {
  return (
    <div class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[20px] px-4 py-3 space-y-3">
      <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div class="relative flex-1 max-w-xl">
          <label for="sim-feed-search-input" class="sr-only">
            Filter mock videos by keyword
          </label>
          <Search
            class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={(el) => props.searchInputRef(el)}
            id="sim-feed-search-input"
            type="text"
            role="searchbox"
            data-testid="feed-search-input"
            value={props.feedSearchPrefs.query}
            onInput={(e) => props.onUpdateFeedPrefs({ query: e.currentTarget.value })}
            onKeyDown={(e) => {
              if (e.key === 'Escape' && props.feedSearchPrefs.query) {
                e.preventDefault();
                e.stopPropagation();
                props.onUpdateFeedPrefs({ query: '' });
              }
            }}
            placeholder="Filter mock videos by title, channel, or topic..."
            class="w-full pl-10 pr-9 py-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] border border-[var(--md-sys-color-outline-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] transition-colors"
          />
          <Show when={props.feedSearchPrefs.query.length > 0}>
            <button
              type="button"
              data-testid="feed-search-clear"
              onClick={() => {
                props.onUpdateFeedPrefs({ query: '' });
                props.onFocusSearchInput();
              }}
              aria-label="Clear mock video search"
              title="Clear search"
              class="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] transition-colors cursor-pointer"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </Show>
        </div>

        <div class="flex flex-wrap items-center gap-2 text-xs">
          <label class="flex items-center gap-1.5 max-w-full min-w-0 bg-[var(--md-sys-color-surface-container-high)] px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)]">
            <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">
              Topic:
            </span>
            <select
              aria-label="Filter mock videos by topic"
              data-testid="feed-topic-filter"
              value={props.feedSearchPrefs.topic}
              onChange={(e) => props.onUpdateFeedPrefs({ topic: e.currentTarget.value })}
              class="m3-select min-w-0 flex-1 max-w-full truncate bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
            >
              <option
                value="all"
                class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
              >
                All topics
              </option>
              <For each={props.availableTopics}>
                {(topic) => (
                  <option
                    value={topic}
                    class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                  >
                    {topic}
                  </option>
                )}
              </For>
            </select>
          </label>

          <label class="flex items-center gap-1.5 bg-[var(--md-sys-color-surface-container-high)] px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)]">
            <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">
              Type:
            </span>
            <select
              aria-label="Filter mock videos by type"
              data-testid="feed-type-filter"
              value={props.feedSearchPrefs.typeFilter}
              onChange={(e) =>
                props.onUpdateFeedPrefs({ typeFilter: normalizeFeedTypeFilter(e.currentTarget.value) })
              }
              class="m3-select bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
            >
              <option value="all" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                All videos
              </option>
              <option value="dearrow" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Has DeArrow
              </option>
              <option value="ai_generated" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                AI-made
              </option>
              <option value="has_heatmap" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Most Replayed
              </option>
              <option value="clickbait" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Clickbait original
              </option>
              <option value="music" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Music
              </option>
            </select>
          </label>

          <label class="flex items-center gap-1.5 bg-[var(--md-sys-color-surface-container-high)] px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)]">
            <ArrowUpDown
              class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] flex-shrink-0"
              aria-hidden="true"
            />
            <select
              aria-label="Sort mock videos"
              data-testid="feed-sort-select"
              value={props.feedSearchPrefs.sortBy}
              onChange={(e) =>
                props.onUpdateFeedPrefs({ sortBy: normalizeFeedSortOption(e.currentTarget.value) })
              }
              class="m3-select bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
            >
              <option value="default" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Default order
              </option>
              <option value="views_desc" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Most viewed
              </option>
              <option value="duration_desc" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Longest duration
              </option>
              <option value="duration_asc" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Shortest duration
              </option>
              <option value="title_asc" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Title A–Z
              </option>
              <option value="channel_asc" class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                Channel A–Z
              </option>
            </select>
          </label>
        </div>
      </div>

      <div class="flex items-center justify-between gap-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
        <span data-testid="feed-search-count" class="tabular-nums font-medium">
          {props.hasActiveSearch
            ? `Showing ${props.filteredCount} of ${props.totalCount} mock videos`
            : `Showing all ${props.totalCount} mock videos`}
          {props.feedSearchPrefs.sortBy !== 'default' ? ' · Sorted' : ''}
        </span>
        <Show when={props.hasActiveSearch}>
          <button
            type="button"
            data-testid="feed-filters-reset"
            onClick={() => {
              props.onResetFeedPrefs();
              props.onFocusSearchInput();
            }}
            class="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-sys-color-primary)] hover:underline cursor-pointer"
          >
            <RotateCcw class="w-3 h-3" />
            <span>Reset filters</span>
          </button>
        </Show>
      </div>
    </div>
  );
};
