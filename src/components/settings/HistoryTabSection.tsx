import { Clock } from 'lucide-solid';
import type { HistoryTabVisibility } from '../../utils/userscript-helpers';
import type { HistoryTabSectionProps } from './types';

export function HistoryTabSection(props: HistoryTabSectionProps) {
  return (
    <section
      data-settings-cat="history"
      class="bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl p-4 space-y-4 yt-settings-section-card"
    >
      <h3 class="text-xs font-semibold uppercase tracking-wider text-[var(--md-sys-color-primary)] flex items-center gap-1.5">
        <Clock class="w-3.5 h-3.5" />
        <span>History &amp; Lower-Right Dock</span>
      </h3>

      <label class="flex items-center justify-between gap-3 text-xs cursor-pointer select-none">
        <span class="font-medium text-[var(--md-sys-color-on-surface)]">
          Show History tab in the lower-right of the page
        </span>
        <input
          type="checkbox"
          aria-label="Show History tab in the lower-right of the page"
          data-setting="show-history-bottom-tab"
          checked={props.showHistoryBottomTab}
          onChange={(e) => props.onSetShowHistoryBottomTab(e.currentTarget.checked)}
          class="rounded accent-[var(--md-sys-color-primary)] yt-show-history-tab-checkbox"
        />
      </label>

      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div class="text-xs font-medium text-[var(--md-sys-color-on-surface)]">
            History Dock Page Visibility Scope
          </div>
          <div class="text-[11px] text-[var(--md-sys-color-on-surface-variant)]">
            Choose between Home feed only or showing the History dock pill on every YouTube page
          </div>
        </div>
        <div
          class="inline-flex items-center bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-full p-1 gap-1 shrink-0"
          role="group"
          aria-label="History Dock Page Scope"
        >
          {(
            [
              { id: 'all_pages', label: 'Every Page' },
              { id: 'home_only', label: 'Home Feed Only' }
            ] as const
          ).map((opt) => {
            const active = props.historyPageScope === opt.id;
            return (
              <button
                type="button"
                data-history-scope={opt.id}
                aria-pressed={active}
                onClick={() => props.onSetHistoryPageScope(opt.id)}
                class={`yt-history-scope-btn px-3 py-1 rounded-full text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] font-semibold active'
                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
        <label class="flex flex-col gap-1 text-xs">
          <span class="text-[var(--md-sys-color-on-surface-variant)] font-medium">
            History dock display condition
          </span>
          <select
            aria-label="History dock visibility setting"
            data-setting="history-tab-visibility"
            value={props.historyTabVisibility}
            onChange={(e) => props.onSetHistoryTabVisibility(e.currentTarget.value as HistoryTabVisibility)}
            class="m3-select bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <option value="always">Always show when saved</option>
            <option value="with_tabs">Only when other tabs are open</option>
            <option value="never">Hidden (launcher &amp; windows only)</option>
          </select>
        </label>

        <div class="flex items-center justify-between gap-2 flex-wrap">
          <div class="flex items-center gap-1.5 text-xs">
            <span class="text-[var(--md-sys-color-on-surface-variant)]">Preview page:</span>
            <button
              type="button"
              data-settings-sim-page={props.isVideoPage ? 'home' : 'video'}
              onClick={() => props.onSetCurrentSimPage(props.isVideoPage ? '/' : '/watch?v=D_clickbait_chip')}
              class="px-2.5 py-1 rounded-full border border-[var(--md-sys-color-outline-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] text-xs cursor-pointer"
            >
              {props.isVideoPage ? 'Video Page (/watch)' : 'Home Feed (/)'}
            </button>
          </div>

          <button
            type="button"
            onClick={(e) => props.onClearAllHistory(e.currentTarget)}
            disabled={props.closedSummariesCount === 0}
            class="px-3 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] text-xs font-medium text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)] hover:text-[var(--md-sys-color-on-error-container)] disabled:opacity-40 cursor-pointer yt-settings-clear-history-btn"
          >
            Clear All History ({props.closedSummariesCount})
          </button>
        </div>
      </div>
    </section>
  );
}
