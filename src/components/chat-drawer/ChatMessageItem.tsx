import { Show, type Component } from 'solid-js';
import { AlertCircle, Bot, User } from 'lucide-solid';
import type { ChatMessage } from '../../utils/chat-drawer';
import { ChatMarkdownMessage } from './ChatMarkdownMessage';
import { ChatMessageMetaRow } from './ChatMessageMetaRow';

export interface ChatMessageItemProps {
  msg: ChatMessage;
  streaming: boolean;
  streamingMsgId?: string | null;
  streamingMsgIsRetry?: boolean;
  editingMsgId: string | null;
  editMsgDraft: string;
  setEditInputRef: (el: HTMLTextAreaElement | undefined) => void;
  onStartEditMessage: (msgId: string, currentContent: string) => void;
  onEditMsgDraftChange: (val: string) => void;
  onSaveEditMessage: (msgId: string) => void;
  onCancelEditMessage: () => void;
  onRetryMessage: (msgId: string) => void;
  onSelectMessageVersion: (msgId: string, targetIndex: number) => void;
  onDeleteMessage: (msgId: string) => void;
  searchQuery?: string;
  searchPerMessageCounts?: Record<string, { count: number; startGlobalIndex: number }>;
  activeGlobalMatchIdx?: number;
  ttsMsgId?: string | null;
  ttsStatus?: 'idle' | 'playing' | 'paused';
  onToggleMessageTts?: (msgId: string, content: string, role: 'user' | 'model') => void;
  onBranchThreadFromMessage?: (msgId: string) => void;
  onToggleStarMessage?: (msgId: string) => void;
  highlightedMsgId?: string | null;
}

export const ChatMessageItem: Component<ChatMessageItemProps> = (props) => {
  const msg = () => props.msg;
  const isEditingThis = () => msg().role === 'user' && props.editingMsgId === msg().id;
  const isUpdatingThis = () =>
    msg().role === 'model' && props.streaming && props.streamingMsgId === msg().id;

  return (
    <div
      data-chat-role={msg().role}
      data-msg-id={msg().id}
      class={`flex items-start gap-2 ${
        msg().role === 'user' ? 'flex-row-reverse' : 'flex-row'
      }`}
    >
      <div
        class={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] ${
          msg().role === 'user'
            ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
            : msg().error
            ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
            : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-primary)] border border-[var(--md-sys-color-outline-variant)]'
        }`}
      >
        {msg().role === 'user' ? (
          <User class="w-3.5 h-3.5" />
        ) : msg().error ? (
          <AlertCircle class="w-3.5 h-3.5" />
        ) : (
          <Bot class="w-3.5 h-3.5" />
        )}
      </div>
      <div class={`space-y-1 min-w-0 ${isEditingThis() ? 'flex-1 max-w-[88%]' : 'max-w-[84%]'}`}>
        <Show
          when={!isEditingThis()}
          fallback={
            <div class="rounded-2xl rounded-tr-none p-2.5 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-primary)] space-y-2">
              <textarea
                ref={(el) => props.setEditInputRef(el)}
                data-testid="chat-msg-edit-input"
                value={props.editMsgDraft}
                onInput={(e) => props.onEditMsgDraftChange(e.currentTarget.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    props.onSaveEditMessage(msg().id);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    props.onCancelEditMessage();
                  }
                }}
                rows={2}
                aria-label="Edit user message"
                placeholder="Edit your prompt..."
                class="w-full bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)] resize-y"
              />
              <div class="flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  data-testid="chat-msg-edit-cancel-btn"
                  onClick={() => props.onCancelEditMessage()}
                  class="px-2 py-1 rounded-lg border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[11px] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="chat-msg-edit-save-btn"
                  onClick={() => props.onSaveEditMessage(msg().id)}
                  disabled={!props.editMsgDraft.trim() || props.streaming}
                  class="px-2.5 py-1 rounded-lg bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] text-[11px] font-medium hover:opacity-90 disabled:opacity-40 cursor-pointer"
                >
                  Save & Resend
                </button>
              </div>
            </div>
          }
        >
          <div
            data-regenerating={isUpdatingThis() ? 'true' : undefined}
            data-highlighted={props.highlightedMsgId === msg().id ? 'true' : undefined}
            class={`rounded-2xl px-3 py-2 leading-relaxed transition-all ${
              props.highlightedMsgId === msg().id
                ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[var(--md-sys-color-surface-container-lowest)] '
                : isUpdatingThis()
                ? 'opacity-70 ring-1 ring-[var(--md-sys-color-primary)]/50 '
                : ''
            }${
              msg().role === 'user'
                ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] rounded-tr-none'
                : msg().error
                ? 'bg-[var(--md-sys-color-error-container)]/50 text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/40 rounded-tl-none'
                : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-tl-none'
            }`}
          >
            <ChatMarkdownMessage
              text={msg().content}
              isUserBubble={msg().role === 'user'}
              searchQuery={props.searchQuery}
              activeLocalMatchIdx={(() => {
                const bucket = props.searchPerMessageCounts?.[msg().id];
                const globalIdx = props.activeGlobalMatchIdx;
                if (!bucket || globalIdx === undefined || globalIdx < 0) return -1;
                if (
                  globalIdx >= bucket.startGlobalIndex &&
                  globalIdx < bucket.startGlobalIndex + bucket.count
                ) {
                  return globalIdx - bucket.startGlobalIndex;
                }
                return -1;
              })()}
            />
          </div>
        </Show>
        <Show when={!isEditingThis()}>
          <ChatMessageMetaRow
            msg={msg()}
            streaming={props.streaming}
            streamingMsgId={props.streamingMsgId}
            streamingMsgIsRetry={props.streamingMsgIsRetry}
            isUpdatingThis={isUpdatingThis()}
            onStartEditMessage={props.onStartEditMessage}
            onRetryMessage={props.onRetryMessage}
            onSelectMessageVersion={props.onSelectMessageVersion}
            onDeleteMessage={props.onDeleteMessage}
            ttsMsgId={props.ttsMsgId}
            ttsStatus={props.ttsStatus}
            onToggleMessageTts={props.onToggleMessageTts}
            onBranchThreadFromMessage={props.onBranchThreadFromMessage}
            onToggleStarMessage={props.onToggleStarMessage}
          />
        </Show>
      </div>
    </div>
  );
};
