import React from 'react';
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
} from 'lucide-react';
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
  setRuleMenuOpenId: React.Dispatch<React.SetStateAction<string | null>>;
  dearrowToggledOriginal: Record<string, boolean>;
  onClickDearrowButton: (video: MockVideo) => void;
  cardTitleModes: Record<string, 'original' | 'dearrow' | 'ai'>;
  cardFrameSelections?: Record<string, ResolvedVideoFrameSelection>;
  onToggleCardTitle: (videoId: string, video: MockVideo, allowMusicManual?: boolean) => void;
  onApplyCardTitleMode?: (video: MockVideo, mode: 'original' | 'dearrow' | 'ai') => void;
  onRegenerateCardTitle: (videoId: string, video: MockVideo) => void;
  activeMenuId: string | null;
  setActiveMenuId: React.Dispatch<React.SetStateAction<string | null>>;
  onOpenVideoWindow: (video: MockVideo) => void;
}

export const FeedSimulatorGrid: React.FC<FeedSimulatorGridProps> = ({
  videos,
  appThemeMode,
  effectiveTheme,
  onSetAppThemeMode,
  altTitlesEnabled,
  onSetAltTitlesEnabled,
  altTitleMode,
  onSetAltTitleMode,
  currentSimPage,
  onSetCurrentSimPage,
  dearrowSimulated,
  onSetDearrowSimulated,
  simulatedYouTubeTheme,
  onSetSimulatedYouTubeTheme,
  historyTabVisibility,
  onSetHistoryTabVisibility,
  summaryPersona,
  onSetSummaryPersona,
  channelTitleRules,
  onSetChannelTitleRule,
  ruleMenuOpenId,
  setRuleMenuOpenId,
  dearrowToggledOriginal,
  onClickDearrowButton,
  cardTitleModes,
  cardFrameSelections = {},
  onToggleCardTitle,
  onApplyCardTitleMode,
  onRegenerateCardTitle,
  activeMenuId,
  setActiveMenuId,
  onOpenVideoWindow
}) => {
  const [hoveredAiThumbId, setHoveredAiThumbId] = React.useState<string | null>(null);
  const [compareModalVideoId, setCompareModalVideoId] = React.useState<string | null>(null);
  const [feedSearchPrefs, setFeedSearchPrefs] = React.useState<FeedSearchPrefs>(() => {
    try {
      const raw = safeSimGetString(getBrowserLocalStorage(), FEED_SEARCH_PREFS_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_FEED_SEARCH_PREFS };
      return normalizeFeedSearchPrefs(JSON.parse(raw));
    } catch {
      return { ...DEFAULT_FEED_SEARCH_PREFS };
    }
  });
  const feedSearchInputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    safeSimSetString(
      getBrowserLocalStorage(),
      FEED_SEARCH_PREFS_STORAGE_KEY,
      JSON.stringify(feedSearchPrefs)
    );
  }, [feedSearchPrefs]);

  const availableTopics = React.useMemo(() => collectFeedTopics(videos), [videos]);
  const filteredVideos = React.useMemo(
    () => filterAndSortMockVideos(videos, feedSearchPrefs),
    [videos, feedSearchPrefs]
  );
  const hasActiveSearch = hasActiveFeedSearchPrefs(feedSearchPrefs);
  const updateFeedPrefs = (patch: Partial<FeedSearchPrefs>) => {
    setFeedSearchPrefs((prev) => normalizeFeedSearchPrefs({ ...prev, ...patch }));
  };
  const resetFeedPrefs = () => {
    setFeedSearchPrefs({ ...DEFAULT_FEED_SEARCH_PREFS });
  };
  const handleApplyModeFallback = (video: MockVideo, mode: 'original' | 'dearrow' | 'ai') => {
    if (onApplyCardTitleMode) {
      onApplyCardTitleMode(video, mode);
    } else {
      onToggleCardTitle(video.id, video, Boolean(video.isMusic));
    }
  };
  const isVideoPage = isYouTubeVideoPage(currentSimPage);
  const watchVideoIdMatch = /[?&]v=([^&#]+)/.exec(currentSimPage || '');
  const activeWatchVideoId = watchVideoIdMatch ? watchVideoIdMatch[1] : (videos[0]?.id || '');
  const activeWatchVideo = videos.find((v) => v.id === activeWatchVideoId) || videos[0] || null;

  const resolveCardState = (video: MockVideo) => {
    const formattedDearrowTitle = video.dearrowTitle
      ? formatDeArrowTitle(video.dearrowTitle, { formatMode: 'clean' }) || video.dearrowTitle
      : '';
    const hasDearrow = Boolean(dearrowSimulated && formattedDearrowTitle);
    const dearrowSameAsOriginal = Boolean(
      hasDearrow &&
        isDeArrowTitleSameAsOriginal(video.originalTitle || video.title, formattedDearrowTitle)
    );
    const manualOverride = cardTitleModes[video.id] || null;
    const decision = resolveAutoTitleDecision({
      altTitlesEnabled,
      altTitleMode,
      isMusic: video.isMusic,
      hasDeArrowTitle: hasDearrow,
      dearrowSameAsOriginal,
      channelName: video.channel,
      channelRules: channelTitleRules,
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
      displayTitle = dearrowToggledOriginal[video.id]
        ? (video.originalTitle || video.title)
        : (formattedDearrowTitle || video.title);
    } else if (decision.mode === 'original') {
      displayTitle = video.originalTitle || video.title;
    }

    const isMusicAiActive = Boolean(video.isMusic && manualOverride === 'ai');
    const isShowingAi = decision.mode === 'ai' || isMusicAiActive;
    const frameSelection = cardFrameSelections[video.id] || null;
    const effectiveMode: 'ai' | 'dearrow' | 'original' = isShowingAi
      ? 'ai'
      : decision.mode === 'dearrow' && !dearrowToggledOriginal[video.id]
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
      <div className="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-lg sm:text-xl font-display font-semibold text-[var(--md-sys-color-on-surface)]">
              Interactive YouTube Feed Simulator
            </h1>
            <span className="text-xs text-[var(--md-sys-color-success)] font-semibold">
              Userscript v2.12.0 Active
            </span>
          </div>
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] max-w-2xl">
            Click the 3-dot menu on any video card to test the injected{' '}
            <strong className="text-[var(--md-sys-color-on-surface)]">Summarize</strong> action, inspect per-channel title rules next to any title, or jump directly to timestamped sections inside floating windows.
          </p>
        </div>

        {/* Material You 3-state UI Theme Switcher (System / Light / Dark) */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap">
              UI Theme:
            </span>
            <div
              data-testid="app-theme-toggle"
              role="group"
              aria-label="Material You UI Theme Mode"
              className="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]"
            >
              {(
                [
                  { id: 'system', label: 'System', Icon: Monitor },
                  { id: 'light', label: 'Light', Icon: Sun },
                  { id: 'dark', label: 'Dark', Icon: Moon }
                ] as const
              ).map(({ id, label, Icon }) => {
                const isSelected = appThemeMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    data-app-theme-option={id}
                    aria-pressed={isSelected}
                    onClick={() => onSetAppThemeMode(id)}
                    title={
                      id === 'system'
                        ? `Follow OS theme (currently ${effectiveTheme})`
                        : `Switch UI to ${label} mode`
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isSelected
                        ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold shadow-xs'
                        : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Alternative AI Titles, DeArrow & Global Simulator Controls */}
      <div className="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0 mt-0.5">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="font-semibold text-sm text-[var(--md-sys-color-on-surface)]">
                Alternative Non-Clickbait AI Titles
              </span>
              <span className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                ON by default · Yields to DeArrow · Per-channel rules persisted
              </span>
            </div>
            <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-0.5 max-w-2xl">
              Generates concise factual titles (strictly &le; 150 chars). Use the shield button next to any card title to configure per-channel Exempt or Always AI rules.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Simulated YouTube Page Context (Home Feed vs Video Page) */}
          <div
            data-testid="sim-page-toggle"
            role="group"
            aria-label="Simulated YouTube page context"
            className="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]"
          >
            <button
              type="button"
              data-sim-page="home"
              aria-pressed={!isVideoPage}
              onClick={() => onSetCurrentSimPage('/')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                !isVideoPage
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Home Feed
            </button>
            <button
              type="button"
              data-sim-page="video"
              aria-pressed={isVideoPage}
              onClick={() => onSetCurrentSimPage('/watch?v=D_clickbait_chip')}
              className={`px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                isVideoPage
                  ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
              }`}
            >
              Video Page
            </button>
          </div>

          {/* Global Auto-Title Setting (3-way mode + checkbox parity) */}
          <label className="flex items-center gap-2 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-2 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] transition-colors">
            <input
              type="checkbox"
              checked={altTitleMode === 'on'}
              onChange={(e) => onSetAltTitlesEnabled(e.target.checked)}
              aria-label="Alternative AI Titles Setting"
              className="rounded accent-[var(--md-sys-color-primary)] focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5 cursor-pointer yt-alt-titles-setting-toggle"
            />
            <span className="text-xs font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
              Alternative AI Titles Setting
            </span>
          </label>
          <div
            role="group"
            aria-label="AI Title Mode"
            className="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]"
          >
            {(
              [
                { id: 'on', label: 'Auto' },
                { id: 'manual', label: 'Manual' },
                { id: 'off', label: 'Off' }
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                data-feed-alt-title-mode={opt.id}
                aria-pressed={altTitleMode === opt.id}
                onClick={() => onSetAltTitleMode(opt.id)}
                className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  altTitleMode === opt.id
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {/* DeArrow Simulation Toggle */}
          <label className="flex items-center gap-2 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-2 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:border-[var(--md-sys-color-outline)] transition-colors">
            <input
              type="checkbox"
              checked={dearrowSimulated}
              onChange={(e) => onSetDearrowSimulated(e.target.checked)}
              className="rounded accent-[var(--md-sys-color-primary)] focus:ring-0 focus:ring-offset-0 w-3.5 h-3.5 cursor-pointer"
            />
            <span className="text-xs font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
              Simulate DeArrow Installed
            </span>
          </label>

          {/* YouTube Theme Simulation Toggle */}
          <button
            type="button"
            onClick={() => onSetSimulatedYouTubeTheme(simulatedYouTubeTheme === 'dark' ? 'light' : 'dark')}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              simulatedYouTubeTheme === 'dark'
                ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-90'
                : 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]/40 hover:opacity-90'
            }`}
            title="Toggle YouTube theme between Dark and Light mode to test automatic Reader View synchronization"
          >
            {simulatedYouTubeTheme === 'dark' ? (
              <>
                <Moon className="w-3.5 h-3.5" />
                <span>YouTube: Dark Mode</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5" />
                <span>YouTube: Light Mode</span>
              </>
            )}
          </button>

          {/* Summary Persona Default */}
          <label className="flex items-center gap-2 max-w-full min-w-0 bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] text-xs">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] flex-shrink-0" />
            <span className="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">Persona:</span>
            <select
              aria-label="Default Summary Persona"
              value={summaryPersona}
              onChange={(e) => onSetSummaryPersona(normalizeSummaryPersona(e.target.value))}
              className="m3-select min-w-0 flex-1 max-w-full bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-0.5 text-xs focus:outline-none cursor-pointer yt-global-persona-select"
            >
              {(Object.keys(SUMMARY_PERSONA_PRESETS) as SummaryPersona[]).map((key) => (
                <option
                  key={key}
                  value={key}
                  className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                >
                  {SUMMARY_PERSONA_PRESETS[key].label}
                </option>
              ))}
            </select>
          </label>

          {/* History Dock Tab Visibility Setting */}
          <label className="flex items-center gap-2 max-w-full min-w-0 bg-[var(--md-sys-color-surface-container-high)] px-3.5 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] text-xs">
            <Clock className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] flex-shrink-0" />
            <span className="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">
              History tab:
            </span>
            <select
              aria-label="History dock tab visibility"
              value={historyTabVisibility}
              onChange={(e) => onSetHistoryTabVisibility(normalizeHistoryTabVisibility(e.target.value))}
              className="m3-select min-w-0 flex-1 max-w-full truncate bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-2.5 py-0.5 text-xs focus:outline-none cursor-pointer yt-history-visibility-select"
            >
              <option
                value="always"
                className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
              >
                Always shown
              </option>
              <option
                value="with_tabs"
                className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
              >
                Only with open/minimized tabs
              </option>
              <option
                value="never"
                className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
              >
                Never shown
              </option>
            </select>
          </label>

          {/* Launch DeArrow & AI Title Comparison Lab */}
          <button
            type="button"
            data-testid="open-title-comparison-btn"
            onClick={() => setCompareModalVideoId(activeWatchVideo?.id || videos[0]?.id || null)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-full border border-[var(--md-sys-color-primary)]/40 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
            title="Compare Original, DeArrow, and AI titles side-by-side"
          >
            <Scale className="w-3.5 h-3.5" />
            <span>Compare Titles</span>
          </button>
        </div>
      </div>

      {/* Simulated Watch Page Metadata Header (active when Video Page context is selected) */}
      {isVideoPage && activeWatchVideo && (() => {
        const wState = resolveCardState(activeWatchVideo);
        const wOrig = activeWatchVideo.originalTitle || activeWatchVideo.title;
        return (
          <div
            data-testid="sim-watch-page-header"
            className="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-4 sm:p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)]">
                Simulated YouTube Watch Page Header
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {videos
                  .filter((v, idx) => idx < 4 || v.id === 'D_dearrow_format_copy')
                  .map((v) => (
                  <button
                    key={v.id}
                    type="button"
                    data-sim-watch-video={v.id}
                    onClick={() => onSetCurrentSimPage(`/watch?v=${v.id}`)}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-medium border cursor-pointer transition-colors ${
                      activeWatchVideo.id === v.id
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
                ))}
              </div>
            </div>

            <div className="ytd-watch-metadata flex flex-col md:flex-row gap-4 items-start" data-watch-video-id={activeWatchVideo.id}>
              {/* Paired Watch Page Poster / Frame Preview */}
              <div
                data-testid="sim-watch-thumbnail"
                data-thumb-mode={wState.thumbMode}
                data-frame-source={wState.thumbMode === 'video_frame' ? wState.frameSelection?.source || '' : ''}
                data-frame-ts={wState.thumbMode === 'video_frame' ? wState.frameSelection?.tsStr || '' : ''}
                className="w-full md:w-56 aspect-video rounded-2xl overflow-hidden border border-[var(--md-sys-color-outline-variant)] relative flex-shrink-0 bg-slate-900"
              >
                <img
                  src={wState.thumbSrc}
                  alt={
                    wState.thumbMode === 'video_frame' && wState.frameSelection
                      ? `${wState.frameSelection.reason}`
                      : `Original thumbnail for ${activeWatchVideo.channel}`
                  }
                  className="w-full h-full object-cover block"
                />
                {wState.thumbMode === 'video_frame' && wState.frameSelection && (
                  <span
                    data-testid="sim-watch-frame-badge"
                    className={`absolute bottom-2 left-2 px-2 py-0.5 rounded-full text-[10px] font-semibold font-mono tabular-nums border shadow-sm ${
                      wState.frameSelection.source === 'most_replayed'
                        ? 'bg-amber-950/90 text-amber-200 border-amber-400/50'
                        : 'bg-slate-950/90 text-sky-200 border-sky-400/45'
                    }`}
                    title={wState.frameSelection.reason}
                  >
                    {wState.frameSelection.source === 'most_replayed'
                      ? `Most replayed · ${wState.frameSelection.tsStr}`
                      : `Frame · ${wState.frameSelection.tsStr}`}
                  </span>
                )}
                <span className="absolute bottom-2 right-2 bg-black/80 text-white text-[10px] font-medium font-mono tabular-nums px-1.5 py-0.5 rounded-full">
                  {activeWatchVideo.duration}
                </span>
              </div>

              <div className="flex-1 min-w-0">
              <div id="title" className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-display font-semibold text-[var(--md-sys-color-on-surface)] inline">
                  <span
                    className={
                      wState.hasDearrow && !activeWatchVideo.isMusic
                        ? 'cbCustomTitle sim-watch-display-title'
                        : 'sim-watch-display-title'
                    }
                  >
                    {wState.displayTitle}
                  </span>
                </h1>
                {wState.hasDearrow && !activeWatchVideo.isMusic && (
                  <span className="yt-dearrow-original-sibling hidden" style={{ display: 'none' }} aria-hidden="true">
                    {wOrig}
                  </span>
                )}

                {wState.hasDearrow && !activeWatchVideo.isMusic && (
                  <div className="cbTitleButtonContainer inline-flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      draggable={false}
                      data-testid="sim-watch-dearrow-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onClickDearrowButton(activeWatchVideo);
                      }}
                      className={`cbShowOriginal cbButton cbTitleButton inline-flex items-center justify-center p-1 rounded-full transition-colors border bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85 cursor-pointer ${
                        wState.decision.mode === 'original' || dearrowToggledOriginal[activeWatchVideo.id]
                          ? 'cbOriginalShown'
                          : ''
                      }`}
                      title={
                        wState.decision.mode === 'ai'
                          ? 'DeArrow: Show DeArrow title & thumbnail'
                          : wState.decision.mode === 'original' || dearrowToggledOriginal[activeWatchVideo.id]
                            ? 'DeArrow: Show DeArrow title & thumbnail'
                            : 'Show Original Details'
                      }
                      aria-label="DeArrow Show Original Details (Watch Page)"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {!activeWatchVideo.isMusic && (
                  <>
                    <button
                      type="button"
                      data-testid="sim-watch-alt-title-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleCardTitle(activeWatchVideo.id, activeWatchVideo);
                      }}
                      className={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-alt-title-btn flex-shrink-0 cursor-pointer ${
                        wState.decision.mode === 'ai'
                          ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 hover:opacity-90'
                          : wState.decision.mode === 'dearrow'
                          ? 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-tertiary)]/40 hover:opacity-90'
                          : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                      }`}
                      title={
                        wState.decision.mode === 'ai'
                          ? wState.hasDearrow
                            ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
                            : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)'
                          : wState.decision.mode === 'dearrow'
                          ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
                          : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)'
                      }
                      aria-label={`Switch watch title mode for ${activeWatchVideo.channel}`}
                    >
                      {wState.decision.mode === 'ai' ? (
                        <Sparkles className="w-3.5 h-3.5" />
                      ) : wState.decision.mode === 'dearrow' ? (
                        <Zap className="w-3.5 h-3.5" />
                      ) : (
                        <FileText className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      type="button"
                      data-testid="sim-watch-regen-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        onRegenerateCardTitle(activeWatchVideo.id, activeWatchVideo);
                      }}
                      className="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-regen-title-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
                      title="Regenerate AI video title & frame"
                      aria-label="Regenerate AI video title on Watch Page"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </>
                )}
              </div>
              <div className="text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>
                  {activeWatchVideo.channel} · Mode: <strong className="text-[var(--md-sys-color-on-surface)]" data-testid="sim-watch-title-mode">{wState.decision.mode}</strong>
                </span>
                {wState.thumbMode === 'video_frame' && wState.frameSelection && (
                  <span className="text-[11px] font-mono tabular-nums text-[var(--md-sys-color-primary)]">
                    · {wState.frameSelection.reason}
                  </span>
                )}
              </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Mock Feed Keyword Search, Filter & Sort Bar (Persisted) */}
      <div className="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[20px] px-4 py-3 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xl">
            <label htmlFor="sim-feed-search-input" className="sr-only">
              Filter mock videos by keyword
            </label>
            <Search
              className="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              ref={feedSearchInputRef}
              id="sim-feed-search-input"
              type="text"
              role="searchbox"
              data-testid="feed-search-input"
              value={feedSearchPrefs.query}
              onChange={(e) => updateFeedPrefs({ query: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && feedSearchPrefs.query) {
                  e.preventDefault();
                  e.stopPropagation();
                  updateFeedPrefs({ query: '' });
                }
              }}
              placeholder="Filter mock videos by title, channel, or topic..."
              className="w-full pl-10 pr-9 py-2 rounded-full bg-[var(--md-sys-color-surface-container-high)] text-sm text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] border border-[var(--md-sys-color-outline-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] transition-colors"
            />
            {feedSearchPrefs.query.length > 0 && (
              <button
                type="button"
                data-testid="feed-search-clear"
                onClick={() => {
                  updateFeedPrefs({ query: '' });
                  feedSearchInputRef.current?.focus();
                }}
                aria-label="Clear mock video search"
                title="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] transition-colors cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label className="flex items-center gap-1.5 max-w-full min-w-0 bg-[var(--md-sys-color-surface-container-high)] px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)]">
              <span className="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">
                Topic:
              </span>
              <select
                aria-label="Filter mock videos by topic"
                data-testid="feed-topic-filter"
                value={feedSearchPrefs.topic}
                onChange={(e) => updateFeedPrefs({ topic: e.target.value })}
                className="m3-select min-w-0 flex-1 max-w-full truncate bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">
                  All topics
                </option>
                {availableTopics.map((topic) => (
                  <option
                    key={topic}
                    value={topic}
                    className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]"
                  >
                    {topic}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex items-center gap-1.5 bg-[var(--md-sys-color-surface-container-high)] px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)]">
              <span className="text-[var(--md-sys-color-on-surface-variant)] font-medium whitespace-nowrap">
                Type:
              </span>
              <select
                aria-label="Filter mock videos by type"
                data-testid="feed-type-filter"
                value={feedSearchPrefs.typeFilter}
                onChange={(e) => updateFeedPrefs({ typeFilter: normalizeFeedTypeFilter(e.target.value) })}
                className="m3-select bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">All videos</option>
                <option value="dearrow" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Has DeArrow</option>
                <option value="ai_generated" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">AI-made</option>
                <option value="has_heatmap" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Most Replayed</option>
                <option value="clickbait" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Clickbait original</option>
                <option value="music" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Music</option>
              </select>
            </label>

            <label className="flex items-center gap-1.5 bg-[var(--md-sys-color-surface-container-high)] px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)]">
              <ArrowUpDown className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] flex-shrink-0" aria-hidden="true" />
              <select
                aria-label="Sort mock videos"
                data-testid="feed-sort-select"
                value={feedSearchPrefs.sortBy}
                onChange={(e) => updateFeedPrefs({ sortBy: normalizeFeedSortOption(e.target.value) })}
                className="m3-select bg-transparent text-[var(--md-sys-color-on-surface)] text-xs font-medium focus:outline-none cursor-pointer"
              >
                <option value="default" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Default order</option>
                <option value="views_desc" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Most viewed</option>
                <option value="duration_desc" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Longest duration</option>
                <option value="duration_asc" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Shortest duration</option>
                <option value="title_asc" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Title A–Z</option>
                <option value="channel_asc" className="bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]">Channel A–Z</option>
              </select>
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 text-xs text-[var(--md-sys-color-on-surface-variant)]">
          <span data-testid="feed-search-count" className="tabular-nums font-medium">
            {hasActiveSearch
              ? `Showing ${filteredVideos.length} of ${videos.length} mock videos`
              : `Showing all ${videos.length} mock videos`}
            {feedSearchPrefs.sortBy !== 'default' ? ` · Sorted` : ''}
          </span>
          {hasActiveSearch && (
            <button
              type="button"
              data-testid="feed-filters-reset"
              onClick={() => {
                resetFeedPrefs();
                feedSearchInputRef.current?.focus();
              }}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--md-sys-color-primary)] hover:underline cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Video Cards Grid */}
      {filteredVideos.length === 0 ? (
        <div
          data-testid="feed-search-empty"
          className="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] p-8 text-center space-y-3"
        >
          <p className="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
            {feedSearchPrefs.query.trim()
              ? <>No matching mock videos found for &ldquo;{feedSearchPrefs.query.trim()}&rdquo;</>
              : 'No mock videos match the selected filters'}
          </p>
          <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
            Try another keyword, clear topic/type filters, or reset all feed filters.
          </p>
          <div>
            <button
              type="button"
              data-testid="feed-search-empty-clear"
              onClick={() => {
                resetFeedPrefs();
                feedSearchInputRef.current?.focus();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 transition-opacity cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Clear search</span>
            </button>
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredVideos.map((video) => {
          const {
            decision,
            displayTitle,
            hasDearrow,
            frameSelection,
            thumbMode,
            thumbSrc
          } = resolveCardState(video);
          const ruleMenuOpen = ruleMenuOpenId === video.id;

          return (
            <div
              key={video.id}
              data-card-video-id={video.id}
              data-channel-name={video.channel}
              className="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[24px] hover:border-[var(--md-sys-color-outline)] transition-colors flex flex-col group relative shadow-xs"
            >
              {/* Thumbnail */}
              <div
                data-testid="card-thumbnail"
                data-thumb-mode={thumbMode}
                data-frame-source={thumbMode === 'video_frame' ? frameSelection?.source || '' : ''}
                data-frame-ts={thumbMode === 'video_frame' ? frameSelection?.tsStr || '' : ''}
                className="w-full aspect-video bg-slate-950 relative isolate flex items-center justify-center rounded-t-[24px] overflow-hidden"
              >
                <img
                  data-testid="card-thumbnail-img"
                  src={thumbSrc}
                  alt={
                    thumbMode === 'video_frame' && frameSelection
                      ? frameSelection.reason
                      : `Original thumbnail for ${video.title}`
                  }
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 via-transparent to-black/25 group-hover:from-black/35 transition-colors pointer-events-none"></div>
                <div className="relative z-10 w-12 h-12 rounded-full bg-black/65 flex items-center justify-center text-white group-hover:scale-110 group-hover:bg-[var(--md-sys-color-primary)] group-hover:text-[var(--md-sys-color-on-primary)] transition-all shadow-lg">
                  <Play className="w-5 h-5 fill-current ml-0.5" />
                </div>
                <span
                  data-testid="card-duration-label"
                  className="yt-card-duration-label z-10 absolute bottom-2.5 right-2.5 bg-black/80 text-white text-[11px] font-medium font-mono tabular-nums px-2 py-0.5 rounded-full"
                >
                  {video.duration}
                </span>
                {thumbMode === 'video_frame' && frameSelection && (
                  <span
                    data-testid="card-frame-badge"
                    title={frameSelection.reason}
                    className={`yt-card-frame-badge absolute bottom-2.5 left-2.5 z-10 max-w-[calc(100%-92px)] truncate px-2 py-0.5 rounded-full text-[11px] font-semibold font-mono tabular-nums border shadow-sm ${
                      frameSelection.source === 'most_replayed'
                        ? 'bg-amber-950/90 text-amber-200 border-amber-400/55'
                        : 'bg-slate-950/88 text-sky-200 border-sky-400/45'
                    }`}
                  >
                    {frameSelection.source === 'most_replayed'
                      ? `Most replayed · ${frameSelection.tsStr}`
                      : `Frame · ${frameSelection.tsStr}`}
                  </span>
                )}
                <span className="absolute top-2.5 left-2.5 z-10 bg-black/75 text-white border border-white/15 text-[10px] font-medium px-2.5 py-0.5 rounded-full">
                  {video.badge}
                </span>
                {Boolean(video.isAiGenerated) && (
                  <div
                    data-testid="ai-synthetic-thumb-label"
                    data-tooltip="Ai: content was made with Ai"
                    title="Ai: content was made with Ai"
                    aria-label="Ai: content was made with Ai"
                    tabIndex={0}
                    onMouseEnter={() => setHoveredAiThumbId(video.id)}
                    onMouseLeave={() => setHoveredAiThumbId((prev) => (prev === video.id ? null : prev))}
                    onFocus={() => setHoveredAiThumbId(video.id)}
                    onBlur={() => setHoveredAiThumbId((prev) => (prev === video.id ? null : prev))}
                    className="yt-ai-synthetic-thumb-label absolute top-2.5 right-2.5 z-20 bg-black/80 text-white text-[11px] font-medium font-mono tabular-nums px-2 py-0.5 rounded-full inline-flex items-center cursor-help select-none"
                  >
                    <span>ⓘ AI: synthetic media</span>
                    {hoveredAiThumbId === video.id && (
                      <span
                        role="tooltip"
                        data-testid="ai-synthetic-thumb-tooltip"
                        className="absolute top-full right-0 mt-1.5 px-2.5 py-1 rounded-lg bg-black/95 text-white text-[11px] font-sans font-medium whitespace-nowrap border border-white/15 shadow-lg pointer-events-none z-30"
                      >
                        Ai: content was made with Ai
                      </span>
                    )}
                  </div>
                )}
                {hasDearrow && !video.isMusic && (
                  <div
                    className={`cbThumbnailButtonContainer absolute ${
                      video.isAiGenerated ? 'top-9' : 'top-2.5'
                    } right-2.5 z-10 flex items-center gap-1 bg-black/75 backdrop-blur-sm border border-indigo-400/50 rounded-full px-2 py-0.5 text-indigo-200 text-[10px]`}
                    title="DeArrow: Thumbnail overlay (no collision with summariser)"
                  >
                    <Zap className="w-3 h-3 text-indigo-300 fill-indigo-300/20" />
                    <span>DeArrow</span>
                  </div>
                )}
              </div>

              {/* Metadata & 3-Dot Menu */}
              <div className="p-4 flex gap-3 flex-1">
                <div className="w-9 h-9 rounded-full bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] flex-shrink-0 flex items-center justify-center text-xs font-semibold">
                  {video.channel[0]}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start gap-1.5 flex-wrap relative">
                    <h3
                      className={`font-medium text-sm text-[var(--md-sys-color-on-surface)] line-clamp-2 leading-snug group-hover:text-[var(--md-sys-color-primary)] transition-colors inline yt-card-display-title ${
                        hasDearrow && !video.isMusic ? 'cbCustomTitle' : ''
                      }`}
                    >
                      {displayTitle}
                    </h3>
                    {hasDearrow && !video.isMusic && (
                      <span
                        className="yt-dearrow-original-sibling hidden"
                        style={{ display: 'none' }}
                        aria-hidden="true"
                      >
                        {video.originalTitle || video.title}
                      </span>
                    )}

                    {/* DeArrow Native Title Button Container */}
                    {hasDearrow && !video.isMusic && (
                      <div
                        className="cbTitleButtonContainer inline-flex items-center gap-1 flex-shrink-0"
                        title="DeArrow: Show DeArrow / Original title"
                      >
                        <button
                          type="button"
                          draggable={false}
                          onClick={(e) => {
                            e.stopPropagation();
                            onClickDearrowButton(video);
                          }}
                          className={`cbShowOriginal cbButton cbTitleButton inline-flex items-center justify-center p-1 rounded-full transition-colors border bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85 cursor-pointer ${
                            decision.mode === 'original' || dearrowToggledOriginal[video.id]
                              ? 'cbOriginalShown'
                              : ''
                          }`}
                          title={
                            decision.mode === 'ai'
                              ? 'DeArrow: Show DeArrow title'
                              : decision.mode === 'original' || dearrowToggledOriginal[video.id]
                                ? 'DeArrow: Show DeArrow title'
                                : 'Show Original Details'
                          }
                          aria-label="DeArrow Show Original Details"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}

                    {/* Alternative Title Toggle + Regenerate + Per-Channel Rule Selector */}
                    {!video.isMusic ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleCardTitle(video.id, video);
                          }}
                          className={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-alt-title-btn flex-shrink-0 cursor-pointer ${
                            decision.mode === 'ai'
                              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 hover:opacity-90'
                              : decision.mode === 'dearrow'
                              ? 'bg-[var(--md-sys-color-tertiary-container)] text-[var(--md-sys-color-on-tertiary-container)] border-[var(--md-sys-color-tertiary)]/40 hover:opacity-90'
                              : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                          }`}
                          title={
                            decision.mode === 'ai'
                              ? hasDearrow
                                ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
                                : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)'
                              : decision.mode === 'dearrow'
                              ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
                              : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)'
                          }
                          aria-label={`Switch title mode for ${video.channel}`}
                        >
                          {decision.mode === 'ai' ? (
                            <Sparkles className="w-3.5 h-3.5" />
                          ) : decision.mode === 'dearrow' ? (
                            <Zap className="w-3.5 h-3.5" />
                          ) : (
                            <FileText className="w-3.5 h-3.5" />
                          )}
                        </button>

                        <button
                          type="button"
                          data-testid="regen-title-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRegenerateCardTitle(video.id, video);
                          }}
                          className="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-regen-title-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
                          title="Regenerate AI video title"
                          aria-label={`Regenerate AI video title for ${video.channel}`}
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>

                        {/* FEAT-02 Per-Channel Auto-Title Rule Button & Inline Menu */}
                        <div className="relative inline-flex">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setActiveMenuId(null);
                              setRuleMenuOpenId((prev) => (prev === video.id ? null : video.id));
                            }}
                            data-channel-rule={decision.rule}
                            aria-expanded={ruleMenuOpen}
                            aria-label={`Channel title rule for ${video.channel}`}
                            title={
                              decision.rule === 'exempt'
                                ? `Channel rule: Exempt (${video.channel} keeps original / DeArrow)`
                                : decision.rule === 'force_ai'
                                ? `Channel rule: Always AI (${video.channel} prefers AI title)`
                                : `Channel title rule for ${video.channel}: Default (click to configure)`
                            }
                            className={`inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-channel-rule-btn flex-shrink-0 cursor-pointer ${
                              decision.rule === 'exempt'
                                ? 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] border-[var(--md-sys-color-warning)]/40 hover:opacity-90'
                                : decision.rule === 'force_ai'
                                ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/40 hover:opacity-90'
                                : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                            }`}
                          >
                            <Shield className="w-3.5 h-3.5" />
                          </button>

                          {ruleMenuOpen && (
                            <div
                              onClick={(e) => e.stopPropagation()}
                              role="menu"
                              aria-label={`Auto-title rule options for ${video.channel}`}
                              className="yt-channel-rule-menu absolute right-0 top-8 w-60 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-1.5 z-20 text-xs text-[var(--md-sys-color-on-surface)] space-y-0.5"
                            >
                              <div className="px-2.5 py-1 text-[11px] font-semibold text-[var(--md-sys-color-on-surface-variant)] border-b border-[var(--md-sys-color-outline-variant)] mb-1 truncate">
                                Channel rule: {video.channel}
                              </div>
                              {(
                                [
                                  { id: 'default', label: 'Default (yields to DeArrow)' },
                                  { id: 'exempt', label: 'Exempt (keep original / DeArrow)' },
                                  { id: 'force_ai', label: 'Always AI title' }
                                ] as const
                              ).map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={decision.rule === opt.id}
                                  data-rule-option={opt.id}
                                  onClick={() => onSetChannelTitleRule(video.channel, opt.id)}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                    decision.rule === opt.id
                                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] font-semibold'
                                      : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)]'
                                  }`}
                                >
                                  <span>{opt.label}</span>
                                  {decision.rule === opt.id && <span aria-hidden="true">✓</span>}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleCardTitle(video.id, video, true);
                        }}
                        aria-label={`Manually generate or toggle AI title for ${video.channel}`}
                        aria-pressed={cardTitleModes[video.id] === 'ai'}
                        className={`inline-flex items-center justify-center p-1 rounded-full border cursor-pointer yt-music-exempt-icon flex-shrink-0 transition-colors ${
                          cardTitleModes[video.id] === 'ai'
                            ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40'
                            : 'text-[var(--md-sys-color-tertiary)] bg-[var(--md-sys-color-tertiary-container)] border-[var(--md-sys-color-outline-variant)] hover:opacity-85'
                        }`}
                        title={
                          cardTitleModes[video.id] === 'ai'
                            ? 'Music video: Showing manually generated AI title (Click to revert to original)'
                            : 'Music video (exempt from title replacement) — Click to manually generate AI summary title'
                        }
                      >
                        <Music className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      data-testid="card-compare-titles-btn"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCompareModalVideoId(video.id);
                      }}
                      title={`Compare Original, DeArrow & AI titles for ${video.channel}`}
                      aria-label={`Compare titles for ${video.channel}`}
                      className="inline-flex items-center justify-center p-1 rounded-full transition-colors border yt-compare-titles-btn flex-shrink-0 cursor-pointer bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40"
                    >
                      <Scale className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 text-xs text-[var(--md-sys-color-on-surface-variant)] mt-1">
                    <span>{video.channel}</span>
                    {decision.rule !== 'default' && !video.isMusic && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            decision.rule === 'exempt'
                              ? 'text-[var(--md-sys-color-warning)] font-medium'
                              : 'text-[var(--md-sys-color-success)] font-medium'
                          }
                        >
                          {decision.rule === 'exempt' ? 'Rule: Exempt' : 'Rule: Always AI'}
                        </span>
                      </>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] tabular-nums">{video.views}</p>
                  {(video.renderAiBadge ?? video.isAiGenerated) && (
                    <div className="mt-1.5 ytBadgeSupportedRendererHost">
                      <span className="ytMetadataBadgeRendererHost inline-flex items-center">
                        <span
                          className="ytBadgeShapeHost ytBadgeShapeDefault ytBadgeShapeModern ytBadgeShapeTypography inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium"
                          role="img"
                          aria-label="AI: Content was made with AI"
                        >
                          <span className="ytBadgeShapeIcon inline-flex items-center" aria-hidden="true">
                            <svg
                              xmlns="http://www.w3.org/2000/svg"
                              height="12"
                              viewBox="0 0 12 12"
                              width="12"
                              focusable="false"
                              aria-hidden="true"
                              className="fill-current"
                            >
                              <path d="M6 .5a5.5 5.5 0 110 11 5.5 5.5 0 010-11Zm0 1a4.5 4.5 0 100 9 4.5 4.5 0 000-9Zm.5 6H7a.5.5 0 010 1H5a.5.5 0 010-1h.5V6h-.25a.5.5 0 010-1H6.5v2.5ZM6 3.375a.625.625 0 110 1.25.625.625 0 010-1.25Z" />
                            </svg>
                          </span>
                          <span className="ytBadgeShapeText" aria-hidden="true">
                            AI
                          </span>
                        </span>
                      </span>
                    </div>
                  )}
                </div>

                {/* 3-Dot Action Button */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRuleMenuOpenId(null);
                      setActiveMenuId(activeMenuId === video.id ? null : video.id);
                    }}
                    className="p-1.5 rounded-full hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer"
                    title="Action menu"
                  >
                    <span className="text-lg leading-none font-bold">⋮</span>
                  </button>

                  {activeMenuId === video.id && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="absolute right-0 top-8 w-56 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl py-1.5 z-20 text-xs text-[var(--md-sys-color-on-surface)]"
                    >
                      <div className="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                        <Layers className="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                        <span>Save to playlist</span>
                      </div>

                      <div
                        onClick={() => onOpenVideoWindow(video)}
                        className="px-3.5 py-2.5 bg-[var(--md-sys-color-primary-container)] hover:opacity-95 text-[var(--md-sys-color-on-primary-container)] font-medium cursor-pointer flex items-center gap-2.5 border-y border-[var(--md-sys-color-outline-variant)] transition-opacity"
                      >
                        <Sparkles className="w-5 h-5" />
                        <span className="text-[15px] font-medium tracking-tight">Summarize</span>
                        <span className="ml-auto text-[10px] bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] px-2 py-0.5 rounded-full font-mono">
                          Gemini
                        </span>
                      </div>

                      <div className="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                        <span className="text-sm">↓</span>
                        <span>Download</span>
                      </div>
                      <div className="px-3.5 py-2 hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer flex items-center gap-2.5">
                        <Clock className="w-4 h-4 text-[var(--md-sys-color-on-surface-variant)]" />
                        <span>Watch later</span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
      )}

      <TitleComparisonModal
        isOpen={Boolean(compareModalVideoId)}
        videos={videos}
        selectedVideoId={compareModalVideoId || videos[0]?.id || ''}
        onSelectVideoId={setCompareModalVideoId}
        onClose={() => setCompareModalVideoId(null)}
        dearrowSimulated={dearrowSimulated}
        altTitlesEnabled={altTitlesEnabled}
        altTitleMode={altTitleMode}
        channelTitleRules={channelTitleRules}
        cardTitleModes={cardTitleModes}
        dearrowToggledOriginal={dearrowToggledOriginal}
        onApplyCardMode={handleApplyModeFallback}
        onRegenerateCardTitle={onRegenerateCardTitle}
        onSetChannelTitleRule={onSetChannelTitleRule}
      />
    </>
  );
};
