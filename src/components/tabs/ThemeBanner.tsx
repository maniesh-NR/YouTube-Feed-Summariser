import { For } from 'solid-js';
import { Monitor, Moon, Sun } from 'lucide-solid';
import type { AppThemeMode } from '../../utils/userscript-helpers';

const THEME_OPTIONS = [
  { id: 'system', label: 'System', Icon: Monitor },
  { id: 'light', label: 'Light', Icon: Sun },
  { id: 'dark', label: 'Dark', Icon: Moon }
] as const;

export function ThemeBanner(props: {
  appThemeMode: AppThemeMode;
  onSetAppThemeMode: (mode: AppThemeMode) => void;
}) {
  return (
    <div class="flex flex-wrap items-center justify-between gap-3 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl px-4 py-3">
      <div>
        <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface)]">Material You UI Theme</span>
        <span class="text-xs text-[var(--md-sys-color-on-surface-variant)] ml-2">
          Matches System, Light, or Dark across simulator &amp; userscript
        </span>
      </div>
      <div
        role="group"
        aria-label="Material You Theme Mode"
        class="inline-flex items-center rounded-full bg-[var(--md-sys-color-surface-container-high)] p-1 border border-[var(--md-sys-color-outline-variant)]"
      >
        <For each={THEME_OPTIONS}>
          {(opt) => {
            const Icon = opt.Icon;
            return (
              <button
                type="button"
                data-app-theme-option={opt.id}
                aria-pressed={props.appThemeMode === opt.id}
                onClick={() => props.onSetAppThemeMode(opt.id)}
                class={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  props.appThemeMode === opt.id
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                <Icon class="w-3.5 h-3.5" />
                <span>{opt.label}</span>
              </button>
            );
          }}
        </For>
      </div>
    </div>
  );
}
