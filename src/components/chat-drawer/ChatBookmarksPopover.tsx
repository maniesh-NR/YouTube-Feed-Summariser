import { For, Show, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import { ArrowUpRight, Check, Copy, Download, Search, Star, Upload, X } from 'lucide-solid';
import { copyTextWithFallback } from '../../utils/clipboard';
import { triggerTextFileDownload } from '../../utils/simulator-exports';
import {
  collectBookmarkedMessages,
  countBookmarkedMessages,
  formatBookmarksExportMarkdown,
  formatBookmarksImportSummary,
  formatChatMessageTimestamp,
  parseAndValidateBookmarksExportJson,
  sanitizeBookmarksExportFilename,
  serializeBookmarksExportJson,
  type ChatBookmarksExportItem,
  type ChatBookmarksMergeResult,
  type ChatThread
} from '../../utils/chat-drawer';

interface ChatBookmarksPopoverProps {
  threads: ChatThread[];
  activeThreadId: string;
  onJumpToBookmark: (threadId: string, msgId: string) => void;
  onUnstarMessage: (threadId: string, msgId: string) => void;
  onImportBookmarks?: (items: ChatBookmarksExportItem[]) => ChatBookmarksMergeResult;
  onClose: () => void;
}

export const ChatBookmarksPopover: Component<ChatBookmarksPopoverProps> = (props) => {
  const [scope, setScope] = createSignal<'all' | 'current'>('all');
  const [query, setQuery] = createSignal('');
  const [exportStatus, setExportStatus] = createSignal<string | null>(null);
  const [importError, setImportError] = createSignal<string | null>(null);
  const [copiedMd, setCopiedMd] = createSignal(false);
  let fileInputRef: HTMLInputElement | undefined;
  let statusTimer: ReturnType<typeof setTimeout> | null = null;

  onCleanup(() => {
    if (statusTimer) clearTimeout(statusTimer);
  });

  const showExportFeedback = (message: string, copied = false) => {
    setImportError(null);
    setExportStatus(message);
    setCopiedMd(copied);
    if (statusTimer) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      setExportStatus(null);
      setCopiedMd(false);
    }, 3000);
  };

  const handleImportFileChange = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !props.onImportBookmarks) return;
    if (file.size > 2 * 1024 * 1024) {
      setExportStatus(null);
      setImportError('File is too large (max 2 MB).');
      return;
    }
    try {
      const raw = await file.text();
      const parsed = parseAndValidateBookmarksExportJson(raw);
      if (!parsed.ok) {
        setExportStatus(null);
        setImportError(parsed.error || 'Could not import bookmarks JSON.');
        return;
      }
      const res = props.onImportBookmarks(parsed.bookmarks);
      const summary = formatBookmarksImportSummary(res);
      showExportFeedback(
        parsed.skippedCount > 0 ? `${summary} (${parsed.skippedCount} skipped)` : summary
      );
    } catch {
      setExportStatus(null);
      setImportError('Failed to read JSON file.');
    }
  };

  const totalAll = createMemo(() => countBookmarkedMessages(props.threads, { scope: 'all' }));
  const totalCurrent = createMemo(() =>
    countBookmarkedMessages(props.threads, { scope: 'current', activeThreadId: props.activeThreadId })
  );
  const entries = createMemo(() =>
    collectBookmarkedMessages(props.threads, {
      scope: scope(),
      activeThreadId: props.activeThreadId,
      query: query()
    })
  );

  const exportOptions = () => ({
    scope: scope(),
    scopeLabel: scope() === 'current' ? 'This thread' : 'All threads',
    query: query()
  });

  const handleExportMarkdown = () => {
    const list = entries();
    if (list.length === 0) return;
    const filename = sanitizeBookmarksExportFilename('md', scope());
    const content = formatBookmarksExportMarkdown(list, exportOptions());
    triggerTextFileDownload(content, filename, 'text/markdown;charset=utf-8');
    showExportFeedback(`Exported ${list.length} bookmark${list.length === 1 ? '' : 's'} to ${filename}`);
  };

  const handleExportJson = () => {
    const list = entries();
    if (list.length === 0) return;
    const filename = sanitizeBookmarksExportFilename('json', scope());
    const content = serializeBookmarksExportJson(list, exportOptions());
    triggerTextFileDownload(content, filename, 'application/json;charset=utf-8');
    showExportFeedback(`Exported ${list.length} bookmark${list.length === 1 ? '' : 's'} to ${filename}`);
  };

  const handleCopyMarkdown = async () => {
    const list = entries();
    if (list.length === 0) return;
    const content = formatBookmarksExportMarkdown(list, exportOptions());
    const ok = await copyTextWithFallback(content);
    if (ok) {
      showExportFeedback(`Copied ${list.length} bookmark${list.length === 1 ? '' : 's'} as Markdown`, true);
    } else {
      showExportFeedback('Clipboard unavailable — use .md download');
    }
  };

  return (
    <div
      data-testid="chat-bookmarks-popover"
      role="dialog"
      aria-label="Starred messages and bookmarks"
      class="absolute right-2.5 top-full mt-1 w-80 max-w-[calc(100vw-2rem)] rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] shadow-xl p-3 z-30 space-y-2.5 text-xs"
    >
      <div class="flex items-center justify-between gap-2 pb-1.5 border-b border-[var(--md-sys-color-outline-variant)]/60">
        <div class="flex items-center gap-1.5 min-w-0">
          <Star class="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
          <span class="font-semibold text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
            Bookmarks
          </span>
          <span
            data-testid="chat-bookmarks-count"
            class="font-mono tabular-nums text-[10px] text-[var(--md-sys-color-on-surface-variant)]"
          >
            {scope() === 'all' ? totalAll() : totalCurrent()}
          </span>
        </div>
        <button
          type="button"
          data-testid="chat-bookmarks-close-btn"
          onClick={() => props.onClose()}
          aria-label="Close bookmarks panel"
          class="p-0.5 rounded hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer shrink-0"
        >
          <X class="w-3.5 h-3.5" />
        </button>
      </div>

      <div
        role="radiogroup"
        aria-label="Bookmark scope"
        class="grid grid-cols-2 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] p-0.5"
      >
        <button
          type="button"
          role="radio"
          aria-checked={scope() === 'all'}
          data-testid="chat-bookmarks-scope-all"
          onClick={() => setScope('all')}
          class={`px-2 py-1 rounded-md text-[10.5px] font-medium whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1 ${
            scope() === 'all'
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          <span>All threads</span>
          <span class="font-mono tabular-nums text-[10px] opacity-80">{totalAll()}</span>
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={scope() === 'current'}
          data-testid="chat-bookmarks-scope-current"
          onClick={() => setScope('current')}
          class={`px-2 py-1 rounded-md text-[10.5px] font-medium whitespace-nowrap cursor-pointer inline-flex items-center justify-center gap-1 ${
            scope() === 'current'
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
          }`}
        >
          <span>This thread</span>
          <span class="font-mono tabular-nums text-[10px] opacity-80">{totalCurrent()}</span>
        </button>
      </div>

      <div class="relative">
        <Search class="w-3 h-3 text-[var(--md-sys-color-on-surface-variant)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          data-testid="chat-bookmarks-search-input"
          value={query()}
          onInput={(e) => setQuery(e.currentTarget.value)}
          aria-label="Filter bookmarked messages"
          placeholder="Filter bookmarks..."
          class="w-full rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] pl-6 pr-6 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
        />
        <Show when={query().trim()}>
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Clear bookmark filter"
            class="p-0.5 rounded absolute right-1.5 top-1/2 -translate-y-1/2 text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer"
          >
            <X class="w-3 h-3" />
          </button>
        </Show>
      </div>

      <Show
        when={entries().length > 0}
        fallback={
          <div
            data-testid="chat-bookmarks-empty"
            class="rounded-lg border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] px-3 py-5 text-center space-y-1"
          >
            <p class="text-[11px] font-medium text-[var(--md-sys-color-on-surface)]">
              {query().trim()
                ? 'No matching bookmarks'
                : scope() === 'current'
                ? 'No starred messages in this thread'
                : 'No starred messages yet'}
            </p>
            <p class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
              {query().trim()
                ? 'Try a different keyword or switch scope.'
                : 'Click the star icon on any message to save it here.'}
            </p>
          </div>
        }
      >
        <div
          data-testid="chat-bookmarks-list"
          class="max-h-72 overflow-y-auto space-y-1.5 pr-0.5"
        >
          <For each={entries()}>
            {(entry) => (
              <div
                data-testid="chat-bookmark-item"
                data-thread-id={entry.threadId}
                data-msg-id={entry.msgId}
                class="rounded-lg border border-[var(--md-sys-color-outline-variant)]/80 bg-[var(--md-sys-color-surface-container)] p-2 space-y-1.5 hover:border-[var(--md-sys-color-primary)]/60 transition-colors"
              >
                <div class="flex items-center justify-between gap-2 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                  <span class="font-medium text-[var(--md-sys-color-on-surface)] truncate">
                    {entry.threadTitle}
                  </span>
                  <span class="font-mono tabular-nums whitespace-nowrap shrink-0">
                    {`${entry.role === 'user' ? 'You' : 'AI'}${
                      formatChatMessageTimestamp(entry.timestamp)
                        ? ` · ${formatChatMessageTimestamp(entry.timestamp)}`
                        : ''
                    }`}
                  </span>
                </div>
                <p class="text-[11px] leading-snug text-[var(--md-sys-color-on-surface)] line-clamp-2 break-words">
                  {entry.excerpt}
                </p>
                <div class="flex items-center justify-end gap-1.5 pt-0.5">
                  <button
                    type="button"
                    data-testid="chat-bookmark-jump-btn"
                    onClick={() => props.onJumpToBookmark(entry.threadId, entry.msgId)}
                    title="Jump to message"
                    aria-label={`Jump to bookmarked message in ${entry.threadTitle}`}
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] text-[10px] font-medium whitespace-nowrap hover:opacity-90 cursor-pointer"
                  >
                    <ArrowUpRight class="w-2.5 h-2.5 shrink-0" />
                    <span>Jump</span>
                  </button>
                  <button
                    type="button"
                    data-testid="chat-bookmark-unstar-btn"
                    onClick={() => props.onUnstarMessage(entry.threadId, entry.msgId)}
                    title="Remove bookmark"
                    aria-label="Remove bookmark"
                    class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface-variant)] hover:text-amber-500 hover:border-amber-500/50 text-[10px] font-medium whitespace-nowrap cursor-pointer"
                  >
                    <Star class="w-2.5 h-2.5 text-amber-500 fill-amber-500 shrink-0" />
                    <span>Unstar</span>
                  </button>
                </div>
              </div>
            )}
          </For>
        </div>
          <div class="pt-2 border-t border-[var(--md-sys-color-outline-variant)]/60">
            <div class="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                data-testid="chat-bookmarks-export-md-btn"
                onClick={handleExportMarkdown}
                title="Download visible bookmarks as Markdown"
                aria-label="Export visible bookmarks as Markdown"
                class="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:border-[var(--md-sys-color-primary)] text-[10.5px] font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap cursor-pointer"
              >
                <Download class="w-3 h-3 shrink-0" />
                <span>Export .md</span>
              </button>
              <button
                type="button"
                data-testid="chat-bookmarks-export-json-btn"
                onClick={handleExportJson}
                title="Download visible bookmarks as JSON"
                aria-label="Export visible bookmarks as JSON"
                class="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:border-[var(--md-sys-color-primary)] text-[10.5px] font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap cursor-pointer"
              >
                <Download class="w-3 h-3 shrink-0" />
                <span>Export .json</span>
              </button>
              <button
                type="button"
                data-testid="chat-bookmarks-copy-md-btn"
                onClick={handleCopyMarkdown}
                title="Copy visible bookmarks as Markdown"
                aria-label="Copy visible bookmarks as Markdown"
                class="inline-flex items-center justify-center gap-1 px-2 py-1 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:border-[var(--md-sys-color-primary)] text-[10.5px] font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap cursor-pointer"
              >
                <Show when={copiedMd()} fallback={<Copy class="w-3 h-3 shrink-0" />}>
                  <Check class="w-3 h-3 shrink-0 text-emerald-500" />
                </Show>
                <span>{copiedMd() ? 'Copied' : 'Copy MD'}</span>
              </button>
            </div>
          </div>
      </Show>

      <Show when={props.onImportBookmarks}>
        <div class={entries().length > 0 ? 'space-y-1.5' : 'pt-2 border-t border-[var(--md-sys-color-outline-variant)]/60 space-y-1.5'}>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            data-testid="chat-bookmarks-import-input"
            onChange={handleImportFileChange}
            class="hidden"
          />
          <button
            type="button"
            data-testid="chat-bookmarks-import-btn"
            onClick={() => fileInputRef?.click()}
            title="Import bookmarks JSON and merge into existing threads"
            aria-label="Import bookmarks JSON and merge into threads"
            class="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1 rounded-md border border-dashed border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] hover:border-[var(--md-sys-color-primary)] text-[10.5px] font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap cursor-pointer"
          >
            <Upload class="w-3 h-3 shrink-0" />
            <span>Import JSON (merge)</span>
          </button>
        </div>
      </Show>

      <Show when={importError()}>
        {(msg) => (
          <p
            data-testid="chat-bookmarks-import-error"
            role="alert"
            class="text-[10px] text-rose-500 text-center leading-tight"
          >
            {msg()}
          </p>
        )}
      </Show>

      <Show when={exportStatus()}>
        {(msg) => (
          <p
            data-testid="chat-bookmarks-export-status"
            role="status"
            aria-live="polite"
            class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] text-center leading-tight"
          >
            {msg()}
          </p>
        )}
      </Show>
    </div>
  );
};
