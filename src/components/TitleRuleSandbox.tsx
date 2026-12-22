import { For, Show, createSignal, onCleanup, type Component, type JSX } from 'solid-js';
import { BookmarkPlus, Download, RotateCcw, Shield, Sparkles, X } from 'lucide-solid';
import type {
  TitleComparisonMetrics,
  TitleSandboxInput,
  TitleSandboxPreset,
  TitleWordDiffResult
} from '../utils/title-comparison';
import {
  TITLE_SANDBOX_PRESETS,
  deleteSandboxPreset,
  loadSavedSandboxPresets,
  persistSavedSandboxPresets,
  saveSandboxPreset
} from '../utils/title-comparison';
import type { AltTitleGenerationMode, ChannelTitleRule } from '../utils/userscript-helpers';

const CLICKBAIT_BADGE_CLASSES: Record<'Clean' | 'Mild' | 'Clickbait', string> = {
  Clean: 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]',
  Mild: 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]',
  Clickbait: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
};

const SANDBOX_AI_MODES: ReadonlyArray<{ id: AltTitleGenerationMode; label: string }> = [
  { id: 'on', label: 'Auto' },
  { id: 'manual', label: 'Manual' },
  { id: 'off', label: 'Off' }
];

const SANDBOX_CHANNEL_RULES: ReadonlyArray<{ id: ChannelTitleRule; label: string }> = [
  { id: 'default', label: 'Default' },
  { id: 'exempt', label: 'Exempt' },
  { id: 'force_ai', label: 'Always AI' }
];

interface TitleRuleSandboxProps {
  value: TitleSandboxInput;
  onChange: (next: TitleSandboxInput) => void;
  onLoadActiveVideo: () => void;
  hasActiveVideo: boolean;
  metrics: TitleComparisonMetrics;
  activeTitle: string;
  diffs: {
    origToDearrow: TitleWordDiffResult | null;
    origToAi: TitleWordDiffResult | null;
    dearrowToAi: TitleWordDiffResult | null;
  };
  renderDiffCard: (cardProps: {
    testId: string;
    label: string;
    similarity: number | null;
    diff: TitleWordDiffResult | null;
    emptyMessage: string;
  }) => JSX.Element;
}

export const TitleRuleSandbox: Component<TitleRuleSandboxProps> = (props) => {
  const [savedPresets, setSavedPresets] = createSignal<TitleSandboxPreset[]>(
    loadSavedSandboxPresets()
  );
  const [presetName, setPresetName] = createSignal('');
  const [presetFeedback, setPresetFeedback] = createSignal<string | null>(null);
  let feedbackTimer: ReturnType<typeof setTimeout> | undefined;

  onCleanup(() => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
  });

  const flashFeedback = (msg: string) => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    setPresetFeedback(msg);
    feedbackTimer = setTimeout(() => setPresetFeedback(null), 2400);
  };

  const update = <K extends keyof TitleSandboxInput>(key: K, val: TitleSandboxInput[K]) => {
    props.onChange({ ...props.value, [key]: val });
  };

  const handleSavePreset = () => {
    const label = presetName().trim();
    if (!label) {
      flashFeedback('Enter a name first.');
      return;
    }
    const next = saveSandboxPreset(savedPresets(), label, props.value);
    setSavedPresets(next);
    const saved = persistSavedSandboxPresets(next);
    setPresetName('');
    flashFeedback(saved ? `Saved "${label}"` : `Saved "${label}" (session only)`);
  };

  const handleDeletePreset = (preset: TitleSandboxPreset) => {
    const next = deleteSandboxPreset(savedPresets(), preset.id);
    setSavedPresets(next);
    persistSavedSandboxPresets(next);
    flashFeedback(`Deleted "${preset.label}"`);
  };

  const verdictLabel = () =>
    props.metrics.dearrowVerdict === 'format_copy'
      ? 'Format-only copy'
      : props.metrics.dearrowVerdict === 'substantive_rewrite'
      ? 'Substantive rewrite'
      : 'Unavailable';

  const dearrowWasCleaned = () =>
    Boolean(props.metrics.dearrowRaw) &&
    Boolean(props.metrics.dearrowFormatted) &&
    props.metrics.dearrowRaw !== props.metrics.dearrowFormatted;

  return (
    <div data-testid="title-comparison-sandbox" class="space-y-4">
      {/* Presets & Active Video Loader */}
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex flex-wrap items-center gap-1.5">
            <For each={TITLE_SANDBOX_PRESETS}>
              {(preset) => (
                <button
                  type="button"
                  data-testid={`sandbox-preset-${preset.id}`}
                  onClick={() => props.onChange({ ...preset.input })}
                  class="px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)]/40 transition-colors cursor-pointer"
                >
                  {preset.label}
                </button>
              )}
            </For>
          </div>
          <div class="flex items-center gap-1.5">
            <Show when={props.hasActiveVideo}>
              <button
                type="button"
                data-testid="sandbox-load-active"
                onClick={() => props.onLoadActiveVideo()}
                class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] transition-colors cursor-pointer"
              >
                <Download class="w-3 h-3" />
                <span>Load active video</span>
              </button>
            </Show>
            <button
              type="button"
              data-testid="sandbox-reset"
              onClick={() => props.onChange({ ...TITLE_SANDBOX_PRESETS[0].input })}
              aria-label="Reset sandbox to default preset"
              title="Reset sandbox"
              class="p-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] transition-colors cursor-pointer"
            >
              <RotateCcw class="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Save Custom Preset Row & Saved Scenarios */}
        <div class="flex flex-wrap items-center gap-2 pt-0.5">
          <div class="flex items-center gap-1.5 min-w-0 flex-1 sm:flex-none">
            <input
              type="text"
              data-testid="sandbox-save-name"
              aria-label="Custom sandbox preset name"
              value={presetName()}
              maxlength={60}
              onInput={(e) => setPresetName(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleSavePreset();
                }
              }}
              placeholder="Name this scenario..."
              class="w-full sm:w-44 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] px-3 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
            <button
              type="button"
              data-testid="sandbox-save-btn"
              onClick={handleSavePreset}
              disabled={!presetName().trim()}
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-medium border border-[var(--md-sys-color-primary)]/40 bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] hover:brightness-105 disabled:opacity-45 disabled:cursor-not-allowed transition-all cursor-pointer flex-shrink-0 whitespace-nowrap"
            >
              <BookmarkPlus class="w-3 h-3" />
              <span>Save preset</span>
            </button>
          </div>

          <Show when={presetFeedback()}>
            {(msg) => (
              <span
                role="status"
                data-testid="sandbox-preset-feedback"
                class="text-[11px] font-medium text-[var(--md-sys-color-primary)]"
              >
                {msg()}
              </span>
            )}
          </Show>
        </div>

        <Show when={savedPresets().length > 0}>
          <div
            data-testid="sandbox-saved-presets"
            class="flex flex-wrap items-center gap-1.5 pt-0.5"
          >
            <span class="text-[10px] font-semibold uppercase tracking-wider text-[var(--md-sys-color-on-surface-variant)] mr-0.5">
              Saved:
            </span>
            <For each={savedPresets()}>
              {(preset) => (
                <div class="inline-flex items-center rounded-full border border-[var(--md-sys-color-primary)]/35 bg-[var(--md-sys-color-surface-container-high)] overflow-hidden">
                  <button
                    type="button"
                    data-testid={`sandbox-saved-preset-${preset.id}`}
                    data-preset-label={preset.label}
                    onClick={() => {
                      props.onChange({ ...preset.input });
                      flashFeedback(`Loaded "${preset.label}"`);
                    }}
                    class="pl-2.5 pr-1.5 py-0.5 text-[11px] font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] transition-colors cursor-pointer"
                  >
                    {preset.label}
                  </button>
                  <button
                    type="button"
                    data-testid={`sandbox-delete-preset-${preset.id}`}
                    aria-label={`Delete preset ${preset.label}`}
                    title={`Delete "${preset.label}"`}
                    onClick={() => handleDeletePreset(preset)}
                    class="pr-2 pl-1 py-0.5 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/50 transition-colors cursor-pointer"
                  >
                    <X class="w-3 h-3" />
                  </button>
                </div>
              )}
            </For>
          </div>
        </Show>
      </div>

      {/* Input Grid + Controls */}
      <div class="rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-4 space-y-3.5">
        <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
          <label class="block space-y-1">
            <span class="flex items-center justify-between text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <span>Creator Original Title</span>
              <span
                class={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold ${
                  CLICKBAIT_BADGE_CLASSES[props.metrics.originalSignals.label]
                }`}
              >
                {props.metrics.originalSignals.label} · {props.metrics.originalSignals.score}
              </span>
            </span>
            <input
              type="text"
              data-testid="sandbox-input-original"
              value={props.value.originalTitle}
              onInput={(e) => update('originalTitle', e.currentTarget.value)}
              placeholder="Enter original YouTube title..."
              class="w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
          </label>

          <label class="block space-y-1">
            <span class="flex items-center justify-between text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <span>Channel Name</span>
              <span class="text-[10px] font-mono">
                {props.metrics.originalTitle.length} orig chars
              </span>
            </span>
            <input
              type="text"
              data-testid="sandbox-input-channel"
              value={props.value.channel}
              onInput={(e) => update('channel', e.currentTarget.value)}
              placeholder="e.g. Chip Lab"
              class="w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
          </label>

          <label class="block space-y-1">
            <span class="flex items-center justify-between text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <span>DeArrow Crowd Title</span>
              <span class="text-[10px] font-mono">
                {props.metrics.hasDeArrow ? `${props.metrics.dearrowFormatted.length} chars` : 'none'}
              </span>
            </span>
            <input
              type="text"
              data-testid="sandbox-input-dearrow"
              value={props.value.dearrowTitle}
              onInput={(e) => update('dearrowTitle', e.currentTarget.value)}
              placeholder="Optional DeArrow crowd title..."
              class="w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
          </label>

          <label class="block space-y-1">
            <span class="flex items-center justify-between text-[11px] font-medium text-[var(--md-sys-color-on-surface-variant)]">
              <span>AI Summary Title</span>
              <span
                class={`text-[10px] font-mono ${
                  props.metrics.aiWithinLimit
                    ? 'text-[var(--md-sys-color-success)]'
                    : 'text-[var(--md-sys-color-error)] font-semibold'
                }`}
              >
                {props.value.aiTitle.trim().length}/150
              </span>
            </span>
            <input
              type="text"
              data-testid="sandbox-input-ai"
              value={props.value.aiTitle}
              onInput={(e) => update('aiTitle', e.currentTarget.value)}
              placeholder="Optional generated factual AI title..."
              class="w-full rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] px-3 py-2 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
          </label>
        </div>

        {/* Rule Controls */}
        <div class="pt-2 border-t border-[var(--md-sys-color-outline-variant)] flex flex-wrap items-center justify-between gap-3 text-xs">
          <div class="flex flex-wrap items-center gap-3">
            <label class="inline-flex items-center gap-1.5 cursor-pointer text-[var(--md-sys-color-on-surface)]">
              <input
                type="checkbox"
                data-testid="sandbox-toggle-dearrow"
                checked={props.value.dearrowSimulated}
                onChange={(e) => update('dearrowSimulated', e.currentTarget.checked)}
                class="rounded accent-[var(--md-sys-color-primary)] cursor-pointer"
              />
              <span>DeArrow installed</span>
            </label>
            <label class="inline-flex items-center gap-1.5 cursor-pointer text-[var(--md-sys-color-on-surface)]">
              <input
                type="checkbox"
                data-testid="sandbox-toggle-music"
                checked={props.value.isMusic}
                onChange={(e) => update('isMusic', e.currentTarget.checked)}
                class="rounded accent-[var(--md-sys-color-primary)] cursor-pointer"
              />
              <span>Music video</span>
            </label>
            <label class="inline-flex items-center gap-1.5 cursor-pointer text-[var(--md-sys-color-on-surface)]">
              <input
                type="checkbox"
                data-testid="sandbox-toggle-ai-made"
                checked={props.value.isAiGenerated}
                onChange={(e) => update('isAiGenerated', e.currentTarget.checked)}
                class="rounded accent-[var(--md-sys-color-primary)] cursor-pointer"
              />
              <span>AI-made video</span>
            </label>
          </div>

          <div class="flex flex-wrap items-center gap-3">
            <div class="flex items-center gap-1.5">
              <Sparkles class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
              <div
                role="group"
                aria-label="Sandbox global AI title mode"
                class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]"
              >
                <For each={SANDBOX_AI_MODES}>
                  {(opt) => (
                    <button
                      type="button"
                      data-sandbox-ai-mode={opt.id}
                      aria-pressed={props.value.altTitleMode === opt.id}
                      onClick={() => update('altTitleMode', opt.id)}
                      class={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                        props.value.altTitleMode === opt.id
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

            <div class="flex items-center gap-1.5">
              <Shield class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
              <div
                role="group"
                aria-label="Sandbox channel rule"
                class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-0.5 border border-[var(--md-sys-color-outline-variant)]"
              >
                <For each={SANDBOX_CHANNEL_RULES}>
                  {(opt) => (
                    <button
                      type="button"
                      data-sandbox-rule={opt.id}
                      aria-pressed={props.value.channelRule === opt.id}
                      onClick={() => update('channelRule', opt.id)}
                      class={`px-2 py-0.5 rounded-full text-[11px] font-medium transition-colors cursor-pointer ${
                        props.value.channelRule === opt.id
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
        </div>
      </div>

      {/* Live Winner Output Card */}
      <div
        data-testid="sandbox-result-trace"
        class="rounded-2xl border border-[var(--md-sys-color-primary)]/40 bg-[var(--md-sys-color-primary-container)]/20 p-4 space-y-2"
      >
        <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-semibold text-[var(--md-sys-color-primary)] uppercase tracking-wider text-[11px]">
              Winning Title: {props.metrics.effectiveDisplayMode.toUpperCase()}
            </span>
            <span class="text-[var(--md-sys-color-on-surface-variant)]" aria-hidden="true">
              ·
            </span>
            <span class="text-[var(--md-sys-color-on-surface-variant)]">
              DeArrow Verdict:{' '}
              <strong class="text-[var(--md-sys-color-on-surface)]">{verdictLabel()}</strong>
            </span>
          </div>
          <Show when={!props.metrics.aiWithinLimit && props.value.aiTitle.trim().length > 0}>
            <span class="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]">
              Exceeds 150-char cap
            </span>
          </Show>
        </div>
        <p
          data-testid="sandbox-active-title"
          class="text-sm font-semibold text-[var(--md-sys-color-on-surface)] leading-snug"
        >
          {props.activeTitle || 'Enter a title above to evaluate the rule trace.'}
        </p>
        <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
          {props.metrics.decisionReason}
        </p>
        <Show when={dearrowWasCleaned()}>
          <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] border-t border-[var(--md-sys-color-outline-variant)] pt-2">
            DeArrow formatted clean output:{' '}
            <span class="font-medium text-[var(--md-sys-color-on-surface)]">
              {props.metrics.dearrowFormatted}
            </span>
          </p>
        </Show>
      </div>

      {/* Live Word-Level Diffs */}
      <div class="grid grid-cols-1 gap-3">
        {props.renderDiffCard({
          testId: 'sandbox-diff-orig-dearrow',
          label: 'Original → DeArrow (formatted)',
          similarity: props.metrics.origVsDearrowSimilarity,
          diff: props.diffs.origToDearrow,
          emptyMessage: props.value.dearrowSimulated
            ? 'Enter a DeArrow crowd title above to see its diff and rewrite verdict.'
            : 'DeArrow installed toggle is currently off.'
        })}
        {props.renderDiffCard({
          testId: 'sandbox-diff-orig-ai',
          label: 'Original → AI Summary Title',
          similarity: props.metrics.origVsAiSimilarity,
          diff: props.diffs.origToAi,
          emptyMessage: 'Enter an AI summary title above to see its diff.'
        })}
      </div>
    </div>
  );
};
