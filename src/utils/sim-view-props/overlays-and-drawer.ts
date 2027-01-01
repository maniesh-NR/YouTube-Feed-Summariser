import type { ComponentProps } from 'solid-js';
import type { SimulatorHistoryLayer } from '../../components/SimulatorHistoryLayer';
import type { SimulatorConfigOverlays } from '../../components/SimulatorConfigOverlays';
import type { AiChatDrawer } from '../../components/AiChatDrawer';
import type { CommandPaletteModal } from '../../components/CommandPaletteModal';
import type { SimViewBuilderContext } from './feed-and-windows';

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
