import { Show, createEffect, createMemo, createSignal, onCleanup, onMount, type Component } from 'solid-js';
import { Archive, BookMarked, Bot, Check, ChevronDown, ChevronUp, Copy, Download, Keyboard, Search, Star, Trash2, X } from 'lucide-solid';
import { copyTextWithFallback } from '../utils/clipboard';
import { triggerTextFileDownload } from '../utils/simulator-exports';
import {
  CHAT_DRAWER_SHORTCUTS,
  DEFAULT_CHAT_DRAWER_WIDTH,
  MAX_CHAT_SERVER_MESSAGE_CHARS,
  MIN_CHAT_DRAWER_WIDTH,
  applyPromptTemplate,
  buildChatHistoryPayload,
  buildVideoChatContext,
  computeChatUsageMetrics,
  countBookmarkedMessages,
  formatChatThreadExportMarkdown,
  getChatModelOption,
  matchSlashCommandTemplates,
  parseSlashCommandQuery,
  parseSseChunkBuffer,
  appendChatMessageVersion,
  prepareEditAndResendMessages,
  prepareInPlaceRegeneratePlan,
  replaceActiveChatMessageVersion,
  resolveChatDrawerShortcutAction,
  resolveSelectedChatVideoContext,
  sanitizeMarkdownFilename,
  selectChatMessageVersion,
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
import { ChatBackupPopover } from './chat-drawer/ChatBackupPopover';
import { ChatBookmarksPopover } from './chat-drawer/ChatBookmarksPopover';
import { ChatComposerBar } from './chat-drawer/ChatComposerBar';
import { ChatCrossThreadSearchResults } from './chat-drawer/ChatCrossThreadSearchResults';
import { ChatMessageList } from './chat-drawer/ChatMessageList';
import { ChatRolePanel } from './chat-drawer/ChatRolePanel';
import { ChatTemplatesPanel } from './chat-drawer/ChatTemplatesPanel';
import { ChatThreadBar } from './chat-drawer/ChatThreadBar';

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
  const [streaming, setStreaming] = createSignal(false);
  const [streamModelLabel, setStreamModelLabel] = createSignal<string>(props.selectedModel || 'gemini-helium');
  const [streamFallbackFrom, setStreamFallbackFrom] = createSignal<string | null>(null);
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
  const [streamingMsgId, setStreamingMsgId] = createSignal<string | null>(null);
  const [streamingMsgIsRetry, setStreamingMsgIsRetry] = createSignal(false);
  const [highlightedMsgId, setHighlightedMsgId] = createSignal<string | null>(null);
  let highlightTimer: ReturnType<typeof setTimeout> | null = null;

  const totalBookmarks = createMemo(() =>
    countBookmarkedMessages(props.threads, { scope: 'all' })
  );

  const { ttsMsgId, ttsStatus, stopChatTts, toggleMessageTts } = useChatMessageTts({
    isOpen: () => props.open,
    activeThreadId: () => props.activeThread?.id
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
  let activeAbortController: AbortController | null = null;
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
      activeAbortController?.abort();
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

  const handleStopStream = () => {
    activeAbortController?.abort();
    activeAbortController = null;
    setStreaming(false);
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

  const executeChatTurn = async (
    promptText: string,
    displayMessages: ChatMessage[],
    historyMessages: ChatMessage[],
    clearInput: boolean,
    replaceTarget?: { msgId: string; isRetry: boolean; previousContent: string }
  ) => {
    const text = promptText.trim();
    if (!text || text.length > MAX_CHAT_SERVER_MESSAGE_CHARS || streaming()) return;

    const historyPayload = buildChatHistoryPayload(historyMessages);
    const role = props.activeRole;
    const context = props.includeVideoContext ? resolvedVideoContext() : null;
    const chosenModel = props.selectedModel || 'gemini-helium';

    props.setMessages(displayMessages);
    if (clearInput) {
      setInputVal('');
    }

    const assistantId = replaceTarget ? replaceTarget.msgId : `mod_${Date.now() + 1}`;
    let respondingModel: string = chosenModel;
    let fallbackFrom: string | undefined;

    setStreamModelLabel(chosenModel);
    setStreamFallbackFrom(null);
    setStreamingMsgId(replaceTarget ? replaceTarget.msgId : null);
    setStreamingMsgIsRetry(Boolean(replaceTarget?.isRetry));
    setStreaming(true);
    if (!replaceTarget) {
      queueMicrotask(scrollToBottom);
    }

    const controller = new AbortController();
    activeAbortController = controller;
    let assistantInserted = false;
    let receivedDelta = false;
    let versionAppended = false;

    const upsertAssistantText = (content: string, isError = false, markDelta = false) => {
      if (markDelta) receivedDelta = true;
      const snapshot = {
        content,
        timestamp: Date.now(),
        roleId: role.id,
        model: respondingModel,
        ...(fallbackFrom ? { fallbackFrom } : {}),
        ...(isError ? { error: true } : {})
      };
      if (replaceTarget) {
        assistantInserted = true;
        const shouldAppend = !versionAppended;
        versionAppended = true;
        props.setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== assistantId) return m;
            const updated = shouldAppend
              ? appendChatMessageVersion(m, snapshot)
              : replaceActiveChatMessageVersion(m, snapshot);
            return { ...updated, retryPrompt: text };
          })
        );
      } else if (!assistantInserted) {
        assistantInserted = true;
        props.setMessages((prev) => [
          ...prev,
          {
            id: assistantId,
            role: 'model',
            content: snapshot.content,
            timestamp: snapshot.timestamp,
            roleId: snapshot.roleId,
            model: snapshot.model,
            ...(snapshot.fallbackFrom ? { fallbackFrom: snapshot.fallbackFrom } : {}),
            retryPrompt: text,
            ...(isError ? { error: true } : {})
          }
        ]);
      } else {
        props.setMessages((prev) =>
          prev.map((m) => {
            if (m.id !== assistantId) return m;
            const next: ChatMessage = {
              ...m,
              content: snapshot.content,
              roleId: snapshot.roleId,
              model: snapshot.model,
              retryPrompt: text,
              timestamp: snapshot.timestamp
            };
            if (snapshot.fallbackFrom) next.fallbackFrom = snapshot.fallbackFrom;
            else delete next.fallbackFrom;
            if (isError) next.error = true;
            else delete next.error;
            return next;
          })
        );
      }
      if (!replaceTarget) {
        queueMicrotask(scrollToBottom);
      }
    };

    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream'
        },
        body: JSON.stringify({
          message: text,
          model: chosenModel,
          systemInstruction: role.instruction,
          history: historyPayload,
          context,
          includeContext: Boolean(props.includeVideoContext && context),
          stream: true
        }),
        signal: controller.signal
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok && !contentType.includes('text/event-stream')) {
        const errData = (await res.json().catch(() => null)) as { error?: string; model?: string } | null;
        if (errData?.model) respondingModel = errData.model;
        throw new Error(errData?.error || `Request failed (${res.status}).`);
      }

      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let accumulated = '';
        let streamError: string | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          const parsed = parseSseChunkBuffer(buffer, decoder.decode(value, { stream: true }));
          buffer = parsed.rest;
          for (const evt of parsed.events) {
            if (evt.type === 'start') {
              if (evt.model) {
                respondingModel = evt.model;
                setStreamModelLabel(evt.model);
              }
              fallbackFrom = evt.fallbackFrom;
              setStreamFallbackFrom(evt.fallbackFrom || null);
            } else if (evt.type === 'delta' && evt.text) {
              if (evt.model) {
                respondingModel = evt.model;
                setStreamModelLabel(evt.model);
              }
              accumulated += evt.text;
              upsertAssistantText(accumulated, false, true);
            } else if (evt.type === 'done') {
              if (evt.model) respondingModel = evt.model;
              if (evt.fallbackFrom) fallbackFrom = evt.fallbackFrom;
              if (evt.reply && !accumulated) {
                accumulated = evt.reply;
                upsertAssistantText(accumulated, false, true);
              }
            } else if (evt.type === 'error') {
              if (evt.model) respondingModel = evt.model;
              streamError = evt.error;
            }
          }
        }

        if (streamError) {
          throw new Error(streamError);
        }
        if (!accumulated.trim()) {
          upsertAssistantText('No response text was returned by Gemini.', true);
        } else {
          upsertAssistantText(accumulated, false);
        }
      } else {
        const data = (await res.json()) as { reply?: string; error?: string; model?: string; fallbackFrom?: string };
        if (data.model) respondingModel = data.model;
        if (data.fallbackFrom) fallbackFrom = data.fallbackFrom;
        if (data.error) throw new Error(data.error);
        upsertAssistantText(data.reply || 'No response text was returned.', false, true);
      }
    } catch (err: unknown) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        if (replaceTarget && !receivedDelta && !versionAppended) {
          // Leave original message & versions untouched when aborted before first delta
        } else if (!assistantInserted) {
          upsertAssistantText('Generation stopped.', true);
        }
      } else {
        const msg = err instanceof Error ? err.message : 'Could not reach Gemini chat server route.';
        upsertAssistantText(msg, true);
      }
    } finally {
      if (activeAbortController === controller) {
        activeAbortController = null;
      }
      setStreaming(false);
      setStreamingMsgId(null);
      setStreamingMsgIsRetry(false);
      if (!replaceTarget) {
        queueMicrotask(scrollToBottom);
      }
    }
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

  const sendPromptText = (rawText: string, clearInput: boolean) => {
    const text = rawText.trim();
    if (!text || rawText.length > MAX_CHAT_SERVER_MESSAGE_CHARS || streaming()) return;
    const baseMessages = props.messages;
    const userMsg: ChatMessage = {
      id: `usr_${Date.now()}`,
      role: 'user',
      content: text,
      timestamp: Date.now(),
      roleId: props.activeRole.id
    };
    void executeChatTurn(text, [...baseMessages, userMsg], baseMessages, clearInput);
  };

  const handleSend = () => sendPromptText(inputVal(), true);

  const handleRetryClean = (targetMsgId: string) => {
    if (streaming()) return;
    const plan = prepareInPlaceRegeneratePlan(props.messages, targetMsgId);
    if (!plan) return;
    void executeChatTurn(
      plan.prompt,
      props.messages,
      plan.historyBeforeUser,
      false,
      {
        msgId: plan.targetMsgId,
        isRetry: plan.isError,
        previousContent: plan.previousContent
      }
    );
  };

  const handleSelectMessageVersion = (targetMsgId: string, nextIndex: number) => {
    if (streaming()) return;
    props.setMessages((prev) =>
      prev.map((m) => (m.id === targetMsgId ? selectChatMessageVersion(m, nextIndex) : m))
    );
  };

  const handleSaveEditMessage = (targetMsgId: string) => {
    if (streaming()) return;
    const prep = prepareEditAndResendMessages(
      props.messages,
      targetMsgId,
      editMsgDraft(),
      props.activeRole.id
    );
    if (!prep) return;
    setEditingMsgId(null);
    setEditMsgDraft('');
    void executeChatTurn(prep.prompt, prep.updatedMessages, prep.historyBeforeEdited, false);
  };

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
            <ChatBookmarksPopover
              threads={props.threads}
              activeThreadId={props.activeThread.id}
              onJumpToBookmark={handleJumpToBookmark}
              onUnstarMessage={(threadId, msgId) => props.onToggleStarMessage?.(msgId, threadId)}
              onImportBookmarks={props.onImportBookmarks}
              onClose={() => setShowBookmarksPopover(false)}
            />
          </Show>
          <Show when={showBackupPopover() && props.onImportBackup}>
            <ChatBackupPopover
              threads={props.threads}
              customRoles={props.customRoles || []}
              customPromptTemplates={props.customPromptTemplates || []}
              activeThreadId={props.activeThread.id}
              selectedModel={props.selectedModel}
              streaming={streaming()}
              onImportBackup={props.onImportBackup!}
              onClose={() => setShowBackupPopover(false)}
            />
          </Show>
          <Show when={showShortcuts()}>
            <div
              data-testid="chat-shortcuts-popover"
              role="dialog"
              aria-label="AI chat keyboard shortcuts"
              class="absolute right-3 top-full mt-1 w-64 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] shadow-xl p-2.5 z-20 space-y-1.5"
            >
              <div class="flex items-center justify-between pb-1 border-b border-[var(--md-sys-color-outline-variant)]/60">
                <span class="text-[11px] font-semibold text-[var(--md-sys-color-on-surface)]">
                  Keyboard Shortcuts
                </span>
                <span class="text-[10px] font-mono text-[var(--md-sys-color-on-surface-variant)]">
                  {effectiveDrawerWidth()}px
                </span>
              </div>
              <div class="space-y-1">
                {CHAT_DRAWER_SHORTCUTS.map((sc) => (
                  <div class="flex items-center justify-between gap-2 text-[11px]">
                    <span class="text-[var(--md-sys-color-on-surface-variant)] truncate">
                      {sc.label}
                    </span>
                    <kbd class="px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[10px] font-mono text-[var(--md-sys-color-on-surface)] shrink-0">
                      {sc.keys}
                    </kbd>
                  </div>
                ))}
              </div>
              <p class="pt-1 border-t border-[var(--md-sys-color-outline-variant)]/60 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                Drag left border or use Arrow keys on handle to resize. Double-click to reset.
              </p>
            </div>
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
          <div
            data-testid="chat-msg-search-bar"
            class="px-3.5 py-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] space-y-1.5 text-xs"
          >
            <div class="flex items-center gap-1.5">
              <div class="relative flex-1 min-w-0">
                <Search class="w-3 h-3 text-[var(--md-sys-color-on-surface-variant)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  ref={(el) => {
                    setMsgSearchInputRef(el);
                  }}
                  type="text"
                  data-testid="chat-msg-search-input"
                  value={msgSearchQuery()}
                  onInput={(e) => setMsgSearchQuery(e.currentTarget.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      e.stopPropagation();
                      jumpToThreadSearchMatch(e.shiftKey ? -1 : 1);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      e.stopPropagation();
                      if (msgSearchQuery().trim()) {
                        setMsgSearchQuery('');
                      } else {
                        setShowMsgSearch(false);
                        inputRef?.focus();
                      }
                    }
                  }}
                  aria-label={
                    searchScope() === 'all'
                      ? 'Search messages across all threads'
                      : 'Find text in current conversation'
                  }
                  placeholder={
                    searchScope() === 'all'
                      ? 'Search all conversations...'
                      : 'Find in conversation... (Enter next)'
                  }
                  class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg pl-6 pr-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
                />
              </div>
              <Show when={searchScope() === 'thread' && msgSearchSummary()}>
                <span
                  data-testid="chat-msg-search-count"
                  class={`font-mono tabular-nums text-[10px] whitespace-nowrap shrink-0 px-1 ${
                    threadSearchResults().totalMatches === 0
                      ? 'text-[var(--md-sys-color-error)] font-medium'
                      : 'text-[var(--md-sys-color-on-surface-variant)]'
                  }`}
                >
                  {msgSearchSummary()}
                </span>
              </Show>
              <Show when={searchScope() === 'all' && msgSearchQuery().trim()}>
                <span
                  data-testid="chat-msg-search-count"
                  class={`font-mono tabular-nums text-[10px] whitespace-nowrap shrink-0 px-1 ${
                    crossThreadResults().totalMatches === 0
                      ? 'text-[var(--md-sys-color-error)] font-medium'
                      : 'text-[var(--md-sys-color-on-surface-variant)]'
                  }`}
                >
                  {crossThreadResults().totalMatches === 0
                    ? '0 hits'
                    : `${crossThreadResults().totalMatches} ${
                        crossThreadResults().totalMatches === 1 ? 'hit' : 'hits'
                      }`}
                </span>
              </Show>
              <button
                type="button"
                data-testid="chat-msg-search-prev-btn"
                onClick={() => jumpToThreadSearchMatch(-1)}
                disabled={threadSearchResults().totalMatches === 0}
                title="Previous match in active thread (Shift+Enter)"
                aria-label="Previous matching message"
                class="p-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-35 cursor-pointer shrink-0"
              >
                <ChevronUp class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="chat-msg-search-next-btn"
                onClick={() => jumpToThreadSearchMatch(1)}
                disabled={threadSearchResults().totalMatches === 0}
                title="Next match in active thread (Enter)"
                aria-label="Next matching message"
                class="p-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-35 cursor-pointer shrink-0"
              >
                <ChevronDown class="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="chat-msg-search-clear-btn"
                onClick={() => clearOrCloseMsgSearch()}
                title={msgSearchQuery().trim() ? 'Clear search text' : 'Close message search'}
                aria-label={msgSearchQuery().trim() ? 'Clear message search' : 'Close message search'}
                class="p-1 rounded-lg text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer shrink-0"
              >
                <X class="w-3.5 h-3.5" />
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
                  aria-checked={searchScope() === 'thread'}
                  data-testid="chat-msg-search-scope-thread"
                  onClick={() => setSearchScope('thread')}
                  class={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                    searchScope() === 'thread'
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  This thread
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={searchScope() === 'all'}
                  data-testid="chat-msg-search-scope-all"
                  onClick={() => setSearchScope('all')}
                  class={`px-2 py-0.5 rounded-md text-[10px] font-medium whitespace-nowrap cursor-pointer ${
                    searchScope() === 'all'
                      ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                      : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                  }`}
                >
                  All threads
                </button>
              </div>
              <span class="font-mono tabular-nums text-[10px] text-[var(--md-sys-color-on-surface-variant)] whitespace-nowrap">
                {searchScope() === 'all'
                  ? `${props.threads.length} ${props.threads.length === 1 ? 'thread' : 'threads'}`
                  : 'Alt+Shift+M'}
              </span>
            </div>
          </div>
          <Show when={searchScope() === 'all' && msgSearchQuery().trim()}>
            <ChatCrossThreadSearchResults
              results={crossThreadResults()}
              activeThreadId={props.activeThread.id}
              onJumpToHit={handleJumpToCrossThreadHit}
            />
          </Show>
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
          <ChatTemplatesPanel
            templates={props.promptTemplates}
            onInsertTemplate={insertPromptTemplate}
            onCreateTemplate={props.onCreatePromptTemplate}
            onDeleteTemplate={props.onDeletePromptTemplate}
            onClose={() => setShowTemplatesPanel(false)}
          />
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
