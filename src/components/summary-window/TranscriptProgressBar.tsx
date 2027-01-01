import { Show, createSignal, type Component } from 'solid-js';
import {
  resolveTranscriptProgressScrubTarget,
  type TranscriptProgressScrubCue,
  type TranscriptProgressScrubTarget,
  type TranscriptReadingProgress
} from '../../utils/helpers/transcript';

export interface TranscriptProgressBarProps {
  progress: TranscriptReadingProgress;
  cues?: TranscriptProgressScrubCue[];
  scrollHeight?: number;
  clientHeight?: number;
  onScrub?: (target: TranscriptProgressScrubTarget) => void;
}

export const TranscriptProgressBar: Component<TranscriptProgressBarProps> = (props) => {
  const [hoverTarget, setHoverTarget] = createSignal<TranscriptProgressScrubTarget | null>(null);
  let trackRef: HTMLDivElement | undefined;

  const sourceLabel = () =>
    props.progress.source === 'scroll'
      ? 'Scroll'
      : props.progress.source === 'playback'
      ? 'Cue'
      : 'Start';

  const computeTargetForRatio = (ratio: number) =>
    resolveTranscriptProgressScrubTarget({
      ratio,
      cues: props.cues ?? [],
      scrollHeight: props.scrollHeight ?? 0,
      clientHeight: props.clientHeight ?? 0
    });

  const getRatioFromClientX = (clientX: number): number => {
    const rect = trackRef?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    return Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
  };

  const handleTrackClick = (e: MouseEvent) => {
    if (!props.onScrub) return;
    props.onScrub(computeTargetForRatio(getRatioFromClientX(e.clientX)));
  };

  const handlePointerMove = (e: MouseEvent) => {
    setHoverTarget(computeTargetForRatio(getRatioFromClientX(e.clientX)));
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!props.onScrub) return;
    const cur = (props.progress.percent || 0) / 100;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = Math.min(1, cur + 0.05);
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = Math.max(0, cur - 0.05);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = 1;
    if (next === null) return;
    e.preventDefault();
    props.onScrub(computeTargetForRatio(next));
  };

  return (
    <div
      class="yt-transcript-progress-wrap relative flex items-center gap-2 px-1"
      data-testid="transcript-progress-wrap"
      data-progress-source={props.progress.source}
    >
      <div
        ref={trackRef}
        role="progressbar"
        tabindex={0}
        aria-label="Transcript reading progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={props.progress.percent}
        aria-valuetext={hoverTarget()?.tooltipLabel || `${sourceLabel()} ${props.progress.percent}%`}
        data-testid="transcript-progress-bar"
        title="Click or use arrow keys to scrub transcript progress"
        onClick={handleTrackClick}
        onMouseMove={handlePointerMove}
        onMouseLeave={() => setHoverTarget(null)}
        onKeyDown={handleKeyDown}
        class="yt-transcript-progress-track relative flex-1 h-2 py-0.5 rounded-full bg-transparent cursor-pointer focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] group"
      >
        <div class="w-full h-1.5 rounded-full bg-[var(--md-sys-color-surface-container-highest)] overflow-hidden">
          <div
            class="yt-transcript-progress-fill h-full rounded-full bg-[var(--md-sys-color-primary)] transition-[width] duration-150 ease-out"
            style={{ width: `${props.progress.percent}%` }}
          />
        </div>
        <Show when={hoverTarget()}>
          {(target) => (
            <div
              role="tooltip"
              data-testid="transcript-progress-tooltip"
              style={{ left: `${Math.max(10, Math.min(90, target().percent))}%` }}
              class="yt-transcript-progress-tooltip pointer-events-none absolute -top-7 -translate-x-1/2 px-2 py-0.5 rounded-md bg-[var(--md-sys-color-inverse-surface)] text-[var(--md-sys-color-inverse-on-surface)] border border-[var(--md-sys-color-outline-variant)] shadow-md text-[10px] font-mono whitespace-nowrap z-20 max-w-[240px] truncate"
            >
              {target().tooltipLabel}
            </div>
          )}
        </Show>
      </div>
      <span
        data-testid="transcript-progress-label"
        class="text-[10px] font-mono tabular-nums font-semibold text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap shrink-0"
        title="Transcript reading progress (click bar to scrub; -, +, 0 resize text)"
      >
        {sourceLabel()} {props.progress.percent}%
      </span>
    </div>
  );
};
