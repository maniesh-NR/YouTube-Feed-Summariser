import type { Component } from 'solid-js';
import type { TitleComparisonMetrics, TitleWordDiffResult } from '../../utils/title-comparison';
import { TitleDiffCard } from './TitleDiffCard';

export interface TitleComparisonDiffMetrics {
  origToDearrow: TitleWordDiffResult | null;
  origToAi: TitleWordDiffResult | null;
  dearrowToAi: TitleWordDiffResult | null;
}

interface TitleComparisonDiffViewProps {
  metrics: TitleComparisonMetrics;
  diffMetrics: TitleComparisonDiffMetrics;
  dearrowSimulated: boolean;
}

export const TitleComparisonDiffView: Component<TitleComparisonDiffViewProps> = (props) => {
  return (
    <div data-testid="title-comparison-diff-view" class="space-y-3">
      <div class="flex flex-wrap items-center gap-3 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
        <span class="inline-block px-1.5 py-0.5 rounded bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] line-through font-medium">
          Removed
        </span>
        <span class="inline-block px-1.5 py-0.5 rounded bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] font-medium">
          Added
        </span>
        <span class="inline-block px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)]">
          Kept
        </span>
      </div>
      <TitleDiffCard
        testId="diff-orig-dearrow"
        label="Creator Original → DeArrow Crowd"
        similarity={props.metrics.origVsDearrowSimilarity}
        diff={props.diffMetrics.origToDearrow}
        emptyMessage={
          props.dearrowSimulated
            ? 'No DeArrow crowd title submitted for this video.'
            : 'DeArrow simulation is currently turned off.'
        }
      />
      <TitleDiffCard
        testId="diff-orig-ai"
        label="Creator Original → AI Summary Title"
        similarity={props.metrics.origVsAiSimilarity}
        diff={props.diffMetrics.origToAi}
        emptyMessage="No cached AI title available for this video."
      />
      <TitleDiffCard
        testId="diff-dearrow-ai"
        label="DeArrow Crowd → AI Summary Title"
        similarity={props.metrics.dearrowVsAiSimilarity}
        diff={props.diffMetrics.dearrowToAi}
        emptyMessage="Requires both DeArrow and AI titles to diff."
      />
    </div>
  );
};
