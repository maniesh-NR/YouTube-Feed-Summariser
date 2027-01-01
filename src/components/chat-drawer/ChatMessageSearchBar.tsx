import { Show, Suspense, lazy, type Component } from 'solid-js';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-solid';
import type { CrossThreadSearchResult } from '../../utils/chat-drawer';

const LazyChatCrossThreadSearchResults = lazy(() =>
  import('./ChatCrossThreadSearchResults').then((m) => ({ default: m.ChatCrossThreadSearchResults }))
);

export interface ChatMessageSearchBarProps {
  query: string;
  searchScope: 'thread' | 'all';
  totalThreadMatches: number;
  threadSearchSummary: string;
  crossThreadResults: CrossThreadSearchResult;
  threadsCount: number;
  activeThreadId: string;
  setInputRef: (el: HTMLInputElement | undefined) => void;
  onQueryChange: (val: string) => void;
  onScopeChange: (scope: 'thread' | 'all') => void;
  onJumpMatch: (delta: number) => void;
  onClearOrClose: () => void;
  onCloseAndFocusComposer: () => void;
  onJumpToCrossThreadHit: (threadId: string, msgId: string) => void;
}

export const ChatMessageSearchBar: Component<ChatMessageSearchBarProps> = (props) => {
  let localInputEl: HTMLInputElement | undefined;
  return (
  <>
    <div
      data-testid="chat-msg-search-bar"
      class="px-3.5 py-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] space-y-1.5 text-xs"
    >
      <div class="flex items-center gap-1.5">
        <div class="relative flex-1 min-w-0">
          <Search class="w-3 h-3 text-[var(--md-sys-color-on-surface-variant)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={(el) => {
              localInputEl = el;
              props.setInputRef(el);
            }}
            type="text"
            data-testid="chat-msg-search-input"
            value={props.query}
            onInput={(e) => props.onQueryChange(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                e.stopPropagation();
                props.onJumpMatch(e.shiftKey ? -1 : 1);
              } else if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                if (props.query.trim()) {
                  props.onQueryChange('');
                } else {
                  props.onCloseAndFocusComposer();
                }
              }
            }}
            aria-label={
              props.searchScope === 'all'
                ? 'Search messages across all threads'
                : 'Find text in current conversation'
            }
            placeholder={
              props.searchScope === 'all'
                ? 'Search all conversations...'
                : 'Find in conversation... (Enter next)'
            }
            class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg pl-6 pr-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          />
        </div>
        <Show when={props.searchScope === 'thread' && props.threadSearchSummary}>
          <span
            data-testid="chat-msg-search-count"
            class={`font-mono tabular-nums text-[10px] whitespace-nowrap shrink-0 px-1 ${
              props.totalThreadMatches === 0
                ? 'text-[var(--md-sys-color-error)] font-medium'
                : 'text-[var(--md-sys-color-on-surface-variant)]'
            }`}
          >
            {props.threadSearchSummary}
          </span>
        </Show>
        <Show when={props.searchScope === 'all' && props.query.trim()}>
          <span
            data-testid="chat-msg-search-count"
            class={`font-mono tabular-nums text-[10px] whitespace-nowrap shrink-0 px-1 ${
              props.crossThreadResults.totalMatches === 0
                ? 'text-[var(--md-sys-color-error)] font-medium'
                : 'text-[var(--md-sys-color-on-surface-variant)]'
            }`}
          >
            {props.crossThreadResults.totalMatches === 0
              ? '0 hits'
              : `${props.crossThreadResults.totalMatches} ${
                  props.crossThreadResults.totalMatches === 1 ? 'hit' : 'hits'
                }`}
          </span>
        </Show>
        <button
          type="button"
          data-testid="chat-msg-search-prev-btn"
          onClick={() => props.onJumpMatch(-1)}
          disabled={props.totalThreadMatches === 0}
          title="Previous match in active thread (Shift+Enter)"
          aria-label="Previous matching message"
          class="p-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-35 cursor-pointer shrink-0"
        >
          <ChevronUp class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="chat-msg-search-next-btn"
          onClick={() => props.onJumpMatch(1)}
          disabled={props.totalThreadMatches === 0}
          title="Next match in active thread (Enter)"
          aria-label="Next matching message"
          class="p-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-35 cursor-pointer shrink-0"
        >
          <ChevronDown class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="chat-msg-search-clear-btn"
          aria-keyshortcuts="Escape"
          onClick={() => {
            if (props.query.trim()) {
              props.onClearOrClose();
              localInputEl?.focus();
            } else {
              props.onClearOrClose();
            }
          }}
          title={props.query.trim() ? 'Clear search (Esc)' : 'Close message search (Esc)'}
          aria-label={props.query.trim() ? 'Clear message search' : 'Close message search'}
          class="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer shrink-0"
        >
          <X class="w-3.5 h-3.5" />
          <kbd class="hidden sm:inline font-mono text-[9px] opacity-80">Esc</kbd>
        </button>
      </div>
      <div class="flex items-center justify-between gap-2">
        <div
          role="radiogroup"
          aria-label="Message search scope"
          class="inline-flex rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] p-0.5"
        >
          <button
            type="button"
            role="radio"
            aria-checked={props.searchScope === 'thread'}
            data-testid="chat-msg-search-scope-thread"
            onClick={() => props.onScopeChange('thread')}
            class={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap cursor-pointer ${
              props.searchScope === 'thread'
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
            }`}
          >
            This thread
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={props.searchScope === 'all'}
            data-testid="chat-msg-search-scope-all"
            onClick={() => props.onScopeChange('all')}
            class={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap cursor-pointer ${
              props.searchScope === 'all'
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
            }`}
          >
            All threads
          </button>
        </div>
        <span class="font-mono tabular-nums text-[10px] text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap">
          {props.searchScope === 'all'
            ? `${props.threadsCount} ${props.threadsCount === 1 ? 'thread' : 'threads'} · Esc clear`
            : 'Alt+Shift+M · Esc clear'}
        </span>
      </div>
    </div>
    <Show when={props.searchScope === 'all' && props.query.trim()}>
      <Suspense fallback={null}>
        <LazyChatCrossThreadSearchResults
          results={props.crossThreadResults}
          activeThreadId={props.activeThreadId}
          onJumpToHit={props.onJumpToCrossThreadHit}
        />
      </Suspense>
    </Show>
  </>
  );
};
