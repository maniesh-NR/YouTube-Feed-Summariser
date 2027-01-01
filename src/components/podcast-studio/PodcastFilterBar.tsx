import { For, Show, type Component } from 'solid-js';
import { ArrowUpDown, ChevronDown, ChevronUp, RotateCcw, Search, Tag, X } from 'lucide-solid';
import {
  PODCAST_TURN_SORT_OPTIONS,
  type PodcastCategoryCountOption,
  type PodcastTopicOption,
  type PodcastTurnCategory,
  type PodcastTurnFilterResult,
  type PodcastTurnSortOrder
} from '../../utils/userscript-helpers';

interface PodcastFilterBarProps {
  turnSearchQuery: string;
  onChangeSearchQuery: (q: string) => void;
  activeSearchMatchIdx: number;
  onStepSearchMatch: (delta: number) => void;
  categoryFilter: PodcastTurnCategory;
  onChangeCategoryFilter: (category: PodcastTurnCategory) => void;
  categoryCounts: PodcastCategoryCountOption[];
  speakerFilter: string;
  onChangeSpeakerFilter: (speaker: string) => void;
  topicFilter: string;
  onChangeTopicFilter: (topic: string) => void;
  sortBy: PodcastTurnSortOrder;
  onChangeSortBy: (sort: PodcastTurnSortOrder) => void;
  uniqueSpeakers: string[];
  availableTopics: PodcastTopicOption[];
  hasUserQuestions: boolean;
  filteredTurns: PodcastTurnFilterResult;
  onResetAll: () => void;
}

export const PodcastFilterBar: Component<PodcastFilterBarProps> = (props) => {
  let searchInputEl: HTMLInputElement | undefined;
  const hasAnyActive = () =>
    Boolean(props.filteredTurns.hasActiveFilter || props.filteredTurns.hasActiveSort);
  const hasSearchQuery = () => Boolean(props.turnSearchQuery.trim());
  const visibleCategories = () =>
    props.categoryCounts.filter((c) => c.value === 'all' || c.count > 0 || props.categoryFilter === c.value);

  return (
    <div
      class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl px-2.5 py-2 space-y-2 min-w-0 yt-podcast-search-bar"
      role="search"
      aria-label="Search, filter, and sort podcast dialogue"
    >
      {/* Quick Category Filter Pills */}
      <div
        class="flex flex-wrap items-center gap-1.5 yt-podcast-category-pills"
        data-testid="podcast-category-pills"
        role="group"
        aria-label="Quick category filter pills"
      >
        <For each={visibleCategories()}>
          {(cat) => {
            const isActive = () => props.categoryFilter === cat.value;
            return (
              <button
                type="button"
                data-category={cat.value}
                data-testid={`podcast-category-pill-${cat.value}`}
                aria-pressed={isActive()}
                onClick={() => props.onChangeCategoryFilter(cat.value)}
                class={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-[10.5px] font-semibold cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-category-pill ${
                  isActive()
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-[var(--md-sys-color-primary)] active'
                    : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                }`}
              >
                <span>{cat.label}</span>
                <span class={`font-mono tabular-nums text-[9.5px] ${isActive() ? 'opacity-90' : 'opacity-70'}`}>
                  {cat.count}
                </span>
              </button>
            );
          }}
        </For>
      </div>

      <div class="flex flex-wrap items-center gap-2 min-w-0">
        <div class="relative flex-1 min-w-[160px] flex items-center">
          <Search class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)] absolute left-2.5 pointer-events-none" />
          <input
            ref={(el) => { searchInputEl = el; }}
            type="search"
            value={props.turnSearchQuery}
            onInput={(e) => props.onChangeSearchQuery(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && hasSearchQuery() && props.filteredTurns.matchCount > 0) {
                e.preventDefault();
                props.onStepSearchMatch(e.shiftKey ? -1 : 1);
              } else if (e.key === 'Escape' && hasSearchQuery()) {
                e.preventDefault();
                e.stopPropagation();
                props.onChangeSearchQuery('');
              }
            }}
            placeholder="Search dialogue turns, speakers, topics, or timestamps..."
            aria-label="Search podcast dialogue turns"
            class="w-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-full pl-8 pr-14 py-1 text-[11.5px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-podcast-search-input"
          />
          <Show when={props.turnSearchQuery}>
            <button
              type="button"
              data-testid="podcast-search-clear-btn"
              aria-keyshortcuts="Escape"
              onClick={() => {
                props.onChangeSearchQuery('');
                searchInputEl?.focus();
              }}
              title="Clear search (Esc)"
              aria-label="Clear dialogue search"
              class="absolute right-2 inline-flex items-center gap-0.5 px-1 py-0.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer yt-podcast-search-clear"
            >
              <X class="w-3 h-3" />
              <kbd class="hidden sm:inline font-mono text-[9px] opacity-80">Esc</kbd>
            </button>
          </Show>
        </div>

        <Show when={hasSearchQuery()}>
          <div
            class={`inline-flex items-center gap-0.5 rounded-full border px-1 py-0.5 yt-podcast-match-nav ${
              props.filteredTurns.matchCount > 0
                ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)]/40 text-[var(--md-sys-color-on-primary-container)]'
                : 'bg-[var(--md-sys-color-surface-container-high)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] empty'
            }`}
            data-testid="podcast-match-nav"
            role="group"
            aria-label="Navigate highlighted search matches"
          >
            <span
              data-testid="podcast-match-nav-label"
              class="px-1.5 text-[10px] font-mono font-semibold tabular-nums yt-podcast-match-nav-label"
            >
              {props.filteredTurns.matchCount > 0
                ? `${(props.activeSearchMatchIdx % props.filteredTurns.matchCount) + 1}/${props.filteredTurns.matchCount}`
                : '0/0'}
            </span>
            <button
              type="button"
              data-testid="podcast-match-prev"
              aria-label="Previous search match"
              title="Previous match (Shift+Enter)"
              disabled={props.filteredTurns.matchCount === 0}
              onClick={() => props.onStepSearchMatch(-1)}
              class="p-0.5 rounded-full hover:bg-[var(--md-sys-color-primary)]/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-match-nav-btn"
            >
              <ChevronUp class="w-3 h-3" />
            </button>
            <button
              type="button"
              data-testid="podcast-match-next"
              aria-label="Next search match"
              title="Next match (Enter)"
              disabled={props.filteredTurns.matchCount === 0}
              onClick={() => props.onStepSearchMatch(1)}
              class="p-0.5 rounded-full hover:bg-[var(--md-sys-color-primary)]/20 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-match-nav-btn"
            >
              <ChevronDown class="w-3 h-3" />
            </button>
          </div>
        </Show>

        <select
          aria-label="Filter dialogue by speaker"
          data-testid="podcast-speaker-filter"
          value={props.speakerFilter}
          onChange={(e) => props.onChangeSpeakerFilter(e.currentTarget.value)}
          class="m3-select bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-[11px] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-podcast-speaker-filter"
        >
          <option value="all" class="bg-[var(--md-sys-color-surface-container-high)]">All speakers</option>
          <For each={props.uniqueSpeakers}>
            {(name) => (
              <option value={name} class="bg-[var(--md-sys-color-surface-container-high)]">
                {name}
              </option>
            )}
          </For>
          <Show when={props.hasUserQuestions}>
            <option value="__user__" class="bg-[var(--md-sys-color-surface-container-high)]">
              Listener Q&amp;A only
            </option>
          </Show>
        </select>

        <Show when={props.availableTopics.length > 0}>
          <select
            aria-label="Filter dialogue by topic"
            data-testid="podcast-topic-filter"
            value={props.topicFilter}
            onChange={(e) => props.onChangeTopicFilter(e.currentTarget.value)}
            class="m3-select bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-[11px] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-podcast-topic-filter"
          >
            <option value="all" class="bg-[var(--md-sys-color-surface-container-high)]">All topics</option>
            <For each={props.availableTopics}>
              {(item) => (
                <option value={item.topic} class="bg-[var(--md-sys-color-surface-container-high)]">
                  {item.label} ({item.count})
                </option>
              )}
            </For>
          </select>
        </Show>

        <label class="inline-flex items-center gap-1 min-w-0">
          <ArrowUpDown class="w-3 h-3 text-[var(--md-sys-color-on-surface-variant)] shrink-0" aria-hidden="true" />
          <select
            aria-label="Sort podcast dialogue turns"
            data-testid="podcast-sort-select"
            value={props.sortBy}
            onChange={(e) => props.onChangeSortBy(e.currentTarget.value as PodcastTurnSortOrder)}
            class="m3-select bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-1 text-[11px] focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-podcast-sort-select"
          >
            <For each={PODCAST_TURN_SORT_OPTIONS}>
              {(opt) => (
                <option value={opt.value} class="bg-[var(--md-sys-color-surface-container-high)]">
                  {opt.label}
                </option>
              )}
            </For>
          </select>
        </label>

        <div class="flex items-center gap-1.5 ml-auto">
          <span
            data-testid="podcast-search-count"
            aria-live="polite"
            class="text-[10.5px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2 py-0.5 whitespace-nowrap yt-podcast-search-count"
          >
            {props.filteredTurns.hasActiveFilter
              ? `${props.filteredTurns.matchCount} of ${props.filteredTurns.totalCount} turns`
              : `${props.filteredTurns.totalCount} turns`}
          </span>
          <Show when={hasAnyActive()}>
            <button
              type="button"
              data-testid="podcast-filter-reset"
              onClick={() => props.onResetAll()}
              aria-label="Reset podcast filters and sort order"
              class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[10.5px] font-medium text-[var(--md-sys-color-on-surface)] cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-filter-reset-btn"
            >
              <RotateCcw class="w-2.5 h-2.5" />
              <span>Reset</span>
            </button>
          </Show>
        </div>
      </div>

      <Show when={props.availableTopics.length > 0}>
        <div
          class="flex flex-wrap items-center gap-1.5 yt-podcast-topic-chips"
          role="group"
          aria-label="Quick filter by discussion topic"
        >
          <span class="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)] pr-0.5">
            <Tag class="w-2.5 h-2.5" aria-hidden="true" />
            Topics
          </span>
          <For each={props.availableTopics}>
            {(item) => {
              const isActive = () => props.topicFilter.toLowerCase() === item.topic.toLowerCase();
              return (
                <button
                  type="button"
                  data-topic={item.topic}
                  aria-pressed={isActive()}
                  onClick={() => props.onChangeTopicFilter(isActive() ? 'all' : item.topic)}
                  class={`px-2 py-0.5 rounded-full border text-[10.5px] font-medium cursor-pointer transition-colors focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] yt-podcast-topic-chip ${
                    isActive()
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-[var(--md-sys-color-primary)] active'
                      : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-outline)]'
                  }`}
                >
                  {item.label} <span class="opacity-75 font-mono tabular-nums">{item.count}</span>
                </button>
              );
            }}
          </For>
        </div>
      </Show>
    </div>
  );
};
