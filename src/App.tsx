import { Show, Suspense, lazy, onCleanup, onMount } from 'solid-js';
import { AppHeader } from './components/AppHeader';
import { AppSimulatorView } from './components/AppSimulatorView';
import { AppSecondaryOverlays } from './components/AppSecondaryOverlays';
import { useSimWindowSessionState } from './hooks/useSimWindowSessionState';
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
  resolveEscapeDismissTarget,
  resolveFocusTrapStep,
  resolveWindowKeyboardShortcut
} from './utils/userscript-helpers';
import { getBrowserLocalStorage } from './utils/simulator-storage';
import { cleanupSimulatorAsyncOnUnmount } from './utils/simulator-cleanup';
import { DEFAULT_SIM_SUMMARY_OPTS } from './utils/simulator-defaults';
import {
  buildChatDrawerProps,
  buildCommandPaletteProps,
  buildConfigOverlaysProps,
  buildFeedProps,
  buildHistoryProps,
  buildWindowsProps,
  type SimViewBuilderContext
} from './utils/sim-view-props';

const LazySettingsDocsTabs = lazy(() =>
  import('./components/SettingsDocsTabs').then((mod) => ({ default: mod.SettingsDocsTabs }))
);

export default function App() {
  let announceLiveFn: (msg: string) => void = () => {};
  const session = useSimWindowSessionState((msg) => announceLiveFn(msg));

  const viewport = useSimViewportAndToasts(session.focusedVideoId);
  announceLiveFn = viewport.announceLive;

  const chrome = useSimThemeAndChrome(viewport.announceLive);
  const prefs = useSimPreferences(DEFAULT_SIM_SUMMARY_OPTS);
  const chatDrawer = useChatDrawerState();

  const altTitles = useSimAltTitles({
    simulatorContainerRef: session.simulatorContainerRef,
    activeTab: session.activeTab,
    openWindows: session.openWindows,
    decisionCoordinatorEnabled: prefs.decisionCoordinatorEnabled,
    decisionCoordinatorSessionUnavailable: prefs.decisionCoordinatorSessionUnavailable,
    setHeaderTitleModes: session.setHeaderTitleModes,
    announceLive: viewport.announceLive,
    showTtsToast: viewport.showTtsToast
  });

  const overlayHistory = useSimOverlayAndHistoryState({
    openWindows: session.openWindows,
    focusedVideoId: session.focusedVideoId,
    effectiveVideos: altTitles.effectiveVideos
  });

  const dragResize = useSimWindowDragResize({
    getViewportSize: () => viewport.viewportSize(),
    setHistoryBounds: overlayHistory.setHistoryBounds,
    setQuickMenuBounds: overlayHistory.setQuickMenuBounds,
    setSettingsBounds: chrome.setSettingsBounds,
    setWindowBounds: session.setWindowBounds,
    setWindowSizeMap: session.setWindowSizeMap
  });

  const ttsSignals = useSimTtsSignals({
    defaultTtsVoice: prefs.defaultTtsVoice,
    customVoiceProfiles: prefs.customVoiceProfiles,
    selectedTtsModel: prefs.selectedTtsModel,
    effectiveVideos: altTitles.effectiveVideos
  });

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
    session.setActiveSeek((prev) => ({
      ...prev,
      [videoId]: { seconds, tsStr, cueIndex: cueIdx >= 0 ? cueIdx : 0, updatedAt: Date.now() }
    }));
    if (cueLineIdx !== null) {
      ttsSignals.setActiveTtsLine((prev) => ({ ...prev, [videoId]: cueLineIdx }));
      ttsSignals.setActiveTtsTs((prev) => ({ ...prev, [videoId]: tsStr }));
    }
    const cleanTs = tsStr.replace(/[\[\]]/g, '');
    viewport.showTtsToast(`Jumped to ${cleanTs}`, videoId);
    viewport.announceLive(`Jumped to ${cleanTs}`);
  };

  const handleToggleSimPlayback = (videoId: string) => {
    const video = altTitles.effectiveVideos().find((v) => v.id === videoId);
    if (!video) return;
    const parsed = parseTranscriptCues(video.transcript, { skipSilence: false });
    session.handleToggleSimPlayback(video, (sec) => {
      const resolved = parsed.cues.length > 0
        ? findTranscriptCueIndexForSeconds(parsed.cues, sec)
        : -1;
      const cue = resolved >= 0 ? parsed.cues[resolved] : null;
      return {
        tsStr: cue?.tsStr || `[${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}]`,
        cueIndex: resolved >= 0 ? resolved : 0
      };
    });
  };

  onMount(() => {
    const handleClick = () => {
      session.setActiveMenuId(null);
      altTitles.setRuleMenuOpenId(null);
      session.setHeaderOverflowOpen({});
    };
    window.addEventListener('click', handleClick);
    onCleanup(() => window.removeEventListener('click', handleClick));
  });

  const settingsTransfer = useSimSettingsTransfer({
    defaultSummaryOpts: DEFAULT_SIM_SUMMARY_OPTS,
    appThemeMode: chrome.appThemeMode,
    setAppThemeMode: chrome.setAppThemeMode,
    handleSetAppThemeMode: chrome.handleSetAppThemeMode,
    uiAccentColor: chrome.uiAccentColor,
    setUiAccentColor: chrome.setUiAccentColor,
    uiFormatting: chrome.uiFormatting,
    setUiFormatting: chrome.setUiFormatting,
    genFormatting: chrome.genFormatting,
    setGenFormatting: chrome.setGenFormatting,
    defaultReadabilityTheme: prefs.defaultReadabilityTheme,
    setDefaultReadabilityTheme: prefs.setDefaultReadabilityTheme,
    defaultSyncYouTubeTheme: prefs.defaultSyncYouTubeTheme,
    setDefaultSyncYouTubeTheme: prefs.setDefaultSyncYouTubeTheme,
    defaultSummaryModel: prefs.defaultSummaryModel,
    setDefaultSummaryModel: prefs.setDefaultSummaryModel,
    defaultSummarySource: prefs.defaultSummarySource,
    setDefaultSummarySource: prefs.setDefaultSummarySource,
    summaryPersona: session.summaryPersona,
    handleSetDefaultSummaryPersona: session.handleSetDefaultSummaryPersona,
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
    continueAudioOnMinimize: chrome.continueAudioOnMinimize,
    setContinueAudioOnMinimize: chrome.setContinueAudioOnMinimize,
    followAlong: session.followAlong,
    setFollowAlong: session.setFollowAlong,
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
    setSettingsBounds: chrome.setSettingsBounds,
    announceLive: viewport.announceLive,
    getStorage: getBrowserLocalStorage
  });

  const followUp = useSimFollowUpAndTranslate({
    openWindowsRef: session.openWindowsRef,
    isMountedRef: session.isMountedRef,
    followUpTimersRef: session.followUpTimersRef,
    followUpSeqRef: session.followUpSeqRef,
    translateTimersRef: session.translateTimersRef,
    translateSeqRef: session.translateSeqRef,
    liveFollowUpModel: prefs.liveFollowUpModel,
    windowModels: session.windowModels,
    setWindowModels: session.setWindowModels,
    translateTargetLang: prefs.translateTargetLang,
    translateModel: prefs.translateModel,
    showTtsToast: viewport.showTtsToast,
    announceLive: viewport.announceLive,
    getStorage: getBrowserLocalStorage
  });

  useSimStorageSync({
    storageBootResultRef: overlayHistory.storageBootResultRef,
    openWindowsRef: session.openWindowsRef,
    openWindows: session.openWindows,
    simulatedYouTubeTheme: session.simulatedYouTubeTheme,
    syncYouTubeTheme: session.syncYouTubeTheme,
    setClosedSummaries: overlayHistory.setClosedSummaries,
    setPodcastEpisodes: session.setPodcastEpisodes,
    setReadabilityTheme: session.setReadabilityTheme,
    announceLive: viewport.announceLive
  });

  const genActions = useSimGenerationActions({
    isMountedRef: session.isMountedRef,
    miscTimersRef: session.miscTimersRef,
    factCheckTimersRef: session.factCheckTimersRef,
    factCheckSeqRef: session.factCheckSeqRef,
    translateTimersRef: session.translateTimersRef,
    translateSeqRef: session.translateSeqRef,
    podcastGenTimersRef: session.podcastGenTimersRef,
    podcastGenSeqRef: session.podcastGenSeqRef,
    podcastInteractTimersRef: session.podcastInteractTimersRef,
    podcastInteractSeqRef: session.podcastInteractSeqRef,
    followUpTimersRef: session.followUpTimersRef,
    followUpSeqRef: session.followUpSeqRef,
    followUpInFlightRef: followUp.followUpInFlightRef,
    openWindowsRef: session.openWindowsRef,
    effectiveVideos: altTitles.effectiveVideos,
    windowPersonas: session.windowPersonas,
    summaryPersona: session.summaryPersona,
    summaryDefaults: prefs.summaryDefaults,
    windowModels: session.windowModels,
    defaultSummaryModel: prefs.defaultSummaryModel,
    simFactCheckUnavailable: session.simFactCheckUnavailable,
    setFactCheckingMap: session.setFactCheckingMap,
    setFactCheckResults: session.setFactCheckResults,
    setTranslatingMap: followUp.setTranslatingMap,
    setTranslatingLangMap: followUp.setTranslatingLangMap,
    setTranslationsMap: followUp.setTranslationsMap,
    setPodcastGenerating: session.setPodcastGenerating,
    setPodcastInteracting: session.setPodcastInteracting,
    setIsAnsweringFollowUp: followUp.setIsAnsweringFollowUp,
    setRegeneratingTurnIdx: followUp.setRegeneratingTurnIdx,
    showTtsToast: viewport.showTtsToast,
    announceLive: viewport.announceLive
  });

  const winSizeResp = useSimWindowSizeAndResponses({
    openWindows: session.openWindows,
    windowContainerRefs: session.windowContainerRefs,
    setWindowSizeMap: session.setWindowSizeMap,
    responseRatings: overlayHistory.responseRatings,
    setResponseRatings: overlayHistory.setResponseRatings,
    scheduleTrackedMiscTimer: genActions.scheduleTrackedMiscTimer,
    announceLive: viewport.announceLive
  });

  const exports = useSimExports({
    openWindows: session.openWindows,
    effectiveVideos: altTitles.effectiveVideos,
    focusedVideoId: session.focusedVideoId,
    summaryPersona: session.summaryPersona,
    windowPersonas: session.windowPersonas,
    transcriptModes: session.transcriptModes,
    windowModels: session.windowModels,
    composerModel: followUp.composerModel,
    conversationTurns: followUp.conversationTurns,
    responseRatings: overlayHistory.responseRatings,
    ttsState: ttsSignals.ttsState,
    ttsVolume: ttsSignals.ttsVolume,
    ttsPitch: ttsSignals.ttsPitch,
    selectedVoice: ttsSignals.selectedVoice,
    setExportMenuOpen: session.setExportMenuOpen,
    showTtsToast: viewport.showTtsToast,
    announceLive: viewport.announceLive
  });

  const audio = useSimTtsAndPodcastAudio({
    openWindowsRef: session.openWindowsRef,
    effectiveVideosRef: ttsSignals.effectiveVideosRef,
    translationsMapRef: followUp.translationsMapRef,
    podcastEpisodesRef: session.podcastEpisodesRef,
    podcastRateRef: session.podcastRateRef,
    podcastRate: session.podcastRate,
    podcastPlaybackStatus: session.podcastPlaybackStatus,
    setPodcastPlaybackStatus: session.setPodcastPlaybackStatus,
    setPodcastActiveTurnIdx: session.setPodcastActiveTurnIdx,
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
    showTtsToast: viewport.showTtsToast,
    announceLive: viewport.announceLive,
    getStorage: getBrowserLocalStorage
  });

  const voicePodcast = useSimVoiceAndPodcastGen({
    openWindowsRef: session.openWindowsRef,
    isMountedRef: session.isMountedRef,
    voiceRecRef: ttsSignals.voiceRecRef,
    voiceRunSeqRef: ttsSignals.voiceRunSeqRef,
    podcastVoiceRecRef: ttsSignals.podcastVoiceRecRef,
    podcastVoiceRunSeqRef: ttsSignals.podcastVoiceRunSeqRef,
    podcastGenSeqRef: session.podcastGenSeqRef,
    podcastGenTimersRef: session.podcastGenTimersRef,
    podcastInteractSeqRef: session.podcastInteractSeqRef,
    podcastInteractTimersRef: session.podcastInteractTimersRef,
    podcastEpisodesRef: session.podcastEpisodesRef,
    podcastStatusRef: audio.podcastStatusRef,
    podcastEpisodes: session.podcastEpisodes,
    setPodcastEpisodes: session.setPodcastEpisodes,
    setPodcastGenerating: session.setPodcastGenerating,
    setPodcastInteracting: session.setPodcastInteracting,
    setPodcastActiveTurnIdx: session.setPodcastActiveTurnIdx,
    setPodcastPlaybackStatus: session.setPodcastPlaybackStatus,
    podcastActiveTurnIdx: session.podcastActiveTurnIdx,
    podcastQaDraft: session.podcastQaDraft,
    setPodcastQaDraft: session.setPodcastQaDraft,
    setComposerText: followUp.setComposerText,
    setIsRecordingVoice: followUp.setIsRecordingVoice,
    setPodcastListeningVoice: session.setPodcastListeningVoice,
    voiceInputEngine: prefs.voiceInputEngine,
    continueAudioOnMinimize: chrome.continueAudioOnMinimize,
    stopPodcastPlayback: audio.stopPodcastPlayback,
    pausePodcastPlayback: audio.pausePodcastPlayback,
    playPodcastTurns: audio.playPodcastTurns,
    cancelWindowPodcastInteraction: genActions.cancelWindowPodcastInteraction,
    clearTimerMapKey: genActions.clearTimerMapKey,
    getPodcastHostsForVideo: session.getPodcastHostsForVideo,
    showTtsToast: viewport.showTtsToast,
    announceLive: viewport.announceLive,
    getStorage: getBrowserLocalStorage
  });

  onMount(() => {
    session.isMountedRef.current = true;
    onCleanup(() => {
      cleanupSimulatorAsyncOnUnmount({
        isMountedRef: session.isMountedRef,
        factCheckTimersRef: session.factCheckTimersRef,
        factCheckSeqRef: session.factCheckSeqRef,
        translateTimersRef: session.translateTimersRef,
        translateSeqRef: session.translateSeqRef,
        followUpTimersRef: session.followUpTimersRef,
        followUpSeqRef: session.followUpSeqRef,
        podcastGenTimersRef: session.podcastGenTimersRef,
        podcastGenSeqRef: session.podcastGenSeqRef,
        podcastInteractTimersRef: session.podcastInteractTimersRef,
        podcastInteractSeqRef: session.podcastInteractSeqRef,
        miscTimersRef: session.miscTimersRef,
        cleanupAllVoiceRecognizers: voicePodcast.cleanupAllVoiceRecognizers
      });
    });
  });

  const confirm = useSimConfirmDialog({ resolveFocusTrapStep });
  const userscriptCopy = useSimUserscriptCopy({
    isMountedRef: session.isMountedRef,
    setCopied: session.setCopied,
    setTestRunning: session.setTestRunning,
    setTestOutput: session.setTestOutput,
    scheduleTrackedMiscTimer: genActions.scheduleTrackedMiscTimer,
    announceLive: viewport.announceLive
  });

  const palette = useSimCommandPalette({
    openWindows: session.openWindows,
    setOpenWindows: session.setOpenWindows,
    focusedVideoId: session.focusedVideoId,
    windowZIndices: session.windowZIndices,
    effectiveVideos: altTitles.effectiveVideos,
    effectiveTheme: chrome.effectiveTheme,
    setAppThemeMode: chrome.setAppThemeMode,
    bumpHistoryZIndex: overlayHistory.bumpHistoryZIndex,
    setHistoryOpen: overlayHistory.setHistoryOpen,
    bumpSettingsZIndex: overlayHistory.bumpSettingsZIndex,
    setSettingsOpen: session.setSettingsOpen,
    bumpQuickMenuZIndex: overlayHistory.bumpQuickMenuZIndex,
    setQuickMenuOpen: session.setQuickMenuOpen,
    toggleChatDrawer: chatDrawer.toggleChatDrawer,
    copyUserscriptCode: userscriptCopy.copyUserscriptCode,
    setActiveTab: session.setActiveTab,
    setReadabilityMode: session.setReadabilityMode,
    podcastEpisodes: session.podcastEpisodes,
    podcastEpisodesRef: session.podcastEpisodesRef,
    podcastStatusRef: audio.podcastStatusRef,
    podcastActiveTurnIdx: session.podcastActiveTurnIdx,
    pausePodcastPlayback: audio.pausePodcastPlayback,
    playPodcastTurns: audio.playPodcastTurns,
    resolveSimulatorTtsText: audio.resolveSimulatorTtsText,
    toggleTts: audio.toggleTts,
    handleExportMarkdown: exports.handleExportMarkdown,
    handleExportJson: exports.handleExportJson,
    customPromptTemplates: prefs.customPromptTemplates,
    activePromptTemplateId: prefs.activePromptTemplateId,
    setActivePromptTemplateId: prefs.setActivePromptTemplateId,
    announceLive: viewport.announceLive,
    showTtsToast: viewport.showTtsToast
  });

  const lifecycle = useSimWindowLifecycle({
    openWindows: session.openWindows,
    setOpenWindows: session.setOpenWindows,
    openWindowsRef: session.openWindowsRef,
    focusedVideoId: session.focusedVideoId,
    setFocusedVideoId: session.setFocusedVideoId,
    setFocusAnimatingVideoId: session.setFocusAnimatingVideoId,
    focusAnimTimerRef: session.focusAnimTimerRef,
    windowZIndices: session.windowZIndices,
    setWindowZIndices: session.setWindowZIndices,
    windowZOffsetRef: overlayHistory.windowZOffsetRef,
    setWindowBounds: session.setWindowBounds,
    setWindowSizeMap: session.setWindowSizeMap,
    viewportSize: viewport.viewportSize,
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
    simulatedYouTubeTheme: session.simulatedYouTubeTheme,
    defaultPodcastHostCount: prefs.defaultPodcastHostCount,
    defaultPodcastHosts: prefs.defaultPodcastHosts,
    defaultPodcastRate: prefs.defaultPodcastRate,
    continueAudioOnMinimize: chrome.continueAudioOnMinimize,
    windowModels: session.windowModels,
    windowPersonas: session.windowPersonas,
    summaryPersona: session.summaryPersona,
    composerText: followUp.composerText,
    conversationTurns: followUp.conversationTurns,
    factCheckResults: session.factCheckResults,
    podcastEpisodesRef: session.podcastEpisodesRef,
    ttsToastTimersRef: viewport.ttsToastTimersRef,
    setWindowModels: session.setWindowModels,
    setComposerModel: followUp.setComposerModel,
    setTranscriptModes: session.setTranscriptModes,
    setSelectedVoice: ttsSignals.setSelectedVoice,
    setTtsState: ttsSignals.setTtsState,
    setTtsVolume: ttsSignals.setTtsVolume,
    setTtsPitch: ttsSignals.setTtsPitch,
    setSkipSilence: ttsSignals.setSkipSilence,
    setSyncYouTubeTheme: session.setSyncYouTubeTheme,
    setReadabilityTheme: session.setReadabilityTheme,
    setPodcastHostCount: session.setPodcastHostCount,
    setPodcastHostsMap: session.setPodcastHostsMap,
    setPodcastRate: session.setPodcastRate,
    setActiveMenuId: session.setActiveMenuId,
    setComposerText: followUp.setComposerText,
    setConversationTurns: followUp.setConversationTurns,
    setPodcastEpisodes: session.setPodcastEpisodes,
    setTtsToasts: viewport.setTtsToasts,
    closedSummaries: overlayHistory.closedSummaries,
    setClosedSummaries: overlayHistory.setClosedSummaries,
    setPinnedHistoryIds: overlayHistory.setPinnedHistoryIds,
    setHistoryOpen: overlayHistory.setHistoryOpen,
    confirmDialog: confirm.confirmDialog,
    setConfirmDialog: confirm.setConfirmDialog,
    confirmTriggerElRef: confirm.confirmTriggerElRef,
    stopTts: audio.stopTts,
    stopSimPlayback: session.stopSimPlayback,
    stopPodcastPlayback: audio.stopPodcastPlayback,
    stopVoiceRecognition: voicePodcast.stopVoiceRecognition,
    stopPodcastVoiceRecognition: voicePodcast.stopPodcastVoiceRecognition,
    cancelAllWindowAsyncWorkflows: genActions.cancelAllWindowAsyncWorkflows,
    showTtsToast: viewport.showTtsToast,
    announceLive: viewport.announceLive
  });

  useSimGlobalKeyboard({
    resolveEscapeDismissTarget,
    resolveWindowKeyboardShortcut,
    openWindows: session.openWindows,
    focusedVideoId: session.focusedVideoId,
    windowZIndices: session.windowZIndices,
    confirmDialog: confirm.confirmDialog,
    closeConfirmDialog: confirm.closeConfirmDialog,
    settingsOpen: session.settingsOpen,
    setSettingsOpen: session.setSettingsOpen,
    settingsZIndex: overlayHistory.settingsZIndex,
    historyOpen: overlayHistory.historyOpen,
    setHistoryOpen: overlayHistory.setHistoryOpen,
    historyZIndex: overlayHistory.historyZIndex,
    quickMenuOpen: session.quickMenuOpen,
    setQuickMenuOpen: session.setQuickMenuOpen,
    quickMenuZIndex: overlayHistory.quickMenuZIndex,
    exportMenuOpen: session.exportMenuOpen,
    setExportMenuOpen: session.setExportMenuOpen,
    headerOverflowOpen: session.headerOverflowOpen,
    setHeaderOverflowOpen: session.setHeaderOverflowOpen,
    transcriptSearch: session.transcriptSearch,
    setTranscriptSearch: session.setTranscriptSearch,
    setActiveMatchIndex: session.setActiveMatchIndex,
    openRatingNoteKey: overlayHistory.openRatingNoteKey,
    setOpenRatingNoteKey: overlayHistory.setOpenRatingNoteKey,
    readabilityMode: session.readabilityMode,
    setReadabilityMode: session.setReadabilityMode,
    ttsState: ttsSignals.ttsState,
    ttsVolume: ttsSignals.ttsVolume,
    ttsPitch: ttsSignals.ttsPitch,
    selectedVoice: ttsSignals.selectedVoice,
    isAnsweringFollowUp: followUp.isAnsweringFollowUp,
    podcastEpisodes: session.podcastEpisodes,
    podcastPlaybackStatus: session.podcastPlaybackStatus,
    podcastActiveTurnIdx: session.podcastActiveTurnIdx,
    setPodcastActiveTurnIdx: session.setPodcastActiveTurnIdx,
    podcastEpisodesRef: session.podcastEpisodesRef,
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
    showTtsToast: viewport.showTtsToast,
    commandPaletteOpen: palette.commandPaletteOpen,
    setCommandPaletteOpen: palette.setCommandPaletteOpen,
    shortcutsOpen: palette.shortcutsOpen,
    setShortcutsOpen: palette.setShortcutsOpen
  });

  const viewCtx: SimViewBuilderContext = {
    session,
    prefs,
    altTitles,
    overlayHistory,
    dragResize,
    chrome,
    viewport,
    ttsSignals,
    followUp,
    genActions,
    exports,
    audio,
    voicePodcast,
    lifecycle,
    settingsTransfer,
    chatDrawer,
    palette,
    winSizeResp,
    handleSeekTimestamp,
    handleToggleSimPlayback
  };

  return (
    <div class="min-h-screen bg-[var(--md-sys-color-surface)] text-[var(--md-sys-color-on-surface)] flex flex-col font-sans selection:bg-[var(--md-sys-color-primary)] selection:text-[var(--md-sys-color-on-primary)] overflow-x-clip transition-colors duration-200">
      <div
        data-ytais-live-region="true"
        data-announcement-seq={viewport.liveAnnouncementSeq()}
        aria-live="polite"
        aria-atomic="true"
        class="sr-only yt-live-region"
      >
        {viewport.liveAnnouncement()}
      </div>

      <AppHeader
        activeTab={session.activeTab()}
        onSelectTab={session.setActiveTab}
        quickMenuOpen={session.quickMenuOpen()}
        onToggleQuickMenu={() => {
          overlayHistory.bumpQuickMenuZIndex();
          session.setQuickMenuOpen((prev) => !prev);
        }}
        closedSummariesCount={overlayHistory.closedSummaries().length}
        onOpenHistory={() => {
          overlayHistory.bumpHistoryZIndex();
          overlayHistory.setHistoryOpen(true);
        }}
        copied={session.copied()}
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
        <Show when={session.activeTab() === 'simulator'}>
          <AppSimulatorView
            containerRef={(el) => {
              session.simulatorContainerRef.current = el;
            }}
            feedProps={buildFeedProps(viewCtx)}
            windowsProps={buildWindowsProps(viewCtx)}
            historyProps={buildHistoryProps(viewCtx)}
          />
        </Show>

        <Show when={session.activeTab() !== 'simulator'}>
          <Suspense
            fallback={
              <div class="p-8 max-w-5xl mx-auto text-xs text-[var(--md-sys-color-on-surface-variant)]">
                Loading view&hellip;
              </div>
            }
          >
            <LazySettingsDocsTabs
              activeTab={session.activeTab() as 'code' | 'docs' | 'tests'}
              copied={session.copied()}
              onCopyUserscript={userscriptCopy.copyUserscriptCode}
              testRunning={session.testRunning()}
              testOutput={session.testOutput()}
              onRunTestsFrontend={userscriptCopy.runAllTestsFrontend}
              appThemeMode={chrome.appThemeMode()}
              onSetAppThemeMode={chrome.handleSetAppThemeMode}
            />
          </Suspense>
        </Show>
      </main>

      <AppSecondaryOverlays
        configOverlaysProps={buildConfigOverlaysProps(viewCtx)}
        confirmDialogProps={{
          dialog: confirm.confirmDialog(),
          cancelBtnRef: confirm.confirmCancelBtnRef,
          acceptBtnRef: confirm.confirmAcceptBtnRef,
          onResolve: confirm.closeConfirmDialog
        }}
        chatDrawerProps={buildChatDrawerProps(viewCtx)}
        commandPaletteProps={buildCommandPaletteProps(viewCtx)}
        shortcutsProps={{
          open: palette.shortcutsOpen(),
          onClose: () => palette.setShortcutsOpen(false),
          onOpenCommandPalette: () => palette.setCommandPaletteOpen(true)
        }}
      />
    </div>
  );
}
