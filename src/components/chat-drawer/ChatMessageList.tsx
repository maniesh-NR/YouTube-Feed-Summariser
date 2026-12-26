import { For, Show, createSignal, onCleanup, type Component } from 'solid-js';
import { AlertCircle, Bot, Check, Copy, RotateCw, User } from 'lucide-solid';
import { copyTextWithFallback } from '../../utils/clipboard';
import type { ChatMessage } from '../../utils/chat-drawer';
import { ChatMarkdownMessage } from './ChatMarkdownMessage';
import { getChatQuickPromptChips } from './quickPrompts';

interface ChatMessageListProps {
  messages: ChatMessage[];
  streaming: boolean;
  streamModelLabel: string;
  streamFallbackFrom: string | null;
  hasActiveVideoContext: boolean;
  setScrollRef: (el: HTMLDivElement | undefined) => void;
  onRetryMessage: (msgId: string) => void;
  onQuickPrompt: (prompt: string) => void;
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
          {(msg, idx) => {
            const isLastAssistant = () =>
              msg.role === 'model' && idx() === props.messages.length - 1;
            return (
              <div
                data-chat-role={msg.role}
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
                <div class="max-w-[84%] space-y-1 min-w-0">
                  <div
                    class={`rounded-2xl px-3 py-2 leading-relaxed ${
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
                    />
                  </div>
                  <Show
                    when={msg.role === 'model'}
                    fallback={
                      <div class="flex items-center justify-end px-1 text-[10px]">
                        <CopyMessageButton content={msg.content} alignEnd />
                      </div>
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
                      </span>
                      <div class="flex items-center gap-2 ml-auto shrink-0">
                        <CopyMessageButton content={msg.content} />
                        <Show when={(msg.error || isLastAssistant()) && !props.streaming}>
                          <button
                            type="button"
                            data-testid={msg.error ? 'chat-retry-btn' : 'chat-regenerate-btn'}
                            onClick={() => props.onRetryMessage(msg.id)}
                            class="inline-flex items-center gap-1 font-medium text-[var(--md-sys-color-primary)] hover:underline cursor-pointer shrink-0"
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
            {props.streamFallbackFrom
              ? `${props.streamFallbackFrom} busy — streaming via ${props.streamModelLabel}...`
              : `Streaming from ${props.streamModelLabel}...`}
          </span>
        </div>
      </Show>
    </div>
  );
};
