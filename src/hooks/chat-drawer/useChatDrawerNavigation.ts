import { createEffect, createSignal } from 'solid-js';
import { copyTextWithFallback } from '../../utils/clipboard';
import { triggerTextFileDownload } from '../../utils/simulator-exports';
import {
  formatChatThreadExportMarkdown,
  sanitizeMarkdownFilename,
  type ChatSystemRole,
  type ChatThread,
  type ChatVideoContext
} from '../../utils/chat-drawer';

interface UseChatDrawerNavigationParams {
  activeThread: () => ChatThread;
  activeRole: () => ChatSystemRole;
  includeVideoContext: () => boolean;
  isStreaming: () => boolean;
  getResolvedVideoContext: () => ChatVideoContext | null;
  onSelectThread: (threadId: string) => void;
  onRenameThread: (threadId: string, nextTitle: string) => void;
  setShowBookmarksPopover: (v: boolean) => void;
  getScrollContainer: () => HTMLDivElement | undefined;
  getRenameInput: () => HTMLInputElement | undefined;
  getEditInput: () => HTMLTextAreaElement | undefined;
  getSearchCounts: () => Record<string, { count: number; startGlobalIndex: number }>;
  setMsgSearchActiveIdx: (idx: number) => void;
}

export function useChatDrawerNavigation(params: UseChatDrawerNavigationParams) {
  const [exportStatus, setExportStatus] = createSignal<'idle' | 'copied' | 'downloaded'>('idle');
  const [highlightedMsgId, setHighlightedMsgId] = createSignal<string | null>(null);
  const [isRenamingThread, setIsRenamingThread] = createSignal(false);
  const [renameDraft, setRenameDraft] = createSignal('');
  const [editingMsgId, setEditingMsgId] = createSignal<string | null>(null);
  const [editMsgDraft, setEditMsgDraft] = createSignal('');
  let highlightTimer: ReturnType<typeof setTimeout> | null = null;
  let exportTimer: ReturnType<typeof setTimeout> | null = null;

  const startThreadRename = () => {
    setRenameDraft(params.activeThread().title);
    setIsRenamingThread(true);
    queueMicrotask(() => {
      const el = params.getRenameInput();
      el?.focus();
      el?.select();
    });
  };

  const cancelThreadRename = () => {
    setIsRenamingThread(false);
    setRenameDraft('');
  };

  const saveThreadRename = () => {
    const cleaned = renameDraft().trim();
    if (cleaned) {
      params.onRenameThread(params.activeThread().id, cleaned);
    }
    setIsRenamingThread(false);
    setRenameDraft('');
  };

  const startEditMessage = (msgId: string, currentContent: string) => {
    if (params.isStreaming()) return;
    setEditingMsgId(msgId);
    setEditMsgDraft(currentContent);
    queueMicrotask(() => {
      const el = params.getEditInput();
      el?.focus();
      el?.select();
    });
  };

  const cancelEditMessage = () => {
    setEditingMsgId(null);
    setEditMsgDraft('');
  };

  createEffect(() => {
    void params.activeThread().id;
    setIsRenamingThread(false);
    setRenameDraft('');
    setEditingMsgId(null);
    setEditMsgDraft('');
  });

  const scrollToBottom = () => {
    const container = params.getScrollContainer();
    if (container) {
      container.scrollTop = container.scrollHeight;
    }
  };

  const jumpAndHighlightMessage = (
    threadId: string,
    msgId: string,
    options?: { closeBookmarks?: boolean; syncSearchMatch?: boolean }
  ) => {
    if (threadId !== params.activeThread().id) {
      params.onSelectThread(threadId);
    }
    if (options?.closeBookmarks) {
      params.setShowBookmarksPopover(false);
    }
    if (highlightTimer) clearTimeout(highlightTimer);
    setHighlightedMsgId(msgId);
    const tryScroll = (attemptsLeft: number) => {
      if (options?.syncSearchMatch) {
        const bucket = params.getSearchCounts()[msgId];
        if (bucket && bucket.count > 0) {
          params.setMsgSearchActiveIdx(bucket.startGlobalIndex);
        }
      }
      const container = params.getScrollContainer();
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

  const flashExportStatus = (kind: 'copied' | 'downloaded') => {
    setExportStatus(kind);
    if (exportTimer) clearTimeout(exportTimer);
    exportTimer = setTimeout(() => setExportStatus('idle'), 2000);
  };

  const handleExportDownload = () => {
    const ctx = params.includeVideoContext() ? params.getResolvedVideoContext() : null;
    const thread = params.activeThread();
    const md = formatChatThreadExportMarkdown(thread, params.activeRole(), ctx);
    triggerTextFileDownload(md, sanitizeMarkdownFilename(thread.title), 'text/markdown;charset=utf-8');
    flashExportStatus('downloaded');
  };

  const handleExportCopy = async () => {
    const ctx = params.includeVideoContext() ? params.getResolvedVideoContext() : null;
    const md = formatChatThreadExportMarkdown(params.activeThread(), params.activeRole(), ctx);
    await copyTextWithFallback(md);
    flashExportStatus('copied');
  };

  const cleanupNavigationTimers = () => {
    if (exportTimer) clearTimeout(exportTimer);
    if (highlightTimer) clearTimeout(highlightTimer);
  };

  return {
    exportStatus,
    highlightedMsgId,
    isRenamingThread,
    setIsRenamingThread,
    renameDraft,
    setRenameDraft,
    editingMsgId,
    editMsgDraft,
    setEditMsgDraft,
    startThreadRename,
    cancelThreadRename,
    saveThreadRename,
    startEditMessage,
    cancelEditMessage,
    scrollToBottom,
    handleJumpToBookmark: (threadId: string, msgId: string) =>
      jumpAndHighlightMessage(threadId, msgId, { closeBookmarks: true }),
    handleJumpToCrossThreadHit: (threadId: string, msgId: string) =>
      jumpAndHighlightMessage(threadId, msgId, { syncSearchMatch: true }),
    handleExportDownload,
    handleExportCopy,
    cleanupNavigationTimers
  };
}
