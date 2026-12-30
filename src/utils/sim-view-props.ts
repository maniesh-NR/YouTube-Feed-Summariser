import type { ComponentProps } from 'solid-js';
import type { FeedSimulatorGrid } from '../components/FeedSimulatorGrid';
import type { OpenSummaryWindowsLayer } from '../components/OpenSummaryWindowsLayer';
import type { SimulatorHistoryLayer } from '../components/SimulatorHistoryLayer';
import type { SimulatorConfigOverlays } from '../components/SimulatorConfigOverlays';
import type { AiChatDrawer } from '../components/AiChatDrawer';
import type { CommandPaletteModal } from '../components/CommandPaletteModal';
import type { useSimWindowSessionState } from '../hooks/useSimWindowSessionState';
import type { useSimWindowSizeAndResponses } from '../hooks/useSimWindowSizeAndResponses';
import type { useSimPreferences } from '../hooks/useSimPreferences';
import type { useSimAltTitles } from '../hooks/useSimAltTitles';
import type { useSimOverlayAndHistoryState } from '../hooks/useSimOverlayAndHistoryState';
import type { useSimWindowDragResize } from '../hooks/useSimWindowDragResize';
import type { useSimThemeAndChrome } from '../hooks/useSimThemeAndChrome';
import type { useSimViewportAndToasts } from '../hooks/useSimViewportAndToasts';
import type { useSimTtsSignals } from '../hooks/useSimTtsSignals';
import type { useSimFollowUpAndTranslate } from '../hooks/useSimFollowUpAndTranslate';
import type { useSimGenerationActions } from '../hooks/useSimGenerationActions';
import type { useSimExports } from '../hooks/useSimExports';
import type { useSimTtsAndPodcastAudio } from '../hooks/useSimTtsAndPodcastAudio';
import type { useSimVoiceAndPodcastGen } from '../hooks/useSimVoiceAndPodcastGen';
import type { useSimWindowLifecycle } from '../hooks/useSimWindowLifecycle';
import type { useSimSettingsTransfer } from '../hooks/useSimSettingsTransfer';
import type { useChatDrawerState } from '../hooks/useChatDrawerState';
import type { useSimCommandPalette } from '../hooks/useSimCommandPalette';

export interface SimViewBuilderContext {
  session: ReturnType<typeof useSimWindowSessionState>;
  prefs: ReturnType<typeof useSimPreferences>;
  altTitles: ReturnType<typeof useSimAltTitles>;
  overlayHistory: ReturnType<typeof useSimOverlayAndHistoryState>;
  dragResize: ReturnType<typeof useSimWindowDragResize>;
  chrome: ReturnType<typeof useSimThemeAndChrome>;
  viewport: ReturnType<typeof useSimViewportAndToasts>;
  ttsSignals: ReturnType<typeof useSimTtsSignals>;
  followUp: ReturnType<typeof useSimFollowUpAndTranslate>;
  genActions: ReturnType<typeof useSimGenerationActions>;
  exports: ReturnType<typeof useSimExports>;
  audio: ReturnType<typeof useSimTtsAndPodcastAudio>;
  voicePodcast: ReturnType<typeof useSimVoiceAndPodcastGen>;
  lifecycle: ReturnType<typeof useSimWindowLifecycle>;
  settingsTransfer: ReturnType<typeof useSimSettingsTransfer>;
  chatDrawer: ReturnType<typeof useChatDrawerState>;
  palette: ReturnType<typeof useSimCommandPalette>;
  winSizeResp: ReturnType<typeof useSimWindowSizeAndResponses>;
  handleSeekTimestamp: (videoId: string, tsStr: string, seconds: number) => void;
  handleToggleSimPlayback: (videoId: string) => void;
}

export function buildFeedProps(c: SimViewBuilderContext): ComponentProps<typeof FeedSimulatorGrid> {
  return {
    get videos() {
      return c.altTitles.effectiveVideos();
    },
    get appThemeMode() {
      return c.chrome.appThemeMode();
    },
    get effectiveTheme() {
      return c.chrome.effectiveTheme();
    },
    onSetAppThemeMode: c.chrome.handleSetAppThemeMode,
    get altTitlesEnabled() {
      return c.altTitles.altTitlesEnabled();
    },
    onSetAltTitlesEnabled: c.altTitles.handleSetAltTitlesEnabled,
    get altTitleMode() {
      return c.altTitles.altTitleMode();
    },
    onSetAltTitleMode: c.altTitles.handleSetAltTitleMode,
    get currentSimPage() {
      return c.overlayHistory.currentSimPage();
    },
    onSetCurrentSimPage: c.overlayHistory.setCurrentSimPage,
    get dearrowSimulated() {
      return c.altTitles.dearrowSimulated();
    },
    onSetDearrowSimulated: c.altTitles.setDearrowSimulated,
    get simulatedYouTubeTheme() {
      return c.session.simulatedYouTubeTheme();
    },
    onSetSimulatedYouTubeTheme: c.session.setSimulatedYouTubeTheme,
    get historyTabVisibility() {
      return c.overlayHistory.historyTabVisibility();
    },
    onSetHistoryTabVisibility: c.overlayHistory.setHistoryTabVisibility,
    get summaryPersona() {
      return c.session.summaryPersona();
    },
    onSetSummaryPersona: c.session.handleSetDefaultSummaryPersona,
    get channelTitleRules() {
      return c.altTitles.channelTitleRules();
    },
    onSetChannelTitleRule: c.altTitles.handleSetChannelTitleRule,
    get ruleMenuOpenId() {
      return c.altTitles.ruleMenuOpenId();
    },
    setRuleMenuOpenId: c.altTitles.setRuleMenuOpenId,
    get dearrowToggledOriginal() {
      return c.altTitles.dearrowToggledOriginal();
    },
    onClickDearrowButton: c.altTitles.handleClickDearrowButton,
    get cardTitleModes() {
      return c.altTitles.cardTitleModes();
    },
    get cardFrameSelections() {
      return c.altTitles.cardFrameSelections();
    },
    onToggleCardTitle: c.altTitles.toggleCardTitle,
    onApplyCardTitleMode: c.altTitles.handleApplyCardTitleMode,
    onRegenerateCardTitle: c.altTitles.handleRegenerateCardTitle,
    get activeMenuId() {
      return c.session.activeMenuId();
    },
    setActiveMenuId: c.session.setActiveMenuId,
    onOpenVideoWindow: c.lifecycle.openVideoWindow
  };
}

export function buildWindowsProps(c: SimViewBuilderContext): ComponentProps<typeof OpenSummaryWindowsLayer> {
  const s = c.session;
  return {
    openWindows: s.openWindows,
    setOpenWindows: s.setOpenWindows,
    effectiveVideos: c.altTitles.effectiveVideos,
    viewportSize: c.viewport.viewportSize,
    windowBounds: s.windowBounds,
    windowSizeMap: s.windowSizeMap,
    compactOptionsExpanded: s.compactOptionsExpanded,
    setCompactOptionsExpanded: s.setCompactOptionsExpanded,
    windowZIndices: s.windowZIndices,
    focusedVideoId: s.focusedVideoId,
    focusAnimatingVideoId: s.focusAnimatingVideoId,
    windowPersonas: s.windowPersonas,
    summaryPersona: s.summaryPersona,
    customPromptTemplates: c.prefs.customPromptTemplates,
    activePromptTemplateId: c.prefs.activePromptTemplateId,
    onSelectPromptTemplate: (id) => c.prefs.setActivePromptTemplateId(id),
    windowContainerRefs: s.windowContainerRefs,
    focusWindow: c.lifecycle.focusWindow,
    startVideoDrag: c.dragResize.startVideoDrag,
    startVideoResize: c.dragResize.startVideoResize,
    createVideoResizeKeyDown: c.dragResize.createVideoResizeKeyDown,
    createVideoGripKeyDown: c.dragResize.createVideoGripKeyDown,
    ttsToasts: c.viewport.ttsToasts,
    effectiveTheme: c.chrome.effectiveTheme,
    readabilityMode: s.readabilityMode,
    setReadabilityMode: s.setReadabilityMode,
    readabilityTheme: s.readabilityTheme,
    setReadabilityTheme: s.setReadabilityTheme,
    readabilityFont: s.readabilityFont,
    setReadabilityFont: s.setReadabilityFont,
    readabilitySize: s.readabilitySize,
    setReadabilitySize: s.setReadabilitySize,
    syncYouTubeTheme: s.syncYouTubeTheme,
    setSyncYouTubeTheme: s.setSyncYouTubeTheme,
    simulatedYouTubeTheme: s.simulatedYouTubeTheme,
    exportMenuOpen: s.exportMenuOpen,
    setExportMenuOpen: s.setExportMenuOpen,
    headerOverflowOpen: s.headerOverflowOpen,
    setHeaderOverflowOpen: s.setHeaderOverflowOpen,
    copiedVideoId: c.winSizeResp.copiedVideoId,
    copyVideoUrl: c.winSizeResp.copyVideoUrl,
    bumpHistoryZIndex: c.overlayHistory.bumpHistoryZIndex,
    setHistoryOpen: c.overlayHistory.setHistoryOpen,
    bumpSettingsZIndex: c.overlayHistory.bumpSettingsZIndex,
    setSettingsOpen: s.setSettingsOpen,
    genFormatting: c.chrome.genFormatting,
    minimizeWindow: c.lifecycle.minimizeWindow,
    closeWindow: c.lifecycle.closeWindow,
    handleExportTxt: c.exports.handleExportTxt,
    handleExportPdf: c.exports.handleExportPdf,
    handleExportJson: c.exports.handleExportJson,
    handleExportMarkdown: c.exports.handleExportMarkdown,
    handleCopyMarkdown: c.exports.handleCopyMarkdown,
    snapSingleWindow: c.lifecycle.snapSingleWindow,
    tileOpenWindows: c.lifecycle.tileOpenWindows,
    handleBatchExportOpenWindows: c.exports.handleBatchExportOpenWindows,
    stopTts: c.audio.stopTts,
    stopPodcastPlayback: c.audio.stopPodcastPlayback,
    stopVoiceRecognition: c.voicePodcast.stopVoiceRecognition,
    stopPodcastVoiceRecognition: c.voicePodcast.stopPodcastVoiceRecognition,
    cancelWindowFactCheck: c.genActions.cancelWindowFactCheck,
    cancelWindowTranslations: c.genActions.cancelWindowTranslations,
    cancelWindowPodcastInteraction: c.genActions.cancelWindowPodcastInteraction,
    cancelAllWindowAsyncWorkflows: c.genActions.cancelAllWindowAsyncWorkflows,
    windowModels: s.windowModels,
    setWindowModels: s.setWindowModels,
    windowFallbackNote: s.windowFallbackNote,
    setWindowFallbackNote: s.setWindowFallbackNote,
    simAskFailure: s.simAskFailure,
    setSimAskFailure: s.setSimAskFailure,
    setRegeneratedTitleSeqMap: c.altTitles.setRegeneratedTitleSeqMap,
    showTtsToast: c.viewport.showTtsToast,
    announceLive: c.viewport.announceLive,
    transcriptModes: s.transcriptModes,
    setTranscriptModes: s.setTranscriptModes,
    handleSelectWindowPersona: s.handleSelectWindowPersona,
    altTitlesEnabled: c.altTitles.altTitlesEnabled,
    handleSetAltTitlesEnabled: c.altTitles.handleSetAltTitlesEnabled,
    headerTitleModes: s.headerTitleModes,
    setHeaderTitleModes: s.setHeaderTitleModes,
    handleRegenerateCardTitle: c.altTitles.handleRegenerateCardTitle,
    summaryDefaults: c.prefs.summaryDefaults,
    setSummaryDefaults: c.prefs.setSummaryDefaults,
    factCheckResults: s.factCheckResults,
    simFactCheckUnavailable: s.simFactCheckUnavailable,
    setSimFactCheckUnavailable: s.setSimFactCheckUnavailable,
    factCheckingMap: s.factCheckingMap,
    handleRerunFactCheck: c.genActions.handleRerunFactCheck,
    ttsState: c.ttsSignals.ttsState,
    ttsVolume: c.ttsSignals.ttsVolume,
    ttsPitch: c.ttsSignals.ttsPitch,
    skipSilence: c.ttsSignals.skipSilence,
    setSkipSilence: c.ttsSignals.setSkipSilence,
    skipSilenceRef: c.ttsSignals.skipSilenceRef,
    selectedVoice: c.ttsSignals.selectedVoice,
    setSelectedVoice: c.ttsSignals.setSelectedVoice,
    selectedVoiceRef: c.ttsSignals.selectedVoiceRef,
    defaultTtsVoice: c.prefs.defaultTtsVoice,
    browserVoices: c.ttsSignals.browserVoices,
    customVoiceProfiles: c.prefs.customVoiceProfiles,
    selectedTtsModel: c.prefs.selectedTtsModel,
    activeTtsLine: c.ttsSignals.activeTtsLine,
    activeTtsTs: c.ttsSignals.activeTtsTs,
    ttsStateRef: c.ttsSignals.ttsStateRef,
    ttsDelayTimerRef: c.audio.ttsDelayTimerRef,
    ttsSentenceIndexRef: c.audio.ttsSentenceIndexRef,
    ttsPendingRestartRef: c.audio.ttsPendingRestartRef,
    ttsProgressStateRef: c.audio.ttsProgressStateRef,
    scheduleTtsRestart: c.audio.scheduleTtsRestart,
    resolveSimulatorTtsText: c.audio.resolveSimulatorTtsText,
    cancelSimulatorSpeechKeepPaused: c.audio.cancelSimulatorSpeechKeepPaused,
    buildTtsSentencePlan: c.audio.buildTtsSentencePlan,
    toggleTts: c.audio.toggleTts,
    rewindTts: c.audio.rewindTts,
    skipTts: c.audio.skipTts,
    setTtsRate: c.audio.setTtsRate,
    cycleTtsRate: c.audio.cycleTtsRate,
    applyTtsVolume: c.audio.applyTtsVolume,
    applyTtsPitch: c.audio.applyTtsPitch,
    activeSeek: s.activeSeek,
    simPlaybackPlaying: s.simPlaybackPlaying,
    followAlong: s.followAlong,
    handleToggleFollowAlong: s.handleToggleFollowAlong,
    handleSeekTimestamp: c.handleSeekTimestamp,
    handleToggleSimPlayback: c.handleToggleSimPlayback,
    transcriptSearch: s.transcriptSearch,
    setTranscriptSearch: s.setTranscriptSearch,
    transcriptFilterOnly: s.transcriptFilterOnly,
    setTranscriptFilterOnly: s.setTranscriptFilterOnly,
    activeMatchIndex: s.activeMatchIndex,
    setActiveMatchIndex: s.setActiveMatchIndex,
    closedSummariesCount: () => c.overlayHistory.closedSummaries().length,
    responseRatings: c.overlayHistory.responseRatings,
    openRatingNoteKey: c.overlayHistory.openRatingNoteKey,
    setOpenRatingNoteKey: c.overlayHistory.setOpenRatingNoteKey,
    handleRateResponse: c.winSizeResp.handleRateResponse,
    conversationTurns: c.followUp.conversationTurns,
    isAnsweringFollowUp: c.followUp.isAnsweringFollowUp,
    regeneratingTurnIdx: c.followUp.regeneratingTurnIdx,
    handleEditAndRegenerateTurn: c.followUp.handleEditAndRegenerateTurn,
    handleRegenerateTurn: c.followUp.handleRegenerateTurn,
    handleStepTurnVersion: c.followUp.handleStepTurnVersion,
    handleDeleteFollowUpTurn: c.followUp.handleDeleteFollowUpTurn,
    handleClearFollowUpHistory: c.followUp.handleClearFollowUpHistory,
    followUpMode: c.followUp.followUpMode,
    handleChangeFollowUpMode: c.followUp.handleChangeFollowUpMode,
    liveSessionActive: c.followUp.liveSessionActive,
    handleToggleLiveSession: c.followUp.handleToggleLiveSession,
    simFollowUpErrorKind: c.followUp.simFollowUpErrorKind,
    setSimFollowUpErrorKind: c.followUp.setSimFollowUpErrorKind,
    followUpErrorState: c.followUp.followUpErrorState,
    handleRetryFollowUpError: c.followUp.handleRetryFollowUpError,
    handleTryNextFollowUpModel: c.followUp.handleTryNextFollowUpModel,
    handleResetModelCooldowns: c.followUp.handleResetModelCooldowns,
    windowTranslateTargetLang: c.followUp.windowTranslateTargetLang,
    setWindowTranslateTargetLang: c.followUp.setWindowTranslateTargetLang,
    translateTargetLang: c.prefs.translateTargetLang,
    translationsMap: c.followUp.translationsMap,
    translatingMap: c.followUp.translatingMap,
    translatingLangMap: c.followUp.translatingLangMap,
    handleTranslateActive: c.followUp.handleTranslateActive,
    handleToggleTranslationView: c.followUp.handleToggleTranslationView,
    translatedTranscriptEnabled: c.prefs.translatedTranscriptEnabled,
    setTranslatedTranscriptEnabled: c.prefs.setTranslatedTranscriptEnabled,
    decisionCoordinatorEnabled: c.prefs.decisionCoordinatorEnabled,
    decisionCoordinatorSessionUnavailable: c.prefs.decisionCoordinatorSessionUnavailable,
    setDecisionCoordinatorSessionUnavailable: c.prefs.setDecisionCoordinatorSessionUnavailable,
    composerText: c.followUp.composerText,
    handleChangeComposerText: c.followUp.handleChangeComposerText,
    composerModel: c.followUp.composerModel,
    handleSelectComposerModel: c.followUp.handleSelectComposerModel,
    simFollowUpUnavailable: c.followUp.simFollowUpUnavailable,
    setSimFollowUpUnavailable: c.followUp.setSimFollowUpUnavailable,
    followUpFallbackNote: c.followUp.followUpFallbackNote,
    composerGSearch: c.followUp.composerGSearch,
    setComposerGSearch: c.followUp.setComposerGSearch,
    composerGMaps: c.followUp.composerGMaps,
    setComposerGMaps: c.followUp.setComposerGMaps,
    isRecordingVoice: c.followUp.isRecordingVoice,
    voiceInputEngine: c.prefs.voiceInputEngine,
    handleToggleVoiceInput: c.voicePodcast.handleToggleVoiceInput,
    handleSendFollowUp: c.followUp.handleSendFollowUp,
    podcastHostCount: s.podcastHostCount,
    setPodcastHostCount: s.setPodcastHostCount,
    setPodcastHostsMap: s.setPodcastHostsMap,
    getPodcastHostsForVideo: s.getPodcastHostsForVideo,
    podcastEpisodes: s.podcastEpisodes,
    podcastGenerating: s.podcastGenerating,
    podcastInteracting: s.podcastInteracting,
    podcastListeningVoice: s.podcastListeningVoice,
    podcastPlaybackStatus: s.podcastPlaybackStatus,
    podcastActiveTurnIdx: s.podcastActiveTurnIdx,
    setPodcastActiveTurnIdx: s.setPodcastActiveTurnIdx,
    podcastRate: s.podcastRate,
    setPodcastRate: s.setPodcastRate,
    podcastRateRef: s.podcastRateRef,
    podcastQaDraft: s.podcastQaDraft,
    setPodcastQaDraft: s.setPodcastQaDraft,
    handleGeneratePodcast: c.voicePodcast.handleGeneratePodcast,
    pausePodcastPlayback: c.audio.pausePodcastPlayback,
    playPodcastTurns: c.audio.playPodcastTurns,
    handleSubmitPodcastInteraction: c.voicePodcast.handleSubmitPodcastInteraction,
    handleTogglePodcastVoiceQuestion: c.voicePodcast.handleTogglePodcastVoiceQuestion
  } as ComponentProps<typeof OpenSummaryWindowsLayer>;
}

export function buildHistoryProps(c: SimViewBuilderContext): ComponentProps<typeof SimulatorHistoryLayer> {
  const s = c.session;
  return {
    historyOpen: c.overlayHistory.historyOpen,
    setHistoryOpen: c.overlayHistory.setHistoryOpen,
    historyBounds: c.overlayHistory.historyBounds,
    setHistoryBounds: c.overlayHistory.setHistoryBounds,
    historyZIndex: c.overlayHistory.historyZIndex,
    bumpHistoryZIndex: c.overlayHistory.bumpHistoryZIndex,
    bumpSettingsZIndex: c.overlayHistory.bumpSettingsZIndex,
    setSettingsOpen: s.setSettingsOpen,
    viewportSize: c.viewport.viewportSize,
    createOverlayHandlers: c.dragResize.createOverlayHandlers,
    historySearch: c.overlayHistory.historySearch,
    setHistorySearch: c.overlayHistory.setHistorySearch,
    closedSummaries: c.overlayHistory.closedSummaries,
    pinnedHistoryIds: c.overlayHistory.pinnedHistoryIds,
    togglePinHistoryId: (id: string) => {
      const pinned = c.overlayHistory.togglePinHistoryId(id);
      c.viewport.announceLive(pinned ? 'Pinned summary to top of history' : 'Unpinned summary');
    },
    reopenSummary: c.lifecycle.reopenSummary,
    deleteFromHistory: c.lifecycle.deleteFromHistory,
    bulkDeleteFromHistory: c.lifecycle.bulkDeleteFromHistory,
    clearAllHistory: c.lifecycle.clearAllHistory,
    historyTabVisibility: c.overlayHistory.historyTabVisibility,
    showHistoryBottomTab: c.overlayHistory.showHistoryBottomTab,
    historyPageScope: c.overlayHistory.historyPageScope,
    currentSimPage: c.overlayHistory.currentSimPage,
    isFullscreen: c.viewport.isFullscreen,
    openWindows: s.openWindows,
    focusedVideoId: s.focusedVideoId,
    effectiveVideos: c.altTitles.effectiveVideos,
    conversationTurns: c.followUp.conversationTurns,
    factCheckResults: s.factCheckResults,
    ttsState: c.ttsSignals.ttsState,
    podcastPlaybackStatus: s.podcastPlaybackStatus,
    podcastEpisodes: s.podcastEpisodes,
    podcastActiveTurnIdx: s.podcastActiveTurnIdx,
    toggleTts: c.audio.toggleTts,
    resolveSimulatorTtsText: c.audio.resolveSimulatorTtsText,
    stopTts: c.audio.stopTts,
    pausePodcastPlayback: c.audio.pausePodcastPlayback,
    playPodcastTurns: c.audio.playPodcastTurns,
    stopPodcastPlayback: c.audio.stopPodcastPlayback,
    maximizeWindow: c.lifecycle.maximizeWindow,
    closeWindow: c.lifecycle.closeWindow,
    tileOpenWindows: c.lifecycle.tileOpenWindows,
    handleBatchExportHistory: c.exports.handleBatchExportHistory
  };
}

export function buildConfigOverlaysProps(c: SimViewBuilderContext): ComponentProps<typeof SimulatorConfigOverlays> {
  const s = c.session;
  return {
    quickMenuOpen: s.quickMenuOpen,
    setQuickMenuOpen: s.setQuickMenuOpen,
    quickMenuBounds: c.overlayHistory.quickMenuBounds,
    setQuickMenuBounds: c.overlayHistory.setQuickMenuBounds,
    quickMenuZIndex: c.overlayHistory.quickMenuZIndex,
    bumpQuickMenuZIndex: c.overlayHistory.bumpQuickMenuZIndex,
    settingsOpen: s.settingsOpen,
    setSettingsOpen: s.setSettingsOpen,
    settingsBounds: c.chrome.settingsBounds,
    setSettingsBounds: c.chrome.setSettingsBounds,
    settingsZIndex: c.overlayHistory.settingsZIndex,
    bumpSettingsZIndex: c.overlayHistory.bumpSettingsZIndex,
    bumpHistoryZIndex: c.overlayHistory.bumpHistoryZIndex,
    setHistoryOpen: c.overlayHistory.setHistoryOpen,
    viewportSize: c.viewport.viewportSize,
    closedSummariesCount: () => c.overlayHistory.closedSummaries().length,
    createOverlayHandlers: c.dragResize.createOverlayHandlers,
    appThemeMode: c.chrome.appThemeMode,
    effectiveTheme: c.chrome.effectiveTheme,
    handleSetAppThemeMode: c.chrome.handleSetAppThemeMode,
    uiAccentColor: c.chrome.uiAccentColor,
    setUiAccentColor: c.chrome.setUiAccentColor,
    continueAudioOnMinimize: c.chrome.continueAudioOnMinimize,
    setContinueAudioOnMinimize: c.chrome.setContinueAudioOnMinimize,
    openWindowsRef: s.openWindowsRef,
    stopTts: c.audio.stopTts,
    stopPodcastPlayback: c.audio.stopPodcastPlayback,
    uiFormatting: c.chrome.uiFormatting,
    setUiFormatting: c.chrome.setUiFormatting,
    genFormatting: c.chrome.genFormatting,
    setGenFormatting: c.chrome.setGenFormatting,
    defaultReadabilityTheme: c.prefs.defaultReadabilityTheme,
    setDefaultReadabilityTheme: c.prefs.setDefaultReadabilityTheme,
    defaultSyncYouTubeTheme: c.prefs.defaultSyncYouTubeTheme,
    setDefaultSyncYouTubeTheme: c.prefs.setDefaultSyncYouTubeTheme,
    defaultSummaryModel: c.prefs.defaultSummaryModel,
    setDefaultSummaryModel: c.prefs.setDefaultSummaryModel,
    defaultSummarySource: c.prefs.defaultSummarySource,
    setDefaultSummarySource: c.prefs.setDefaultSummarySource,
    summaryPersona: s.summaryPersona,
    handleSetDefaultSummaryPersona: s.handleSetDefaultSummaryPersona,
    outputLanguage: c.prefs.outputLanguage,
    setOutputLanguage: c.prefs.setOutputLanguage,
    autoStartSummary: c.prefs.autoStartSummary,
    setAutoStartSummary: c.prefs.setAutoStartSummary,
    summaryDefaults: c.prefs.summaryDefaults,
    setSummaryDefaults: c.prefs.setSummaryDefaults,
    altTitleMode: c.altTitles.altTitleMode,
    handleSetAltTitleMode: c.altTitles.handleSetAltTitleMode,
    channelTitleRules: c.altTitles.channelTitleRules,
    handleSetChannelTitleRule: c.altTitles.handleSetChannelTitleRule,
    setCardTitleModes: c.altTitles.setCardTitleModes,
    defaultPodcastHostCount: c.prefs.defaultPodcastHostCount,
    setDefaultPodcastHostCount: c.prefs.setDefaultPodcastHostCount,
    defaultPodcastHosts: c.prefs.defaultPodcastHosts,
    setDefaultPodcastHosts: c.prefs.setDefaultPodcastHosts,
    podcastSynthesisMode: c.prefs.podcastSynthesisMode,
    setPodcastSynthesisMode: c.prefs.setPodcastSynthesisMode,
    defaultPodcastRate: c.prefs.defaultPodcastRate,
    setDefaultPodcastRate: c.prefs.setDefaultPodcastRate,
    followAlong: s.followAlong,
    handleToggleFollowAlong: s.handleToggleFollowAlong,
    defaultSkipSilence: c.prefs.defaultSkipSilence,
    setDefaultSkipSilence: c.prefs.setDefaultSkipSilence,
    voiceInputEngine: c.prefs.voiceInputEngine,
    setVoiceInputEngine: c.prefs.setVoiceInputEngine,
    voiceRecRef: c.ttsSignals.voiceRecRef,
    podcastVoiceRecRef: c.ttsSignals.podcastVoiceRecRef,
    stopVoiceRecognition: c.voicePodcast.stopVoiceRecognition,
    stopPodcastVoiceRecognition: c.voicePodcast.stopPodcastVoiceRecognition,
    defaultTtsVoice: c.prefs.defaultTtsVoice,
    setDefaultTtsVoice: c.prefs.setDefaultTtsVoice,
    browserVoices: c.ttsSignals.browserVoices,
    defaultTtsRate: c.prefs.defaultTtsRate,
    setDefaultTtsRate: c.prefs.setDefaultTtsRate,
    defaultTtsPitch: c.prefs.defaultTtsPitch,
    setDefaultTtsPitch: c.prefs.setDefaultTtsPitch,
    defaultTtsVolume: c.prefs.defaultTtsVolume,
    setDefaultTtsVolume: c.prefs.setDefaultTtsVolume,
    showHistoryBottomTab: c.overlayHistory.showHistoryBottomTab,
    setShowHistoryBottomTab: c.overlayHistory.setShowHistoryBottomTab,
    historyPageScope: c.overlayHistory.historyPageScope,
    setHistoryPageScope: c.overlayHistory.setHistoryPageScope,
    historyTabVisibility: c.overlayHistory.historyTabVisibility,
    setHistoryTabVisibility: c.overlayHistory.setHistoryTabVisibility,
    currentSimPage: c.overlayHistory.currentSimPage,
    setCurrentSimPage: c.overlayHistory.setCurrentSimPage,
    clearAllHistory: c.lifecycle.clearAllHistory,
    simApiKeys: c.prefs.simApiKeys,
    setSimApiKeys: c.prefs.setSimApiKeys,
    customModels: c.prefs.customModels,
    setCustomModels: c.prefs.setCustomModels,
    handleResetAllSettings: c.settingsTransfer.handleResetAllSettings,
    decisionCoordinatorEnabled: c.prefs.decisionCoordinatorEnabled,
    setDecisionCoordinatorEnabled: c.prefs.setDecisionCoordinatorEnabled,
    decisionCoordinatorSessionUnavailable: c.prefs.decisionCoordinatorSessionUnavailable,
    setDecisionCoordinatorSessionUnavailable: c.prefs.setDecisionCoordinatorSessionUnavailable,
    transcribeModel: c.prefs.transcribeModel,
    setTranscribeModel: c.prefs.setTranscribeModel,
    translatedTranscriptEnabled: c.prefs.translatedTranscriptEnabled,
    setTranslatedTranscriptEnabled: c.prefs.setTranslatedTranscriptEnabled,
    translateModel: c.prefs.translateModel,
    setTranslateModel: c.prefs.setTranslateModel,
    translateTargetLang: c.prefs.translateTargetLang,
    setTranslateTargetLang: c.prefs.setTranslateTargetLang,
    selectedTtsModel: c.prefs.selectedTtsModel,
    setSelectedTtsModel: c.prefs.setSelectedTtsModel,
    liveFollowUpModel: c.prefs.liveFollowUpModel,
    setLiveFollowUpModel: c.prefs.setLiveFollowUpModel,
    customVoiceProfiles: c.prefs.customVoiceProfiles,
    setCustomVoiceProfiles: c.prefs.setCustomVoiceProfiles,
    customPromptTemplates: c.prefs.customPromptTemplates,
    setCustomPromptTemplates: c.prefs.setCustomPromptTemplates,
    activePromptTemplateId: c.prefs.activePromptTemplateId,
    setActivePromptTemplateId: c.prefs.setActivePromptTemplateId,
    handleBuildSettingsExportPayload: c.settingsTransfer.handleBuildSettingsExportPayload,
    handleImportSettingsJson: c.settingsTransfer.handleImportSettingsJson,
    announceLive: c.viewport.announceLive
  };
}

export function buildChatDrawerProps(c: SimViewBuilderContext): ComponentProps<typeof AiChatDrawer> {
  const cd = c.chatDrawer;
  return {
    get open() {
      return cd.chatDrawerOpen();
    },
    onClose: () => cd.setChatDrawerOpen(false),
    get threads() {
      return cd.threads();
    },
    get activeThread() {
      return cd.activeThread();
    },
    onCreateThread: cd.createThread,
    onSelectThread: cd.selectThread,
    onRenameThread: cd.renameThread,
    onTogglePinThread: cd.togglePinThread,
    onDeleteThread: cd.deleteThread,
    onCleanupEmptyThreads: cd.cleanupEmptyThreads,
    onCleanupUnpinnedThreads: cd.cleanupUnpinnedThreads,
    onDeleteMessage: cd.deleteMessage,
    get messages() {
      return cd.messages();
    },
    setMessages: cd.setMessages,
    get allRoles() {
      return cd.allRoles();
    },
    get activeRoleId() {
      return cd.activeRoleId();
    },
    onSelectRoleId: cd.setActiveRoleId,
    get activeRole() {
      return cd.activeRole();
    },
    onCreateRole: cd.createRole,
    onDeleteRole: cd.deleteRole,
    onClearHistory: cd.clearHistory,
    get includeVideoContext() {
      return cd.includeVideoContext();
    },
    onToggleIncludeVideoContext: cd.setIncludeVideoContext,
    get videoContextCandidates() {
      return c.overlayHistory.chatVideoContextCandidates();
    },
    get activeWindowVideoId() {
      return c.overlayHistory.activeChatWindowVideoId();
    },
    get selectedContextVideoId() {
      return cd.selectedContextVideoId();
    },
    onSelectContextVideoId: cd.setSelectedContextVideoId,
    get drawerWidth() {
      return cd.drawerWidth();
    },
    onResizeDrawerWidth: cd.setDrawerWidth,
    get selectedModel() {
      return cd.selectedModel();
    },
    onSelectModel: cd.setSelectedModel,
    get promptTemplates() {
      return cd.allPromptTemplates();
    },
    get customRoles() {
      return cd.customRoles();
    },
    get customPromptTemplates() {
      return cd.customPromptTemplates();
    },
    onCreatePromptTemplate: cd.createPromptTemplate,
    onDeletePromptTemplate: cd.deletePromptTemplate,
    onBranchThreadFromMessage: cd.branchThreadFromMessage,
    onToggleStarMessage: cd.toggleStarMessage,
    onImportBookmarks: cd.importBookmarks,
    onImportBackup: cd.importChatBackup
  };
}

export function buildCommandPaletteProps(c: SimViewBuilderContext): ComponentProps<typeof CommandPaletteModal> {
  return {
    get open() {
      return c.palette.commandPaletteOpen();
    },
    onClose: () => c.palette.setCommandPaletteOpen(false),
    onExecute: c.palette.executeCommandPaletteAction,
    onOpenShortcuts: () => c.palette.setShortcutsOpen(true),
    get items() {
      return c.palette.paletteItems();
    },
    get prefs() {
      return c.palette.commandPalettePrefs();
    },
    onTogglePin: c.palette.togglePinCommand,
    onClearRecent: c.palette.clearRecentCommands
  };
}
