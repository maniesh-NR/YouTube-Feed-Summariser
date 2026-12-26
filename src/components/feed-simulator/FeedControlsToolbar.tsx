import { For, Show, type Component } from 'solid-js';
import {
  ArrowUpDown,
  Clock,
  Moon,
  RotateCcw,
  Scale,
  Search,
  SlidersHorizontal,
  Sparkles,
  Sun,
  X
} from 'lucide-solid';
import {
  normalizeHistoryTabVisibility,
  normalizeSummaryPersona,
  SUMMARY_PERSONA_PRESETS,
  type AltTitleGenerationMode,
  type AppThemeMode,
  type EffectiveTheme,
  type HistoryTabVisibility,
  type SummaryPersona
} from '../../utils/userscript-helpers';
import {
  normalizeFeedSortOption,
  normalizeFeedTypeFilter,
  type FeedSearchPrefs
} from '../../utils/feed-search';
import { ALT_TITLE_MODE_OPTIONS, APP_THEME_OPTIONS } from './types';

interface FeedControlsToolbarProps {
  appThemeMode: AppThemeMode;
  effectiveTheme: EffectiveTheme;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
  isVideoPage: boolean;
  onSetCurrentSimPage: (path: string) => void;
  altTitleMode: AltTitleGenerationMode;
  onSetAltTitlesEnabled: (enabled: boolean) => void;
  onSetAltTitleMode: (mode: AltTitleGenerationMode) => void;
  dearrowSimulated: boolean;
  onSetDearrowSimulated: (enabled: boolean) => void;
  simulatedYouTubeTheme: 'dark' | 'light';
  onSetSimulatedYouTubeTheme: (theme: 'dark' | 'light') => void;
  summaryPersona: SummaryPersona;
  onSetSummaryPersona: (persona: SummaryPersona) => void;
  historyTabVisibility: HistoryTabVisibility;
  onSetHistoryTabVisibility: (vis: HistoryTabVisibility) => void;
  onOpenCompareTitles: () => void;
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

export const FeedControlsToolbar: Component<FeedControlsToolbarProps> = (props) => {
  return (
    <>
      <div class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="space-y-1">
          <div class="flex items-center gap-2.5 flex-wrap">
            <h1 class="text-lg sm:text-xl font-display font-semibold text-[var(--md-sys-color-on-surface)]">
              Interactive YouTube Feed Simulator
            </h1>
            <span class="text-xs text-[var(--md-sys-color-success)] font-semibold">
              Userscript v2.13.0 Active
            </span>
          </div>
          <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] max-w-2xl">
            Click the 3-dot menu on any video card to test the injected{' '}
            <strong class="text-[var(--md-sys-color-on-surface)]">Summarize</strong> action, inspect per-channel title rules next to any title, or jump directly to timestamped sections inside floating windows.
          </p>
        </div>

        {/* Material You 3-state UI Theme Switcher (System / Light / Dark) */}
        <div class="flex flex-wrap items-center gap-3">
          <div class="flex items-center gap-2">
            <span class="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap">
              UI Theme:
            </span>
            <div
              data-testid="app-theme-toggle"
              role="group"
              aria-label="Material You UI Theme Mode"
              class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]"
            >
              <For each={APP_THEME_OPTIONS}>
                {(opt) => {
                  const isSelected = () => props.appThemeMode === opt.id;
                  const IconComp = opt.Icon;
                  return (
                    <button
                      type="button"
                      data-app-theme-option={opt.id}
                      aria-pressed={isSelected()}
                      onClick={() => props.onSetAppThemeMode(opt.id)}
                      title={
                        opt.id === 'system'
                          ? `Follow OS theme (currently ${props.effectiveTheme})`
                          : `Switch UI to ${opt.label} mode`
                      }
                      class={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        isSelected()
                          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold shadow-xs'
                          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                      }`}
                    >
                      <IconComp class="w-3.5 h-3.5" />
                      <span>{opt.label}</span>
                    </button>
                  );
                }}
              </For>
            </div>
          </div>
        </div>
      </div>

      {/* Alternative AI Titles, DeArrow & Global Simulator Controls */}
      <div class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div class="flex items-start gap-3">
          <div class="w-9 h-9 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0 mt-0.5">
            <Sparkles class="w-4 h-4" />
          </div>
          <div>
            <div class="flex items-center gap-2 flex-wrap">
              <span class="font-semibold text-sm text-[var(--md-sys-color-on-surface)]">
                Alternative Non-Clickbait AI Titles
              </span>
              <span class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                ON by default · Yields to DeArrow · Per-channel rules persisted
              </span>
            </div>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5 max-w-2xl">
              Generates concise factual titles (strictly &le; 150 chars). Use the shield button next to any card title to configure per-channel Exempt or Always AI rules.
            </p>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2.5">
          {/* Simulated YouTube Page Context (Home Feed vs Video Page) */}
          <div
            data-testid="sim-page-toggle"
            role="group"
            aria-label="Simulated YouTube page context"
            class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]"
          >
            <button
              type="button"
              data-sim-page="home"
              aria-pressed={!props.isVideoPage}
              onClick={() => props.onSetCurrentSimPage('/')}
              class={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                !props.isVideoPage
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Home Feed
            </button>
            <button
              type="button"
              data-sim-page="video"
              aria-pressed={props.isVideoPage}
              onClick={() => props.onSetCurrentSimPage('/watch?v=D_clickbait_chip')}
              class={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                props.isVideoPage
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Video Page
            </button>
          </div>

          {/* Global Auto-Title Setting (3-way mode + checkbox parity) */}
          <label class="flex items-center gap-2 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-2 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] transition-colors">
            <input
              type="checkbox"
              checked={props.altTitleMode === 'on'}
              onChange={(e) => props.onSetAltTitlesEnabled(e.currentTarget.checked)}
              aria-label="Alternative AI Titles Setting"
              class="rounded accent-[var(--md-sys-color-primary)] focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5 cursor-pointer yt-alt-titles-setting-toggle"
            />
            <span class="text-xs font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
              Alternative AI Titles Setting
            </span>
          </label>
          <div
            role="group"
            aria-label="AI Title Mode"
            class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]"
          >
            <For each={ALT_TITLE_MODE_OPTIONS}>
              {(opt) => (
                <button
                  type="button"
                  data-feed-alt-title-mode={opt.id}
                  aria-pressed={props.altTitleMode === opt.id}
                  onClick={() => props.onSetAltTitleMode(opt.id)}
                  class={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    props.altTitleMode === opt.id
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  {opt.label}
                </button>
              )}
            </For>
          </div>

          {/* DeArrow Simulation Toggle */}
          <label class="flex items-center gap-2 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-2 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] transition-colors">
            <input
              type="checkbox"
              checked={props.dearrowSimulated}
              onChange={(e) => props.onSetDearrowSimulated(e.currentTarget.checked)}
              class="rounded accent-[var(--md-sys-color-primary)] focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5 cursor-pointer"
            />
            <span class="text-xs font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
              Simulate DeArrow Installed
            </span>
          </label>

          {/* YouTube Theme Simulation Toggle */}
          <button
            type="button"
            onClick={() =>
              props.onSetSimulatedYouTubeTheme(
                props.simulatedYouTubeTheme === 'dark' ? 'light' : 'dark'
              )
            }
            class={`flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              props.simulatedYouTubeTheme === 'dark'
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-90'
                : 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]/40 hover:opacity-90'
            }`}
            title="Toggle YouTube theme between Dark and Light mode to test automatic Reader View synchronization"
          >
            <Show
              when={props.simulatedYouTubeTheme === 'dark'}
              fallback={
                <>
                  <Sun class="w-3.5 h-3.5" />
                  <span>YouTube: Light Mode</span>
                </>
              }
            >
              <>
                <Moon class="w-3.5 h-3.5" />
                <span>YouTube: Dark Mode</span>
              </>
            </Show>
          </button>

          {/* Summary Persona Default */}
          <label class="flex items-center gap-2 max-w-full min-w-0 bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] text-xs">
            <SlidersHorizontal class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] flex-shrink-0" />
            <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">
              Persona:
            </span>
            <select
              aria-label="Default Summary Persona"
              value={props.summaryPersona}
              onChange={(e) => props.onSetSummaryPersona(normalizeSummaryPersona(e.currentTarget.value))}
              class="m3-select min-w-0 flex-1 max-w-full bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-0.5 text-xs focus:outline-none cursor-pointer yt-global-persona-select"
            >
              <For each={Object.keys(SUMMARY_PERSONA_PRESETS) as SummaryPersona[]}>
                {(key) => (
                  <option
                    value={key}
                    class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                  >
                    {SUMMARY_PERSONA_PRESETS[key].label}
                  </option>
                )}
              </For>
            </select>
          </label>

          {/* History Dock Tab Visibility Setting */}
          <label class="flex items-center gap-2 max-w-full min-w-0 bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] text-xs">
            <Clock class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] flex-shrink-0" />
            <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">
              History tab:
            </span>
            <select
              aria-label="History dock tab visibility"
              value={props.historyTabVisibility}
              onChange={(e) =>
                props.onSetHistoryTabVisibility(normalizeHistoryTabVisibility(e.currentTarget.value))
              }
              class="m3-select min-w-0 flex-1 max-w-full truncate bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-0.5 text-xs focus:outline-none cursor-pointer yt-history-visibility-select"
            >
              <option
                value="always"
                class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
              >
                Always shown
              </option>
              <option
                value="with_tabs"
                class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
              >
                Only with open/minimized tabs
              </option>
              <option
                value="never"
                class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
              >
                Never shown
              </option>
            </select>
          </label>

          {/* Launch DeArrow & AI Title Comparison Lab */}
          <button
            type="button"
            data-testid="open-title-comparison-btn"
            onClick={() => props.onOpenCompareTitles()}
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--md-sys-color-primary)]/40 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            title="Compare Original, DeArrow, and AI titles side-by-side"
          >
            <Scale class="w-3.5 h-3.5" />
            <span>Compare Titles</span>
          </button>
        </div>
      </div>

      {/* Mock Feed Keyword Search, Filter & Sort Bar (Persisted) */}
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
    </>
  );
};
