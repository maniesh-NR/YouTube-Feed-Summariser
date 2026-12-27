import { Show, createEffect, createMemo, createSignal, on, onCleanup, onMount, type Component } from 'solid-js';
import { BookMarked, Bot, Check, ChevronDown, ChevronUp, Copy, Download, Keyboard, Search, Trash2, X } from 'lucide-solid';
import { copyTextWithFallback } from '../utils/clipboard';
import { triggerTextFileDownload } from '../utils/simulator-exports';
import { rankBrowserSpeechVoices } from '../utils/userscript-helpers';
import {
  CHAT_DRAWER_SHORTCUTS,
  DEFAULT_CHAT_DRAWER_WIDTH,
  MAX_CHAT_DRAWER_WIDTH,
  MAX_CHAT_SERVER_MESSAGE_CHARS,
  MIN_CHAT_DRAWER_WIDTH,
  applyPromptTemplate,
  buildChatHistoryPayload,
  buildVideoChatContext,
  clampChatDrawerWidth,
  computeChatUsageMetrics,
  findThreadMessageMatches,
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
  resolveThreadSearchSummary,
  sanitizeMarkdownFilename,
  selectChatMessageVersion,
  stepThreadSearchMatchIndex,
  createSpeechUtterance,
  prepareChatMessageForSpeech,
  type ChatMessage,
  type ChatModelId,
  type ChatPromptTemplate,
  type ChatSystemRole,
  type ChatThread,
  type ChatVideoContext
} from '../utils/chat-drawer';
import { ChatComposerBar } from './chat-drawer/ChatComposerBar';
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
  onCreatePromptTemplate: (input: { command: string; title: string; prompt: string }) => {
    added: ChatPromptTemplate | null;
    error?: string;
  };
  onDeletePromptTemplate: (idOrCommand: string) => void;
  onBranchThreadFromMessage?: (msgId: string) => void;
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
  const [isResizing, setIsResizing] = createSignal(false);
  const [showShortcuts, setShowShortcuts] = createSignal(false);
  const [showTemplatesPanel, setShowTemplatesPanel] = createSignal(false);
  const [slashDismissed, setSlashDismissed] = createSignal(false);
  const [slashActiveIdx, setSlashActiveIdx] = createSignal(0);
  const [streamingMsgId, setStreamingMsgId] = createSignal<string | null>(null);
  const [streamingMsgIsRetry, setStreamingMsgIsRetry] = createSignal(false);
  const [showMsgSearch, setShowMsgSearch] = createSignal(false);
  const [msgSearchQuery, setMsgSearchQuery] = createSignal('');
  const [msgSearchActiveIdx, setMsgSearchActiveIdx] = createSignal(-1);
  const [ttsMsgId, setTtsMsgId] = createSignal<string | null>(null);
  const [ttsStatus, setTtsStatus] = createSignal<'idle' | 'playing' | 'paused'>('idle');
  let activeUtterance: any = null;

  const stopChatTts = () => {
    if (typeof window !== 'undefined' && (window as any).speechSynthesis) {
      try {
        (window as any).speechSynthesis.cancel();
      } catch (_) {}
    }
    setTtsMsgId(null);
    setTtsStatus('idle');
    activeUtterance = null;
  };

  createEffect(
    on(
      () => props.open,
      (open) => {
        if (!open) stopChatTts();
      }
    )
  );

  createEffect(
    on(
      () => props.activeThread?.id,
      () => {
        stopChatTts();
      }
    )
  );

  const toggleMessageTts = (msgId: string, content: string, _role: 'user' | 'model') => {
    if (ttsMsgId() === msgId && (ttsStatus() === 'playing' || ttsStatus() === 'paused')) {
      stopChatTts();
      return;
    }
    stopChatTts();

    if (typeof window === 'undefined' || !(window as any).speechSynthesis) {
      return;
    }

    const cleaned = prepareChatMessageForSpeech(content);
    if (!cleaned) return;

    let targetVoice: any = null;
    try {
      const rawVoices = (window as any).speechSynthesis.getVoices
        ? (window as any).speechSynthesis.getVoices()
        : [];
      const ranked = rankBrowserSpeechVoices(rawVoices);
      targetVoice = ranked[0] || rawVoices[0] || null;
    } catch (_) {}

    const utt = createSpeechUtterance(cleaned, { rate: 1.0, voice: targetVoice });
    if (!utt) return;

    utt.onstart = () => {
      setTtsMsgId(msgId);
      setTtsStatus('playing');
    };
    utt.onend = () => {
      if (ttsMsgId() === msgId) {
        setTtsMsgId(null);
        setTtsStatus('idle');
        activeUtterance = null;
      }
    };
    utt.onerror = () => {
      if (ttsMsgId() === msgId) {
        setTtsMsgId(null);
        setTtsStatus('idle');
        activeUtterance = null;
      }
    };

    activeUtterance = utt;
    setTtsMsgId(msgId);
    setTtsStatus('playing');
    try {
      (window as any).speechSynthesis.speak(utt);
    } catch (_) {
      stopChatTts();
    }
  };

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
  let msgSearchInputRef: HTMLInputElement | undefined;
  let editInputRef: HTMLTextAreaElement | undefined;
  let activeAbortController: AbortController | null = null;
  let exportTimer: ReturnType<typeof setTimeout> | null = null;
  let dragStartX = 0;
  let dragStartWidth = DEFAULT_CHAT_DRAWER_WIDTH;

  const threadSearchResults = createMemo(() =>
    showMsgSearch()
      ? findThreadMessageMatches(props.messages, msgSearchQuery())
      : { query: '', totalMatches: 0, matches: [], perMessageCounts: {} }
  );

  const msgSearchSummary = createMemo(() =>
    resolveThreadSearchSummary(
      msgSearchActiveIdx(),
      threadSearchResults().totalMatches,
      msgSearchQuery()
    )
  );

  const jumpToThreadSearchMatch = (delta: number) => {
    const total = threadSearchResults().totalMatches;
    if (total <= 0) return;
    setMsgSearchActiveIdx((prev) => stepThreadSearchMatchIndex(prev, total, delta));
  };

  const openMsgSearch = () => {
    setShowMsgSearch(true);
    setShowShortcuts(false);
    setShowTemplatesPanel(false);
    queueMicrotask(() => {
      msgSearchInputRef?.focus();
      msgSearchInputRef?.select();
    });
  };

  const toggleMsgSearch = () => {
    if (showMsgSearch()) {
      setShowMsgSearch(false);
      setMsgSearchQuery('');
      setMsgSearchActiveIdx(-1);
    } else {
      openMsgSearch();
    }
  };

  const getMaxAllowedWidth = () =>
    typeof window !== 'undefined'
      ? Math.max(MIN_CHAT_DRAWER_WIDTH, Math.min(MAX_CHAT_DRAWER_WIDTH, Math.floor(window.innerWidth - 32)))
      : MAX_CHAT_DRAWER_WIDTH;

  const effectiveDrawerWidth = () =>
    clampChatDrawerWidth(
      props.drawerWidth,
      typeof window !== 'undefined' ? window.innerWidth : undefined
    );

  const handleResizePointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    dragStartX = e.clientX;
    dragStartWidth = effectiveDrawerWidth();
    setIsResizing(true);
    try {
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors in synthetic test environments
    }
  };

  const handleResizePointerMove = (e: PointerEvent) => {
    if (!isResizing()) return;
    const delta = dragStartX - e.clientX;
    props.onResizeDrawerWidth(dragStartWidth + delta);
  };

  const handleResizePointerEnd = (e: PointerEvent) => {
    if (!isResizing()) return;
    setIsResizing(false);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
  };

  const handleResizeKeyDown = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 64 : 24;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      e.stopPropagation();
      props.onResizeDrawerWidth(effectiveDrawerWidth() + step);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      e.stopPropagation();
      props.onResizeDrawerWidth(effectiveDrawerWidth() - step);
    } else if (e.key === 'Home' || e.key === 'Enter' || e.key === '0') {
      e.preventDefault();
      e.stopPropagation();
      props.onResizeDrawerWidth(DEFAULT_CHAT_DRAWER_WIDTH);
    }
  };

  const scrollToBottom = () => {
    if (scrollContainerRef) {
      scrollContainerRef.scrollTop = scrollContainerRef.scrollHeight;
    }
  };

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
    setMsgSearchActiveIdx(threadSearchResults().totalMatches > 0 ? 0 : -1);
  });

  createEffect(() => {
    void msgSearchQuery();
    const total = threadSearchResults().totalMatches;
    setMsgSearchActiveIdx(total > 0 ? 0 : -1);
  });

  createEffect(() => {
    const total = threadSearchResults().totalMatches;
    const active = msgSearchActiveIdx();
    if (total <= 0 && active !== -1) {
      setMsgSearchActiveIdx(-1);
    } else if (total > 0 && (active < 0 || active >= total)) {
      setMsgSearchActiveIdx(Math.max(0, Math.min(total - 1, active)));
    }
  });

  createEffect(() => {
    const active = msgSearchActiveIdx();
    const query = msgSearchQuery().trim();
    void props.activeThread.id;
    if (!props.open || !showMsgSearch() || !query || active < 0) return;
    requestAnimationFrame(() => {
      const el = scrollContainerRef?.querySelector<HTMLElement>(
        '[data-testid="chat-search-highlight"][data-active="true"]'
      );
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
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
      sanitizeMarkdownFilename(props.activeThread.title),
      md,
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
        <div class="relative px-4 py-3 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center justify-between gap-2">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-xl bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)] flex items-center justify-center shrink-0">
              <Bot class="w-4 h-4" />
            </div>
            <div class="min-w-0">
              <h2 class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] truncate whitespace-nowrap">
                AI Chat Assistant
              </h2>
              <p class="text-[11px] text-[var(--md-sys-color-on-surface-variant)] truncate whitespace-nowrap">
                <span data-testid="chat-header-model-id" class="font-mono text-[10px] text-[var(--md-sys-color-primary)]">
                  {activeModelSpec().id}
                </span>
                {' · '}
                {activeModelSpec().tierLabel}
              </p>
            </div>
          </div>
          <div class="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              data-testid="chat-msg-search-toggle-btn"
              onClick={toggleMsgSearch}
              aria-pressed={showMsgSearch()}
              title="Search messages inside this conversation (Alt+Shift+M)"
              aria-label="Search messages inside conversation"
              class={`p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
                showMsgSearch()
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              <Search class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-templates-btn"
              onClick={() => {
                setShowTemplatesPanel((v) => !v);
                setShowShortcuts(false);
                setSlashDismissed(true);
              }}
              aria-expanded={showTemplatesPanel()}
              title="Prompt templates & slash commands"
              aria-label="Toggle prompt templates manager"
              class={`p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
                showTemplatesPanel()
                  ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                  : 'text-[var(--md-sys-color-on-surface-variant)]'
              }`}
            >
              <BookMarked class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-shortcuts-btn"
              onClick={() => {
                setShowShortcuts((v) => !v);
                setShowTemplatesPanel(false);
              }}
              aria-expanded={showShortcuts()}
              title="Keyboard shortcuts"
              aria-label="Show AI chat keyboard shortcuts"
              class={`p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] cursor-pointer ${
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
              class="p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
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
              class="p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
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
              class="p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] disabled:opacity-40 cursor-pointer"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-close-btn"
              onClick={() => props.onClose()}
              title="Close chat drawer (Esc)"
              aria-label="Close AI chat drawer"
              class="p-1.5 rounded-lg hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
            >
              <X class="w-4 h-4" />
            </button>
          </div>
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
            class="px-3.5 py-2 border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] flex items-center gap-1.5 text-xs"
          >
            <div class="relative flex-1 min-w-0">
              <Search class="w-3 h-3 text-[var(--md-sys-color-on-surface-variant)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={(el) => {
                  msgSearchInputRef = el;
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
                aria-label="Find text in current conversation"
                placeholder="Find in conversation... (Enter next)"
                class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg pl-6 pr-2 py-1 text-[11px] text-[var(--md-sys-color-on-surface)] placeholder:text-[var(--md-sys-color-on-surface-variant)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
              />
            </div>
            <Show when={msgSearchSummary()}>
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
            <button
              type="button"
              data-testid="chat-msg-search-prev-btn"
              onClick={() => jumpToThreadSearchMatch(-1)}
              disabled={threadSearchResults().totalMatches === 0}
              title="Previous match (Shift+Enter)"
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
              title="Next match (Enter)"
              aria-label="Next matching message"
              class="p-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-35 cursor-pointer shrink-0"
            >
              <ChevronDown class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-msg-search-clear-btn"
              onClick={() => {
                if (msgSearchQuery().trim()) {
                  setMsgSearchQuery('');
                  msgSearchInputRef?.focus();
                } else {
                  setShowMsgSearch(false);
                }
              }}
              title={msgSearchQuery().trim() ? 'Clear search text' : 'Close message search'}
              aria-label={msgSearchQuery().trim() ? 'Clear message search' : 'Close message search'}
              class="p-1 rounded-lg text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-highest)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer shrink-0"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </div>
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
