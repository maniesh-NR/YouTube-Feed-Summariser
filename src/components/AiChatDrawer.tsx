import { Show, Suspense, createEffect, createMemo, createSignal, lazy, type Component } from 'solid-js';
import {
  DEFAULT_CHAT_DRAWER_WIDTH,
  MIN_CHAT_DRAWER_WIDTH,
  applyPromptTemplate,
  buildVideoChatContext,
  computeChatUsageMetrics,
  countBookmarkedMessages,
  getChatModelOption,
  matchSlashCommandTemplates,
  parseSlashCommandQuery,
  resolveSelectedChatVideoContext,
  type ChatPromptTemplate
} from '../utils/chat-drawer';
import { useChatMessageTts } from '../hooks/chat-drawer/useChatMessageTts';
import { useChatMessageSearch } from '../hooks/chat-drawer/useChatMessageSearch';
import { useChatDrawerResize } from '../hooks/chat-drawer/useChatDrawerResize';
import { useChatDrawerNavigation } from '../hooks/chat-drawer/useChatDrawerNavigation';
import { useChatDrawerShortcuts } from '../hooks/chat-drawer/useChatDrawerShortcuts';
import { useChatStream } from '../hooks/chat-drawer/useChatStream';
import { ChatComposerBar } from './chat-drawer/ChatComposerBar';
import { ChatDrawerHeader } from './chat-drawer/ChatDrawerHeader';
import { ChatMessageList } from './chat-drawer/ChatMessageList';
import { ChatRolePanel } from './chat-drawer/ChatRolePanel';
import { ChatThreadBar } from './chat-drawer/ChatThreadBar';
import type { AiChatDrawerProps } from './chat-drawer/types';
const LazyChatTemplatesPanel = lazy(() =>
  import('./chat-drawer/ChatTemplatesPanel').then((m) => ({ default: m.ChatTemplatesPanel }))
);
const LazyChatMessageSearchBar = lazy(() =>
  import('./chat-drawer/ChatMessageSearchBar').then((m) => ({ default: m.ChatMessageSearchBar }))
);

export const AiChatDrawer: Component<AiChatDrawerProps> = (props) => {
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
    handleJumpToBookmark,
    handleJumpToCrossThreadHit,
    handleExportDownload,
    handleExportCopy,
    cleanupNavigationTimers
  } = useChatDrawerNavigation({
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
    getSearchCounts: () => threadSearchResults().perMessageCounts,
    setMsgSearchActiveIdx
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
    showMsgSearch,
    setShowMsgSearch,
    msgSearchQuery,
    setMsgSearchQuery,
    threadSearchQuery,
    setThreadSearchQuery,
    pinnedOnlyThreads,
    setPinnedOnlyThreads,
    toggleMsgSearch,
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
        <ChatDrawerHeader
          activeModelId={activeModelSpec().id}
          activeModelTierLabel={activeModelSpec().tierLabel}
          messagesCount={props.messages.length}
          streaming={streaming()}
          totalBookmarks={totalBookmarks()}
          showMsgSearch={showMsgSearch()}
          showBookmarksPopover={showBookmarksPopover()}
          showTemplatesPanel={showTemplatesPanel()}
          showBackupPopover={showBackupPopover()}
          showShortcuts={showShortcuts()}
          exportStatus={exportStatus()}
          threads={props.threads}
          activeThreadId={props.activeThread.id}
          customRoles={props.customRoles || []}
          customPromptTemplates={props.customPromptTemplates || []}
          selectedModel={props.selectedModel}
          drawerWidth={effectiveDrawerWidth()}
          hasImportBackup={Boolean(props.onImportBackup)}
          onToggleMsgSearch={toggleMsgSearch}
          onToggleBookmarks={() => {
            setShowBookmarksPopover((v) => !v);
            setShowShortcuts(false);
            setShowBackupPopover(false);
            setShowTemplatesPanel(false);
          }}
          onToggleTemplates={() => {
            setShowTemplatesPanel((v) => !v);
            setShowBookmarksPopover(false);
            setShowShortcuts(false);
            setShowBackupPopover(false);
            setSlashDismissed(true);
          }}
          onToggleBackup={() => {
            setShowBackupPopover((v) => !v);
            setShowBookmarksPopover(false);
            setShowShortcuts(false);
            setShowTemplatesPanel(false);
          }}
          onToggleShortcuts={() => {
            setShowShortcuts((v) => !v);
            setShowBookmarksPopover(false);
            setShowBackupPopover(false);
            setShowTemplatesPanel(false);
          }}
          onCloseBookmarks={() => setShowBookmarksPopover(false)}
          onCloseBackup={() => setShowBackupPopover(false)}
          onExportCopy={() => void handleExportCopy()}
          onExportDownload={handleExportDownload}
          onClearHistory={() => props.onClearHistory()}
          onClose={() => props.onClose()}
          onJumpToBookmark={handleJumpToBookmark}
          onUnstarMessage={(threadId, msgId) => props.onToggleStarMessage?.(msgId, threadId)}
          onImportBookmarks={props.onImportBookmarks}
          onImportBackup={props.onImportBackup}
        />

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
