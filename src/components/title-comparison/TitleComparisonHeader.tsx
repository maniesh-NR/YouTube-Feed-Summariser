import { For, type Component } from 'solid-js';
import { ChevronLeft, ChevronRight, Scale, X } from 'lucide-solid';
import type { MockVideo } from '../SimulatorTypes';

export interface TitleComparisonHeaderProps {
  visibleVideos: MockVideo[];
  activeIndex: number;
  activeVideoId: string;
  onStepVideo: (delta: number) => void;
  onSelectVideoId: (videoId: string) => void;
  onClose: () => void;
  closeBtnRef: (el: HTMLButtonElement) => void;
}

export const TitleComparisonHeader: Component<TitleComparisonHeaderProps> = (props) => (
  <div class="px-5 py-4 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
    <div class="flex items-center gap-3 min-w-0">
      <div class="w-9 h-9 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0">
        <Scale class="w-4 h-4" />
      </div>
      <div class="min-w-0">
        <h2 id="title-comparison-heading" class="text-base font-display font-semibold truncate">
          DeArrow &amp; AI Title Comparison Lab
        </h2>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate">
          Side-by-side rewrite analysis, clickbait signals, and active auto-title rule trace
        </p>
      </div>
    </div>

    <div class="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto sm:self-auto">
      <div class="inline-flex items-center gap-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] p-0.5 flex-shrink-0">
        <button
          type="button"
          data-testid="title-comparison-prev"
          onClick={() => props.onStepVideo(-1)}
          disabled={props.visibleVideos.length <= 1}
          aria-label="Previous video"
          title="Previous video (ArrowLeft)"
          class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronLeft class="w-3.5 h-3.5" />
        </button>
        <span
          data-testid="title-comparison-position"
          class="px-1.5 text-[11px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap"
        >
          {props.visibleVideos.length > 0
            ? `${props.activeIndex + 1} / ${props.visibleVideos.length}`
            : '0 / 0'}
        </span>
        <button
          type="button"
          data-testid="title-comparison-next"
          onClick={() => props.onStepVideo(1)}
          disabled={props.visibleVideos.length <= 1}
          aria-label="Next video"
          title="Next video (ArrowRight)"
          class="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
        >
          <ChevronRight class="w-3.5 h-3.5" />
        </button>
      </div>
      <label for="title-compare-video-select" class="sr-only">
        Select video to compare
      </label>
      <select
        id="title-compare-video-select"
        data-testid="title-comparison-video-select"
        value={props.activeVideoId}
        disabled={props.visibleVideos.length === 0}
        onChange={(e) => props.onSelectVideoId(e.currentTarget.value)}
        class="m3-select flex-1 sm:flex-none sm:w-[250px] min-w-0 truncate bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-3 py-1.5 text-xs font-medium focus:outline-none focus:border-[var(--md-sys-color-primary)] cursor-pointer disabled:opacity-50"
      >
        <For each={props.visibleVideos}>
          {(v) => (
            <option value={v.id}>
              {v.channel} — {v.id === 'D_dearrow_format_copy' ? 'DeArrow Copy' : v.badge}
            </option>
          )}
        </For>
      </select>
      <button
        ref={props.closeBtnRef}
        type="button"
        data-testid="title-comparison-close"
        onClick={() => props.onClose()}
        aria-label="Close title comparison dialog"
        class="p-2 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] transition-colors cursor-pointer flex-shrink-0"
      >
        <X class="w-4 h-4" />
      </button>
    </div>
  </div>
);
