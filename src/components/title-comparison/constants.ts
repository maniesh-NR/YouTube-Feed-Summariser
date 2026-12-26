export const CLICKBAIT_BADGE_CLASSES = {
  Clean: 'bg-[var(--md-sys-color-success-container)] text-[var(--md-sys-color-on-success-container)]',
  Mild: 'bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)]',
  Clickbait: 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
} as const;

export const CHANNEL_RULE_OPTIONS: ReadonlyArray<{ id: 'default' | 'exempt' | 'force_ai'; label: string }> = [
  { id: 'default', label: 'Default' },
  { id: 'exempt', label: 'Exempt' },
  { id: 'force_ai', label: 'Always AI' }
];

export function formatComparisonPct(val: number | null): string {
  return val === null ? 'N/A' : `${Math.round(val * 100)}%`;
}
