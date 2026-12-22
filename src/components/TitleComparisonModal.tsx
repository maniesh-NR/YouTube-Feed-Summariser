import { For, Match, Show, Switch, createEffect, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import {
  X,
  Sparkles,
  Zap,
  FileText,
  RefreshCw,
  Shield,
  Check,
  Scale,
  ChevronLeft,
  ChevronRight,
  Columns3,
  GitCompareArrows,
  Copy,
  Filter,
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
  type TitleSandboxInput,
  type TitleWordDiffResult
} from '../utils/title-comparison';
import { copyTextWithFallback } from '../utils/clipboard';
import { TitleRuleSandbox } from './TitleRuleSandbox';
import type { MockVideo } from './SimulatorTypes';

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

const CLICKBAIT_BADGE_CLASSES = {
  Clean: 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]',
  Mild: 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]',
  Clickbait: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
} as const;

const CHANNEL_RULE_OPTIONS: ReadonlyArray<{ id: 'default' | 'exempt' | 'force_ai'; label: string }> = [
  { id: 'default', label: 'Default' },
  { id: 'exempt', label: 'Exempt' },
  { id: 'force_ai', label: 'Always AI' }
];

export const TitleComparisonModal: Component<TitleComparisonModalProps> = (props) => {
  let closeBtnEl: HTMLButtonElement | undefined;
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

  createEffect(() => {
    if (!props.isOpen) return;
    closeBtnEl?.focus();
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

  const formatPct = (val: number | null) => (val === null ? 'N/A' : `${Math.round(val * 100)}%`);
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
          role="dialog"
          aria-modal="true"
          aria-labelledby="title-comparison-heading"
          data-testid="title-comparison-modal"
          onClick={(e) => e.stopPropagation()}
          class="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[28px] shadow-2xl overflow-hidden text-[var(--md-sys-color-on-surface)]"
        >
          {/* Header */}
          <div class="px-5 py-4 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-center gap-3 min-w-0">
              <div class="w-9 h-9 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0">
                <Scale class="w-4 h-4" />
              </div>
              <div class="min-w-0">
                <h2
                  id="title-comparison-heading"
                  class="text-base font-display font-semibold truncate"
                >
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
                  onClick={() => stepVideo(-1)}
                  disabled={visibleVideos().length <= 1}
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
                  {visibleVideos().length > 0
                    ? `${activeIndex() + 1} / ${visibleVideos().length}`
                    : '0 / 0'}
                </span>
                <button
                  type="button"
                  data-testid="title-comparison-next"
                  onClick={() => stepVideo(1)}
                  disabled={visibleVideos().length <= 1}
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
                value={activeVideo()?.id || ''}
                disabled={visibleVideos().length === 0}
                onChange={(e) => props.onSelectVideoId(e.currentTarget.value)}
                class="m3-select flex-1 sm:flex-none sm:w-[250px] min-w-0 truncate bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-3 py-1.5 text-xs font-medium focus:outline-none focus:border-[var(--md-sys-color-primary)] cursor-pointer disabled:opacity-50"
              >
                <For each={visibleVideos()}>
                  {(v) => (
                    <option value={v.id}>
                      {v.channel} — {v.id === 'D_dearrow_format_copy' ? 'DeArrow Copy' : v.badge}
                    </option>
                  )}
                </For>
              </select>
              <button
                ref={(el) => {
                  closeBtnEl = el;
                }}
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

          {/* Scrollable Body */}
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

            {/* View Switcher: Side-by-Side vs Diff Highlights vs Live Sandbox */}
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
                  <span class="inline-flex items-center gap-1.5">
                    <span class="inline-block px-1.5 py-0.5 rounded bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] line-through font-medium">
                      Removed
                    </span>
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span class="inline-block px-1.5 py-0.5 rounded bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] font-medium">
                      Added
                    </span>
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span class="inline-block px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)]">
                      Kept
                    </span>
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

            {/* 3-Column Side-by-Side Comparison */}
            <Show when={viewMode() === 'side_by_side' && hasVisibleMatch()}>
              {(() => {
                const vid = () => activeVideo()!;
                const m = () => metrics()!;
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
                      <p class="text-sm font-medium leading-snug flex-1 min-h-[3.5rem]">
                        {m().originalTitle}
                      </p>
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
                            {m().originalSignals.allCapsWords.length} /{' '}
                            {m().originalSignals.exclamationCount} /{' '}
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
                        <span>
                          {m().effectiveDisplayMode === 'original'
                            ? 'Active on card'
                            : 'Use Original'}
                        </span>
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
                            {formatPct(m().origVsDearrowSimilarity)}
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
                        <span>
                          {m().effectiveDisplayMode === 'dearrow'
                            ? 'Active on card'
                            : 'Use DeArrow'}
                        </span>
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
                            {formatPct(m().origVsAiSimilarity)} /{' '}
                            {formatPct(m().dearrowVsAiSimilarity)}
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
                          <span>
                            {m().effectiveDisplayMode === 'ai' ? 'Active on card' : 'Use AI Title'}
                          </span>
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
              })()}
            </Show>

            {/* Pairwise Similarity & Policy Summary */}
            <Show when={viewMode() !== 'sandbox' && metrics()}>
              {(m) => (
                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
                    <span class="text-[var(--md-sys-color-on-surface-variant)]">
                      Original ↔ DeArrow
                    </span>
                    <span class="font-mono font-semibold tabular-nums">
                      {formatPct(m().origVsDearrowSimilarity)}
                    </span>
                  </div>
                  <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
                    <span class="text-[var(--md-sys-color-on-surface-variant)]">
                      Original ↔ AI Title
                    </span>
                    <span class="font-mono font-semibold tabular-nums">
                      {formatPct(m().origVsAiSimilarity)}
                    </span>
                  </div>
                  <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
                    <span class="text-[var(--md-sys-color-on-surface-variant)]">
                      DeArrow ↔ AI Title
                    </span>
                    <span class="font-mono font-semibold tabular-nums">
                      {formatPct(m().dearrowVsAiSimilarity)}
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

interface TitleDiffCardProps {
  testId: string;
  label: string;
  similarity: number | null;
  diff: TitleWordDiffResult | null;
  emptyMessage: string;
}

const TitleDiffCard: Component<TitleDiffCardProps> = (props) => (
  <div
    data-testid={props.testId}
    class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/70 p-4 space-y-2.5"
  >
    <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span class="font-semibold text-[var(--md-sys-color-on-surface)]">{props.label}</span>
      <Show
        when={props.diff}
        fallback={<span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">N/A</span>}
      >
        {(d) => (
          <div class="flex items-center gap-2 font-mono text-[11px] tabular-nums">
            <span class="text-[var(--md-sys-color-success)]">+{d().stats.added}</span>
            <span class="text-[var(--md-sys-color-error)]">&minus;{d().stats.removed}</span>
            <span class="text-[var(--md-sys-color-on-surface-variant)]">{d().stats.same} kept</span>
            <Show when={props.similarity !== null}>
              <span class="text-[var(--md-sys-color-on-surface)] font-semibold">
                · {Math.round(props.similarity! * 100)}%
              </span>
            </Show>
          </div>
        )}
      </Show>
    </div>
    <Show
      when={props.diff}
      fallback={
        <p class="text-xs italic text-[var(--md-sys-color-on-surface-variant)]">
          {props.emptyMessage}
        </p>
      }
    >
      {(d) => (
        <p class="text-sm leading-relaxed flex flex-wrap gap-1">
          <For each={d().tokens}>
            {(tok) => (
              <Switch
                fallback={
                  <span
                    data-diff-kind="same"
                    class="px-0.5 py-0.5 text-[var(--md-sys-color-on-surface)]"
                  >
                    {tok.text}
                  </span>
                }
              >
                <Match when={tok.kind === 'removed'}>
                  <span
                    data-diff-kind="removed"
                    class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] line-through decoration-1"
                  >
                    {tok.text}
                  </span>
                </Match>
                <Match when={tok.kind === 'added'}>
                  <span
                    data-diff-kind="added"
                    class="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] font-medium"
                  >
                    {tok.text}
                  </span>
                </Match>
              </Switch>
            )}
          </For>
        </p>
      )}
    </Show>
  </div>
);
