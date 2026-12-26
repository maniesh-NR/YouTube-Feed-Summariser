export type AppThemeMode = 'system' | 'light' | 'dark';
export type EffectiveTheme = 'light' | 'dark';

export function normalizeAppThemeMode(val: unknown): AppThemeMode {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'light' || s === 'dark' || s === 'system') {
    return s;
  }
  return 'system';
}

export function resolveEffectiveAppTheme(mode: unknown, systemPrefersDark: boolean): EffectiveTheme {
  const normalized = normalizeAppThemeMode(mode);
  if (normalized === 'light') return 'light';
  if (normalized === 'dark') return 'dark';
  return systemPrefersDark ? 'dark' : 'light';
}

export type UiFontFamily = 'system' | 'dm-sans' | 'serif' | 'mono';
export type UiDensity = 'compact' | 'comfortable' | 'relaxed';

export interface UiFormattingPrefs {
  fontFamily: UiFontFamily;
  fontSizePx: number;
  density: UiDensity;
}

export type GeneratedFontFamily = 'sans' | 'serif' | 'mono';
export type GeneratedParagraphSpacing = 'compact' | 'normal' | 'relaxed';

export interface GeneratedTextFormattingPrefs {
  fontFamily: GeneratedFontFamily;
  fontSizePx: number;
  lineHeight: number;
  paragraphSpacing: GeneratedParagraphSpacing;
  richFormatting: boolean;
}

export const DEFAULT_UI_FORMATTING_PREFS: UiFormattingPrefs = {
  fontFamily: 'system',
  fontSizePx: 14,
  density: 'comfortable'
};

export const DEFAULT_GENERATED_TEXT_PREFS: GeneratedTextFormattingPrefs = {
  fontFamily: 'sans',
  fontSizePx: 14,
  lineHeight: 1.6,
  paragraphSpacing: 'normal',
  richFormatting: true
};

export function normalizeUiFormattingPrefs(raw: unknown): UiFormattingPrefs {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const ff = String(obj.fontFamily || '').trim().toLowerCase();
  const fontFamily: UiFontFamily =
    ff === 'dm-sans' || ff === 'serif' || ff === 'mono' || ff === 'system' ? (ff as UiFontFamily) : 'system';
  const parsedSize = typeof obj.fontSizePx === 'number' ? obj.fontSizePx : parseFloat(String(obj.fontSizePx ?? ''));
  const fontSizePx = Number.isFinite(parsedSize) ? Math.max(11, Math.min(18, Math.round(parsedSize))) : 14;
  const den = String(obj.density || '').trim().toLowerCase();
  const density: UiDensity =
    den === 'compact' || den === 'comfortable' || den === 'relaxed' ? (den as UiDensity) : 'comfortable';
  return { fontFamily, fontSizePx, density };
}

export function normalizeGeneratedTextPrefs(raw: unknown): GeneratedTextFormattingPrefs {
  const obj = raw && typeof raw === 'object' && !Array.isArray(raw) ? (raw as Record<string, unknown>) : {};
  const ff = String(obj.fontFamily || '').trim().toLowerCase();
  const fontFamily: GeneratedFontFamily =
    ff === 'serif' || ff === 'mono' || ff === 'sans' ? (ff as GeneratedFontFamily) : 'sans';
  const parsedSize = typeof obj.fontSizePx === 'number' ? obj.fontSizePx : parseFloat(String(obj.fontSizePx ?? ''));
  const fontSizePx = Number.isFinite(parsedSize) ? Math.max(12, Math.min(22, Math.round(parsedSize))) : 14;
  const parsedLh = typeof obj.lineHeight === 'number' ? obj.lineHeight : parseFloat(String(obj.lineHeight ?? ''));
  const lineHeight = Number.isFinite(parsedLh)
    ? Math.max(1.3, Math.min(2.0, Math.round(parsedLh * 100) / 100))
    : 1.6;
  const sp = String(obj.paragraphSpacing || '').trim().toLowerCase();
  const paragraphSpacing: GeneratedParagraphSpacing =
    sp === 'compact' || sp === 'normal' || sp === 'relaxed' ? (sp as GeneratedParagraphSpacing) : 'normal';
  const richFormatting = obj.richFormatting === false || obj.richFormatting === 'false' ? false : true;
  return { fontFamily, fontSizePx, lineHeight, paragraphSpacing, richFormatting };
}

export function resolveFormattingCssVars(
  uiRaw: unknown,
  genRaw: unknown
): {
  ui: UiFormattingPrefs;
  gen: GeneratedTextFormattingPrefs;
  vars: Record<string, string>;
} {
  const ui = normalizeUiFormattingPrefs(uiRaw);
  const gen = normalizeGeneratedTextPrefs(genRaw);

  const uiFontMap: Record<UiFontFamily, string> = {
    system: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    'dm-sans': '"DM Sans", "Plus Jakarta Sans", system-ui, sans-serif',
    serif: '"Georgia", "Source Serif 4", Cambria, "Times New Roman", serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  };
  const genFontMap: Record<GeneratedFontFamily, string> = {
    sans: '"DM Sans", "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
    serif: '"Georgia", "Source Serif 4", Cambria, "Times New Roman", serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace'
  };
  const densityPadMap: Record<UiDensity, string> = {
    compact: '8px',
    comfortable: '12px',
    relaxed: '16px'
  };
  const paraGapMap: Record<GeneratedParagraphSpacing, string> = {
    compact: '6px',
    normal: '11px',
    relaxed: '18px'
  };

  return {
    ui,
    gen,
    vars: {
      '--yt-ui-font': uiFontMap[ui.fontFamily],
      '--yt-ui-font-size': `${ui.fontSizePx}px`,
      '--yt-ui-density-pad': densityPadMap[ui.density],
      '--yt-gen-font': genFontMap[gen.fontFamily],
      '--yt-gen-font-size': `${gen.fontSizePx}px`,
      '--yt-gen-line-height': String(gen.lineHeight),
      '--yt-gen-para-gap': paraGapMap[gen.paragraphSpacing]
    }
  };
}
