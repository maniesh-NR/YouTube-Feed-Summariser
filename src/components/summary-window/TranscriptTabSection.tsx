import { type Component } from 'solid-js';
import {
  buildFilteredTranscriptCopyText,
  computeTranscriptStats,
  formatMathSymbolsInText,
  isSponsorOrPromoLine,
  splitTextByHighlightTokens
} from '../../utils/userscript-helpers';
import { ResponseRatingBar } from '../ResponseRatingBar';
import { TranscriptCueRow, type TranscriptMatchSpan } from './TranscriptCueRow';
import { TranscriptProgressBar } from './TranscriptProgressBar';
import { TranscriptToolbar } from './TranscriptToolbar';
import { persistHideSponsorsPref, triggerSubtitleDownload } from './transcript-prefs';
import {
  useTranscriptTabController,
  type TranscriptTabSectionProps
} from './useTranscriptTabController';

export type { TranscriptTabSectionProps };

export const TranscriptTabSection: Component<TranscriptTabSectionProps> = (props) => {
  const ctrl = useTranscriptTabController(props);

  return (
    <div class="space-y-3" tabindex={-1} onKeyDown={ctrl.handleTranscriptKeyDown}>
      {(() => {
        const query = props.transcriptSearchQuery.trim();
        const hidePromos = ctrl.hideSponsors();
        const isCompactDensity = ctrl.compactDensity();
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
          indexedLines.forEach(({ text: line, idx: lineIdx }) => {
            let offset = 0;
            for (const seg of splitTextByHighlightTokens(line, query)) {
              if (seg.match) {
                matches.push({ lineIdx, start: offset, end: offset + seg.text.length });
              }
              offset += seg.text.length;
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
            ? indexedLines.filter((item) => splitTextByHighlightTokens(item.text, query).some((seg) => seg.match))
            : indexedLines;

        const getActiveSourceText = () =>
          (props.transcriptFilterOnly && query) || hidePromos
            ? displayedLines.map((l) => l.text).join('\n')
            : props.activeTranscriptText;

        const transcriptStats = computeTranscriptStats(getActiveSourceText());
        const filteredCopy = buildFilteredTranscriptCopyText(props.activeTranscriptText, query, {
          filterOnly: props.transcriptFilterOnly,
          hidePromos
        });

        return (
          <>
            <TranscriptToolbar
              query={query}
              transcriptSearchQuery={props.transcriptSearchQuery}
              totalMatches={totalMatches}
              curActive={curActive}
              statsLabel={transcriptStats.label}
              jumpInput={ctrl.jumpInput}
              onChangeJumpInput={ctrl.setJumpInput}
              onJumpToTimecode={ctrl.handleJumpToTimecode}
              transcriptFilterOnly={props.transcriptFilterOnly}
              hidePromos={hidePromos}
              sponsorCount={sponsorCount}
              compactDensity={isCompactDensity}
              fontSize={ctrl.fontSize()}
              fontSizeChanging={ctrl.fontPulse().active}
              fontSizeDir={ctrl.fontPulse().dir}
              onStepFontSize={ctrl.handleStepFontSize}
              followAlong={ctrl.isFollowAlongActive()}
              showSyncCue={ctrl.activeHighlightedLineIdx() !== null && !ctrl.isFollowAlongActive()}
              pausedByScroll={ctrl.manualScrollPaused()}
              activeCueTs={ctrl.activeCueTs()}
              simPlaybackPlaying={props.simPlaybackPlaying}
              hasPlaybackToggle={Boolean(props.onToggleSimPlayback)}
              playbackSpeed={ctrl.transcriptSpeed()}
              onSelectPlaybackSpeed={ctrl.handleSelectPlaybackSpeed}
              onChangeTranscriptSearch={props.onChangeTranscriptSearch}
              onSetActiveMatchIndex={props.onSetActiveMatchIndex}
              onJumpMatch={jumpMatch}
              onChangeTranscriptFilterOnly={props.onChangeTranscriptFilterOnly}
              onToggleHideSponsors={() => ctrl.handleToggleHideSponsors(!hidePromos, sponsorCount)}
              onToggleCompactDensity={() => ctrl.handleToggleCompactDensity(!isCompactDensity)}
              onToggleSimPlayback={props.onToggleSimPlayback}
              onToggleFollowAlong={() =>
                ctrl.manualScrollPaused() ? ctrl.handleSyncToActiveCue() : props.onToggleFollowAlong()
              }
              onSyncToActiveCue={ctrl.handleSyncToActiveCue}
              hasFilteredCopy={Boolean(query || hidePromos)}
              filteredLineCount={filteredCopy.lineCount}
              onCopyTranscript={async () => {
                const textToCopy = getActiveSourceText();
                try {
                  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(textToCopy);
                  }
                } catch {}
                props.onShowToast('Transcript copied to clipboard');
              }}
              onCopyFilteredTranscript={async () => {
                if (!filteredCopy.lineCount) {
                  props.onShowToast('No filtered transcript lines to copy');
                  return;
                }
                try {
                  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                    await navigator.clipboard.writeText(filteredCopy.text);
                  }
                } catch {}
                props.onShowToast(
                  `Copied ${filteredCopy.lineCount} filtered transcript line${filteredCopy.lineCount === 1 ? '' : 's'}`
                );
              }}
              onExportSrt={() => triggerSubtitleDownload('srt', getActiveSourceText(), props.videoTitle, props.videoId, props.onShowToast)}
              onExportVtt={() => triggerSubtitleDownload('vtt', getActiveSourceText(), props.videoTitle, props.videoId, props.onShowToast)}
            />
            <TranscriptProgressBar
              progress={ctrl.readingProgress()}
              cues={ctrl.parsedPlaybackCues()}
              scrollHeight={ctrl.scrollMetrics().scrollHeight}
              clientHeight={ctrl.scrollMetrics().clientHeight}
              onScrub={ctrl.handleScrubProgress}
            />
            <div
              ref={ctrl.setLinesContainerRef}
              onScroll={ctrl.handleContainerScroll}
              data-density={isCompactDensity ? 'compact' : 'comfortable'}
              data-font-size={String(ctrl.fontSize())}
              data-changing={ctrl.fontPulse().active ? 'true' : 'false'}
              class={`bg-[var(--md-sys-color-surface-container)] rounded-2xl border border-[var(--md-sys-color-outline-variant)] font-mono ${ctrl.fontSizeClass()} text-[var(--md-sys-color-on-surface)] max-h-96 overflow-y-auto yt-transcript-lines-container ${
                ctrl.fontPulse().active ? 'yt-tx-fs-changing ' : ''
              }${isCompactDensity ? 'yt-transcript-compact p-2.5 space-y-0.5' : 'p-4 space-y-2'}`}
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
                  const isSeekTarget = ctrl.activePlaybackLineIdx() === originalIdx;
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
                      isFlashed={ctrl.flashLineIdx() === originalIdx}
                      followAlong={ctrl.isFollowAlongActive()}
                      compactDensity={isCompactDensity}
                      copied={ctrl.copiedLineIdx() === originalIdx}
                      activeSeekSec={props.activeSeek?.seconds ?? null}
                      query={query}
                      matches={matches}
                      curActiveMatchIdx={curActive}
                      onSeekTimestamp={props.onSeekTimestamp}
                      onCopyCueLine={ctrl.copyCueLine}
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
