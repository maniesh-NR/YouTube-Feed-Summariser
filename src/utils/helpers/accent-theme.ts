type EffectiveTheme = 'light' | 'dark';

export interface PastelAccentPreset {
  id: string;
  name: string;
  hex: string;
}

export const PASTEL_ACCENT_PRESETS: PastelAccentPreset[] = [
  { id: 'powder-blue', name: 'Powder Blue', hex: '#93C5FD' },
  { id: 'periwinkle', name: 'Periwinkle', hex: '#A5B4FC' },
  { id: 'soft-lavender', name: 'Soft Lavender', hex: '#C4B5FD' },
  { id: 'orchid-pink', name: 'Orchid Pink', hex: '#F0ABFC' },
  { id: 'blush-rose', name: 'Blush Rose', hex: '#FDA4AF' },
  { id: 'warm-peach', name: 'Warm Peach', hex: '#FDBA74' },
  { id: 'buttercream', name: 'Buttercream', hex: '#FDE047' },
  { id: 'mint-sage', name: 'Mint Sage', hex: '#86EFAC' },
  { id: 'seafoam', name: 'Seafoam', hex: '#6EE7B7' },
  { id: 'ice-aqua', name: 'Ice Aqua', hex: '#67E8F9' },
  { id: 'sky-mist', name: 'Sky Mist', hex: '#7DD3FC' },
  { id: 'dusty-lilac', name: 'Dusty Lilac', hex: '#D8B4FE' }
];

export const ACCENT_CSS_VAR_KEYS = [
  '--md-sys-color-primary',
  '--md-sys-color-on-primary',
  '--md-sys-color-primary-container',
  '--md-sys-color-on-primary-container',
  '--md-sys-color-secondary-container',
  '--md-sys-color-on-secondary-container',
  '--yt-spec-call-to-action',
  '--yt-spec-10-percent-layer',
  '--yt-accent-tint',
  '--yt-accent-tint-strong',
  '--yt-accent-border',
  '--yt-accent-border-strong'
] as const;

export function normalizeAccentColorHex(raw: unknown): string {
  const s = String(raw || '').trim();
  if (!s || s.toLowerCase() === 'default') return '';
  const m6 = /^#?([0-9a-f]{6})$/i.exec(s);
  if (m6) return `#${m6[1].toUpperCase()}`;
  const m3 = /^#?([0-9a-f]{3})$/i.exec(s);
  if (m3) {
    const [r, g, b] = m3[1].split('');
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return '';
}

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = normalizeAccentColorHex(hex);
  if (!clean) return null;
  const n = parseInt(clean.slice(1), 16);
  return {
    r: (n >> 16) & 255,
    g: (n >> 8) & 255,
    b: n & 255
  };
}

export function rgbToHex(r: number, g: number, b: number): string {
  const clampByte = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    [clampByte(r), clampByte(g), clampByte(b)]
      .map((v) => v.toString(16).padStart(2, '0'))
      .join('')
      .toUpperCase()
  );
}

export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  const rn = Math.max(0, Math.min(255, r)) / 255;
  const gn = Math.max(0, Math.min(255, g)) / 255;
  const bn = Math.max(0, Math.min(255, b)) / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) {
    return { h: 0, s: 0, l: Math.round(l * 100) };
  }
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return {
    h: Math.round((h / 6) * 360) % 360,
    s: Math.round(s * 100),
    l: Math.round(l * 100)
  };
}

export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((Number(h) || 0) % 360 + 360) % 360;
  const sat = Math.max(0, Math.min(100, Number(s) || 0)) / 100;
  const lit = Math.max(0, Math.min(100, Number(l) || 0)) / 100;
  const a = sat * Math.min(lit, 1 - lit);
  const f = (n: number) => {
    const k = (n + hue / 30) % 12;
    const color = lit - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(255 * color);
  };
  return rgbToHex(f(0), f(8), f(4));
}

export function getRelativeLuminance(hex: string): number {
  const rgb = hexToRgb(hex);
  if (!rgb) return 0;
  const linear = [rgb.r, rgb.g, rgb.b].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

export function getContrastRatio(hexA: string, hexB: string): number {
  const l1 = getRelativeLuminance(hexA);
  const l2 = getRelativeLuminance(hexB);
  const bright = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (bright + 0.05) / (dark + 0.05);
}

export function colorWheelPointToHex(nx: number, ny: number, lightness = 76): string {
  const x = Number.isFinite(nx) ? nx : 0;
  const y = Number.isFinite(ny) ? ny : 0;
  const radius = Math.min(1, Math.hypot(x, y));
  const deg = ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
  const sat = Math.round(radius * 100);
  const lit = Math.max(40, Math.min(92, lightness));
  return hslToHex(deg, sat, lit);
}

export function hexToColorWheelPoint(hex: string): { nx: number; ny: number } {
  const rgb = hexToRgb(hex);
  if (!rgb) return { nx: 0, ny: 0 };
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const r = Math.max(0, Math.min(1, hsl.s / 100));
  const rad = (hsl.h * Math.PI) / 180;
  return {
    nx: Number((r * Math.cos(rad)).toFixed(4)),
    ny: Number((r * Math.sin(rad)).toFixed(4))
  };
}

export interface MaterialAccentPalette {
  seedHex: string;
  primary: string;
  onPrimary: string;
  primaryContainer: string;
  onPrimaryContainer: string;
  secondaryContainer: string;
  onSecondaryContainer: string;
  tintSoft: string;
  tintStrong: string;
  borderSoft: string;
  borderStrong: string;
}

export function resolveMaterialAccentPalette(
  accentHex: unknown,
  effectiveTheme: EffectiveTheme
): MaterialAccentPalette | null {
  const seedHex = normalizeAccentColorHex(accentHex);
  if (!seedHex) return null;
  const rgb = hexToRgb(seedHex);
  if (!rgb) return null;
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  const isLight = effectiveTheme === 'light';

  let primary = seedHex;
  let onPrimary = '#FFFFFF';
  let primaryContainer = seedHex;
  let onPrimaryContainer = '#0F172A';
  let secondaryContainer = seedHex;
  let onSecondaryContainer = '#0F172A';

  if (isLight) {
    const sat = Math.min(90, Math.max(hsl.s < 8 ? 0 : 48, hsl.s));
    let lit = 40;
    primary = hslToHex(hsl.h, sat, lit);
    while (
      lit > 16 &&
      (getContrastRatio(primary, '#FFFFFF') < 4.7 || getContrastRatio(primary, '#F3F3FA') < 4.55)
    ) {
      lit -= 2;
      primary = hslToHex(hsl.h, sat, lit);
    }
    onPrimary = getContrastRatio(primary, '#FFFFFF') >= getContrastRatio(primary, '#111318') ? '#FFFFFF' : '#111318';

    primaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(92, Math.max(58, hsl.s)), 89);
    onPrimaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(85, Math.max(48, hsl.s)), 15);
    if (getContrastRatio(onPrimaryContainer, primaryContainer) < 7.0) {
      onPrimaryContainer = '#0F172A';
    }

    secondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 8 : Math.min(58, Math.max(28, hsl.s * 0.65)), 90);
    onSecondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(68, Math.max(36, hsl.s * 0.6)), 18);
    if (getContrastRatio(onSecondaryContainer, secondaryContainer) < 6.5) {
      onSecondaryContainer = '#111318';
    }
  } else {
    const sat = hsl.s < 8 ? 8 : Math.min(92, Math.max(52, hsl.s));
    let lit = Math.max(72, Math.min(86, hsl.l >= 68 && hsl.l <= 88 ? hsl.l : 78));
    primary = hslToHex(hsl.h, sat, lit);
    while (lit < 90 && getContrastRatio(primary, '#282A31') < 5.2) {
      lit += 2;
      primary = hslToHex(hsl.h, sat, lit);
    }
    const darkInk = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(82, Math.max(42, sat)), 13);
    onPrimary = getContrastRatio(primary, darkInk) >= 7.0 ? darkInk : '#090D12';

    primaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(72, Math.max(34, sat * 0.78)), 25);
    onPrimaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(94, Math.max(62, sat)), 90);
    if (getContrastRatio(onPrimaryContainer, primaryContainer) < 6.0) {
      onPrimaryContainer = '#F8FAFC';
    }

    secondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 10 : Math.min(48, Math.max(22, sat * 0.5)), 27);
    onSecondaryContainer = hslToHex(hsl.h, hsl.s < 8 ? 12 : Math.min(84, Math.max(46, sat * 0.72)), 90);
    if (getContrastRatio(onSecondaryContainer, secondaryContainer) < 6.0) {
      onSecondaryContainer = '#F8FAFC';
    }
  }

  const pRgb = hexToRgb(primary) || rgb;
  return {
    seedHex,
    primary,
    onPrimary,
    primaryContainer,
    onPrimaryContainer,
    secondaryContainer,
    onSecondaryContainer,
    tintSoft: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${isLight ? '0.12' : '0.16'})`,
    tintStrong: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, ${isLight ? '0.20' : '0.24'})`,
    borderSoft: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.48)`,
    borderStrong: `rgba(${pRgb.r}, ${pRgb.g}, ${pRgb.b}, 0.68)`
  };
}

export function resolveAccentCssVars(
  accentHex: unknown,
  effectiveTheme: EffectiveTheme
): Record<string, string> {
  const palette = resolveMaterialAccentPalette(accentHex, effectiveTheme);
  if (!palette) return {};
  return {
    '--md-sys-color-primary': palette.primary,
    '--md-sys-color-on-primary': palette.onPrimary,
    '--md-sys-color-primary-container': palette.primaryContainer,
    '--md-sys-color-on-primary-container': palette.onPrimaryContainer,
    '--md-sys-color-secondary-container': palette.secondaryContainer,
    '--md-sys-color-on-secondary-container': palette.onSecondaryContainer,
    '--yt-spec-call-to-action': palette.primary,
    '--yt-spec-10-percent-layer': palette.tintSoft,
    '--yt-accent-tint': palette.tintSoft,
    '--yt-accent-tint-strong': palette.tintStrong,
    '--yt-accent-border': palette.borderSoft,
    '--yt-accent-border-strong': palette.borderStrong
  };
}
