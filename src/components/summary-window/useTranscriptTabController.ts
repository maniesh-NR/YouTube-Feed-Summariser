import { createEffect, createMemo, createSignal, type Setter } from 'solid-js';
import {
  computeTranscriptReadingProgress,
  DEFAULT_TRANSCRIPT_FONT_SIZE,
  formatMathSymbolsInText,
  formatSecondsToTimestamp,
  getTranscriptFontSize,
  getTranscriptSpeedRate,
  parseJumpTimecodeInput,
  parseTranscriptCues,
  resolveTranscriptFontShortcutAction,
  resolveTranscriptPlaybackCue,
  setTranscriptFontSize,
  setTranscriptSpeedRate,
  stepTranscriptFontSize,
  type ResponseRatingRecord,
  type TranscriptProgressScrubTarget
} from '../../utils/userscript-helpers';
import type { ActiveSeekState } from '../SimulatorTypes';
import {
  persistCompactDensityPref,
  persistHideSponsorsPref,
  useCompactDensityPref,
  useHideSponsorsPref
} from './transcript-prefs';

export interface TranscriptTabSectionProps {
  videoId: string;
  videoTitle: string;
  isCompact: boolean;
  activeTranscriptText: string;
  transcriptSearchQuery: string;
  transcriptFilterOnly: boolean;
  activeMatchIndex: number;
  followAlong: boolean;
  activeSeek: ActiveSeekState | null;
  simPlaybackPlaying?: boolean;
  ttsStatus: 'idle' | 'playing' | 'paused';
  activeTtsLine: number | null;
  responseRatings: Record<string, ResponseRatingRecord>;
  openRatingNoteKey: string | null;
  setOpenRatingNoteKey: Setter<string | null>;
  onChangeTranscriptSearch: (q: string) => void;
  onChangeTranscriptFilterOnly: (checked: boolean) => void;
  onSetActiveMatchIndex: (idx: number) => void;
  onToggleFollowAlong: () => void;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
  onToggleSimPlayback?: () => void;
  onRateResponse: (videoId: string, targetType: 'summary' | 'transcript' | 'followup', rating: 'up' | 'down', targetId: string, note?: string) => void;
  onShowToast: (msg: string, targetVideoId?: string | null) => void;
}

export function useTranscriptTabController(props: TranscriptTabSectionProps) {
  const hideSponsors = useHideSponsorsPref();
  const compactDensity = useCompactDensityPref();
  const [transcriptSpeed, setTranscriptSpeed] = createSignal(getTranscriptSpeedRate());
  const [fontSize, setFontSize] = createSignal(getTranscriptFontSize());
  const [fontPulse, setFontPulse] = createSignal<{ active: boolean; dir: 'dec' | 'inc' | null }>({
    active: false,
    dir: null
  });
  const [jumpInput, setJumpInput] = createSignal('');
  const [flashLineIdx, setFlashLineIdx] = createSignal<number | null>(null);
  const [copiedLineIdx, setCopiedLineIdx] = createSignal<number | null>(null);
  const [manualScrollPaused, setManualScrollPaused] = createSignal(false);
  const [scrollMetrics, setScrollMetrics] = createSignal({ scrollTop: 0, scrollHeight: 0, clientHeight: 0 });

  let fontPulseTimer: ReturnType<typeof setTimeout> | null = null;
  let linesContainerRef: HTMLDivElement | undefined;
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  let copiedCueTimer: ReturnType<typeof setTimeout> | null = null;
  let lastAutoScrolledSig = '';
  let lastAutoScrollAt = 0;

  const setLinesContainerRef = (el: HTMLDivElement) => {
    linesContainerRef = el;
  };

  const applyFontSize = (nextRaw: number, dir: 'dec' | 'inc') => {
    const next = setTranscriptFontSize(nextRaw);
    setFontSize(next);
    setFontPulse({ active: true, dir });
    if (fontPulseTimer) clearTimeout(fontPulseTimer);
    fontPulseTimer = setTimeout(() => setFontPulse({ active: false, dir: null }), 260);
    props.onShowToast(`Transcript font size: ${next}px`);
  };

  const handleStepFontSize = (delta: number) =>
    applyFontSize(stepTranscriptFontSize(fontSize(), delta), delta < 0 ? 'dec' : 'inc');

  const handleTranscriptKeyDown = (e: KeyboardEvent) => {
    const action = resolveTranscriptFontShortcutAction(e);
    if (!action) return;
    e.preventDefault();
    if (action === 'dec') handleStepFontSize(-1);
    else if (action === 'inc') handleStepFontSize(1);
    else applyFontSize(DEFAULT_TRANSCRIPT_FONT_SIZE, fontSize() > DEFAULT_TRANSCRIPT_FONT_SIZE ? 'dec' : 'inc');
  };

  const fontSizeClass = () => {
    const size = fontSize();
    if (size === 11) return 'text-[11px] yt-tx-fs-11';
    if (size === 13) return 'text-[13px] yt-tx-fs-13';
    if (size === 14) return 'text-sm yt-tx-fs-14';
    if (size === 16) return 'text-base yt-tx-fs-16';
    return 'text-xs yt-tx-fs-12';
  };

  const handleSelectPlaybackSpeed = (speed: number) => {
    setTranscriptSpeedRate(speed);
    setTranscriptSpeed(speed);
    try {
      const video = document.querySelector('video');
      if (video && typeof video.playbackRate === 'number') video.playbackRate = speed;
    } catch (_) {}
    props.onShowToast(`Playback speed: ${speed}x`);
  };

  const parsedPlaybackCues = createMemo(() =>
    parseTranscriptCues(formatMathSymbolsInText(props.activeTranscriptText), { skipSilence: false }).cues
  );

  const activePlaybackLineIdx = createMemo<number | null>(() => {
    const seek = props.activeSeek;
    if (!seek) return null;
    const resolved = resolveTranscriptPlaybackCue(parsedPlaybackCues(), seek.seconds);
    return resolved.cue ? resolved.cue.lineIndex : null;
  });

  const activeHighlightedLineIdx = createMemo<number | null>(() => {
    const ttsActive =
      (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') && props.activeTtsLine !== null;
    if (ttsActive) return props.activeTtsLine;
    return activePlaybackLineIdx();
  });

  const activeCueTs = createMemo<string>(() => {
    const lineIdx = activeHighlightedLineIdx();
    if (lineIdx === null) return '';
    const match = parsedPlaybackCues().find((c) => c.lineIndex === lineIdx);
    if (match?.tsStr) return match.tsStr;
    if (props.activeSeek) return `[${formatSecondsToTimestamp(props.activeSeek.seconds)}]`;
    return '';
  });

  const isFollowAlongActive = () => props.followAlong && !manualScrollPaused();

  const scrollToActiveCueElement = (lineIdx: number, flashCue = false) => {
    if (!linesContainerRef) return;
    const el = linesContainerRef.querySelector<HTMLElement>(`[data-line-idx="${lineIdx}"]`);
    if (!el || typeof el.scrollIntoView !== 'function') return;
    lastAutoScrollAt = Date.now();
    const reduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    try {
      el.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: flashCue ? 'center' : 'nearest' });
    } catch {}
    if (flashCue) {
      setFlashLineIdx(lineIdx);
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => setFlashLineIdx(null), 1200);
    }
  };

  createEffect(() => {
    const lineIdx = activeHighlightedLineIdx();
    const follow = isFollowAlongActive();
    const seekUpdated = props.activeSeek?.updatedAt ?? 0;
    if (lineIdx === null || !follow) {
      lastAutoScrolledSig = '';
      return;
    }
    const sig = `${lineIdx}|${seekUpdated}`;
    if (sig === lastAutoScrolledSig) return;
    lastAutoScrolledSig = sig;
    queueMicrotask(() => scrollToActiveCueElement(lineIdx, false));
  });

  const handleContainerScroll = () => {
    if (linesContainerRef) {
      setScrollMetrics({
        scrollTop: linesContainerRef.scrollTop,
        scrollHeight: linesContainerRef.scrollHeight,
        clientHeight: linesContainerRef.clientHeight
      });
    }
    if (Date.now() - lastAutoScrollAt < 350) return;
    if (isFollowAlongActive() && activeHighlightedLineIdx() !== null) setManualScrollPaused(true);
  };

  const readingProgress = createMemo(() => {
    const cues = parsedPlaybackCues();
    const activeLine = activeHighlightedLineIdx();
    const activeCueIndex = activeLine === null ? -1 : cues.findIndex((c) => c.lineIndex === activeLine);
    return computeTranscriptReadingProgress({ ...scrollMetrics(), activeCueIndex, totalCues: cues.length });
  });

  const handleScrubProgress = (target: TranscriptProgressScrubTarget) => {
    if (linesContainerRef) {
      linesContainerRef.scrollTop = target.scrollTop;
      setScrollMetrics({
        scrollTop: target.scrollTop,
        scrollHeight: linesContainerRef.scrollHeight,
        clientHeight: linesContainerRef.clientHeight
      });
    }
    if (target.cue) {
      if (target.cue.tsStr) props.onSeekTimestamp(target.cue.tsStr, target.cue.startSec);
      const cueEl = linesContainerRef?.querySelector<HTMLElement>(`[data-line-idx="${target.cue.lineIndex}"]`);
      if (cueEl) {
        const reduced =
          typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        try {
          cueEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
        } catch {}
        setFlashLineIdx(target.cue.lineIndex);
        if (flashTimer) clearTimeout(flashTimer);
        flashTimer = setTimeout(() => setFlashLineIdx(null), 1200);
      }
    }
  };

  const handleSyncToActiveCue = () => {
    setManualScrollPaused(false);
    if (!props.followAlong) props.onToggleFollowAlong();
    const lineIdx = activeHighlightedLineIdx();
    if (lineIdx !== null) queueMicrotask(() => scrollToActiveCueElement(lineIdx, true));
    props.onShowToast('Synced to active cue');
  };

  const copyCueLine = async (lineIdx: number, cueText: string) => {
    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(cueText);
      }
    } catch {}
    setCopiedLineIdx(lineIdx);
    if (copiedCueTimer) clearTimeout(copiedCueTimer);
    copiedCueTimer = setTimeout(() => setCopiedLineIdx(null), 1400);
    props.onShowToast('Cue copied to clipboard');
  };

  const handleJumpToTimecode = (e: Event) => {
    e.preventDefault();
    const sec = parseJumpTimecodeInput(jumpInput());
    if (sec === null) {
      props.onShowToast('Enter a valid timecode (e.g. 1:20, 1:05:30, or 90)');
      return;
    }
    props.onSeekTimestamp(formatSecondsToTimestamp(sec), sec);
    if (!linesContainerRef) return;
    const cueEls = Array.from(linesContainerRef.querySelectorAll<HTMLElement>('[data-start-sec]'));
    let bestEl: HTMLElement | null = null;
    let bestSec = -1;
    for (const el of cueEls) {
      const startSec = Number(el.getAttribute('data-start-sec'));
      if (Number.isFinite(startSec) && startSec <= sec && startSec >= bestSec) {
        bestSec = startSec;
        bestEl = el;
      }
    }
    if (!bestEl && cueEls.length > 0) bestEl = cueEls[0];
    if (!bestEl) return;
    const idxAttr = Number(bestEl.getAttribute('data-line-idx'));
    if (Number.isFinite(idxAttr)) {
      setFlashLineIdx(idxAttr);
      if (flashTimer) clearTimeout(flashTimer);
      flashTimer = setTimeout(() => setFlashLineIdx(null), 1600);
    }
    const reduced =
      typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    bestEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  };

  const handleToggleHideSponsors = (next: boolean, sponsorCount: number) => {
    persistHideSponsorsPref(next);
    props.onSetActiveMatchIndex(0);
    props.onShowToast(
      next
        ? sponsorCount > 0
          ? `Hid ${sponsorCount} sponsor/promo line${sponsorCount === 1 ? '' : 's'}`
          : 'Auto-hide sponsors & promos enabled'
        : 'Showing all transcript lines'
    );
  };

  const handleToggleCompactDensity = (next: boolean) => {
    persistCompactDensityPref(next);
    props.onShowToast(next ? 'Transcript spacing: Compact' : 'Transcript spacing: Comfortable');
  };

  return {
    hideSponsors,
    compactDensity,
    transcriptSpeed,
    fontSize,
    fontPulse,
    jumpInput,
    setJumpInput,
    flashLineIdx,
    copiedLineIdx,
    manualScrollPaused,
    scrollMetrics,
    setLinesContainerRef,
    handleStepFontSize,
    handleTranscriptKeyDown,
    fontSizeClass,
    handleSelectPlaybackSpeed,
    parsedPlaybackCues,
    activePlaybackLineIdx,
    activeHighlightedLineIdx,
    activeCueTs,
    isFollowAlongActive,
    handleContainerScroll,
    readingProgress,
    handleScrubProgress,
    handleSyncToActiveCue,
    copyCueLine,
    handleJumpToTimecode,
    handleToggleHideSponsors,
    handleToggleCompactDensity
  };
}
