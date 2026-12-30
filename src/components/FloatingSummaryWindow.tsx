import { Show, Suspense, createMemo, createSignal, lazy, onCleanup, type Component } from 'solid-js';
import { Pause, Play, ShieldAlert } from 'lucide-solid';
import {
  SUMMARY_PERSONA_PRESETS,
  applyAiMadePrefix,
  buildLongVideoTranscriptChunks,
  computeTranslatedTranscriptTtsProgress,
  extractSummaryChapters,
  formatMathSymbolsInText,
  normalizePodcastWaveformPreset,
  parseTimestampToSeconds,
  resolveSummaryPersonaInstruction,
  resolveSummaryWindowDisplayTitle,
  resolveVoiceInputCapability,
  safeWatchUrl,
  type PodcastWaveformPreset,
  type SummaryChapter
} from '../utils/userscript-helpers';
import type { FactCheckData } from './SimulatorTypes';

import { SummaryWindowHeader } from './summary-window/SummaryWindowHeader';
import { SummaryWindowToolbar } from './summary-window/SummaryWindowToolbar';
import { SummaryContentSection } from './summary-window/SummaryContentSection';
import { FollowUpComposer } from './summary-window/FollowUpComposer';
import { SummaryImageLightbox } from './summary-window/SummaryImageLightbox';
import { RESIZE_HANDLE_META } from './summary-window/resize-handles';
import {
  clearChapterJumpHighlight,
  scrollToChapterSection,
  type ChapterJumpHighlightState
} from './summary-window/chapter-jump';
import type { FloatingSummaryWindowProps } from './summary-window/types';

const LazyReadabilityModal = lazy(() =>
  import('./ReadabilityModal').then((m) => ({ default: m.ReadabilityModal }))
);
const LazyFollowUpThreadSection = lazy(() =>
  import('./summary-window/FollowUpThreadSection').then((m) => ({
    default: m.FollowUpThreadSection
  }))
);

export type { FloatingSummaryWindowProps };

export const FloatingSummaryWindow: Component<FloatingSummaryWindowProps> = (props) => {
  const safeVideoWatchUrl = () => safeWatchUrl(props.video.id);
  const hasSpeechRecognition =
    typeof window !== 'undefined' &&
    Boolean((window as any).SpeechRecognition || (window as any).webkitSpeechRecognition);
  const voiceCapability = createMemo(() =>
    resolveVoiceInputCapability({
      engine: props.voiceInputEngine ?? 'browser',
      hasSpeechRecognition
    })
  );
  const isShowingTranslation = createMemo(() =>
    Boolean((props.translationEntry ?? null)?.showTranslated && (props.translationEntry ?? null)?.text)
  );
  const activeSummaryText = createMemo(() =>
    props.winState.mode === 'summary' && isShowingTranslation()
      ? (props.translationEntry ?? null)!.text
      : props.video.summary
  );
  const activeTranscriptText = createMemo(() =>
    props.winState.mode === 'transcript' && isShowingTranslation()
      ? (props.translationEntry ?? null)!.text
      : props.video.transcript
  );
  const contentText = createMemo(() =>
    props.winState.mode === 'summary' ? activeSummaryText() : activeTranscriptText()
  );
  const personaPreset = createMemo(() => SUMMARY_PERSONA_PRESETS[props.persona]);
  const effectiveSystemInstruction = createMemo(() =>
    resolveSummaryPersonaInstruction(props.persona, props.transcriptMode)
  );

  const [lightboxImage, setLightboxImage] = createSignal<{ src: string; caption: string } | null>(null);
  const lightboxTriggerRef = { current: null as HTMLElement | null };

  const openLightbox = (payload: { src: string; caption: string }) => {
    lightboxTriggerRef.current =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    setLightboxImage(payload);
  };

  const closeLightbox = (restoreFocus = true) => {
    setLightboxImage(null);
    if (!restoreFocus) return;
    const triggerEl = lightboxTriggerRef.current;
    lightboxTriggerRef.current = null;
    requestAnimationFrame(() => {
      if (triggerEl && triggerEl.isConnected && typeof triggerEl.focus === 'function') {
        try {
          triggerEl.focus();
          return;
        } catch {}
      }
      const fallback = document.querySelector(
        '.yt-window-focused, .yt-floating-window, [data-ytais-launcher="true"]'
      ) as HTMLElement | null;
      if (fallback && fallback.isConnected && typeof fallback.focus === 'function') {
        try {
          fallback.focus();
        } catch {}
      }
    });
  };

  const resolvedAiTitle = createMemo(() =>
    props.video.aiTitle
      ? applyAiMadePrefix(props.video.aiTitle, Boolean(props.video.isAiGenerated))
      : props.video.aiTitle
  );
  const headerTitleState = createMemo(() =>
    resolveSummaryWindowDisplayTitle({
      mode: props.headerTitleMode ?? 'ai',
      aiTitle: resolvedAiTitle(),
      originalTitle: props.video.originalTitle || props.video.title,
      fallbackTitle: props.video.title
    })
  );
  const activeFactCheck = createMemo<FactCheckData | null | undefined>(() =>
    props.factCheckResult !== undefined
      ? props.factCheckResult
      : (props.autoFactCheck ?? true)
      ? props.video.factCheck
      : null
  );
  const totalDurationSec = createMemo(() => parseTimestampToSeconds(props.video.duration || '0:00'));
  const chapters = createMemo(() => extractSummaryChapters(props.video.summary, [], totalDurationSec()));
  const activeTtsSec = createMemo<number | null>(() => {
    if (props.tts.status === 'idle' || !props.activeTtsTs) return null;
    const sec = parseTimestampToSeconds(props.activeTtsTs);
    return Number.isFinite(sec) ? sec : null;
  });
  const chunkPlan = createMemo(() =>
    buildLongVideoTranscriptChunks(props.video.transcript, {
      chapters: chapters(),
      totalDurationSec: totalDurationSec()
    })
  );

  const [localPodcastWaveformPreset, setLocalPodcastWaveformPreset] = createSignal<PodcastWaveformPreset>(
    typeof window !== 'undefined'
      ? normalizePodcastWaveformPreset(localStorage.getItem('yt_podcast_waveform_preset'))
      : 'bars'
  );
  const activePodcastWaveformPreset = createMemo<PodcastWaveformPreset>(() =>
    props.podcastWaveformPreset ?? localPodcastWaveformPreset()
  );
  const handleSetPodcastWaveformPreset = (preset: PodcastWaveformPreset) => {
    const next = normalizePodcastWaveformPreset(preset);
    setLocalPodcastWaveformPreset(next);
    if (typeof window !== 'undefined') {
      try {
        localStorage.setItem('yt_podcast_waveform_preset', next);
      } catch (_) {}
    }
    props.onChangePodcastWaveformPreset?.(next);
  };

  let winBodyRef: HTMLDivElement | undefined;
  const chapterJumpState: ChapterJumpHighlightState = { timer: null, lastEl: null };
  onCleanup(() => clearChapterJumpHighlight(chapterJumpState));

  const jumpToChapterSection = (ch: SummaryChapter) => {
    props.onSeekTimestamp(ch.tsStr, ch.startSec);
    requestAnimationFrame(() =>
      scrollToChapterSection({
        body: winBodyRef,
        chapter: ch,
        mode: props.winState.mode,
        activeTranscriptText: activeTranscriptText(),
        state: chapterJumpState
      })
    );
  };
  const translatedTtsProgress = createMemo(() =>
    computeTranslatedTranscriptTtsProgress({
      mode: props.winState.mode,
      translationActive: isShowingTranslation(),
      translatedText: activeTranscriptText(),
      ttsStatus: props.tts.status,
      activeLineIndex: props.activeTtsLine,
      activeTimestamp: props.activeTtsTs,
      targetLanguage:
        (props.translationEntry ?? null)?.targetLanguage || (props.translateTargetLang ?? 'Spanish'),
      skipSilence: props.skipSilence
    })
  );

  const renderFormattedText = (raw: string) => {
    const mathClean = formatMathSymbolsInText(raw);
    if (props.genFormatting.richFormatting) return mathClean;
    return mathClean
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1');
  };

  return (
    <div
      ref={props.setContainerRef}
      tabindex={-1}
      style={{
        left: `${props.bounds.left}px`,
        top: `${props.bounds.top}px`,
        width: `${props.bounds.width}px`,
        height: `${props.bounds.height}px`,
        'z-index': props.zIndex,
        transform: props.isFocused && !props.adaptive.isCompact ? 'scale(1.015)' : 'scale(1)',
        'font-family': 'var(--yt-ui-font, var(--font-sans))',
        'font-size': 'var(--yt-ui-font-size, 14px)'
      }}
      data-size-tier={props.adaptive.tier}
      data-video-id={props.video.id}
      data-focused={props.isFocused ? 'true' : 'false'}
      data-focus-animating={(props.isFocusAnimating ?? false) ? 'true' : 'false'}
      onMouseDown={props.onFocus}
      class={`fixed bg-[var(--md-sys-color-surface-container-low)] border rounded-[24px] flex flex-col overflow-hidden text-[var(--md-sys-color-on-surface)] yt-window-box yt-floating-window transition-[transform,box-shadow,border-color] duration-200 ease-out origin-center ${
        props.isFocused
          ? 'yt-window-focused shadow-[0_24px_60px_-12px_rgba(0,0,0,0.52)] border-[var(--md-sys-color-primary)] ring-2 ring-[var(--md-sys-color-primary)]/25'
          : 'shadow-lg border-[var(--md-sys-color-outline-variant)]'
      } ${props.adaptive.isCompact ? 'yt-win-compact' : props.adaptive.isMedium ? 'yt-win-medium' : 'yt-win-wide'} ${
        props.adaptive.isShort ? 'yt-win-short' : ''
      }`}
    >
      {/* 8-Direction Resize Handles */}
      {RESIZE_HANDLE_META.map((h) => (
        <div
          role="separator"
          tabindex={0}
          data-resize-dir={h.dir}
          aria-orientation={h.orientation}
          aria-label={h.label}
          onMouseDown={props.onStartResize(h.dir)}
          onKeyDown={props.onResizeKeyDown(h.dir)}
          title={h.title}
          class={`absolute focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] focus-visible:bg-[var(--md-sys-color-primary)]/30 transition-colors yt-resize-handle ${h.cls}`}
        />
      ))}

      {/* Scoped Per-Window Toast */}
      {props.toast?.visible && (
        <div
          data-toast-video-id={props.video.id}
          class={`absolute ${
            translatedTtsProgress().visible ? 'top-[104px]' : 'top-20'
          } left-1/2 -translate-x-1/2 z-50 bg-[var(--md-sys-color-on-surface)] text-[var(--md-sys-color-surface)] text-xs font-semibold px-3.5 py-1.5 rounded-full shadow-2xl border border-[var(--md-sys-color-outline-variant)] backdrop-blur-md flex items-center gap-1.5 pointer-events-none yt-tts-toast`}
        >
          {props.toast.message}
        </div>
      )}

      {/* Draggable Header */}
      <SummaryWindowHeader
        channel={props.video.channel}
        safeVideoWatchUrl={safeVideoWatchUrl()}
        adaptive={props.adaptive}
        headerTitleState={headerTitleState()}
        personaShortLabel={personaPreset().shortLabel}
        ttsStatus={props.tts.status}
        translatedTtsProgress={translatedTtsProgress()}
        readabilityMode={props.readabilityMode}
        exportMenuOpen={props.exportMenuOpen}
        headerOverflowOpen={props.headerOverflowOpen}
        copiedVideoUrl={props.copiedVideoUrl}
        openWindowsCount={props.openWindowsCount}
        layoutMenuOpen={props.layoutMenuOpen}
        onToggleLayoutMenu={props.onToggleLayoutMenu}
        onCloseLayoutMenu={props.onCloseLayoutMenu}
        onSnapWindow={props.onSnapWindow}
        onTileWindows={props.onTileWindows}
        onBatchExportOpen={props.onBatchExportOpen}
        onStartDrag={props.onStartDrag}
        onGripKeyDown={props.onGripKeyDown}
        onToggleHeaderTitleMode={props.onToggleHeaderTitleMode}
        onRegenerateTitle={props.onRegenerateTitle}
        onToggleReadabilityMode={props.onToggleReadabilityMode}
        onOpenSettings={props.onOpenSettings}
        onToggleExportMenu={props.onToggleExportMenu}
        onToggleHeaderOverflow={props.onToggleHeaderOverflow}
        onCloseHeaderOverflow={props.onCloseHeaderOverflow}
        onOpenHistory={props.onOpenHistory}
        onCopyVideoUrl={props.onCopyVideoUrl}
        onExportTxt={props.onExportTxt}
        onExportPdf={props.onExportPdf}
        onExportJson={props.onExportJson}
        onExportMarkdown={props.onExportMarkdown}
        onCopyMarkdown={props.onCopyMarkdown}
        onMinimize={props.onMinimize}
        onClose={props.onClose}
      />

      {props.readabilityMode ? (
        <Suspense
          fallback={
            <div class="p-6 text-xs text-[var(--md-sys-color-on-surface-variant)]">
              Loading reader view...
            </div>
          }
        >
          <LazyReadabilityModal
            video={props.video}
            mode={props.winState.mode}
            persona={props.persona}
            theme={props.readabilityTheme}
            effectiveTheme={props.effectiveTheme ?? 'dark'}
            font={props.readabilityFont}
            fontSize={props.readabilitySize}
            syncYouTubeTheme={props.syncYouTubeTheme}
            simulatedYouTubeTheme={props.simulatedYouTubeTheme}
            activeSeek={props.activeSeek}
            showVisuals={props.showVisuals ?? true}
            showFactCheck={props.showFactCheck ?? true}
            showSources={props.showSources ?? true}
            onExit={props.onExitReadability}
            onToggleSyncYouTubeTheme={props.onToggleSyncYouTubeTheme}
            onSelectTheme={props.onSelectReadabilityTheme}
            onToggleFont={props.onToggleReadabilityFont}
            onChangeFontSize={props.onChangeReadabilitySize}
            onExportTxt={props.onExportTxt}
            onExportPdf={props.onExportPdf}
            onExportJson={props.onExportJson}
            onExportMarkdown={props.onExportMarkdown}
            onCopyMarkdown={props.onCopyMarkdown}
            onSeekTimestamp={props.onSeekTimestamp}
          />
        </Suspense>
      ) : (
        <>
          <SummaryWindowToolbar
            videoId={props.video.id}
            adaptive={props.adaptive}
            winMode={props.winState.mode}
            winSource={props.winState.source}
            selectedModel={props.selectedModel}
            persona={props.persona}
            personaDescription={personaPreset().description}
            customPromptTemplates={props.customPromptTemplates}
            activePromptTemplateId={props.activePromptTemplateId}
            onSelectPromptTemplate={props.onSelectPromptTemplate}
            showOptionsRow={props.showOptionsRow}
            simAskFailure={props.simAskFailure}
            transcriptMode={props.transcriptMode}
            hasPodcastEpisode={Boolean(props.podcastEpisode)}
            contentText={contentText()}
            tts={props.tts}
            currentVol={props.currentVol}
            currentPitch={props.currentPitch}
            skipSilence={props.skipSilence}
            selectedVoice={props.selectedVoice}
            browserVoices={props.browserVoices}
            customVoiceProfiles={props.customVoiceProfiles ?? []}
            preferredLanguage={
              isShowingTranslation() && props.translationEntry ? props.translationEntry.targetLanguage : 'en'
            }
            ttsModel={props.ttsModel ?? 'gemini-3.8-flash-tts'}
            activeTtsTs={props.activeTtsTs}
            effectiveTheme={props.effectiveTheme ?? 'dark'}
            onChangeWinMode={props.onChangeWinMode}
            onChangeWinSource={props.onChangeWinSource}
            onSelectModel={props.onSelectModel}
            onSelectPersona={props.onSelectPersona}
            onToggleCompactOptions={props.onToggleCompactOptions}
            onToggleSimAskFailure={props.onToggleSimAskFailure}
            onSetTranscriptMode={props.onSetTranscriptMode}
            onGeneratePodcast={props.onGeneratePodcast}
            onRegenerate={props.onRegenerate}
            onSelectVoice={props.onSelectVoice}
            onToggleTts={props.onToggleTts}
            onRewindTts={props.onRewindTts}
            onSkipTts={props.onSkipTts}
            onStopTts={props.onStopTts}
            onSetTtsRate={props.onSetTtsRate}
            onCycleTtsRate={props.onCycleTtsRate}
            onSetTtsVolume={props.onSetTtsVolume}
            onSetTtsPitch={props.onSetTtsPitch}
            onToggleSkipSilence={props.onToggleSkipSilence}
          />

          {/* FEAT-01 Active Seek Status Strip */}
          {props.activeSeek && (
            <div
              data-seek-banner={props.activeSeek.tsStr}
              class={`flex flex-wrap items-center justify-between gap-2 ${
                props.adaptive.isCompact ? 'px-3 py-1.5' : 'px-6 py-2'
              } bg-[var(--md-sys-color-primary-container)] border-b border-[var(--md-sys-color-primary)]/40 text-[var(--md-sys-color-on-primary-container)] text-xs yt-seek-banner flex-shrink-0`}
            >
              <div class="flex items-center gap-2 font-mono tabular-nums">
                <Play class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] fill-current flex-shrink-0" />
                <span>
                  Player seeked to <strong>{props.activeSeek.tsStr}</strong> ({props.activeSeek.seconds}s) &middot; Cue #
                  {props.activeSeek.cueIndex + 1}
                </span>
              </div>
              <div class="flex items-center gap-2">
                {props.onToggleSimPlayback && (
                  <button
                    type="button"
                    data-testid="banner-playback-toggle"
                    onClick={() => props.onToggleSimPlayback?.()}
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[11px] font-semibold cursor-pointer hover:opacity-90"
                  >
                    {props.simPlaybackPlaying ? <Pause class="w-3 h-3" /> : <Play class="w-3 h-3 fill-current" />}
                    <span>{props.simPlaybackPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                )}
                {props.winState.mode !== 'transcript' && (
                  <button
                    type="button"
                    onClick={() => props.onChangeWinMode('transcript')}
                    class="text-[var(--md-sys-color-primary)] hover:underline font-sans font-semibold cursor-pointer"
                  >
                    View cue in Transcript
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Scrollable Content Body */}
          <div
            ref={winBodyRef}
            class={`${
              props.adaptive.isCompact ? 'p-3.5' : 'p-6'
            } flex-1 min-h-0 overflow-y-auto space-y-4 text-sm leading-relaxed text-[var(--md-sys-color-on-surface)] yt-win-body`}
          >
            {props.fallbackNote && (
              <div class="flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--md-sys-color-warning-container)] border border-[var(--md-sys-color-warning)]/40 text-[var(--md-sys-color-on-warning-container)] text-xs yt-note-line">
                <ShieldAlert class="w-4 h-4 flex-shrink-0" />
                <span>{props.fallbackNote}</span>
              </div>
            )}

            <SummaryContentSection
              videoId={props.video.id}
              videoTitle={props.video.title}
              safeVideoWatchUrl={safeVideoWatchUrl()}
              adaptive={props.adaptive}
              winMode={props.winState.mode}
              closedSummariesCount={props.closedSummariesCount}
              translateTargetLang={props.translateTargetLang ?? 'Spanish'}
              isTranslating={props.isTranslating ?? false}
              translatingTargetLang={props.translatingTargetLang ?? ''}
              translationEntry={props.translationEntry ?? null}
              isShowingTranslation={isShowingTranslation()}
              translatedTranscriptEnabled={props.translatedTranscriptEnabled ?? false}
              decisionCoordinatorEnabled={props.decisionCoordinatorEnabled ?? true}
              decisionCoordinatorSessionUnavailable={props.decisionCoordinatorSessionUnavailable ?? false}
              transcriptMode={props.transcriptMode}
              personaLabel={personaPreset().label}
              personaDescription={personaPreset().description}
              effectiveSystemInstruction={effectiveSystemInstruction()}
              altTitlesEnabled={props.altTitlesEnabled}
              chapters={chapters()}
              totalDurationSec={totalDurationSec()}
              activeTtsSec={activeTtsSec()}
              isLongVideoChunked={chunkPlan().isLongVideoChunked}
              chunkCount={chunkPlan().chunks.length}
              activeSeek={props.activeSeek}
              simPlaybackPlaying={props.simPlaybackPlaying}
              followAlong={props.followAlong}
              showVisuals={props.showVisuals ?? true}
              showFactCheck={props.showFactCheck ?? true}
              showSources={props.showSources ?? true}
              factModel={props.factModel ?? ''}
              activeFactCheck={activeFactCheck()}
              simFactCheckUnavailable={props.simFactCheckUnavailable ?? false}
              isRunningFactCheck={props.isRunningFactCheck ?? false}
              activeSummaryText={activeSummaryText()}
              activeTranscriptText={activeTranscriptText()}
              renderFormattedText={renderFormattedText}
              isRichFormatting={props.genFormatting.richFormatting}
              transcriptSearchQuery={props.transcriptSearchQuery}
              transcriptFilterOnly={props.transcriptFilterOnly}
              activeMatchIndex={props.activeMatchIndex}
              ttsStatus={props.tts.status}
              activeTtsLine={props.activeTtsLine}
              responseRatings={props.responseRatings}
              openRatingNoteKey={props.openRatingNoteKey}
              setOpenRatingNoteKey={props.setOpenRatingNoteKey}
              podcastHostCount={props.podcastHostCount}
              podcastHosts={props.podcastHosts}
              podcastEpisode={props.podcastEpisode}
              podcastGenerating={props.podcastGenerating}
              podcastInteracting={props.podcastInteracting}
              podcastListeningVoice={props.podcastListeningVoice}
              podcastPlaybackStatus={props.podcastPlaybackStatus}
              podcastActiveTurnIdx={props.podcastActiveTurnIdx}
              podcastRate={props.podcastRate}
              podcastWaveformPreset={activePodcastWaveformPreset()}
              onChangePodcastWaveformPreset={handleSetPodcastWaveformPreset}
              podcastQaDraft={props.podcastQaDraft}
              voiceInputEngine={props.voiceInputEngine ?? 'browser'}
              onToggleReadabilityMode={props.onToggleReadabilityMode}
              onToggleExportMenu={props.onToggleExportMenu}
              onOpenHistory={props.onOpenHistory}
              onChangeTranslateTargetLang={props.onChangeTranslateTargetLang}
              onTranslateActive={props.onTranslateActive}
              onToggleTranslationView={props.onToggleTranslationView}
              onToggleTranslatedTranscript={props.onToggleTranslatedTranscript}
              onToggleSimDecisionUnavailable={props.onToggleSimDecisionUnavailable}
              onSetTranscriptMode={props.onSetTranscriptMode}
              onSetAltTitlesEnabled={props.onSetAltTitlesEnabled}
              onSeekTimestamp={props.onSeekTimestamp}
              onToggleSimPlayback={props.onToggleSimPlayback}
              onJumpToChapter={jumpToChapterSection}
              onToggleSimFactCheckUnavailable={props.onToggleSimFactCheckUnavailable}
              onRerunFactCheck={props.onRerunFactCheck}
              onToggleSummaryOpt={props.onToggleSummaryOpt}
              onRateResponse={props.onRateResponse}
              onShowToast={props.onShowToast}
              onChangeTranscriptSearch={props.onChangeTranscriptSearch}
              onChangeTranscriptFilterOnly={props.onChangeTranscriptFilterOnly}
              onSetActiveMatchIndex={props.onSetActiveMatchIndex}
              onToggleFollowAlong={props.onToggleFollowAlong}
              onChangePodcastHostCount={props.onChangePodcastHostCount}
              onUpdatePodcastHost={props.onUpdatePodcastHost}
              onGeneratePodcast={props.onGeneratePodcast}
              onTogglePodcastPlayback={props.onTogglePodcastPlayback}
              onStepPodcastTurn={props.onStepPodcastTurn}
              onStopPodcastPlayback={props.onStopPodcastPlayback}
              onChangePodcastRate={props.onChangePodcastRate}
              onPlayPodcastFromTurn={props.onPlayPodcastFromTurn}
              onChangePodcastQaDraft={props.onChangePodcastQaDraft}
              onSubmitPodcastInteraction={props.onSubmitPodcastInteraction}
              onTogglePodcastVoiceQuestion={props.onTogglePodcastVoiceQuestion}
            />

            <Show when={props.winState.mode !== 'podcast' && props.turns.length > 0}>
              <Suspense fallback={null}>
                <LazyFollowUpThreadSection
                  videoId={props.video.id}
                  winMode={props.winState.mode}
                  turns={props.turns}
                  isAnsweringFollowUp={props.isAnsweringFollowUp}
                  regeneratingTurnIdx={props.regeneratingTurnIdx ?? null}
                  composerModel={props.composerModel}
                  activeSeek={props.activeSeek}
                  responseRatings={props.responseRatings}
                  openRatingNoteKey={props.openRatingNoteKey}
                  setOpenRatingNoteKey={props.setOpenRatingNoteKey}
                  renderFormattedText={renderFormattedText}
                  onRateResponse={props.onRateResponse}
                  onShowToast={props.onShowToast}
                  onSeekTimestamp={props.onSeekTimestamp}
                  onEditAndRegenerateTurn={props.onEditAndRegenerateTurn}
                  onRegenerateTurn={props.onRegenerateTurn}
                  onStepTurnVersion={props.onStepTurnVersion}
                  onDeleteTurn={props.onDeleteTurn}
                  onClearChatHistory={props.onClearChatHistory}
                  onOpenLightbox={openLightbox}
                />
              </Suspense>
            </Show>
          </div>

          {props.winState.mode !== 'podcast' && (
            <FollowUpComposer
              isCompact={props.adaptive.isCompact}
              followUpFallbackNote={props.followUpFallbackNote}
              followUpErrorState={props.followUpErrorState ?? null}
              followUpMode={props.followUpMode ?? 'standard'}
              liveSessionActive={props.liveSessionActive ?? false}
              simFollowUpUnavailable={props.simFollowUpUnavailable}
              simFollowUpErrorKind={props.simFollowUpErrorKind ?? 'none'}
              composerText={props.composerText}
              composerModel={props.composerModel}
              composerGSearch={props.composerGSearch}
              composerGMaps={props.composerGMaps}
              isRecordingVoice={props.isRecordingVoice}
              isAnsweringFollowUp={props.isAnsweringFollowUp}
              voiceCapability={voiceCapability()}
              onRetryFollowUpError={props.onRetryFollowUpError}
              onTryNextFollowUpModel={props.onTryNextFollowUpModel}
              onResetModelCooldowns={props.onResetModelCooldowns}
              onChangeFollowUpMode={props.onChangeFollowUpMode}
              onToggleLiveSession={props.onToggleLiveSession}
              onToggleSimFollowUpUnavailable={props.onToggleSimFollowUpUnavailable}
              onChangeSimFollowUpErrorKind={props.onChangeSimFollowUpErrorKind}
              onToggleComposerGSearch={props.onToggleComposerGSearch}
              onToggleComposerGMaps={props.onToggleComposerGMaps}
              onChangeComposerText={props.onChangeComposerText}
              onSelectComposerModel={props.onSelectComposerModel}
              onToggleVoiceInput={props.onToggleVoiceInput}
              onSendFollowUp={props.onSendFollowUp}
            />
          )}
        </>
      )}

      <SummaryImageLightbox image={lightboxImage()} onClose={closeLightbox} />
    </div>
  );
};
