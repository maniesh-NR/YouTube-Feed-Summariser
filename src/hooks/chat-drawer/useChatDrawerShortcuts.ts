import { onCleanup, onMount } from 'solid-js';
import { resolveChatDrawerShortcutAction } from '../../utils/chat-drawer';

interface UseChatDrawerShortcutsParams {
  isOpen: () => boolean;
  isStreaming: () => boolean;
  activeThreadId: () => string;
  getVideoContextTitle: () => string | undefined;
  slashMenuOpen: () => boolean;
  setSlashDismissed: (v: boolean) => void;
  showBookmarksPopover: () => boolean;
  setShowBookmarksPopover: (v: boolean) => void;
  showBackupPopover: () => boolean;
  setShowBackupPopover: (v: boolean) => void;
  showShortcuts: () => boolean;
  setShowShortcuts: (v: boolean) => void;
  showTemplatesPanel: () => boolean;
  setShowTemplatesPanel: (v: boolean) => void;
  showThreadCleanup: () => boolean;
  setShowThreadCleanup: (v: boolean) => void;
  editingMsgId: () => string | null;
  cancelEditMessage: () => void;
  isRenamingThread: () => boolean;
  setIsRenamingThread: (v: boolean) => void;
  cancelThreadRename: () => void;
  showRoleForm: () => boolean;
  setShowRoleForm: (v: boolean) => void;
  setRoleError: (v: string | null) => void;
  showMsgSearch: () => boolean;
  setShowMsgSearch: (v: boolean) => void;
  msgSearchQuery: () => string;
  setMsgSearchQuery: (v: string) => void;
  threadSearchQuery: () => string;
  setThreadSearchQuery: (v: string) => void;
  pinnedOnlyThreads: () => boolean;
  setPinnedOnlyThreads: (v: boolean) => void;
  toggleMsgSearch: () => void;
  startThreadRename: () => void;
  onCreateThread: (videoTitle?: string) => void;
  onTogglePinThread: (threadId: string) => void;
  onClose: () => void;
  getSearchInputRef: () => HTMLInputElement | undefined;
  onCleanupTimersAndTts: () => void;
}

export function useChatDrawerShortcuts(params: UseChatDrawerShortcutsParams): void {
  onMount(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!params.isOpen()) return;

      const shortcut = resolveChatDrawerShortcutAction({
        key: e.key,
        code: e.code,
        ctrlKey: e.ctrlKey,
        metaKey: e.metaKey,
        altKey: e.altKey,
        shiftKey: e.shiftKey,
        isOpen: params.isOpen()
      });
      if (shortcut === 'new_thread') {
        if (params.isStreaming()) return;
        e.preventDefault();
        e.stopPropagation();
        params.setThreadSearchQuery('');
        params.setShowShortcuts(false);
        params.onCreateThread(params.getVideoContextTitle());
        return;
      }
      if (shortcut === 'focus_search') {
        e.preventDefault();
        e.stopPropagation();
        params.setIsRenamingThread(false);
        params.setShowShortcuts(false);
        queueMicrotask(() => {
          const el = params.getSearchInputRef();
          el?.focus();
          el?.select();
        });
        return;
      }
      if (shortcut === 'toggle_msg_search') {
        e.preventDefault();
        e.stopPropagation();
        params.toggleMsgSearch();
        return;
      }
      if (shortcut === 'rename_thread') {
        if (params.isStreaming()) return;
        e.preventDefault();
        e.stopPropagation();
        params.setShowShortcuts(false);
        params.startThreadRename();
        return;
      }
      if (shortcut === 'toggle_pin') {
        if (params.isStreaming()) return;
        e.preventDefault();
        e.stopPropagation();
        params.onTogglePinThread(params.activeThreadId());
        return;
      }

      if (e.key !== 'Escape') return;
      if (params.slashMenuOpen()) {
        e.preventDefault();
        e.stopPropagation();
        params.setSlashDismissed(true);
        return;
      }
      if (params.showBookmarksPopover()) {
        e.preventDefault();
        e.stopPropagation();
        params.setShowBookmarksPopover(false);
        return;
      }
      if (params.showBackupPopover()) {
        e.preventDefault();
        e.stopPropagation();
        params.setShowBackupPopover(false);
        return;
      }
      if (params.showShortcuts()) {
        e.preventDefault();
        e.stopPropagation();
        params.setShowShortcuts(false);
        return;
      }
      if (params.showTemplatesPanel()) {
        e.preventDefault();
        e.stopPropagation();
        params.setShowTemplatesPanel(false);
        return;
      }
      if (params.showThreadCleanup()) {
        e.preventDefault();
        e.stopPropagation();
        params.setShowThreadCleanup(false);
        return;
      }
      if (params.editingMsgId()) {
        e.preventDefault();
        e.stopPropagation();
        params.cancelEditMessage();
        return;
      }
      if (params.isRenamingThread()) {
        e.preventDefault();
        e.stopPropagation();
        params.cancelThreadRename();
        return;
      }
      if (params.showRoleForm()) {
        e.preventDefault();
        e.stopPropagation();
        params.setShowRoleForm(false);
        params.setRoleError(null);
        return;
      }
      if (params.showMsgSearch()) {
        e.preventDefault();
        e.stopPropagation();
        if (params.msgSearchQuery().trim()) {
          params.setMsgSearchQuery('');
        } else {
          params.setShowMsgSearch(false);
        }
        return;
      }
      if (params.threadSearchQuery().trim()) {
        e.preventDefault();
        e.stopPropagation();
        params.setThreadSearchQuery('');
        return;
      }
      if (params.pinnedOnlyThreads()) {
        e.preventDefault();
        e.stopPropagation();
        params.setPinnedOnlyThreads(false);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      params.onClose();
    };
    window.addEventListener('keydown', onKeyDown, true);
    onCleanup(() => {
      window.removeEventListener('keydown', onKeyDown, true);
      params.onCleanupTimersAndTts();
    });
  });
}
