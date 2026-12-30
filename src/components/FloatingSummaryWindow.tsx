import { Show, Suspense, createEffect, createMemo, createSignal, lazy, on, onCleanup, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';
import { Play, ShieldAlert, X } from 'lucide-solid';
import {
  SUMMARY_PERSONA_PRESETS,
  applyAiMadePrefix,
  buildLongVideoTranscriptChunks,
  computeTieredOverlayZIndex,
  computeTranslatedTranscriptTtsProgress,
  extractSummaryChapters,
  findTranscriptCueIndexForSeconds,
  formatMathSymbolsInText,
  normalizeChapterJumpLabel,
  normalizePodcastWaveformPreset,
  parseTimestampToSeconds,
  parseTranscriptCues,
  resolveFocusTrapStep,
  resolveOverlayAriaAttrs,
  resolveSummaryPersonaInstruction,
  resolveSummaryWindowDisplayTitle,
  resolveVoiceInputCapability,
  safeWatchUrl,
  type PodcastWaveformPreset,
  type ResizeDirection,
  type SummaryChapter
} from '../utils/userscript-helpers';
import type { FactCheckData } from './SimulatorTypes';

import { SummaryWindowHeader } from './summary-window/SummaryWindowHeader';
import { SummaryWindowToolbar } from './summary-window/SummaryWindowToolbar';
import { SummaryContentSection } from './summary-window/SummaryContentSection';
import { FollowUpComposer } from './summary-window/FollowUpComposer';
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

const RESIZE_HANDLE_META: Array<{
  dir: ResizeDirection;
  orientation: 'horizontal' | 'vertical';
  label: string;
  title: string;
  cls: string;
}> = [
  {
    dir: 'n',
    orientation: 'horizontal',
    label: 'Resize height from top',
    title: 'Drag or press Arrow keys to resize height from top',
    cls: 'left-3 right-3 top-0 h-1.5 cursor-ns-resize z-30 hover:bg-[var(--md-sys-color-primary)]/30 yt-resize-n'
  },
  {
    dir: 'e',
    orientation: 'vertical',
    label: 'Resize width',
    title: 'Drag or press Arrow keys to resize width',
    cls: 'top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 hover:bg-[var(--md-sys-color-primary)]/30 yt-resize-e'
  },
  {
    dir: 'w',
    orientation: 'vertical',
    label: 'Resize width from left',
    title: 'Drag or press Arrow keys to resize width from left',
    cls: 'top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 hover:bg-[var(--md-sys-color-primary)]/30 yt-resize-w'
  },
  {
    dir: 's',
    orientation: 'horizontal',
    label: 'Resize height',
    title: 'Drag or press Arrow keys to resize height',
    cls: 'left-3 right-3 bottom-0 h-1.5 cursor-ns-resize z-30 hover:bg-[var(--md-sys-color-primary)]/30 yt-resize-s'
  },
  {
    dir: 'nw',
    orientation: 'horizontal',
    label: 'Resize corner top-left',
    title: 'Drag or press Arrow keys to resize top-left corner',
    cls: 'left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-nw'
  },
  {
    dir: 'ne',
    orientation: 'horizontal',
    label: 'Resize corner top-right',
    title: 'Drag or press Arrow keys to resize top-right corner',
    cls: 'right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-ne'
  },
  {
    dir: 'se',
    orientation: 'horizontal',
    label: 'Resize summary window',
    title: 'Drag or press Arrow keys to resize bottom-right corner',
    cls: 'right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-se'
  },
  {
    dir: 'sw',
    orientation: 'horizontal',
    label: 'Resize corner bottom-left',
    title: 'Drag or press Arrow keys to resize bottom-left corner',
    cls: 'left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-sw'
  }
];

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
  const lightboxBoxRef = { current: null as HTMLDivElement | null };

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

  createEffect(
    on(
      () => [lightboxImage(), closeLightbox],
      () => {
        if (!lightboxImage()) return;
        const raf = requestAnimationFrame(() => {
          const box = lightboxBoxRef.current;
          if (!box) return;
          const closeBtn = box.querySelector('button[aria-label="Close image preview"]') as HTMLElement | null;
          try {
            (closeBtn || box).focus();
          } catch {}
        });
        const onKeyDown = (e: KeyboardEvent) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            closeLightbox(true);
            return;
          }
          if (e.key === 'Tab') {
            const box = lightboxBoxRef.current;
            if (!box) return;
            const focusables = Array.from(
              box.querySelectorAll<HTMLElement>(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
              )
            ).filter((el) => el.isConnected && (el.offsetParent !== null || el.getClientRects().length > 0));
            if (focusables.length === 0) {
              e.preventDefault();
              box.focus();
              return;
            }
            const activeIdx = focusables.indexOf(document.activeElement as HTMLElement);
            const step = resolveFocusTrapStep({
              totalFocusable: focusables.length,
              activeIndex: activeIdx,
              shiftKey: e.shiftKey
            });
            if (step.shouldTrap) {
              e.preventDefault();
              e.stopPropagation();
              if (step.targetIndex >= 0) {
                focusables[step.targetIndex]?.focus();
              } else {
                box.focus();
              }
            }
          }
        };
        window.addEventListener('keydown', onKeyDown, true);
        onCleanup(() => {
          cancelAnimationFrame(raf);
          window.removeEventListener('keydown', onKeyDown, true);
        });
      }
    )
  );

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
  let sectionJumpTimer: number | null = null;
  let lastJumpEl: HTMLElement | null = null;
  onCleanup(() => {
    if (sectionJumpTimer !== null) {
      window.clearTimeout(sectionJumpTimer);
      sectionJumpTimer = null;
    }
    if (lastJumpEl) {
      lastJumpEl.classList.remove('yt-section-jump-target');
      lastJumpEl = null;
    }
  });

  const jumpToChapterSection = (ch: SummaryChapter) => {
    props.onSeekTimestamp(ch.tsStr, ch.startSec);
    requestAnimationFrame(() => {
      const body = winBodyRef;
      if (!body || !body.isConnected) return;
      const reducedMotion =
        typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

      let target: HTMLElement | null = null;
      if (props.winState.mode === 'transcript') {
        const parsed = parseTranscriptCues(activeTranscriptText());
        const cueIdx = findTranscriptCueIndexForSeconds(parsed.cues, ch.startSec);
        const lineIdx = cueIdx >= 0 ? parsed.cues[cueIdx]?.lineIndex ?? cueIdx : -1;
        if (lineIdx >= 0) {
          target = body.querySelector<HTMLElement>(
            `.yt-transcript-line[data-line-idx="${lineIdx}"]`
          );
        }
        if (!target) {
          target = body.querySelector<HTMLElement>(
            `.yt-transcript-line .yt-ts-jump-btn[data-seek-sec="${ch.startSec}"]`
          )?.closest('.yt-transcript-line') as HTMLElement | null;
        }
      } else {
        target = body.querySelector<HTMLElement>(
          `.yt-summary-text-body .yt-ts-jump-btn[data-seek-sec="${ch.startSec}"]`
        );
        if (!target) {
          const allTsBtns = Array.from(
            body.querySelectorAll<HTMLElement>('.yt-summary-text-body .yt-ts-jump-btn')
          );
          let bestDiff = Infinity;
          for (const btn of allTsBtns) {
            const s = Number(btn.getAttribute('data-seek-sec'));
            if (!Number.isFinite(s)) continue;
            const diff = Math.abs(s - ch.startSec);
            if (diff <= 5 && diff < bestDiff) {
              bestDiff = diff;
              target = btn;
            }
          }
        }
        if (!target) {
          const wantLabel = normalizeChapterJumpLabel(ch.title);
          if (wantLabel) {
            const blocks = Array.from(
              body.querySelectorAll<HTMLElement>(
                '.yt-summary-text-body div, .yt-summary-text-body h2, .yt-summary-text-body h3, .yt-summary-text-body h4, .yt-summary-text-body p'
              )
            );
            target =
              blocks.find((el) =>
                normalizeChapterJumpLabel(el.textContent || '').includes(wantLabel)
              ) || null;
          }
        }
      }

      if (target) {
        if (lastJumpEl) {
          lastJumpEl.classList.remove('yt-section-jump-target');
          lastJumpEl = null;
        }
        if (sectionJumpTimer !== null) {
          window.clearTimeout(sectionJumpTimer);
          sectionJumpTimer = null;
        }
        target.scrollIntoView({
          behavior: reducedMotion ? 'auto' : 'smooth',
          block: 'center'
        });
        target.classList.add('yt-section-jump-target');
        lastJumpEl = target;
        sectionJumpTimer = window.setTimeout(() => {
          target?.classList.remove('yt-section-jump-target');
          if (lastJumpEl === target) lastJumpEl = null;
          sectionJumpTimer = null;
        }, 1400);
      }
    });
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

      <Show when={lightboxImage()}>
        {(img) => {
          const lightboxAria = resolveOverlayAriaAttrs('lightbox', 'simulator');
          return (
            <Portal mount={document.body}>
              <div
                role={lightboxAria.role}
                aria-modal={lightboxAria.ariaModal}
                aria-label={`Image preview: ${img().caption}`}
                onClick={() => closeLightbox(true)}
                style={{ 'z-index': computeTieredOverlayZIndex('lightbox', 0, 'simulator') }}
                class="fixed inset-0 bg-black/75 flex items-center justify-center p-4 yt-image-lightbox-scrim"
              >
                <div
                  ref={(el) => {
                    lightboxBoxRef.current = el;
                  }}
                  tabindex={-1}
                  onClick={(e) => e.stopPropagation()}
                  class="w-full max-w-2xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl overflow-hidden shadow-2xl yt-image-lightbox-box"
                >
                  <div class="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--md-sys-color-outline-variant)]">
                    <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] truncate">
                      {img().caption}
                    </span>
                    <button
                      type="button"
                      onClick={() => closeLightbox(true)}
                      aria-label="Close image preview"
                      class="p-1 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
                    >
                      <X class="w-4 h-4" />
                    </button>
                  </div>
                  <div class="p-4 flex items-center justify-center bg-black/30 max-h-[70vh] overflow-auto">
                    <img
                      src={img().src}
                      alt={img().caption}
                      referrerpolicy="no-referrer"
                      class="max-w-full max-h-[60vh] rounded-lg"
                    />
                  </div>
                </div>
              </div>
            </Portal>
          );
        }}
      </Show>
    </div>
  );
};
