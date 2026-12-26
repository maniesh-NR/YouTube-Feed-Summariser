import { Monitor, Moon, Palette, RotateCcw, Sun, Type } from 'lucide-solid';
import {
  DEFAULT_GENERATED_TEXT_PREFS,
  DEFAULT_UI_FORMATTING_PREFS,
  PASTEL_ACCENT_PRESETS,
  hexToRgb,
  hslToHex,
  normalizeAccentColorHex,
  rgbToHsl,
  type GeneratedFontFamily,
  type GeneratedParagraphSpacing,
  type UiDensity,
  type UiFontFamily
} from '../../utils/userscript-helpers';
import type { AppearanceTabSectionProps } from './types';

export function AppearanceTabSection(props: AppearanceTabSectionProps) {
  return (
    <section
      data-settings-cat="appearance"
      class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 space-y-4 yt-settings-section-card"
    >
      <div class="flex items-center justify-between gap-2 flex-wrap">
        <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)] flex items-center gap-1.5">
          <Type class="w-3.5 h-3.5" />
          <span>Appearance &amp; Typography</span>
        </h3>
        <span class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] tabular-nums">
          Active: {props.effectiveTheme === 'dark' ? 'Dark' : 'Light'}
        </span>
      </div>

      {/* UI Accent Color: Color Wheel + 12 Pastel Swatches (top of Appearance & All Settings) */}
      <div
        data-testid="sim-accent-picker"
        class="bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-3.5 space-y-3"
      >
        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-2 text-xs font-medium text-[var(--md-sys-color-on-surface)]">
            <Palette class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
            <span>UI Accent Color (Wheel &amp; 12 Pastel Presets)</span>
          </div>
          <div class="flex items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 text-[11px] font-mono px-2 py-0.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)]"
              title="Active UI Primary Token"
            >
              <span
                class="w-2.5 h-2.5 rounded-full border border-white/40"
                style={{ 'background-color': 'var(--md-sys-color-primary)' }}
              />
              <span>{props.normalizedAccent || 'Default Blue'}</span>
            </span>
            <button
              type="button"
              data-action="reset-accent"
              onClick={() => {
                props.setHexDraft(null);
                props.onChangeUiAccentColor('');
              }}
              disabled={!props.normalizedAccent}
              class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 cursor-pointer"
            >
              Reset Accent
            </button>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row items-center gap-4">
          <div
            ref={(el) => {
              props.wheelRef.current = el;
            }}
            data-testid="sim-accent-color-wheel"
            role="slider"
            tabindex={0}
            aria-label="UI Accent Color Wheel"
            aria-valuetext={props.normalizedAccent || 'Default Blue'}
            title="Click or drag anywhere on the wheel to pick an accent hue"
            onMouseDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              props.pickAccentAtClientPos(e.clientX, e.clientY);
              const onMove = (ev: MouseEvent) => props.pickAccentAtClientPos(ev.clientX, ev.clientY);
              const onUp = () => {
                document.removeEventListener('mousemove', onMove);
                document.removeEventListener('mouseup', onUp);
              };
              document.addEventListener('mousemove', onMove);
              document.addEventListener('mouseup', onUp);
            }}
            onKeyDown={(e) => {
              if (
                e.key === 'ArrowRight' ||
                e.key === 'ArrowLeft' ||
                e.key === 'ArrowUp' ||
                e.key === 'ArrowDown'
              ) {
                e.preventDefault();
                const base = props.normalizedAccent || '#93C5FD';
                const rgb = hexToRgb(base) || { r: 147, g: 197, b: 253 };
                const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
                const nextH =
                  (hsl.h + (e.key === 'ArrowRight' ? 15 : e.key === 'ArrowLeft' ? -15 : 0) + 360) % 360;
                const nextS = Math.max(
                  10,
                  Math.min(100, hsl.s + (e.key === 'ArrowUp' ? 10 : e.key === 'ArrowDown' ? -10 : 0))
                );
                props.setHexDraft(null);
                props.onChangeUiAccentColor(hslToHex(nextH, nextS, 76));
              }
            }}
            class="relative w-32 h-32 rounded-full flex-shrink-0 cursor-crosshair border-2 border-[var(--md-sys-color-outline-variant)] shadow-inner select-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)]"
            style={{
              background:
                'radial-gradient(circle closest-side, #ffffff 0%, rgba(255,255,255,0) 100%), conic-gradient(from 90deg, #ff0000 0deg, #ffff00 60deg, #00ff00 120deg, #00ffff 180deg, #0000ff 240deg, #ff00ff 300deg, #ff0000 360deg)'
            }}
          >
            <div
              data-testid="sim-accent-wheel-thumb"
              class="absolute w-3.5 h-3.5 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,0.65)] pointer-events-none -translate-x-1/2 -translate-y-1/2"
              style={{
                left: `${((0.5 + props.wheelPoint.nx * 0.5) * 100).toFixed(2)}%`,
                top: `${((0.5 + props.wheelPoint.ny * 0.5) * 100).toFixed(2)}%`,
                'background-color': props.normalizedAccent || '#93C5FD'
              }}
            />
          </div>

          <div class="flex-1 w-full space-y-3 min-w-0">
            <div
              class="grid grid-cols-6 gap-2"
              role="group"
              aria-label="12 Preset Pastel Colors"
              data-testid="sim-pastel-swatches"
            >
              {PASTEL_ACCENT_PRESETS.map((preset) => {
                const active = props.normalizedAccent === preset.hex;
                return (
                  <button
                    type="button"
                    data-accent-hex={preset.hex}
                    data-accent-id={preset.id}
                    aria-label={`Pastel accent ${preset.name} (${preset.hex})`}
                    aria-pressed={active}
                    title={`${preset.name} (${preset.hex})`}
                    onClick={() => {
                      props.setHexDraft(null);
                      props.onChangeUiAccentColor(preset.hex);
                    }}
                    style={{ 'background-color': preset.hex }}
                    class={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer hover:scale-110 ${
                      active
                        ? 'border-[var(--md-sys-color-on-surface)] ring-2 ring-[var(--md-sys-color-primary)] scale-110 shadow-md'
                        : 'border-white/40 dark:border-white/25'
                    }`}
                  />
                );
              })}
            </div>

            <div class="flex items-center gap-2">
              <input
                type="color"
                aria-label="Native UI Accent Color Picker"
                data-testid="sim-accent-native-input"
                value={props.normalizedAccent || '#93C5FD'}
                onInput={(e) => {
                  props.setHexDraft(null);
                  props.onChangeUiAccentColor(e.currentTarget.value);
                }}
                class="w-9 h-7 p-0.5 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-transparent cursor-pointer"
              />
              <input
                type="text"
                aria-label="UI Accent Hex Code"
                data-testid="sim-accent-hex-input"
                value={props.hexDraft ?? (props.normalizedAccent || 'Default (#a3c9ff)')}
                onFocus={() => props.setHexDraft(props.normalizedAccent || '')}
                onInput={(e) => props.setHexDraft(e.currentTarget.value)}
                onBlur={() => {
                  if (props.hexDraft === null) return;
                  const raw = (props.hexDraft ?? '').trim();
                  props.setHexDraft(null);
                  if (!raw || raw.toLowerCase().startsWith('default')) {
                    props.onChangeUiAccentColor('');
                    return;
                  }
                  const parsed = normalizeAccentColorHex(raw);
                  if (parsed) props.onChangeUiAccentColor(parsed);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.currentTarget.blur();
                  }
                }}
                placeholder="#93C5FD"
                class="flex-1 min-w-0 font-mono text-xs bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1 text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
              />
            </div>
          </div>
        </div>
      </div>

      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <span class="text-xs font-medium text-[var(--md-sys-color-on-surface)]">Material You UI Theme</span>
        <div
          class="inline-flex items-center bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full p-1 gap-1"
          role="group"
          aria-label="Settings Material You theme selector"
        >
          {(
            [
              { id: 'system', label: 'System', Icon: Monitor },
              { id: 'light', label: 'Light', Icon: Sun },
              { id: 'dark', label: 'Dark', Icon: Moon }
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = props.appThemeMode === id;
            return (
              <button
                type="button"
                data-app-theme={id}
                aria-pressed={active}
                onClick={() => props.onSetAppThemeMode(id)}
                class={`yt-app-theme-btn inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)]'
                }`}
              >
                <Icon class="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">UI Font Family</span>
          <select
            aria-label="UI Font Family"
            data-setting="ui-font-family"
            value={props.uiFormatting.fontFamily}
            onChange={(e) => props.onChangeUiFormatting({ fontFamily: e.currentTarget.value as UiFontFamily })}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="system">System Default (DM Sans)</option>
            <option value="dm-sans">DM Sans / Geometric</option>
            <option value="serif">Editorial Serif</option>
            <option value="mono">Monospace Technical</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium flex items-center justify-between">
            <span>UI Font Size</span>
            <span class="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
              {props.uiFormatting.fontSizePx}px
            </span>
          </span>
          <input
            type="range"
            aria-label="UI Font Size"
            data-setting="ui-font-size"
            min={11}
            max={18}
            step={1}
            value={props.uiFormatting.fontSizePx}
            onInput={(e) => props.onChangeUiFormatting({ fontSizePx: Number(e.currentTarget.value) })}
            class="accent-[var(--md-sys-color-primary)] cursor-pointer mt-2"
          />
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">UI Density</span>
          <select
            aria-label="UI Density"
            data-setting="ui-density"
            value={props.uiFormatting.density}
            onChange={(e) => props.onChangeUiFormatting({ density: e.currentTarget.value as UiDensity })}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="compact">Compact (8px pad)</option>
            <option value="comfortable">Comfortable (12px pad)</option>
            <option value="relaxed">Relaxed (16px pad)</option>
          </select>
        </label>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Summary Font</span>
          <select
            aria-label="Generated Summary Font"
            data-setting="gen-font-family"
            value={props.genFormatting.fontFamily}
            onChange={(e) => props.onChangeGenFormatting({ fontFamily: e.currentTarget.value as GeneratedFontFamily })}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="sans">Modern Sans (DM Sans)</option>
            <option value="serif">Reading Serif (Georgia)</option>
            <option value="mono">Fixed Code (JetBrains Mono)</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Paragraph Spacing</span>
          <select
            aria-label="Generated Paragraph Spacing"
            data-setting="gen-paragraph-spacing"
            value={props.genFormatting.paragraphSpacing}
            onChange={(e) =>
              props.onChangeGenFormatting({ paragraphSpacing: e.currentTarget.value as GeneratedParagraphSpacing })
            }
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="compact">Compact (6px gap)</option>
            <option value="normal">Normal (11px gap)</option>
            <option value="relaxed">Relaxed (18px gap)</option>
          </select>
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium flex items-center justify-between">
            <span>Generated Text Size</span>
            <span class="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
              {props.genFormatting.fontSizePx}px
            </span>
          </span>
          <input
            type="range"
            aria-label="Generated Text Size"
            data-setting="gen-font-size"
            min={12}
            max={22}
            step={1}
            value={props.genFormatting.fontSizePx}
            onInput={(e) => props.onChangeGenFormatting({ fontSizePx: Number(e.currentTarget.value) })}
            class="accent-[var(--md-sys-color-primary)] cursor-pointer mt-1"
          />
        </label>

        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium flex items-center justify-between">
            <span>Line Height</span>
            <span class="font-mono tabular-nums text-[var(--md-sys-color-primary)] font-semibold">
              {props.genFormatting.lineHeight.toFixed(2)}
            </span>
          </span>
          <input
            type="range"
            aria-label="Generated Line Height"
            data-setting="gen-line-height"
            min={1.3}
            max={2.0}
            step={0.05}
            value={props.genFormatting.lineHeight}
            onInput={(e) => props.onChangeGenFormatting({ lineHeight: Number(e.currentTarget.value) })}
            class="accent-[var(--md-sys-color-primary)] cursor-pointer mt-1"
          />
        </label>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">Default Reader View Theme</span>
          <select
            aria-label="Default Reader View Theme"
            data-setting="default-readability-theme"
            value={props.defaultReadabilityTheme}
            onChange={(e) =>
              props.onSetDefaultReadabilityTheme(e.currentTarget.value as 'system' | 'light' | 'sepia' | 'dark')
            }
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="system">System / Match UI</option>
            <option value="light">Light</option>
            <option value="sepia">Sepia</option>
            <option value="dark">Dark</option>
          </select>
        </label>

        <label class="flex items-center gap-2.5 text-xs cursor-pointer select-none pt-4">
          <input
            type="checkbox"
            data-setting="default-sync-yt-theme"
            checked={props.defaultSyncYouTubeTheme}
            onChange={(e) => props.onSetDefaultSyncYouTubeTheme(e.currentTarget.checked)}
            class="rounded accent-[var(--md-sys-color-primary)]"
          />
          <span class="text-[var(--md-sys-color-on-surface)] font-medium">
            Sync Reader View with YouTube Dark/Light mode
          </span>
        </label>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
        <label class="flex items-center gap-2 text-xs cursor-pointer select-none">
          <input
            type="checkbox"
            data-setting="gen-rich-formatting"
            checked={props.genFormatting.richFormatting}
            onChange={(e) => props.onChangeGenFormatting({ richFormatting: e.currentTarget.checked })}
            class="rounded accent-[var(--md-sys-color-primary)]"
          />
          <span class="text-[var(--md-sys-color-on-surface)] font-medium">
            Rich Markdown formatting (uncheck for plain-text paragraphs)
          </span>
        </label>

        <button
          type="button"
          onClick={props.onResetFormattingDefaults}
          disabled={
            props.uiFormatting.fontFamily === DEFAULT_UI_FORMATTING_PREFS.fontFamily &&
            props.uiFormatting.fontSizePx === DEFAULT_UI_FORMATTING_PREFS.fontSizePx &&
            props.uiFormatting.density === DEFAULT_UI_FORMATTING_PREFS.density &&
            props.genFormatting.fontFamily === DEFAULT_GENERATED_TEXT_PREFS.fontFamily &&
            props.genFormatting.fontSizePx === DEFAULT_GENERATED_TEXT_PREFS.fontSizePx &&
            props.genFormatting.lineHeight === DEFAULT_GENERATED_TEXT_PREFS.lineHeight &&
            props.genFormatting.paragraphSpacing === DEFAULT_GENERATED_TEXT_PREFS.paragraphSpacing &&
            props.genFormatting.richFormatting === DEFAULT_GENERATED_TEXT_PREFS.richFormatting
          }
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] disabled:opacity-40 transition-colors cursor-pointer yt-reset-formatting-btn"
        >
          <RotateCcw class="w-3 h-3" />
          <span>Reset Formatting Defaults</span>
        </button>
      </div>
    </section>
  );
}
