import { Show, type Component } from 'solid-js';
import { Check, FileText, RefreshCw, Sparkles, Zap } from 'lucide-solid';
import type { TitleComparisonMetrics } from '../../utils/title-comparison';
import type { MockVideo } from '../SimulatorTypes';
import { CLICKBAIT_BADGE_CLASSES, formatComparisonPct } from './constants';

export interface TitleSideBySideGridProps {
  video: MockVideo;
  metrics: TitleComparisonMetrics;
  dearrowSimulated: boolean;
  onApplyCardMode: (video: MockVideo, mode: 'original' | 'dearrow' | 'ai') => void;
  onRegenerateCardTitle: (videoId: string, video: MockVideo) => void;
}

export const TitleSideBySideGrid: Component<TitleSideBySideGridProps> = (props) => {
  const m = () => props.metrics;
  const vid = () => props.video;

  return (
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
      {/* Column 1: Original */}
      <div
        data-testid="compare-col-original"
        class={`rounded-2xl border p-4 flex flex-col gap-3 transition-colors ${
          m().effectiveDisplayMode === 'original'
            ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/25'
            : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/60'
        }`}
      >
        <div class="flex items-center justify-between gap-2">
          <div class="inline-flex items-center gap-1.5 text-xs font-semibold">
            <FileText class="w-3.5 h-3.5" />
            <span>Creator Original</span>
          </div>
          <span
            class={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
              CLICKBAIT_BADGE_CLASSES[m().originalSignals.label]
            }`}
          >
            {m().originalSignals.label}
          </span>
        </div>
        <p class="text-sm font-medium leading-snug flex-1 min-h-[3.5rem]">{m().originalTitle}</p>
        <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] space-y-1 border-t border-[var(--md-sys-color-outline-variant)] pt-2.5 tabular-nums">
          <div class="flex justify-between">
            <span>Length</span>
            <span class="font-mono text-[var(--md-sys-color-on-surface)]">
              {m().originalTitle.length} chars
            </span>
          </div>
          <div class="flex justify-between">
            <span>CAPS / ! / Emoji</span>
            <span class="font-mono text-[var(--md-sys-color-on-surface)]">
              {m().originalSignals.allCapsWords.length} / {m().originalSignals.exclamationCount} /{' '}
              {m().originalSignals.emojiCount}
            </span>
          </div>
        </div>
        <button
          type="button"
          data-testid="compare-apply-original"
          onClick={() => props.onApplyCardMode(vid(), 'original')}
          class={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
            m().effectiveDisplayMode === 'original'
              ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
              : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)]'
          }`}
        >
          <Show when={m().effectiveDisplayMode === 'original'}>
            <Check class="w-3.5 h-3.5" />
          </Show>
          <span>{m().effectiveDisplayMode === 'original' ? 'Active on card' : 'Use Original'}</span>
        </button>
      </div>

      {/* Column 2: DeArrow */}
      <div
        data-testid="compare-col-dearrow"
        class={`rounded-2xl border p-4 flex flex-col gap-3 transition-colors ${
          m().effectiveDisplayMode === 'dearrow'
            ? 'border-[var(--md-sys-color-tertiary)] bg-[var(--md-sys-color-tertiary-container)]/35'
            : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/60'
        }`}
      >
        <div class="flex items-center justify-between gap-2">
          <div class="inline-flex items-center gap-1.5 text-xs font-semibold">
            <Zap class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)]" />
            <span>DeArrow Crowd</span>
          </div>
          <Show
            when={m().dearrowSignals}
            fallback={
              <span class="text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                {props.dearrowSimulated ? 'None' : 'Disabled'}
              </span>
            }
          >
            {(sig) => (
              <span
                class={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  CLICKBAIT_BADGE_CLASSES[sig().label]
                }`}
              >
                {sig().label}
              </span>
            )}
          </Show>
        </div>
        <p class="text-sm font-medium leading-snug flex-1 min-h-[3.5rem]">
          <Show
            when={m().hasDeArrow}
            fallback={
              <span class="text-xs italic text-[var(--md-sys-color-on-surface-variant)]">
                {props.dearrowSimulated
                  ? 'No DeArrow crowd title submitted for this video.'
                  : 'DeArrow simulation is currently turned off.'}
              </span>
            }
          >
            {m().dearrowFormatted}
          </Show>
        </p>
        <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] space-y-1 border-t border-[var(--md-sys-color-outline-variant)] pt-2.5 tabular-nums">
          <div class="flex justify-between">
            <span>Length</span>
            <span class="font-mono text-[var(--md-sys-color-on-surface)]">
              {m().hasDeArrow ? `${m().dearrowFormatted.length} chars` : '—'}
            </span>
          </div>
          <div class="flex justify-between">
            <span>Overlap vs Original</span>
            <span class="font-mono text-[var(--md-sys-color-on-surface)]">
              {formatComparisonPct(m().origVsDearrowSimilarity)}
            </span>
          </div>
        </div>
        <button
          type="button"
          data-testid="compare-apply-dearrow"
          disabled={!m().hasDeArrow}
          onClick={() => props.onApplyCardMode(vid(), 'dearrow')}
          class={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-colors ${
            !m().hasDeArrow
              ? 'opacity-45 cursor-not-allowed bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
              : m().effectiveDisplayMode === 'dearrow'
              ? 'cursor-pointer bg-[var(--md-sys-color-tertiary)] text-[var(--md-sys-color-on-tertiary)]'
              : 'cursor-pointer bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-tertiary-container)] hover:text-[var(--md-sys-color-on-tertiary-container)]'
          }`}
        >
          <Show when={m().effectiveDisplayMode === 'dearrow'}>
            <Check class="w-3.5 h-3.5" />
          </Show>
          <span>{m().effectiveDisplayMode === 'dearrow' ? 'Active on card' : 'Use DeArrow'}</span>
        </button>
      </div>

      {/* Column 3: AI Title */}
      <div
        data-testid="compare-col-ai"
        class={`rounded-2xl border p-4 flex flex-col gap-3 transition-colors ${
          m().effectiveDisplayMode === 'ai'
            ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/35'
            : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/60'
        }`}
      >
        <div class="flex items-center justify-between gap-2">
          <div class="inline-flex items-center gap-1.5 text-xs font-semibold">
            <Sparkles class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
            <span>AI Summary Title</span>
          </div>
          <Show when={m().aiSignals}>
            {(sig) => (
              <span
                class={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                  CLICKBAIT_BADGE_CLASSES[sig().label]
                }`}
              >
                {sig().label}
              </span>
            )}
          </Show>
        </div>
        <p class="text-sm font-medium leading-snug flex-1 min-h-[3.5rem]">
          <Show
            when={m().hasAiTitle}
            fallback={
              <span class="text-xs italic text-[var(--md-sys-color-on-surface-variant)]">
                No cached AI title yet.
              </span>
            }
          >
            {m().aiTitleDisplay}
          </Show>
        </p>
        <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] space-y-1 border-t border-[var(--md-sys-color-outline-variant)] pt-2.5 tabular-nums">
          <div class="flex justify-between">
            <span>Length (&le; 150 cap)</span>
            <span
              class={`font-mono ${
                m().aiWithinLimit
                  ? 'text-[var(--md-sys-color-success)]'
                  : 'text-[var(--md-sys-color-error)]'
              }`}
            >
              {m().hasAiTitle ? `${m().aiTitleRaw.length}/150` : '—'}
            </span>
          </div>
          <div class="flex justify-between">
            <span>Overlap vs Orig / DA</span>
            <span class="font-mono text-[var(--md-sys-color-on-surface)]">
              {formatComparisonPct(m().origVsAiSimilarity)} /{' '}
              {formatComparisonPct(m().dearrowVsAiSimilarity)}
            </span>
          </div>
        </div>
        <div class="flex items-center gap-2">
          <button
            type="button"
            data-testid="compare-apply-ai"
            disabled={!m().hasAiTitle}
            onClick={() => props.onApplyCardMode(vid(), 'ai')}
            class={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-colors ${
              !m().hasAiTitle
                ? 'opacity-45 cursor-not-allowed bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                : m().effectiveDisplayMode === 'ai'
                ? 'cursor-pointer bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                : 'cursor-pointer bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)]'
            }`}
          >
            <Show when={m().effectiveDisplayMode === 'ai'}>
              <Check class="w-3.5 h-3.5" />
            </Show>
            <span>{m().effectiveDisplayMode === 'ai' ? 'Active on card' : 'Use AI Title'}</span>
          </button>
          <button
            type="button"
            data-testid="compare-regen-ai"
            onClick={() => props.onRegenerateCardTitle(vid().id, vid())}
            title="Regenerate AI title for this video"
            aria-label="Regenerate AI title for this video"
            class="p-2 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40 transition-colors cursor-pointer"
          >
            <RefreshCw class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
