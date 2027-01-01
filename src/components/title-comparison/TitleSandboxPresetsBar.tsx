import { For, Show, createSignal, onCleanup, type Component } from 'solid-js';
import { BookmarkPlus, Download, RotateCcw, X } from 'lucide-solid';
import type { TitleSandboxInput, TitleSandboxPreset } from '../../utils/title-comparison';
import {
  TITLE_SANDBOX_PRESETS,
  deleteSandboxPreset,
  loadSavedSandboxPresets,
  persistSavedSandboxPresets,
  saveSandboxPreset
} from '../../utils/title-comparison';

export interface TitleSandboxPresetsBarProps {
  value: TitleSandboxInput;
  onChange: (next: TitleSandboxInput) => void;
  onLoadActiveVideo: () => void;
  hasActiveVideo: boolean;
}

export const TitleSandboxPresetsBar: Component<TitleSandboxPresetsBarProps> = (props) => {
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

  return (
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
  );
};
