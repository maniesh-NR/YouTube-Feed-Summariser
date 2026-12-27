import { For, Show, createSignal, onCleanup, type Component } from 'solid-js';
import { AlertCircle, Bot, Check, ChevronLeft, ChevronRight, Copy, GitBranch, Pencil, RotateCw, Star, Trash2, User, Volume2, VolumeX } from 'lucide-solid';
import { copyTextWithFallback } from '../../utils/clipboard';
import {
  formatChatMessageIsoTimestamp,
  formatChatMessageTimestamp,
  getChatMessageVersions,
  isMessageTtsActive,
  resolveMessageTtsAriaLabel,
  resolveMessageTtsButtonTitle,
  type ChatMessage
} from '../../utils/chat-drawer';
import { ChatMarkdownMessage } from './ChatMarkdownMessage';
import { getChatQuickPromptChips } from './quickPrompts';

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

const CopyMessageButton: Component<{ content: string; alignEnd?: boolean }> = (props) => {
  const [copied, setCopied] = createSignal(false);
  let timer: ReturnType<typeof setTimeout> | null = null;

  onCleanup(() => {
    if (timer) clearTimeout(timer);
  });

  const handleCopy = async () => {
    await copyTextWithFallback(props.content);
    setCopied(true);
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <button
      type="button"
      data-testid="chat-msg-copy-btn"
      onClick={() => void handleCopy()}
      title="Copy message"
      aria-label="Copy message text"
      class={`inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer shrink-0 ${
        props.alignEnd ? 'ml-auto' : ''
      }`}
    >
      {copied() ? (
        <>
          <Check class="w-2.5 h-2.5 text-[var(--md-sys-color-success)]" />
          <span>Copied</span>
        </>
      ) : (
        <>
          <Copy class="w-2.5 h-2.5" />
          <span>Copy</span>
        </>
      )}
    </button>
  );
};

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
          {(msg) => {
            const isEditingThis = () =>
              msg.role === 'user' && props.editingMsgId === msg.id;
            const isUpdatingThis = () =>
              msg.role === 'model' && props.streaming && props.streamingMsgId === msg.id;

            return (
              <div
                data-chat-role={msg.role}
                data-msg-id={msg.id}
                class={`flex items-start gap-2 ${
                  msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                <div
                  class={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 text-[10px] ${
                    msg.role === 'user'
                      ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)]'
                      : msg.error
                      ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)]'
                      : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-primary)] border border-[var(--md-sys-color-outline-variant)]'
                  }`}
                >
                  {msg.role === 'user' ? (
                    <User class="w-3.5 h-3.5" />
                  ) : msg.error ? (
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
                              props.onSaveEditMessage(msg.id);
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
                            onClick={() => props.onSaveEditMessage(msg.id)}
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
                      data-highlighted={props.highlightedMsgId === msg.id ? 'true' : undefined}
                      class={`rounded-2xl px-3 py-2 leading-relaxed transition-all ${
                        props.highlightedMsgId === msg.id
                          ? 'ring-2 ring-amber-500 ring-offset-1 ring-offset-[var(--md-sys-color-surface-container-lowest)] '
                          : isUpdatingThis()
                          ? 'opacity-70 ring-1 ring-[var(--md-sys-color-primary)]/50 '
                          : ''
                      }${
                        msg.role === 'user'
                          ? 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] rounded-tr-none'
                          : msg.error
                          ? 'bg-[var(--md-sys-color-error-container)]/50 text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/40 rounded-tl-none'
                          : 'bg-[var(--md-sys-color-surface-container)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)] rounded-tl-none'
                      }`}
                    >
                      <ChatMarkdownMessage
                        text={msg.content}
                        isUserBubble={msg.role === 'user'}
                        searchQuery={props.searchQuery}
                        activeLocalMatchIdx={(() => {
                          const bucket = props.searchPerMessageCounts?.[msg.id];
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
                  <Show
                    when={msg.role === 'model'}
                    fallback={
                      <Show when={!isEditingThis()}>
                        <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1 text-[10px]">
                          <Show when={formatChatMessageTimestamp(msg.timestamp)}>
                            <time
                              data-testid="chat-msg-timestamp"
                              title={formatChatMessageIsoTimestamp(msg.timestamp)}
                              class="text-[10px] font-mono tabular-nums whitespace-nowrap shrink-0 text-[var(--md-sys-color-on-surface-variant)]/80"
                            >
                              {formatChatMessageTimestamp(msg.timestamp)}
                            </time>
                          </Show>
                          <div class="flex items-center justify-end gap-2 ml-auto shrink-0">
                            <Show when={props.onToggleStarMessage}>
                              <button
                                type="button"
                                data-testid="chat-msg-star-btn"
                                data-starred={msg.starred ? 'true' : 'false'}
                                onClick={() => props.onToggleStarMessage?.(msg.id)}
                                title={msg.starred ? 'Remove bookmark' : 'Bookmark message'}
                                aria-label={msg.starred ? 'Remove bookmark' : 'Bookmark message'}
                                aria-pressed={Boolean(msg.starred)}
                                class={`inline-flex items-center gap-1 font-medium cursor-pointer shrink-0 transition-colors ${
                                  msg.starred
                                    ? 'text-amber-500'
                                    : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-amber-500'
                                }`}
                              >
                                <Star class={`w-2.5 h-2.5 ${msg.starred ? 'fill-amber-500' : ''}`} />
                              </button>
                            </Show>
                            <button
                              type="button"
                              data-testid="chat-msg-branch-btn"
                              onClick={() => props.onBranchThreadFromMessage?.(msg.id)}
                              disabled={props.streaming}
                              title="Branch new conversation from this message"
                              aria-label="Branch new conversation from this message"
                              class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              <GitBranch class="w-2.5 h-2.5" />
                              <span>Branch</span>
                            </button>
                            <button
                              type="button"
                              data-testid="chat-msg-edit-btn"
                              onClick={() => props.onStartEditMessage(msg.id, msg.content)}
                              disabled={props.streaming}
                              title="Edit and resend message"
                              aria-label="Edit and resend message"
                              class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              <Pencil class="w-2.5 h-2.5" />
                              <span>Edit</span>
                            </button>
                            <button
                              type="button"
                              data-testid="chat-msg-tts-btn"
                              data-tts-playing={props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') ? 'true' : 'false'}
                              onClick={() => props.onToggleMessageTts?.(msg.id, msg.content, 'user')}
                              title={resolveMessageTtsButtonTitle(props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused'), 'user')}
                              aria-label={resolveMessageTtsAriaLabel(props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused'), 'user')}
                              class={`inline-flex items-center gap-1 font-medium transition-colors cursor-pointer shrink-0 ${
                                props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused')
                                  ? 'text-[var(--md-sys-color-primary)] font-semibold'
                                  : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                              }`}
                            >
                              {props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') ? (
                                <VolumeX class="w-2.5 h-2.5 animate-pulse" />
                              ) : (
                                <Volume2 class="w-2.5 h-2.5" />
                              )}
                              <span>{props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') ? 'Stop' : 'Read'}</span>
                            </button>
                            <CopyMessageButton content={msg.content} />
                            <button
                              type="button"
                              data-testid="chat-msg-delete-btn"
                              onClick={() => props.onDeleteMessage(msg.id)}
                              disabled={props.streaming}
                              title="Delete message"
                              aria-label="Delete message"
                              class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] disabled:opacity-40 cursor-pointer shrink-0"
                            >
                              <Trash2 class="w-2.5 h-2.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </div>
                      </Show>
                    }
                  >
                    <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                      <span
                        data-testid="chat-msg-model"
                        title={
                          msg.fallbackFrom
                            ? `${msg.model || 'gemini-helium'} (fallback from ${msg.fallbackFrom})`
                            : msg.model || 'gemini-helium'
                        }
                        class="font-mono leading-tight break-words"
                      >
                        <span class="whitespace-nowrap">{msg.model || 'gemini-helium'}</span>
                        <Show when={msg.fallbackFrom}>
                          <span class="whitespace-nowrap">{` · fallback from ${msg.fallbackFrom}`}</span>
                        </Show>
                        <Show when={formatChatMessageTimestamp(msg.timestamp)}>
                          <time
                            data-testid="chat-msg-timestamp"
                            title={formatChatMessageIsoTimestamp(msg.timestamp)}
                            class="whitespace-nowrap tabular-nums opacity-80"
                          >
                            {` · ${formatChatMessageTimestamp(msg.timestamp)}`}
                          </time>
                        </Show>
                      </span>
                      <div class="flex items-center gap-2 ml-auto shrink-0">
                        <Show when={props.onToggleStarMessage}>
                          <button
                            type="button"
                            data-testid="chat-msg-star-btn"
                            data-starred={msg.starred ? 'true' : 'false'}
                            onClick={() => props.onToggleStarMessage?.(msg.id)}
                            title={msg.starred ? 'Remove bookmark' : 'Bookmark message'}
                            aria-label={msg.starred ? 'Remove bookmark' : 'Bookmark message'}
                            aria-pressed={Boolean(msg.starred)}
                            class={`inline-flex items-center gap-1 font-medium cursor-pointer shrink-0 transition-colors ${
                              msg.starred
                                ? 'text-amber-500'
                                : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-amber-500'
                            }`}
                          >
                            <Star class={`w-2.5 h-2.5 ${msg.starred ? 'fill-amber-500' : ''}`} />
                          </button>
                        </Show>
                        <button
                          type="button"
                          data-testid="chat-msg-branch-btn"
                          onClick={() => props.onBranchThreadFromMessage?.(msg.id)}
                          disabled={props.streaming}
                          title="Branch new conversation from this message"
                          aria-label="Branch new conversation from this message"
                          class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          <GitBranch class="w-2.5 h-2.5" />
                          <span>Branch</span>
                        </button>
                        <Show when={msg.role === 'model' && getChatMessageVersions(msg).length > 1}>
                          {(() => {
                            const versions = () => getChatMessageVersions(msg);
                            const activeIdx = () =>
                              Math.max(
                                0,
                                Math.min(
                                  versions().length - 1,
                                  typeof msg.activeVersionIndex === 'number'
                                    ? Math.floor(msg.activeVersionIndex)
                                    : versions().length - 1
                                )
                              );
                            return (
                              <div
                                data-testid="chat-msg-version-pager"
                                role="group"
                                aria-label="Reply version switcher"
                                class="inline-flex items-center gap-0.5 rounded-md border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] px-0.5 py-0.5 shrink-0"
                              >
                                <button
                                  type="button"
                                  data-testid="chat-msg-version-prev"
                                  aria-label="Previous reply version"
                                  title="Previous reply version"
                                  disabled={props.streaming || activeIdx() <= 0}
                                  onClick={() => props.onSelectMessageVersion(msg.id, activeIdx() - 1)}
                                  class="p-0.5 rounded text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-30 cursor-pointer"
                                >
                                  <ChevronLeft class="w-2.5 h-2.5" />
                                </button>
                                <span
                                  data-testid="chat-msg-version-indicator"
                                  class="px-1 font-mono tabular-nums text-[10px] leading-none text-[var(--md-sys-color-on-surface)]"
                                >
                                  {`${activeIdx() + 1}/${versions().length}`}
                                </span>
                                <button
                                  type="button"
                                  data-testid="chat-msg-version-next"
                                  aria-label="Next reply version"
                                  title="Next reply version"
                                  disabled={props.streaming || activeIdx() >= versions().length - 1}
                                  onClick={() => props.onSelectMessageVersion(msg.id, activeIdx() + 1)}
                                  class="p-0.5 rounded text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-30 cursor-pointer"
                                >
                                  <ChevronRight class="w-2.5 h-2.5" />
                                </button>
                              </div>
                            );
                          })()}
                        </Show>
                        <button
                          type="button"
                          data-testid="chat-msg-tts-btn"
                          data-tts-playing={props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') ? 'true' : 'false'}
                          disabled={props.streaming && props.streamingMsgId === msg.id}
                          onClick={() => props.onToggleMessageTts?.(msg.id, msg.content, 'model')}
                          title={resolveMessageTtsButtonTitle(props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused'), 'model')}
                          aria-label={resolveMessageTtsAriaLabel(props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused'), 'model')}
                          class={`inline-flex items-center gap-1 font-medium transition-colors disabled:opacity-40 cursor-pointer shrink-0 ${
                            props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused')
                              ? 'text-[var(--md-sys-color-primary)] font-semibold'
                              : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
                          }`}
                        >
                          {props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') ? (
                            <VolumeX class="w-2.5 h-2.5 animate-pulse" />
                          ) : (
                            <Volume2 class="w-2.5 h-2.5" />
                          )}
                          <span>{props.ttsMsgId === msg.id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused') ? 'Stop' : 'Read'}</span>
                        </button>
                        <CopyMessageButton content={msg.content} />
                        <button
                          type="button"
                          data-testid="chat-msg-delete-btn"
                          onClick={() => props.onDeleteMessage(msg.id)}
                          disabled={props.streaming}
                          title="Delete message"
                          aria-label="Delete message"
                          class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] disabled:opacity-40 cursor-pointer shrink-0"
                        >
                          <Trash2 class="w-2.5 h-2.5" />
                          <span>Delete</span>
                        </button>
                        <Show
                          when={!isUpdatingThis()}
                          fallback={
                            <span
                              data-testid="chat-msg-updating-status"
                              class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-primary)] shrink-0"
                            >
                              <RotateCw class="w-2.5 h-2.5 animate-spin" />
                              <span>{props.streamingMsgIsRetry ? 'Retrying...' : 'Regenerating...'}</span>
                            </span>
                          }
                        >
                          <button
                            type="button"
                            data-testid={msg.error ? 'chat-retry-btn' : 'chat-regenerate-btn'}
                            onClick={() => props.onRetryMessage(msg.id)}
                            disabled={props.streaming}
                            title={msg.error ? 'Retry failed reply in place' : 'Regenerate reply in place'}
                            aria-label={msg.error ? 'Retry failed reply in place' : 'Regenerate reply in place'}
                            class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-primary)] hover:underline disabled:opacity-40 cursor-pointer shrink-0"
                          >
                            <RotateCw class="w-2.5 h-2.5" />
                            <span>{msg.error ? 'Retry' : 'Regenerate'}</span>
                          </button>
                        </Show>
                      </div>
                    </div>
                  </Show>
                </div>
              </div>
            );
          }}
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
