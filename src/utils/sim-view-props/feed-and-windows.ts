import type { ComponentProps } from 'solid-js';
import type { FeedSimulatorGrid } from '../../components/FeedSimulatorGrid';
import type { OpenSummaryWindowsLayer } from '../../components/OpenSummaryWindowsLayer';
import type { SimulatorHistoryLayer } from '../../components/SimulatorHistoryLayer';
import type { SimulatorConfigOverlays } from '../../components/SimulatorConfigOverlays';
import type { AiChatDrawer } from '../../components/AiChatDrawer';
import type { CommandPaletteModal } from '../../components/CommandPaletteModal';
import type { useSimWindowSessionState } from '../../hooks/useSimWindowSessionState';
import type { useSimWindowSizeAndResponses } from '../../hooks/useSimWindowSizeAndResponses';
import type { useSimPreferences } from '../../hooks/useSimPreferences';
import type { useSimAltTitles } from '../../hooks/useSimAltTitles';
import type { useSimOverlayAndHistoryState } from '../../hooks/useSimOverlayAndHistoryState';
import type { useSimWindowDragResize } from '../../hooks/useSimWindowDragResize';
import type { useSimThemeAndChrome } from '../../hooks/useSimThemeAndChrome';
import type { useSimViewportAndToasts } from '../../hooks/useSimViewportAndToasts';
import type { useSimTtsSignals } from '../../hooks/useSimTtsSignals';
import type { useSimFollowUpAndTranslate } from '../../hooks/useSimFollowUpAndTranslate';
import type { useSimGenerationActions } from '../../hooks/useSimGenerationActions';
import type { useSimExports } from '../../hooks/useSimExports';
import type { useSimTtsAndPodcastAudio } from '../../hooks/useSimTtsAndPodcastAudio';
import type { useSimVoiceAndPodcastGen } from '../../hooks/useSimVoiceAndPodcastGen';
import type { useSimWindowLifecycle } from '../../hooks/useSimWindowLifecycle';
import type { useSimSettingsTransfer } from '../../hooks/useSimSettingsTransfer';
import type { useChatDrawerState } from '../../hooks/useChatDrawerState';
import type { useSimCommandPalette } from '../../hooks/useSimCommandPalette';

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

