import { For, Show, Suspense, lazy, type Accessor, type Component, type Setter } from 'solid-js';
import {
  buildDefaultPodcastHosts,
  clampWindowBounds,
  computeDefaultWindowBounds,
  computeTieredOverlayZIndex,
  FREE_TEXT_MODELS,
  getAdaptiveWindowFlags,
  normalizePodcastHostCount,
  resolveAskFallbackPlan,
  resolveActivePromptTemplate,
  type CustomVoiceProfile,
  type GeneratedTextFormattingPrefs,
  type PodcastEpisode,
  type PodcastHost,
  type ResizeDirection,
  type ResponseRatingRecord,
  type SummaryPersona,
  type SummaryPromptTemplate,
  type SummaryWindowTitleMode,
  type WindowBounds,
  type WindowSnapPreset,
  type WindowTilingLayout
} from '../utils/userscript-helpers';
import type {
  ActiveSeekState,
  ChatTurn,
  FactCheckData,
  FollowUpSimulatedErrorKind,
  MockVideo
} from './SimulatorTypes';
import type { SummaryDefaultOpts } from './SettingsModal';

const LazyFloatingSummaryWindow = lazy(() =>
  import('./FloatingSummaryWindow').then((mod) => ({ default: mod.FloatingSummaryWindow }))
);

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
  followAlong: Accessor<boolean>;
  handleToggleFollowAlong: () => void;
  handleSeekTimestamp: (videoId: string, tsStr: string, seconds: number) => void;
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

export const OpenSummaryWindowsLayer: Component<OpenSummaryWindowsLayerProps> = (props) => {
  return (
    <For each={Object.keys(props.openWindows())}>
      {(videoId, winIdx) => {
        const winState = () => props.openWindows()[videoId];
        const video = () => props.effectiveVideos().find((v) => v.id === videoId);
        const bounds = () => {
          const vw = props.viewportSize().width;
          const vh = props.viewportSize().height;
          const rawBounds = props.windowBounds()[videoId] || computeDefaultWindowBounds({ width: vw, height: vh }, winIdx());
          return clampWindowBounds(rawBounds, { width: vw, height: vh });
        };
        const adaptive = () => {
          const b = bounds();
          const liveSize = props.windowSizeMap()[videoId];
          const effectiveWidth = liveSize?.width ? Math.min(liveSize.width, b.width) : b.width;
          const effectiveHeight = liveSize?.height ? Math.min(liveSize.height, b.height) : b.height;
          return getAdaptiveWindowFlags(effectiveWidth, effectiveHeight);
        };
        const showOptionsRow = () => !adaptive().collapseOptionsRow || Boolean(props.compactOptionsExpanded()[videoId]);
        const zIndex = () => props.windowZIndices()[videoId] || computeTieredOverlayZIndex('floating_window', 0, 'simulator');
        const isFocused = () => props.focusedVideoId() === videoId;
        const persona = () => props.windowPersonas()[videoId] || props.summaryPersona();
        const focusWin = () => props.focusWindow(videoId);

        return (
          <Show when={winState() && !winState()!.minimized && video()}>
            <Suspense fallback={null}>
              <LazyFloatingSummaryWindow
                video={video()!}
              winState={winState()!}
              bounds={bounds()}
              zIndex={zIndex()}
              isFocused={isFocused()}
              isFocusAnimating={props.focusAnimatingVideoId() === videoId}
              adaptive={adaptive()}
              showOptionsRow={showOptionsRow()}
              compactOptionsExpanded={Boolean(props.compactOptionsExpanded()[videoId])}
              setContainerRef={(el) => {
                props.windowContainerRefs.current[videoId] = el;
              }}
              onFocus={() => props.focusWindow(videoId)}
              onStartDrag={(e) => props.startVideoDrag(videoId, bounds(), focusWin)(e)}
              onStartResize={(dir) => (e) => props.startVideoResize(videoId, bounds(), focusWin)(dir)(e)}
              onResizeKeyDown={(dir) => (e) => props.createVideoResizeKeyDown(videoId, bounds(), focusWin)(dir)(e)}
              onGripKeyDown={(e) => props.createVideoGripKeyDown(videoId, bounds(), focusWin)(e)}
              toast={props.ttsToasts()[videoId]}
              effectiveTheme={props.effectiveTheme()}
              readabilityMode={Boolean(props.readabilityMode()[videoId])}
              readabilityTheme={props.readabilityTheme()[videoId] || 'system'}
              readabilityFont={props.readabilityFont()[videoId] || 'serif'}
              readabilitySize={props.readabilitySize()[videoId] || 17}
              syncYouTubeTheme={props.syncYouTubeTheme()[videoId] !== false}
              simulatedYouTubeTheme={props.simulatedYouTubeTheme()}
              onToggleReadabilityMode={() =>
                props.setReadabilityMode((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
              }
              onExitReadability={() => props.setReadabilityMode((prev) => ({ ...prev, [videoId]: false }))}
              onToggleSyncYouTubeTheme={() => {
                const isCurrentlySync = props.syncYouTubeTheme()[videoId] !== false;
                const nextSync = !isCurrentlySync;
                props.setSyncYouTubeTheme((prev) => ({ ...prev, [videoId]: nextSync }));
                if (nextSync) {
                  props.setReadabilityTheme((prev) => ({ ...prev, [videoId]: props.simulatedYouTubeTheme() }));
                }
              }}
              onSelectReadabilityTheme={(t) => {
                props.setSyncYouTubeTheme((prev) => ({ ...prev, [videoId]: false }));
                props.setReadabilityTheme((prev) => ({ ...prev, [videoId]: t }));
              }}
              onToggleReadabilityFont={() =>
                props.setReadabilityFont((prev) => ({
                  ...prev,
                  [videoId]: (prev[videoId] || 'serif') === 'serif' ? 'sans' : 'serif'
                }))
              }
              onChangeReadabilitySize={(delta) =>
                props.setReadabilitySize((prev) => ({
                  ...prev,
                  [videoId]: Math.max(13, Math.min(26, (prev[videoId] || 17) + delta))
                }))
              }
              exportMenuOpen={Boolean(props.exportMenuOpen()[videoId])}
              onToggleExportMenu={() =>
                props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
              }
              headerOverflowOpen={Boolean(props.headerOverflowOpen()[videoId])}
              onToggleHeaderOverflow={(e) => {
                e.stopPropagation();
                props.setHeaderOverflowOpen((prev) => ({ ...prev, [videoId]: !prev[videoId] }));
              }}
              onCloseHeaderOverflow={() => props.setHeaderOverflowOpen((prev) => ({ ...prev, [videoId]: false }))}
              copiedVideoUrl={props.copiedVideoId() === videoId}
              onCopyVideoUrl={() => props.copyVideoUrl(videoId)}
              onOpenHistory={() => {
                props.bumpHistoryZIndex();
                props.setHistoryOpen(true);
              }}
              onOpenSettings={() => {
                props.bumpSettingsZIndex();
                props.setSettingsOpen(true);
              }}
              genFormatting={props.genFormatting()}
              onMinimize={() => props.minimizeWindow(videoId)}
              onClose={() => props.closeWindow(videoId)}
              onExportTxt={() => {
                props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                props.handleExportTxt(video()!, winState()!.mode);
              }}
              onExportPdf={() => {
                props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                props.handleExportPdf(video()!, winState()!.mode);
              }}
              onExportJson={() => {
                props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                props.handleExportJson(video()!, winState()!.mode);
              }}
              onExportMarkdown={() => {
                props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                props.handleExportMarkdown(video()!, winState()!.mode);
              }}
              onCopyMarkdown={() => {
                props.setExportMenuOpen((prev) => ({ ...prev, [videoId]: false }));
                void props.handleCopyMarkdown(video()!, winState()!.mode);
              }}
              openWindowsCount={Object.keys(props.openWindows()).length}
              onSnapWindow={(preset) => props.snapSingleWindow(videoId, preset)}
              onTileWindows={props.tileOpenWindows}
              onBatchExportOpen={(fmt) => {
                void props.handleBatchExportOpenWindows(fmt);
              }}
              onChangeWinMode={(m) => {
                if (m !== winState()!.mode) {
                  props.stopTts(videoId);
                  props.stopVoiceRecognition(videoId);
                  props.stopPodcastVoiceRecognition(videoId);
                  props.cancelWindowFactCheck(videoId);
                  props.cancelWindowTranslations(videoId, false);
                }
                if (m !== 'podcast') {
                  props.stopPodcastPlayback(videoId, false);
                  props.cancelWindowPodcastInteraction(videoId);
                }
                props.setOpenWindows((prev) => ({ ...prev, [videoId]: { ...prev[videoId], mode: m } }));
              }}
              onChangeWinSource={(s) => {
                if (s !== winState()!.source) {
                  props.stopTts(videoId);
                  props.stopPodcastPlayback(videoId, false);
                  props.stopVoiceRecognition(videoId);
                  props.stopPodcastVoiceRecognition(videoId);
                  props.cancelWindowFactCheck(videoId);
                  props.cancelWindowTranslations(videoId, false);
                  props.cancelWindowPodcastInteraction(videoId);
                }
                props.setOpenWindows((prev) => ({ ...prev, [videoId]: { ...prev[videoId], source: s } }));
              }}
              selectedModel={props.windowModels()[videoId] || 'gemini-3.8-flash'}
              onSelectModel={(val) => {
                props.setWindowModels((prev) => ({ ...prev, [videoId]: val }));
                props.setWindowFallbackNote((prev) => ({ ...prev, [videoId]: null }));
              }}
              simAskFailure={Boolean(props.simAskFailure()[videoId])}
              onToggleSimAskFailure={(checked) =>
                props.setSimAskFailure((prev) => ({ ...prev, [videoId]: checked }))
              }
              fallbackNote={props.windowFallbackNote()[videoId] || null}
              onRegenerate={() => {
                props.stopTts(videoId);
                props.stopPodcastPlayback(videoId);
                props.cancelAllWindowAsyncWorkflows(videoId, true);
                const selectedModel = props.windowModels()[videoId] || 'gemini-3.8-flash';
                if (selectedModel === 'Ask' && props.simAskFailure()[videoId]) {
                  const decision = resolveAskFallbackPlan({
                    currentModel: 'YouTube Ask (Gemini in the page)',
                    fallbackLadder: [...FREE_TEXT_MODELS],
                    availableModels: [...FREE_TEXT_MODELS],
                    hasApiKey: true,
                    errorMessage: "YouTube's Ask button didn't appear on this video"
                  });
                  if (decision.shouldFallback && decision.nextModel) {
                    props.setWindowModels((prev) => ({ ...prev, [videoId]: decision.nextModel! }));
                    props.setWindowFallbackNote((prev) => ({ ...prev, [videoId]: decision.note || null }));
                    props.showTtsToast(`Ask failed — switched to ${decision.nextModel}`, videoId);
                    props.announceLive(`YouTube Ask failed, switched to ${decision.nextModel}`);
                    return;
                  }
                }
                props.setWindowFallbackNote((prev) => ({ ...prev, [videoId]: null }));
                props.setRegeneratedTitleSeqMap((prev) => ({ ...prev, [videoId]: (prev[videoId] || 0) + 1 }));
                const activeTpl = resolveActivePromptTemplate(
                  props.activePromptTemplateId(),
                  props.customPromptTemplates()
                );
                props.showTtsToast(
                  `Regenerated with ${selectedModel} (${persona()}${activeTpl ? ` · ${activeTpl.label}` : ''})`,
                  videoId
                );
              }}
              onToggleCompactOptions={() =>
                props.setCompactOptionsExpanded((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
              }
              transcriptMode={props.transcriptModes()[videoId] || 'fast'}
              onSetTranscriptMode={(m) => props.setTranscriptModes((prev) => ({ ...prev, [videoId]: m }))}
              persona={persona()}
              onSelectPersona={(p) => props.handleSelectWindowPersona(videoId, p)}
              customPromptTemplates={props.customPromptTemplates()}
              activePromptTemplateId={props.activePromptTemplateId()}
              onSelectPromptTemplate={(id) => {
                props.onSelectPromptTemplate(id);
                const activeTpl = resolveActivePromptTemplate(id, props.customPromptTemplates());
                props.showTtsToast(
                  activeTpl ? `Template: ${activeTpl.label}` : 'Template: Default',
                  videoId
                );
                props.announceLive(
                  activeTpl
                    ? `Prompt template switched to ${activeTpl.label}`
                    : 'Prompt template reset to Default'
                );
              }}
              altTitlesEnabled={props.altTitlesEnabled()}
              onSetAltTitlesEnabled={props.handleSetAltTitlesEnabled}
              headerTitleMode={props.headerTitleModes()[videoId] || 'ai'}
              onToggleHeaderTitleMode={() =>
                props.setHeaderTitleModes((prev) => {
                  const nextMode: SummaryWindowTitleMode = (prev[videoId] || 'ai') === 'ai' ? 'original' : 'ai';
                  props.announceLive(`Window title switched to ${nextMode === 'ai' ? 'AI summary title' : 'original video title'}`);
                  return { ...prev, [videoId]: nextMode };
                })
              }
              onRegenerateTitle={() => props.handleRegenerateCardTitle(videoId, video()!)}
              showFactCheck={props.summaryDefaults().fc}
              autoFactCheck={props.summaryDefaults().autoFactCheck !== false}
              showSources={props.summaryDefaults().src}
              showVisuals={props.summaryDefaults().img}
              factModel={props.summaryDefaults().factModel || 'gemini-3.8-flash'}
              factCheckResult={props.factCheckResults()[videoId]}
              simFactCheckUnavailable={Boolean(props.simFactCheckUnavailable()[videoId])}
              onToggleSimFactCheckUnavailable={(val) =>
                props.setSimFactCheckUnavailable((prev) => ({ ...prev, [videoId]: val }))
              }
              isRunningFactCheck={Boolean(props.factCheckingMap()[videoId])}
              onRerunFactCheck={() => props.handleRerunFactCheck(videoId)}
              onToggleSummaryOpt={(patch) => props.setSummaryDefaults((prev) => ({ ...prev, ...patch }))}
              tts={props.ttsState()[videoId] || { status: 'idle', rate: 1.0 }}
              currentVol={props.ttsVolume()[videoId] ?? 1.0}
              currentPitch={props.ttsPitch()[videoId] ?? 1.0}
              skipSilence={props.skipSilence()[videoId] !== false}
              selectedVoice={props.selectedVoice()[videoId] || props.defaultTtsVoice() || 'ai:Kore'}
              browserVoices={props.browserVoices()}
              customVoiceProfiles={props.customVoiceProfiles()}
              ttsModel={props.selectedTtsModel()}
              activeTtsLine={props.activeTtsLine()[videoId] ?? null}
              activeTtsTs={props.activeTtsTs()[videoId] ?? null}
              onSelectVoice={(v) => {
                props.selectedVoiceRef.current = { ...props.selectedVoiceRef.current, [videoId]: v };
                props.setSelectedVoice((prev) => ({ ...prev, [videoId]: v }));
                const curStatus = props.ttsStateRef.current[videoId]?.status || 'idle';
                const hasPendingDelay = Boolean(props.ttsDelayTimerRef.current[videoId]);
                if (curStatus === 'playing' || hasPendingDelay) {
                  props.scheduleTtsRestart(videoId, props.resolveSimulatorTtsText(videoId), {
                    voiceOverride: v,
                    startSentenceIndex: props.ttsSentenceIndexRef.current[videoId] ?? 0,
                    delayMs: 40
                  });
                } else if (curStatus === 'paused') {
                  props.cancelSimulatorSpeechKeepPaused(
                    videoId,
                    props.ttsSentenceIndexRef.current[videoId] ?? 0,
                    props.ttsPendingRestartRef.current[videoId]?.elapsedBeforePauseMs ??
                      props.ttsProgressStateRef.current[videoId]?.elapsedBeforePauseMs
                  );
                }
              }}
              onToggleTts={(txt) => props.toggleTts(videoId, txt)}
              onRewindTts={(txt) => props.rewindTts(videoId, txt)}
              onSkipTts={(txt) => props.skipTts(videoId, txt)}
              onStopTts={() => props.stopTts(videoId)}
              onSetTtsRate={(r) => props.setTtsRate(videoId, r)}
              onCycleTtsRate={(txt) => props.cycleTtsRate(videoId, txt)}
              onSetTtsVolume={(val) => props.applyTtsVolume(videoId, val)}
              onSetTtsPitch={(val) => props.applyTtsPitch(videoId, val)}
              onToggleSkipSilence={(txt) => {
                const next = !(props.skipSilenceRef.current[videoId] !== false);
                props.skipSilenceRef.current = { ...props.skipSilenceRef.current, [videoId]: next };
                props.setSkipSilence((prev) => ({ ...prev, [videoId]: next }));
                props.showTtsToast(next ? 'Skip Silence: ON' : 'Skip Silence: OFF', videoId);
                const curStatus = props.ttsStateRef.current[videoId]?.status || 'idle';
                const hasPendingDelay = Boolean(props.ttsDelayTimerRef.current[videoId]);
                const resolved = props.resolveSimulatorTtsText(videoId, txt);
                const nextPlan = props.buildTtsSentencePlan(videoId, resolved, next);
                const maxIdx = Math.max(0, nextPlan.sentences.length - 1);
                const preservedIdx = Math.max(
                  0,
                  Math.min(maxIdx, props.ttsSentenceIndexRef.current[videoId] ?? 0)
                );
                props.ttsSentenceIndexRef.current[videoId] = preservedIdx;
                if (curStatus === 'playing' || hasPendingDelay) {
                  props.scheduleTtsRestart(videoId, resolved, {
                    skipSilenceOverride: next,
                    startSentenceIndex: preservedIdx,
                    suppressVoiceToast: true,
                    delayMs: 40
                  });
                } else if (curStatus === 'paused') {
                  props.cancelSimulatorSpeechKeepPaused(
                    videoId,
                    preservedIdx,
                    props.ttsPendingRestartRef.current[videoId]?.elapsedBeforePauseMs ??
                      props.ttsProgressStateRef.current[videoId]?.elapsedBeforePauseMs
                  );
                }
              }}
              activeSeek={props.activeSeek()[videoId] || null}
              followAlong={props.followAlong()}
              onToggleFollowAlong={props.handleToggleFollowAlong}
              onSeekTimestamp={(tsStr, sec) => props.handleSeekTimestamp(videoId, tsStr, sec)}
              transcriptSearchQuery={props.transcriptSearch()[videoId] || ''}
              onChangeTranscriptSearch={(q) => props.setTranscriptSearch((prev) => ({ ...prev, [videoId]: q }))}
              transcriptFilterOnly={Boolean(props.transcriptFilterOnly()[videoId])}
              onChangeTranscriptFilterOnly={(checked) =>
                props.setTranscriptFilterOnly((prev) => ({ ...prev, [videoId]: checked }))
              }
              activeMatchIndex={props.activeMatchIndex()[videoId] ?? 0}
              onSetActiveMatchIndex={(idx) => props.setActiveMatchIndex((prev) => ({ ...prev, [videoId]: idx }))}
              closedSummariesCount={props.closedSummariesCount()}
              responseRatings={props.responseRatings()}
              openRatingNoteKey={props.openRatingNoteKey()}
              setOpenRatingNoteKey={props.setOpenRatingNoteKey}
              onRateResponse={props.handleRateResponse}
              onShowToast={props.showTtsToast}
              turns={props.conversationTurns()[videoId] || []}
              isAnsweringFollowUp={Boolean(props.isAnsweringFollowUp()[videoId])}
              regeneratingTurnIdx={props.regeneratingTurnIdx()[videoId] ?? null}
              onEditAndRegenerateTurn={(tIdx, editedQ) => props.handleEditAndRegenerateTurn(videoId, tIdx, editedQ)}
              onRegenerateTurn={(tIdx) => props.handleRegenerateTurn(videoId, tIdx)}
              onStepTurnVersion={(tIdx, delta) => props.handleStepTurnVersion(videoId, tIdx, delta)}
              onDeleteTurn={(tIdx) => props.handleDeleteFollowUpTurn(videoId, tIdx)}
              onClearChatHistory={() => props.handleClearFollowUpHistory(videoId)}
              followUpMode={props.followUpMode()[videoId] || 'standard'}
              onChangeFollowUpMode={(nextMode) => props.handleChangeFollowUpMode(videoId, nextMode)}
              liveSessionActive={Boolean(props.liveSessionActive()[videoId])}
              onToggleLiveSession={() => props.handleToggleLiveSession(videoId)}
              simFollowUpErrorKind={props.simFollowUpErrorKind()[videoId] || 'none'}
              onChangeSimFollowUpErrorKind={(k) => {
                props.setSimFollowUpErrorKind((prev) => ({ ...prev, [videoId]: k }));
              }}
              followUpErrorState={props.followUpErrorState()[videoId] || null}
              onRetryFollowUpError={() => props.handleRetryFollowUpError(videoId)}
              onTryNextFollowUpModel={() => props.handleTryNextFollowUpModel(videoId)}
              onResetModelCooldowns={() => props.handleResetModelCooldowns(videoId)}
              translateTargetLang={props.windowTranslateTargetLang()[videoId] || props.translateTargetLang()}
              onChangeTranslateTargetLang={(lang) =>
                props.setWindowTranslateTargetLang((prev) => ({ ...prev, [videoId]: lang }))
              }
              translationEntry={props.translationsMap()[`${videoId}::${winState()!.mode}`] || null}
              isTranslating={Boolean(props.translatingMap()[`${videoId}::${winState()!.mode}`])}
              translatingTargetLang={props.translatingLangMap()[`${videoId}::${winState()!.mode}`] || ''}
              onTranslateActive={() => props.handleTranslateActive(video()!, winState()!.mode)}
              onToggleTranslationView={() => props.handleToggleTranslationView(videoId, winState()!.mode)}
              translatedTranscriptEnabled={props.translatedTranscriptEnabled()}
              onToggleTranslatedTranscript={() => {
                const nextVal = !props.translatedTranscriptEnabled();
                props.setTranslatedTranscriptEnabled(nextVal);
                if (nextVal && winState()!.mode === 'transcript') {
                  props.handleTranslateActive(video()!, 'transcript');
                }
              }}
              decisionCoordinatorEnabled={props.decisionCoordinatorEnabled()}
              decisionCoordinatorSessionUnavailable={props.decisionCoordinatorSessionUnavailable()}
              onToggleSimDecisionUnavailable={(val) => {
                props.setDecisionCoordinatorSessionUnavailable(val);
                props.announceLive(
                  val
                    ? 'gemini-decision-1 unavailable: reverted to deterministic ladder for this session'
                    : 'gemini-decision-1 coordinator restored'
                );
              }}
              composerText={props.composerText()[videoId] || ''}
              onChangeComposerText={(text) => props.handleChangeComposerText(videoId, text)}
              composerModel={props.composerModel()[videoId] || 'gemini-3.8-flash'}
              onSelectComposerModel={(mId) => props.handleSelectComposerModel(videoId, mId)}
              simFollowUpUnavailable={Boolean(props.simFollowUpUnavailable()[videoId])}
              onToggleSimFollowUpUnavailable={(checked) =>
                props.setSimFollowUpUnavailable((prev) => ({ ...prev, [videoId]: checked }))
              }
              followUpFallbackNote={props.followUpFallbackNote()[videoId] || null}
              composerGSearch={props.composerGSearch()[videoId] !== false}
              onToggleComposerGSearch={() =>
                props.setComposerGSearch((prev) => ({ ...prev, [videoId]: prev[videoId] === false }))
              }
              composerGMaps={props.composerGMaps()[videoId] === true}
              onToggleComposerGMaps={() =>
                props.setComposerGMaps((prev) => ({ ...prev, [videoId]: !prev[videoId] }))
              }
              isRecordingVoice={Boolean(props.isRecordingVoice()[videoId])}
              voiceInputEngine={props.voiceInputEngine()}
              onToggleVoiceInput={() => props.handleToggleVoiceInput(videoId)}
              onSendFollowUp={() => props.handleSendFollowUp(videoId)}
              podcastHostCount={normalizePodcastHostCount(props.podcastHostCount()[videoId] ?? 2)}
              podcastHosts={props.getPodcastHostsForVideo(videoId)}
              podcastEpisode={props.podcastEpisodes()[videoId] || null}
              podcastGenerating={Boolean(props.podcastGenerating()[videoId])}
              podcastInteracting={Boolean(props.podcastInteracting()[videoId])}
              podcastListeningVoice={Boolean(props.podcastListeningVoice()[videoId])}
              podcastPlaybackStatus={props.podcastPlaybackStatus()[videoId] || 'idle'}
              podcastActiveTurnIdx={props.podcastActiveTurnIdx()[videoId] ?? 0}
              podcastRate={props.podcastRate()[videoId] ?? 1.0}
              podcastQaDraft={props.podcastQaDraft()[videoId] || ''}
              onChangePodcastHostCount={(nextCount) => {
                const clamped = normalizePodcastHostCount(nextCount);
                props.setPodcastHostCount((prev) => ({ ...prev, [videoId]: clamped }));
                props.setPodcastHostsMap((prev) => ({
                  ...prev,
                  [videoId]: buildDefaultPodcastHosts(clamped, prev[videoId])
                }));
              }}
              onUpdatePodcastHost={(hostIdx, field, val) => {
                props.setPodcastHostsMap((prev) => {
                  const current = buildDefaultPodcastHosts(
                    props.podcastHostCount()[videoId] ?? 2,
                    prev[videoId]
                  );
                  const updated = current.map((h, i) =>
                    i === hostIdx
                      ? {
                          ...h,
                          [field]: val
                        }
                      : h
                  );
                  return { ...prev, [videoId]: buildDefaultPodcastHosts(updated.length, updated) };
                });
              }}
              onGeneratePodcast={() => props.handleGeneratePodcast(video()!)}
              onTogglePodcastPlayback={() => {
                const ep = props.podcastEpisodes()[videoId];
                if (!ep) return;
                const st = props.podcastPlaybackStatus()[videoId] || 'idle';
                if (st === 'playing') {
                  props.pausePodcastPlayback(videoId);
                } else {
                  props.playPodcastTurns(videoId, ep, props.podcastActiveTurnIdx()[videoId] ?? 0);
                }
              }}
              onStepPodcastTurn={(delta) => {
                const ep = props.podcastEpisodes()[videoId];
                if (!ep || !ep.turns.length) return;
                const cur = props.podcastActiveTurnIdx()[videoId] ?? 0;
                const nextIdx = Math.max(0, Math.min(ep.turns.length - 1, cur + delta));
                if ((props.podcastPlaybackStatus()[videoId] || 'idle') === 'playing') {
                  props.playPodcastTurns(videoId, ep, nextIdx);
                } else {
                  props.setPodcastActiveTurnIdx((prev) => ({ ...prev, [videoId]: nextIdx }));
                }
              }}
              onStopPodcastPlayback={() => props.stopPodcastPlayback(videoId, true)}
              onChangePodcastRate={(nextRate) => {
                props.podcastRateRef.current[videoId] = nextRate;
                props.setPodcastRate((prev) => ({ ...prev, [videoId]: nextRate }));
                if ((props.podcastPlaybackStatus()[videoId] || 'idle') === 'playing' && props.podcastEpisodes()[videoId]) {
                  props.playPodcastTurns(
                    videoId,
                    props.podcastEpisodes()[videoId]!,
                    props.podcastActiveTurnIdx()[videoId] ?? 0
                  );
                }
              }}
              onPlayPodcastFromTurn={(idx) => {
                const ep = props.podcastEpisodes()[videoId];
                if (ep) props.playPodcastTurns(videoId, ep, idx);
              }}
              onChangePodcastQaDraft={(val) =>
                props.setPodcastQaDraft((prev) => ({ ...prev, [videoId]: val }))
              }
              onSubmitPodcastInteraction={(q, isVoice) =>
                props.handleSubmitPodcastInteraction(video()!, q || '', Boolean(isVoice))
              }
                onTogglePodcastVoiceQuestion={() => props.handleTogglePodcastVoiceQuestion(video()!)}
              />
            </Suspense>
          </Show>
        );
      }}
    </For>
  );
};
