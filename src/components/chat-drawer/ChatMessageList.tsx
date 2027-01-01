import { For, Show, type Component } from 'solid-js';
import { Bot } from 'lucide-solid';
import type { ChatMessage } from '../../utils/chat-drawer';
import { getChatQuickPromptChips } from './quickPrompts';
import { ChatMessageItem } from './ChatMessageItem';

interface ChatMessageListProps {
  messages: ChatMessage[];
  streaming: boolean;
  streamingMsgId?: string | null;
  streamingMsgIsRetry?: boolean;
  streamModelLabel: string;
  streamFallbackFrom: string | null;
  hasActiveVideoContext: boolean;
  editingMsgId: string | null;
  editMsgDraft: string;
  setEditInputRef: (el: HTMLTextAreaElement | undefined) => void;
  setScrollRef: (el: HTMLDivElement | undefined) => void;
  onStartEditMessage: (msgId: string, currentContent: string) => void;
  onEditMsgDraftChange: (val: string) => void;
  onSaveEditMessage: (msgId: string) => void;
  onCancelEditMessage: () => void;
  onRetryMessage: (msgId: string) => void;
  onSelectMessageVersion: (msgId: string, targetIndex: number) => void;
  onDeleteMessage: (msgId: string) => void;
  onQuickPrompt: (prompt: string) => void;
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

export const ChatMessageList: Component<ChatMessageListProps> = (props) => {
  const quickChips = () => getChatQuickPromptChips(props.hasActiveVideoContext);

  return (
    <div
      ref={(el) => props.setScrollRef(el)}
      data-testid="chat-messages-list"
      class="flex-1 p-3.5 overflow-y-auto space-y-3 bg-[var(--md-sys-color-surface-container-lowest)] text-xs"
    >
      <Show
        when={props.messages.length > 0}
        fallback={
          <div class="h-full flex flex-col items-center justify-center text-center px-3 py-6 text-[var(--md-sys-color-on-surface-variant)] space-y-3">
            <div class="space-y-1.5">
              <Bot class="w-7 h-7 mx-auto text-[var(--md-sys-color-primary)] opacity-80" />
              <p class="text-xs font-medium text-[var(--md-sys-color-on-surface)]">
                Ask Gemini Helium anything
              </p>
              <p class="text-[11px] leading-relaxed">
                Automatically falls back if a model is busy. Pick a starter prompt below or type your own.
              </p>
            </div>
            <div
              data-testid="chat-quick-prompts"
              class="w-full grid grid-cols-2 gap-1.5 pt-1"
            >
              <For each={quickChips()}>
                {(chip) => (
                  <button
                    type="button"
                    data-testid="chat-quick-prompt-chip"
                    onClick={() => props.onQuickPrompt(chip.prompt)}
                    disabled={props.streaming}
                    title={chip.prompt}
                    class="text-left px-2.5 py-2 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    {chip.label}
                  </button>
                )}
              </For>
            </div>
          </div>
        }
      >
        <For each={props.messages}>
          {(msg) => (
            <ChatMessageItem
              msg={msg}
              streaming={props.streaming}
              streamingMsgId={props.streamingMsgId}
              streamingMsgIsRetry={props.streamingMsgIsRetry}
              editingMsgId={props.editingMsgId}
              editMsgDraft={props.editMsgDraft}
              setEditInputRef={props.setEditInputRef}
              onStartEditMessage={props.onStartEditMessage}
              onEditMsgDraftChange={props.onEditMsgDraftChange}
              onSaveEditMessage={props.onSaveEditMessage}
              onCancelEditMessage={props.onCancelEditMessage}
              onRetryMessage={props.onRetryMessage}
              onSelectMessageVersion={props.onSelectMessageVersion}
              onDeleteMessage={props.onDeleteMessage}
              searchQuery={props.searchQuery}
              searchPerMessageCounts={props.searchPerMessageCounts}
              activeGlobalMatchIdx={props.activeGlobalMatchIdx}
              ttsMsgId={props.ttsMsgId}
              ttsStatus={props.ttsStatus}
              onToggleMessageTts={props.onToggleMessageTts}
              onBranchThreadFromMessage={props.onBranchThreadFromMessage}
              onToggleStarMessage={props.onToggleStarMessage}
              highlightedMsgId={props.highlightedMsgId}
            />
          )}
        </For>
      </Show>

      <Show when={props.streaming}>
        <div class="flex items-center gap-2 text-[var(--md-sys-color-on-surface-variant)] italic text-[11px]">
          <Bot class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] animate-pulse" />
          <span>
            {props.streamingMsgId
              ? props.streamingMsgIsRetry
                ? `Retrying reply in place via ${props.streamModelLabel}...`
                : `Regenerating reply in place via ${props.streamModelLabel}...`
              : props.streamFallbackFrom
              ? `${props.streamFallbackFrom} busy — streaming via ${props.streamModelLabel}...`
              : `Streaming from ${props.streamModelLabel}...`}
          </span>
        </div>
      </Show>
    </div>
  );
};
