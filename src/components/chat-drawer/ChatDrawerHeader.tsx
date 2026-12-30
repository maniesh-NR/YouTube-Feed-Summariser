import { Show, Suspense, lazy, type Component } from 'solid-js';
import {
  Archive,
  BookMarked,
  Bot,
  Check,
  Copy,
  Download,
  Keyboard,
  Search,
  Star,
  Trash2,
  X
} from 'lucide-solid';
import type {
  ChatBackupPayload,
  ChatBackupRestoreMode,
  ChatBackupRestoreResult,
  ChatBookmarksExportItem,
  ChatBookmarksMergeResult,
  ChatModelId,
  ChatPromptTemplate,
  ChatSystemRole,
  ChatThread
} from '../../utils/chat-drawer';

const LazyChatBackupPopover = lazy(() =>
  import('./ChatBackupPopover').then((m) => ({ default: m.ChatBackupPopover }))
);
const LazyChatBookmarksPopover = lazy(() =>
  import('./ChatBookmarksPopover').then((m) => ({ default: m.ChatBookmarksPopover }))
);
const LazyChatShortcutsPopover = lazy(() =>
  import('./ChatShortcutsPopover').then((m) => ({ default: m.ChatShortcutsPopover }))
);

export interface ChatDrawerHeaderProps {
  activeModelId: string;
  activeModelTierLabel: string;
  messagesCount: number;
  streaming: boolean;
  totalBookmarks: number;
  showMsgSearch: boolean;
  showBookmarksPopover: boolean;
  showTemplatesPanel: boolean;
  showBackupPopover: boolean;
  showShortcuts: boolean;
  exportStatus: 'idle' | 'copied' | 'downloaded';
  threads: ChatThread[];
  activeThreadId: string;
  customRoles: ChatSystemRole[];
  customPromptTemplates: ChatPromptTemplate[];
  selectedModel: ChatModelId;
  drawerWidth: number;
  hasImportBackup: boolean;
  onToggleMsgSearch: () => void;
  onToggleBookmarks: () => void;
  onToggleTemplates: () => void;
  onToggleBackup: () => void;
  onToggleShortcuts: () => void;
  onCloseBookmarks: () => void;
  onCloseBackup: () => void;
  onExportCopy: () => void;
  onExportDownload: () => void;
  onClearHistory: () => void;
  onClose: () => void;
  onJumpToBookmark: (threadId: string, msgId: string) => void;
  onUnstarMessage?: (threadId: string, msgId: string) => void;
  onImportBookmarks?: (items: ChatBookmarksExportItem[]) => ChatBookmarksMergeResult;
  onImportBackup?: (payload: ChatBackupPayload, mode: ChatBackupRestoreMode) => ChatBackupRestoreResult;
}

export const ChatDrawerHeader: Component<ChatDrawerHeaderProps> = (props) => {
  return (
    <div class="relative px-2.5 py-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center justify-between gap-1">
      <div class="flex items-center gap-1.5 min-w-0">
        <div class="w-6 h-6 rounded-lg bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
          <Bot class="w-3.5 h-3.5" />
        </div>
        <div class="min-w-0">
          <h2 class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] truncate whitespace-nowrap leading-tight">
            AI Chat Assistant
          </h2>
          <p class="text-[10.5px] text-[var(--md-sys-color-on-surface-variant)] truncate whitespace-nowrap leading-tight">
            <span data-testid="chat-header-model-id" class="font-mono text-[10px] text-[var(--md-sys-color-primary)]">
              {props.activeModelId}
            </span>
            {' · '}
            {props.activeModelTierLabel}
          </p>
        </div>
      </div>
      <div class="flex items-center gap-0 shrink-0">
        <button
          type="button"
          data-testid="chat-msg-search-toggle-btn"
          onClick={props.onToggleMsgSearch}
          aria-pressed={props.showMsgSearch}
          title="Search messages inside this conversation (Alt+Shift+M)"
          aria-label="Search messages inside conversation"
          class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
            props.showMsgSearch
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              : 'text-[var(--md-sys-color-on-surface-variant)]'
          }`}
        >
          <Search class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="chat-bookmarks-btn"
          onClick={props.onToggleBookmarks}
          aria-expanded={props.showBookmarksPopover}
          title={
            props.totalBookmarks > 0
              ? `Starred messages & bookmarks (${props.totalBookmarks})`
              : 'Starred messages & bookmarks'
          }
          aria-label="Toggle starred messages and bookmarks"
          class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
            props.showBookmarksPopover
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              : props.totalBookmarks > 0
              ? 'text-amber-500'
              : 'text-[var(--md-sys-color-on-surface-variant)]'
          }`}
        >
          <Star class={`w-3.5 h-3.5 ${props.totalBookmarks > 0 && !props.showBookmarksPopover ? 'fill-amber-500' : ''}`} />
        </button>
        <button
          type="button"
          data-testid="chat-templates-btn"
          onClick={props.onToggleTemplates}
          aria-expanded={props.showTemplatesPanel}
          title="Prompt templates & slash commands"
          aria-label="Toggle prompt templates manager"
          class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
            props.showTemplatesPanel
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              : 'text-[var(--md-sys-color-on-surface-variant)]'
          }`}
        >
          <BookMarked class="w-3.5 h-3.5" />
        </button>
        <Show when={props.hasImportBackup}>
          <button
            type="button"
            data-testid="chat-backup-btn"
            onClick={props.onToggleBackup}
            aria-expanded={props.showBackupPopover}
            title="Backup & restore all conversations as JSON"
            aria-label="Backup and restore conversations"
            class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
              props.showBackupPopover
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                : 'text-[var(--md-sys-color-on-surface-variant)]'
            }`}
          >
            <Archive class="w-3.5 h-3.5" />
          </button>
        </Show>
        <button
          type="button"
          data-testid="chat-shortcuts-btn"
          onClick={props.onToggleShortcuts}
          aria-expanded={props.showShortcuts}
          title="Keyboard shortcuts"
          aria-label="Show AI chat keyboard shortcuts"
          class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
            props.showShortcuts
              ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
              : 'text-[var(--md-sys-color-on-surface-variant)]'
          }`}
        >
          <Keyboard class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="chat-copy-md-btn"
          onClick={props.onExportCopy}
          disabled={props.messagesCount === 0}
          title="Copy thread as Markdown"
          aria-label="Copy chat thread as Markdown"
          class="p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
        >
          {props.exportStatus === 'copied' ? (
            <Check class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
          ) : (
            <Copy class="w-3.5 h-3.5" />
          )}
        </button>
        <button
          type="button"
          data-testid="chat-export-md-btn"
          onClick={props.onExportDownload}
          disabled={props.messagesCount === 0}
          title="Export thread as Markdown (.md)"
          aria-label="Download chat thread as Markdown"
          class="p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
        >
          {props.exportStatus === 'downloaded' ? (
            <Check class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
          ) : (
            <Download class="w-3.5 h-3.5" />
          )}
        </button>
        <button
          type="button"
          data-testid="chat-clear-history-btn"
          onClick={props.onClearHistory}
          disabled={props.messagesCount === 0 || props.streaming}
          title="Clear current thread messages"
          aria-label="Clear chat history"
          class="p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
        >
          <Trash2 class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="chat-close-btn"
          onClick={props.onClose}
          title="Close chat drawer (Esc)"
          aria-label="Close AI chat drawer"
          class="p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
        >
          <X class="w-4 h-4" />
        </button>
      </div>
      <Show when={props.showBookmarksPopover}>
        <Suspense fallback={null}>
          <LazyChatBookmarksPopover
            threads={props.threads}
            activeThreadId={props.activeThreadId}
            onJumpToBookmark={props.onJumpToBookmark}
            onUnstarMessage={(threadId, msgId) => props.onUnstarMessage?.(threadId, msgId)}
            onImportBookmarks={props.onImportBookmarks}
            onClose={props.onCloseBookmarks}
          />
        </Suspense>
      </Show>
      <Show when={props.showBackupPopover && props.onImportBackup}>
        <Suspense fallback={null}>
          <LazyChatBackupPopover
            threads={props.threads}
            customRoles={props.customRoles}
            customPromptTemplates={props.customPromptTemplates}
            activeThreadId={props.activeThreadId}
            selectedModel={props.selectedModel}
            streaming={props.streaming}
            onImportBackup={props.onImportBackup!}
            onClose={props.onCloseBackup}
          />
        </Suspense>
      </Show>
      <Show when={props.showShortcuts}>
        <Suspense fallback={null}>
          <LazyChatShortcutsPopover drawerWidth={props.drawerWidth} />
        </Suspense>
      </Show>
    </div>
  );
};
