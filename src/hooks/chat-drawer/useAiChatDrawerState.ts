import { createEffect, createMemo, createSignal } from 'solid-js';
import {
  applyPromptTemplate,
  buildVideoChatContext,
  computeChatUsageMetrics,
  countBookmarkedMessages,
  getChatModelOption,
  matchSlashCommandTemplates,
  parseSlashCommandQuery,
  resolveSelectedChatVideoContext,
  type ChatPromptTemplate
} from '../../utils/chat-drawer';
import type { AiChatDrawerProps } from '../../components/chat-drawer/types';
import { useChatDrawerNavigation } from './useChatDrawerNavigation';
import { useChatDrawerResize } from './useChatDrawerResize';
import { useChatDrawerShortcuts } from './useChatDrawerShortcuts';
import { useChatMessageSearch } from './useChatMessageSearch';
import { useChatMessageTts } from './useChatMessageTts';
import { useChatStream } from './useChatStream';

export function useAiChatDrawerState(props: AiChatDrawerProps) {
  const [inputVal, setInputVal] = createSignal('');
  const [showRoleForm, setShowRoleForm] = createSignal(false);
  const [newRoleLabel, setNewRoleLabel] = createSignal('');
  const [newRoleInstruction, setNewRoleInstruction] = createSignal('');
  const [roleError, setRoleError] = createSignal<string | null>(null);
  const [threadSearchQuery, setThreadSearchQuery] = createSignal('');
  const [pinnedOnlyThreads, setPinnedOnlyThreads] = createSignal(false);
  const [showThreadCleanup, setShowThreadCleanup] = createSignal(false);
  const [showShortcuts, setShowShortcuts] = createSignal(false);
  const [showBookmarksPopover, setShowBookmarksPopover] = createSignal(false);
  const [showBackupPopover, setShowBackupPopover] = createSignal(false);
  const [showTemplatesPanel, setShowTemplatesPanel] = createSignal(false);
  const [slashDismissed, setSlashDismissed] = createSignal(false);
  const [slashActiveIdx, setSlashActiveIdx] = createSignal(0);

  let scrollContainerRef: HTMLDivElement | undefined;
  let inputRef: HTMLTextAreaElement | undefined;
  let renameInputRef: HTMLInputElement | undefined;
  let searchInputRef: HTMLInputElement | undefined;
  let editInputRef: HTMLTextAreaElement | undefined;

  const totalBookmarks = createMemo(() =>
    countBookmarkedMessages(props.threads, { scope: 'all' })
  );

  const { ttsMsgId, ttsStatus, stopChatTts, toggleMessageTts } = useChatMessageTts({
    isOpen: () => props.open,
    activeThreadId: () => props.activeThread?.id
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
    getEditMsgDraft: () => editMsgDraft(),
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
    if (count === 0 || slashActiveIdx() >= count) setSlashActiveIdx(0);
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

  const search = useChatMessageSearch({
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

  const resize = useChatDrawerResize({
    drawerWidth: () => props.drawerWidth,
    onResizeDrawerWidth: (nextWidth) => props.onResizeDrawerWidth(nextWidth)
  });

  const nav = useChatDrawerNavigation({
    activeThread: () => props.activeThread,
    activeRole: () => props.activeRole,
    includeVideoContext: () => props.includeVideoContext,
    isStreaming: streaming,
    getResolvedVideoContext: resolvedVideoContext,
    onSelectThread: (threadId) => props.onSelectThread(threadId),
    onRenameThread: (threadId, nextTitle) => props.onRenameThread(threadId, nextTitle),
    setShowBookmarksPopover,
    getScrollContainer: () => scrollContainerRef,
    getRenameInput: () => renameInputRef,
    getEditInput: () => editInputRef,
    getSearchCounts: () => search.threadSearchResults().perMessageCounts,
    setMsgSearchActiveIdx: search.setMsgSearchActiveIdx
  });

  const {
    isRenamingThread,
    setIsRenamingThread,
    editingMsgId,
    editMsgDraft,
    cancelEditMessage,
    cancelThreadRename,
    scrollToBottom,
    startThreadRename,
    cleanupNavigationTimers
  } = nav;

  createEffect(() => {
    if (props.open) {
      void props.messages.length;
      queueMicrotask(() => {
        if (!search.showMsgSearch() || !search.msgSearchQuery().trim()) scrollToBottom();
        if (!showRoleForm() && !isRenamingThread() && !editingMsgId() && !search.showMsgSearch()) {
          inputRef?.focus();
        }
      });
    }
  });

  useChatDrawerShortcuts({
    isOpen: () => props.open,
    isStreaming: streaming,
    activeThreadId: () => props.activeThread.id,
    getVideoContextTitle: () => resolvedVideoContext()?.title,
    slashMenuOpen,
    setSlashDismissed,
    showBookmarksPopover,
    setShowBookmarksPopover,
    showBackupPopover,
    setShowBackupPopover,
    showShortcuts,
    setShowShortcuts,
    showTemplatesPanel,
    setShowTemplatesPanel,
    showThreadCleanup,
    setShowThreadCleanup,
    editingMsgId,
    cancelEditMessage,
    isRenamingThread,
    setIsRenamingThread,
    cancelThreadRename,
    showRoleForm,
    setShowRoleForm,
    setRoleError,
    showMsgSearch: search.showMsgSearch,
    setShowMsgSearch: search.setShowMsgSearch,
    msgSearchQuery: search.msgSearchQuery,
    setMsgSearchQuery: search.setMsgSearchQuery,
    threadSearchQuery,
    setThreadSearchQuery,
    pinnedOnlyThreads,
    setPinnedOnlyThreads,
    toggleMsgSearch: search.toggleMsgSearch,
    startThreadRename,
    onCreateThread: (videoTitle) => props.onCreateThread(videoTitle),
    onTogglePinThread: (threadId) => props.onTogglePinThread(threadId),
    onClose: () => props.onClose(),
    getSearchInputRef: () => searchInputRef,
    onCleanupTimersAndTts: () => {
      cleanupNavigationTimers();
      stopChatTts();
    }
  });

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

  return {
    inputVal, setInputVal,
    showRoleForm, setShowRoleForm,
    newRoleLabel, setNewRoleLabel,
    newRoleInstruction, setNewRoleInstruction,
    roleError, setRoleError,
    threadSearchQuery, setThreadSearchQuery,
    pinnedOnlyThreads, setPinnedOnlyThreads,
    showThreadCleanup, setShowThreadCleanup,
    showShortcuts, setShowShortcuts,
    showBookmarksPopover, setShowBookmarksPopover,
    showBackupPopover, setShowBackupPopover,
    showTemplatesPanel, setShowTemplatesPanel,
    setSlashDismissed, slashActiveIdx, setSlashActiveIdx,
    totalBookmarks, ttsMsgId, ttsStatus, toggleMessageTts,
    resolvedVideoContext,
    streaming, streamModelLabel, streamFallbackFrom, streamingMsgId, streamingMsgIsRetry,
    handleStopStream, sendPromptText, handleSend, handleRetryClean,
    handleSelectMessageVersion, handleSaveEditMessage,
    slashQuery, slashMatches, slashMenuOpen, insertPromptTemplate,
    search, resize, nav,
    handleSaveCustomRole, usageMetrics, activeModelSpec,
    setScrollContainerRef: (el: HTMLDivElement | undefined) => { scrollContainerRef = el; },
    setInputRef: (el: HTMLTextAreaElement | undefined) => { inputRef = el; },
    focusInput: () => inputRef?.focus(),
    setRenameInputRef: (el: HTMLInputElement | undefined) => { renameInputRef = el; },
    setSearchInputRef: (el: HTMLInputElement | undefined) => { searchInputRef = el; },
    setEditInputRef: (el: HTMLTextAreaElement | undefined) => { editInputRef = el; }
  };
}
