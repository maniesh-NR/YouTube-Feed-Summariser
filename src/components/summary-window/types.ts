import type { Setter } from 'solid-js';
import type {
  AdaptiveWindowFlags,
  CustomVoiceProfile,
  EffectiveTheme,
  GeneratedTextFormattingPrefs,
  PodcastEpisode,
  PodcastHost,
  PodcastWaveformPreset,
  ResizeDirection,
  ResponseRatingRecord,
  SummaryPersona,
  SummaryPromptTemplate,
  SummaryWindowTitleMode,
  VoiceInputEngine,
  WindowBounds,
  WindowSnapPreset,
  WindowTilingLayout
} from '../../utils/userscript-helpers';
import type {
  ActiveSeekState,
  ChatTurn,
  FactCheckData,
  FollowUpSimulatedErrorKind,
  MockVideo,
  TranslationCacheEntry
} from '../SimulatorTypes';

export interface FloatingSummaryWindowProps {
  video: MockVideo;
  winState: { minimized: boolean; mode: 'summary' | 'transcript' | 'podcast'; source: 'video' | 'text' };
  bounds: WindowBounds;
  zIndex: number;
  isFocused: boolean;
  isFocusAnimating?: boolean;
  adaptive: AdaptiveWindowFlags;
  showOptionsRow: boolean;
  compactOptionsExpanded: boolean;
  setContainerRef: (el: HTMLDivElement | null) => void;
  onFocus: () => void;
  onStartDrag: (e: MouseEvent) => void;
  onStartResize: (dir: ResizeDirection) => (e: MouseEvent) => void;
  onResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => void;
  onGripKeyDown: (e: KeyboardEvent) => void;
  toast?: { message: string; visible: boolean };
  effectiveTheme?: EffectiveTheme;
  readabilityMode: boolean;
  readabilityTheme: 'system' | 'light' | 'sepia' | 'dark';
  readabilityFont: 'serif' | 'sans';
  readabilitySize: number;
  syncYouTubeTheme: boolean;
  simulatedYouTubeTheme: 'dark' | 'light';
  onToggleReadabilityMode: () => void;
  onExitReadability: () => void;
  onToggleSyncYouTubeTheme: () => void;
  onSelectReadabilityTheme: (theme: 'system' | 'light' | 'sepia' | 'dark') => void;
  onToggleReadabilityFont: () => void;
  onChangeReadabilitySize: (delta: number) => void;
  exportMenuOpen: boolean;
  onToggleExportMenu: () => void;
  headerOverflowOpen: boolean;
  onToggleHeaderOverflow: (e: MouseEvent) => void;
  onCloseHeaderOverflow: () => void;
  copiedVideoUrl: boolean;
  onCopyVideoUrl: () => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  genFormatting: GeneratedTextFormattingPrefs;
  onMinimize: () => void;
  onClose: () => void;
  onExportTxt: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onCopyMarkdown: () => void;
  // Window Tiling & Batch Export
  openWindowsCount?: number;
  layoutMenuOpen?: boolean;
  onToggleLayoutMenu?: (e: MouseEvent) => void;
  onCloseLayoutMenu?: () => void;
  onSnapWindow?: (preset: WindowSnapPreset) => void;
  onTileWindows?: (layout: WindowTilingLayout) => void;
  onBatchExportOpen?: (format: 'md' | 'json' | 'copy_md') => void;
  onChangeWinMode: (mode: 'summary' | 'transcript' | 'podcast') => void;
  onChangeWinSource: (source: 'video' | 'text') => void;
  selectedModel: string;
  onSelectModel: (model: string) => void;
  simAskFailure: boolean;
  onToggleSimAskFailure: (val: boolean) => void;
  fallbackNote: string | null;
  onRegenerate: () => void;
  onToggleCompactOptions: () => void;
  transcriptMode: 'fast' | 'deep';
  onSetTranscriptMode: (mode: 'fast' | 'deep') => void;
  persona: SummaryPersona;
  onSelectPersona: (persona: SummaryPersona) => void;
  customPromptTemplates?: SummaryPromptTemplate[];
  activePromptTemplateId?: string;
  onSelectPromptTemplate?: (templateId: string) => void;
  altTitlesEnabled: boolean;
  onSetAltTitlesEnabled: (enabled: boolean) => void;
  headerTitleMode?: SummaryWindowTitleMode;
  onToggleHeaderTitleMode?: () => void;
  onRegenerateTitle?: () => void;
  showFactCheck?: boolean;
  autoFactCheck?: boolean;
  showSources?: boolean;
  showVisuals?: boolean;
  factModel?: string;
  factCheckResult?: FactCheckData | null;
  simFactCheckUnavailable?: boolean;
  onToggleSimFactCheckUnavailable?: (val: boolean) => void;
  isRunningFactCheck?: boolean;
  onRerunFactCheck?: () => void;
  onToggleSummaryOpt?: (patch: { fc?: boolean; src?: boolean; img?: boolean }) => void;
  // TTS Props
  tts: { status: 'idle' | 'playing' | 'paused'; rate: number };
  currentVol: number;
  currentPitch: number;
  skipSilence: boolean;
  selectedVoice: string;
  browserVoices: SpeechSynthesisVoice[];
  activeTtsLine: number | null;
  activeTtsTs: string | null;
  onSelectVoice: (voice: string) => void;
  onToggleTts: (contentText: string) => void;
  onRewindTts: (contentText: string) => void;
  onSkipTts: (contentText: string) => void;
  onStopTts: () => void;
  onSetTtsRate: (rate: number) => void;
  onCycleTtsRate: (contentText: string) => void;
  onSetTtsVolume: (vol: number) => void;
  onSetTtsPitch: (pitch: number) => void;
  onToggleSkipSilence: (contentText: string) => void;
  // FEAT-01 Seek & Follow-Along
  activeSeek: ActiveSeekState | null;
  simPlaybackPlaying?: boolean;
  followAlong: boolean;
  onToggleFollowAlong: () => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
  onToggleSimPlayback?: () => void;
  // Transcript Search
  transcriptSearchQuery: string;
  onChangeTranscriptSearch: (q: string) => void;
  transcriptFilterOnly: boolean;
  onChangeTranscriptFilterOnly: (checked: boolean) => void;
  activeMatchIndex: number;
  onSetActiveMatchIndex: (idx: number) => void;
  // Ratings
  closedSummariesCount: number;
  responseRatings: Record<string, ResponseRatingRecord>;
  openRatingNoteKey: string | null;
  setOpenRatingNoteKey: Setter<string | null>;
  onRateResponse: (
    videoId: string,
    targetType: 'summary' | 'transcript' | 'followup',
    rating: 'up' | 'down',
    targetId: string,
    note?: string
  ) => void;
  onShowToast: (msg: string, targetVideoId?: string | null) => void;
  // Conversation
  turns: ChatTurn[];
  isAnsweringFollowUp: boolean;
  regeneratingTurnIdx?: number | null;
  onEditAndRegenerateTurn?: (turnIdx: number, editedQuestion: string) => void;
  onRegenerateTurn?: (turnIdx: number) => void;
  onStepTurnVersion?: (turnIdx: number, delta: number) => void;
  composerText: string;
  onChangeComposerText: (txt: string) => void;
  composerModel: string;
  onSelectComposerModel: (m: string) => void;
  simFollowUpUnavailable: boolean;
  onToggleSimFollowUpUnavailable: (val: boolean) => void;
  followUpFallbackNote: string | null;
  composerGSearch: boolean;
  onToggleComposerGSearch: () => void;
  composerGMaps: boolean;
  onToggleComposerGMaps: () => void;
  isRecordingVoice: boolean;
  voiceInputEngine?: VoiceInputEngine;
  onToggleVoiceInput: () => void;
  onSendFollowUp: () => void;
  // Chat Delete/Clear, Error Recovery, Live Conversation, Translation, Coordinator & Voice Profiles
  onDeleteTurn?: (turnIdx: number) => void;
  onClearChatHistory?: () => void;
  followUpMode?: 'standard' | 'live';
  onChangeFollowUpMode?: (mode: 'standard' | 'live') => void;
  liveSessionActive?: boolean;
  onToggleLiveSession?: () => void;
  simFollowUpErrorKind?: FollowUpSimulatedErrorKind;
  onChangeSimFollowUpErrorKind?: (kind: FollowUpSimulatedErrorKind) => void;
  followUpErrorState?: { kind: string; message: string; model: string } | null;
  onRetryFollowUpError?: () => void;
  onTryNextFollowUpModel?: () => void;
  onResetModelCooldowns?: () => void;
  customVoiceProfiles?: CustomVoiceProfile[];
  ttsModel?: string;
  translateTargetLang?: string;
  onChangeTranslateTargetLang?: (lang: string) => void;
  translationEntry?: TranslationCacheEntry | null;
  isTranslating?: boolean;
  translatingTargetLang?: string;
  onTranslateActive?: () => void;
  onToggleTranslationView?: () => void;
  translatedTranscriptEnabled?: boolean;
  onToggleTranslatedTranscript?: () => void;
  decisionCoordinatorEnabled?: boolean;
  decisionCoordinatorSessionUnavailable?: boolean;
  onToggleSimDecisionUnavailable?: (val: boolean) => void;
  // FEAT-07 Podcast Props
  podcastHostCount: number;
  podcastHosts: PodcastHost[];
  podcastEpisode: PodcastEpisode | null;
  podcastGenerating: boolean;
  podcastInteracting: boolean;
  podcastListeningVoice: boolean;
  podcastPlaybackStatus: 'idle' | 'playing' | 'paused';
  podcastActiveTurnIdx: number;
  podcastRate: number;
  podcastWaveformPreset?: PodcastWaveformPreset;
  onChangePodcastWaveformPreset?: (preset: PodcastWaveformPreset) => void;
  podcastQaDraft: string;
  onChangePodcastHostCount: (count: number) => void;
  onUpdatePodcastHost: (index: number, field: 'name' | 'voiceName' | 'pitch' | 'role', value: string | number) => void;
  onGeneratePodcast: () => void;
  onTogglePodcastPlayback: () => void;
  onStepPodcastTurn: (delta: number) => void;
  onStopPodcastPlayback: () => void;
  onChangePodcastRate: (rate: number) => void;
  onPlayPodcastFromTurn: (idx: number) => void;
  onChangePodcastQaDraft: (val: string) => void;
  onSubmitPodcastInteraction: (query?: string, isVoice?: boolean) => void;
  onTogglePodcastVoiceQuestion: () => void;
}
