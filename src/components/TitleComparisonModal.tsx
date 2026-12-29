import { For, Show, createEffect, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import {
  Check,
  Columns3,
  Copy,
  Filter,
  GitCompareArrows,
  Shield,
  SlidersHorizontal
} from 'lucide-solid';
import {
  computeTieredOverlayZIndex,
  type AltTitleGenerationMode,
  type ChannelTitleRule
} from '../utils/userscript-helpers';
import {
  TITLE_SANDBOX_PRESETS,
  computeTitleComparisonMetrics,
  computeTitleWordDiff,
  evaluateTitleSandbox,
  formatTitleComparisonSummary,
  hasTitleComparisonChange,
  type TitleSandboxInput
} from '../utils/title-comparison';
import { copyTextWithFallback } from '../utils/clipboard';
import { TitleRuleSandbox } from './TitleRuleSandbox';
import type { MockVideo } from './SimulatorTypes';
import { CHANNEL_RULE_OPTIONS, formatComparisonPct } from './title-comparison/constants';
import { TitleComparisonHeader } from './title-comparison/TitleComparisonHeader';
import { TitleDiffCard } from './title-comparison/TitleDiffCard';
import { TitleSideBySideGrid } from './title-comparison/TitleSideBySideGrid';
import { useFocusTrap } from '../hooks/useFocusTrap';

interface TitleComparisonModalProps {
  isOpen: boolean;
  videos: MockVideo[];
  selectedVideoId: string;
  onSelectVideoId: (videoId: string) => void;
  onClose: () => void;
  dearrowSimulated: boolean;
  altTitlesEnabled: boolean;
  altTitleMode: AltTitleGenerationMode;
  channelTitleRules: Record<string, 'exempt' | 'force_ai'>;
  cardTitleModes: Record<string, 'original' | 'dearrow' | 'ai'>;
  dearrowToggledOriginal: Record<string, boolean>;
  onApplyCardMode: (video: MockVideo, mode: 'original' | 'dearrow' | 'ai') => void;
  onRegenerateCardTitle: (videoId: string, video: MockVideo) => void;
  onSetChannelTitleRule: (channelName: string, rule: ChannelTitleRule) => void;
}

export const TitleComparisonModal: Component<TitleComparisonModalProps> = (props) => {
  let closeBtnEl: HTMLButtonElement | undefined;
  let dialogEl: HTMLDivElement | undefined;
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  const [viewMode, setViewMode] = createSignal<'side_by_side' | 'diff' | 'sandbox'>('side_by_side');
  const [changedOnly, setChangedOnly] = createSignal(false);
  const [copyStatus, setCopyStatus] = createSignal<'idle' | 'copied' | 'failed'>('idle');
  const [sandboxInput, setSandboxInput] = createSignal<TitleSandboxInput>({
    ...TITLE_SANDBOX_PRESETS[0].input
  });
  const dialogZ = computeTieredOverlayZIndex('settings_modal', 10, 'simulator');

  onCleanup(() => {
    if (copyTimer) clearTimeout(copyTimer);
  });

  const changedVideos = createMemo(() =>
    props.videos.filter((video) => {
      const m = computeTitleComparisonMetrics(video, {
        dearrowSimulated: props.dearrowSimulated,
        altTitlesEnabled: props.altTitlesEnabled,
        altTitleMode: props.altTitleMode,
        channelRules: props.channelTitleRules,
        manualOverride: props.cardTitleModes[video.id] || null,
        dearrowToggledOriginal: Boolean(props.dearrowToggledOriginal[video.id])
      });
      return hasTitleComparisonChange(m);
    })
  );

  const visibleVideos = createMemo(() => (changedOnly() ? changedVideos() : props.videos));

  const activeIndex = createMemo(() => {
    const list = visibleVideos();
    if (list.length === 0) return -1;
    const idx = list.findIndex((v) => v.id === props.selectedVideoId);
    return idx >= 0 ? idx : 0;
  });

  const activeVideo = createMemo(() => {
    const idx = activeIndex();
    const list = visibleVideos();
    return idx >= 0 ? list[idx] || null : null;
  });

  createEffect(() => {
    if (!props.isOpen || !changedOnly()) return;
    const list = visibleVideos();
    if (list.length === 0) return;
    if (!list.some((v) => v.id === props.selectedVideoId)) {
      props.onSelectVideoId(list[0].id);
    }
  });

  const stepVideo = (delta: number) => {
    const list = visibleVideos();
    const idx = activeIndex();
    if (list.length <= 1 || idx < 0) return;
    const nextIdx = (idx + delta + list.length) % list.length;
    props.onSelectVideoId(list[nextIdx].id);
  };

  const metrics = createMemo(() => {
    const vid = activeVideo();
    if (!vid) return null;
    return computeTitleComparisonMetrics(vid, {
      dearrowSimulated: props.dearrowSimulated,
      altTitlesEnabled: props.altTitlesEnabled,
      altTitleMode: props.altTitleMode,
      channelRules: props.channelTitleRules,
      manualOverride: props.cardTitleModes[vid.id] || null,
      dearrowToggledOriginal: Boolean(props.dearrowToggledOriginal[vid.id])
    });
  });

  const diffMetrics = createMemo(() => {
    const m = metrics();
    if (!m) return null;
    return {
      origToDearrow: m.hasDeArrow
        ? computeTitleWordDiff(m.originalTitle, m.dearrowFormatted)
        : null,
      origToAi: m.hasAiTitle ? computeTitleWordDiff(m.originalTitle, m.aiTitleDisplay) : null,
      dearrowToAi:
        m.hasDeArrow && m.hasAiTitle
          ? computeTitleWordDiff(m.dearrowFormatted, m.aiTitleDisplay)
          : null
    };
  });

  useFocusTrap({
    isOpen: () => props.isOpen,
    getContainer: () => dialogEl,
    initialFocus: () => closeBtnEl
  });

  createEffect(() => {
    if (!props.isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        props.onClose();
        return;
      }
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepVideo(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepVideo(1);
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    onCleanup(() => window.removeEventListener('keydown', onKeyDown, true));
  });

  const sandboxEvaluation = createMemo(() => evaluateTitleSandbox(sandboxInput()));

  const handleLoadActiveIntoSandbox = () => {
    const vid = activeVideo();
    if (!vid) return;
    const rule = props.channelTitleRules[vid.channel.toLowerCase()] || 'default';
    setSandboxInput({
      channel: vid.channel,
      originalTitle: vid.originalTitle || vid.title || '',
      dearrowTitle: vid.dearrowTitle || '',
      aiTitle: vid.aiTitle || '',
      dearrowSimulated: props.dearrowSimulated,
      isMusic: Boolean(vid.isMusic),
      isAiGenerated: Boolean(vid.isAiGenerated),
      altTitleMode: props.altTitleMode,
      channelRule: rule
    });
  };

  const handleCopyDiffSummary = async () => {
    const targetMetrics = viewMode() === 'sandbox' ? sandboxEvaluation().metrics : metrics();
    const targetDiffs = viewMode() === 'sandbox' ? sandboxEvaluation().diffs : diffMetrics();
    if (!targetMetrics) return;
    const text = formatTitleComparisonSummary(targetMetrics, targetDiffs);
    const result = await copyTextWithFallback(text);
    setCopyStatus(result.ok ? 'copied' : 'failed');
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => setCopyStatus('idle'), 2000);
  };

  const hasVisibleMatch = () => Boolean(activeVideo() && metrics());

  return (
    <Show when={props.isOpen}>
      <div
        data-testid="title-comparison-backdrop"
        style={{ 'z-index': dialogZ }}
        onClick={() => props.onClose()}
        class="fixed inset-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      >
        <div
          ref={(el) => {
            dialogEl = el;
          }}
          role="dialog"
          tabindex={-1}
          aria-modal="true"
          aria-labelledby="title-comparison-heading"
          data-testid="title-comparison-modal"
          onClick={(e) => e.stopPropagation()}
          class="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[28px] shadow-2xl overflow-hidden text-[var(--md-sys-color-on-surface)]"
        >
          <TitleComparisonHeader
            visibleVideos={visibleVideos()}
            activeIndex={activeIndex()}
            activeVideoId={activeVideo()?.id || ''}
            onStepVideo={stepVideo}
            onSelectVideoId={props.onSelectVideoId}
            onClose={props.onClose}
            closeBtnRef={(el) => {
              closeBtnEl = el;
            }}
          />

          <div class="p-5 overflow-y-auto space-y-5">
            <Show when={!hasVisibleMatch() && viewMode() !== 'sandbox'}>
              <div
                data-testid="title-comparison-empty"
                class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-8 text-center space-y-3"
              >
                <p class="text-sm font-medium text-[var(--md-sys-color-on-surface)]">
                  No videos have title differences under the current filter.
                </p>
                <button
                  type="button"
                  data-testid="compare-reset-changed-filter"
                  onClick={() => setChangedOnly(false)}
                  class="px-4 py-1.5 rounded-full bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-xs font-semibold cursor-pointer hover:opacity-90 transition-opacity"
                >
                  Show all videos
                </button>
              </div>
            </Show>

            <Show when={hasVisibleMatch() && viewMode() !== 'sandbox'}>
              {(() => {
                const vid = () => activeVideo()!;
                const m = () => metrics()!;
                return (
                  <div
                    data-testid="title-comparison-trace"
                    class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
                  >
                    <div class="space-y-1">
                      <div class="flex items-center gap-2 flex-wrap text-xs">
                        <span class="font-semibold text-[var(--md-sys-color-primary)] uppercase tracking-wider text-[11px]">
                          Active Winner: {m().effectiveDisplayMode.toUpperCase()}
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
                            {m().dearrowVerdict === 'format_copy'
                              ? 'Format-only copy'
                              : m().dearrowVerdict === 'substantive_rewrite'
                              ? 'Substantive rewrite'
                              : 'Unavailable'}
                          </strong>
                        </span>
                      </div>
                      <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                        {m().decisionReason}
                      </p>
                    </div>

                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                        <Shield class="w-3.5 h-3.5" />
                        Channel rule:
                      </span>
                      <div
                        role="group"
                        aria-label={`Channel rule for ${vid().channel}`}
                        class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]"
                      >
                        <For each={CHANNEL_RULE_OPTIONS}>
                          {(opt) => (
                            <button
                              type="button"
                              data-compare-rule-option={opt.id}
                              aria-pressed={m().channelRule === opt.id}
                              onClick={() => props.onSetChannelTitleRule(vid().channel, opt.id)}
                              class={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                                m().channelRule === opt.id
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
              })()}
            </Show>

            {/* View Switcher */}
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div
                role="group"
                aria-label="Comparison view mode"
                class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]"
              >
                <button
                  type="button"
                  data-testid="compare-view-side-by-side"
                  aria-pressed={viewMode() === 'side_by_side'}
                  onClick={() => setViewMode('side_by_side')}
                  class={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    viewMode() === 'side_by_side'
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <Columns3 class="w-3.5 h-3.5 flex-shrink-0" />
                  <span>Side-by-Side</span>
                </button>
                <button
                  type="button"
                  data-testid="compare-view-diff"
                  aria-pressed={viewMode() === 'diff'}
                  onClick={() => setViewMode('diff')}
                  class={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    viewMode() === 'diff'
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <GitCompareArrows class="w-3.5 h-3.5 flex-shrink-0" />
                  <span>
                    Diff<span class="hidden sm:inline"> Highlights</span>
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="compare-view-sandbox"
                  aria-pressed={viewMode() === 'sandbox'}
                  onClick={() => setViewMode('sandbox')}
                  class={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    viewMode() === 'sandbox'
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  <SlidersHorizontal class="w-3.5 h-3.5 flex-shrink-0" />
                  <span>Sandbox</span>
                </button>
              </div>
              <div class="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="compare-filter-changed"
                  aria-pressed={changedOnly()}
                  onClick={() => setChangedOnly((prev) => !prev)}
                  class={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    changedOnly()
                      ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)] border-[var(--md-sys-color-primary)]/40 font-semibold'
                      : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] border-[var(--md-sys-color-outline-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                  title="Show only videos whose active displayed title differs from the creator original"
                >
                  <Filter class="w-3.5 h-3.5" />
                  <span class="tabular-nums">
                    Changed only ({changedVideos().length}/{props.videos.length})
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="compare-copy-diff-summary"
                  onClick={() => void handleCopyDiffSummary()}
                  class={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                    copyStatus() === 'copied'
                      ? 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] border-[var(--md-sys-color-success)]/40 font-semibold'
                      : copyStatus() === 'failed'
                      ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border-[var(--md-sys-color-error)]/40'
                      : 'bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)]'
                  }`}
                  title="Copy Markdown summary of titles, clickbait signals, similarities, and diff stats"
                >
                  <Show when={copyStatus() === 'copied'} fallback={<Copy class="w-3.5 h-3.5" />}>
                    <Check class="w-3.5 h-3.5" />
                  </Show>
                  <span>
                    {copyStatus() === 'copied'
                      ? 'Copied!'
                      : copyStatus() === 'failed'
                      ? 'Copy failed'
                      : 'Copy diff summary'}
                  </span>
                </button>
                <span class="hidden lg:inline text-[11px] text-[var(--md-sys-color-on-surface-variant)] ml-1">
                  <kbd class="font-mono px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]">
                    &larr;
                  </kbd>{' '}
                  <kbd class="font-mono px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]">
                    &rarr;
                  </kbd>
                </span>
              </div>
            </div>

            <Show when={viewMode() === 'sandbox'}>
              <TitleRuleSandbox
                value={sandboxInput()}
                onChange={setSandboxInput}
                onLoadActiveVideo={handleLoadActiveIntoSandbox}
                hasActiveVideo={Boolean(activeVideo())}
                metrics={sandboxEvaluation().metrics}
                activeTitle={sandboxEvaluation().activeTitle}
                diffs={sandboxEvaluation().diffs}
                renderDiffCard={(cardProps) => <TitleDiffCard {...cardProps} />}
              />
            </Show>

            <Show when={viewMode() === 'diff' && diffMetrics() && metrics()}>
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
                  similarity={metrics()!.origVsDearrowSimilarity}
                  diff={diffMetrics()!.origToDearrow}
                  emptyMessage={
                    props.dearrowSimulated
                      ? 'No DeArrow crowd title submitted for this video.'
                      : 'DeArrow simulation is currently turned off.'
                  }
                />
                <TitleDiffCard
                  testId="diff-orig-ai"
                  label="Creator Original → AI Summary Title"
                  similarity={metrics()!.origVsAiSimilarity}
                  diff={diffMetrics()!.origToAi}
                  emptyMessage="No cached AI title available for this video."
                />
                <TitleDiffCard
                  testId="diff-dearrow-ai"
                  label="DeArrow Crowd → AI Summary Title"
                  similarity={metrics()!.dearrowVsAiSimilarity}
                  diff={diffMetrics()!.dearrowToAi}
                  emptyMessage="Requires both DeArrow and AI titles to diff."
                />
              </div>
            </Show>

            <Show when={viewMode() === 'side_by_side' && hasVisibleMatch()}>
              <TitleSideBySideGrid
                video={activeVideo()!}
                metrics={metrics()!}
                dearrowSimulated={props.dearrowSimulated}
                onApplyCardMode={props.onApplyCardMode}
                onRegenerateCardTitle={props.onRegenerateCardTitle}
              />
            </Show>

            <Show when={viewMode() !== 'sandbox' && metrics()}>
              {(m) => (
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
                    <span class="text-[var(--md-sys-color-on-surface-variant)]">
                      Original ↔ DeArrow
                    </span>
                    <span class="font-mono font-semibold tabular-nums">
                      {formatComparisonPct(m().origVsDearrowSimilarity)}
                    </span>
                  </div>
                  <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
                    <span class="text-[var(--md-sys-color-on-surface-variant)]">
                      Original ↔ AI Title
                    </span>
                    <span class="font-mono font-semibold tabular-nums">
                      {formatComparisonPct(m().origVsAiSimilarity)}
                    </span>
                  </div>
                  <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
                    <span class="text-[var(--md-sys-color-on-surface-variant)]">
                      DeArrow ↔ AI Title
                    </span>
                    <span class="font-mono font-semibold tabular-nums">
                      {formatComparisonPct(m().dearrowVsAiSimilarity)}
                    </span>
                  </div>
                </div>
              )}
            </Show>
          </div>
        </div>
      </div>
    </Show>
  );
};
