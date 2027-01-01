import { createMemo, createSignal, onCleanup } from 'solid-js';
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
} from '../../utils/userscript-helpers';
import type { FactCheckData } from '../SimulatorTypes';
import {
  clearChapterJumpHighlight,
  scrollToChapterSection,
  type ChapterJumpHighlightState
} from './chapter-jump';
import type { FloatingSummaryWindowProps } from './types';

export function useFloatingWindowState(
  props: FloatingSummaryWindowProps,
  getWinBodyRef: () => HTMLDivElement | undefined
) {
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

  const chapterJumpState: ChapterJumpHighlightState = { timer: null, lastEl: null };
  onCleanup(() => clearChapterJumpHighlight(chapterJumpState));

  const jumpToChapterSection = (ch: SummaryChapter) => {
    props.onSeekTimestamp(ch.tsStr, ch.startSec);
    requestAnimationFrame(() =>
      scrollToChapterSection({
        body: getWinBodyRef(),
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

  return {
    safeVideoWatchUrl,
    voiceCapability,
    isShowingTranslation,
    activeSummaryText,
    activeTranscriptText,
    contentText,
    personaPreset,
    effectiveSystemInstruction,
    lightboxImage,
    openLightbox,
    closeLightbox,
    headerTitleState,
    activeFactCheck,
    totalDurationSec,
    chapters,
    activeTtsSec,
    chunkPlan,
    activePodcastWaveformPreset,
    handleSetPodcastWaveformPreset,
    jumpToChapterSection,
    translatedTtsProgress,
    renderFormattedText
  };
}
