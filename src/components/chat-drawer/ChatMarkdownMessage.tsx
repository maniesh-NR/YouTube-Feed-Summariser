import { For, createSignal, onCleanup, type Component } from 'solid-js';
import { Check, Copy } from 'lucide-solid';
import { copyTextWithFallback } from '../../utils/clipboard';
import { parseInlineMarkdown, parseMarkdownBlocks } from '../../utils/chat-markdown';

/**
 * Renders inline Markdown tokens as safe SolidJS JSX (zero innerHTML).
 * External links strictly come from http/https validated URLs.
 */
function renderInlineTokens(text: string, isUserBubble: boolean) {
  const tokens = parseInlineMarkdown(text);
  return (
    <For each={tokens}>
      {(tok) => {
        if (tok.type === 'code') {
          return (
            <code
              class={`px-1 py-0.5 rounded font-mono text-[11px] break-words ${
                isUserBubble
                  ? 'bg-black/20 text-[var(--md-sys-color-on-primary)]'
                  : 'bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface)] border border-[var(--md-sys-color-outline-variant)]/60'
              }`}
            >
              {tok.value}
            </code>
          );
        }
        if (tok.type === 'bold') {
          return <strong class="font-semibold">{tok.value}</strong>;
        }
        if (tok.type === 'italic') {
          return <em class="italic">{tok.value}</em>;
        }
        if (tok.type === 'link') {
          return (
            <a
              href={tok.href}
              target="_blank"
              rel="noopener noreferrer"
              class={`underline underline-offset-2 break-all ${
                isUserBubble
                  ? 'text-[var(--md-sys-color-on-primary)]'
                  : 'text-[var(--md-sys-color-primary)] hover:opacity-80'
              }`}
            >
              {tok.label}
            </a>
          );
        }
        return <>{tok.value}</>;
      }}
    </For>
  );
}

const CodeBlockView: Component<{ lang: string; code: string }> = (props) => {
  const [copied, setCopied] = createSignal(false);
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  onCleanup(() => {
    if (copyTimer) clearTimeout(copyTimer);
  });

  const handleCopy = async () => {
    await copyTextWithFallback(props.code);
    setCopied(true);
    if (copyTimer) clearTimeout(copyTimer);
    copyTimer = setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      data-testid="chat-code-block"
      class="my-1.5 rounded-xl overflow-hidden border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)] text-[var(--md-sys-color-on-surface)]"
    >
      <div class="flex items-center justify-between gap-2 px-2.5 py-1 bg-[var(--md-sys-color-surface-container-highest)] border-b border-[var(--md-sys-color-outline-variant)]/70">
        <span class="font-mono text-[10px] uppercase tracking-wide text-[var(--md-sys-color-on-surface-variant)]">
          {props.lang || 'code'}
        </span>
        <button
          type="button"
          data-testid="chat-code-copy-btn"
          onClick={() => void handleCopy()}
          aria-label="Copy code block"
          class="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)] hover:text-[var(--md-sys-color-on-surface)] cursor-pointer transition-colors"
        >
          {copied() ? (
            <>
              <Check class="w-3 h-3 text-[var(--md-sys-color-success)]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy class="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre class="p-2.5 overflow-x-auto text-[11px] leading-relaxed font-mono">
        <code>{props.code}</code>
      </pre>
    </div>
  );
};

export const ChatMarkdownMessage: Component<{ text: string; isUserBubble: boolean }> = (props) => {
  const blocks = () => parseMarkdownBlocks(props.text);
  return (
    <div class="space-y-1.5 break-words min-w-0">
      <For each={blocks()}>
        {(block) => {
          if (block.type === 'spacer') {
            return <div class="h-0.5" aria-hidden="true" />;
          }
          if (block.type === 'hr') {
            return (
              <hr
                class={`my-1.5 border-t ${
                  props.isUserBubble
                    ? 'border-white/25'
                    : 'border-[var(--md-sys-color-outline-variant)]'
                }`}
              />
            );
          }
          if (block.type === 'code') {
            return <CodeBlockView lang={block.lang} code={block.code} />;
          }
          if (block.type === 'heading') {
            return (
              <p
                class={`font-semibold pt-0.5 ${
                  block.level === 1 ? 'text-[13px]' : 'text-xs'
                } ${
                  props.isUserBubble
                    ? 'text-[var(--md-sys-color-on-primary)]'
                    : 'text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                {renderInlineTokens(block.text, props.isUserBubble)}
              </p>
            );
          }
          if (block.type === 'blockquote') {
            return (
              <blockquote
                class={`pl-2.5 py-0.5 border-l-2 italic text-[11px] space-y-0.5 ${
                  props.isUserBubble
                    ? 'border-white/50 opacity-90'
                    : 'border-[var(--md-sys-color-primary)]/60 text-[var(--md-sys-color-on-surface-variant)]'
                }`}
              >
                <For each={block.lines}>
                  {(ln) => <p class="break-words">{renderInlineTokens(ln, props.isUserBubble)}</p>}
                </For>
              </blockquote>
            );
          }
          if (block.type === 'ul') {
            return (
              <ul class="space-y-1 pl-1">
                <For each={block.items}>
                  {(item) => (
                    <li class="flex items-start gap-1.5">
                      <span
                        class={`select-none shrink-0 ${
                          props.isUserBubble
                            ? 'text-[var(--md-sys-color-on-primary)]'
                            : 'text-[var(--md-sys-color-primary)]'
                        }`}
                        aria-hidden="true"
                      >
                        •
                      </span>
                      <span class="min-w-0 break-words">
                        {renderInlineTokens(item, props.isUserBubble)}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
            );
          }
          if (block.type === 'ol') {
            return (
              <ol start={block.start} class="list-decimal list-inside space-y-1 pl-0.5">
                <For each={block.items}>
                  {(item) => (
                    <li class="break-words">{renderInlineTokens(item, props.isUserBubble)}</li>
                  )}
                </For>
              </ol>
            );
          }
          return (
            <div class="space-y-0.5">
              <For each={block.lines}>
                {(ln) => (
                  <p class="whitespace-pre-wrap break-words">
                    {renderInlineTokens(ln, props.isUserBubble)}
                  </p>
                )}
              </For>
            </div>
          );
        }}
      </For>
    </div>
  );
};
