import { For, type Component } from 'solid-js';
import { Shield } from 'lucide-solid';
import type { ChannelTitleRule } from '../../utils/userscript-helpers';
import type { TitleComparisonMetrics } from '../../utils/title-comparison';
import { CHANNEL_RULE_OPTIONS } from './constants';

interface TitleComparisonTraceBarProps {
  channelName: string;
  metrics: TitleComparisonMetrics;
  onSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
}

export const TitleComparisonTraceBar: Component<TitleComparisonTraceBarProps> = (props) => {
  return (
    <div
      data-testid="title-comparison-trace"
      class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
    >
      <div class="space-y-1">
        <div class="flex items-center gap-2 flex-wrap text-xs">
          <span class="font-semibold text-[var(--md-sys-color-primary)] uppercase tracking-wider text-[11px]">
            Active Winner: {props.metrics.effectiveDisplayMode.toUpperCase()}
          </span>
          <span
            class="hidden sm:inline text-[var(--md-sys-color-on-surface-variant)]"
            aria-hidden="true"
          >
            ·
          </span>
          <span class="text-[var(--md-sys-color-on-surface-variant)]">
            DeArrow Verdict:{' '}
            <strong class="text-[var(--md-sys-color-on-surface)]">
              {props.metrics.dearrowVerdict === 'format_copy'
                ? 'Format-only copy'
                : props.metrics.dearrowVerdict === 'substantive_rewrite'
                ? 'Substantive rewrite'
                : 'Unavailable'}
            </strong>
          </span>
        </div>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {props.metrics.decisionReason}
        </p>
      </div>

      <div class="flex items-center gap-2 flex-wrap">
        <span class="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
          <Shield class="w-3.5 h-3.5" />
          Channel rule:
        </span>
        <div
          role="group"
          aria-label={`Channel rule for ${props.channelName}`}
          class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]"
        >
          <For each={CHANNEL_RULE_OPTIONS}>
            {(opt) => (
              <button
                type="button"
                data-compare-rule-option={opt.id}
                aria-pressed={props.metrics.channelRule === opt.id}
                onClick={() => props.onSetChannelTitleRule(props.channelName, opt.id)}
                class={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                  props.metrics.channelRule === opt.id
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                {opt.label}
              </button>
            )}
          </For>
        </div>
      </div>
    </div>
  );
};
