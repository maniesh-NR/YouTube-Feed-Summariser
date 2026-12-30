import {
  findTranscriptCueIndexForSeconds,
  normalizeChapterJumpLabel,
  parseTranscriptCues,
  type SummaryChapter
} from '../../utils/userscript-helpers';

export interface ChapterJumpHighlightState {
  timer: number | null;
  lastEl: HTMLElement | null;
}

export function clearChapterJumpHighlight(state: ChapterJumpHighlightState): void {
  if (state.timer !== null) {
    window.clearTimeout(state.timer);
    state.timer = null;
  }
  if (state.lastEl) {
    state.lastEl.classList.remove('yt-section-jump-target');
    state.lastEl = null;
  }
}

export function scrollToChapterSection(opts: {
  body: HTMLDivElement | undefined;
  chapter: SummaryChapter;
  mode: string;
  activeTranscriptText: string;
  state: ChapterJumpHighlightState;
}): void {
  const { body, chapter: ch, mode, activeTranscriptText, state } = opts;
  if (!body || !body.isConnected) return;
  const reducedMotion =
    typeof window !== 'undefined' &&
    Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  let target: HTMLElement | null = null;
  if (mode === 'transcript') {
    const parsed = parseTranscriptCues(activeTranscriptText);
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
    clearChapterJumpHighlight(state);
    target.scrollIntoView({
      behavior: reducedMotion ? 'auto' : 'smooth',
      block: 'center'
    });
    target.classList.add('yt-section-jump-target');
    state.lastEl = target;
    state.timer = window.setTimeout(() => {
      target?.classList.remove('yt-section-jump-target');
      if (state.lastEl === target) state.lastEl = null;
      state.timer = null;
    }, 1400);
  }
}
