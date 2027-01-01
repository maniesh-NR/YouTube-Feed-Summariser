import type { Component } from 'solid-js';

export const PodcastEmptySearchState: Component<{ onReset: () => void }> = (props) => (
  <div class="bg-[var(--md-sys-color-surface-container-low)] border border-dashed border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 text-center space-y-2 yt-podcast-search-empty">
    <p class="text-xs text-[var(--md-sys-color-on-surface-variant)]">
      No podcast turns match your current search, category, speaker, or topic filter.
    </p>
    <button
      type="button"
      onClick={props.onReset}
      class="px-3 py-1 rounded-full bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[11px] font-medium cursor-pointer"
    >
      Reset filters
    </button>
  </div>
);

export function scrollActivePodcastMatchIntoView(listEl: HTMLDivElement | undefined): void {
  if (!listEl) return;
  const card = listEl.querySelector('[data-active-match="true"]') as HTMLElement | null;
  if (!card || typeof card.scrollIntoView !== 'function') return;
  const reduced =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)')?.matches;
  try {
    card.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'nearest' });
  } catch {
    // Ignore in headless test DOMs
  }
}
