import { For, Show, type Component } from 'solid-js';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-solid';
import { splitTextByHighlightTokens } from '../../utils/userscript-helpers';

export const FollowUpHighlightedText: Component<{ text: string; query: string }> = (props) => (
  <For each={splitTextByHighlightTokens(props.text, props.query)}>
    {(seg) =>
      seg.match ? (
        <mark
          data-testid="followup-search-highlight"
          class="yt-thread-highlight bg-[var(--md-sys-color-warning-container)] text-[var(--md-sys-color-on-warning-container)] rounded-xs px-0.5 font-semibold"
        >
          {seg.text}
        </mark>
      ) : (
        <>{seg.text}</>
      )
    }
  </For>
);

interface FollowUpThreadSearchBarProps {
  query: string;
  totalMatches: number;
  summaryText: string;
  onChangeQuery: (val: string) => void;
  onStepMatch: (delta: number) => void;
}

export const FollowUpThreadSearchBar: Component<FollowUpThreadSearchBarProps> = (props) => {
  let inputEl: HTMLInputElement | undefined;
  const hasQuery = () => props.query.trim().length > 0;

  return (
    <div
      class="flex items-center gap-1.5 bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-xl px-2 py-1 text-xs yt-thread-search-bar"
      role="search"
      aria-label="Search follow-up discussion"
    >
      <Search class="w-3 h-3 text-[var(--md-sys-color-on-surface-variant)] shrink-0 pointer-events-none" />
      <input
        ref={(el) => {
          inputEl = el;
        }}
        type="text"
        data-testid="followup-search-input"
        value={props.query}
        onInput={(e) => props.onChangeQuery(e.currentTarget.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && hasQuery() && props.totalMatches > 0) {
            e.preventDefault();
            props.onStepMatch(e.shiftKey ? -1 : 1);
          } else if (e.key === 'Escape' && props.query) {
            e.preventDefault();
            e.stopPropagation();
            props.onChangeQuery('');
          }
        }}
        aria-label="Search follow-up conversation"
        placeholder="Find in Q&A…"
        class="w-32 sm:w-40 bg-transparent text-[11px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none yt-thread-search-input"
      />
      <Show when={props.query.length > 0}>
        <button
          type="button"
          data-testid="followup-search-clear-btn"
          aria-keyshortcuts="Escape"
          onClick={() => {
            props.onChangeQuery('');
            inputEl?.focus();
          }}
          title="Clear search (Esc)"
          aria-label="Clear follow-up search"
          class="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer shrink-0 yt-thread-search-clear-btn"
        >
          <X class="w-3 h-3" />
          <kbd class="hidden sm:inline font-mono text-[9px] opacity-80">Esc</kbd>
        </button>
      </Show>
      <Show when={hasQuery() && props.summaryText}>
        <span
          aria-live="polite"
          data-testid="followup-search-count"
          class={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold tabular-nums shrink-0 border yt-thread-search-count ${
            props.totalMatches > 0
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] border-[var(--md-sys-color-primary)]/40 active'
              : 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border-[var(--md-sys-color-error)]/40 empty'
          }`}
        >
          {props.summaryText}
        </span>
      </Show>
      <div class="inline-flex items-center gap-0.5">
        <button
          type="button"
          data-testid="followup-search-prev-btn"
          disabled={props.totalMatches <= 0}
          onClick={() => props.onStepMatch(-1)}
          title="Previous match (Shift+Enter)"
          aria-label="Previous follow-up match"
          class="p-0.5 rounded hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-35 cursor-pointer yt-thread-search-prev-btn"
        >
          <ChevronUp class="w-3 h-3" />
        </button>
        <button
          type="button"
          data-testid="followup-search-next-btn"
          disabled={props.totalMatches <= 0}
          onClick={() => props.onStepMatch(1)}
          title="Next match (Enter)"
          aria-label="Next follow-up match"
          class="p-0.5 rounded hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-35 cursor-pointer yt-thread-search-next-btn"
        >
          <ChevronDown class="w-3 h-3" />
        </button>
      </div>
    </div>
  );
};
