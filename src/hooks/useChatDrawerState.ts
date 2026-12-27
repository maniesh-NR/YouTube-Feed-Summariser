import { createEffect, createMemo, createSignal, on } from 'solid-js';
import {
  AI_CHAT_HISTORY_STORAGE_KEY,
  AI_CHAT_PREFS_STORAGE_KEY,
  AI_CHAT_ROLES_STORAGE_KEY,
  AI_CHAT_THREADS_STORAGE_KEY,
  DEFAULT_THREAD_TITLE,
  MAX_CHAT_MESSAGES,
  MAX_CHAT_THREADS,
  addCustomRole,
  clampChatDrawerWidth,
  cleanupEmptyChatThreads,
  cleanupUnpinnedChatThreads,
  createChatThread,
  branchChatThreadFromMessage,
  deleteChatMessage,
  deleteChatThread,
  deriveThreadTitleFromMessage,
  getAllChatRoles,
  migrateLegacyHistoryToThreads,
  normalizeChatHistory,
  normalizeChatPrefs,
  normalizeChatThreads,
  normalizeCustomRoles,
  removeCustomRole,
  renameChatThread,
  resolveActiveChatRole,
  sortChatThreads,
  toggleChatMessageStar,
  togglePinChatThread,
  AI_CHAT_PROMPT_TEMPLATES_STORAGE_KEY,
  addCustomPromptTemplate,
  getAllPromptTemplates,
  normalizePromptTemplates,
  removeCustomPromptTemplate,
  normalizeChatModelId,
  applyChatBackupRestore,
  mergeImportedBookmarksIntoThreads,
  type ChatBookmarksExportItem,
  type ChatBackupPayload,
  type ChatBackupRestoreMode,
  type ChatModelId,
  type ChatMessage,
  type ChatPromptTemplate,
  type ChatSystemRole,
  type ChatThread
} from '../utils/chat-drawer';
import {
  getBrowserLocalStorage,
  safeSimGetJson,
  safeSimSetJson
} from '../utils/simulator-storage';

export function useChatDrawerState() {
  const storage = getBrowserLocalStorage();

  const initialCustomRoles = normalizeCustomRoles(
    safeSimGetJson<unknown>(storage, AI_CHAT_ROLES_STORAGE_KEY, []).value
  );
  const initialCustomTemplates = normalizePromptTemplates(
    safeSimGetJson<unknown>(storage, AI_CHAT_PROMPT_TEMPLATES_STORAGE_KEY, []).value
  );
  const initialPrefs = normalizeChatPrefs(
    safeSimGetJson<unknown>(storage, AI_CHAT_PREFS_STORAGE_KEY, {}).value
  );

  const storedThreads = normalizeChatThreads(
    safeSimGetJson<unknown>(storage, AI_CHAT_THREADS_STORAGE_KEY, []).value
  );
  const initialThreads =
    storedThreads.length > 0
      ? storedThreads
      : migrateLegacyHistoryToThreads(
          safeSimGetJson<unknown>(storage, AI_CHAT_HISTORY_STORAGE_KEY, []).value,
          initialPrefs.activeRoleId
        );
  const initialActiveThreadId = initialThreads.some((t) => t.id === initialPrefs.activeThreadId)
    ? initialPrefs.activeThreadId
    : initialThreads[0].id;

  const [chatDrawerOpen, setChatDrawerOpen] = createSignal(false);
  const [threads, setThreads] = createSignal<ChatThread[]>(initialThreads);
  const [activeThreadId, setActiveThreadId] = createSignal<string>(initialActiveThreadId);
  const [customRoles, setCustomRoles] = createSignal<ChatSystemRole[]>(initialCustomRoles);
  const [customPromptTemplates, setCustomPromptTemplates] =
    createSignal<ChatPromptTemplate[]>(initialCustomTemplates);
  const [activeRoleId, setActiveRoleId] = createSignal<string>(initialPrefs.activeRoleId);
  const [includeVideoContext, setIncludeVideoContext] = createSignal<boolean>(
    initialPrefs.includeVideoContext
  );
  const [selectedContextVideoId, setSelectedContextVideoId] = createSignal<string>(
    initialPrefs.selectedContextVideoId || 'auto'
  );
  const [selectedModel, setSelectedModelRaw] = createSignal<ChatModelId>(
    initialPrefs.selectedModel
  );
  const setSelectedModel = (next: string) => {
    setSelectedModelRaw(normalizeChatModelId(next));
  };
  const [drawerWidth, setDrawerWidthRaw] = createSignal<number>(
    clampChatDrawerWidth(
      initialPrefs.drawerWidth,
      typeof window !== 'undefined' ? window.innerWidth : undefined
    )
  );
  const setDrawerWidth = (next: number) => {
    setDrawerWidthRaw(
      clampChatDrawerWidth(next, typeof window !== 'undefined' ? window.innerWidth : undefined)
    );
  };

  const allRoles = createMemo(() => getAllChatRoles(customRoles()));
  const allPromptTemplates = createMemo(() => getAllPromptTemplates(customPromptTemplates()));
  const activeRole = createMemo(() => resolveActiveChatRole(customRoles(), activeRoleId()));
  const activeThread = createMemo(
    () => threads().find((t) => t.id === activeThreadId()) || threads()[0]
  );
  const messages = createMemo<ChatMessage[]>(() => activeThread()?.messages || []);

  const setMessages = (updater: ChatMessage[] | ((prev: ChatMessage[]) => ChatMessage[])) => {
    const targetId = activeThread().id;
    setThreads((prevThreads) =>
      sortChatThreads(
        prevThreads.map((thread) => {
          if (thread.id !== targetId) return thread;
          const nextRaw = typeof updater === 'function' ? updater(thread.messages) : updater;
          const nextMsgs = normalizeChatHistory(nextRaw).slice(-MAX_CHAT_MESSAGES);
          const firstUser = nextMsgs.find((m) => m.role === 'user');
          const nextTitle =
            thread.title === DEFAULT_THREAD_TITLE && firstUser
              ? deriveThreadTitleFromMessage(firstUser.content)
              : thread.title;
          return {
            ...thread,
            title: nextTitle,
            messages: nextMsgs,
            updatedAt: Date.now()
          };
        })
      )
    );
  };

  createEffect(
    on(threads, (next) => {
      const bounded = next.slice(0, MAX_CHAT_THREADS);
      safeSimSetJson(getBrowserLocalStorage(), AI_CHAT_THREADS_STORAGE_KEY, bounded);
      const current = bounded.find((t) => t.id === activeThreadId()) || bounded[0];
      // Keep legacy history key mirrored with active thread for backward compatibility
      safeSimSetJson(
        getBrowserLocalStorage(),
        AI_CHAT_HISTORY_STORAGE_KEY,
        (current?.messages || []).slice(-MAX_CHAT_MESSAGES)
      );
    })
  );

  createEffect(
    on(customRoles, (next) => {
      safeSimSetJson(getBrowserLocalStorage(), AI_CHAT_ROLES_STORAGE_KEY, next);
    })
  );

  createEffect(
    on(customPromptTemplates, (next) => {
      safeSimSetJson(getBrowserLocalStorage(), AI_CHAT_PROMPT_TEMPLATES_STORAGE_KEY, next);
    })
  );

  createEffect(
    on(
      [activeRoleId, includeVideoContext, activeThreadId, selectedContextVideoId, drawerWidth, selectedModel],
      ([roleId, includeCtx, threadId, ctxVidId, widthPx, modelId]) => {
        safeSimSetJson(getBrowserLocalStorage(), AI_CHAT_PREFS_STORAGE_KEY, {
          activeRoleId: roleId,
          includeVideoContext: includeCtx,
          activeThreadId: threadId,
          selectedContextVideoId: ctxVidId,
          drawerWidth: widthPx,
          selectedModel: modelId
        });
      }
    )
  );

  const createThread = (videoTitle?: string) => {
    const fresh = createChatThread({ roleId: activeRoleId(), videoTitle });
    setThreads((prev) => sortChatThreads([fresh, ...prev]).slice(0, MAX_CHAT_THREADS));
    setActiveThreadId(fresh.id);
    return fresh;
  };

  const branchThreadFromMessage = (targetMsgId: string) => {
    const parent = activeThread();
    if (!parent) return null;
    const res = branchChatThreadFromMessage(parent, targetMsgId);
    if (!res) return null;
    setThreads((prev) => sortChatThreads([res.newThread, ...prev]).slice(0, MAX_CHAT_THREADS));
    setActiveThreadId(res.newThread.id);
    if (res.newThread.roleId) {
      setActiveRoleId(res.newThread.roleId);
    }
    return res.newThread;
  };

  const selectThread = (threadId: string) => {
    const found = threads().find((t) => t.id === threadId);
    if (!found) return;
    setActiveThreadId(found.id);
    if (found.roleId) {
      setActiveRoleId(found.roleId);
    }
  };

  const renameThread = (threadId: string, nextTitle: string) => {
    setThreads((prev) => renameChatThread(prev, threadId, nextTitle));
  };

  const togglePinThread = (threadId: string) => {
    setThreads((prev) => togglePinChatThread(prev, threadId));
  };

  const deleteMessage = (msgId: string) => {
    const targetId = activeThread().id;
    setThreads((prev) =>
      sortChatThreads(
        prev.map((thread) => {
          if (thread.id !== targetId) return thread;
          const res = deleteChatMessage(thread.messages, msgId);
          if (!res.removed) return thread;
          return {
            ...thread,
            messages: res.messages,
            updatedAt: Date.now()
          };
        })
      )
    );
  };

  const toggleStarMessage = (msgId: string, targetThreadId?: string) => {
    const tid = targetThreadId || activeThread().id;
    setThreads((prev) =>
      prev.map((thread) => {
        if (thread.id !== tid) return thread;
        const res = toggleChatMessageStar(thread.messages, msgId);
        if (!res.found) return thread;
        return {
          ...thread,
          messages: res.messages
        };
      })
    );
  };

  const deleteThread = (threadId: string) => {
    const res = deleteChatThread(threads(), threadId, activeRoleId());
    if (res.removed) {
      setThreads(res.threads);
      if (activeThreadId() === threadId) {
        setActiveThreadId(res.nextActiveId);
      }
    }
    return res;
  };

  const cleanupEmptyThreads = () => {
    const res = cleanupEmptyChatThreads(threads(), activeThreadId(), activeRoleId());
    if (res.removedCount > 0) {
      setThreads(res.threads);
      setActiveThreadId(res.nextActiveId);
    }
    return res;
  };

  const cleanupUnpinnedThreads = () => {
    const res = cleanupUnpinnedChatThreads(threads(), activeThreadId(), activeRoleId());
    if (res.removedCount > 0) {
      setThreads(res.threads);
      setActiveThreadId(res.nextActiveId);
    }
    return res;
  };

  const setSelectedRoleId = (roleId: string) => {
    setActiveRoleId(roleId);
    const tid = activeThread().id;
    setThreads((prev) => prev.map((t) => (t.id === tid ? { ...t, roleId } : t)));
  };

  const createRole = (label: string, instruction: string) => {
    const res = addCustomRole(customRoles(), label, instruction);
    if (res.added) {
      setCustomRoles(res.roles);
      setSelectedRoleId(res.added.id);
    }
    return res;
  };

  const deleteRole = (roleId: string) => {
    const res = removeCustomRole(customRoles(), roleId);
    if (res.removed) {
      setCustomRoles(res.roles);
      if (activeRoleId() === roleId) {
        setSelectedRoleId(resolveActiveChatRole(res.roles, '').id);
      }
    }
    return res;
  };

  const createPromptTemplate = (input: { command: string; title: string; prompt: string }) => {
    const res = addCustomPromptTemplate(customPromptTemplates(), input);
    if (res.added) {
      setCustomPromptTemplates(res.templates);
    }
    return res;
  };

  const deletePromptTemplate = (targetIdOrCommand: string) => {
    const res = removeCustomPromptTemplate(customPromptTemplates(), targetIdOrCommand);
    if (res.removed) {
      setCustomPromptTemplates(res.templates);
    }
    return res;
  };

  const clearHistory = () => {
    const targetId = activeThread().id;
    setThreads((prev) =>
      prev.map((t) =>
        t.id === targetId
          ? { ...t, title: DEFAULT_THREAD_TITLE, messages: [], updatedAt: Date.now() }
          : t
      )
    );
  };

  const importChatBackup = (backup: ChatBackupPayload, mode: ChatBackupRestoreMode) => {
    const result = applyChatBackupRestore({
      existingThreads: threads(),
      existingRoles: customRoles(),
      existingTemplates: customPromptTemplates(),
      backup,
      mode,
      activeThreadId: activeThreadId(),
      fallbackRoleId: activeRoleId()
    });
    setThreads(result.threads);
    setCustomRoles(result.customRoles);
    setCustomPromptTemplates(result.customPromptTemplates);
    if (result.nextActiveThreadId) {
      setActiveThreadId(result.nextActiveThreadId);
    }
    return result;
  };

  const importBookmarks = (items: ChatBookmarksExportItem[]) => {
    const result = mergeImportedBookmarksIntoThreads(threads(), items, {
      fallbackRoleId: activeRoleId(),
      maxThreads: MAX_CHAT_THREADS,
      maxMessages: MAX_CHAT_MESSAGES
    });
    setThreads(result.threads);
    return result;
  };

  return {
    chatDrawerOpen,
    setChatDrawerOpen,
    toggleChatDrawer: () => setChatDrawerOpen((v) => !v),
    threads,
    activeThreadId,
    activeThread,
    createThread,
    branchThreadFromMessage,
    selectThread,
    renameThread,
    togglePinThread,
    toggleStarMessage,
    deleteMessage,
    deleteThread,
    cleanupEmptyThreads,
    cleanupUnpinnedThreads,
    messages,
    setMessages,
    customRoles,
    allRoles,
    activeRoleId,
    setActiveRoleId: setSelectedRoleId,
    activeRole,
    includeVideoContext,
    setIncludeVideoContext,
    selectedContextVideoId,
    setSelectedContextVideoId,
    selectedModel,
    setSelectedModel,
    drawerWidth,
    setDrawerWidth,
    createRole,
    deleteRole,
    customPromptTemplates,
    allPromptTemplates,
    createPromptTemplate,
    deletePromptTemplate,
    clearHistory,
    importChatBackup,
    importBookmarks
  };
}
