import { Show, createSignal, onCleanup, type Component } from 'solid-js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  GitBranch,
  Pencil,
  RotateCw,
  Star,
  Trash2,
  Volume2,
  VolumeX
} from 'lucide-solid';
import { copyTextWithFallback } from '../../utils/clipboard';
import {
  formatChatMessageIsoTimestamp,
  formatChatMessageTimestamp,
  getChatMessageVersions,
  resolveMessageTtsAriaLabel,
  resolveMessageTtsButtonTitle,
  type ChatMessage
} from '../../utils/chat-drawer';

export const CopyMessageButton: Component<{ content: string; alignEnd?: boolean }> = (props) => {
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

export interface ChatMessageMetaRowProps {
  msg: ChatMessage;
  streaming: boolean;
  streamingMsgId?: string | null;
  streamingMsgIsRetry?: boolean;
  isUpdatingThis: boolean;
  onStartEditMessage: (msgId: string, currentContent: string) => void;
  onRetryMessage: (msgId: string) => void;
  onSelectMessageVersion: (msgId: string, targetIndex: number) => void;
  onDeleteMessage: (msgId: string) => void;
  ttsMsgId?: string | null;
  ttsStatus?: 'idle' | 'playing' | 'paused';
  onToggleMessageTts?: (msgId: string, content: string, role: 'user' | 'model') => void;
  onBranchThreadFromMessage?: (msgId: string) => void;
  onToggleStarMessage?: (msgId: string) => void;
}

export const ChatMessageMetaRow: Component<ChatMessageMetaRowProps> = (props) => {
  const msg = () => props.msg;
  const isTtsActive = () =>
    props.ttsMsgId === msg().id && (props.ttsStatus === 'playing' || props.ttsStatus === 'paused');

  const renderStarButton = () => (
    <Show when={props.onToggleStarMessage}>
      <button
        type="button"
        data-testid="chat-msg-star-btn"
        data-starred={msg().starred ? 'true' : 'false'}
        onClick={() => props.onToggleStarMessage?.(msg().id)}
        title={msg().starred ? 'Remove bookmark' : 'Bookmark message'}
        aria-label={msg().starred ? 'Remove bookmark' : 'Bookmark message'}
        aria-pressed={Boolean(msg().starred)}
        class={`inline-flex items-center gap-1 font-medium cursor-pointer shrink-0 transition-colors ${
          msg().starred
            ? 'text-amber-500'
            : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-amber-500'
        }`}
      >
        <Star class={`w-2.5 h-2.5 ${msg().starred ? 'fill-amber-500' : ''}`} />
      </button>
    </Show>
  );

  const renderBranchButton = () => (
    <button
      type="button"
      data-testid="chat-msg-branch-btn"
      onClick={() => props.onBranchThreadFromMessage?.(msg().id)}
      disabled={props.streaming}
      title="Branch new conversation from this message"
      aria-label="Branch new conversation from this message"
      class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-primary)] disabled:opacity-40 cursor-pointer shrink-0"
    >
      <GitBranch class="w-2.5 h-2.5" />
      <span>Branch</span>
    </button>
  );

  const renderTtsButton = (role: 'user' | 'model') => (
    <button
      type="button"
      data-testid="chat-msg-tts-btn"
      data-tts-playing={isTtsActive() ? 'true' : 'false'}
      disabled={role === 'model' && props.streaming && props.streamingMsgId === msg().id}
      onClick={() => props.onToggleMessageTts?.(msg().id, msg().content, role)}
      title={resolveMessageTtsButtonTitle(isTtsActive(), role)}
      aria-label={resolveMessageTtsAriaLabel(isTtsActive(), role)}
      class={`inline-flex items-center gap-1 font-medium transition-colors disabled:opacity-40 cursor-pointer shrink-0 ${
        isTtsActive()
          ? 'text-[var(--md-sys-color-primary)] font-semibold'
          : 'text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
      }`}
    >
      {isTtsActive() ? (
        <VolumeX class="w-2.5 h-2.5 animate-pulse" />
      ) : (
        <Volume2 class="w-2.5 h-2.5" />
      )}
      <span>{isTtsActive() ? 'Stop' : 'Read'}</span>
    </button>
  );

  const renderDeleteButton = () => (
    <button
      type="button"
      data-testid="chat-msg-delete-btn"
      onClick={() => props.onDeleteMessage(msg().id)}
      disabled={props.streaming}
      title="Delete message"
      aria-label="Delete message"
      class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-error)] disabled:opacity-40 cursor-pointer shrink-0"
    >
      <Trash2 class="w-2.5 h-2.5" />
      <span>Delete</span>
    </button>
  );

  return (
    <Show
      when={msg().role === 'model'}
      fallback={
        <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1 text-[10px]">
          <Show when={formatChatMessageTimestamp(msg().timestamp)}>
            <time
              data-testid="chat-msg-timestamp"
              title={formatChatMessageIsoTimestamp(msg().timestamp)}
              class="text-[10px] font-mono tabular-nums whitespace-nowrap shrink-0 text-[var(--md-sys-color-on-surface-variant)]/80"
            >
              {formatChatMessageTimestamp(msg().timestamp)}
            </time>
          </Show>
          <div class="flex items-center justify-end gap-2 ml-auto shrink-0">
            {renderStarButton()}
            {renderBranchButton()}
            <button
              type="button"
              data-testid="chat-msg-edit-btn"
              onClick={() => props.onStartEditMessage(msg().id, msg().content)}
              disabled={props.streaming}
              title="Edit and resend message"
              aria-label="Edit and resend message"
              class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] disabled:opacity-40 cursor-pointer shrink-0"
            >
              <Pencil class="w-2.5 h-2.5" />
              <span>Edit</span>
            </button>
            {renderTtsButton('user')}
            <CopyMessageButton content={msg().content} />
            {renderDeleteButton()}
          </div>
        </div>
      }
    >
      <div class="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 px-1 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
        <span
          data-testid="chat-msg-model"
          title={
            msg().fallbackFrom
              ? `${msg().model || 'gemini-helium'} (fallback from ${msg().fallbackFrom})`
              : msg().model || 'gemini-helium'
          }
          class="font-mono leading-tight break-words"
        >
          <span class="whitespace-nowrap">{msg().model || 'gemini-helium'}</span>
          <Show when={msg().fallbackFrom}>
            <span class="whitespace-nowrap">{` · fallback from ${msg().fallbackFrom}`}</span>
          </Show>
          <Show when={formatChatMessageTimestamp(msg().timestamp)}>
            <time
              data-testid="chat-msg-timestamp"
              title={formatChatMessageIsoTimestamp(msg().timestamp)}
              class="whitespace-nowrap tabular-nums opacity-80"
            >
              {` · ${formatChatMessageTimestamp(msg().timestamp)}`}
            </time>
          </Show>
        </span>
        <div class="flex items-center gap-2 ml-auto shrink-0">
          {renderStarButton()}
          {renderBranchButton()}
          <Show when={msg().role === 'model' && getChatMessageVersions(msg()).length > 1}>
            {(() => {
              const versions = () => getChatMessageVersions(msg());
              const activeIdx = () =>
                Math.max(
                  0,
                  Math.min(
                    versions().length - 1,
                    typeof msg().activeVersionIndex === 'number'
                      ? Math.floor(msg().activeVersionIndex!)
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
                    onClick={() => props.onSelectMessageVersion(msg().id, activeIdx() - 1)}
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
                    onClick={() => props.onSelectMessageVersion(msg().id, activeIdx() + 1)}
                    class="p-0.5 rounded text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-30 cursor-pointer"
                  >
                    <ChevronRight class="w-2.5 h-2.5" />
                  </button>
                </div>
              );
            })()}
          </Show>
          {renderTtsButton('model')}
          <CopyMessageButton content={msg().content} />
          {renderDeleteButton()}
          <Show
            when={!props.isUpdatingThis}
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
              data-testid={msg().error ? 'chat-retry-btn' : 'chat-regenerate-btn'}
              onClick={() => props.onRetryMessage(msg().id)}
              disabled={props.streaming}
              title={msg().error ? 'Retry failed reply in place' : 'Regenerate reply in place'}
              aria-label={msg().error ? 'Retry failed reply in place' : 'Regenerate reply in place'}
              class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-primary)] hover:underline disabled:opacity-40 cursor-pointer shrink-0"
            >
              <RotateCw class="w-2.5 h-2.5" />
              <span>{msg().error ? 'Retry' : 'Regenerate'}</span>
            </button>
          </Show>
        </div>
      </div>
    </Show>
  );
};
