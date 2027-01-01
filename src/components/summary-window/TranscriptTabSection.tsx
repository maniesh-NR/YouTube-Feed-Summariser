import { createEffect, createMemo, createSignal, type Component, type Setter } from 'solid-js';
import {
  computeTranscriptStats,
  formatMathSymbolsInText,
  formatSecondsToTimestamp,
  getTranscriptSpeedRate,
  setTranscriptSpeedRate,
  isSponsorOrPromoLine,
  parseJumpTimecodeInput,
  parseTranscriptCues,
  resolveTranscriptPlaybackCue,
  type ResponseRatingRecord
} from '../../utils/userscript-helpers';
import type { ActiveSeekState } from '../SimulatorTypes';
import { ResponseRatingBar } from '../ResponseRatingBar';
import { TranscriptCueRow, type TranscriptMatchSpan } from './TranscriptCueRow';
import { TranscriptToolbar } from './TranscriptToolbar';
import {
  persistCompactDensityPref,
  persistHideSponsorsPref,
  triggerSubtitleDownload,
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
  onRateResponse: (
    videoId: string,
    targetType: 'summary' | 'transcript' | 'followup',
    rating: 'up' | 'down',
    targetId: string,
    note?: string
  ) => void;
  onShowToast: (msg: string, targetVideoId?: string | null) => void;
}

export const TranscriptTabSection: Component<TranscriptTabSectionProps> = (props) => {
  const hideSponsors = useHideSponsorsPref();
  const compactDensity = useCompactDensityPref();
  const [transcriptSpeed, setTranscriptSpeed] = createSignal(getTranscriptSpeedRate());
  const [jumpInput, setJumpInput] = createSignal('');
  const [flashLineIdx, setFlashLineIdx] = createSignal<number | null>(null);
  const [copiedLineIdx, setCopiedLineIdx] = createSignal<number | null>(null);
  const [manualScrollPaused, setManualScrollPaused] = createSignal(false);

  const handleSelectPlaybackSpeed = (speed: number) => {
    setTranscriptSpeedRate(speed);
    setTranscriptSpeed(speed);
    try {
      const video = document.querySelector('video');
      if (video && typeof video.playbackRate === 'number') {
        video.playbackRate = speed;
      }
    } catch (_) {}
    props.onShowToast(`Playback speed: ${speed}x`);
  };
  let linesContainerRef: HTMLDivElement | undefined;
  let flashTimer: ReturnType<typeof setTimeout> | null = null;
  let copiedCueTimer: ReturnType<typeof setTimeout> | null = null;
  let lastAutoScrolledSig = '';
  let lastAutoScrollAt = 0;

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
      (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') &&
      props.activeTtsLine !== null;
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
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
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
    if (Date.now() - lastAutoScrollAt < 350) return;
    if (isFollowAlongActive() && activeHighlightedLineIdx() !== null) {
      setManualScrollPaused(true);
    }
  };

  const handleSyncToActiveCue = () => {
    setManualScrollPaused(false);
    if (!props.followAlong) {
      props.onToggleFollowAlong();
    }
    const lineIdx = activeHighlightedLineIdx();
    if (lineIdx !== null) {
      queueMicrotask(() => scrollToActiveCueElement(lineIdx, true));
    }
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
    const tsStr = formatSecondsToTimestamp(sec);
    props.onSeekTimestamp(tsStr, sec);
    if (linesContainerRef) {
      const cueEls = Array.from(linesContainerRef.querySelectorAll<HTMLElement>('[data-start-sec]'));
      let bestEl: HTMLElement | null = null;
      let bestSec = -1;
      for (const el of cueEls) {
        const startSec = Number(el.getAttribute('data-start-sec'));
        if (!Number.isFinite(startSec)) continue;
        if (startSec <= sec && startSec >= bestSec) {
          bestSec = startSec;
          bestEl = el;
        }
      }
      if (!bestEl && cueEls.length > 0) bestEl = cueEls[0];
      if (bestEl) {
        const idxAttr = Number(bestEl.getAttribute('data-line-idx'));
        if (Number.isFinite(idxAttr)) {
          setFlashLineIdx(idxAttr);
          if (flashTimer) clearTimeout(flashTimer);
          flashTimer = setTimeout(() => setFlashLineIdx(null), 1600);
        }
        const reduced =
          typeof window !== 'undefined' &&
          window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
        bestEl.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
      }
    }
  };

  return (
    <div class="space-y-3">
      {(() => {
        const query = props.transcriptSearchQuery.trim();
        const hidePromos = hideSponsors();
        const isCompactDensity = compactDensity();
        const rawLines = formatMathSymbolsInText(props.activeTranscriptText).split('\n');
        const sponsorLineFlags = rawLines.map((line) => {
          const trimmed = line.trim();
          return Boolean(trimmed) && !trimmed.startsWith('#') && isSponsorOrPromoLine(trimmed);
        });
        const sponsorCount = sponsorLineFlags.filter(Boolean).length;

        const indexedLines = rawLines
          .map((text, idx) => ({ text, idx, isSponsor: sponsorLineFlags[idx] }))
          .filter((item) => !(hidePromos && item.isSponsor));

        const matches: TranscriptMatchSpan[] = [];
        if (query) {
          const qLower = query.toLowerCase();
          indexedLines.forEach(({ text: line, idx: lineIdx }) => {
            const lineLower = line.toLowerCase();
            let pos = lineLower.indexOf(qLower);
            while (pos !== -1) {
              matches.push({ lineIdx, start: pos, end: pos + qLower.length });
              pos = lineLower.indexOf(qLower, pos + 1);
            }
          });
        }

        const totalMatches = matches.length;
        const curActive = totalMatches > 0 ? props.activeMatchIndex % totalMatches : -1;
        const jumpMatch = (delta: number) => {
          if (totalMatches === 0) return;
          props.onSetActiveMatchIndex((curActive + delta + totalMatches) % totalMatches);
        };

        const displayedLines =
          props.transcriptFilterOnly && query
            ? indexedLines.filter((item) => item.text.toLowerCase().includes(query.toLowerCase()))
            : indexedLines;

        const getActiveSourceText = () =>
          (props.transcriptFilterOnly && query) || hidePromos
            ? displayedLines.map((l) => l.text).join('\n')
            : props.activeTranscriptText;

        const transcriptStats = computeTranscriptStats(getActiveSourceText());

        return (
          <>
            <TranscriptToolbar
              query={query}
              transcriptSearchQuery={props.transcriptSearchQuery}
              totalMatches={totalMatches}
              curActive={curActive}
              statsLabel={transcriptStats.label}
              jumpInput={jumpInput}
              onChangeJumpInput={setJumpInput}
              onJumpToTimecode={handleJumpToTimecode}
              transcriptFilterOnly={props.transcriptFilterOnly}
              hidePromos={hidePromos}
              sponsorCount={sponsorCount}
              compactDensity={isCompactDensity}
              followAlong={isFollowAlongActive()}
              showSyncCue={activeHighlightedLineIdx() !== null && !isFollowAlongActive()}
              pausedByScroll={manualScrollPaused()}
              activeCueTs={activeCueTs()}
              simPlaybackPlaying={props.simPlaybackPlaying}
              hasPlaybackToggle={Boolean(props.onToggleSimPlayback)}
              playbackSpeed={transcriptSpeed()}
              onSelectPlaybackSpeed={handleSelectPlaybackSpeed}
              onChangeTranscriptSearch={props.onChangeTranscriptSearch}
              onSetActiveMatchIndex={props.onSetActiveMatchIndex}
              onJumpMatch={jumpMatch}
              onChangeTranscriptFilterOnly={props.onChangeTranscriptFilterOnly}
              onToggleHideSponsors={() => {
                const next = !hidePromos;
                persistHideSponsorsPref(next);
                props.onSetActiveMatchIndex(0);
                props.onShowToast(
                  next
                    ? sponsorCount > 0
                      ? `Hid ${sponsorCount} sponsor/promo line${sponsorCount === 1 ? '' : 's'}`
                      : 'Auto-hide sponsors & promos enabled'
                    : 'Showing all transcript lines'
                );
              }}
              onToggleCompactDensity={() => {
                const next = !isCompactDensity;
                persistCompactDensityPref(next);
                props.onShowToast(
                  next ? 'Transcript spacing: Compact' : 'Transcript spacing: Comfortable'
                );
              }}
              onToggleSimPlayback={props.onToggleSimPlayback}
              onToggleFollowAlong={() => {
                if (manualScrollPaused()) {
                  handleSyncToActiveCue();
                } else {
                  props.onToggleFollowAlong();
                }
              }}
              onSyncToActiveCue={handleSyncToActiveCue}
              onCopyTranscript={async () => {
                const textToCopy = getActiveSourceText();
                try {
                  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(textToCopy);
                  }
                } catch {}
                props.onShowToast('Transcript copied to clipboard');
              }}
              onExportSrt={() =>
                triggerSubtitleDownload('srt', getActiveSourceText(), props.videoTitle, props.videoId, props.onShowToast)
              }
              onExportVtt={() =>
                triggerSubtitleDownload('vtt', getActiveSourceText(), props.videoTitle, props.videoId, props.onShowToast)
              }
            />

            <div
              ref={linesContainerRef}
              onScroll={handleContainerScroll}
              data-density={isCompactDensity ? 'compact' : 'comfortable'}
              class={`bg-[var(--md-sys-color-surface-container)] rounded-2xl border border-[var(--md-sys-color-outline-variant)] font-mono text-xs text-[var(--md-sys-color-on-surface)] max-h-96 overflow-y-auto yt-transcript-lines-container ${
                isCompactDensity ? 'yt-transcript-compact p-2.5 space-y-0.5' : 'p-4 space-y-2'
              }`}
            >
              {hidePromos && sponsorCount > 0 && displayedLines.length > 0 && (
                <div
                  data-testid="transcript-sponsor-banner"
                  class="yt-transcript-sponsor-banner flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] font-sans text-[11px] text-[var(--md-sys-color-on-surface-variant)]"
                >
                  <span>
                    {sponsorCount} sponsor/promo line{sponsorCount === 1 ? '' : 's'} hidden automatically
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      persistHideSponsorsPref(false);
                      props.onSetActiveMatchIndex(0);
                      props.onShowToast('Showing all transcript lines');
                    }}
                    class="text-[var(--md-sys-color-primary)] font-medium hover:underline cursor-pointer"
                  >
                    Show all
                  </button>
                </div>
              )}
              {displayedLines.length === 0 ? (
                <div class="text-[var(--md-sys-color-on-surface-variant)] italic py-4 text-center font-sans">
                  {query
                    ? `No transcript lines match “${query}”`
                    : hidePromos && sponsorCount > 0
                    ? `All ${sponsorCount} line${sponsorCount === 1 ? '' : 's'} hidden by sponsor/promo filter`
                    : 'No transcript lines available'}
                </div>
              ) : (
                displayedLines.map(({ text: line, idx: originalIdx }) => {
                  const isTtsSpeaking =
                    (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') &&
                    props.activeTtsLine === originalIdx;
                  const isSeekTarget = activePlaybackLineIdx() === originalIdx;
                  const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/.exec(line.trim());
                  let cueSec = 0;
                  let tsStr = '';
                  if (tsMatch) {
                    tsStr = tsMatch[0];
                    const parts = tsStr.slice(1, -1).split(':').map(Number);
                    cueSec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
                  }
                  return (
                    <TranscriptCueRow
                      line={line}
                      originalIdx={originalIdx}
                      tsStr={tsStr}
                      cueSec={cueSec}
                      isTtsSpeaking={isTtsSpeaking}
                      isSeekTarget={isSeekTarget}
                      simPlaybackPlaying={props.simPlaybackPlaying}
                      isFlashed={flashLineIdx() === originalIdx}
                      followAlong={isFollowAlongActive()}
                      compactDensity={isCompactDensity}
                      copied={copiedLineIdx() === originalIdx}
                      activeSeekSec={props.activeSeek?.seconds ?? null}
                      query={query}
                      matches={matches}
                      curActiveMatchIdx={curActive}
                      onSeekTimestamp={props.onSeekTimestamp}
                      onCopyCueLine={copyCueLine}
                    />
                  );
                })
              )}
            </div>
          </>
        );
      })()}

      <ResponseRatingBar
        videoId={props.videoId}
        targetType="transcript"
        targetId="main"
        label="Rate this transcript"
        compact={props.isCompact}
        responseRatings={props.responseRatings}
        openRatingNoteKey={props.openRatingNoteKey}
        setOpenRatingNoteKey={props.setOpenRatingNoteKey}
        onRateResponse={props.onRateResponse}
        onShowToast={props.onShowToast}
      />
    </div>
  );
};
