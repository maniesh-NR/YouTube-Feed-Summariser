import { For, Show, Suspense, createEffect, createMemo, createSignal, lazy, type Component } from 'solid-js';
import { X } from 'lucide-solid';
import {
  applyAiMadePrefix,
  formatDeArrowTitle,
  isDeArrowTitleSameAsOriginal,
  isYouTubeVideoPage,
  resolveAutoTitleDecision
} from '../utils/userscript-helpers';
import {
  collectFeedTopics,
  DEFAULT_FEED_SEARCH_PREFS,
  FEED_SEARCH_PREFS_STORAGE_KEY,
  filterAndSortMockVideos,
  hasActiveFeedSearchPrefs,
  normalizeFeedSearchPrefs,
  type FeedSearchPrefs
} from '../utils/feed-search';
import {
  getBrowserLocalStorage,
  safeSimGetString,
  safeSimSetString
} from '../utils/simulator-storage';
const LazyTitleComparisonModal = lazy(() =>
  import('./TitleComparisonModal').then((mod) => ({ default: mod.TitleComparisonModal }))
);
import {
  getLocalFramePreviewDataUri,
  getLocalOriginalThumbnailDataUri,
  type MockVideo
} from './SimulatorTypes';
import { FeedControlsToolbar } from './feed-simulator/FeedControlsToolbar';
import { FeedVideoCard } from './feed-simulator/FeedVideoCard';
import type { FeedSimulatorGridProps, ResolvedCardState } from './feed-simulator/types';

const LazyFeedWatchPreview = lazy(() =>
  import('./feed-simulator/FeedWatchPreview').then((mod) => ({ default: mod.FeedWatchPreview }))
);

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
  const [compareModalEverOpened, setCompareModalEverOpened] = createSignal(false);
  createEffect(() => {
    if (compareModalVideoId()) setCompareModalEverOpened(true);
  });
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

  const resolveCardState = (video: MockVideo): ResolvedCardState => {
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
      <FeedControlsToolbar
        appThemeMode={props.appThemeMode}
        effectiveTheme={props.effectiveTheme}
        onSetAppThemeMode={props.onSetAppThemeMode}
        isVideoPage={isVideoPage()}
        onSetCurrentSimPage={props.onSetCurrentSimPage}
        altTitleMode={props.altTitleMode}
        onSetAltTitlesEnabled={props.onSetAltTitlesEnabled}
        onSetAltTitleMode={props.onSetAltTitleMode}
        dearrowSimulated={props.dearrowSimulated}
        onSetDearrowSimulated={props.onSetDearrowSimulated}
        simulatedYouTubeTheme={props.simulatedYouTubeTheme}
        onSetSimulatedYouTubeTheme={props.onSetSimulatedYouTubeTheme}
        summaryPersona={props.summaryPersona}
        onSetSummaryPersona={props.onSetSummaryPersona}
        historyTabVisibility={props.historyTabVisibility}
        onSetHistoryTabVisibility={props.onSetHistoryTabVisibility}
        onOpenCompareTitles={() =>
          setCompareModalVideoId(activeWatchVideo()?.id || props.videos[0]?.id || null)
        }
        feedSearchPrefs={feedSearchPrefs()}
        availableTopics={availableTopics()}
        filteredCount={filteredVideos().length}
        totalCount={props.videos.length}
        hasActiveSearch={hasActiveSearch()}
        onUpdateFeedPrefs={updateFeedPrefs}
        onResetFeedPrefs={resetFeedPrefs}
        searchInputRef={(el) => {
          feedSearchInputEl = el;
        }}
        onFocusSearchInput={() => feedSearchInputEl?.focus()}
      />

      <Show when={isVideoPage() && activeWatchVideo()}>
        {(watchVid) => (
          <Suspense fallback={null}>
            <LazyFeedWatchPreview
              videos={props.videos}
              watchVideo={watchVid()}
              resolveCardState={resolveCardState}
              dearrowToggledOriginal={props.dearrowToggledOriginal}
              onSetCurrentSimPage={props.onSetCurrentSimPage}
              onClickDearrowButton={props.onClickDearrowButton}
              onToggleCardTitle={props.onToggleCardTitle}
              onRegenerateCardTitle={props.onRegenerateCardTitle}
            />
          </Suspense>
        )}
      </Show>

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
            {(videoId) => (
              <FeedVideoCard
                videoId={videoId}
                video={filteredVideoMap()[videoId] || props.videos[0]}
                resolveCardState={resolveCardState}
                hoveredAiThumbId={hoveredAiThumbId()}
                setHoveredAiThumbId={setHoveredAiThumbId}
                dearrowToggledOriginal={props.dearrowToggledOriginal}
                onClickDearrowButton={props.onClickDearrowButton}
                cardTitleModes={props.cardTitleModes}
                onToggleCardTitle={props.onToggleCardTitle}
                onRegenerateCardTitle={props.onRegenerateCardTitle}
                ruleMenuOpenId={props.ruleMenuOpenId}
                setRuleMenuOpenId={props.setRuleMenuOpenId}
                onSetChannelTitleRule={props.onSetChannelTitleRule}
                activeMenuId={props.activeMenuId}
                setActiveMenuId={props.setActiveMenuId}
                onOpenCompareModal={setCompareModalVideoId}
                onOpenVideoWindow={props.onOpenVideoWindow}
              />
            )}
          </For>
        </div>
      </Show>

      <Show when={compareModalEverOpened() || Boolean(compareModalVideoId())}>
        <Suspense fallback={null}>
          <LazyTitleComparisonModal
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
        </Suspense>
      </Show>
    </>
  );
};
