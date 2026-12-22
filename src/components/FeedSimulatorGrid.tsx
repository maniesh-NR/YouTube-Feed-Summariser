import { For, Match, Show, Switch, createEffect, createMemo, createSignal, type Component, type Setter } from 'solid-js';
import {
  Sparkles,
  Play,
  Layers,
  Clock,
  Zap,
  Sun,
  Moon,
  Monitor,
  RefreshCw,
  FileText,
  Music,
  Shield,
  SlidersHorizontal,
  Search,
  X,
  Scale,
  ArrowUpDown,
  RotateCcw
} from 'lucide-solid';
import {
  applyAiMadePrefix,
  formatDeArrowTitle,
  isDeArrowTitleSameAsOriginal,
  isYouTubeVideoPage,
  normalizeHistoryTabVisibility,
  normalizeSummaryPersona,
  resolveAutoTitleDecision,
  SUMMARY_PERSONA_PRESETS,
  type AltTitleGenerationMode,
  type AppThemeMode,
  type ChannelTitleRule,
  type EffectiveTheme,
  type HistoryTabVisibility,
  type ResolvedVideoFrameSelection,
  type SummaryPersona
} from '../utils/userscript-helpers';
import {
  collectFeedTopics,
  DEFAULT_FEED_SEARCH_PREFS,
  FEED_SEARCH_PREFS_STORAGE_KEY,
  filterAndSortMockVideos,
  hasActiveFeedSearchPrefs,
  normalizeFeedSearchPrefs,
  normalizeFeedSortOption,
  normalizeFeedTypeFilter,
  type FeedSearchPrefs
} from '../utils/feed-search';
import {
  getBrowserLocalStorage,
  safeSimGetString,
  safeSimSetString
} from '../utils/simulator-storage';
import { TitleComparisonModal } from './TitleComparisonModal';
import {
  getLocalFramePreviewDataUri,
  getLocalOriginalThumbnailDataUri,
  type MockVideo
} from './SimulatorTypes';

interface FeedSimulatorGridProps {
  videos: MockVideo[];
  appThemeMode: AppThemeMode;
  effectiveTheme: EffectiveTheme;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
  altTitlesEnabled: boolean;
  onSetAltTitlesEnabled: (enabled: boolean) => void;
  altTitleMode: AltTitleGenerationMode;
  onSetAltTitleMode: (mode: AltTitleGenerationMode) => void;
  currentSimPage: string;
  onSetCurrentSimPage: (path: string) => void;
  dearrowSimulated: boolean;
  onSetDearrowSimulated: (enabled: boolean) => void;
  simulatedYouTubeTheme: 'dark' | 'light';
  onSetSimulatedYouTubeTheme: (theme: 'dark' | 'light') => void;
  historyTabVisibility: HistoryTabVisibility;
  onSetHistoryTabVisibility: (vis: HistoryTabVisibility) => void;
  summaryPersona: SummaryPersona;
  onSetSummaryPersona: (persona: SummaryPersona) => void;
  channelTitleRules: Record<string, 'exempt' | 'force_ai'>;
  onSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
  ruleMenuOpenId: string | null;
  setRuleMenuOpenId: Setter<string | null>;
  dearrowToggledOriginal: Record<string, boolean>;
  onClickDearrowButton: (video: MockVideo) => void;
  cardTitleModes: Record<string, 'original' | 'dearrow' | 'ai'>;
  cardFrameSelections?: Record<string, ResolvedVideoFrameSelection>;
  onToggleCardTitle: (videoId: string, video: MockVideo, allowMusicManual?: boolean) => void;
  onApplyCardTitleMode?: (video: MockVideo, mode: 'original' | 'dearrow' | 'ai') => void;
  onRegenerateCardTitle: (videoId: string, video: MockVideo) => void;
  activeMenuId: string | null;
  setActiveMenuId: Setter<string | null>;
  onOpenVideoWindow: (video: MockVideo) => void;
}

const APP_THEME_OPTIONS = [
  { id: 'system', label: 'System', Icon: Monitor },
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon }
] as const;

const ALT_TITLE_MODE_OPTIONS = [
  { id: 'on', label: 'Auto' },
  { id: 'manual', label: 'Manual' },
  { id: 'off', label: 'Off' }
] as const;

const CHANNEL_RULE_MENU_OPTIONS = [
  { id: 'default', label: 'Default (yields to DeArrow)' },
  { id: 'exempt', label: 'Exempt (keep original / DeArrow)' },
  { id: 'force_ai', label: 'Always AI title' }
] as const;

function loadInitialFeedPrefs(): FeedSearchPrefs {
  try {
    const raw = safeSimGetString(getBrowserLocalStorage(), FEED_SEARCH_PREFS_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_FEED_SEARCH_PREFS };
    return normalizeFeedSearchPrefs(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_FEED_SEARCH_PREFS };
  }
}

export const FeedSimulatorGrid: Component<FeedSimulatorGridProps> = (props) => {
  const cardFrameSelections = () => props.cardFrameSelections ?? {};
  const [hoveredAiThumbId, setHoveredAiThumbId] = createSignal<string | null>(null);
  const [compareModalVideoId, setCompareModalVideoId] = createSignal<string | null>(null);
  const [feedSearchPrefs, setFeedSearchPrefs] = createSignal<FeedSearchPrefs>(loadInitialFeedPrefs());
  let feedSearchInputEl: HTMLInputElement | undefined;

  createEffect(() => {
    safeSimSetString(
      getBrowserLocalStorage(),
      FEED_SEARCH_PREFS_STORAGE_KEY,
      JSON.stringify(feedSearchPrefs())
    );
  });

  const availableTopics = createMemo(() => collectFeedTopics(props.videos));
  const filteredVideos = createMemo(() => filterAndSortMockVideos(props.videos, feedSearchPrefs()));
  const filteredVideoIds = createMemo(
    () => filteredVideos().map((v) => v.id),
    undefined,
    { equals: (a, b) => a.length === b.length && a.every((id, idx) => id === b[idx]) }
  );
  const filteredVideoMap = createMemo(() => {
    const map: Record<string, MockVideo> = {};
    for (const v of filteredVideos()) map[v.id] = v;
    return map;
  });
  const hasActiveSearch = () => hasActiveFeedSearchPrefs(feedSearchPrefs());
  const updateFeedPrefs = (patch: Partial<FeedSearchPrefs>) => {
    setFeedSearchPrefs((prev) => normalizeFeedSearchPrefs({ ...prev, ...patch }));
  };
  const resetFeedPrefs = () => {
    setFeedSearchPrefs({ ...DEFAULT_FEED_SEARCH_PREFS });
  };
  const handleApplyModeFallback = (video: MockVideo, mode: 'original' | 'dearrow' | 'ai') => {
    if (props.onApplyCardTitleMode) {
      props.onApplyCardTitleMode(video, mode);
    } else {
      props.onToggleCardTitle(video.id, video, Boolean(video.isMusic));
    }
  };
  const isVideoPage = () => isYouTubeVideoPage(props.currentSimPage);
  const activeWatchVideoId = () => {
    const watchVideoIdMatch = /[?&]v=([^&#]+)/.exec(props.currentSimPage || '');
    return watchVideoIdMatch ? watchVideoIdMatch[1] : props.videos[0]?.id || '';
  };
  const activeWatchVideo = () =>
    props.videos.find((v) => v.id === activeWatchVideoId()) || props.videos[0] || null;

  const resolveCardState = (video: MockVideo) => {
    const formattedDearrowTitle = video.dearrowTitle
      ? formatDeArrowTitle(video.dearrowTitle, { formatMode: 'clean' }) || video.dearrowTitle
      : '';
    const hasDearrow = Boolean(props.dearrowSimulated && formattedDearrowTitle);
    const dearrowSameAsOriginal = Boolean(
      hasDearrow &&
        isDeArrowTitleSameAsOriginal(video.originalTitle || video.title, formattedDearrowTitle)
    );
    const manualOverride = props.cardTitleModes[video.id] || null;
    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: props.altTitlesEnabled,
      altTitleMode: props.altTitleMode,
      isMusic: video.isMusic,
      hasDeArrowTitle: hasDearrow,
      dearrowSameAsOriginal,
      channelName: video.channel,
      channelRules: props.channelTitleRules,
      manualOverride
    });

    let displayTitle = video.originalTitle || video.title;
    if (video.isMusic && manualOverride === 'ai') {
      displayTitle = applyAiMadePrefix(video.aiTitle || video.title, Boolean(video.isAiGenerated));
    } else if (decision.mode === 'music') {
      displayTitle = video.title;
    } else if (decision.mode === 'ai') {
      displayTitle = applyAiMadePrefix(video.aiTitle || video.title, Boolean(video.isAiGenerated));
    } else if (decision.mode === 'dearrow') {
      displayTitle = props.dearrowToggledOriginal[video.id]
        ? video.originalTitle || video.title
        : formattedDearrowTitle || video.title;
    } else if (decision.mode === 'original') {
      displayTitle = video.originalTitle || video.title;
    }

    const isMusicAiActive = Boolean(video.isMusic && manualOverride === 'ai');
    const isShowingAi = decision.mode === 'ai' || isMusicAiActive;
    const frameSelection = cardFrameSelections()[video.id] || null;
    const effectiveMode: 'ai' | 'dearrow' | 'original' = isShowingAi
      ? 'ai'
      : decision.mode === 'dearrow' && !props.dearrowToggledOriginal[video.id]
      ? 'dearrow'
      : 'original';
    const thumbMode: 'video_frame' | 'dearrow' | 'original' = isShowingAi
      ? 'video_frame'
      : effectiveMode === 'dearrow'
      ? 'dearrow'
      : 'original';

    const durSec = Math.max(1, Number(video.durationSeconds) || 180);
    const thumbSrc =
      thumbMode === 'video_frame' && frameSelection
        ? getLocalFramePreviewDataUri(
            frameSelection.tsStr,
            frameSelection.label || displayTitle,
            frameSelection.source === 'most_replayed' ? '#f59e0b' : '#38bdf8',
            {
              isMostReplayed: frameSelection.source === 'most_replayed',
              progressFraction: frameSelection.seconds / durSec
            }
          )
        : getLocalOriginalThumbnailDataUri(
            thumbMode === 'dearrow'
              ? formattedDearrowTitle || video.title
              : video.originalTitle || video.title,
            video.badge,
            video.channel,
            thumbMode === 'dearrow'
              ? 'dearrow'
              : (video.originalTitle || video.title).includes('!')
              ? 'clickbait'
              : 'creator'
          );

    return {
      decision,
      displayTitle,
      hasDearrow,
      formattedDearrowTitle,
      isMusicAiActive,
      isShowingAi,
      frameSelection,
      thumbMode,
      thumbSrc
    };
  };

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
              aria-pressed={!isVideoPage()}
              onClick={() => props.onSetCurrentSimPage('/')}
              class={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                !isVideoPage()
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Home Feed
            </button>
            <button
              type="button"
              data-sim-page="video"
              aria-pressed={isVideoPage()}
              onClick={() => props.onSetCurrentSimPage('/watch?v=D_clickbait_chip')}
              class={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isVideoPage()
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
            onClick={() => setCompareModalVideoId(activeWatchVideo()?.id || props.videos[0]?.id || null)}
            class="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--md-sys-color-primary)]/40 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            title="Compare Original, DeArrow, and AI titles side-by-side"
          >
            <Scale class="w-3.5 h-3.5" />
            <span>Compare Titles</span>
          </button>
        </div>
      </div>

      {/* Simulated Watch Page Metadata Header (active when Video Page context is selected) */}
      <Show when={isVideoPage() && activeWatchVideo()}>
        {(watchVid) => {
          const wState = createMemo(() => resolveCardState(watchVid()));
          const wOrig = () => watchVid().originalTitle || watchVid().title;
          return (
            <div
              data-testid="sim-watch-page-header"
              class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-4 sm:p-5 space-y-3"
            >
              <div class="flex items-center justify-between gap-2 flex-wrap">
                <span class="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
                  Simulated YouTube Watch Page Header
                </span>
                <div class="flex items-center gap-1.5 flex-wrap">
                  <For
                    each={props.videos.filter(
                      (v, idx) => idx < 4 || v.id === 'D_dearrow_format_copy'
                    )}
                  >
                    {(v) => (
                      <button
                        type="button"
                        data-sim-watch-video={v.id}
                        onClick={() => props.onSetCurrentSimPage(`/watch?v=${v.id}`)}
                        class={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                          watchVid().id === v.id
                            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] border-transparent'
                            : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                        }`}
                      >
                        {v.id === 'D_dearrow_format_copy'
                          ? `${v.channel} (DeArrow Copy)`
                          : v.dearrowTitle
                          ? `${v.channel} (DeArrow)`
                          : v.channel}
                      </button>
                    )}
                  </For>
                </div>
              </div>

              <div
                class="ytd-watch-metadata flex flex-col md:flex-row gap-4 items-start"
                data-watch-video-id={watchVid().id}
              >
                {/* Paired Watch Page Poster / Frame Preview */}
                <div
                  data-testid="sim-watch-thumbnail"
                  data-thumb-mode={wState().thumbMode}
                  data-frame-source={
                    wState().thumbMode === 'video_frame' ? wState().frameSelection?.source || '' : ''
                  }
                  data-frame-ts={
                    wState().thumbMode === 'video_frame' ? wState().frameSelection?.tsStr || '' : ''
                  }
                  class="w-full md:w-56 aspect-video rounded-2xl overflow-hidden border border-[var(--md-sys-color-outline-variant)] relative flex-shrink-0 bg-slate-900"
                >
                  <img
                    src={wState().thumbSrc}
                    alt={
                      wState().thumbMode === 'video_frame' && wState().frameSelection
                        ? `${wState().frameSelection!.reason}`
                        : `Original thumbnail for ${watchVid().channel}`
                    }
                    class="w-full h-full object-cover block"
                  />
                  <Show when={wState().thumbMode === 'video_frame' && wState().frameSelection}>
                    {(fs) => (
                      <span
                        data-testid="sim-watch-frame-badge"
                        class={`absolute bottom-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold font-mono tabular-nums border shadow-sm ${
                          fs().source === 'most_replayed'
                            ? 'bg-amber-950/90 text-amber-200 border-amber-400/50'
                            : 'bg-slate-950/90 text-sky-200 border-sky-400/45'
                        }`}
                        title={fs().reason}
                      >
                        {fs().source === 'most_replayed'
                          ? `Most replayed · ${fs().tsStr}`
                          : `Frame · ${fs().tsStr}`}
                      </span>
                    )}
                  </Show>
                  <span class="absolute bottom-2 right-2 bg-black/80 text-white text-[10px] font-medium font-mono tabular-nums px-1.5 py-0.5 rounded-full">
                    {watchVid().duration}
                  </span>
                </div>

                <div class="flex-1 min-w-0">
                  <div id="title" class="flex items-center gap-2 flex-wrap">
                    <h1 class="text-base sm:text-lg font-display font-semibold text-[var(--md-sys-color-on-surface)] inline">
                      <span
                        class={
                          wState().hasDearrow && !watchVid().isMusic
                            ? 'cbCustomTitle sim-watch-display-title'
                            : 'sim-watch-display-title'
                        }
                      >
                        {wState().displayTitle}
                      </span>
                    </h1>
                    <Show when={wState().hasDearrow && !watchVid().isMusic}>
                      <span
                        class="yt-dearrow-original-sibling hidden"
                        style={{ display: 'none' }}
                        aria-hidden="true"
                      >
                        {wOrig()}
                      </span>
                    </Show>

                    <Show when={wState().hasDearrow && !watchVid().isMusic}>
                      <div class="cbTitleButtonContainer inline-flex items-center gap-1 flex-shrink-0">
                        <button
                          type="button"
                          draggable={false}
                          data-testid="sim-watch-dearrow-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onClickDearrowButton(watchVid());
                          }}
                          class={`cbShowOriginal cbButton cbTitleButton inline-flex items-center justify-center p-1 rounded-full transition-colors border bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85 cursor-pointer ${
                            wState().decision.mode === 'original' ||
                            props.dearrowToggledOriginal[watchVid().id]
                              ? 'cbOriginalShown'
                              : ''
                          }`}
                          title={
                            wState().decision.mode === 'ai'
                              ? 'DeArrow: Show DeArrow title & thumbnail'
                              : wState().decision.mode === 'original' ||
                                props.dearrowToggledOriginal[watchVid().id]
                              ? 'DeArrow: Show DeArrow title & thumbnail'
                              : 'Show Original Details'
                          }
                          aria-label="DeArrow Show Original Details (Watch Page)"
                        >
                          <RefreshCw class="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </Show>

                    <Show when={!watchVid().isMusic}>
                      <>
                        <button
                          type="button"
                          data-testid="sim-watch-alt-title-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onToggleCardTitle(watchVid().id, watchVid());
                          }}
                          class={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-alt-title-btn flex-shrink-0 cursor-pointer ${
                            wState().decision.mode === 'ai'
                              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 hover:opacity-90'
                              : wState().decision.mode === 'dearrow'
                              ? 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-tertiary)]/40 hover:opacity-90'
                              : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                          }`}
                          title={
                            wState().decision.mode === 'ai'
                              ? wState().hasDearrow
                                ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
                                : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)'
                              : wState().decision.mode === 'dearrow'
                              ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
                              : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)'
                          }
                          aria-label={`Switch watch title mode for ${watchVid().channel}`}
                        >
                          <Switch fallback={<FileText class="w-3.5 h-3.5" />}>
                            <Match when={wState().decision.mode === 'ai'}>
                              <Sparkles class="w-3.5 h-3.5" />
                            </Match>
                            <Match when={wState().decision.mode === 'dearrow'}>
                              <Zap class="w-3.5 h-3.5" />
                            </Match>
                          </Switch>
                        </button>

                        <button
                          type="button"
                          data-testid="sim-watch-regen-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            props.onRegenerateCardTitle(watchVid().id, watchVid());
                          }}
                          class="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-regen-title-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
                          title="Regenerate AI video title & frame"
                          aria-label="Regenerate AI video title on Watch Page"
                        >
                          <RefreshCw class="w-3.5 h-3.5" />
                        </button>
                      </>
                    </Show>
                  </div>
                  <div class="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span>
                      {watchVid().channel} · Mode:{' '}
                      <strong
                        class="text-[var(--md-sys-color-on-surface)]"
                        data-testid="sim-watch-title-mode"
                      >
                        {wState().decision.mode}
                      </strong>
                    </span>
                    <Show when={wState().thumbMode === 'video_frame' && wState().frameSelection}>
                      {(fs) => (
                        <span class="text-[11px] font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                          · {fs().reason}
                        </span>
                      )}
                    </Show>
                  </div>
                </div>
              </div>
            </div>
          );
        }}
      </Show>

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
              ref={(el) => {
                feedSearchInputEl = el;
              }}
              id="sim-feed-search-input"
              type="text"
              role="searchbox"
              data-testid="feed-search-input"
              value={feedSearchPrefs().query}
              onInput={(e) => updateFeedPrefs({ query: e.currentTarget.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && feedSearchPrefs().query) {
                  e.preventDefault();
                  e.stopPropagation();
                  updateFeedPrefs({ query: '' });
                }
              }}
              placeholder="Filter mock videos by title, channel, or topic..."
              class="w-full pl-10 pr-9 py-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] border border-[var(--md-sys-color-outline-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] transition-colors"
            />
            <Show when={feedSearchPrefs().query.length > 0}>
              <button
                type="button"
                data-testid="feed-search-clear"
                onClick={() => {
                  updateFeedPrefs({ query: '' });
                  feedSearchInputEl?.focus();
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
                value={feedSearchPrefs().topic}
                onChange={(e) => updateFeedPrefs({ topic: e.currentTarget.value })}
                class="m3-select min-w-0 flex-1 max-w-full truncate bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
              >
                <option
                  value="all"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  All topics
                </option>
                <For each={availableTopics()}>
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
                value={feedSearchPrefs().typeFilter}
                onChange={(e) =>
                  updateFeedPrefs({ typeFilter: normalizeFeedTypeFilter(e.currentTarget.value) })
                }
                class="m3-select bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
              >
                <option
                  value="all"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  All videos
                </option>
                <option
                  value="dearrow"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Has DeArrow
                </option>
                <option
                  value="ai_generated"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  AI-made
                </option>
                <option
                  value="has_heatmap"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Most Replayed
                </option>
                <option
                  value="clickbait"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Clickbait original
                </option>
                <option
                  value="music"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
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
                value={feedSearchPrefs().sortBy}
                onChange={(e) =>
                  updateFeedPrefs({ sortBy: normalizeFeedSortOption(e.currentTarget.value) })
                }
                class="m3-select bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
              >
                <option
                  value="default"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Default order
                </option>
                <option
                  value="views_desc"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Most viewed
                </option>
                <option
                  value="duration_desc"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Longest duration
                </option>
                <option
                  value="duration_asc"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Shortest duration
                </option>
                <option
                  value="title_asc"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Title A–Z
                </option>
                <option
                  value="channel_asc"
                  class="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  Channel A–Z
                </option>
              </select>
            </label>
          </div>
        </div>

        <div class="flex items-center justify-between gap-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span data-testid="feed-search-count" class="tabular-nums font-medium">
            {hasActiveSearch()
              ? `Showing ${filteredVideos().length} of ${props.videos.length} mock videos`
              : `Showing all ${props.videos.length} mock videos`}
            {feedSearchPrefs().sortBy !== 'default' ? ' · Sorted' : ''}
          </span>
          <Show when={hasActiveSearch()}>
            <button
              type="button"
              data-testid="feed-filters-reset"
              onClick={() => {
                resetFeedPrefs();
                feedSearchInputEl?.focus();
              }}
              class="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-sys-color-primary)] hover:underline cursor-pointer"
            >
              <RotateCcw class="w-3 h-3" />
              <span>Reset filters</span>
            </button>
          </Show>
        </div>
      </div>

      {/* Video Cards Grid */}
      <Show
        when={filteredVideos().length > 0}
        fallback={
          <div
            data-testid="feed-search-empty"
            class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-8 text-center space-y-3"
          >
            <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
              <Show
                when={feedSearchPrefs().query.trim()}
                fallback="No mock videos match the selected filters"
              >
                No matching mock videos found for &ldquo;{feedSearchPrefs().query.trim()}&rdquo;
              </Show>
            </p>
            <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Try another keyword, clear topic/type filters, or reset all feed filters.
            </p>
            <div>
              <button
                type="button"
                data-testid="feed-search-empty-clear"
                onClick={() => {
                  resetFeedPrefs();
                  feedSearchInputEl?.focus();
                }}
                class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 transition-opacity cursor-pointer"
              >
                <X class="w-3.5 h-3.5" />
                <span>Clear search</span>
              </button>
            </div>
          </div>
        }
      >
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <For each={filteredVideoIds()}>
            {(videoId) => {
              const video = () => filteredVideoMap()[videoId] || props.videos[0];
              const cardState = createMemo(() => resolveCardState(video()));
              const ruleMenuOpen = () => props.ruleMenuOpenId === videoId;

              return (
                <div
                  data-card-video-id={videoId}
                  data-channel-name={video().channel}
                  class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] hover:border-[var(--md-sys-color-outline)] transition-colors flex flex-col group relative shadow-xs"
                >
                  {/* Thumbnail */}
                  <div
                    data-testid="card-thumbnail"
                    data-thumb-mode={cardState().thumbMode}
                    data-frame-source={
                      cardState().thumbMode === 'video_frame'
                        ? cardState().frameSelection?.source || ''
                        : ''
                    }
                    data-frame-ts={
                      cardState().thumbMode === 'video_frame'
                        ? cardState().frameSelection?.tsStr || ''
                        : ''
                    }
                    class="w-full aspect-video bg-slate-950 relative isolate flex items-center justify-center rounded-t-[24px] overflow-hidden"
                  >
                    <img
                      data-testid="card-thumbnail-img"
                      src={cardState().thumbSrc}
                      alt={
                        cardState().thumbMode === 'video_frame' && cardState().frameSelection
                          ? cardState().frameSelection!.reason
                          : `Original thumbnail for ${video().title}`
                      }
                      class="absolute inset-0 w-full h-full object-cover"
                    />
                    <div class="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/25 group-hover:from-black/35 transition-colors pointer-events-none" />
                    <div class="relative z-10 w-12 h-12 rounded-full bg-black/65 flex items-center justify-center text-white group-hover:scale-110 group-hover:bg-[var(--md-sys-color-primary)] group-hover:text-[var(--md-sys-color-on-primary)] transition-all shadow-lg">
                      <Play class="w-5 h-5 fill-current ml-0.5" />
                    </div>
                    <span
                      data-testid="card-duration-label"
                      class="yt-card-duration-label z-10 absolute bottom-2.5 right-2.5 bg-black/80 text-white text-[11px] font-medium font-mono tabular-nums px-2 py-0.5 rounded-full"
                    >
                      {video().duration}
                    </span>
                    <Show when={cardState().thumbMode === 'video_frame' && cardState().frameSelection}>
                      {(fs) => (
                        <span
                          data-testid="card-frame-badge"
                          title={fs().reason}
                          class={`yt-card-frame-badge absolute bottom-2.5 left-2.5 z-10 max-w-[calc(100%-92px)] truncate px-2 py-0.5 rounded-full text-[11px] font-semibold font-mono tabular-nums border shadow-sm ${
                            fs().source === 'most_replayed'
                              ? 'bg-amber-950/90 text-amber-200 border-amber-400/55'
                              : 'bg-slate-950/88 text-sky-200 border-sky-400/45'
                          }`}
                        >
                          {fs().source === 'most_replayed'
                            ? `Most replayed · ${fs().tsStr}`
                            : `Frame · ${fs().tsStr}`}
                        </span>
                      )}
                    </Show>
                    <span class="absolute top-2.5 left-2.5 z-10 bg-black/75 text-white border border-white/15 text-[10px] font-medium px-2.5 py-0.5 rounded-full">
                      {video().badge}
                    </span>
                    <Show when={Boolean(video().isAiGenerated)}>
                      <div
                        data-testid="ai-synthetic-thumb-label"
                        data-tooltip="Ai: content was made with Ai"
                        title="Ai: content was made with Ai"
                        aria-label="Ai: content was made with Ai"
                        tabindex={0}
                        onMouseEnter={() => setHoveredAiThumbId(videoId)}
                        onMouseLeave={() =>
                          setHoveredAiThumbId((prev) => (prev === videoId ? null : prev))
                        }
                        onFocus={() => setHoveredAiThumbId(videoId)}
                        onBlur={() =>
                          setHoveredAiThumbId((prev) => (prev === videoId ? null : prev))
                        }
                        class="yt-ai-synthetic-thumb-label absolute top-2.5 right-2.5 z-20 bg-black/80 text-white text-[11px] font-medium font-mono tabular-nums px-2 py-0.5 rounded-full inline-flex items-center cursor-help select-none"
                      >
                        <span>ⓘ AI: synthetic media</span>
                        <Show when={hoveredAiThumbId() === videoId}>
                          <span
                            role="tooltip"
                            data-testid="ai-synthetic-thumb-tooltip"
                            class="absolute top-full right-0 mt-1.5 px-2.5 py-1 rounded-lg bg-black/95 text-white text-[11px] font-sans font-medium whitespace-nowrap border border-white/15 shadow-lg pointer-events-none z-30"
                          >
                            Ai: content was made with Ai
                          </span>
                        </Show>
                      </div>
                    </Show>
                    <Show when={cardState().hasDearrow && !video().isMusic}>
                      <div
                        class={`cbThumbnailButtonContainer absolute ${
                          video().isAiGenerated ? 'top-9' : 'top-2.5'
                        } right-2.5 z-10 flex items-center gap-1 bg-black/75 backdrop-blur-sm border border-indigo-400/50 rounded-full px-2 py-0.5 text-indigo-200 text-[10px]`}
                        title="DeArrow: Thumbnail overlay (no collision with summariser)"
                      >
                        <Zap class="w-3 h-3 text-indigo-300 fill-indigo-300/20" />
                        <span>DeArrow</span>
                      </div>
                    </Show>
                  </div>

                  {/* Metadata & 3-Dot Menu */}
                  <div class="p-4 flex gap-3 flex-1">
                    <div class="w-9 h-9 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex-shrink-0 flex items-center justify-center text-xs font-semibold">
                      {video().channel[0]}
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="flex items-start gap-1.5 flex-wrap relative">
                        <h3
                          class={`font-medium text-sm text-[var(--md-sys-color-on-surface)] line-clamp-2 leading-snug group-hover:text-[var(--md-sys-color-primary)] transition-colors inline yt-card-display-title ${
                            cardState().hasDearrow && !video().isMusic ? 'cbCustomTitle' : ''
                          }`}
                        >
                          {cardState().displayTitle}
                        </h3>
                        <Show when={cardState().hasDearrow && !video().isMusic}>
                          <span
                            class="yt-dearrow-original-sibling hidden"
                            style={{ display: 'none' }}
                            aria-hidden="true"
                          >
                            {video().originalTitle || video().title}
                          </span>
                        </Show>

                        {/* DeArrow Native Title Button Container */}
                        <Show when={cardState().hasDearrow && !video().isMusic}>
                          <div
                            class="cbTitleButtonContainer inline-flex items-center gap-1 flex-shrink-0"
                            title="DeArrow: Show DeArrow / Original title"
                          >
                            <button
                              type="button"
                              draggable={false}
                              onClick={(e) => {
                                e.stopPropagation();
                                props.onClickDearrowButton(video());
                              }}
                              class={`cbShowOriginal cbButton cbTitleButton inline-flex items-center justify-center p-1 rounded-full transition-colors border bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85 cursor-pointer ${
                                cardState().decision.mode === 'original' ||
                                props.dearrowToggledOriginal[videoId]
                                  ? 'cbOriginalShown'
                                  : ''
                              }`}
                              title={
                                cardState().decision.mode === 'ai'
                                  ? 'DeArrow: Show DeArrow title'
                                  : cardState().decision.mode === 'original' ||
                                    props.dearrowToggledOriginal[videoId]
                                  ? 'DeArrow: Show DeArrow title'
                                  : 'Show Original Details'
                              }
                              aria-label="DeArrow Show Original Details"
                            >
                              <RefreshCw class="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </Show>

                        {/* Alternative Title Toggle + Regenerate + Per-Channel Rule Selector */}
                        <Show
                          when={!video().isMusic}
                          fallback={
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                props.onToggleCardTitle(videoId, video(), true);
                              }}
                              aria-label={`Manually generate or toggle AI title for ${video().channel}`}
                              aria-pressed={props.cardTitleModes[videoId] === 'ai'}
                              class={`inline-flex items-center justify-center p-1 rounded-full border cursor-pointer yt-music-exempt-icon flex-shrink-0 transition-colors ${
                                props.cardTitleModes[videoId] === 'ai'
                                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40'
                                  : 'text-[var(--md-sys-color-tertiary)] bg-[var(--md-sys-color-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85'
                              }`}
                              title={
                                props.cardTitleModes[videoId] === 'ai'
                                  ? 'Music video: Showing manually generated AI title (Click to revert to original)'
                                  : 'Music video (exempt from title replacement) — Click to manually generate AI summary title'
                              }
                            >
                              <Music class="w-3.5 h-3.5" />
                            </button>
                          }
                        >
                          <>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                props.onToggleCardTitle(videoId, video());
                              }}
                              class={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-alt-title-btn flex-shrink-0 cursor-pointer ${
                                cardState().decision.mode === 'ai'
                                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 hover:opacity-90'
                                  : cardState().decision.mode === 'dearrow'
                                  ? 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-tertiary)]/40 hover:opacity-90'
                                  : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                              }`}
                              title={
                                cardState().decision.mode === 'ai'
                                  ? cardState().hasDearrow
                                    ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
                                    : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)'
                                  : cardState().decision.mode === 'dearrow'
                                  ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
                                  : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)'
                              }
                              aria-label={`Switch title mode for ${video().channel}`}
                            >
                              <Switch fallback={<FileText class="w-3.5 h-3.5" />}>
                                <Match when={cardState().decision.mode === 'ai'}>
                                  <Sparkles class="w-3.5 h-3.5" />
                                </Match>
                                <Match when={cardState().decision.mode === 'dearrow'}>
                                  <Zap class="w-3.5 h-3.5" />
                                </Match>
                              </Switch>
                            </button>

                            <button
                              type="button"
                              data-testid="regen-title-btn"
                              onClick={(e) => {
                                e.stopPropagation();
                                props.onRegenerateCardTitle(videoId, video());
                              }}
                              class="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-regen-title-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
                              title="Regenerate AI video title"
                              aria-label={`Regenerate AI video title for ${video().channel}`}
                            >
                              <RefreshCw class="w-3.5 h-3.5" />
                            </button>

                            {/* FEAT-02 Per-Channel Auto-Title Rule Button & Inline Menu */}
                            <div class="relative inline-flex">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  props.setActiveMenuId(null);
                                  props.setRuleMenuOpenId((prev) =>
                                    prev === videoId ? null : videoId
                                  );
                                }}
                                data-channel-rule={cardState().decision.rule}
                                aria-expanded={ruleMenuOpen()}
                                aria-label={`Channel title rule for ${video().channel}`}
                                title={
                                  cardState().decision.rule === 'exempt'
                                    ? `Channel rule: Exempt (${video().channel} keeps original / DeArrow)`
                                    : cardState().decision.rule === 'force_ai'
                                    ? `Channel rule: Always AI (${video().channel} prefers AI title)`
                                    : `Channel title rule for ${video().channel}: Default (click to configure)`
                                }
                                class={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-channel-rule-btn flex-shrink-0 cursor-pointer ${
                                  cardState().decision.rule === 'exempt'
                                    ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]/40 hover:opacity-90'
                                    : cardState().decision.rule === 'force_ai'
                                    ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/40 hover:opacity-90'
                                    : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                                }`}
                              >
                                <Shield class="w-3.5 h-3.5" />
                              </button>

                              <Show when={ruleMenuOpen()}>
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  role="menu"
                                  aria-label={`Auto-title rule options for ${video().channel}`}
                                  class="yt-channel-rule-menu absolute right-0 top-8 w-60 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-1.5 z-20 text-xs text-[var(--md-sys-color-on-surface)] space-y-0.5"
                                >
                                  <div class="px-2.5 py-1 text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] border-b border-[var(--md-sys-color-outline-variant)] mb-1 truncate">
                                    Channel rule: {video().channel}
                                  </div>
                                  <For each={CHANNEL_RULE_MENU_OPTIONS}>
                                    {(opt) => (
                                      <button
                                        type="button"
                                        role="menuitemradio"
                                        aria-checked={cardState().decision.rule === opt.id}
                                        data-rule-option={opt.id}
                                        onClick={() =>
                                          props.onSetChannelTitleRule(video().channel, opt.id)
                                        }
                                        class={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                          cardState().decision.rule === opt.id
                                            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] font-semibold'
                                            : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]'
                                        }`}
                                      >
                                        <span>{opt.label}</span>
                                        <Show when={cardState().decision.rule === opt.id}>
                                          <span aria-hidden="true">✓</span>
                                        </Show>
                                      </button>
                                    )}
                                  </For>
                                </div>
                              </Show>
                            </div>
                          </>
                        </Show>

                        <button
                          type="button"
                          data-testid="card-compare-titles-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            setCompareModalVideoId(videoId);
                          }}
                          title={`Compare Original, DeArrow & AI titles for ${video().channel}`}
                          aria-label={`Compare titles for ${video().channel}`}
                          class="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-compare-titles-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
                        >
                          <Scale class="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div class="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1">
                        <span>{video().channel}</span>
                        <Show when={cardState().decision.rule !== 'default' && !video().isMusic}>
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              class={
                                cardState().decision.rule === 'exempt'
                                  ? 'text-[var(--md-sys-color-warning)] font-medium'
                                  : 'text-[var(--md-sys-color-success)] font-medium'
                              }
                            >
                              {cardState().decision.rule === 'exempt'
                                ? 'Rule: Exempt'
                                : 'Rule: Always AI'}
                            </span>
                          </>
                        </Show>
                      </div>
                      <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
                        {video().views}
                      </p>
                      <Show when={video().renderAiBadge ?? video().isAiGenerated}>
                        <div class="mt-1.5 ytBadgeSupportedRendererHost">
                          <span class="ytMetadataBadgeRendererHost inline-flex items-center">
                            <span
                              class="ytBadgeShapeHost ytBadgeShapeDefault ytBadgeShapeModern ytBadgeShapeTypography inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium"
                              role="img"
                              aria-label="AI: Content was made with AI"
                            >
                              <span
                                class="ytBadgeShapeIcon inline-flex items-center"
                                aria-hidden="true"
                              >
                                <svg
                                  xmlns="http://www.w3.org/2000/svg"
                                  height="12"
                                  viewBox="0 0 12 12"
                                  width="12"
                                  aria-hidden="true"
                                  class="fill-current"
                                >
                                  <path d="M6 .5a5.5 5.5 0 110 11 5.5 5.5 0 010-11Zm0 1a4.5 4.5 0 100 9 4.5 4.5 0 000-9Zm.5 6H7a.5.5 0 010 1H5a.5.5 0 010-1h.5V6h-.25a.5.5 0 010-1H6.5v2.5ZM6 3.375a.625.625 0 110 1.25.625.625 0 010-1.25Z" />
                                </svg>
                              </span>
                              <span class="ytBadgeShapeText" aria-hidden="true">
                                AI
                              </span>
                            </span>
                          </span>
                        </div>
                      </Show>
                    </div>

                    {/* 3-Dot Action Button */}
                    <div class="relative">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          props.setRuleMenuOpenId(null);
                          props.setActiveMenuId(props.activeMenuId === videoId ? null : videoId);
                        }}
                        class="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer"
                        title="Action menu"
                      >
                        <span class="text-lg leading-none font-bold">⋮</span>
                      </button>

                      <Show when={props.activeMenuId === videoId}>
                        <div
                          onClick={(e) => e.stopPropagation()}
                          class="absolute right-0 top-8 w-56 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl py-1.5 z-20 text-xs text-[var(--md-sys-color-on-surface)]"
                        >
                          <div class="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                            <Layers class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                            <span>Save to playlist</span>
                          </div>

                          <div
                            onClick={() => props.onOpenVideoWindow(video())}
                            class="px-3.5 py-2.5 bg-[var(--md-sys-color-primary-container)] hover:opacity-95 text-[var(--md-sys-color-on-primary-container)] font-medium cursor-pointer flex items-center gap-2.5 border-y border-[var(--md-sys-color-outline-variant)] transition-opacity"
                          >
                            <Sparkles class="w-5 h-5" />
                            <span class="text-[15px] font-medium tracking-tight">Summarize</span>
                            <span class="ml-auto text-[10px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] px-2 py-0.5 rounded-full font-mono">
                              Gemini
                            </span>
                          </div>

                          <div class="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                            <span class="text-sm">↓</span>
                            <span>Download</span>
                          </div>
                          <div class="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                            <Clock class="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                            <span>Watch later</span>
                          </div>
                        </div>
                      </Show>
                    </div>
                  </div>
                </div>
              );
            }}
          </For>
        </div>
      </Show>

      <TitleComparisonModal
        isOpen={Boolean(compareModalVideoId())}
        videos={props.videos}
        selectedVideoId={compareModalVideoId() || props.videos[0]?.id || ''}
        onSelectVideoId={setCompareModalVideoId}
        onClose={() => setCompareModalVideoId(null)}
        dearrowSimulated={props.dearrowSimulated}
        altTitlesEnabled={props.altTitlesEnabled}
        altTitleMode={props.altTitleMode}
        channelTitleRules={props.channelTitleRules}
        cardTitleModes={props.cardTitleModes}
        dearrowToggledOriginal={props.dearrowToggledOriginal}
        onApplyCardMode={handleApplyModeFallback}
        onRegenerateCardTitle={props.onRegenerateCardTitle}
        onSetChannelTitleRule={props.onSetChannelTitleRule}
      />
    </>
  );
};
