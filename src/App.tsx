import { Show, createEffect, createSignal, on, onCleanup, onMount } from 'solid-js';
import { AppHeader } from './components/AppHeader';
import { ConfirmDialogModal } from './components/ConfirmDialogModal';
import { OpenSummaryWindowsLayer } from './components/OpenSummaryWindowsLayer';
import { SimulatorConfigOverlays } from './components/SimulatorConfigOverlays';
import { SimulatorHistoryLayer } from './components/SimulatorHistoryLayer';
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
import { AiChatDrawer } from './components/AiChatDrawer';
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
import type {
  FactCheckData,
  ActiveSeekState
} from './components/SimulatorTypes';
import { FeedSimulatorGrid } from './components/FeedSimulatorGrid';
import { SettingsDocsTabs } from './components/SettingsDocsTabs';
import {
  getBrowserLocalStorage,
  loadAllSimPodcasts,
  safeSimSetString
} from './utils/simulator-storage';
import { cleanupSimulatorAsyncOnUnmount } from './utils/simulator-cleanup';
import { DEFAULT_SIM_SUMMARY_OPTS } from './utils/simulator-defaults';

export default function App() {
  const [activeTab, setActiveTab] = createSignal<'simulator' | 'code' | 'tests' | 'docs'>('simulator');
  const [openWindows, setOpenWindows] = createSignal<{
    [id: string]: { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' };
  }>({});
  const openWindowsRef: { current: Record<string, { minimized: boolean; mode: "summary" | "transcript" | "podcast"; source: "video" | "text" }> } = { current: openWindows() };
  createEffect(() => { openWindowsRef.current = openWindows(); });
  const isMountedRef = ({ current: true });
  const factCheckSeqRef = ({ current: {} } as { current: Record<string, number> });
  const factCheckTimersRef = ({ current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> });
  const translateSeqRef = ({ current: {} } as { current: Record<string, number> });
  const translateTimersRef = ({ current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> });
  const followUpSeqRef = ({ current: {} } as { current: Record<string, number> });
  const followUpTimersRef = ({ current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> });
  const podcastGenSeqRef = ({ current: {} } as { current: Record<string, number> });
  const podcastGenTimersRef = ({ current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> });
  const podcastInteractSeqRef = ({ current: {} } as { current: Record<string, number> });
  const podcastInteractTimersRef = ({ current: {} } as { current: Record<string, ReturnType<typeof setTimeout>> });
  const miscTimersRef = ({ current: new Set() } as { current: Set<ReturnType<typeof setTimeout>> });
  const [windowBounds, setWindowBounds] = createSignal<Record<string, WindowBounds>>({});
  const [windowZIndices, setWindowZIndices] = createSignal<Record<string, number>>({});
  const [focusedVideoId, setFocusedVideoId] = createSignal<string | null>(null);
  const [focusAnimatingVideoId, setFocusAnimatingVideoId] = createSignal<string | null>(null);
  const focusAnimTimerRef = ({ current: null } as { current: number | null });
  onMount(() => {
    { onCleanup(() => {
      if (focusAnimTimerRef.current !== null) {
        window.clearTimeout(focusAnimTimerRef.current);
      }
    }); return; }
  });
  const [windowSizeMap, setWindowSizeMap] = createSignal<Record<string, { width: number; height: number }>>({});
  const [headerOverflowOpen, setHeaderOverflowOpen] = createSignal<Record<string, boolean>>({});
  const [compactOptionsExpanded, setCompactOptionsExpanded] = createSignal<Record<string, boolean>>((() => {
    try {
      const raw = localStorage.getItem('yt_compact_options_expanded');
      return raw ? normalizeCompactOptionsMap(JSON.parse(raw)) : {};
    } catch {
      return {};
    }
  })());
  createEffect(on(() => [compactOptionsExpanded()], () => {
    safeSimSetString(getBrowserLocalStorage(), 'yt_compact_options_expanded', JSON.stringify(compactOptionsExpanded()));
  }));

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

  const simulatorContainerRef = ({ current: null } as { current: HTMLDivElement | null });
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

  // FEAT-03 Summary Persona Preset persisted in localStorage
  const [summaryPersona, setSummaryPersona] = createSignal<SummaryPersona>((() => {
    try {
      return normalizeSummaryPersona(localStorage.getItem('yt_summary_persona'));
    } catch {
      return 'executive';
    }
  })());
  const [windowPersonas, setWindowPersonas] = createSignal<Record<string, SummaryPersona>>({});

  // FEAT-01 Follow-Along Lock persisted in localStorage + Active Seek State
  const [followAlong, setFollowAlong] = createSignal<boolean>((() => {
    try {
      return localStorage.getItem('yt_follow_along') !== 'false';
    } catch {
      return true;
    }
  })());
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

  const {
    defaultSummaryModel,
    setDefaultSummaryModel,
    defaultSummarySource,
    setDefaultSummarySource,
    outputLanguage,
    setOutputLanguage,
    autoStartSummary,
    setAutoStartSummary,
    summaryDefaults,
    setSummaryDefaults,
    defaultReadabilityTheme,
    setDefaultReadabilityTheme,
    defaultSyncYouTubeTheme,
    setDefaultSyncYouTubeTheme,
    defaultPodcastHostCount,
    setDefaultPodcastHostCount,
    defaultPodcastHosts,
    setDefaultPodcastHosts,
    podcastSynthesisMode,
    setPodcastSynthesisMode,
    defaultPodcastRate,
    setDefaultPodcastRate,
    defaultSkipSilence,
    setDefaultSkipSilence,
    voiceInputEngine,
    setVoiceInputEngine,
    defaultTtsVoice,
    setDefaultTtsVoice,
    defaultTtsRate,
    setDefaultTtsRate,
    defaultTtsPitch,
    setDefaultTtsPitch,
    defaultTtsVolume,
    setDefaultTtsVolume,
    simApiKeys,
    setSimApiKeys,
    customModels,
    setCustomModels,
    decisionCoordinatorEnabled,
    setDecisionCoordinatorEnabled,
    decisionCoordinatorSessionUnavailable,
    setDecisionCoordinatorSessionUnavailable,
    transcribeModel,
    setTranscribeModel,
    translatedTranscriptEnabled,
    setTranslatedTranscriptEnabled,
    translateModel,
    setTranslateModel,
    translateTargetLang,
    setTranslateTargetLang,
    selectedTtsModel,
    setSelectedTtsModel,
    liveFollowUpModel,
    setLiveFollowUpModel,
    customVoiceProfiles,
    setCustomVoiceProfiles
  } = useSimPreferences(DEFAULT_SIM_SUMMARY_OPTS);

  const chatDrawer = useChatDrawerState();

  const {
    effectiveVideos,
    cardFrameSelections,
    altTitleMode,
    altTitlesEnabled,
    dearrowSimulated,
    setDearrowSimulated,
    dearrowToggledOriginal,
    cardTitleModes,
    setCardTitleModes,
    channelTitleRules,
    setChannelTitleRules,
    ruleMenuOpenId,
    setRuleMenuOpenId,
    setRegeneratedTitleSeqMap,
    handleSetAltTitleMode,
    handleSetAltTitlesEnabled,
    handleSetChannelTitleRule,
    toggleCardTitle,
    handleClickDearrowButton,
    handleApplyCardTitleMode,
    handleRegenerateCardTitle
  } = useSimAltTitles({
    simulatorContainerRef,
    activeTab,
    openWindows,
    decisionCoordinatorEnabled,
    decisionCoordinatorSessionUnavailable,
    setHeaderTitleModes,
    announceLive,
    showTtsToast
  });

  const {
    historyBounds,
    setHistoryBounds,
    quickMenuBounds,
    setQuickMenuBounds,
    historyZIndex,
    quickMenuZIndex,
    settingsZIndex,
    windowZOffsetRef,
    bumpQuickMenuZIndex,
    bumpHistoryZIndex,
    bumpSettingsZIndex,
    historyTabVisibility,
    setHistoryTabVisibility,
    showHistoryBottomTab,
    setShowHistoryBottomTab,
    historyPageScope,
    setHistoryPageScope,
    currentSimPage,
    setCurrentSimPage,
    responseRatings,
    setResponseRatings,
    openRatingNoteKey,
    setOpenRatingNoteKey,
    historyOpen,
    setHistoryOpen,
    historySearch,
    setHistorySearch,
    storageBootResultRef,
    closedSummaries,
    setClosedSummaries,
    activeChatWindowVideoId,
    chatVideoContextCandidates
  } = useSimOverlayAndHistoryState({
    openWindows,
    focusedVideoId,
    effectiveVideos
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
    setHistoryBounds,
    setQuickMenuBounds,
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
    const video = effectiveVideos().find((v) => v.id === videoId);
    let cueIdx = -1;
    let cueLineIdx: number | null = null;
    if (video) {
      const parsed = parseTranscriptCues(video.transcript, { skipSilence: skipSilence()[videoId] !== false });
      const idx = findTranscriptCueIndexForSeconds(parsed.cues, seconds);
      if (idx >= 0 && parsed.cues[idx]) {
        cueIdx = idx;
        cueLineIdx = parsed.cues[idx].lineIndex;
      }
    }
    setActiveSeek((prev) => ({
      ...prev,
      [videoId]: {
        seconds,
        tsStr,
        cueIndex: cueIdx >= 0 ? cueIdx : 0,
        updatedAt: Date.now()
      }
    }));
    if (cueLineIdx !== null) {
      setActiveTtsLine((prev) => ({ ...prev, [videoId]: cueLineIdx }));
      setActiveTtsTs((prev) => ({ ...prev, [videoId]: tsStr }));
    }
    const cleanTs = tsStr.replace(/[\[\]]/g, '');
    showTtsToast(`Jumped to ${cleanTs}`, videoId);
    announceLive(`Jumped to ${cleanTs}`);
  };



  // Close menus on outside click
  onMount(() => {
    const handleClick = () => {
      setActiveMenuId(null);
      setRuleMenuOpenId(null);
      setHeaderOverflowOpen({});
    };
    window.addEventListener('click', handleClick);
    { onCleanup(() => window.removeEventListener('click', handleClick)); return; }
  });


  const {
    handleResetAllSettings,
    handleBuildSettingsExportPayload,
    handleImportSettingsJson
  } = useSimSettingsTransfer({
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
    defaultReadabilityTheme,
    setDefaultReadabilityTheme,
    defaultSyncYouTubeTheme,
    setDefaultSyncYouTubeTheme,
    defaultSummaryModel,
    setDefaultSummaryModel,
    defaultSummarySource,
    setDefaultSummarySource,
    summaryPersona,
    handleSetDefaultSummaryPersona,
    outputLanguage,
    setOutputLanguage,
    autoStartSummary,
    setAutoStartSummary,
    decisionCoordinatorEnabled,
    setDecisionCoordinatorEnabled,
    setDecisionCoordinatorSessionUnavailable,
    translateModel,
    setTranslateModel,
    translateTargetLang,
    setTranslateTargetLang,
    liveFollowUpModel,
    setLiveFollowUpModel,
    summaryDefaults,
    setSummaryDefaults,
    altTitleMode,
    handleSetAltTitleMode,
    channelTitleRules,
    setChannelTitleRules,
    defaultPodcastHostCount,
    setDefaultPodcastHostCount,
    defaultPodcastHosts,
    setDefaultPodcastHosts,
    podcastSynthesisMode,
    setPodcastSynthesisMode,
    defaultPodcastRate,
    setDefaultPodcastRate,
    continueAudioOnMinimize,
    setContinueAudioOnMinimize,
    followAlong,
    setFollowAlong,
    defaultSkipSilence,
    setDefaultSkipSilence,
    voiceInputEngine,
    setVoiceInputEngine,
    transcribeModel,
    setTranscribeModel,
    translatedTranscriptEnabled,
    setTranslatedTranscriptEnabled,
    selectedTtsModel,
    setSelectedTtsModel,
    defaultTtsVoice,
    setDefaultTtsVoice,
    defaultTtsRate,
    setDefaultTtsRate,
    defaultTtsPitch,
    setDefaultTtsPitch,
    defaultTtsVolume,
    setDefaultTtsVolume,
    customVoiceProfiles,
    setCustomVoiceProfiles,
    showHistoryBottomTab,
    setShowHistoryBottomTab,
    historyPageScope,
    setHistoryPageScope,
    historyTabVisibility,
    setHistoryTabVisibility,
    customModels,
    setCustomModels,
    simApiKeys,
    setSimApiKeys,
    setSettingsBounds,
    announceLive,
    getStorage: getBrowserLocalStorage
  });

  const [transcriptSearch, setTranscriptSearch] = createSignal<{ [id: string]: string }>({});
  const [transcriptFilterOnly, setTranscriptFilterOnly] = createSignal<{ [id: string]: boolean }>({});
  const [activeMatchIndex, setActiveMatchIndex] = createSignal<{ [id: string]: number }>({});

  const {
    browserVoices,
    selectedVoice,
    setSelectedVoice,
    ttsState,
    setTtsState,
    ttsVolume,
    setTtsVolume,
    ttsPitch,
    setTtsPitch,
    skipSilence,
    setSkipSilence,
    activeTtsLine,
    setActiveTtsLine,
    activeTtsTs,
    setActiveTtsTs,
    ttsStateRef,
    selectedVoiceRef,
    skipSilenceRef,
    ttsVolumeRef,
    ttsPitchRef,
    defaultTtsVoiceRef,
    browserVoicesRef,
    customVoiceProfilesRef,
    selectedTtsModelRef,
    effectiveVideosRef,
    voiceRunSeqRef,
    voiceRecRef,
    podcastVoiceRunSeqRef,
    podcastVoiceRecRef
  } = useSimTtsSignals({
    defaultTtsVoice,
    customVoiceProfiles,
    selectedTtsModel,
    effectiveVideos
  });

  const [readabilityMode, setReadabilityMode] = createSignal<{ [id: string]: boolean }>({});
  const [readabilityFont, setReadabilityFont] = createSignal<{ [id: string]: 'serif' | 'sans' }>({});
  const [readabilityTheme, setReadabilityTheme] = createSignal<{ [id: string]: 'system' | 'light' | 'sepia' | 'dark' }>({});
  const [readabilitySize, setReadabilitySize] = createSignal<{ [id: string]: number }>({});
  const [exportMenuOpen, setExportMenuOpen] = createSignal<{ [id: string]: boolean }>({});
  const [simulatedYouTubeTheme, setSimulatedYouTubeTheme] = createSignal<'dark' | 'light'>('dark');
  const [syncYouTubeTheme, setSyncYouTubeTheme] = createSignal<{ [id: string]: boolean }>({});

  const {
    conversationTurns,
    setConversationTurns,
    composerText,
    setComposerText,
    composerModel,
    setComposerModel,
    simFollowUpUnavailable,
    setSimFollowUpUnavailable,
    simFollowUpErrorKind,
    setSimFollowUpErrorKind,
    followUpErrorState,
    followUpFallbackNote,
    followUpMode,
    liveSessionActive,
    windowTranslateTargetLang,
    setWindowTranslateTargetLang,
    translationsMap,
    setTranslationsMap,
    translationsMapRef,
    translatingMap,
    setTranslatingMap,
    translatingLangMap,
    setTranslatingLangMap,
    composerGSearch,
    setComposerGSearch,
    composerGMaps,
    setComposerGMaps,
    isRecordingVoice,
    setIsRecordingVoice,
    isAnsweringFollowUp,
    setIsAnsweringFollowUp,
    followUpInFlightRef,
    regeneratingTurnIdx,
    setRegeneratingTurnIdx,
    handleSendFollowUp,
    handleEditAndRegenerateTurn,
    handleRegenerateTurn,
    handleStepTurnVersion,
    handleDeleteFollowUpTurn,
    handleClearFollowUpHistory,
    handleChangeFollowUpMode,
    handleToggleLiveSession,
    handleRetryFollowUpError,
    handleTryNextFollowUpModel,
    handleResetModelCooldowns,
    handleChangeComposerText,
    handleSelectComposerModel,
    handleTranslateActive,
    handleToggleTranslationView
  } = useSimFollowUpAndTranslate({
    openWindowsRef,
    isMountedRef,
    followUpTimersRef,
    followUpSeqRef,
    translateTimersRef,
    translateSeqRef,
    liveFollowUpModel,
    windowModels,
    setWindowModels,
    translateTargetLang,
    translateModel,
    showTtsToast,
    announceLive,
    getStorage: getBrowserLocalStorage
  });

  // FEAT-07 Multi-Host Podcast State
  const [podcastHostCount, setPodcastHostCount] = createSignal<Record<string, number>>({});
  const [podcastHostsMap, setPodcastHostsMap] = createSignal<Record<string, PodcastHost[]>>({});
  const [podcastEpisodes, setPodcastEpisodes] = createSignal<Record<string, PodcastEpisode | null>>((() => {
    const loaded = loadAllSimPodcasts(getBrowserLocalStorage());
    return loaded.episodes;
  })());
  const [podcastGenerating, setPodcastGenerating] = createSignal<Record<string, boolean>>({});
  const [podcastInteracting, setPodcastInteracting] = createSignal<Record<string, boolean>>({});
  const [podcastListeningVoice, setPodcastListeningVoice] = createSignal<Record<string, boolean>>({});
  const [podcastPlaybackStatus, setPodcastPlaybackStatus] = createSignal<
    Record<string, 'idle' | 'playing' | 'paused'>
  >({});
  const [podcastActiveTurnIdx, setPodcastActiveTurnIdx] = createSignal<Record<string, number>>({});
  const [podcastRate, setPodcastRate] = createSignal<Record<string, number>>({});
  const [podcastQaDraft, setPodcastQaDraft] = createSignal<Record<string, string>>({});
  const podcastEpisodesRef = ({ current: {} } as { current: Record<string, PodcastEpisode | null> });
  const podcastRateRef = ({ current: {} } as { current: Record<string, number> });
  createEffect(() => {
    podcastEpisodesRef.current = podcastEpisodes();
  });

  useSimStorageSync({
    storageBootResultRef,
    openWindowsRef,
    openWindows,
    simulatedYouTubeTheme,
    syncYouTubeTheme,
    setClosedSummaries,
    setPodcastEpisodes,
    setReadabilityTheme,
    announceLive
  });

  const {
    clearTimerMapKey,
    scheduleTrackedMiscTimer,
    cancelWindowFactCheck,
    cancelWindowTranslations,
    cancelWindowPodcastGeneration,
    cancelWindowPodcastInteraction,
    cancelAllWindowAsyncWorkflows,
    handleRerunFactCheck
  } = useSimGenerationActions({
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
    followUpInFlightRef,
    openWindowsRef,
    effectiveVideos,
    windowPersonas,
    summaryPersona,
    summaryDefaults,
    windowModels,
    defaultSummaryModel,
    simFactCheckUnavailable,
    setFactCheckingMap,
    setFactCheckResults,
    setTranslatingMap,
    setTranslatingLangMap,
    setTranslationsMap,
    setPodcastGenerating,
    setPodcastInteracting,
    setIsAnsweringFollowUp,
    setRegeneratingTurnIdx,
    showTtsToast,
    announceLive
  });

  const {
    handleRateResponse,
    copiedVideoId,
    copyVideoUrl
  } = useSimWindowSizeAndResponses({
    openWindows,
    windowContainerRefs,
    setWindowSizeMap,
    responseRatings,
    setResponseRatings,
    scheduleTrackedMiscTimer,
    announceLive
  });

  const {
    handleExportTxt,
    handleExportJson,
    handleExportMarkdown,
    handleCopyMarkdown,
    handleBatchExportHistory,
    handleBatchExportOpenWindows,
    handleExportPdf
  } = useSimExports({
    openWindows,
    effectiveVideos,
    focusedVideoId,
    summaryPersona,
    windowPersonas,
    transcriptModes,
    windowModels,
    composerModel,
    conversationTurns,
    responseRatings,
    ttsState,
    ttsVolume,
    ttsPitch,
    selectedVoice,
    setExportMenuOpen,
    showTtsToast,
    announceLive
  });

  const {
    ttsRunSeqRef,
    ttsDelayTimerRef,
    ttsProgressStateRef,
    ttsSentenceIndexRef,
    ttsPendingRestartRef,
    podcastStatusRef,
    resolveSimulatorTtsText,
    buildTtsSentencePlan,
    stopPodcastPlayback,
    pausePodcastPlayback,
    playPodcastTurns,
    stopTts,
    stopOtherSimulatorTts,
    cancelSimulatorSpeechKeepPaused,
    startTtsPlayback,
    scheduleTtsRestart,
    toggleTts,
    setTtsRate,
    cycleTtsRate,
    rewindTts,
    skipTts,
    applyTtsVolume,
    applyTtsPitch
  } = useSimTtsAndPodcastAudio({
    openWindowsRef,
    effectiveVideosRef,
    translationsMapRef,
    podcastEpisodesRef,
    podcastRateRef,
    podcastRate,
    podcastPlaybackStatus,
    setPodcastPlaybackStatus,
    setPodcastActiveTurnIdx,
    ttsStateRef,
    setTtsState,
    ttsVolumeRef,
    setTtsVolume,
    ttsPitchRef,
    setTtsPitch,
    skipSilenceRef,
    selectedVoiceRef,
    defaultTtsVoiceRef,
    browserVoicesRef,
    customVoiceProfilesRef,
    selectedTtsModelRef,
    setActiveTtsLine,
    setActiveTtsTs,
    showTtsToast,
    announceLive,
    getStorage: getBrowserLocalStorage
  });

  const {
    stopVoiceRecognition,
    stopPodcastVoiceRecognition,
    cleanupAllVoiceRecognizers,
    handleToggleVoiceInput,
    handleGeneratePodcast,
    handleSubmitPodcastInteraction,
    handleTogglePodcastVoiceQuestion
  } = useSimVoiceAndPodcastGen({
    openWindowsRef,
    isMountedRef,
    voiceRecRef,
    voiceRunSeqRef,
    podcastVoiceRecRef,
    podcastVoiceRunSeqRef,
    podcastGenSeqRef,
    podcastGenTimersRef,
    podcastInteractSeqRef,
    podcastInteractTimersRef,
    podcastEpisodesRef,
    podcastStatusRef,
    podcastEpisodes,
    setPodcastEpisodes,
    setPodcastGenerating,
    setPodcastInteracting,
    setPodcastActiveTurnIdx,
    setPodcastPlaybackStatus,
    podcastActiveTurnIdx,
    podcastQaDraft,
    setPodcastQaDraft,
    setComposerText,
    setIsRecordingVoice,
    setPodcastListeningVoice,
    voiceInputEngine,
    continueAudioOnMinimize,
    stopPodcastPlayback,
    pausePodcastPlayback,
    playPodcastTurns,
    cancelWindowPodcastInteraction,
    clearTimerMapKey,
    getPodcastHostsForVideo: (videoId) => getPodcastHostsForVideo(videoId),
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
        cleanupAllVoiceRecognizers
      });
    });
  });

  // FEAT-07 Interactive Multi-Host Podcast Helpers & Handlers
  const getPodcastHostsForVideo = (videoId: string): PodcastHost[] => {
    const count = normalizePodcastHostCount(podcastHostCount()[videoId] ?? 2);
    return buildDefaultPodcastHosts(count, podcastHostsMap()[videoId]);
  };


  const {
    confirmDialog,
    setConfirmDialog,
    confirmTriggerElRef,
    confirmCancelBtnRef,
    confirmAcceptBtnRef,
    closeConfirmDialog
  } = useSimConfirmDialog({ resolveFocusTrapStep });

  useSimGlobalKeyboard({
    resolveEscapeDismissTarget,
    resolveWindowKeyboardShortcut,
    openWindows,
    focusedVideoId,
    windowZIndices,
    confirmDialog,
    closeConfirmDialog,
    settingsOpen,
    setSettingsOpen,
    settingsZIndex,
    historyOpen,
    setHistoryOpen,
    historyZIndex,
    quickMenuOpen,
    setQuickMenuOpen,
    quickMenuZIndex,
    exportMenuOpen,
    setExportMenuOpen,
    headerOverflowOpen,
    setHeaderOverflowOpen,
    transcriptSearch,
    setTranscriptSearch,
    setActiveMatchIndex,
    openRatingNoteKey,
    setOpenRatingNoteKey,
    readabilityMode,
    setReadabilityMode,
    ttsState,
    ttsVolume,
    ttsPitch,
    selectedVoice,
    isAnsweringFollowUp,
    podcastEpisodes,
    podcastPlaybackStatus,
    podcastActiveTurnIdx,
    setPodcastActiveTurnIdx,
    podcastEpisodesRef,
    podcastStatusRef,
    ttsVolumeRef,
    ttsPitchRef,
    effectiveVideos,
    minimizeWindow: (videoId) => minimizeWindow(videoId),
    chatDrawerOpen: chatDrawer.chatDrawerOpen,
    toggleChatDrawer: chatDrawer.toggleChatDrawer,
    pausePodcastPlayback,
    playPodcastTurns,
    resolveSimulatorTtsText,
    toggleTts,
    rewindTts,
    skipTts,
    applyTtsVolume,
    cycleTtsRate,
    applyTtsPitch,
    showTtsToast
  });

  const {
    focusWindow,
    openVideoWindow,
    closeWindow,
    reopenSummary,
    deleteFromHistory,
    clearAllHistory,
    minimizeWindow,
    maximizeWindow,
    snapSingleWindow,
    tileOpenWindows
  } = useSimWindowLifecycle({
    openWindows,
    setOpenWindows,
    openWindowsRef,
    focusedVideoId,
    setFocusedVideoId,
    setFocusAnimatingVideoId,
    focusAnimTimerRef,
    windowZIndices,
    setWindowZIndices,
    windowZOffsetRef,
    setWindowBounds,
    setWindowSizeMap,
    viewportSize,
    effectiveVideos,
    defaultSummaryModel,
    defaultSummarySource,
    summaryDefaults,
    defaultTtsVoice,
    defaultTtsRate,
    defaultTtsVolume,
    defaultTtsPitch,
    defaultSkipSilence,
    defaultSyncYouTubeTheme,
    defaultReadabilityTheme,
    simulatedYouTubeTheme,
    defaultPodcastHostCount,
    defaultPodcastHosts,
    defaultPodcastRate,
    continueAudioOnMinimize,
    windowModels,
    windowPersonas,
    summaryPersona,
    composerText,
    podcastEpisodesRef,
    ttsToastTimersRef,
    setWindowModels,
    setComposerModel,
    setTranscriptModes,
    setSelectedVoice,
    setTtsState,
    setTtsVolume,
    setTtsPitch,
    setSkipSilence,
    setSyncYouTubeTheme,
    setReadabilityTheme,
    setPodcastHostCount,
    setPodcastHostsMap,
    setPodcastRate,
    setActiveMenuId,
    setComposerText,
    setConversationTurns,
    setPodcastEpisodes,
    setTtsToasts,
    closedSummaries,
    setClosedSummaries,
    setHistoryOpen,
    confirmDialog,
    setConfirmDialog,
    confirmTriggerElRef,
    stopTts,
    stopPodcastPlayback,
    stopVoiceRecognition,
    stopPodcastVoiceRecognition,
    cancelAllWindowAsyncWorkflows,
    showTtsToast,
    announceLive
  });

  const { copyUserscriptCode, runAllTestsFrontend } = useSimUserscriptCopy({
    isMountedRef,
    setCopied,
    setTestRunning,
    setTestOutput,
    scheduleTrackedMiscTimer,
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
          bumpQuickMenuZIndex();
          setQuickMenuOpen((prev) => !prev);
        }}
        closedSummariesCount={closedSummaries().length}
        onOpenHistory={() => {
          bumpHistoryZIndex();
          setHistoryOpen(true);
        }}
        copied={copied()}
        onCopyUserscript={copyUserscriptCode}
        chatDrawerOpen={chatDrawer.chatDrawerOpen()}
        onToggleChatDrawer={chatDrawer.toggleChatDrawer}
      />

      {/* Main Content Area */}
      <main class="flex-1 relative overflow-y-auto overflow-x-clip">
        {activeTab() === 'simulator' && (
          <div ref={(el) => { simulatorContainerRef.current = el; }} class="p-3 pb-20 sm:p-8 sm:pb-20 max-w-7xl mx-auto space-y-6">
            <FeedSimulatorGrid
              videos={effectiveVideos()}
              appThemeMode={appThemeMode()}
              effectiveTheme={effectiveTheme()}
              onSetAppThemeMode={handleSetAppThemeMode}
              altTitlesEnabled={altTitlesEnabled()}
              onSetAltTitlesEnabled={handleSetAltTitlesEnabled}
              altTitleMode={altTitleMode()}
              onSetAltTitleMode={handleSetAltTitleMode}
              currentSimPage={currentSimPage()}
              onSetCurrentSimPage={setCurrentSimPage}
              dearrowSimulated={dearrowSimulated()}
              onSetDearrowSimulated={setDearrowSimulated}
              simulatedYouTubeTheme={simulatedYouTubeTheme()}
              onSetSimulatedYouTubeTheme={setSimulatedYouTubeTheme}
              historyTabVisibility={historyTabVisibility()}
              onSetHistoryTabVisibility={setHistoryTabVisibility}
              summaryPersona={summaryPersona()}
              onSetSummaryPersona={handleSetDefaultSummaryPersona}
              channelTitleRules={channelTitleRules()}
              onSetChannelTitleRule={handleSetChannelTitleRule}
              ruleMenuOpenId={ruleMenuOpenId()}
              setRuleMenuOpenId={setRuleMenuOpenId}
              dearrowToggledOriginal={dearrowToggledOriginal()}
              onClickDearrowButton={handleClickDearrowButton}
              cardTitleModes={cardTitleModes()}
              cardFrameSelections={cardFrameSelections()}
              onToggleCardTitle={toggleCardTitle}
              onApplyCardTitleMode={handleApplyCardTitleMode}
              onRegenerateCardTitle={handleRegenerateCardTitle}
              activeMenuId={activeMenuId()}
              setActiveMenuId={setActiveMenuId}
              onOpenVideoWindow={openVideoWindow}
            />

            <OpenSummaryWindowsLayer
              openWindows={openWindows}
              setOpenWindows={setOpenWindows}
              effectiveVideos={effectiveVideos}
              viewportSize={viewportSize}
              windowBounds={windowBounds}
              windowSizeMap={windowSizeMap}
              compactOptionsExpanded={compactOptionsExpanded}
              setCompactOptionsExpanded={setCompactOptionsExpanded}
              windowZIndices={windowZIndices}
              focusedVideoId={focusedVideoId}
              focusAnimatingVideoId={focusAnimatingVideoId}
              windowPersonas={windowPersonas}
              summaryPersona={summaryPersona}
              windowContainerRefs={windowContainerRefs}
              focusWindow={focusWindow}
              startVideoDrag={startVideoDrag}
              startVideoResize={startVideoResize}
              createVideoResizeKeyDown={createVideoResizeKeyDown}
              createVideoGripKeyDown={createVideoGripKeyDown}
              ttsToasts={ttsToasts}
              effectiveTheme={effectiveTheme}
              readabilityMode={readabilityMode}
              setReadabilityMode={setReadabilityMode}
              readabilityTheme={readabilityTheme}
              setReadabilityTheme={setReadabilityTheme}
              readabilityFont={readabilityFont}
              setReadabilityFont={setReadabilityFont}
              readabilitySize={readabilitySize}
              setReadabilitySize={setReadabilitySize}
              syncYouTubeTheme={syncYouTubeTheme}
              setSyncYouTubeTheme={setSyncYouTubeTheme}
              simulatedYouTubeTheme={simulatedYouTubeTheme}
              exportMenuOpen={exportMenuOpen}
              setExportMenuOpen={setExportMenuOpen}
              headerOverflowOpen={headerOverflowOpen}
              setHeaderOverflowOpen={setHeaderOverflowOpen}
              copiedVideoId={copiedVideoId}
              copyVideoUrl={copyVideoUrl}
              bumpHistoryZIndex={bumpHistoryZIndex}
              setHistoryOpen={setHistoryOpen}
              bumpSettingsZIndex={bumpSettingsZIndex}
              setSettingsOpen={setSettingsOpen}
              genFormatting={genFormatting}
              minimizeWindow={minimizeWindow}
              closeWindow={closeWindow}
              handleExportTxt={handleExportTxt}
              handleExportPdf={handleExportPdf}
              handleExportJson={handleExportJson}
              handleExportMarkdown={handleExportMarkdown}
              handleCopyMarkdown={handleCopyMarkdown}
              snapSingleWindow={snapSingleWindow}
              tileOpenWindows={tileOpenWindows}
              handleBatchExportOpenWindows={handleBatchExportOpenWindows}
              stopTts={stopTts}
              stopPodcastPlayback={stopPodcastPlayback}
              stopVoiceRecognition={stopVoiceRecognition}
              stopPodcastVoiceRecognition={stopPodcastVoiceRecognition}
              cancelWindowFactCheck={cancelWindowFactCheck}
              cancelWindowTranslations={cancelWindowTranslations}
              cancelWindowPodcastInteraction={cancelWindowPodcastInteraction}
              cancelAllWindowAsyncWorkflows={cancelAllWindowAsyncWorkflows}
              windowModels={windowModels}
              setWindowModels={setWindowModels}
              windowFallbackNote={windowFallbackNote}
              setWindowFallbackNote={setWindowFallbackNote}
              simAskFailure={simAskFailure}
              setSimAskFailure={setSimAskFailure}
              setRegeneratedTitleSeqMap={setRegeneratedTitleSeqMap}
              showTtsToast={showTtsToast}
              announceLive={announceLive}
              transcriptModes={transcriptModes}
              setTranscriptModes={setTranscriptModes}
              handleSelectWindowPersona={handleSelectWindowPersona}
              altTitlesEnabled={altTitlesEnabled}
              handleSetAltTitlesEnabled={handleSetAltTitlesEnabled}
              headerTitleModes={headerTitleModes}
              setHeaderTitleModes={setHeaderTitleModes}
              handleRegenerateCardTitle={handleRegenerateCardTitle}
              summaryDefaults={summaryDefaults}
              setSummaryDefaults={setSummaryDefaults}
              factCheckResults={factCheckResults}
              simFactCheckUnavailable={simFactCheckUnavailable}
              setSimFactCheckUnavailable={setSimFactCheckUnavailable}
              factCheckingMap={factCheckingMap}
              handleRerunFactCheck={handleRerunFactCheck}
              ttsState={ttsState}
              ttsVolume={ttsVolume}
              ttsPitch={ttsPitch}
              skipSilence={skipSilence}
              setSkipSilence={setSkipSilence}
              skipSilenceRef={skipSilenceRef}
              selectedVoice={selectedVoice}
              setSelectedVoice={setSelectedVoice}
              selectedVoiceRef={selectedVoiceRef}
              defaultTtsVoice={defaultTtsVoice}
              browserVoices={browserVoices}
              customVoiceProfiles={customVoiceProfiles}
              selectedTtsModel={selectedTtsModel}
              activeTtsLine={activeTtsLine}
              activeTtsTs={activeTtsTs}
              ttsStateRef={ttsStateRef}
              ttsDelayTimerRef={ttsDelayTimerRef}
              ttsSentenceIndexRef={ttsSentenceIndexRef}
              ttsPendingRestartRef={ttsPendingRestartRef}
              ttsProgressStateRef={ttsProgressStateRef}
              scheduleTtsRestart={scheduleTtsRestart}
              resolveSimulatorTtsText={resolveSimulatorTtsText}
              cancelSimulatorSpeechKeepPaused={cancelSimulatorSpeechKeepPaused}
              buildTtsSentencePlan={buildTtsSentencePlan}
              toggleTts={toggleTts}
              rewindTts={rewindTts}
              skipTts={skipTts}
              setTtsRate={setTtsRate}
              cycleTtsRate={cycleTtsRate}
              applyTtsVolume={applyTtsVolume}
              applyTtsPitch={applyTtsPitch}
              activeSeek={activeSeek}
              followAlong={followAlong}
              handleToggleFollowAlong={handleToggleFollowAlong}
              handleSeekTimestamp={handleSeekTimestamp}
              transcriptSearch={transcriptSearch}
              setTranscriptSearch={setTranscriptSearch}
              transcriptFilterOnly={transcriptFilterOnly}
              setTranscriptFilterOnly={setTranscriptFilterOnly}
              activeMatchIndex={activeMatchIndex}
              setActiveMatchIndex={setActiveMatchIndex}
              closedSummariesCount={() => closedSummaries().length}
              responseRatings={responseRatings}
              openRatingNoteKey={openRatingNoteKey}
              setOpenRatingNoteKey={setOpenRatingNoteKey}
              handleRateResponse={handleRateResponse}
              conversationTurns={conversationTurns}
              isAnsweringFollowUp={isAnsweringFollowUp}
              regeneratingTurnIdx={regeneratingTurnIdx}
              handleEditAndRegenerateTurn={handleEditAndRegenerateTurn}
              handleRegenerateTurn={handleRegenerateTurn}
              handleStepTurnVersion={handleStepTurnVersion}
              handleDeleteFollowUpTurn={handleDeleteFollowUpTurn}
              handleClearFollowUpHistory={handleClearFollowUpHistory}
              followUpMode={followUpMode}
              handleChangeFollowUpMode={handleChangeFollowUpMode}
              liveSessionActive={liveSessionActive}
              handleToggleLiveSession={handleToggleLiveSession}
              simFollowUpErrorKind={simFollowUpErrorKind}
              setSimFollowUpErrorKind={setSimFollowUpErrorKind}
              followUpErrorState={followUpErrorState}
              handleRetryFollowUpError={handleRetryFollowUpError}
              handleTryNextFollowUpModel={handleTryNextFollowUpModel}
              handleResetModelCooldowns={handleResetModelCooldowns}
              windowTranslateTargetLang={windowTranslateTargetLang}
              setWindowTranslateTargetLang={setWindowTranslateTargetLang}
              translateTargetLang={translateTargetLang}
              translationsMap={translationsMap}
              translatingMap={translatingMap}
              translatingLangMap={translatingLangMap}
              handleTranslateActive={handleTranslateActive}
              handleToggleTranslationView={handleToggleTranslationView}
              translatedTranscriptEnabled={translatedTranscriptEnabled}
              setTranslatedTranscriptEnabled={setTranslatedTranscriptEnabled}
              decisionCoordinatorEnabled={decisionCoordinatorEnabled}
              decisionCoordinatorSessionUnavailable={decisionCoordinatorSessionUnavailable}
              setDecisionCoordinatorSessionUnavailable={setDecisionCoordinatorSessionUnavailable}
              composerText={composerText}
              handleChangeComposerText={handleChangeComposerText}
              composerModel={composerModel}
              handleSelectComposerModel={handleSelectComposerModel}
              simFollowUpUnavailable={simFollowUpUnavailable}
              setSimFollowUpUnavailable={setSimFollowUpUnavailable}
              followUpFallbackNote={followUpFallbackNote}
              composerGSearch={composerGSearch}
              setComposerGSearch={setComposerGSearch}
              composerGMaps={composerGMaps}
              setComposerGMaps={setComposerGMaps}
              isRecordingVoice={isRecordingVoice}
              voiceInputEngine={voiceInputEngine}
              handleToggleVoiceInput={handleToggleVoiceInput}
              handleSendFollowUp={handleSendFollowUp}
              podcastHostCount={podcastHostCount}
              setPodcastHostCount={setPodcastHostCount}
              setPodcastHostsMap={setPodcastHostsMap}
              getPodcastHostsForVideo={getPodcastHostsForVideo}
              podcastEpisodes={podcastEpisodes}
              podcastGenerating={podcastGenerating}
              podcastInteracting={podcastInteracting}
              podcastListeningVoice={podcastListeningVoice}
              podcastPlaybackStatus={podcastPlaybackStatus}
              podcastActiveTurnIdx={podcastActiveTurnIdx}
              setPodcastActiveTurnIdx={setPodcastActiveTurnIdx}
              podcastRate={podcastRate}
              setPodcastRate={setPodcastRate}
              podcastRateRef={podcastRateRef}
              podcastQaDraft={podcastQaDraft}
              setPodcastQaDraft={setPodcastQaDraft}
              handleGeneratePodcast={handleGeneratePodcast}
              pausePodcastPlayback={pausePodcastPlayback}
              playPodcastTurns={playPodcastTurns}
              handleSubmitPodcastInteraction={handleSubmitPodcastInteraction}
              handleTogglePodcastVoiceQuestion={handleTogglePodcastVoiceQuestion}
            />

            <SimulatorHistoryLayer
              historyOpen={historyOpen}
              setHistoryOpen={setHistoryOpen}
              historyBounds={historyBounds}
              setHistoryBounds={setHistoryBounds}
              historyZIndex={historyZIndex}
              bumpHistoryZIndex={bumpHistoryZIndex}
              bumpSettingsZIndex={bumpSettingsZIndex}
              setSettingsOpen={setSettingsOpen}
              viewportSize={viewportSize}
              createOverlayHandlers={createOverlayHandlers}
              historySearch={historySearch}
              setHistorySearch={setHistorySearch}
              closedSummaries={closedSummaries}
              reopenSummary={reopenSummary}
              deleteFromHistory={deleteFromHistory}
              clearAllHistory={clearAllHistory}
              historyTabVisibility={historyTabVisibility}
              showHistoryBottomTab={showHistoryBottomTab}
              historyPageScope={historyPageScope}
              currentSimPage={currentSimPage}
              isFullscreen={isFullscreen}
              openWindows={openWindows}
              focusedVideoId={focusedVideoId}
              effectiveVideos={effectiveVideos}
              ttsState={ttsState}
              podcastPlaybackStatus={podcastPlaybackStatus}
              podcastEpisodes={podcastEpisodes}
              podcastActiveTurnIdx={podcastActiveTurnIdx}
              toggleTts={toggleTts}
              resolveSimulatorTtsText={resolveSimulatorTtsText}
              stopTts={stopTts}
              pausePodcastPlayback={pausePodcastPlayback}
              playPodcastTurns={playPodcastTurns}
              stopPodcastPlayback={stopPodcastPlayback}
              maximizeWindow={maximizeWindow}
              closeWindow={closeWindow}
              tileOpenWindows={tileOpenWindows}
              handleBatchExportHistory={handleBatchExportHistory}
            />
          </div>
        )}

        <Show when={activeTab() !== 'simulator'}>
          <SettingsDocsTabs
            activeTab={activeTab() as 'code' | 'docs' | 'tests'}
            copied={copied()}
            onCopyUserscript={copyUserscriptCode}
            testRunning={testRunning()}
            testOutput={testOutput()}
            onRunTestsFrontend={runAllTestsFrontend}
            appThemeMode={appThemeMode()}
            onSetAppThemeMode={handleSetAppThemeMode}
          />
        </Show>
      </main>

      <SimulatorConfigOverlays
        quickMenuOpen={quickMenuOpen}
        setQuickMenuOpen={setQuickMenuOpen}
        quickMenuBounds={quickMenuBounds}
        setQuickMenuBounds={setQuickMenuBounds}
        quickMenuZIndex={quickMenuZIndex}
        bumpQuickMenuZIndex={bumpQuickMenuZIndex}
        settingsOpen={settingsOpen}
        setSettingsOpen={setSettingsOpen}
        settingsBounds={settingsBounds}
        setSettingsBounds={setSettingsBounds}
        settingsZIndex={settingsZIndex}
        bumpSettingsZIndex={bumpSettingsZIndex}
        bumpHistoryZIndex={bumpHistoryZIndex}
        setHistoryOpen={setHistoryOpen}
        viewportSize={viewportSize}
        closedSummariesCount={() => closedSummaries().length}
        createOverlayHandlers={createOverlayHandlers}
        appThemeMode={appThemeMode}
        effectiveTheme={effectiveTheme}
        handleSetAppThemeMode={handleSetAppThemeMode}
        uiAccentColor={uiAccentColor}
        setUiAccentColor={setUiAccentColor}
        continueAudioOnMinimize={continueAudioOnMinimize}
        setContinueAudioOnMinimize={setContinueAudioOnMinimize}
        openWindowsRef={openWindowsRef}
        stopTts={stopTts}
        stopPodcastPlayback={stopPodcastPlayback}
        uiFormatting={uiFormatting}
        setUiFormatting={setUiFormatting}
        genFormatting={genFormatting}
        setGenFormatting={setGenFormatting}
        defaultReadabilityTheme={defaultReadabilityTheme}
        setDefaultReadabilityTheme={setDefaultReadabilityTheme}
        defaultSyncYouTubeTheme={defaultSyncYouTubeTheme}
        setDefaultSyncYouTubeTheme={setDefaultSyncYouTubeTheme}
        defaultSummaryModel={defaultSummaryModel}
        setDefaultSummaryModel={setDefaultSummaryModel}
        defaultSummarySource={defaultSummarySource}
        setDefaultSummarySource={setDefaultSummarySource}
        summaryPersona={summaryPersona}
        handleSetDefaultSummaryPersona={handleSetDefaultSummaryPersona}
        outputLanguage={outputLanguage}
        setOutputLanguage={setOutputLanguage}
        autoStartSummary={autoStartSummary}
        setAutoStartSummary={setAutoStartSummary}
        summaryDefaults={summaryDefaults}
        setSummaryDefaults={setSummaryDefaults}
        altTitleMode={altTitleMode}
        handleSetAltTitleMode={handleSetAltTitleMode}
        channelTitleRules={channelTitleRules}
        handleSetChannelTitleRule={handleSetChannelTitleRule}
        setCardTitleModes={setCardTitleModes}
        defaultPodcastHostCount={defaultPodcastHostCount}
        setDefaultPodcastHostCount={setDefaultPodcastHostCount}
        defaultPodcastHosts={defaultPodcastHosts}
        setDefaultPodcastHosts={setDefaultPodcastHosts}
        podcastSynthesisMode={podcastSynthesisMode}
        setPodcastSynthesisMode={setPodcastSynthesisMode}
        defaultPodcastRate={defaultPodcastRate}
        setDefaultPodcastRate={setDefaultPodcastRate}
        followAlong={followAlong}
        handleToggleFollowAlong={handleToggleFollowAlong}
        defaultSkipSilence={defaultSkipSilence}
        setDefaultSkipSilence={setDefaultSkipSilence}
        voiceInputEngine={voiceInputEngine}
        setVoiceInputEngine={setVoiceInputEngine}
        voiceRecRef={voiceRecRef}
        podcastVoiceRecRef={podcastVoiceRecRef}
        stopVoiceRecognition={stopVoiceRecognition}
        stopPodcastVoiceRecognition={stopPodcastVoiceRecognition}
        defaultTtsVoice={defaultTtsVoice}
        setDefaultTtsVoice={setDefaultTtsVoice}
        browserVoices={browserVoices}
        defaultTtsRate={defaultTtsRate}
        setDefaultTtsRate={setDefaultTtsRate}
        defaultTtsPitch={defaultTtsPitch}
        setDefaultTtsPitch={setDefaultTtsPitch}
        defaultTtsVolume={defaultTtsVolume}
        setDefaultTtsVolume={setDefaultTtsVolume}
        showHistoryBottomTab={showHistoryBottomTab}
        setShowHistoryBottomTab={setShowHistoryBottomTab}
        historyPageScope={historyPageScope}
        setHistoryPageScope={setHistoryPageScope}
        historyTabVisibility={historyTabVisibility}
        setHistoryTabVisibility={setHistoryTabVisibility}
        currentSimPage={currentSimPage}
        setCurrentSimPage={setCurrentSimPage}
        clearAllHistory={clearAllHistory}
        simApiKeys={simApiKeys}
        setSimApiKeys={setSimApiKeys}
        customModels={customModels}
        setCustomModels={setCustomModels}
        handleResetAllSettings={handleResetAllSettings}
        decisionCoordinatorEnabled={decisionCoordinatorEnabled}
        setDecisionCoordinatorEnabled={setDecisionCoordinatorEnabled}
        decisionCoordinatorSessionUnavailable={decisionCoordinatorSessionUnavailable}
        setDecisionCoordinatorSessionUnavailable={setDecisionCoordinatorSessionUnavailable}
        transcribeModel={transcribeModel}
        setTranscribeModel={setTranscribeModel}
        translatedTranscriptEnabled={translatedTranscriptEnabled}
        setTranslatedTranscriptEnabled={setTranslatedTranscriptEnabled}
        translateModel={translateModel}
        setTranslateModel={setTranslateModel}
        translateTargetLang={translateTargetLang}
        setTranslateTargetLang={setTranslateTargetLang}
        selectedTtsModel={selectedTtsModel}
        setSelectedTtsModel={setSelectedTtsModel}
        liveFollowUpModel={liveFollowUpModel}
        setLiveFollowUpModel={setLiveFollowUpModel}
        customVoiceProfiles={customVoiceProfiles}
        setCustomVoiceProfiles={setCustomVoiceProfiles}
        handleBuildSettingsExportPayload={handleBuildSettingsExportPayload}
        handleImportSettingsJson={handleImportSettingsJson}
        announceLive={announceLive}
      />

      <ConfirmDialogModal
        dialog={confirmDialog()}
        cancelBtnRef={confirmCancelBtnRef}
        acceptBtnRef={confirmAcceptBtnRef}
        onResolve={closeConfirmDialog}
      />

      <AiChatDrawer
        open={chatDrawer.chatDrawerOpen()}
        onClose={() => chatDrawer.setChatDrawerOpen(false)}
        threads={chatDrawer.threads()}
        activeThread={chatDrawer.activeThread()}
        onCreateThread={chatDrawer.createThread}
        onSelectThread={chatDrawer.selectThread}
        onRenameThread={chatDrawer.renameThread}
        onTogglePinThread={chatDrawer.togglePinThread}
        onDeleteThread={chatDrawer.deleteThread}
        onCleanupEmptyThreads={chatDrawer.cleanupEmptyThreads}
        onCleanupUnpinnedThreads={chatDrawer.cleanupUnpinnedThreads}
        onDeleteMessage={chatDrawer.deleteMessage}
        messages={chatDrawer.messages()}
        setMessages={chatDrawer.setMessages}
        allRoles={chatDrawer.allRoles()}
        activeRoleId={chatDrawer.activeRoleId()}
        onSelectRoleId={chatDrawer.setActiveRoleId}
        activeRole={chatDrawer.activeRole()}
        onCreateRole={chatDrawer.createRole}
        onDeleteRole={chatDrawer.deleteRole}
        onClearHistory={chatDrawer.clearHistory}
        includeVideoContext={chatDrawer.includeVideoContext()}
        onToggleIncludeVideoContext={chatDrawer.setIncludeVideoContext}
        videoContextCandidates={chatVideoContextCandidates()}
        activeWindowVideoId={activeChatWindowVideoId()}
        selectedContextVideoId={chatDrawer.selectedContextVideoId()}
        onSelectContextVideoId={chatDrawer.setSelectedContextVideoId}
        drawerWidth={chatDrawer.drawerWidth()}
        onResizeDrawerWidth={chatDrawer.setDrawerWidth}
        selectedModel={chatDrawer.selectedModel()}
        onSelectModel={chatDrawer.setSelectedModel}
        promptTemplates={chatDrawer.allPromptTemplates()}
        customRoles={chatDrawer.customRoles()}
        customPromptTemplates={chatDrawer.customPromptTemplates()}
        onCreatePromptTemplate={chatDrawer.createPromptTemplate}
        onDeletePromptTemplate={chatDrawer.deletePromptTemplate}
        onBranchThreadFromMessage={chatDrawer.branchThreadFromMessage}
        onToggleStarMessage={chatDrawer.toggleStarMessage}
        onImportBookmarks={chatDrawer.importBookmarks}
        onImportBackup={chatDrawer.importChatBackup}
      />
    </div>
  );
}
