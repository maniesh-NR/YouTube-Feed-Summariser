import { ChevronLeft, ChevronRight } from 'lucide-solid';
import { createMemo, type Component } from 'solid-js';
import {
  computeChapterScrubberSegments,
  stepChapterIndex,
  type SummaryChapter
} from '../../utils/userscript-helpers';
import type { ActiveSeekState } from '../SimulatorTypes';

export interface ChapterScrubberBarProps {
  chapters: SummaryChapter[];
  totalDurationSec: number;
  activeSeek: ActiveSeekState | null;
  activeTtsSec?: number | null;
  isLongVideoChunked: boolean;
  chunkCount: number;
  isCompact?: boolean;
  onJumpToChapter: (ch: SummaryChapter) => void;
}

export const ChapterScrubberBar: Component<ChapterScrubberBarProps> = (props) => {
  let listRef: HTMLDivElement | undefined;

  const effectiveCurrentSec = createMemo<number | null>(() => {
    if (props.activeSeek !== null && props.activeSeek !== undefined) {
      return props.activeSeek.seconds;
    }
    if (props.activeTtsSec !== null && props.activeTtsSec !== undefined) {
      return props.activeTtsSec;
    }
    return null;
  });

  const scrubber = createMemo(() =>
    computeChapterScrubberSegments(props.chapters, props.totalDurationSec, effectiveCurrentSec())
  );

  const activeSegment = createMemo(() => {
    const idx = scrubber().activeIndex;
    return idx >= 0 ? scrubber().segments[idx] || null : null;
  });

  const jumpByDelta = (delta: number, focusChip = false) => {
    const state = scrubber();
    const nextIdx = stepChapterIndex(props.chapters, state.activeIndex, delta);
    if (nextIdx < 0) return;
    const ch = props.chapters[nextIdx];
    if (!ch) return;
    props.onJumpToChapter(ch);
    if (focusChip && listRef) {
      const targetBtn = listRef.querySelector<HTMLButtonElement>(
        `button[data-chapter-idx="${nextIdx}"]`
      );
      targetBtn?.focus();
    }
  };

  const handleChipKeyDown = (e: KeyboardEvent, idx: number) => {
    const total = props.chapters.length;
    if (total === 0) return;
    let targetIdx: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      targetIdx = stepChapterIndex(props.chapters, idx, 1);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      targetIdx = stepChapterIndex(props.chapters, idx, -1);
    } else if (e.key === 'Home') {
      targetIdx = 0;
    } else if (e.key === 'End') {
      targetIdx = total - 1;
    }
    if (targetIdx !== null && targetIdx >= 0) {
      e.preventDefault();
      const targetBtn = listRef?.querySelector<HTMLButtonElement>(
        `button[data-chapter-idx="${targetIdx}"]`
      );
      targetBtn?.focus();
    }
  };

  return (
    <section
      aria-label="Chapter scrubber and section jump"
      class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3 space-y-2.5 yt-chapter-bar"
    >
      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div class="flex flex-wrap items-center gap-1.5 min-w-0 yt-chapter-meta">
          <span class="font-semibold text-[var(--md-sys-color-on-surface)] tabular-nums">
            Chapters ({props.chapters.length})
          </span>
          {activeSegment() && (
            <span class="text-[var(--md-sys-color-primary)] font-medium truncate max-w-[260px] tabular-nums">
              &middot; {activeSegment()!.cleanTs} {activeSegment()!.title}
            </span>
          )}
          {props.isLongVideoChunked && (
            <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] font-medium tabular-nums">
              &middot; Chunked (&gt;45m &middot; {props.chunkCount} segments)
            </span>
          )}
        </div>

        <div class="flex items-center gap-1 flex-shrink-0 yt-chapter-nav-group">
          <button
            type="button"
            data-chapter-prev="true"
            onClick={() => jumpByDelta(-1)}
            aria-label="Jump to previous chapter"
            title="Jump to previous chapter"
            class="inline-flex items-center gap-0.5 px-2 py-1 min-h-[28px] rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--md-sys-color-primary)] transition-colors cursor-pointer yt-chapter-prev-btn"
          >
            <ChevronLeft class="w-3.5 h-3.5" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            data-chapter-next="true"
            onClick={() => jumpByDelta(1)}
            aria-label="Jump to next chapter"
            title="Jump to next chapter"
            class="inline-flex items-center gap-0.5 px-2 py-1 min-h-[28px] rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--md-sys-color-primary)] transition-colors cursor-pointer yt-chapter-next-btn"
          >
            <span>Next</span>
            <ChevronRight class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive Proportional Scrubber Timeline */}
      <div
        role="group"
        aria-label="Interactive chapter timeline"
        data-testid="chapter-scrubber-track"
        class="flex items-stretch gap-1 w-full h-7 p-1 rounded-xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] yt-chapter-scrubber"
      >
        {scrubber().segments.map((seg) => {
          const ch = props.chapters[seg.index];
          return (
            <button
              type="button"
              data-chapter-idx={seg.index}
              data-chapter-sec={seg.startSec}
              aria-pressed={seg.isActive}
              aria-label={`Jump to chapter ${seg.index + 1}: ${seg.title} (${seg.cleanTs}, ${seg.durationLabel})`}
              title={`${seg.cleanTs} · ${seg.title} (${seg.durationLabel})`}
              style={{ 'flex-grow': String(Math.max(1, seg.durationSec)), 'flex-basis': '0%' }}
              onClick={() => props.onJumpToChapter(ch)}
              class={`yt-chapter-scrubber-seg min-w-[14px] h-full rounded-md transition-colors cursor-pointer relative overflow-hidden focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--md-sys-color-primary)] ${
                seg.isActive
                  ? 'active bg-[var(--md-sys-color-primary)] ring-1 ring-[var(--md-sys-color-primary)]'
                  : seg.isPast
                  ? 'past bg-[var(--md-sys-color-primary)]/45 hover:bg-[var(--md-sys-color-primary)]/70'
                  : 'bg-[var(--md-sys-color-surface-container-highest)] hover:bg-[var(--md-sys-color-primary)]/35'
              }`}
            >
              <span class="sr-only">{seg.title}</span>
            </button>
          );
        })}
      </div>

      {/* Chapter List & Section Jump Buttons */}
      <div
        ref={listRef}
        role="group"
        aria-label="Chapter section jump buttons"
        class="flex flex-wrap gap-1.5 yt-chapter-list"
      >
        {scrubber().segments.map((seg) => {
          const ch = props.chapters[seg.index];
          return (
            <button
              type="button"
              data-chapter-idx={seg.index}
              data-chapter-sec={ch.startSec}
              data-chapter-ts={ch.tsStr}
              aria-current={seg.isActive ? 'location' : undefined}
              onClick={() => props.onJumpToChapter(ch)}
              onKeyDown={(e) => handleChipKeyDown(e, seg.index)}
              class={`yt-chapter-btn inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[30px] rounded-xl border text-xs transition-colors cursor-pointer whitespace-nowrap max-w-full focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--md-sys-color-primary)] ${
                seg.isActive
                  ? 'active bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)] font-semibold'
                  : 'bg-[var(--md-sys-color-surface-container-low)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)]'
              }`}
              title={`Seek & jump to ${ch.tsStr} ${ch.title}`}
            >
              <span
                class={`yt-chapter-ts font-mono tabular-nums flex-shrink-0 ${
                  seg.isActive
                    ? 'text-[var(--md-sys-color-on-primary-container)]'
                    : 'text-[var(--md-sys-color-primary)]'
                }`}
              >
                {seg.cleanTs}
              </span>
              <span
                class={`yt-chapter-title truncate ${
                  props.isCompact ? 'max-w-[140px]' : 'max-w-[200px]'
                }`}
              >
                {ch.title}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
};
