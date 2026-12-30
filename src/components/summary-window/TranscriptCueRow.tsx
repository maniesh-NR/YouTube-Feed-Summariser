import { type Component, type JSX } from 'solid-js';
import { Copy, Play, Volume2 } from 'lucide-solid';
import { TimestampText } from '../TimestampText';

export interface TranscriptMatchSpan {
  lineIdx: number;
  start: number;
  end: number;
}

export interface TranscriptCueRowProps {
  line: string;
  originalIdx: number;
  tsStr: string;
  cueSec: number;
  isTtsSpeaking: boolean;
  isSeekTarget: boolean;
  simPlaybackPlaying?: boolean;
  isFlashed: boolean;
  followAlong: boolean;
  compactDensity: boolean;
  copied: boolean;
  activeSeekSec: number | null;
  query: string;
  matches: TranscriptMatchSpan[];
  curActiveMatchIdx: number;
  onSeekTimestamp: (tsStr: string, seconds: number) => void;
  onCopyCueLine: (lineIdx: number, cueText: string) => void;
}

export const TranscriptCueRow: Component<TranscriptCueRowProps> = (props) => {
  const isHighlighted = () => props.isTtsSpeaking || props.isSeekTarget;

  const rowClass = () => {
    const densityPad = props.compactDensity
      ? 'py-0.5 px-2 leading-snug rounded-lg'
      : 'py-1.5 px-2.5 leading-relaxed rounded-xl';
    let tone = 'border-transparent hover:bg-[var(--md-sys-color-surface-container-high)]/60';
    if (isHighlighted()) {
      tone = `${props.isSeekTarget ? 'yt-transcript-line-playing ' : ''}yt-transcript-line-speaking bg-[var(--md-sys-color-primary-container)]/50 border-[var(--md-sys-color-primary)]/50 text-[var(--md-sys-color-on-surface)] font-semibold`;
    } else if (props.isFlashed) {
      tone = 'yt-transcript-jump-flash bg-[var(--md-sys-color-primary-container)]/40 border-[var(--md-sys-color-primary)]/60';
    } else if (props.query && props.line.toLowerCase().includes(props.query.toLowerCase())) {
      tone = 'border-transparent bg-[var(--md-sys-color-surface-container-high)]/60';
    }
    return `yt-transcript-line flex items-start gap-2 transition-colors border ${densityPad} ${tone}`;
  };

  const renderHighlightedParts = (): JSX.Element[] => {
    const line = props.line;
    const qLower = props.query.toLowerCase();
    const lineLower = line.toLowerCase();
    const parts: JSX.Element[] = [];
    let lastIdx = 0;

    while (lastIdx < line.length) {
      const foundIdx = lineLower.indexOf(qLower, lastIdx);
      if (foundIdx === -1) {
        parts.push(line.slice(lastIdx));
        break;
      }
      if (foundIdx > lastIdx) {
        parts.push(line.slice(lastIdx, foundIdx));
      }
      const globalMatchIdx = props.matches.findIndex(
        (m) => m.lineIdx === props.originalIdx && m.start === foundIdx
      );
      const isActive = globalMatchIdx === props.curActiveMatchIdx;

      parts.push(
        <mark
          class={`rounded px-1 py-0.5 transition-all ${
            isActive
              ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-bold ring-2 ring-[var(--md-sys-color-primary)]/40 shadow-xs'
              : 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] font-medium'
          }`}
        >
          {line.slice(foundIdx, foundIdx + qLower.length)}
        </mark>
      );
      lastIdx = foundIdx + qLower.length;
    }

    return parts;
  };

  return (
    <div
      data-line-idx={props.originalIdx}
      data-start-sec={props.tsStr ? props.cueSec : undefined}
      data-scroll-synced={isHighlighted() ? (props.followAlong ? 'true' : 'paused') : 'false'}
      class={rowClass()}
    >
      {props.isTtsSpeaking ? (
        <span class="yt-speaking-indicator inline-flex items-center gap-1 text-[10px] font-mono text-[var(--md-sys-color-on-primary-container)] bg-[var(--md-sys-color-primary-container)] px-2 py-0.5 rounded-full border border-[var(--md-sys-color-primary)]/40 flex-shrink-0">
          <Volume2 class="w-3 h-3" />
          <span>Speaking</span>
        </span>
      ) : props.isSeekTarget ? (
        <span class="yt-playback-indicator inline-flex items-center gap-1 text-[10px] font-mono text-[var(--md-sys-color-on-primary-container)] bg-[var(--md-sys-color-primary-container)] px-2 py-0.5 rounded-full border border-[var(--md-sys-color-primary)]/40 flex-shrink-0">
          <Play class="w-2.5 h-2.5 fill-current" />
          <span>{props.simPlaybackPlaying ? 'Playing' : 'Active'}</span>
        </span>
      ) : null}

      {props.tsStr && (
        <span class="inline-flex items-center gap-1 flex-shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              props.onSeekTimestamp(props.tsStr, props.cueSec);
            }}
            class="yt-transcript-cue-jump-btn inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium text-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-primary)]/15 border border-[var(--md-sys-color-primary)]/30 transition-colors cursor-pointer flex-shrink-0"
            title={`Jump video to cue ${props.tsStr}`}
            aria-label={`Jump video to cue ${props.tsStr}`}
          >
            <Play class="w-2.5 h-2.5 fill-current" />
            <span>Jump</span>
          </button>
          <button
            type="button"
            data-testid="transcript-cue-copy-btn"
            onClick={(e) => {
              e.stopPropagation();
              props.onCopyCueLine(props.originalIdx, props.line.trim());
            }}
            class={`yt-transcript-cue-copy-btn inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-medium border transition-colors cursor-pointer flex-shrink-0 ${
              props.copied
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/50'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] border-[var(--md-sys-color-outline-variant)]'
            }`}
            title={`Copy cue ${props.tsStr} with text`}
            aria-label={`Copy cue ${props.tsStr} with text`}
          >
            <Copy class="w-2.5 h-2.5" />
            <span>{props.copied ? 'Copied' : 'Copy'}</span>
          </button>
        </span>
      )}

      <span class="flex-1">
        {props.query ? (
          renderHighlightedParts()
        ) : (
          <TimestampText
            text={props.line}
            onSeek={props.onSeekTimestamp}
            activeSeekSec={props.activeSeekSec}
            compact
          />
        )}
      </span>
    </div>
  );
};
