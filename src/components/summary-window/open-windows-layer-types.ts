import type { Accessor, Setter } from 'solid-js';
import type {
  CustomVoiceProfile,
  GeneratedTextFormattingPrefs,
  PodcastEpisode,
  PodcastHost,
  ResizeDirection,
  ResponseRatingRecord,
  SummaryPersona,
  SummaryPromptTemplate,
  SummaryWindowTitleMode,
  WindowBounds,
  WindowSnapPreset,
  WindowTilingLayout
} from '../../utils/userscript-helpers';
import type {
  ActiveSeekState,
  ChatTurn,
  FactCheckData,
  FollowUpSimulatedErrorKind,
  MockVideo
} from '../SimulatorTypes';
import type { SummaryDefaultOpts } from '../SettingsModal';

export interface OpenSummaryWindowsLayerProps {
  openWindows: Accessor<Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>>;
  setOpenWindows: Setter<Record<string, { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' }>>;
  effectiveVideos: Accessor<MockVideo[]>;
  viewportSize: Accessor<{ width: number; height: number }>;
  windowBounds: Accessor<Record<string, WindowBounds>>;
  windowSizeMap: Accessor<Record<string, { width: number; height: number }>>;
  compactOptionsExpanded: Accessor<Record<string, boolean>>;
  setCompactOptionsExpanded: Setter<Record<string, boolean>>;
  windowZIndices: Accessor<Record<string, number>>;
  focusedVideoId: Accessor<string | null>;
  focusAnimatingVideoId: Accessor<string | null>;
  windowPersonas: Accessor<Record<string, SummaryPersona>>;
  summaryPersona: Accessor<SummaryPersona>;
  customPromptTemplates: Accessor<SummaryPromptTemplate[]>;
  activePromptTemplateId: Accessor<string>;
  onSelectPromptTemplate: (id: string) => void;
  windowContainerRefs: { current: Record<string, HTMLDivElement | null> };
  focusWindow: (videoId: string) => void;
  startVideoDrag: (videoId: string, bounds: WindowBounds, focusFn: () => void) => (e: MouseEvent) => void;
  startVideoResize: (videoId: string, bounds: WindowBounds, focusFn: () => void) => (dir: ResizeDirection) => (e: MouseEvent) => void;
  createVideoResizeKeyDown: (videoId: string, bounds: WindowBounds, focusFn: () => void) => (dir: ResizeDirection) => (e: KeyboardEvent) => void;
  createVideoGripKeyDown: (videoId: string, bounds: WindowBounds, focusFn: () => void) => (e: KeyboardEvent) => void;
  ttsToasts: Accessor<Record<string, { message: string; visible: boolean }>>;
  effectiveTheme: Accessor<'dark' | 'light'>;
  readabilityMode: Accessor<Record<string, boolean>>;
  setReadabilityMode: Setter<Record<string, boolean>>;
  readabilityTheme: Accessor<Record<string, 'system' | 'light' | 'sepia' | 'dark'>>;
  setReadabilityTheme: Setter<Record<string, 'system' | 'light' | 'sepia' | 'dark'>>;
  readabilityFont: Accessor<Record<string, 'serif' | 'sans'>>;
  setReadabilityFont: Setter<Record<string, 'serif' | 'sans'>>;
  readabilitySize: Accessor<Record<string, number>>;
  setReadabilitySize: Setter<Record<string, number>>;
  syncYouTubeTheme: Accessor<Record<string, boolean>>;
  setSyncYouTubeTheme: Setter<Record<string, boolean>>;
  simulatedYouTubeTheme: Accessor<'dark' | 'light'>;
  exportMenuOpen: Accessor<Record<string, boolean>>;
  setExportMenuOpen: Setter<Record<string, boolean>>;
  headerOverflowOpen: Accessor<Record<string, boolean>>;
  setHeaderOverflowOpen: Setter<Record<string, boolean>>;
  copiedVideoId: Accessor<string | null>;
  copyVideoUrl: (videoId: string) => void;
  bumpHistoryZIndex: () => void;
  setHistoryOpen: Setter<boolean>;
  bumpSettingsZIndex: () => void;
  setSettingsOpen: Setter<boolean>;
  genFormatting: Accessor<GeneratedTextFormattingPrefs>;
  minimizeWindow: (videoId: string) => void;
  closeWindow: (videoId: string) => void;
  handleExportTxt: (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => void;
  handleExportPdf: (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => void;
  handleExportJson: (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => void;
  handleExportMarkdown: (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => void;
  handleCopyMarkdown: (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => Promise<void> | void;
  snapSingleWindow: (videoId: string, preset: WindowSnapPreset) => void;
  tileOpenWindows: (layout: WindowTilingLayout) => void;
  handleBatchExportOpenWindows: (fmt: 'md' | 'json' | 'copy_md') => Promise<void> | void;
  stopTts: (videoId: string) => void;
  stopPodcastPlayback: (videoId: string, showToast?: boolean) => void;
  stopVoiceRecognition: (videoId: string) => void;
  stopPodcastVoiceRecognition: (videoId: string) => void;
  cancelWindowFactCheck: (videoId: string) => void;
  cancelWindowTranslations: (videoId: string, notify?: boolean) => void;
  cancelWindowPodcastInteraction: (videoId: string) => void;
  cancelAllWindowAsyncWorkflows: (videoId: string, notify?: boolean) => void;
  windowModels: Accessor<Record<string, string>>;
  setWindowModels: Setter<Record<string, string>>;
  windowFallbackNote: Accessor<Record<string, string | null>>;
  setWindowFallbackNote: Setter<Record<string, string | null>>;
  simAskFailure: Accessor<Record<string, boolean>>;
  setSimAskFailure: Setter<Record<string, boolean>>;
  setRegeneratedTitleSeqMap: Setter<Record<string, number>>;
  showTtsToast: (msg: string, targetVideoId?: string | null) => void;
  announceLive: (msg: string) => void;
  transcriptModes: Accessor<Record<string, 'fast' | 'deep'>>;
  setTranscriptModes: Setter<Record<string, 'fast' | 'deep'>>;
  handleSelectWindowPersona: (videoId: string, nextPersona: SummaryPersona) => void;
  altTitlesEnabled: Accessor<boolean>;
  handleSetAltTitlesEnabled: (enabled: boolean) => void;
  headerTitleModes: Accessor<Record<string, SummaryWindowTitleMode>>;
  setHeaderTitleModes: Setter<Record<string, SummaryWindowTitleMode>>;
  handleRegenerateCardTitle: (videoId: string, video: MockVideo) => void;
  summaryDefaults: Accessor<SummaryDefaultOpts>;
  setSummaryDefaults: Setter<SummaryDefaultOpts>;
  factCheckResults: Accessor<Record<string, FactCheckData | null>>;
  simFactCheckUnavailable: Accessor<Record<string, boolean>>;
  setSimFactCheckUnavailable: Setter<Record<string, boolean>>;
  factCheckingMap: Accessor<Record<string, boolean>>;
  handleRerunFactCheck: (videoId: string) => void;
  ttsState: Accessor<Record<string, { status: 'idle' | 'playing' | 'paused'; rate: number }>>;
  ttsVolume: Accessor<Record<string, number>>;
  ttsPitch: Accessor<Record<string, number>>;
  skipSilence: Accessor<Record<string, boolean>>;
  setSkipSilence: Setter<Record<string, boolean>>;
  skipSilenceRef: { current: Record<string, boolean> };
  selectedVoice: Accessor<Record<string, string>>;
  setSelectedVoice: Setter<Record<string, string>>;
  selectedVoiceRef: { current: Record<string, string> };
  defaultTtsVoice: Accessor<string>;
  browserVoices: Accessor<SpeechSynthesisVoice[]>;
  customVoiceProfiles: Accessor<CustomVoiceProfile[]>;
  selectedTtsModel: Accessor<string>;
  activeTtsLine: Accessor<Record<string, number | null>>;
  activeTtsTs: Accessor<Record<string, string | null>>;
  ttsStateRef: { current: Record<string, { status: 'idle' | 'playing' | 'paused'; rate: number }> };
  ttsDelayTimerRef: { current: Record<string, ReturnType<typeof setTimeout>> };
  ttsSentenceIndexRef: { current: Record<string, number> };
  ttsPendingRestartRef: {
    current: Record<
      string,
      {
        startSentenceIndex: number;
        elapsedBeforePauseMs?: number;
      } | null
    >;
  };
  ttsProgressStateRef: { current: Record<string, { elapsedBeforePauseMs?: number } | undefined> };
  scheduleTtsRestart: (videoId: string, text: string, opts?: any) => void;
  resolveSimulatorTtsText: (videoId: string, explicit?: string) => string;
  cancelSimulatorSpeechKeepPaused: (videoId: string, sentenceIdx: number, elapsedBeforePauseMs?: number) => void;
  buildTtsSentencePlan: (videoId: string, text: string, skipSilence: boolean) => { sentences: unknown[] };
  toggleTts: (videoId: string, text: string) => void;
  rewindTts: (videoId: string, text: string) => void;
  skipTts: (videoId: string, text: string) => void;
  setTtsRate: (videoId: string, r: number) => void;
  cycleTtsRate: (videoId: string, text: string) => void;
  applyTtsVolume: (videoId: string, val: number) => void;
  applyTtsPitch: (videoId: string, val: number) => void;
  activeSeek: Accessor<Record<string, ActiveSeekState | null>>;
  simPlaybackPlaying?: Accessor<Record<string, boolean>>;
  followAlong: Accessor<boolean>;
  handleToggleFollowAlong: () => void;
  handleSeekTimestamp: (videoId: string, tsStr: string, seconds: number) => void;
  handleToggleSimPlayback?: (videoId: string) => void;
  transcriptSearch: Accessor<Record<string, string>>;
  setTranscriptSearch: Setter<Record<string, string>>;
  transcriptFilterOnly: Accessor<Record<string, boolean>>;
  setTranscriptFilterOnly: Setter<Record<string, boolean>>;
  activeMatchIndex: Accessor<Record<string, number>>;
  setActiveMatchIndex: Setter<Record<string, number>>;
  closedSummariesCount: Accessor<number>;
  responseRatings: Accessor<Record<string, ResponseRatingRecord>>;
  openRatingNoteKey: Accessor<string | null>;
  setOpenRatingNoteKey: Setter<string | null>;
  handleRateResponse: (
    videoId: string,
    targetType: 'summary' | 'transcript' | 'followup',
    rating: 'up' | 'down',
    targetId: string,
    note?: string
  ) => void;
  conversationTurns: Accessor<Record<string, ChatTurn[]>>;
  isAnsweringFollowUp: Accessor<Record<string, boolean>>;
  regeneratingTurnIdx: Accessor<Record<string, number | null>>;
  handleEditAndRegenerateTurn: (videoId: string, tIdx: number, editedQ: string) => void;
  handleRegenerateTurn: (videoId: string, tIdx: number) => void;
  handleStepTurnVersion: (videoId: string, tIdx: number, delta: number) => void;
  handleDeleteFollowUpTurn: (videoId: string, tIdx: number) => void;
  handleClearFollowUpHistory: (videoId: string) => void;
  followUpMode: Accessor<Record<string, 'standard' | 'live'>>;
  handleChangeFollowUpMode: (videoId: string, nextMode: 'standard' | 'live') => void;
  liveSessionActive: Accessor<Record<string, boolean>>;
  handleToggleLiveSession: (videoId: string) => void;
  simFollowUpErrorKind: Accessor<Record<string, FollowUpSimulatedErrorKind>>;
  setSimFollowUpErrorKind: Setter<Record<string, FollowUpSimulatedErrorKind>>;
  followUpErrorState: Accessor<Record<string, any>>;
  handleRetryFollowUpError: (videoId: string) => void;
  handleTryNextFollowUpModel: (videoId: string) => void;
  handleResetModelCooldowns: (videoId: string) => void;
  windowTranslateTargetLang: Accessor<Record<string, string>>;
  setWindowTranslateTargetLang: Setter<Record<string, string>>;
  translateTargetLang: Accessor<string>;
  translationsMap: Accessor<Record<string, any>>;
  translatingMap: Accessor<Record<string, boolean>>;
  translatingLangMap: Accessor<Record<string, string>>;
  handleTranslateActive: (video: MockVideo, mode: 'summary' | 'transcript' | 'podcast') => void;
  handleToggleTranslationView: (videoId: string, mode: 'summary' | 'transcript' | 'podcast') => void;
  translatedTranscriptEnabled: Accessor<boolean>;
  setTranslatedTranscriptEnabled: Setter<boolean>;
  decisionCoordinatorEnabled: Accessor<boolean>;
  decisionCoordinatorSessionUnavailable: Accessor<boolean>;
  setDecisionCoordinatorSessionUnavailable: Setter<boolean>;
  composerText: Accessor<Record<string, string>>;
  handleChangeComposerText: (videoId: string, text: string) => void;
  composerModel: Accessor<Record<string, string>>;
  handleSelectComposerModel: (videoId: string, mId: string) => void;
  simFollowUpUnavailable: Accessor<Record<string, boolean>>;
  setSimFollowUpUnavailable: Setter<Record<string, boolean>>;
  followUpFallbackNote: Accessor<Record<string, string | null>>;
  composerGSearch: Accessor<Record<string, boolean>>;
  setComposerGSearch: Setter<Record<string, boolean>>;
  composerGMaps: Accessor<Record<string, boolean>>;
  setComposerGMaps: Setter<Record<string, boolean>>;
  isRecordingVoice: Accessor<Record<string, boolean>>;
  voiceInputEngine: Accessor<'browser' | 'gemini'>;
  handleToggleVoiceInput: (videoId: string) => void;
  handleSendFollowUp: (videoId: string) => void;
  podcastHostCount: Accessor<Record<string, number>>;
  setPodcastHostCount: Setter<Record<string, number>>;
  setPodcastHostsMap: Setter<Record<string, PodcastHost[]>>;
  getPodcastHostsForVideo: (videoId: string) => PodcastHost[];
  podcastEpisodes: Accessor<Record<string, PodcastEpisode | null>>;
  podcastGenerating: Accessor<Record<string, boolean>>;
  podcastInteracting: Accessor<Record<string, boolean>>;
  podcastListeningVoice: Accessor<Record<string, boolean>>;
  podcastPlaybackStatus: Accessor<Record<string, 'idle' | 'playing' | 'paused'>>;
  podcastActiveTurnIdx: Accessor<Record<string, number>>;
  setPodcastActiveTurnIdx: Setter<Record<string, number>>;
  podcastRate: Accessor<Record<string, number>>;
  setPodcastRate: Setter<Record<string, number>>;
  podcastRateRef: { current: Record<string, number> };
  podcastQaDraft: Accessor<Record<string, string>>;
  setPodcastQaDraft: Setter<Record<string, string>>;
  handleGeneratePodcast: (video: MockVideo) => void;
  pausePodcastPlayback: (videoId: string) => void;
  playPodcastTurns: (videoId: string, ep: PodcastEpisode, startIdx?: number) => void;
  handleSubmitPodcastInteraction: (video: MockVideo, q: string, isVoice?: boolean) => void;
  handleTogglePodcastVoiceQuestion: (video: MockVideo) => void;
}
