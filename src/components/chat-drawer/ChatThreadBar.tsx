import { For, Show, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import { Check, Eraser, Pencil, Pin, PinOff, Plus, Search, Trash2, X } from 'lucide-solid';
import {
  countChatThreadCleanupCandidates,
  filterChatThreads,
  type ChatThread
} from '../../utils/chat-drawer';
import { ChatThreadMatchList } from './ChatThreadMatchList';

interface ChatThreadBarProps {
  threads: ChatThread[];
  activeThread: ChatThread;
  streaming: boolean;
  threadSearchQuery: string;
  onThreadSearchChange: (val: string) => void;
  pinnedOnly: boolean;
  onTogglePinnedOnly: () => void;
  cleanupOpen: boolean;
  onSetCleanupOpen: (open: boolean) => void;
  onCleanupEmptyThreads: () => { removedCount: number };
  onCleanupUnpinnedThreads: () => { removedCount: number };
  isRenaming: boolean;
  renameDraft: string;
  setRenameInputRef: (el: HTMLInputElement | undefined) => void;
  setSearchInputRef?: (el: HTMLInputElement | undefined) => void;
  onRenameDraftChange: (val: string) => void;
  onStartRename: () => void;
  onSaveRename: () => void;
  onCancelRename: () => void;
  onSelectThread: (threadId: string) => void;
  onTogglePinThread: (threadId: string) => void;
  onCreateThread: () => void;
  onDeleteThread: (threadId: string) => void;
}

export const ChatThreadBar: Component<ChatThreadBarProps> = (props) => {
  const [cleanupFeedback, setCleanupFeedback] = createSignal<string | null>(null);
  let feedbackTimer: ReturnType<typeof setTimeout> | null = null;
  let localSearchEl: HTMLInputElement | undefined;
  onCleanup(() => {
    if (feedbackTimer) clearTimeout(feedbackTimer);
  });

  const showCleanupNote = (msg: string) => {
    setCleanupFeedback(msg);
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(() => setCleanupFeedback(null), 2600);
  };

  const cleanupCounts = createMemo(() => countChatThreadCleanupCandidates(props.threads));
  const filteredThreads = createMemo(() =>
    filterChatThreads(props.threads, props.threadSearchQuery, { pinnedOnly: props.pinnedOnly })
  );
  const hasSearchQuery = () => props.threadSearchQuery.trim().length > 0;
  const hasActiveFilter = () => hasSearchQuery() || props.pinnedOnly;
  const activeInFiltered = createMemo(() =>
    filteredThreads().some((t) => t.id === props.activeThread.id)
  );
  const selectValue = () => {
    if (filteredThreads().length === 0) return '';
    return activeInFiltered() ? props.activeThread.id : '';
  };

  return (
    <div class="relative px-3.5 py-2 bg-[var(--md-sys-color-surface-container-low)] border-b border-[var(--md-sys-color-outline-variant)] space-y-1.5 text-xs">
      <div class="flex items-center gap-1.5">
        <Show
          when={!props.isRenaming}
          fallback={
            <>
              <input
                ref={(el) => props.setRenameInputRef(el)}
                type="text"
                data-testid="chat-rename-thread-input"
                value={props.renameDraft}
                onInput={(e) => props.onRenameDraftChange(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    props.onSaveRename();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    props.onCancelRename();
                  }
                }}
                maxLength={80}
                aria-label="Rename chat thread"
                placeholder="Thread title..."
                class="flex-1 min-w-0 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-primary)] rounded-lg px-2 py-1 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none"
              />
              <button
                type="button"
                data-testid="chat-rename-save-btn"
                onClick={() => props.onSaveRename()}
                title="Save thread title"
                aria-label="Save thread title"
                class="p-1 rounded-lg bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 cursor-pointer shrink-0"
              >
                <Check class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="chat-rename-cancel-btn"
                onClick={() => props.onCancelRename()}
                title="Cancel rename"
                aria-label="Cancel thread rename"
                class="p-1 rounded-lg bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer shrink-0"
              >
                <X class="w-3.5 h-3.5" />
              </button>
            </>
          }
        >
          <select
            data-testid="chat-thread-select"
            aria-label="Select chat conversation thread"
            value={selectValue()}
            onChange={(e) => {
              const nextId = e.currentTarget.value;
              if (nextId) props.onSelectThread(nextId);
            }}
            class="flex-1 min-w-0 truncate bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
          >
            <Show when={filteredThreads().length === 0}>
              <option value="" disabled>
                {props.pinnedOnly && !hasSearchQuery()
                  ? 'No pinned favorite threads yet'
                  : props.pinnedOnly
                  ? `No pinned threads match "${props.threadSearchQuery.trim()}"`
                  : `No threads match "${props.threadSearchQuery.trim()}"`}
              </option>
            </Show>
            <Show when={filteredThreads().length > 0 && !activeInFiltered()}>
              <option value="" disabled>
                Select matching thread ({filteredThreads().length})…
              </option>
            </Show>
            <For each={filteredThreads()}>
              {(thread) => (
                <option value={thread.id}>
                  {thread.pinned ? '★ ' : ''}
                  {thread.title} ({thread.messages.length})
                </option>
              )}
            </For>
          </select>
          <button
            type="button"
            data-testid="chat-pin-thread-btn"
            onClick={() => props.onTogglePinThread(props.activeThread.id)}
            disabled={props.streaming}
            aria-pressed={Boolean(props.activeThread.pinned)}
            title={props.activeThread.pinned ? 'Unpin favorite thread (Alt+Shift+P)' : 'Pin thread to top (Alt+Shift+P)'}
            aria-label={props.activeThread.pinned ? 'Unpin chat thread' : 'Pin chat thread'}
            class={`p-1 rounded-lg border disabled:opacity-40 cursor-pointer shrink-0 ${
              props.activeThread.pinned
                ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'
            }`}
          >
            {props.activeThread.pinned ? (
              <PinOff class="w-3.5 h-3.5" />
            ) : (
              <Pin class="w-3.5 h-3.5" />
            )}
          </button>
          <button
            type="button"
            data-testid="chat-rename-thread-btn"
            onClick={() => props.onStartRename()}
            disabled={props.streaming}
            title="Rename current thread (Alt+Shift+R)"
            aria-label="Rename current chat thread"
            class="p-1 rounded-lg bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Pencil class="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            data-testid="chat-new-thread-btn"
            onClick={() => props.onCreateThread()}
            disabled={props.streaming}
            title="Start a new chat thread (Alt+Shift+N)"
            aria-label="Start new chat thread"
            class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Plus class="w-3 h-3" />
            <span>New</span>
          </button>
          <Show when={props.threads.length > 1}>
            <button
              type="button"
              data-testid="chat-delete-thread-btn"
              onClick={() => props.onDeleteThread(props.activeThread.id)}
              disabled={props.streaming}
              title="Delete current thread"
              aria-label="Delete current chat thread"
              class="p-1 rounded-lg text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/40 disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
          </Show>
        </Show>
      </div>

      <Show when={!props.isRenaming}>
        <div class="flex items-center gap-1.5">
          <div class="relative flex-1 min-w-0">
            <Search class="w-3 h-3 text-[var(--md-sys-color-on-surface-variant)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={(el) => {
                localSearchEl = el;
                props.setSearchInputRef?.(el);
              }}
              type="text"
              data-testid="chat-thread-search-input"
              value={props.threadSearchQuery}
              onInput={(e) => props.onThreadSearchChange(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape' && hasSearchQuery()) {
                  e.preventDefault();
                  e.stopPropagation();
                  props.onThreadSearchChange('');
                }
              }}
              aria-label="Search chat threads"
              placeholder="Search threads by title or message..."
              class="w-full bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg pl-6 pr-12 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
            />
            <Show when={hasSearchQuery()}>
              <button
                type="button"
                data-testid="chat-thread-search-clear-btn"
                aria-keyshortcuts="Escape"
                onClick={() => {
                  props.onThreadSearchChange('');
                  localSearchEl?.focus();
                }}
                title="Clear search (Esc)"
                aria-label="Clear thread search"
                class="inline-flex items-center gap-0.5 px-1 py-0.5 rounded text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X class="w-3 h-3" />
                <kbd class="hidden sm:inline font-mono text-[9px] opacity-80">Esc</kbd>
              </button>
            </Show>
          </div>
          <button
            type="button"
            data-testid="chat-thread-pinned-filter-btn"
            onClick={() => props.onTogglePinnedOnly()}
            aria-pressed={props.pinnedOnly}
            title={
              props.pinnedOnly
                ? 'Showing pinned favorite threads only (click to show all)'
                : 'Filter to pinned favorite threads only'
            }
            aria-label={props.pinnedOnly ? 'Show all chat threads' : 'Filter pinned chat threads'}
            class={`inline-flex items-center gap-1 px-2 py-1 rounded-lg border text-[10px] font-medium cursor-pointer shrink-0 transition-colors ${
              props.pinnedOnly
                ? 'bg-[var(--md-sys-color-primary-container)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary-container)]'
                : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'
            }`}
          >
            <Pin class="w-3 h-3" />
            <span>{cleanupCounts().pinnedCount > 0 ? `Pinned (${cleanupCounts().pinnedCount})` : 'Pinned'}</span>
          </button>
          <button
            type="button"
            data-testid="chat-thread-cleanup-btn"
            onClick={() => props.onSetCleanupOpen(!props.cleanupOpen)}
            disabled={props.streaming}
            aria-expanded={props.cleanupOpen}
            title="Bulk thread cleanup actions"
            aria-label="Bulk thread cleanup actions"
            class={`p-1 rounded-lg border disabled:opacity-40 cursor-pointer shrink-0 transition-colors ${
              props.cleanupOpen
                ? 'bg-[var(--md-sys-color-surface-container-highest)] border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-primary)]'
                : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)]'
            }`}
          >
            <Eraser class="w-3.5 h-3.5" />
          </button>
          <Show when={hasActiveFilter()}>
            <span
              data-testid="chat-thread-search-count"
              class="text-[10px] font-mono tabular-nums text-[var(--md-sys-color-on-surface-variant)] shrink-0"
            >
              {filteredThreads().length}/{props.threads.length}
            </span>
          </Show>
        </div>
        <Show when={hasSearchQuery()}>
          <ChatThreadMatchList
            threads={filteredThreads()}
            activeThreadId={props.activeThread.id}
            query={props.threadSearchQuery}
            pinnedOnly={props.pinnedOnly}
            onSelectThread={props.onSelectThread}
          />
        </Show>
        <Show when={props.cleanupOpen}>
          <div
            data-testid="chat-thread-cleanup-popover"
            role="menu"
            aria-label="Bulk thread cleanup"
            class="mt-1 p-2 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] shadow-lg space-y-1.5"
          >
            <div class="flex items-center justify-between text-[11px] font-semibold text-[var(--md-sys-color-on-surface)]">
              <span>Bulk Thread Cleanup</span>
              <span class="text-[10px] font-mono text-[var(--md-sys-color-on-surface-variant)]">
                {props.threads.length} total
              </span>
            </div>
            <button
              type="button"
              role="menuitem"
              data-testid="chat-cleanup-empty-btn"
              disabled={props.streaming || cleanupCounts().emptyCount === 0}
              onClick={() => {
                const res = props.onCleanupEmptyThreads();
                props.onSetCleanupOpen(false);
                showCleanupNote(
                  res.removedCount > 0
                    ? `Removed ${res.removedCount} empty ${res.removedCount === 1 ? 'thread' : 'threads'}`
                    : 'No empty threads to remove'
                );
              }}
              class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[11px] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40 cursor-pointer"
            >
              <span>Remove empty threads</span>
              <span class="font-mono tabular-nums text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                {cleanupCounts().emptyCount}
              </span>
            </button>
            <button
              type="button"
              role="menuitem"
              data-testid="chat-cleanup-unpinned-btn"
              disabled={props.streaming || cleanupCounts().unpinnedCount === 0}
              onClick={() => {
                const res = props.onCleanupUnpinnedThreads();
                props.onSetCleanupOpen(false);
                showCleanupNote(
                  res.removedCount > 0
                    ? `Cleared ${res.removedCount} unpinned ${res.removedCount === 1 ? 'thread' : 'threads'}`
                    : 'No unpinned threads to clear'
                );
              }}
              class="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-[var(--md-sys-color-error)]/40 bg-[var(--md-sys-color-error-container)]/25 text-[11px] text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/45 disabled:opacity-40 cursor-pointer"
            >
              <span>Clear unpinned threads</span>
              <span class="font-mono tabular-nums text-[10px]">
                {cleanupCounts().unpinnedCount}
              </span>
            </button>
          </div>
        </Show>
        <Show when={cleanupFeedback()}>
          <div
            data-testid="chat-thread-cleanup-feedback"
            role="status"
            class="text-[10px] text-[var(--md-sys-color-primary)] font-medium px-0.5"
          >
            {cleanupFeedback()}
          </div>
        </Show>
      </Show>
    </div>
  );
};
