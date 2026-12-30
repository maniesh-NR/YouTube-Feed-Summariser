import { Show, Suspense, createEffect, createMemo, createSignal, lazy, onCleanup, onMount, type Component } from 'solid-js';
import { Archive, BookMarked, Bot, Check, Copy, Download, Keyboard, Search, Star, Trash2, X } from 'lucide-solid';
import { copyTextWithFallback } from '../utils/clipboard';
import { triggerTextFileDownload } from '../utils/simulator-exports';
import {
  DEFAULT_CHAT_DRAWER_WIDTH,
  MIN_CHAT_DRAWER_WIDTH,
  applyPromptTemplate,
  buildVideoChatContext,
  computeChatUsageMetrics,
  countBookmarkedMessages,
  formatChatThreadExportMarkdown,
  getChatModelOption,
  matchSlashCommandTemplates,
  parseSlashCommandQuery,
  resolveChatDrawerShortcutAction,
  resolveSelectedChatVideoContext,
  sanitizeMarkdownFilename,
  type ChatBackupPayload,
  type ChatBackupRestoreMode,
  type ChatBackupRestoreResult,
  type ChatMessage,
  type ChatModelId,
  type ChatPromptTemplate,
  type ChatBookmarksExportItem,
  type ChatBookmarksMergeResult,
  type ChatSystemRole,
  type ChatThread,
  type ChatVideoContext
} from '../utils/chat-drawer';
import { useChatMessageTts } from '../hooks/chat-drawer/useChatMessageTts';
import { useChatMessageSearch } from '../hooks/chat-drawer/useChatMessageSearch';
import { useChatDrawerResize } from '../hooks/chat-drawer/useChatDrawerResize';
import { useChatStream } from '../hooks/chat-drawer/useChatStream';
import { ChatComposerBar } from './chat-drawer/ChatComposerBar';
import { ChatMessageList } from './chat-drawer/ChatMessageList';
import { ChatRolePanel } from './chat-drawer/ChatRolePanel';
import { ChatThreadBar } from './chat-drawer/ChatThreadBar';

const LazyChatBackupPopover = lazy(() =>
  import('./chat-drawer/ChatBackupPopover').then((m) => ({ default: m.ChatBackupPopover }))
);
const LazyChatBookmarksPopover = lazy(() =>
  import('./chat-drawer/ChatBookmarksPopover').then((m) => ({ default: m.ChatBookmarksPopover }))
);
const LazyChatTemplatesPanel = lazy(() =>
  import('./chat-drawer/ChatTemplatesPanel').then((m) => ({ default: m.ChatTemplatesPanel }))
);
const LazyChatShortcutsPopover = lazy(() =>
  import('./chat-drawer/ChatShortcutsPopover').then((m) => ({ default: m.ChatShortcutsPopover }))
);
const LazyChatMessageSearchBar = lazy(() =>
  import('./chat-drawer/ChatMessageSearchBar').then((m) => ({ default: m.ChatMessageSearchBar }))
);

interface AiChatDrawerProps {
  open: boolean;
  onClose: () => void;
  threads: ChatThread[];
  activeThread: ChatThread;
  onCreateThread: (videoTitle?: string) => void;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (threadId: string, nextTitle: string) => void;
  onTogglePinThread: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onCleanupEmptyThreads: () => { removedCount: number };
  onCleanupUnpinnedThreads: () => { removedCount: number };
  onDeleteMessage: (msgId: string) => void;
  messages: ChatMessage[];
  setMessages: (updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => void;
  allRoles: ChatSystemRole[];
  activeRoleId: string;
  onSelectRoleId: (id: string) => void;
  activeRole: ChatSystemRole;
  onCreateRole: (label: string, instruction: string) => { added: ChatSystemRole | null; error?: string };
  onDeleteRole: (roleId: string) => void;
  onClearHistory: () => void;
  includeVideoContext: boolean;
  onToggleIncludeVideoContext: (enabled: boolean) => void;
  currentVideoContext?: ChatVideoContext | null;
  videoContextCandidates?: ChatVideoContext[];
  activeWindowVideoId?: string | null;
  selectedContextVideoId: string;
  onSelectContextVideoId: (videoId: string) => void;
  drawerWidth: number;
  onResizeDrawerWidth: (nextWidth: number) => void;
  selectedModel: ChatModelId;
  onSelectModel: (modelId: string) => void;
  promptTemplates: ChatPromptTemplate[];
  customRoles?: ChatSystemRole[];
  customPromptTemplates?: ChatPromptTemplate[];
  onCreatePromptTemplate: (input: { command: string; title: string; prompt: string }) => {
    added: ChatPromptTemplate | null;
    error?: string;
  };
  onDeletePromptTemplate: (idOrCommand: string) => void;
  onBranchThreadFromMessage?: (msgId: string) => void;
  onToggleStarMessage?: (msgId: string, threadId?: string) => void;
  onImportBookmarks?: (items: ChatBookmarksExportItem[]) => ChatBookmarksMergeResult;
  onImportBackup?: (backup: ChatBackupPayload, mode: ChatBackupRestoreMode) => ChatBackupRestoreResult;
}

export const AiChatDrawer: Component<AiChatDrawerProps> = (props) => {
  const [inputVal, setInputVal] = createSignal('');
  const [showRoleForm, setShowRoleForm] = createSignal(false);
  const [newRoleLabel, setNewRoleLabel] = createSignal('');
  const [newRoleInstruction, setNewRoleInstruction] = createSignal('');
  const [roleError, setRoleError] = createSignal<string | null>(null);
  const [exportStatus, setExportStatus] = createSignal<'idle' | 'copied' | 'downloaded'>('idle');
  const [isRenamingThread, setIsRenamingThread] = createSignal(false);
  const [renameDraft, setRenameDraft] = createSignal('');
  const [threadSearchQuery, setThreadSearchQuery] = createSignal('');
  const [pinnedOnlyThreads, setPinnedOnlyThreads] = createSignal(false);
  const [showThreadCleanup, setShowThreadCleanup] = createSignal(false);
  const [editingMsgId, setEditingMsgId] = createSignal<string | null>(null);
  const [editMsgDraft, setEditMsgDraft] = createSignal('');
  const [showShortcuts, setShowShortcuts] = createSignal(false);
  const [showBookmarksPopover, setShowBookmarksPopover] = createSignal(false);
  const [showBackupPopover, setShowBackupPopover] = createSignal(false);
  const [showTemplatesPanel, setShowTemplatesPanel] = createSignal(false);
  const [slashDismissed, setSlashDismissed] = createSignal(false);
  const [slashActiveIdx, setSlashActiveIdx] = createSignal(0);
  const [highlightedMsgId, setHighlightedMsgId] = createSignal<string | null>(null);
  let highlightTimer: ReturnType<typeof setTimeout> | null = null;

  const totalBookmarks = createMemo(() =>
    countBookmarkedMessages(props.threads, { scope: 'all' })
  );

  const { ttsMsgId, ttsStatus, stopChatTts, toggleMessageTts } = useChatMessageTts({
    isOpen: () => props.open,
    activeThreadId: () => props.activeThread?.id
  });

  const {
    streaming,
    streamModelLabel,
    streamFallbackFrom,
    streamingMsgId,
    streamingMsgIsRetry,
    handleStopStream,
    sendPromptText,
    handleSend,
    handleRetryClean,
    handleSelectMessageVersion,
    handleSaveEditMessage
  } = useChatStream({
    messages: () => props.messages,
    setMessages: props.setMessages,
    activeRole: () => props.activeRole,
    selectedModel: () => props.selectedModel,
    includeVideoContext: () => props.includeVideoContext,
    getResolvedVideoContext: () => resolvedVideoContext(),
    getInputVal: inputVal,
    clearInputVal: () => setInputVal(''),
    getEditMsgDraft: editMsgDraft,
    clearEditingMessage: () => cancelEditMessage(),
    onScrollToBottom: () => scrollToBottom()
  });

  const slashQuery = createMemo(() => parseSlashCommandQuery(inputVal()));
  const slashMatches = createMemo(() =>
    matchSlashCommandTemplates(props.promptTemplates, inputVal())
  );
  const slashMenuOpen = createMemo(
    () =>
      props.open &&
      !streaming() &&
      !slashDismissed() &&
      !showTemplatesPanel() &&
      slashQuery().active
  );

  createEffect(() => {
    const count = slashMatches().length;
    if (count === 0) {
      setSlashActiveIdx(0);
    } else if (slashActiveIdx() >= count) {
      setSlashActiveIdx(0);
    }
  });

  const insertPromptTemplate = (tpl: ChatPromptTemplate) => {
    const text = applyPromptTemplate(tpl);
    setInputVal(text);
    setSlashDismissed(true);
    setSlashActiveIdx(0);
    setShowTemplatesPanel(false);
    queueMicrotask(() => {
      if (inputRef) {
        inputRef.focus();
        inputRef.setSelectionRange(text.length, text.length);
      }
    });
  };

  let scrollContainerRef: HTMLDivElement | undefined;
  let inputRef: HTMLTextAreaElement | undefined;
  let renameInputRef: HTMLInputElement | undefined;
  let searchInputRef: HTMLInputElement | undefined;
  let editInputRef: HTMLTextAreaElement | undefined;
  let exportTimer: ReturnType<typeof setTimeout> | null = null;

  const {
    showMsgSearch,
    setShowMsgSearch,
    msgSearchQuery,
    setMsgSearchQuery,
    searchScope,
    setSearchScope,
    msgSearchActiveIdx,
    setMsgSearchActiveIdx,
    threadSearchResults,
    crossThreadResults,
    msgSearchSummary,
    setMsgSearchInputRef,
    jumpToThreadSearchMatch,
    toggleMsgSearch,
    clearOrCloseMsgSearch
  } = useChatMessageSearch({
    isOpen: () => props.open,
    activeThreadId: () => props.activeThread.id,
    messages: () => props.messages,
    threads: () => props.threads,
    getScrollContainer: () => scrollContainerRef,
    onBeforeOpen: () => {
      setShowShortcuts(false);
      setShowBookmarksPopover(false);
      setShowBackupPopover(false);
      setShowTemplatesPanel(false);
    }
  });

  const {
    isResizing,
    getMaxAllowedWidth,
    effectiveDrawerWidth,
    handleResizePointerDown,
    handleResizePointerMove,
    handleResizePointerEnd,
    handleResizeKeyDown
  } = useChatDrawerResize({
    drawerWidth: () => props.drawerWidth,
    onResizeDrawerWidth: (nextWidth) => props.onResizeDrawerWidth(nextWidth)
  });

  const scrollToBottom = () => {
    if (scrollContainerRef) {
      scrollContainerRef.scrollTop = scrollContainerRef.scrollHeight;
    }
  };

  const jumpAndHighlightMessage = (
    threadId: string,
    msgId: string,
    options?: { closeBookmarks?: boolean; syncSearchMatch?: boolean }
  ) => {
    if (threadId !== props.activeThread.id) {
      props.onSelectThread(threadId);
    }
    if (options?.closeBookmarks) {
      setShowBookmarksPopover(false);
    }
    if (highlightTimer) clearTimeout(highlightTimer);
    setHighlightedMsgId(msgId);
    const tryScroll = (attemptsLeft: number) => {
      if (options?.syncSearchMatch) {
        const bucket = threadSearchResults().perMessageCounts[msgId];
        if (bucket && bucket.count > 0) {
          setMsgSearchActiveIdx(bucket.startGlobalIndex);
        }
      }
      const container = scrollContainerRef;
      const target = container
        ? Array.from(container.querySelectorAll<HTMLElement>('[data-msg-id]')).find(
            (el) => el.getAttribute('data-msg-id') === msgId
          )
        : undefined;
      if (target) {
        target.scrollIntoView({ block: 'center', behavior: 'smooth' });
        highlightTimer = setTimeout(() => {
          setHighlightedMsgId((cur) => (cur === msgId ? null : cur));
        }, 1800);
        return;
      }
      if (attemptsLeft > 0) {
        requestAnimationFrame(() => tryScroll(attemptsLeft - 1));
      } else {
        highlightTimer = setTimeout(() => {
          setHighlightedMsgId((cur) => (cur === msgId ? null : cur));
        }, 800);
      }
    };
    requestAnimationFrame(() => tryScroll(5));
  };

  const handleJumpToBookmark = (threadId: string, msgId: string) =>
    jumpAndHighlightMessage(threadId, msgId, { closeBookmarks: true });

  const handleJumpToCrossThreadHit = (threadId: string, msgId: string) =>
    jumpAndHighlightMessage(threadId, msgId, { syncSearchMatch: true });

  const startThreadRename = () => {
    setRenameDraft(props.activeThread.title);
    setIsRenamingThread(true);
    queueMicrotask(() => {
      renameInputRef?.focus();
      renameInputRef?.select();
    });
  };

  const cancelThreadRename = () => {
    setIsRenamingThread(false);
    setRenameDraft('');
  };

  const saveThreadRename = () => {
    const cleaned = renameDraft().trim();
    if (cleaned) {
      props.onRenameThread(props.activeThread.id, cleaned);
    }
    setIsRenamingThread(false);
    setRenameDraft('');
  };

  const startEditMessage = (msgId: string, currentContent: string) => {
    if (streaming()) return;
    setEditingMsgId(msgId);
    setEditMsgDraft(currentContent);
    queueMicrotask(() => {
      editInputRef?.focus();
      editInputRef?.select();
    });
  };

  const cancelEditMessage = () => {
    setEditingMsgId(null);
    setEditMsgDraft('');
  };

  createEffect(() => {
    void props.activeThread.id;
    setIsRenamingThread(false);
    setRenameDraft('');
    setEditingMsgId(null);
    setEditMsgDraft('');
  });

  createEffect(() => {
    if (props.open) {
      void props.messages.length;
      queueMicrotask(() => {
        if (!showMsgSearch() || !msgSearchQuery().trim()) {
          scrollToBottom();
        }
        if (!showRoleForm() && !isRenamingThread() && !editingMsgId() && !showMsgSearch()) {
          inputRef?.focus();
        }
      });
    }
  });

  onMount(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!props.open) return;

      const shortcut = resolveChatDrawerShortcutAction({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        isOpen: props.open
      });
      if (shortcut === 'new_thread') {
        if (streaming()) return;
        e.preventDefault();
        e.stopPropagation();
        setThreadSearchQuery('');
        setShowShortcuts(false);
        props.onCreateThread(resolvedVideoContext()?.title);
        return;
      }
      if (shortcut === 'focus_search') {
        e.preventDefault();
        e.stopPropagation();
        setIsRenamingThread(false);
        setShowShortcuts(false);
        queueMicrotask(() => {
          searchInputRef?.focus();
          searchInputRef?.select();
        });
        return;
      }
      if (shortcut === 'toggle_msg_search') {
        e.preventDefault();
        e.stopPropagation();
        toggleMsgSearch();
        return;
      }
      if (shortcut === 'rename_thread') {
        if (streaming()) return;
        e.preventDefault();
        e.stopPropagation();
        setShowShortcuts(false);
        startThreadRename();
        return;
      }
      if (shortcut === 'toggle_pin') {
        if (streaming()) return;
        e.preventDefault();
        e.stopPropagation();
        props.onTogglePinThread(props.activeThread.id);
        return;
      }

      if (e.key !== 'Escape') return;
      if (slashMenuOpen()) {
        e.preventDefault();
        e.stopPropagation();
        setSlashDismissed(true);
        return;
      }
      if (showBookmarksPopover()) {
        e.preventDefault();
        e.stopPropagation();
        setShowBookmarksPopover(false);
        return;
      }
      if (showBackupPopover()) {
        e.preventDefault();
        e.stopPropagation();
        setShowBackupPopover(false);
        return;
      }
      if (showShortcuts()) {
        e.preventDefault();
        e.stopPropagation();
        setShowShortcuts(false);
        return;
      }
      if (showTemplatesPanel()) {
        e.preventDefault();
        e.stopPropagation();
        setShowTemplatesPanel(false);
        return;
      }
      if (showThreadCleanup()) {
        e.preventDefault();
        e.stopPropagation();
        setShowThreadCleanup(false);
        return;
      }
      if (editingMsgId()) {
        e.preventDefault();
        e.stopPropagation();
        cancelEditMessage();
        return;
      }
      if (isRenamingThread()) {
        e.preventDefault();
        e.stopPropagation();
        cancelThreadRename();
        return;
      }
      if (showRoleForm()) {
        e.preventDefault();
        e.stopPropagation();
        setShowRoleForm(false);
        setRoleError(null);
        return;
      }
      if (showMsgSearch()) {
        e.preventDefault();
        e.stopPropagation();
        if (msgSearchQuery().trim()) {
          setMsgSearchQuery('');
        } else {
          setShowMsgSearch(false);
        }
        return;
      }
      if (threadSearchQuery().trim()) {
        e.preventDefault();
        e.stopPropagation();
        setThreadSearchQuery('');
        return;
      }
      if (pinnedOnlyThreads()) {
        e.preventDefault();
        e.stopPropagation();
        setPinnedOnlyThreads(false);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      props.onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    onCleanup(() => {
      window.removeEventListener('keydown', onKeyDown, true);
      if (exportTimer) clearTimeout(exportTimer);
      if (highlightTimer) clearTimeout(highlightTimer);
      stopChatTts();
    });
  });

  const resolvedVideoContext = () => {
    const candidates = props.videoContextCandidates || [];
    if (candidates.length > 0) {
      return resolveSelectedChatVideoContext(
        candidates,
        props.selectedContextVideoId,
        props.activeWindowVideoId
      );
    }
    return buildVideoChatContext(props.currentVideoContext);
  };

  const flashExportStatus = (kind: 'copied' | 'downloaded') => {
    setExportStatus(kind);
    if (exportTimer) clearTimeout(exportTimer);
    exportTimer = setTimeout(() => setExportStatus('idle'), 2000);
  };

  const handleExportDownload = () => {
    const ctx = props.includeVideoContext ? resolvedVideoContext() : null;
    const md = formatChatThreadExportMarkdown(props.activeThread, props.activeRole, ctx);
    triggerTextFileDownload(
      md,
      sanitizeMarkdownFilename(props.activeThread.title),
      'text/markdown;charset=utf-8'
    );
    flashExportStatus('downloaded');
  };

  const handleExportCopy = async () => {
    const ctx = props.includeVideoContext ? resolvedVideoContext() : null;
    const md = formatChatThreadExportMarkdown(props.activeThread, props.activeRole, ctx);
    await copyTextWithFallback(md);
    flashExportStatus('copied');
  };

  const handleSaveCustomRole = () => {
    const res = props.onCreateRole(newRoleLabel(), newRoleInstruction());
    if (!res.added) {
      setRoleError(res.error || 'Could not save custom role.');
      return;
    }
    setNewRoleLabel('');
    setNewRoleInstruction('');
    setRoleError(null);
    setShowRoleForm(false);
  };

  const usageMetrics = createMemo(() =>
    computeChatUsageMetrics({
      draftText: inputVal(),
      systemInstruction: props.activeRole.instruction,
      historyMessages: props.messages,
      includeVideoContext: props.includeVideoContext,
      videoContext: props.includeVideoContext ? resolvedVideoContext() : null,
      modelId: props.selectedModel
    })
  );

  const activeModelSpec = createMemo(() => getChatModelOption(props.selectedModel));

  return (
    <Show when={props.open}>
      <aside
        data-testid="ai-chat-drawer"
        role="complementary"
        aria-label="Gemini Helium AI Chat Drawer"
        style={{ '--chat-drawer-width': `${effectiveDrawerWidth()}px` }}
        class={`fixed right-0 top-0 bottom-0 w-full sm:w-[var(--chat-drawer-width,384px)] max-w-full bg-[var(--md-sys-color-surface-container-low)] border-l border-[var(--md-sys-color-outline-variant)] shadow-2xl z-[60] flex flex-col font-sans ${isResizing() ? 'select-none' : ''}`}
      >
        <div
          data-testid="chat-drawer-resize-handle"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize AI chat drawer width"
          aria-valuemin={MIN_CHAT_DRAWER_WIDTH}
          aria-valuemax={getMaxAllowedWidth()}
          aria-valuenow={effectiveDrawerWidth()}
          tabIndex={0}
          title="Drag to resize · Double-click to reset · ArrowLeft/ArrowRight keys"
          onPointerDown={handleResizePointerDown}
          onPointerMove={handleResizePointerMove}
          onPointerUp={handleResizePointerEnd}
          onPointerCancel={handleResizePointerEnd}
          onDblClick={() => props.onResizeDrawerWidth(DEFAULT_CHAT_DRAWER_WIDTH)}
          onKeyDown={handleResizeKeyDown}
          class={`hidden sm:flex items-center justify-center absolute -left-1.5 top-0 bottom-0 w-3 cursor-col-resize z-10 group focus:outline-none ${isResizing() ? 'bg-[var(--md-sys-color-primary)]/20' : 'hover:bg-[var(--md-sys-color-primary)]/15'}`}
        >
          <span
            class={`w-0.5 h-12 rounded-full transition-colors ${isResizing() ? 'bg-[var(--md-sys-color-primary)]' : 'bg-[var(--md-sys-color-outline-variant)]/70 group-hover:bg-[var(--md-sys-color-primary)] group-focus-visible:bg-[var(--md-sys-color-primary)]'}`}
          />
        </div>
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
                  {activeModelSpec().id}
                </span>
                {' · '}
                {activeModelSpec().tierLabel}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-0 shrink-0">
            <button
              type="button"
              data-testid="chat-msg-search-toggle-btn"
              onClick={toggleMsgSearch}
              aria-pressed={showMsgSearch()}
              title="Search messages inside this conversation (Alt+Shift+M)"
              aria-label="Search messages inside conversation"
              class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
                showMsgSearch()
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              <Search class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-bookmarks-btn"
              onClick={() => {
                setShowBookmarksPopover((v) => !v);
                setShowShortcuts(false);
                setShowBackupPopover(false);
                setShowTemplatesPanel(false);
              }}
              aria-expanded={showBookmarksPopover()}
              title={
                totalBookmarks() > 0
                  ? `Starred messages & bookmarks (${totalBookmarks()})`
                  : 'Starred messages & bookmarks'
              }
              aria-label="Toggle starred messages and bookmarks"
              class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
                showBookmarksPopover()
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : totalBookmarks() > 0
                  ? 'text-amber-500'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              <Star class={`w-3.5 h-3.5 ${totalBookmarks() > 0 && !showBookmarksPopover() ? 'fill-amber-500' : ''}`} />
            </button>
            <button
              type="button"
              data-testid="chat-templates-btn"
              onClick={() => {
                setShowTemplatesPanel((v) => !v);
                setShowBookmarksPopover(false);
                setShowShortcuts(false);
                setShowBackupPopover(false);
                setSlashDismissed(true);
              }}
              aria-expanded={showTemplatesPanel()}
              title="Prompt templates & slash commands"
              aria-label="Toggle prompt templates manager"
              class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
                showTemplatesPanel()
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              <BookMarked class="w-3.5 h-3.5" />
            </button>
            <Show when={props.onImportBackup}>
              <button
                type="button"
                data-testid="chat-backup-btn"
                onClick={() => {
                  setShowBackupPopover((v) => !v);
                  setShowBookmarksPopover(false);
                  setShowShortcuts(false);
                  setShowTemplatesPanel(false);
                }}
                aria-expanded={showBackupPopover()}
                title="Backup & restore all conversations as JSON"
                aria-label="Backup and restore conversations"
                class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
                  showBackupPopover()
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
              onClick={() => {
                setShowShortcuts((v) => !v);
                setShowBookmarksPopover(false);
                setShowBackupPopover(false);
                setShowTemplatesPanel(false);
              }}
              aria-expanded={showShortcuts()}
              title="Keyboard shortcuts"
              aria-label="Show AI chat keyboard shortcuts"
              class={`p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
                showShortcuts()
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              <Keyboard class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-copy-md-btn"
              onClick={() => void handleExportCopy()}
              disabled={props.messages.length === 0}
              title="Copy thread as Markdown"
              aria-label="Copy chat thread as Markdown"
              class="p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
            >
              {exportStatus() === 'copied' ? (
                <Check class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
              ) : (
                <Copy class="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              data-testid="chat-export-md-btn"
              onClick={handleExportDownload}
              disabled={props.messages.length === 0}
              title="Export thread as Markdown (.md)"
              aria-label="Download chat thread as Markdown"
              class="p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
            >
              {exportStatus() === 'downloaded' ? (
                <Check class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
              ) : (
                <Download class="w-3.5 h-3.5" />
              )}
            </button>
            <button
              type="button"
              data-testid="chat-clear-history-btn"
              onClick={() => props.onClearHistory()}
              disabled={props.messages.length === 0 || streaming()}
              title="Clear current thread messages"
              aria-label="Clear chat history"
              class="p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-close-btn"
              onClick={() => props.onClose()}
              title="Close chat drawer (Esc)"
              aria-label="Close AI chat drawer"
              class="p-1 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
          <Show when={showBookmarksPopover()}>
            <Suspense fallback={null}>
              <LazyChatBookmarksPopover
                threads={props.threads}
                activeThreadId={props.activeThread.id}
                onJumpToBookmark={handleJumpToBookmark}
                onUnstarMessage={(threadId, msgId) => props.onToggleStarMessage?.(msgId, threadId)}
                onImportBookmarks={props.onImportBookmarks}
                onClose={() => setShowBookmarksPopover(false)}
              />
            </Suspense>
          </Show>
          <Show when={showBackupPopover() && props.onImportBackup}>
            <Suspense fallback={null}>
              <LazyChatBackupPopover
                threads={props.threads}
                customRoles={props.customRoles || []}
                customPromptTemplates={props.customPromptTemplates || []}
                activeThreadId={props.activeThread.id}
                selectedModel={props.selectedModel}
                streaming={streaming()}
                onImportBackup={props.onImportBackup!}
                onClose={() => setShowBackupPopover(false)}
              />
            </Suspense>
          </Show>
          <Show when={showShortcuts()}>
            <Suspense fallback={null}>
              <LazyChatShortcutsPopover drawerWidth={effectiveDrawerWidth()} />
            </Suspense>
          </Show>
        </div>

        <ChatThreadBar
          threads={props.threads}
          activeThread={props.activeThread}
          streaming={streaming()}
          threadSearchQuery={threadSearchQuery()}
          onThreadSearchChange={setThreadSearchQuery}
          pinnedOnly={pinnedOnlyThreads()}
          onTogglePinnedOnly={() => setPinnedOnlyThreads((v) => !v)}
          cleanupOpen={showThreadCleanup()}
          onSetCleanupOpen={setShowThreadCleanup}
          onCleanupEmptyThreads={props.onCleanupEmptyThreads}
          onCleanupUnpinnedThreads={props.onCleanupUnpinnedThreads}
          isRenaming={isRenamingThread()}
          renameDraft={renameDraft()}
          setRenameInputRef={(el) => {
            renameInputRef = el;
          }}
          setSearchInputRef={(el) => {
            searchInputRef = el;
          }}
          onRenameDraftChange={setRenameDraft}
          onStartRename={startThreadRename}
          onSaveRename={saveThreadRename}
          onCancelRename={cancelThreadRename}
          onSelectThread={props.onSelectThread}
          onTogglePinThread={props.onTogglePinThread}
          onCreateThread={() => {
            setThreadSearchQuery('');
            setPinnedOnlyThreads(false);
            setShowThreadCleanup(false);
            props.onCreateThread(resolvedVideoContext()?.title);
          }}
          onDeleteThread={props.onDeleteThread}
        />

        <ChatRolePanel
          allRoles={props.allRoles}
          activeRole={props.activeRole}
          showRoleForm={showRoleForm()}
          newRoleLabel={newRoleLabel()}
          newRoleInstruction={newRoleInstruction()}
          roleError={roleError()}
          includeVideoContext={props.includeVideoContext}
          videoContextTitle={resolvedVideoContext()?.title || null}
          videoContextCandidates={props.videoContextCandidates || []}
          selectedContextVideoId={props.selectedContextVideoId}
          onSelectRoleId={props.onSelectRoleId}
          onToggleRoleForm={() => {
            setShowRoleForm((v) => !v);
            setRoleError(null);
          }}
          onDeleteRole={props.onDeleteRole}
          onNewRoleLabelChange={setNewRoleLabel}
          onNewRoleInstructionChange={setNewRoleInstruction}
          onSaveCustomRole={handleSaveCustomRole}
          onToggleIncludeVideoContext={props.onToggleIncludeVideoContext}
          onSelectContextVideoId={props.onSelectContextVideoId}
        />

        <Show when={showMsgSearch()}>
          <Suspense fallback={null}>
            <LazyChatMessageSearchBar
              query={msgSearchQuery()}
              searchScope={searchScope()}
              totalThreadMatches={threadSearchResults().totalMatches}
              threadSearchSummary={msgSearchSummary()}
              crossThreadResults={crossThreadResults()}
              threadsCount={props.threads.length}
              activeThreadId={props.activeThread.id}
              setInputRef={setMsgSearchInputRef}
              onQueryChange={setMsgSearchQuery}
              onScopeChange={setSearchScope}
              onJumpMatch={jumpToThreadSearchMatch}
              onClearOrClose={clearOrCloseMsgSearch}
              onCloseAndFocusComposer={() => {
                setShowMsgSearch(false);
                inputRef?.focus();
              }}
              onJumpToCrossThreadHit={handleJumpToCrossThreadHit}
            />
          </Suspense>
        </Show>

        <ChatMessageList
          messages={props.messages}
          streaming={streaming()}
          streamingMsgId={streamingMsgId()}
          streamingMsgIsRetry={streamingMsgIsRetry()}
          streamModelLabel={streamModelLabel()}
          streamFallbackFrom={streamFallbackFrom()}
          hasActiveVideoContext={Boolean(props.includeVideoContext && resolvedVideoContext())}
          editingMsgId={editingMsgId()}
          editMsgDraft={editMsgDraft()}
          setEditInputRef={(el) => {
            editInputRef = el;
          }}
          setScrollRef={(el) => {
            scrollContainerRef = el;
          }}
          onStartEditMessage={startEditMessage}
          onEditMsgDraftChange={setEditMsgDraft}
          onSaveEditMessage={handleSaveEditMessage}
          onCancelEditMessage={cancelEditMessage}
          onRetryMessage={handleRetryClean}
          onSelectMessageVersion={handleSelectMessageVersion}
          onDeleteMessage={(msgId) => {
            if (editingMsgId() === msgId) cancelEditMessage();
            props.onDeleteMessage(msgId);
          }}
          onQuickPrompt={(prompt) => sendPromptText(prompt, false)}
          searchQuery={showMsgSearch() ? msgSearchQuery() : ''}
          searchPerMessageCounts={threadSearchResults().perMessageCounts}
          activeGlobalMatchIdx={msgSearchActiveIdx()}
          ttsMsgId={ttsMsgId()}
          ttsStatus={ttsStatus()}
          onToggleMessageTts={toggleMessageTts}
          onBranchThreadFromMessage={props.onBranchThreadFromMessage}
          onToggleStarMessage={props.onToggleStarMessage ? (msgId) => props.onToggleStarMessage?.(msgId) : undefined}
          highlightedMsgId={highlightedMsgId()}
        />

        <Show when={showTemplatesPanel()}>
          <Suspense fallback={null}>
            <LazyChatTemplatesPanel
              templates={props.promptTemplates}
              onInsertTemplate={insertPromptTemplate}
              onCreateTemplate={props.onCreatePromptTemplate}
              onDeleteTemplate={props.onDeletePromptTemplate}
              onClose={() => setShowTemplatesPanel(false)}
            />
          </Suspense>
        </Show>

        <ChatComposerBar
          inputVal={inputVal()}
          streaming={streaming()}
          selectedModel={props.selectedModel}
          usage={usageMetrics()}
          slashMenuOpen={slashMenuOpen()}
          slashQuery={slashQuery().query}
          slashMatches={slashMatches()}
          slashActiveIdx={slashActiveIdx()}
          setInputRef={(el) => {
            inputRef = el;
          }}
          onInputChange={(val) => {
            setInputVal(val);
            setSlashDismissed(false);
            setSlashActiveIdx(0);
          }}
          onSlashActiveIdxChange={setSlashActiveIdx}
          onSelectSlashTemplate={insertPromptTemplate}
          onSend={handleSend}
          onStop={handleStopStream}
          onSelectModel={props.onSelectModel}
        />
      </aside>
    </Show>
  );
};
