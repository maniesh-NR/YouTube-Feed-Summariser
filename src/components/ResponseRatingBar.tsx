import { Show } from 'solid-js';
import { ThumbsUp, ThumbsDown } from 'lucide-solid';
import {
  buildResponseRatingKey,
  type ResponseRatingRecord
} from '../utils/userscript-helpers';

type Setter<T> = (val: T | ((prev: T) => T)) => void;

interface ResponseRatingBarProps {
  videoId: string;
  targetType: 'summary' | 'transcript' | 'followup';
  targetId?: string;
  label?: string;
  compact?: boolean;
  theme?: 'system' | 'light' | 'sepia' | 'dark';
  responseRatings: Record<string, ResponseRatingRecord>;
  openRatingNoteKey: string | null;
  setOpenRatingNoteKey: Setter<string | null>;
  onRateResponse: (
    videoId: string,
    targetType: 'summary' | 'transcript' | 'followup',
    rating: 'up' | 'down',
    targetId: string,
    note?: string
  ) => void;
  onShowToast: (msg: string, targetVideoId?: string | null) => void;
}

export function ResponseRatingBar(props: ResponseRatingBarProps) {
  const targetId = () => props.targetId ?? 'main';
  const label = () => props.label ?? 'Rate this summary';
  const compact = () => Boolean(props.compact);
  const key = () => buildResponseRatingKey(props.videoId, props.targetType, targetId());
  const current = () => props.responseRatings[key()];

  return (
    <div
      class={`flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface-variant)] yt-rating-bar ${
        compact() ? 'px-2.5 py-1.5 text-[11px] mt-1.5 compact' : 'px-3.5 py-2.5 text-xs mt-4'
      }`}
      data-rating-target={props.targetType}
      data-rating-id={targetId()}
    >
      <div class="flex items-center gap-2 flex-wrap">
        <span class="font-medium yt-rating-label">{label()}</span>
        <div class="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => props.onRateResponse(props.videoId, props.targetType, 'up', targetId())}
            aria-pressed={current()?.rating === 'up'}
            data-rating="up"
            title="Helpful response (Thumbs Up)"
            class={`inline-flex items-center gap-1 rounded-full border font-medium transition-colors cursor-pointer yt-rating-btn yt-rating-up ${
              compact() ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
            } ${
              current()?.rating === 'up'
                ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)] active'
                : 'bg-[var(--md-sys-color-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)]'
            }`}
          >
            <ThumbsUp class={compact() ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            <span>Helpful</span>
          </button>
          <button
            type="button"
            onClick={() => props.onRateResponse(props.videoId, props.targetType, 'down', targetId())}
            aria-pressed={current()?.rating === 'down'}
            data-rating="down"
            title="Needs improvement (Thumbs Down)"
            class={`inline-flex items-center gap-1 rounded-full border font-medium transition-colors cursor-pointer yt-rating-btn yt-rating-down ${
              compact() ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs'
            } ${
              current()?.rating === 'down'
                ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border-[var(--md-sys-color-error)] active'
                : 'bg-[var(--md-sys-color-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)]'
            }`}
          >
            <ThumbsDown class={compact() ? 'w-3 h-3' : 'w-3.5 h-3.5'} />
            <span>Not helpful</span>
          </button>
        </div>
      </div>

      <div class="flex items-center gap-2">
        <Show when={current()}>
          {(rec) => (
            <span class="text-[11px] font-medium text-[var(--md-sys-color-primary)] yt-rating-status">
              {rec().rating === 'up' ? 'Rated Helpful' : 'Feedback saved'}
            </span>
          )}
        </Show>
        <button
          type="button"
          onClick={() => props.setOpenRatingNoteKey((prev) => (prev === key() ? null : key()))}
          class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] underline cursor-pointer yt-rating-note-toggle"
        >
          {props.openRatingNoteKey === key() ? 'Hide note' : current()?.note ? 'Edit note' : 'Add note'}
        </button>
      </div>

      <Show when={props.openRatingNoteKey === key()}>
        <div class="w-full flex items-center gap-2 pt-1.5 border-t border-[var(--md-sys-color-outline-variant)]">
          <input
            type="text"
            value={current()?.note || ''}
            placeholder="Optional feedback note..."
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                const val = e.currentTarget.value.trim();
                props.onRateResponse(props.videoId, props.targetType, current()?.rating || 'up', targetId(), val);
                props.setOpenRatingNoteKey(null);
                props.onShowToast('✓ Rating feedback saved', props.videoId);
              }
            }}
            onBlur={(e) => {
              const val = e.currentTarget.value.trim();
              if (val || current()?.note) {
                props.onRateResponse(props.videoId, props.targetType, current()?.rating || 'up', targetId(), val);
              }
            }}
            class="flex-1 bg-[var(--md-sys-color-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1 text-xs text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)] yt-rating-note-input"
          />
        </div>
      </Show>
    </div>
  );
}
