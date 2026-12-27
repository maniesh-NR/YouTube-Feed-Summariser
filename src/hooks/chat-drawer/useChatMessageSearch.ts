import { createEffect, createMemo, createSignal } from 'solid-js';
import {
  findCrossThreadMessageMatches,
  findThreadMessageMatches,
  resolveThreadSearchSummary,
  stepThreadSearchMatchIndex,
  type ChatMessage,
  type ChatThread
} from '../../utils/chat-drawer';

export interface UseChatMessageSearchOptions {
  isOpen: () => boolean;
  activeThreadId: () => string;
  messages: () => ChatMessage[];
  threads?: () => ChatThread[];
  getScrollContainer: () => HTMLDivElement | undefined;
  onBeforeOpen?: () => void;
}

export function useChatMessageSearch(options: UseChatMessageSearchOptions) {
  const [showMsgSearch, setShowMsgSearch] = createSignal(false);
  const [msgSearchQuery, setMsgSearchQuery] = createSignal('');
  const [searchScope, setSearchScope] = createSignal<'thread' | 'all'>('thread');
  const [msgSearchActiveIdx, setMsgSearchActiveIdx] = createSignal(-1);
  let msgSearchInputRef: HTMLInputElement | undefined;

  const setMsgSearchInputRef = (el: HTMLInputElement | undefined) => {
    msgSearchInputRef = el;
  };

  const focusSearchInput = () => {
    queueMicrotask(() => {
      msgSearchInputRef?.focus();
      msgSearchInputRef?.select();
    });
  };

  const threadSearchResults = createMemo(() => {
    if (!showMsgSearch() || !msgSearchQuery().trim()) {
      return { query: '', totalMatches: 0, matches: [], perMessageCounts: {} };
    }
    return findThreadMessageMatches(options.messages(), msgSearchQuery());
  });

  const crossThreadResults = createMemo(() => {
    if (!showMsgSearch() || searchScope() !== 'all' || !msgSearchQuery().trim()) {
      return { query: '', totalMatches: 0, totalMessages: 0, groups: [] };
    }
    return findCrossThreadMessageMatches(options.threads?.() || [], msgSearchQuery(), {
      activeThreadId: options.activeThreadId()
    });
  });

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
    options.onBeforeOpen?.();
    focusSearchInput();
  };

  const closeMsgSearch = () => {
    setShowMsgSearch(false);
    setMsgSearchQuery('');
    setMsgSearchActiveIdx(-1);
  };

  const toggleMsgSearch = () => {
    if (showMsgSearch()) {
      closeMsgSearch();
    } else {
      openMsgSearch();
    }
  };

  const clearOrCloseMsgSearch = () => {
    if (msgSearchQuery().trim()) {
      setMsgSearchQuery('');
      msgSearchInputRef?.focus();
    } else {
      setShowMsgSearch(false);
    }
  };

  createEffect(() => {
    void options.activeThreadId();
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
    void options.activeThreadId();
    if (!options.isOpen() || !showMsgSearch() || !query || active < 0) return;
    requestAnimationFrame(() => {
      const el = options.getScrollContainer()?.querySelector<HTMLElement>(
        '[data-testid="chat-search-highlight"][data-active="true"]'
      );
      if (el && typeof el.scrollIntoView === 'function') {
        el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      }
    });
  });

  return {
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
    openMsgSearch,
    closeMsgSearch,
    toggleMsgSearch,
    clearOrCloseMsgSearch
  };
}
