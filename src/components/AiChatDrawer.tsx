import { Show, Suspense, lazy, type Component } from 'solid-js';
import {
  DEFAULT_CHAT_DRAWER_WIDTH,
  MIN_CHAT_DRAWER_WIDTH
} from '../utils/chat-drawer';
import { useAiChatDrawerState } from '../hooks/chat-drawer/useAiChatDrawerState';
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
  const s = useAiChatDrawerState(props);

  return (
    <Show when={props.open}>
      <aside
        data-testid="ai-chat-drawer"
        role="complementary"
        aria-label="Gemini Helium AI Chat Drawer"
        style={{ '--chat-drawer-width': `${s.resize.effectiveDrawerWidth()}px` }}
        class={`fixed right-0 top-0 bottom-0 w-full sm:w-[var(--chat-drawer-width,384px)] max-w-full bg-[var(--md-sys-color-surface-container-low)] border-l border-[var(--md-sys-color-outline-variant)] shadow-2xl z-[60] flex flex-col font-sans ${s.resize.isResizing() ? 'select-none' : ''}`}
      >
        <div
          data-testid="chat-drawer-resize-handle"
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize AI chat drawer width"
          aria-valuemin={MIN_CHAT_DRAWER_WIDTH}
          aria-valuemax={s.resize.getMaxAllowedWidth()}
          aria-valuenow={s.resize.effectiveDrawerWidth()}
          tabIndex={0}
          title="Drag to resize · Double-click to reset · ArrowLeft/ArrowRight keys"
          onPointerDown={s.resize.handleResizePointerDown}
          onPointerMove={s.resize.handleResizePointerMove}
          onPointerUp={s.resize.handleResizePointerEnd}
          onPointerCancel={s.resize.handleResizePointerEnd}
          onDblClick={() => props.onResizeDrawerWidth(DEFAULT_CHAT_DRAWER_WIDTH)}
          onKeyDown={s.resize.handleResizeKeyDown}
          class={`hidden sm:flex items-center justify-center absolute -left-1.5 top-0 bottom-0 w-3 cursor-col-resize z-10 group focus:outline-none ${s.resize.isResizing() ? 'bg-[var(--md-sys-color-primary)]/20' : 'hover:bg-[var(--md-sys-color-primary)]/15'}`}
        >
          <span
            class={`w-0.5 h-12 rounded-full transition-colors ${s.resize.isResizing() ? 'bg-[var(--md-sys-color-primary)]' : 'bg-[var(--md-sys-color-outline-variant)]/70 group-hover:bg-[var(--md-sys-color-primary)] group-focus-visible:bg-[var(--md-sys-color-primary)]'}`}
          />
        </div>
        <ChatDrawerHeader
          activeModelId={s.activeModelSpec().id}
          activeModelTierLabel={s.activeModelSpec().tierLabel}
          messagesCount={props.messages.length}
          streaming={s.streaming()}
          totalBookmarks={s.totalBookmarks()}
          showMsgSearch={s.search.showMsgSearch()}
          showBookmarksPopover={s.showBookmarksPopover()}
          showTemplatesPanel={s.showTemplatesPanel()}
          showBackupPopover={s.showBackupPopover()}
          showShortcuts={s.showShortcuts()}
          exportStatus={s.nav.exportStatus()}
          threads={props.threads}
          activeThreadId={props.activeThread.id}
          customRoles={props.customRoles || []}
          customPromptTemplates={props.customPromptTemplates || []}
          selectedModel={props.selectedModel}
          drawerWidth={s.resize.effectiveDrawerWidth()}
          hasImportBackup={Boolean(props.onImportBackup)}
          onToggleMsgSearch={s.search.toggleMsgSearch}
          onToggleBookmarks={() => {
            s.setShowBookmarksPopover((v) => !v);
            s.setShowShortcuts(false);
            s.setShowBackupPopover(false);
            s.setShowTemplatesPanel(false);
          }}
          onToggleTemplates={() => {
            s.setShowTemplatesPanel((v) => !v);
            s.setShowBookmarksPopover(false);
            s.setShowShortcuts(false);
            s.setShowBackupPopover(false);
            s.setSlashDismissed(true);
          }}
          onToggleBackup={() => {
            s.setShowBackupPopover((v) => !v);
            s.setShowBookmarksPopover(false);
            s.setShowShortcuts(false);
            s.setShowTemplatesPanel(false);
          }}
          onToggleShortcuts={() => {
            s.setShowShortcuts((v) => !v);
            s.setShowBookmarksPopover(false);
            s.setShowBackupPopover(false);
            s.setShowTemplatesPanel(false);
          }}
          onCloseBookmarks={() => s.setShowBookmarksPopover(false)}
          onCloseBackup={() => s.setShowBackupPopover(false)}
          onExportCopy={() => void s.nav.handleExportCopy()}
          onExportDownload={s.nav.handleExportDownload}
          onClearHistory={() => props.onClearHistory()}
          onClose={() => props.onClose()}
          onJumpToBookmark={s.nav.handleJumpToBookmark}
          onUnstarMessage={(threadId, msgId) => props.onToggleStarMessage?.(msgId, threadId)}
          onImportBookmarks={props.onImportBookmarks}
          onImportBackup={props.onImportBackup}
        />

        <ChatThreadBar
          threads={props.threads}
          activeThread={props.activeThread}
          streaming={s.streaming()}
          threadSearchQuery={s.threadSearchQuery()}
          onThreadSearchChange={s.setThreadSearchQuery}
          pinnedOnly={s.pinnedOnlyThreads()}
          onTogglePinnedOnly={() => s.setPinnedOnlyThreads((v) => !v)}
          cleanupOpen={s.showThreadCleanup()}
          onSetCleanupOpen={s.setShowThreadCleanup}
          onCleanupEmptyThreads={props.onCleanupEmptyThreads}
          onCleanupUnpinnedThreads={props.onCleanupUnpinnedThreads}
          isRenaming={s.nav.isRenamingThread()}
          renameDraft={s.nav.renameDraft()}
          setRenameInputRef={s.setRenameInputRef}
          setSearchInputRef={s.setSearchInputRef}
          onRenameDraftChange={s.nav.setRenameDraft}
          onStartRename={s.nav.startThreadRename}
          onSaveRename={s.nav.saveThreadRename}
          onCancelRename={s.nav.cancelThreadRename}
          onSelectThread={props.onSelectThread}
          onTogglePinThread={props.onTogglePinThread}
          onCreateThread={() => {
            s.setThreadSearchQuery('');
            s.setPinnedOnlyThreads(false);
            s.setShowThreadCleanup(false);
            props.onCreateThread(s.resolvedVideoContext()?.title);
          }}
          onDeleteThread={props.onDeleteThread}
        />

        <ChatRolePanel
          allRoles={props.allRoles}
          activeRole={props.activeRole}
          showRoleForm={s.showRoleForm()}
          newRoleLabel={s.newRoleLabel()}
          newRoleInstruction={s.newRoleInstruction()}
          roleError={s.roleError()}
          includeVideoContext={props.includeVideoContext}
          videoContextTitle={s.resolvedVideoContext()?.title || null}
          videoContextCandidates={props.videoContextCandidates || []}
          selectedContextVideoId={props.selectedContextVideoId}
          onSelectRoleId={props.onSelectRoleId}
          onToggleRoleForm={() => {
            s.setShowRoleForm((v) => !v);
            s.setRoleError(null);
          }}
          onDeleteRole={props.onDeleteRole}
          onNewRoleLabelChange={s.setNewRoleLabel}
          onNewRoleInstructionChange={s.setNewRoleInstruction}
          onSaveCustomRole={s.handleSaveCustomRole}
          onToggleIncludeVideoContext={props.onToggleIncludeVideoContext}
          onSelectContextVideoId={props.onSelectContextVideoId}
        />

        <Show when={s.search.showMsgSearch()}>
          <Suspense fallback={null}>
            <LazyChatMessageSearchBar
              query={s.search.msgSearchQuery()}
              searchScope={s.search.searchScope()}
              totalThreadMatches={s.search.threadSearchResults().totalMatches}
              threadSearchSummary={s.search.msgSearchSummary()}
              crossThreadResults={s.search.crossThreadResults()}
              threadsCount={props.threads.length}
              activeThreadId={props.activeThread.id}
              setInputRef={s.search.setMsgSearchInputRef}
              onQueryChange={s.search.setMsgSearchQuery}
              onScopeChange={s.search.setSearchScope}
              onJumpMatch={s.search.jumpToThreadSearchMatch}
              onClearOrClose={s.search.clearOrCloseMsgSearch}
              onCloseAndFocusComposer={() => {
                s.search.setShowMsgSearch(false);
                s.focusInput();
              }}
              onJumpToCrossThreadHit={s.nav.handleJumpToCrossThreadHit}
            />
          </Suspense>
        </Show>

        <ChatMessageList
          messages={props.messages}
          streaming={s.streaming()}
          streamingMsgId={s.streamingMsgId()}
          streamingMsgIsRetry={s.streamingMsgIsRetry()}
          streamModelLabel={s.streamModelLabel()}
          streamFallbackFrom={s.streamFallbackFrom()}
          hasActiveVideoContext={Boolean(props.includeVideoContext && s.resolvedVideoContext())}
          editingMsgId={s.nav.editingMsgId()}
          editMsgDraft={s.nav.editMsgDraft()}
          setEditInputRef={s.setEditInputRef}
          setScrollRef={s.setScrollContainerRef}
          onStartEditMessage={s.nav.startEditMessage}
          onEditMsgDraftChange={s.nav.setEditMsgDraft}
          onSaveEditMessage={s.handleSaveEditMessage}
          onCancelEditMessage={s.nav.cancelEditMessage}
          onRetryMessage={s.handleRetryClean}
          onSelectMessageVersion={s.handleSelectMessageVersion}
          onDeleteMessage={(msgId) => {
            if (s.nav.editingMsgId() === msgId) s.nav.cancelEditMessage();
            props.onDeleteMessage(msgId);
          }}
          onQuickPrompt={(prompt) => s.sendPromptText(prompt, false)}
          searchQuery={s.search.showMsgSearch() ? s.search.msgSearchQuery() : ''}
          searchPerMessageCounts={s.search.threadSearchResults().perMessageCounts}
          activeGlobalMatchIdx={s.search.msgSearchActiveIdx()}
          ttsMsgId={s.ttsMsgId()}
          ttsStatus={s.ttsStatus()}
          onToggleMessageTts={s.toggleMessageTts}
          onBranchThreadFromMessage={props.onBranchThreadFromMessage}
          onToggleStarMessage={props.onToggleStarMessage ? (msgId) => props.onToggleStarMessage?.(msgId) : undefined}
          highlightedMsgId={s.nav.highlightedMsgId()}
        />

        <Show when={s.showTemplatesPanel()}>
          <Suspense fallback={null}>
            <LazyChatTemplatesPanel
              templates={props.promptTemplates}
              onInsertTemplate={s.insertPromptTemplate}
              onCreateTemplate={props.onCreatePromptTemplate}
              onDeleteTemplate={props.onDeletePromptTemplate}
              onClose={() => s.setShowTemplatesPanel(false)}
            />
          </Suspense>
        </Show>

        <ChatComposerBar
          inputVal={s.inputVal()}
          streaming={s.streaming()}
          selectedModel={props.selectedModel}
          usage={s.usageMetrics()}
          slashMenuOpen={s.slashMenuOpen()}
          slashQuery={s.slashQuery().query}
          slashMatches={s.slashMatches()}
          slashActiveIdx={s.slashActiveIdx()}
          setInputRef={s.setInputRef}
          onInputChange={(val) => {
            s.setInputVal(val);
            s.setSlashDismissed(false);
            s.setSlashActiveIdx(0);
          }}
          onSlashActiveIdxChange={s.setSlashActiveIdx}
          onSelectSlashTemplate={s.insertPromptTemplate}
          onSend={s.handleSend}
          onStop={s.handleStopStream}
          onSelectModel={props.onSelectModel}
        />
      </aside>
    </Show>
  );
};
