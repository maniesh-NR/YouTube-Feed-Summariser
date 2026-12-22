import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  GitCompareArrows
} from 'lucide-react';
import {
  computeTieredOverlayZIndex,
  type AltTitleGenerationMode,
  type ChannelTitleRule
} from '../utils/userscript-helpers';
import {
  computeTitleComparisonMetrics,
  computeTitleWordDiff,
  type TitleWordDiffResult
} from '../utils/title-comparison';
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

export const TitleComparisonModal: React.FC<TitleComparisonModalProps> = ({
  isOpen,
  videos,
  selectedVideoId,
  onSelectVideoId,
  onClose,
  dearrowSimulated,
  altTitlesEnabled,
  altTitleMode,
  channelTitleRules,
  cardTitleModes,
  dearrowToggledOriginal,
  onApplyCardMode,
  onRegenerateCardTitle,
  onSetChannelTitleRule
}) => {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const [viewMode, setViewMode] = useState<'side_by_side' | 'diff'>('side_by_side');
  const dialogZ = computeTieredOverlayZIndex('settings_modal', 10, 'simulator');

  const activeIndex = useMemo(() => {
    const idx = videos.findIndex((v) => v.id === selectedVideoId);
    return idx >= 0 ? idx : 0;
  }, [videos, selectedVideoId]);

  const activeVideo = useMemo(() => videos[activeIndex] || null, [videos, activeIndex]);

  const stepVideo = useCallback(
    (delta: number) => {
      if (videos.length <= 1) return;
      const nextIdx = (activeIndex + delta + videos.length) % videos.length;
      onSelectVideoId(videos[nextIdx].id);
    },
    [videos, activeIndex, onSelectVideoId]
  );

  const metrics = useMemo(() => {
    if (!activeVideo) return null;
    return computeTitleComparisonMetrics(activeVideo, {
      dearrowSimulated,
      altTitlesEnabled,
      altTitleMode,
      channelRules: channelTitleRules,
      manualOverride: cardTitleModes[activeVideo.id] || null,
      dearrowToggledOriginal: Boolean(dearrowToggledOriginal[activeVideo.id])
    });
  }, [
    activeVideo,
    dearrowSimulated,
    altTitlesEnabled,
    altTitleMode,
    channelTitleRules,
    cardTitleModes,
    dearrowToggledOriginal
  ]);

  const diffMetrics = useMemo(() => {
    if (!metrics) return null;
    return {
      origToDearrow: metrics.hasDeArrow
        ? computeTitleWordDiff(metrics.originalTitle, metrics.dearrowFormatted)
        : null,
      origToAi: metrics.hasAiTitle
        ? computeTitleWordDiff(metrics.originalTitle, metrics.aiTitleDisplay)
        : null,
      dearrowToAi:
        metrics.hasDeArrow && metrics.hasAiTitle
          ? computeTitleWordDiff(metrics.dearrowFormatted, metrics.aiTitleDisplay)
          : null
    };
  }, [metrics]);

  useEffect(() => {
    if (!isOpen) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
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
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, onClose, stepVideo]);

  if (!isOpen || !activeVideo || !metrics) return null;

  const formatPct = (val: number | null) => (val === null ? 'N/A' : `${Math.round(val * 100)}%`);

  return (
    <div
      data-testid="title-comparison-backdrop"
      style={{ zIndex: dialogZ }}
      onClick={onClose}
      className="fixed inset-0 bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="title-comparison-heading"
        data-testid="title-comparison-modal"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl max-h-[90vh] flex flex-col bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-[28px] shadow-2xl overflow-hidden text-[var(--md-sys-color-on-surface)]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-2xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center flex-shrink-0">
              <Scale className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="title-comparison-heading"
                className="text-base font-display font-semibold truncate"
              >
                DeArrow &amp; AI Title Comparison Lab
              </h2>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)] truncate">
                Side-by-side rewrite analysis, clickbait signals, and active auto-title rule trace
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 w-full sm:w-auto sm:self-auto">
            <div className="inline-flex items-center gap-1 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] p-0.5 flex-shrink-0">
              <button
                type="button"
                data-testid="title-comparison-prev"
                onClick={() => stepVideo(-1)}
                disabled={videos.length <= 1}
                aria-label="Previous video"
                title="Previous video (ArrowLeft)"
                className="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <span
                data-testid="title-comparison-position"
                className="px-1.5 text-[11px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap"
              >
                {activeIndex + 1} / {videos.length}
              </span>
              <button
                type="button"
                data-testid="title-comparison-next"
                onClick={() => stepVideo(1)}
                disabled={videos.length <= 1}
                aria-label="Next video"
                title="Next video (ArrowRight)"
                className="p-1.5 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
            <label htmlFor="title-compare-video-select" className="sr-only">
              Select video to compare
            </label>
            <select
              id="title-compare-video-select"
              data-testid="title-comparison-video-select"
              value={activeVideo.id}
              onChange={(e) => onSelectVideoId(e.target.value)}
              className="m3-select flex-1 sm:flex-none sm:w-[250px] min-w-0 truncate bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-full px-3 py-1.5 text-xs font-medium focus:outline-none focus:border-[var(--md-sys-color-primary)] cursor-pointer"
            >
              {videos.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.channel} — {v.id === 'D_dearrow_format_copy' ? 'DeArrow Copy' : v.badge}
                </option>
              ))}
            </select>
            <button
              ref={closeBtnRef}
              type="button"
              data-testid="title-comparison-close"
              onClick={onClose}
              aria-label="Close title comparison dialog"
              className="p-2 rounded-full text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] transition-colors cursor-pointer flex-shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="p-5 overflow-y-auto space-y-5">
          {/* Active Decision Trace */}
          <div
            data-testid="title-comparison-trace"
            className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
          >
            <div className="space-y-1">
              <div className="flex items-center gap-2 flex-wrap text-xs">
                <span className="font-semibold text-[var(--md-sys-color-primary)] uppercase tracking-wider text-[11px]">
                  Active Winner: {metrics.effectiveDisplayMode.toUpperCase()}
                </span>
                <span className="hidden sm:inline text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">·</span>
                <span className="text-[var(--md-sys-color-on-surface-variant)]">
                  DeArrow Verdict:{' '}
                  <strong className="text-[var(--md-sys-color-on-surface)]">
                    {metrics.dearrowVerdict === 'format_copy'
                      ? 'Format-only copy'
                      : metrics.dearrowVerdict === 'substantive_rewrite'
                      ? 'Substantive rewrite'
                      : 'Unavailable'}
                  </strong>
                </span>
              </div>
              <p className="text-xs text-[var(--md-sys-color-on-surface-variant)]">
                {metrics.decisionReason}
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                <Shield className="w-3.5 h-3.5" />
                Channel rule:
              </span>
              <div
                role="group"
                aria-label={`Channel rule for ${activeVideo.channel}`}
                className="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]"
              >
                {(
                  [
                    { id: 'default', label: 'Default' },
                    { id: 'exempt', label: 'Exempt' },
                    { id: 'force_ai', label: 'Always AI' }
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    data-compare-rule-option={opt.id}
                    aria-pressed={metrics.channelRule === opt.id}
                    onClick={() => onSetChannelTitleRule(activeVideo.channel, opt.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                      metrics.channelRule === opt.id
                        ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                        : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* View Switcher: Side-by-Side vs Diff Highlights */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Comparison view mode"
              className="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]"
            >
              <button
                type="button"
                data-testid="compare-view-side-by-side"
                aria-pressed={viewMode === 'side_by_side'}
                onClick={() => setViewMode('side_by_side')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === 'side_by_side'
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>Side-by-Side</span>
              </button>
              <button
                type="button"
                data-testid="compare-view-diff"
                aria-pressed={viewMode === 'diff'}
                onClick={() => setViewMode('diff')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-colors cursor-pointer ${
                  viewMode === 'diff'
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                <GitCompareArrows className="w-3.5 h-3.5" />
                <span>Diff Highlights</span>
              </button>
            </div>
            <span className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
              Tip: Use <kbd className="font-mono px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]">&larr;</kbd>{' '}
              <kbd className="font-mono px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]">&rarr;</kbd> keys to browse videos
            </span>
          </div>

          {viewMode === 'diff' && diffMetrics && (
            <div data-testid="title-comparison-diff-view" className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block px-1.5 py-0.5 rounded bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] line-through font-medium">
                    Removed
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block px-1.5 py-0.5 rounded bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] font-medium">
                    Added
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)]">
                    Kept
                  </span>
                </span>
              </div>
              <TitleDiffCard
                testId="diff-orig-dearrow"
                label="Creator Original → DeArrow Crowd"
                similarity={metrics.origVsDearrowSimilarity}
                diff={diffMetrics.origToDearrow}
                emptyMessage={
                  dearrowSimulated
                    ? 'No DeArrow crowd title submitted for this video.'
                    : 'DeArrow simulation is currently turned off.'
                }
              />
              <TitleDiffCard
                testId="diff-orig-ai"
                label="Creator Original → AI Summary Title"
                similarity={metrics.origVsAiSimilarity}
                diff={diffMetrics.origToAi}
                emptyMessage="No cached AI title available for this video."
              />
              <TitleDiffCard
                testId="diff-dearrow-ai"
                label="DeArrow Crowd → AI Summary Title"
                similarity={metrics.dearrowVsAiSimilarity}
                diff={diffMetrics.dearrowToAi}
                emptyMessage="Requires both DeArrow and AI titles to diff."
              />
            </div>
          )}

          {/* 3-Column Side-by-Side Comparison */}
          {viewMode === 'side_by_side' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Column 1: Original */}
            <div
              data-testid="compare-col-original"
              className={`rounded-2xl border p-4 flex flex-col gap-3 transition-colors ${
                metrics.effectiveDisplayMode === 'original'
                  ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/25'
                  : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <FileText className="w-3.5 h-3.5" />
                  <span>Creator Original</span>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${CLICKBAIT_BADGE_CLASSES[metrics.originalSignals.label]}`}
                >
                  {metrics.originalSignals.label}
                </span>
              </div>
              <p className="text-sm font-medium leading-snug flex-1 min-h-[3.5rem]">
                {metrics.originalTitle}
              </p>
              <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] space-y-1 border-t border-[var(--md-sys-color-outline-variant)] pt-2.5 tabular-nums">
                <div className="flex justify-between">
                  <span>Length</span>
                  <span className="font-mono text-[var(--md-sys-color-on-surface)]">
                    {metrics.originalTitle.length} chars
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>CAPS / ! / Emoji</span>
                  <span className="font-mono text-[var(--md-sys-color-on-surface)]">
                    {metrics.originalSignals.allCapsWords.length} / {metrics.originalSignals.exclamationCount} / {metrics.originalSignals.emojiCount}
                  </span>
                </div>
              </div>
              <button
                type="button"
                data-testid="compare-apply-original"
                onClick={() => onApplyCardMode(activeVideo, 'original')}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  metrics.effectiveDisplayMode === 'original'
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                    : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)]'
                }`}
              >
                {metrics.effectiveDisplayMode === 'original' && <Check className="w-3.5 h-3.5" />}
                <span>{metrics.effectiveDisplayMode === 'original' ? 'Active on card' : 'Use Original'}</span>
              </button>
            </div>

            {/* Column 2: DeArrow */}
            <div
              data-testid="compare-col-dearrow"
              className={`rounded-2xl border p-4 flex flex-col gap-3 transition-colors ${
                metrics.effectiveDisplayMode === 'dearrow'
                  ? 'border-[var(--md-sys-color-tertiary)] bg-[var(--md-sys-color-tertiary-container)]/35'
                  : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Zap className="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)]" />
                  <span>DeArrow Crowd</span>
                </div>
                {metrics.dearrowSignals ? (
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${CLICKBAIT_BADGE_CLASSES[metrics.dearrowSignals.label]}`}
                  >
                    {metrics.dearrowSignals.label}
                  </span>
                ) : (
                  <span className="text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
                    {dearrowSimulated ? 'None' : 'Disabled'}
                  </span>
                )}
              </div>
              <p className="text-sm font-medium leading-snug flex-1 min-h-[3.5rem]">
                {metrics.hasDeArrow ? (
                  metrics.dearrowFormatted
                ) : (
                  <span className="text-xs italic text-[var(--md-sys-color-on-surface-variant)]">
                    {dearrowSimulated
                      ? 'No DeArrow crowd title submitted for this video.'
                      : 'DeArrow simulation is currently turned off.'}
                  </span>
                )}
              </p>
              <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] space-y-1 border-t border-[var(--md-sys-color-outline-variant)] pt-2.5 tabular-nums">
                <div className="flex justify-between">
                  <span>Length</span>
                  <span className="font-mono text-[var(--md-sys-color-on-surface)]">
                    {metrics.hasDeArrow ? `${metrics.dearrowFormatted.length} chars` : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Overlap vs Original</span>
                  <span className="font-mono text-[var(--md-sys-color-on-surface)]">
                    {formatPct(metrics.origVsDearrowSimilarity)}
                  </span>
                </div>
              </div>
              <button
                type="button"
                data-testid="compare-apply-dearrow"
                disabled={!metrics.hasDeArrow}
                onClick={() => onApplyCardMode(activeVideo, 'dearrow')}
                className={`w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-colors ${
                  !metrics.hasDeArrow
                    ? 'opacity-45 cursor-not-allowed bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                    : metrics.effectiveDisplayMode === 'dearrow'
                    ? 'cursor-pointer bg-[var(--md-sys-color-tertiary)] text-[var(--md-sys-color-on-tertiary)]'
                    : 'cursor-pointer bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-tertiary-container)] hover:text-[var(--md-sys-color-on-tertiary-container)]'
                }`}
              >
                {metrics.effectiveDisplayMode === 'dearrow' && <Check className="w-3.5 h-3.5" />}
                <span>{metrics.effectiveDisplayMode === 'dearrow' ? 'Active on card' : 'Use DeArrow'}</span>
              </button>
            </div>

            {/* Column 3: AI Title */}
            <div
              data-testid="compare-col-ai"
              className={`rounded-2xl border p-4 flex flex-col gap-3 transition-colors ${
                metrics.effectiveDisplayMode === 'ai'
                  ? 'border-[var(--md-sys-color-primary)] bg-[var(--md-sys-color-primary-container)]/35'
                  : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/60'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 text-xs font-semibold">
                  <Sparkles className="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
                  <span>AI Summary Title</span>
                </div>
                {metrics.aiSignals && (
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${CLICKBAIT_BADGE_CLASSES[metrics.aiSignals.label]}`}
                  >
                    {metrics.aiSignals.label}
                  </span>
                )}
              </div>
              <p className="text-sm font-medium leading-snug flex-1 min-h-[3.5rem]">
                {metrics.hasAiTitle ? (
                  metrics.aiTitleDisplay
                ) : (
                  <span className="text-xs italic text-[var(--md-sys-color-on-surface-variant)]">
                    No cached AI title yet.
                  </span>
                )}
              </p>
              <div className="text-[11px] text-[var(--md-sys-color-on-surface-variant)] space-y-1 border-t border-[var(--md-sys-color-outline-variant)] pt-2.5 tabular-nums">
                <div className="flex justify-between">
                  <span>Length (&le; 150 cap)</span>
                  <span
                    className={`font-mono ${
                      metrics.aiWithinLimit
                        ? 'text-[var(--md-sys-color-success)]'
                        : 'text-[var(--md-sys-color-error)]'
                    }`}
                  >
                    {metrics.hasAiTitle ? `${metrics.aiTitleRaw.length}/150` : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Overlap vs Orig / DA</span>
                  <span className="font-mono text-[var(--md-sys-color-on-surface)]">
                    {formatPct(metrics.origVsAiSimilarity)} / {formatPct(metrics.dearrowVsAiSimilarity)}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  data-testid="compare-apply-ai"
                  disabled={!metrics.hasAiTitle}
                  onClick={() => onApplyCardMode(activeVideo, 'ai')}
                  className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-full text-xs font-semibold transition-colors ${
                    !metrics.hasAiTitle
                      ? 'opacity-45 cursor-not-allowed bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)]'
                      : metrics.effectiveDisplayMode === 'ai'
                      ? 'cursor-pointer bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                      : 'cursor-pointer bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-primary-container)] hover:text-[var(--md-sys-color-on-primary-container)]'
                  }`}
                >
                  {metrics.effectiveDisplayMode === 'ai' && <Check className="w-3.5 h-3.5" />}
                  <span>{metrics.effectiveDisplayMode === 'ai' ? 'Active on card' : 'Use AI Title'}</span>
                </button>
                <button
                  type="button"
                  data-testid="compare-regen-ai"
                  onClick={() => onRegenerateCardTitle(activeVideo.id, activeVideo)}
                  title="Regenerate AI title for this video"
                  aria-label="Regenerate AI title for this video"
                  className="p-2 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] hover:border-[var(--md-sys-color-primary)]/40 transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
          )}

          {/* Pairwise Similarity & Policy Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">Original ↔ DeArrow</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatPct(metrics.origVsDearrowSimilarity)}
              </span>
            </div>
            <div className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">Original ↔ AI Title</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatPct(metrics.origVsAiSimilarity)}
              </span>
            </div>
            <div className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-4 py-3 flex items-center justify-between">
              <span className="text-[var(--md-sys-color-on-surface-variant)]">DeArrow ↔ AI Title</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatPct(metrics.dearrowVsAiSimilarity)}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

interface TitleDiffCardProps {
  testId: string;
  label: string;
  similarity: number | null;
  diff: TitleWordDiffResult | null;
  emptyMessage: string;
}

const TitleDiffCard: React.FC<TitleDiffCardProps> = ({
  testId,
  label,
  similarity,
  diff,
  emptyMessage
}) => (
  <div
    data-testid={testId}
    className="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)]/70 p-4 space-y-2.5"
  >
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
      <span className="font-semibold text-[var(--md-sys-color-on-surface)]">{label}</span>
      {diff ? (
        <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
          <span className="text-[var(--md-sys-color-success)]">+{diff.stats.added}</span>
          <span className="text-[var(--md-sys-color-error)]">&minus;{diff.stats.removed}</span>
          <span className="text-[var(--md-sys-color-on-surface-variant)]">{diff.stats.same} kept</span>
          {similarity !== null && (
            <span className="text-[var(--md-sys-color-on-surface)] font-semibold">
              · {Math.round(similarity * 100)}%
            </span>
          )}
        </div>
      ) : (
        <span className="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">N/A</span>
      )}
    </div>
    {diff ? (
      <p className="text-sm leading-relaxed flex flex-wrap gap-1">
        {diff.tokens.map((tok, idx) => {
          if (tok.kind === 'removed') {
            return (
              <span
                key={idx}
                data-diff-kind="removed"
                className="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] line-through decoration-1"
              >
                {tok.text}
              </span>
            );
          }
          if (tok.kind === 'added') {
            return (
              <span
                key={idx}
                data-diff-kind="added"
                className="px-1.5 py-0.5 rounded bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)] font-medium"
              >
                {tok.text}
              </span>
            );
          }
          return (
            <span
              key={idx}
              data-diff-kind="same"
              className="px-0.5 py-0.5 text-[var(--md-sys-color-on-surface)]"
            >
              {tok.text}
            </span>
          );
        })}
      </p>
    ) : (
      <p className="text-xs italic text-[var(--md-sys-color-on-surface-variant)]">{emptyMessage}</p>
    )}
  </div>
);
