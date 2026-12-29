import { Show, Suspense, createEffect, createSignal, lazy, on, onCleanup, onMount } from 'solid-js';
import { AppHeader } from './components/AppHeader';
import { AppSimulatorView } from './components/AppSimulatorView';
import { AppSecondaryOverlays } from './components/AppSecondaryOverlays';
import { useSimWindowDragResize } from './hooks/useSimWindowDragResize';
import { useSimPreferences } from './hooks/useSimPreferences';
import { useSimAltTitles } from './hooks/useSimAltTitles';
import { useSimGenerationActions } from './hooks/useSimGenerationActions';
import { useSimWindowLifecycle } from './hooks/useSimWindowLifecycle';
import { useSimTtsAndPodcastAudio } from './hooks/useSimTtsAndPodcastAudio';
import { useSimVoiceAndPodcastGen } from './hooks/useSimVoiceAndPodcastGen';
import { useSimFollowUpAndTranslate } from './hooks/useSimFollowUpAndTranslate';
import { useSimExports } from './hooks/useSimExports';
import { useSimSettingsTransfer } from './hooks/useSimSettingsTransfer';
import { useSimStorageSync } from './hooks/useSimStorageSync';
import { useSimConfirmDialog } from './hooks/useSimConfirmDialog';
import { useSimWindowSizeAndResponses } from './hooks/useSimWindowSizeAndResponses';
import { useSimUserscriptCopy } from './hooks/useSimUserscriptCopy';
import { useSimViewportAndToasts } from './hooks/useSimViewportAndToasts';
import { useSimThemeAndChrome } from './hooks/useSimThemeAndChrome';
import { useSimOverlayAndHistoryState } from './hooks/useSimOverlayAndHistoryState';
import { useSimGlobalKeyboard } from './hooks/useSimGlobalKeyboard';
import { useSimTtsSignals } from './hooks/useSimTtsSignals';
import { useChatDrawerState } from './hooks/useChatDrawerState';
import { useSimCommandPalette } from './hooks/useSimCommandPalette';
import {
  parseTranscriptCues,
  findTranscriptCueIndexForSeconds,
  normalizeCompactOptionsMap,
  normalizeSummaryPersona,
  normalizePodcastHostCount,
  buildDefaultPodcastHosts,
  resolveEscapeDismissTarget,
  resolveFocusTrapStep,
  resolveWindowKeyboardShortcut,
  type WindowBounds,
  type SummaryPersona,
  type SummaryWindowTitleMode,
  type PodcastHost,
  type PodcastEpisode
} from './utils/userscript-helpers';
import type { FactCheckData, ActiveSeekState } from './components/SimulatorTypes';
import {
  getBrowserLocalStorage,
  loadAllSimPodcasts,
  safeSimSetString
} from './utils/simulator-storage';
import { cleanupSimulatorAsyncOnUnmount } from './utils/simulator-cleanup';
import { DEFAULT_SIM_SUMMARY_OPTS } from './utils/simulator-defaults';

const LazySettingsDocsTabs = lazy(() =>
  import('./components/SettingsDocsTabs').then((mod) => ({ default: mod.SettingsDocsTabs }))
);

export default function App() {
  const [activeTab, setActiveTab] = createSignal<'simulator' | 'code' | 'tests' | 'docs'>('simulator');
  const [openWindows, setOpenWindows] = createSignal<{
    [id: string]: { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' };
  }>({});
  const openWindowsRef: {
    current: Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>;
  } = { current: openWindows() };
  createEffect(() => {
    openWindowsRef.current = openWindows();
  });

  const isMountedRef = { current: true };
  const factCheckSeqRef = { current: {} } as { current: Record<string, number> };
  const factCheckTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const translateSeqRef = { current: {} } as { current: Record<string, number> };
  const translateTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const followUpSeqRef = { current: {} } as { current: Record<string, number> };
  const followUpTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const podcastGenSeqRef = { current: {} } as { current: Record<string, number> };
  const podcastGenTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const podcastInteractSeqRef = { current: {} } as { current: Record<string, number> };
  const podcastInteractTimersRef = { current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> };
  const miscTimersRef = { current: new Set() } as { current: Set<ReturnType<typeof setTimeout>> };

  const [windowBounds, setWindowBounds] = createSignal<Record<string, WindowBounds>>({});
  const [windowZIndices, setWindowZIndices] = createSignal<Record<string, number>>({});
  const [focusedVideoId, setFocusedVideoId] = createSignal<string | null>(null);
  const [focusAnimatingVideoId, setFocusAnimatingVideoId] = createSignal<string | null>(null);
  const focusAnimTimerRef = { current: null } as { current: number | null };
  onMount(() => {
    onCleanup(() => {
      if (focusAnimTimerRef.current !== null) {
        window.clearTimeout(focusAnimTimerRef.current);
      }
    });
  });

  const [windowSizeMap, setWindowSizeMap] = createSignal<Record<string, { width: number; height: number }>>({});
  const [headerOverflowOpen, setHeaderOverflowOpen] = createSignal<Record<string, boolean>>({});
  const [compactOptionsExpanded, setCompactOptionsExpanded] = createSignal<Record<string, boolean>>(
    (() => {
      try {
        const raw = localStorage.getItem('yt_compact_options_expanded');
        return raw ? normalizeCompactOptionsMap(JSON.parse(raw)) : {};
      } catch {
        return {};
      }
    })()
  );
  createEffect(
    on(
      () => [compactOptionsExpanded()],
      () => {
        safeSimSetString(
          getBrowserLocalStorage(),
          'yt_compact_options_expanded',
          JSON.stringify(compactOptionsExpanded())
        );
      }
    )
  );

  const {
    liveAnnouncement,
    liveAnnouncementSeq,
    announceLive,
    viewportSize,
    isFullscreen,
    ttsToasts,
    setTtsToasts,
    ttsToastTimersRef,
    showTtsToast
  } = useSimViewportAndToasts(focusedVideoId);

  const simulatorContainerRef = { current: null } as { current: HTMLDivElement | null };
  const [settingsOpen, setSettingsOpen] = createSignal(false);
  const [quickMenuOpen, setQuickMenuOpen] = createSignal(false);

  const {
    appThemeMode,
    setAppThemeMode,
    effectiveTheme,
    handleSetAppThemeMode,
    uiFormatting,
    setUiFormatting,
    genFormatting,
    setGenFormatting,
    uiAccentColor,
    setUiAccentColor,
    continueAudioOnMinimize,
    setContinueAudioOnMinimize,
    settingsBounds,
    setSettingsBounds
  } = useSimThemeAndChrome(announceLive);

  const [transcriptModes, setTranscriptModes] = createSignal<{ [id: string]: 'fast' | 'deep' }>({});
  const [summaryPersona, setSummaryPersona] = createSignal<SummaryPersona>(
    (() => {
      try {
        return normalizeSummaryPersona(localStorage.getItem('yt_summary_persona'));
      } catch {
        return 'executive';
      }
    })()
  );
  const [windowPersonas, setWindowPersonas] = createSignal<Record<string, SummaryPersona>>({});
  const [followAlong, setFollowAlong] = createSignal<boolean>(
    (() => {
      try {
        return localStorage.getItem('yt_follow_along') !== 'false';
      } catch {
        return true;
      }
    })()
  );
  const [activeSeek, setActiveSeek] = createSignal<Record<string, ActiveSeekState | null>>({});

  const [windowModels, setWindowModels] = createSignal<{ [id: string]: string }>({});
  const [windowFallbackNote, setWindowFallbackNote] = createSignal<{ [id: string]: string | null }>({});
  const [simAskFailure, setSimAskFailure] = createSignal<{ [id: string]: boolean }>({});
  const [activeMenuId, setActiveMenuId] = createSignal<string | null>(null);
  const [copied, setCopied] = createSignal(false);
  const [testRunning, setTestRunning] = createSignal(false);
  const [testOutput, setTestOutput] = createSignal<string | null>(null);

  const [headerTitleModes, setHeaderTitleModes] = createSignal<Record<string, SummaryWindowTitleMode>>({});
  const [factCheckResults, setFactCheckResults] = createSignal<Record<string, FactCheckData | null>>({});
  const [simFactCheckUnavailable, setSimFactCheckUnavailable] = createSignal<Record<string, boolean>>({});
  const [factCheckingMap, setFactCheckingMap] = createSignal<Record<string, boolean>>({});

  const prefs = useSimPreferences(DEFAULT_SIM_SUMMARY_OPTS);
  const chatDrawer = useChatDrawerState();

  const altTitles = useSimAltTitles({
    simulatorContainerRef,
    activeTab,
    openWindows,
    decisionCoordinatorEnabled: prefs.decisionCoordinatorEnabled,
    decisionCoordinatorSessionUnavailable: prefs.decisionCoordinatorSessionUnavailable,
    setHeaderTitleModes,
    announceLive,
    showTtsToast
  });

  const overlayHistory = useSimOverlayAndHistoryState({
    openWindows,
    focusedVideoId,
    effectiveVideos: altTitles.effectiveVideos
  });

  const windowContainerRefs = { current: {} } as { current: Record<string, HTMLDivElement | null> };
  const {
    startVideoDrag,
    startVideoResize,
    createVideoResizeKeyDown,
    createVideoGripKeyDown,
    createOverlayHandlers
  } = useSimWindowDragResize({
    getViewportSize: () => viewportSize(),
    setHistoryBounds: overlayHistory.setHistoryBounds,
    setQuickMenuBounds: overlayHistory.setQuickMenuBounds,
    setSettingsBounds,
    setWindowBounds,
    setWindowSizeMap
  });

  const handleSetDefaultSummaryPersona = (nextPersona: SummaryPersona) => {
    const normalized = normalizeSummaryPersona(nextPersona);
    setSummaryPersona(normalized);
    safeSimSetString(getBrowserLocalStorage(), 'yt_summary_persona', normalized);
  };

  const handleSelectWindowPersona = (videoId: string, nextPersona: SummaryPersona) => {
    const normalized = normalizeSummaryPersona(nextPersona);
    setWindowPersonas((prev) => ({ ...prev, [videoId]: normalized }));
    handleSetDefaultSummaryPersona(normalized);
    announceLive(`Summary persona switched to ${normalized}`);
  };

  const handleToggleFollowAlong = () => {
    setFollowAlong((prev) => {
      const next = !prev;
      safeSimSetString(getBrowserLocalStorage(), 'yt_follow_along', String(next));
      announceLive(next ? 'Transcript follow-along lock enabled' : 'Transcript follow-along lock paused');
      return next;
    });
  };

  const handleSeekTimestamp = (videoId: string, tsStr: string, seconds: number) => {
    const video = altTitles.effectiveVideos().find((v) => v.id === videoId);
    let cueIdx = -1;
    let cueLineIdx: number | null = null;
    if (video) {
      const parsed = parseTranscriptCues(video.transcript, { skipSilence: ttsSignals.skipSilence()[videoId] !== false });
      const idx = findTranscriptCueIndexForSeconds(parsed.cues, seconds);
      if (idx >= 0 && parsed.cues[idx]) {
        cueIdx = idx;
        cueLineIdx = parsed.cues[idx].lineIndex;
      }
    }
    setActiveSeek((prev) => ({
      ...prev,
      [videoId]: { seconds, tsStr, cueIndex: cueIdx >= 0 ? cueIdx : 0, updatedAt: Date.now() }
    }));
    if (cueLineIdx !== null) {
      ttsSignals.setActiveTtsLine((prev) => ({ ...prev, [videoId]: cueLineIdx }));
      ttsSignals.setActiveTtsTs((prev) => ({ ...prev, [videoId]: tsStr }));
    }
    const cleanTs = tsStr.replace(/[\[\]]/g, '');
    showTtsToast(`Jumped to ${cleanTs}`, videoId);
    announceLive(`Jumped to ${cleanTs}`);
  };

  onMount(() => {
    const handleClick = () => {
      setActiveMenuId(null);
      altTitles.setRuleMenuOpenId(null);
      setHeaderOverflowOpen({});
    };
    window.addEventListener('click', handleClick);
    onCleanup(() => window.removeEventListener('click', handleClick));
  });

  const settingsTransfer = useSimSettingsTransfer({
    defaultSummaryOpts: DEFAULT_SIM_SUMMARY_OPTS,
    appThemeMode,
    setAppThemeMode,
    handleSetAppThemeMode,
    uiAccentColor,
    setUiAccentColor,
    uiFormatting,
    setUiFormatting,
    genFormatting,
    setGenFormatting,
    defaultReadabilityTheme: prefs.defaultReadabilityTheme,
    setDefaultReadabilityTheme: prefs.setDefaultReadabilityTheme,
    defaultSyncYouTubeTheme: prefs.defaultSyncYouTubeTheme,
    setDefaultSyncYouTubeTheme: prefs.setDefaultSyncYouTubeTheme,
    defaultSummaryModel: prefs.defaultSummaryModel,
    setDefaultSummaryModel: prefs.setDefaultSummaryModel,
    defaultSummarySource: prefs.defaultSummarySource,
    setDefaultSummarySource: prefs.setDefaultSummarySource,
    summaryPersona,
    handleSetDefaultSummaryPersona,
    outputLanguage: prefs.outputLanguage,
    setOutputLanguage: prefs.setOutputLanguage,
    autoStartSummary: prefs.autoStartSummary,
    setAutoStartSummary: prefs.setAutoStartSummary,
    decisionCoordinatorEnabled: prefs.decisionCoordinatorEnabled,
    setDecisionCoordinatorEnabled: prefs.setDecisionCoordinatorEnabled,
    setDecisionCoordinatorSessionUnavailable: prefs.setDecisionCoordinatorSessionUnavailable,
    translateModel: prefs.translateModel,
    setTranslateModel: prefs.setTranslateModel,
    translateTargetLang: prefs.translateTargetLang,
    setTranslateTargetLang: prefs.setTranslateTargetLang,
    liveFollowUpModel: prefs.liveFollowUpModel,
    setLiveFollowUpModel: prefs.setLiveFollowUpModel,
    summaryDefaults: prefs.summaryDefaults,
    setSummaryDefaults: prefs.setSummaryDefaults,
    altTitleMode: altTitles.altTitleMode,
    handleSetAltTitleMode: altTitles.handleSetAltTitleMode,
    channelTitleRules: altTitles.channelTitleRules,
    setChannelTitleRules: altTitles.setChannelTitleRules,
    defaultPodcastHostCount: prefs.defaultPodcastHostCount,
    setDefaultPodcastHostCount: prefs.setDefaultPodcastHostCount,
    defaultPodcastHosts: prefs.defaultPodcastHosts,
    setDefaultPodcastHosts: prefs.setDefaultPodcastHosts,
    podcastSynthesisMode: prefs.podcastSynthesisMode,
    setPodcastSynthesisMode: prefs.setPodcastSynthesisMode,
    defaultPodcastRate: prefs.defaultPodcastRate,
    setDefaultPodcastRate: prefs.setDefaultPodcastRate,
    continueAudioOnMinimize,
    setContinueAudioOnMinimize,
    followAlong,
    setFollowAlong,
    defaultSkipSilence: prefs.defaultSkipSilence,
    setDefaultSkipSilence: prefs.setDefaultSkipSilence,
    voiceInputEngine: prefs.voiceInputEngine,
    setVoiceInputEngine: prefs.setVoiceInputEngine,
    transcribeModel: prefs.transcribeModel,
    setTranscribeModel: prefs.setTranscribeModel,
    translatedTranscriptEnabled: prefs.translatedTranscriptEnabled,
    setTranslatedTranscriptEnabled: prefs.setTranslatedTranscriptEnabled,
    selectedTtsModel: prefs.selectedTtsModel,
    setSelectedTtsModel: prefs.setSelectedTtsModel,
    defaultTtsVoice: prefs.defaultTtsVoice,
    setDefaultTtsVoice: prefs.setDefaultTtsVoice,
    defaultTtsRate: prefs.defaultTtsRate,
    setDefaultTtsRate: prefs.setDefaultTtsRate,
    defaultTtsPitch: prefs.defaultTtsPitch,
    setDefaultTtsPitch: prefs.setDefaultTtsPitch,
    defaultTtsVolume: prefs.defaultTtsVolume,
    setDefaultTtsVolume: prefs.setDefaultTtsVolume,
    customVoiceProfiles: prefs.customVoiceProfiles,
    setCustomVoiceProfiles: prefs.setCustomVoiceProfiles,
    showHistoryBottomTab: overlayHistory.showHistoryBottomTab,
    setShowHistoryBottomTab: overlayHistory.setShowHistoryBottomTab,
    historyPageScope: overlayHistory.historyPageScope,
    setHistoryPageScope: overlayHistory.setHistoryPageScope,
    historyTabVisibility: overlayHistory.historyTabVisibility,
    setHistoryTabVisibility: overlayHistory.setHistoryTabVisibility,
    customModels: prefs.customModels,
    setCustomModels: prefs.setCustomModels,
    simApiKeys: prefs.simApiKeys,
    setSimApiKeys: prefs.setSimApiKeys,
    setSettingsBounds,
    announceLive,
    getStorage: getBrowserLocalStorage
  });

  const [transcriptSearch, setTranscriptSearch] = createSignal<{ [id: string]: string }>({});
  const [transcriptFilterOnly, setTranscriptFilterOnly] = createSignal<{ [id: string]: boolean }>({});
  const [activeMatchIndex, setActiveMatchIndex] = createSignal<{ [id: string]: number }>({});

  const ttsSignals = useSimTtsSignals({
    defaultTtsVoice: prefs.defaultTtsVoice,
    customVoiceProfiles: prefs.customVoiceProfiles,
    selectedTtsModel: prefs.selectedTtsModel,
    effectiveVideos: altTitles.effectiveVideos
  });

  const [readabilityMode, setReadabilityMode] = createSignal<{ [id: string]: boolean }>({});
  const [readabilityFont, setReadabilityFont] = createSignal<{ [id: string]: 'serif' | 'sans' }>({});
  const [readabilityTheme, setReadabilityTheme] = createSignal<{ [id: string]: 'system' | 'light' | 'sepia' | 'dark' }>({});
  const [readabilitySize, setReadabilitySize] = createSignal<{ [id: string]: number }>({});
  const [exportMenuOpen, setExportMenuOpen] = createSignal<{ [id: string]: boolean }>({});
  const [simulatedYouTubeTheme, setSimulatedYouTubeTheme] = createSignal<'dark' | 'light'>('dark');
  const [syncYouTubeTheme, setSyncYouTubeTheme] = createSignal<{ [id: string]: boolean }>({});

  const followUp = useSimFollowUpAndTranslate({
    openWindowsRef,
    isMountedRef,
    followUpTimersRef,
    followUpSeqRef,
    translateTimersRef,
    translateSeqRef,
    liveFollowUpModel: prefs.liveFollowUpModel,
    windowModels,
    setWindowModels,
    translateTargetLang: prefs.translateTargetLang,
    translateModel: prefs.translateModel,
    showTtsToast,
    announceLive,
    getStorage: getBrowserLocalStorage
  });

  const [podcastHostCount, setPodcastHostCount] = createSignal<Record<string, number>>({});
  const [podcastHostsMap, setPodcastHostsMap] = createSignal<Record<string, PodcastHost[]>>({});
  const [podcastEpisodes, setPodcastEpisodes] = createSignal<Record<string, PodcastEpisode | null>>(
    loadAllSimPodcasts(getBrowserLocalStorage()).episodes
  );
  const [podcastGenerating, setPodcastGenerating] = createSignal<Record<string, boolean>>({});
  const [podcastInteracting, setPodcastInteracting] = createSignal<Record<string, boolean>>({});
  const [podcastListeningVoice, setPodcastListeningVoice] = createSignal<Record<string, boolean>>({});
  const [podcastPlaybackStatus, setPodcastPlaybackStatus] = createSignal<Record<string, 'idle' | 'playing' | 'paused'>>({});
  const [podcastActiveTurnIdx, setPodcastActiveTurnIdx] = createSignal<Record<string, number>>({});
  const [podcastRate, setPodcastRate] = createSignal<Record<string, number>>({});
  const [podcastQaDraft, setPodcastQaDraft] = createSignal<Record<string, string>>({});
  const podcastEpisodesRef = { current: {} } as { current: Record<string, PodcastEpisode | null> };
  const podcastRateRef = { current: {} } as { current: Record<string, number> };
  createEffect(() => {
    podcastEpisodesRef.current = podcastEpisodes();
  });

  useSimStorageSync({
    storageBootResultRef: overlayHistory.storageBootResultRef,
    openWindowsRef,
    openWindows,
    simulatedYouTubeTheme,
    syncYouTubeTheme,
    setClosedSummaries: overlayHistory.setClosedSummaries,
    setPodcastEpisodes,
    setReadabilityTheme,
    announceLive
  });

  const genActions = useSimGenerationActions({
    isMountedRef,
    miscTimersRef,
    factCheckTimersRef,
    factCheckSeqRef,
    translateTimersRef,
    translateSeqRef,
    podcastGenTimersRef,
    podcastGenSeqRef,
    podcastInteractTimersRef,
    podcastInteractSeqRef,
    followUpTimersRef,
    followUpSeqRef,
    followUpInFlightRef: followUp.followUpInFlightRef,
    openWindowsRef,
    effectiveVideos: altTitles.effectiveVideos,
    windowPersonas,
    summaryPersona,
    summaryDefaults: prefs.summaryDefaults,
    windowModels,
    defaultSummaryModel: prefs.defaultSummaryModel,
    simFactCheckUnavailable,
    setFactCheckingMap,
    setFactCheckResults,
    setTranslatingMap: followUp.setTranslatingMap,
    setTranslatingLangMap: followUp.setTranslatingLangMap,
    setTranslationsMap: followUp.setTranslationsMap,
    setPodcastGenerating,
    setPodcastInteracting,
    setIsAnsweringFollowUp: followUp.setIsAnsweringFollowUp,
    setRegeneratingTurnIdx: followUp.setRegeneratingTurnIdx,
    showTtsToast,
    announceLive
  });

  const winSizeResp = useSimWindowSizeAndResponses({
    openWindows,
    windowContainerRefs,
    setWindowSizeMap,
    responseRatings: overlayHistory.responseRatings,
    setResponseRatings: overlayHistory.setResponseRatings,
    scheduleTrackedMiscTimer: genActions.scheduleTrackedMiscTimer,
    announceLive
  });

  const exports = useSimExports({
    openWindows,
    effectiveVideos: altTitles.effectiveVideos,
    focusedVideoId,
    summaryPersona,
    windowPersonas,
    transcriptModes,
    windowModels,
    composerModel: followUp.composerModel,
    conversationTurns: followUp.conversationTurns,
    responseRatings: overlayHistory.responseRatings,
    ttsState: ttsSignals.ttsState,
    ttsVolume: ttsSignals.ttsVolume,
    ttsPitch: ttsSignals.ttsPitch,
    selectedVoice: ttsSignals.selectedVoice,
    setExportMenuOpen,
    showTtsToast,
    announceLive
  });

  const audio = useSimTtsAndPodcastAudio({
    openWindowsRef,
    effectiveVideosRef: ttsSignals.effectiveVideosRef,
    translationsMapRef: followUp.translationsMapRef,
    podcastEpisodesRef,
    podcastRateRef,
    podcastRate,
    podcastPlaybackStatus,
    setPodcastPlaybackStatus,
    setPodcastActiveTurnIdx,
    ttsStateRef: ttsSignals.ttsStateRef,
    setTtsState: ttsSignals.setTtsState,
    ttsVolumeRef: ttsSignals.ttsVolumeRef,
    setTtsVolume: ttsSignals.setTtsVolume,
    ttsPitchRef: ttsSignals.ttsPitchRef,
    setTtsPitch: ttsSignals.setTtsPitch,
    skipSilenceRef: ttsSignals.skipSilenceRef,
    selectedVoiceRef: ttsSignals.selectedVoiceRef,
    defaultTtsVoiceRef: ttsSignals.defaultTtsVoiceRef,
    browserVoicesRef: ttsSignals.browserVoicesRef,
    customVoiceProfilesRef: ttsSignals.customVoiceProfilesRef,
    selectedTtsModelRef: ttsSignals.selectedTtsModelRef,
    setActiveTtsLine: ttsSignals.setActiveTtsLine,
    setActiveTtsTs: ttsSignals.setActiveTtsTs,
    showTtsToast,
    announceLive,
    getStorage: getBrowserLocalStorage
  });

  const getPodcastHostsForVideo = (videoId: string): PodcastHost[] => {
    const count = normalizePodcastHostCount(podcastHostCount()[videoId] ?? 2);
    return buildDefaultPodcastHosts(count, podcastHostsMap()[videoId]);
  };

  const voicePodcast = useSimVoiceAndPodcastGen({
    openWindowsRef,
    isMountedRef,
    voiceRecRef: ttsSignals.voiceRecRef,
    voiceRunSeqRef: ttsSignals.voiceRunSeqRef,
    podcastVoiceRecRef: ttsSignals.podcastVoiceRecRef,
    podcastVoiceRunSeqRef: ttsSignals.podcastVoiceRunSeqRef,
    podcastGenSeqRef,
    podcastGenTimersRef,
    podcastInteractSeqRef,
    podcastInteractTimersRef,
    podcastEpisodesRef,
    podcastStatusRef: audio.podcastStatusRef,
    podcastEpisodes,
    setPodcastEpisodes,
    setPodcastGenerating,
    setPodcastInteracting,
    setPodcastActiveTurnIdx,
    setPodcastPlaybackStatus,
    podcastActiveTurnIdx,
    podcastQaDraft,
    setPodcastQaDraft,
    setComposerText: followUp.setComposerText,
    setIsRecordingVoice: followUp.setIsRecordingVoice,
    setPodcastListeningVoice,
    voiceInputEngine: prefs.voiceInputEngine,
    continueAudioOnMinimize,
    stopPodcastPlayback: audio.stopPodcastPlayback,
    pausePodcastPlayback: audio.pausePodcastPlayback,
    playPodcastTurns: audio.playPodcastTurns,
    cancelWindowPodcastInteraction: genActions.cancelWindowPodcastInteraction,
    clearTimerMapKey: genActions.clearTimerMapKey,
    getPodcastHostsForVideo,
    showTtsToast,
    announceLive,
    getStorage: getBrowserLocalStorage
  });

  onMount(() => {
    isMountedRef.current = true;
    onCleanup(() => {
      cleanupSimulatorAsyncOnUnmount({
        isMountedRef,
        factCheckTimersRef,
        factCheckSeqRef,
        translateTimersRef,
        translateSeqRef,
        followUpTimersRef,
        followUpSeqRef,
        podcastGenTimersRef,
        podcastGenSeqRef,
        podcastInteractTimersRef,
        podcastInteractSeqRef,
        miscTimersRef,
        cleanupAllVoiceRecognizers: voicePodcast.cleanupAllVoiceRecognizers
      });
    });
  });

  const confirm = useSimConfirmDialog({ resolveFocusTrapStep });
  const userscriptCopy = useSimUserscriptCopy({
    isMountedRef,
    setCopied,
    setTestRunning,
    setTestOutput,
    scheduleTrackedMiscTimer: genActions.scheduleTrackedMiscTimer,
    announceLive
  });

  const palette = useSimCommandPalette({
    openWindows,
    setOpenWindows,
    focusedVideoId,
    windowZIndices,
    effectiveVideos: altTitles.effectiveVideos,
    effectiveTheme,
    setAppThemeMode,
    bumpHistoryZIndex: overlayHistory.bumpHistoryZIndex,
    setHistoryOpen: overlayHistory.setHistoryOpen,
    bumpSettingsZIndex: overlayHistory.bumpSettingsZIndex,
    setSettingsOpen,
    bumpQuickMenuZIndex: overlayHistory.bumpQuickMenuZIndex,
    setQuickMenuOpen,
    toggleChatDrawer: chatDrawer.toggleChatDrawer,
    copyUserscriptCode: userscriptCopy.copyUserscriptCode,
    setActiveTab,
    setReadabilityMode,
    podcastEpisodes,
    podcastEpisodesRef,
    podcastStatusRef: audio.podcastStatusRef,
    podcastActiveTurnIdx,
    pausePodcastPlayback: audio.pausePodcastPlayback,
    playPodcastTurns: audio.playPodcastTurns,
    resolveSimulatorTtsText: audio.resolveSimulatorTtsText,
    toggleTts: audio.toggleTts,
    handleExportMarkdown: exports.handleExportMarkdown,
    handleExportJson: exports.handleExportJson,
    showTtsToast
  });

  useSimGlobalKeyboard({
    resolveEscapeDismissTarget,
    resolveWindowKeyboardShortcut,
    openWindows,
    focusedVideoId,
    windowZIndices,
    confirmDialog: confirm.confirmDialog,
    closeConfirmDialog: confirm.closeConfirmDialog,
    settingsOpen,
    setSettingsOpen,
    settingsZIndex: overlayHistory.settingsZIndex,
    historyOpen: overlayHistory.historyOpen,
    setHistoryOpen: overlayHistory.setHistoryOpen,
    historyZIndex: overlayHistory.historyZIndex,
    quickMenuOpen,
    setQuickMenuOpen,
    quickMenuZIndex: overlayHistory.quickMenuZIndex,
    exportMenuOpen,
    setExportMenuOpen,
    headerOverflowOpen,
    setHeaderOverflowOpen,
    transcriptSearch,
    setTranscriptSearch,
    setActiveMatchIndex,
    openRatingNoteKey: overlayHistory.openRatingNoteKey,
    setOpenRatingNoteKey: overlayHistory.setOpenRatingNoteKey,
    readabilityMode,
    setReadabilityMode,
    ttsState: ttsSignals.ttsState,
    ttsVolume: ttsSignals.ttsVolume,
    ttsPitch: ttsSignals.ttsPitch,
    selectedVoice: ttsSignals.selectedVoice,
    isAnsweringFollowUp: followUp.isAnsweringFollowUp,
    podcastEpisodes,
    podcastPlaybackStatus,
    podcastActiveTurnIdx,
    setPodcastActiveTurnIdx,
    podcastEpisodesRef,
    podcastStatusRef: audio.podcastStatusRef,
    ttsVolumeRef: ttsSignals.ttsVolumeRef,
    ttsPitchRef: ttsSignals.ttsPitchRef,
    effectiveVideos: altTitles.effectiveVideos,
    minimizeWindow: (videoId) => lifecycle.minimizeWindow(videoId),
    chatDrawerOpen: chatDrawer.chatDrawerOpen,
    toggleChatDrawer: chatDrawer.toggleChatDrawer,
    pausePodcastPlayback: audio.pausePodcastPlayback,
    playPodcastTurns: audio.playPodcastTurns,
    resolveSimulatorTtsText: audio.resolveSimulatorTtsText,
    toggleTts: audio.toggleTts,
    rewindTts: audio.rewindTts,
    skipTts: audio.skipTts,
    applyTtsVolume: audio.applyTtsVolume,
    cycleTtsRate: audio.cycleTtsRate,
    applyTtsPitch: audio.applyTtsPitch,
    showTtsToast,
    commandPaletteOpen: palette.commandPaletteOpen,
    setCommandPaletteOpen: palette.setCommandPaletteOpen,
    shortcutsOpen: palette.shortcutsOpen,
    setShortcutsOpen: palette.setShortcutsOpen
  });

  const lifecycle = useSimWindowLifecycle({
    openWindows,
    setOpenWindows,
    openWindowsRef,
    focusedVideoId,
    setFocusedVideoId,
    setFocusAnimatingVideoId,
    focusAnimTimerRef,
    windowZIndices,
    setWindowZIndices,
    windowZOffsetRef: overlayHistory.windowZOffsetRef,
    setWindowBounds,
    setWindowSizeMap,
    viewportSize,
    effectiveVideos: altTitles.effectiveVideos,
    defaultSummaryModel: prefs.defaultSummaryModel,
    defaultSummarySource: prefs.defaultSummarySource,
    summaryDefaults: prefs.summaryDefaults,
    defaultTtsVoice: prefs.defaultTtsVoice,
    defaultTtsRate: prefs.defaultTtsRate,
    defaultTtsVolume: prefs.defaultTtsVolume,
    defaultTtsPitch: prefs.defaultTtsPitch,
    defaultSkipSilence: prefs.defaultSkipSilence,
    defaultSyncYouTubeTheme: prefs.defaultSyncYouTubeTheme,
    defaultReadabilityTheme: prefs.defaultReadabilityTheme,
    simulatedYouTubeTheme,
    defaultPodcastHostCount: prefs.defaultPodcastHostCount,
    defaultPodcastHosts: prefs.defaultPodcastHosts,
    defaultPodcastRate: prefs.defaultPodcastRate,
    continueAudioOnMinimize,
    windowModels,
    windowPersonas,
    summaryPersona,
    composerText: followUp.composerText,
    conversationTurns: followUp.conversationTurns,
    factCheckResults,
    podcastEpisodesRef,
    ttsToastTimersRef,
    setWindowModels,
    setComposerModel: followUp.setComposerModel,
    setTranscriptModes,
    setSelectedVoice: ttsSignals.setSelectedVoice,
    setTtsState: ttsSignals.setTtsState,
    setTtsVolume: ttsSignals.setTtsVolume,
    setTtsPitch: ttsSignals.setTtsPitch,
    setSkipSilence: ttsSignals.setSkipSilence,
    setSyncYouTubeTheme,
    setReadabilityTheme,
    setPodcastHostCount,
    setPodcastHostsMap,
    setPodcastRate,
    setActiveMenuId,
    setComposerText: followUp.setComposerText,
    setConversationTurns: followUp.setConversationTurns,
    setPodcastEpisodes,
    setTtsToasts,
    closedSummaries: overlayHistory.closedSummaries,
    setClosedSummaries: overlayHistory.setClosedSummaries,
    setHistoryOpen: overlayHistory.setHistoryOpen,
    confirmDialog: confirm.confirmDialog,
    setConfirmDialog: confirm.setConfirmDialog,
    confirmTriggerElRef: confirm.confirmTriggerElRef,
    stopTts: audio.stopTts,
    stopPodcastPlayback: audio.stopPodcastPlayback,
    stopVoiceRecognition: voicePodcast.stopVoiceRecognition,
    stopPodcastVoiceRecognition: voicePodcast.stopPodcastVoiceRecognition,
    cancelAllWindowAsyncWorkflows: genActions.cancelAllWindowAsyncWorkflows,
    showTtsToast,
    announceLive
  });

  return (
    <div class="min-h-screen bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] flex flex-col font-sans selection:bg-[var(--md-sys-color-primary)] selection:text-[var(--md-sys-color-on-primary)] overflow-x-clip transition-colors duration-200">
      <div
        data-ytais-live-region="true"
        data-announcement-seq={liveAnnouncementSeq()}
        aria-live="polite"
        aria-atomic="true"
        class="sr-only yt-live-region"
      >
        {liveAnnouncement()}
      </div>

      <AppHeader
        activeTab={activeTab()}
        onSelectTab={setActiveTab}
        quickMenuOpen={quickMenuOpen()}
        onToggleQuickMenu={() => {
          overlayHistory.bumpQuickMenuZIndex();
          setQuickMenuOpen((prev) => !prev);
        }}
        closedSummariesCount={overlayHistory.closedSummaries().length}
        onOpenHistory={() => {
          overlayHistory.bumpHistoryZIndex();
          overlayHistory.setHistoryOpen(true);
        }}
        copied={copied()}
        onCopyUserscript={userscriptCopy.copyUserscriptCode}
        chatDrawerOpen={chatDrawer.chatDrawerOpen()}
        onToggleChatDrawer={chatDrawer.toggleChatDrawer}
        onOpenCommandPalette={() => {
          palette.setShortcutsOpen(false);
          palette.setCommandPaletteOpen(true);
        }}
        onOpenShortcuts={() => {
          palette.setCommandPaletteOpen(false);
          palette.setShortcutsOpen(true);
        }}
      />

      <main class="flex-1 relative overflow-y-auto overflow-x-clip">
        <Show when={activeTab() === 'simulator'}>
          <AppSimulatorView
            containerRef={(el) => {
              simulatorContainerRef.current = el;
            }}
            feedProps={{
              videos: altTitles.effectiveVideos(),
              appThemeMode: appThemeMode(),
              effectiveTheme: effectiveTheme(),
              onSetAppThemeMode: handleSetAppThemeMode,
              altTitlesEnabled: altTitles.altTitlesEnabled(),
              onSetAltTitlesEnabled: altTitles.handleSetAltTitlesEnabled,
              altTitleMode: altTitles.altTitleMode(),
              onSetAltTitleMode: altTitles.handleSetAltTitleMode,
              currentSimPage: overlayHistory.currentSimPage(),
              onSetCurrentSimPage: overlayHistory.setCurrentSimPage,
              dearrowSimulated: altTitles.dearrowSimulated(),
              onSetDearrowSimulated: altTitles.setDearrowSimulated,
              simulatedYouTubeTheme: simulatedYouTubeTheme(),
              onSetSimulatedYouTubeTheme: setSimulatedYouTubeTheme,
              historyTabVisibility: overlayHistory.historyTabVisibility(),
              onSetHistoryTabVisibility: overlayHistory.setHistoryTabVisibility,
              summaryPersona: summaryPersona(),
              onSetSummaryPersona: handleSetDefaultSummaryPersona,
              channelTitleRules: altTitles.channelTitleRules(),
              onSetChannelTitleRule: altTitles.handleSetChannelTitleRule,
              ruleMenuOpenId: altTitles.ruleMenuOpenId(),
              setRuleMenuOpenId: altTitles.setRuleMenuOpenId,
              dearrowToggledOriginal: altTitles.dearrowToggledOriginal(),
              onClickDearrowButton: altTitles.handleClickDearrowButton,
              cardTitleModes: altTitles.cardTitleModes(),
              cardFrameSelections: altTitles.cardFrameSelections(),
              onToggleCardTitle: altTitles.toggleCardTitle,
              onApplyCardTitleMode: altTitles.handleApplyCardTitleMode,
              onRegenerateCardTitle: altTitles.handleRegenerateCardTitle,
              activeMenuId: activeMenuId(),
              setActiveMenuId,
              onOpenVideoWindow: lifecycle.openVideoWindow
            }}
            windowsProps={{
              openWindows,
              setOpenWindows,
              effectiveVideos: altTitles.effectiveVideos,
              viewportSize,
              windowBounds,
              windowSizeMap,
              compactOptionsExpanded,
              setCompactOptionsExpanded,
              windowZIndices,
              focusedVideoId,
              focusAnimatingVideoId,
              windowPersonas,
              summaryPersona,
              windowContainerRefs,
              focusWindow: lifecycle.focusWindow,
              startVideoDrag,
              startVideoResize,
              createVideoResizeKeyDown,
              createVideoGripKeyDown,
              ttsToasts,
              effectiveTheme,
              readabilityMode,
              setReadabilityMode,
              readabilityTheme,
              setReadabilityTheme,
              readabilityFont,
              setReadabilityFont,
              readabilitySize,
              setReadabilitySize,
              syncYouTubeTheme,
              setSyncYouTubeTheme,
              simulatedYouTubeTheme,
              exportMenuOpen,
              setExportMenuOpen,
              headerOverflowOpen,
              setHeaderOverflowOpen,
              copiedVideoId: winSizeResp.copiedVideoId,
              copyVideoUrl: winSizeResp.copyVideoUrl,
              bumpHistoryZIndex: overlayHistory.bumpHistoryZIndex,
              setHistoryOpen: overlayHistory.setHistoryOpen,
              bumpSettingsZIndex: overlayHistory.bumpSettingsZIndex,
              setSettingsOpen,
              genFormatting,
              minimizeWindow: lifecycle.minimizeWindow,
              closeWindow: lifecycle.closeWindow,
              handleExportTxt: exports.handleExportTxt,
              handleExportPdf: exports.handleExportPdf,
              handleExportJson: exports.handleExportJson,
              handleExportMarkdown: exports.handleExportMarkdown,
              handleCopyMarkdown: exports.handleCopyMarkdown,
              snapSingleWindow: lifecycle.snapSingleWindow,
              tileOpenWindows: lifecycle.tileOpenWindows,
              handleBatchExportOpenWindows: exports.handleBatchExportOpenWindows,
              stopTts: audio.stopTts,
              stopPodcastPlayback: audio.stopPodcastPlayback,
              stopVoiceRecognition: voicePodcast.stopVoiceRecognition,
              stopPodcastVoiceRecognition: voicePodcast.stopPodcastVoiceRecognition,
              cancelWindowFactCheck: genActions.cancelWindowFactCheck,
              cancelWindowTranslations: genActions.cancelWindowTranslations,
              cancelWindowPodcastInteraction: genActions.cancelWindowPodcastInteraction,
              cancelAllWindowAsyncWorkflows: genActions.cancelAllWindowAsyncWorkflows,
              windowModels,
              setWindowModels,
              windowFallbackNote,
              setWindowFallbackNote,
              simAskFailure,
              setSimAskFailure,
              setRegeneratedTitleSeqMap: altTitles.setRegeneratedTitleSeqMap,
              showTtsToast,
              announceLive,
              transcriptModes,
              setTranscriptModes,
              handleSelectWindowPersona,
              altTitlesEnabled: altTitles.altTitlesEnabled,
              handleSetAltTitlesEnabled: altTitles.handleSetAltTitlesEnabled,
              headerTitleModes,
              setHeaderTitleModes,
              handleRegenerateCardTitle: altTitles.handleRegenerateCardTitle,
              summaryDefaults: prefs.summaryDefaults,
              setSummaryDefaults: prefs.setSummaryDefaults,
              factCheckResults,
              simFactCheckUnavailable,
              setSimFactCheckUnavailable,
              factCheckingMap,
              handleRerunFactCheck: genActions.handleRerunFactCheck,
              ttsState: ttsSignals.ttsState,
              ttsVolume: ttsSignals.ttsVolume,
              ttsPitch: ttsSignals.ttsPitch,
              skipSilence: ttsSignals.skipSilence,
              setSkipSilence: ttsSignals.setSkipSilence,
              skipSilenceRef: ttsSignals.skipSilenceRef,
              selectedVoice: ttsSignals.selectedVoice,
              setSelectedVoice: ttsSignals.setSelectedVoice,
              selectedVoiceRef: ttsSignals.selectedVoiceRef,
              defaultTtsVoice: prefs.defaultTtsVoice,
              browserVoices: ttsSignals.browserVoices,
              customVoiceProfiles: prefs.customVoiceProfiles,
              selectedTtsModel: prefs.selectedTtsModel,
              activeTtsLine: ttsSignals.activeTtsLine,
              activeTtsTs: ttsSignals.activeTtsTs,
              ttsStateRef: ttsSignals.ttsStateRef,
              ttsDelayTimerRef: audio.ttsDelayTimerRef,
              ttsSentenceIndexRef: audio.ttsSentenceIndexRef,
              ttsPendingRestartRef: audio.ttsPendingRestartRef,
              ttsProgressStateRef: audio.ttsProgressStateRef,
              scheduleTtsRestart: audio.scheduleTtsRestart,
              resolveSimulatorTtsText: audio.resolveSimulatorTtsText,
              cancelSimulatorSpeechKeepPaused: audio.cancelSimulatorSpeechKeepPaused,
              buildTtsSentencePlan: audio.buildTtsSentencePlan,
              toggleTts: audio.toggleTts,
              rewindTts: audio.rewindTts,
              skipTts: audio.skipTts,
              setTtsRate: audio.setTtsRate,
              cycleTtsRate: audio.cycleTtsRate,
              applyTtsVolume: audio.applyTtsVolume,
              applyTtsPitch: audio.applyTtsPitch,
              activeSeek,
              followAlong,
              handleToggleFollowAlong,
              handleSeekTimestamp,
              transcriptSearch,
              setTranscriptSearch,
              transcriptFilterOnly,
              setTranscriptFilterOnly,
              activeMatchIndex,
              setActiveMatchIndex,
              closedSummariesCount: () => overlayHistory.closedSummaries().length,
              responseRatings: overlayHistory.responseRatings,
              openRatingNoteKey: overlayHistory.openRatingNoteKey,
              setOpenRatingNoteKey: overlayHistory.setOpenRatingNoteKey,
              handleRateResponse: winSizeResp.handleRateResponse,
              conversationTurns: followUp.conversationTurns,
              isAnsweringFollowUp: followUp.isAnsweringFollowUp,
              regeneratingTurnIdx: followUp.regeneratingTurnIdx,
              handleEditAndRegenerateTurn: followUp.handleEditAndRegenerateTurn,
              handleRegenerateTurn: followUp.handleRegenerateTurn,
              handleStepTurnVersion: followUp.handleStepTurnVersion,
              handleDeleteFollowUpTurn: followUp.handleDeleteFollowUpTurn,
              handleClearFollowUpHistory: followUp.handleClearFollowUpHistory,
              followUpMode: followUp.followUpMode,
              handleChangeFollowUpMode: followUp.handleChangeFollowUpMode,
              liveSessionActive: followUp.liveSessionActive,
              handleToggleLiveSession: followUp.handleToggleLiveSession,
              simFollowUpErrorKind: followUp.simFollowUpErrorKind,
              setSimFollowUpErrorKind: followUp.setSimFollowUpErrorKind,
              followUpErrorState: followUp.followUpErrorState,
              handleRetryFollowUpError: followUp.handleRetryFollowUpError,
              handleTryNextFollowUpModel: followUp.handleTryNextFollowUpModel,
              handleResetModelCooldowns: followUp.handleResetModelCooldowns,
              windowTranslateTargetLang: followUp.windowTranslateTargetLang,
              setWindowTranslateTargetLang: followUp.setWindowTranslateTargetLang,
              translateTargetLang: prefs.translateTargetLang,
              translationsMap: followUp.translationsMap,
              translatingMap: followUp.translatingMap,
              translatingLangMap: followUp.translatingLangMap,
              handleTranslateActive: followUp.handleTranslateActive,
              handleToggleTranslationView: followUp.handleToggleTranslationView,
              translatedTranscriptEnabled: prefs.translatedTranscriptEnabled,
              setTranslatedTranscriptEnabled: prefs.setTranslatedTranscriptEnabled,
              decisionCoordinatorEnabled: prefs.decisionCoordinatorEnabled,
              decisionCoordinatorSessionUnavailable: prefs.decisionCoordinatorSessionUnavailable,
              setDecisionCoordinatorSessionUnavailable: prefs.setDecisionCoordinatorSessionUnavailable,
              composerText: followUp.composerText,
              handleChangeComposerText: followUp.handleChangeComposerText,
              composerModel: followUp.composerModel,
              handleSelectComposerModel: followUp.handleSelectComposerModel,
              simFollowUpUnavailable: followUp.simFollowUpUnavailable,
              setSimFollowUpUnavailable: followUp.setSimFollowUpUnavailable,
              followUpFallbackNote: followUp.followUpFallbackNote,
              composerGSearch: followUp.composerGSearch,
              setComposerGSearch: followUp.setComposerGSearch,
              composerGMaps: followUp.composerGMaps,
              setComposerGMaps: followUp.setComposerGMaps,
              isRecordingVoice: followUp.isRecordingVoice,
              voiceInputEngine: prefs.voiceInputEngine,
              handleToggleVoiceInput: voicePodcast.handleToggleVoiceInput,
              handleSendFollowUp: followUp.handleSendFollowUp,
              podcastHostCount,
              setPodcastHostCount,
              setPodcastHostsMap,
              getPodcastHostsForVideo,
              podcastEpisodes,
              podcastGenerating,
              podcastInteracting,
              podcastListeningVoice,
              podcastPlaybackStatus,
              podcastActiveTurnIdx,
              setPodcastActiveTurnIdx,
              podcastRate,
              setPodcastRate,
              podcastRateRef,
              podcastQaDraft,
              setPodcastQaDraft,
              handleGeneratePodcast: voicePodcast.handleGeneratePodcast,
              pausePodcastPlayback: audio.pausePodcastPlayback,
              playPodcastTurns: audio.playPodcastTurns,
              handleSubmitPodcastInteraction: voicePodcast.handleSubmitPodcastInteraction,
              handleTogglePodcastVoiceQuestion: voicePodcast.handleTogglePodcastVoiceQuestion
            }}
            historyProps={{
              historyOpen: overlayHistory.historyOpen,
              setHistoryOpen: overlayHistory.setHistoryOpen,
              historyBounds: overlayHistory.historyBounds,
              setHistoryBounds: overlayHistory.setHistoryBounds,
              historyZIndex: overlayHistory.historyZIndex,
              bumpHistoryZIndex: overlayHistory.bumpHistoryZIndex,
              bumpSettingsZIndex: overlayHistory.bumpSettingsZIndex,
              setSettingsOpen,
              viewportSize,
              createOverlayHandlers,
              historySearch: overlayHistory.historySearch,
              setHistorySearch: overlayHistory.setHistorySearch,
              closedSummaries: overlayHistory.closedSummaries,
              reopenSummary: lifecycle.reopenSummary,
              deleteFromHistory: lifecycle.deleteFromHistory,
              clearAllHistory: lifecycle.clearAllHistory,
              historyTabVisibility: overlayHistory.historyTabVisibility,
              showHistoryBottomTab: overlayHistory.showHistoryBottomTab,
              historyPageScope: overlayHistory.historyPageScope,
              currentSimPage: overlayHistory.currentSimPage,
              isFullscreen,
              openWindows,
              focusedVideoId,
              effectiveVideos: altTitles.effectiveVideos,
              conversationTurns: followUp.conversationTurns,
              factCheckResults,
              ttsState: ttsSignals.ttsState,
              podcastPlaybackStatus,
              podcastEpisodes,
              podcastActiveTurnIdx,
              toggleTts: audio.toggleTts,
              resolveSimulatorTtsText: audio.resolveSimulatorTtsText,
              stopTts: audio.stopTts,
              pausePodcastPlayback: audio.pausePodcastPlayback,
              playPodcastTurns: audio.playPodcastTurns,
              stopPodcastPlayback: audio.stopPodcastPlayback,
              maximizeWindow: lifecycle.maximizeWindow,
              closeWindow: lifecycle.closeWindow,
              tileOpenWindows: lifecycle.tileOpenWindows,
              handleBatchExportHistory: exports.handleBatchExportHistory
            }}
          />
        </Show>

        <Show when={activeTab() !== 'simulator'}>
          <Suspense
            fallback={
              <div class="p-8 max-w-5xl mx-auto text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Loading view&hellip;
              </div>
            }
          >
            <LazySettingsDocsTabs
              activeTab={activeTab() as 'code' | 'docs' | 'tests'}
              copied={copied()}
              onCopyUserscript={userscriptCopy.copyUserscriptCode}
              testRunning={testRunning()}
              testOutput={testOutput()}
              onRunTestsFrontend={userscriptCopy.runAllTestsFrontend}
              appThemeMode={appThemeMode()}
              onSetAppThemeMode={handleSetAppThemeMode}
            />
          </Suspense>
        </Show>
      </main>

      <AppSecondaryOverlays
        configOverlaysProps={{
          quickMenuOpen,
          setQuickMenuOpen,
          quickMenuBounds: overlayHistory.quickMenuBounds,
          setQuickMenuBounds: overlayHistory.setQuickMenuBounds,
          quickMenuZIndex: overlayHistory.quickMenuZIndex,
          bumpQuickMenuZIndex: overlayHistory.bumpQuickMenuZIndex,
          settingsOpen,
          setSettingsOpen,
          settingsBounds,
          setSettingsBounds,
          settingsZIndex: overlayHistory.settingsZIndex,
          bumpSettingsZIndex: overlayHistory.bumpSettingsZIndex,
          bumpHistoryZIndex: overlayHistory.bumpHistoryZIndex,
          setHistoryOpen: overlayHistory.setHistoryOpen,
          viewportSize,
          closedSummariesCount: () => overlayHistory.closedSummaries().length,
          createOverlayHandlers,
          appThemeMode,
          effectiveTheme,
          handleSetAppThemeMode,
          uiAccentColor,
          setUiAccentColor,
          continueAudioOnMinimize,
          setContinueAudioOnMinimize,
          openWindowsRef,
          stopTts: audio.stopTts,
          stopPodcastPlayback: audio.stopPodcastPlayback,
          uiFormatting,
          setUiFormatting,
          genFormatting,
          setGenFormatting,
          defaultReadabilityTheme: prefs.defaultReadabilityTheme,
          setDefaultReadabilityTheme: prefs.setDefaultReadabilityTheme,
          defaultSyncYouTubeTheme: prefs.defaultSyncYouTubeTheme,
          setDefaultSyncYouTubeTheme: prefs.setDefaultSyncYouTubeTheme,
          defaultSummaryModel: prefs.defaultSummaryModel,
          setDefaultSummaryModel: prefs.setDefaultSummaryModel,
          defaultSummarySource: prefs.defaultSummarySource,
          setDefaultSummarySource: prefs.setDefaultSummarySource,
          summaryPersona,
          handleSetDefaultSummaryPersona,
          outputLanguage: prefs.outputLanguage,
          setOutputLanguage: prefs.setOutputLanguage,
          autoStartSummary: prefs.autoStartSummary,
          setAutoStartSummary: prefs.setAutoStartSummary,
          summaryDefaults: prefs.summaryDefaults,
          setSummaryDefaults: prefs.setSummaryDefaults,
          altTitleMode: altTitles.altTitleMode,
          handleSetAltTitleMode: altTitles.handleSetAltTitleMode,
          channelTitleRules: altTitles.channelTitleRules,
          handleSetChannelTitleRule: altTitles.handleSetChannelTitleRule,
          setCardTitleModes: altTitles.setCardTitleModes,
          defaultPodcastHostCount: prefs.defaultPodcastHostCount,
          setDefaultPodcastHostCount: prefs.setDefaultPodcastHostCount,
          defaultPodcastHosts: prefs.defaultPodcastHosts,
          setDefaultPodcastHosts: prefs.setDefaultPodcastHosts,
          podcastSynthesisMode: prefs.podcastSynthesisMode,
          setPodcastSynthesisMode: prefs.setPodcastSynthesisMode,
          defaultPodcastRate: prefs.defaultPodcastRate,
          setDefaultPodcastRate: prefs.setDefaultPodcastRate,
          followAlong,
          handleToggleFollowAlong,
          defaultSkipSilence: prefs.defaultSkipSilence,
          setDefaultSkipSilence: prefs.setDefaultSkipSilence,
          voiceInputEngine: prefs.voiceInputEngine,
          setVoiceInputEngine: prefs.setVoiceInputEngine,
          voiceRecRef: ttsSignals.voiceRecRef,
          podcastVoiceRecRef: ttsSignals.podcastVoiceRecRef,
          stopVoiceRecognition: voicePodcast.stopVoiceRecognition,
          stopPodcastVoiceRecognition: voicePodcast.stopPodcastVoiceRecognition,
          defaultTtsVoice: prefs.defaultTtsVoice,
          setDefaultTtsVoice: prefs.setDefaultTtsVoice,
          browserVoices: ttsSignals.browserVoices,
          defaultTtsRate: prefs.defaultTtsRate,
          setDefaultTtsRate: prefs.setDefaultTtsRate,
          defaultTtsPitch: prefs.defaultTtsPitch,
          setDefaultTtsPitch: prefs.setDefaultTtsPitch,
          defaultTtsVolume: prefs.defaultTtsVolume,
          setDefaultTtsVolume: prefs.setDefaultTtsVolume,
          showHistoryBottomTab: overlayHistory.showHistoryBottomTab,
          setShowHistoryBottomTab: overlayHistory.setShowHistoryBottomTab,
          historyPageScope: overlayHistory.historyPageScope,
          setHistoryPageScope: overlayHistory.setHistoryPageScope,
          historyTabVisibility: overlayHistory.historyTabVisibility,
          setHistoryTabVisibility: overlayHistory.setHistoryTabVisibility,
          currentSimPage: overlayHistory.currentSimPage,
          setCurrentSimPage: overlayHistory.setCurrentSimPage,
          clearAllHistory: lifecycle.clearAllHistory,
          simApiKeys: prefs.simApiKeys,
          setSimApiKeys: prefs.setSimApiKeys,
          customModels: prefs.customModels,
          setCustomModels: prefs.setCustomModels,
          handleResetAllSettings: settingsTransfer.handleResetAllSettings,
          decisionCoordinatorEnabled: prefs.decisionCoordinatorEnabled,
          setDecisionCoordinatorEnabled: prefs.setDecisionCoordinatorEnabled,
          decisionCoordinatorSessionUnavailable: prefs.decisionCoordinatorSessionUnavailable,
          setDecisionCoordinatorSessionUnavailable: prefs.setDecisionCoordinatorSessionUnavailable,
          transcribeModel: prefs.transcribeModel,
          setTranscribeModel: prefs.setTranscribeModel,
          translatedTranscriptEnabled: prefs.translatedTranscriptEnabled,
          setTranslatedTranscriptEnabled: prefs.setTranslatedTranscriptEnabled,
          translateModel: prefs.translateModel,
          setTranslateModel: prefs.setTranslateModel,
          translateTargetLang: prefs.translateTargetLang,
          setTranslateTargetLang: prefs.setTranslateTargetLang,
          selectedTtsModel: prefs.selectedTtsModel,
          setSelectedTtsModel: prefs.setSelectedTtsModel,
          liveFollowUpModel: prefs.liveFollowUpModel,
          setLiveFollowUpModel: prefs.setLiveFollowUpModel,
          customVoiceProfiles: prefs.customVoiceProfiles,
          setCustomVoiceProfiles: prefs.setCustomVoiceProfiles,
          handleBuildSettingsExportPayload: settingsTransfer.handleBuildSettingsExportPayload,
          handleImportSettingsJson: settingsTransfer.handleImportSettingsJson,
          announceLive
        }}
        confirmDialogProps={{
          dialog: confirm.confirmDialog(),
          cancelBtnRef: confirm.confirmCancelBtnRef,
          acceptBtnRef: confirm.confirmAcceptBtnRef,
          onResolve: confirm.closeConfirmDialog
        }}
        chatDrawerProps={{
          open: chatDrawer.chatDrawerOpen(),
          onClose: () => chatDrawer.setChatDrawerOpen(false),
          threads: chatDrawer.threads(),
          activeThread: chatDrawer.activeThread(),
          onCreateThread: chatDrawer.createThread,
          onSelectThread: chatDrawer.selectThread,
          onRenameThread: chatDrawer.renameThread,
          onTogglePinThread: chatDrawer.togglePinThread,
          onDeleteThread: chatDrawer.deleteThread,
          onCleanupEmptyThreads: chatDrawer.cleanupEmptyThreads,
          onCleanupUnpinnedThreads: chatDrawer.cleanupUnpinnedThreads,
          onDeleteMessage: chatDrawer.deleteMessage,
          messages: chatDrawer.messages(),
          setMessages: chatDrawer.setMessages,
          allRoles: chatDrawer.allRoles(),
          activeRoleId: chatDrawer.activeRoleId(),
          onSelectRoleId: chatDrawer.setActiveRoleId,
          activeRole: chatDrawer.activeRole(),
          onCreateRole: chatDrawer.createRole,
          onDeleteRole: chatDrawer.deleteRole,
          onClearHistory: chatDrawer.clearHistory,
          includeVideoContext: chatDrawer.includeVideoContext(),
          onToggleIncludeVideoContext: chatDrawer.setIncludeVideoContext,
          videoContextCandidates: overlayHistory.chatVideoContextCandidates(),
          activeWindowVideoId: overlayHistory.activeChatWindowVideoId(),
          selectedContextVideoId: chatDrawer.selectedContextVideoId(),
          onSelectContextVideoId: chatDrawer.setSelectedContextVideoId,
          drawerWidth: chatDrawer.drawerWidth(),
          onResizeDrawerWidth: chatDrawer.setDrawerWidth,
          selectedModel: chatDrawer.selectedModel(),
          onSelectModel: chatDrawer.setSelectedModel,
          promptTemplates: chatDrawer.allPromptTemplates(),
          customRoles: chatDrawer.customRoles(),
          customPromptTemplates: chatDrawer.customPromptTemplates(),
          onCreatePromptTemplate: chatDrawer.createPromptTemplate,
          onDeletePromptTemplate: chatDrawer.deletePromptTemplate,
          onBranchThreadFromMessage: chatDrawer.branchThreadFromMessage,
          onToggleStarMessage: chatDrawer.toggleStarMessage,
          onImportBookmarks: chatDrawer.importBookmarks,
          onImportBackup: chatDrawer.importChatBackup
        }}
        commandPaletteProps={{
          open: palette.commandPaletteOpen(),
          onClose: () => palette.setCommandPaletteOpen(false),
          onExecute: palette.executeCommandPaletteAction,
          onOpenShortcuts: () => palette.setShortcutsOpen(true),
          prefs: palette.commandPalettePrefs(),
          onTogglePin: palette.togglePinCommand,
          onClearRecent: palette.clearRecentCommands
        }}
        shortcutsProps={{
          open: palette.shortcutsOpen(),
          onClose: () => palette.setShortcutsOpen(false),
          onOpenCommandPalette: () => palette.setCommandPaletteOpen(true)
        }}
      />
    </div>
  );
}
