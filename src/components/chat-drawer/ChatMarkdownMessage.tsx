import { For, Show, createMemo, createSignal, onCleanup, type Component } from 'solid-js';
import { Check, CheckSquare, Copy, Square, WrapText } from 'lucide-solid';
import { copyTextWithFallback } from '../../utils/clipboard';
import { type TableColumnAlignment } from '../../utils/chat-markdown';
import {
  buildHighlightedMarkdownBlocks,
  type HighlightedInlineToken,
  type SearchTextSegment
} from '../../utils/chat-message-search';

function alignmentClass(align: TableColumnAlignment | undefined): string {
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return 'text-left';
}

const HighlightedSegments: Component<{
  segments: SearchTextSegment[];
  isUserBubble: boolean;
  activeLocalMatchIdx?: number;
}> = (props) => {
  return (
    <For each={props.segments}>
      {(seg) => (
        <Show when={seg.isMatch} fallback={<>{seg.text}</>}>
          {(() => {
            const isActive = () =>
              props.activeLocalMatchIdx !== undefined &&
              props.activeLocalMatchIdx >= 0 &&
              seg.localMatchIndex === props.activeLocalMatchIdx;
            return (
              <mark
                data-testid="chat-search-highlight"
                data-active={isActive() ? 'true' : undefined}
                class={`rounded px-0.5 transition-colors ${
                  props.isUserBubble
                    ? isActive()
                      ? 'bg-amber-300 text-slate-950 font-semibold ring-2 ring-white/90'
                      : 'bg-amber-200/85 text-slate-950'
                    : isActive()
                    ? 'bg-amber-400 text-slate-950 dark:bg-amber-300 dark:text-slate-950 font-semibold ring-2 ring-amber-600/80 dark:ring-amber-200'
                    : 'bg-amber-200/80 text-slate-950 dark:bg-amber-500/35 dark:text-amber-100'
                }`}
              >
                {seg.text}
              </mark>
            );
          })()}
        </Show>
      )}
    </For>
  );
};

/**
 * Renders inline Markdown tokens as safe SolidJS JSX (zero innerHTML) with search highlighting.
 * External links strictly come from http/https validated URLs.
 */
function renderHighlightedInlineTokens(
  tokens: HighlightedInlineToken[],
  isUserBubble: boolean,
  getActiveLocalIdx: () => number | undefined
) {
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
              <HighlightedSegments
                segments={tok.segments}
                isUserBubble={isUserBubble}
                activeLocalMatchIdx={getActiveLocalIdx()}
              />
            </code>
          );
        }
        if (tok.type === 'bold') {
          return (
            <strong class="font-semibold">
              <HighlightedSegments
                segments={tok.segments}
                isUserBubble={isUserBubble}
                activeLocalMatchIdx={getActiveLocalIdx()}
              />
            </strong>
          );
        }
        if (tok.type === 'italic') {
          return (
            <em class="italic">
              <HighlightedSegments
                segments={tok.segments}
                isUserBubble={isUserBubble}
                activeLocalMatchIdx={getActiveLocalIdx()}
              />
            </em>
          );
        }
        if (tok.type === 'strike') {
          return (
            <del class="line-through opacity-75">
              <HighlightedSegments
                segments={tok.segments}
                isUserBubble={isUserBubble}
                activeLocalMatchIdx={getActiveLocalIdx()}
              />
            </del>
          );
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
              <HighlightedSegments
                segments={tok.segments}
                isUserBubble={isUserBubble}
                activeLocalMatchIdx={getActiveLocalIdx()}
              />
            </a>
          );
        }
        return (
          <HighlightedSegments
            segments={tok.segments}
            isUserBubble={isUserBubble}
            activeLocalMatchIdx={getActiveLocalIdx()}
          />
        );
      }}
    </For>
  );
}

const CodeBlockView: Component<{
  lang: string;
  code: string;
  codeSegments: SearchTextSegment[];
  activeLocalMatchIdx?: number;
}> = (props) => {
  const [copied, setCopied] = createSignal(false);
  const [wrapped, setWrapped] = createSignal(false);
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  onCleanup(() => {
    if (copyTimer) clearTimeout(copyTimer);
  });

  const lineCount = () => {
    if (!props.code) return 0;
    return props.code.split('\n').length;
  };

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
        <span
          data-testid="chat-code-meta"
          class="font-mono text-[10px] tracking-wide text-[var(--md-sys-color-on-surface-variant)]"
        >
          <span class="uppercase">{props.lang || 'code'}</span>
          {lineCount() > 0 ? ` · ${lineCount()} ${lineCount() === 1 ? 'line' : 'lines'}` : ''}
        </span>
        <div class="flex items-center gap-1">
          <button
            type="button"
            data-testid="chat-code-wrap-btn"
            aria-pressed={wrapped()}
            onClick={() => setWrapped((prev) => !prev)}
            title={wrapped() ? 'Disable line wrapping' : 'Wrap long code lines'}
            aria-label={wrapped() ? 'Disable line wrapping' : 'Wrap long code lines'}
            class={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-medium cursor-pointer transition-colors ${
              wrapped()
                ? 'bg-[var(--md-sys-color-primary-container)] text-[var(--md-sys-color-on-primary-container)]'
                : 'text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container)] hover:text-[var(--md-sys-color-on-surface)]'
            }`}
          >
            <WrapText class="w-3 h-3" />
            <span>{wrapped() ? 'Wrapped' : 'Wrap'}</span>
          </button>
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
      </div>
      <pre
        class={`p-2.5 text-[11px] leading-relaxed font-mono ${
          wrapped() ? 'whitespace-pre-wrap break-words overflow-x-hidden' : 'whitespace-pre overflow-x-auto'
        }`}
      >
        <code>
          <HighlightedSegments
            segments={props.codeSegments}
            isUserBubble={false}
            activeLocalMatchIdx={props.activeLocalMatchIdx}
          />
        </code>
      </pre>
    </div>
  );
};

export const ChatMarkdownMessage: Component<{
  text: string;
  isUserBubble: boolean;
  searchQuery?: string;
  activeLocalMatchIdx?: number;
}> = (props) => {
  const parsed = createMemo(() => buildHighlightedMarkdownBlocks(props.text, props.searchQuery || ''));
  const getActiveLocalIdx = () => props.activeLocalMatchIdx;

  return (
    <div class="space-y-1.5 break-words min-w-0">
      <For each={parsed().blocks}>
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
            return (
              <CodeBlockView
                lang={block.lang}
                code={block.code}
                codeSegments={block.codeSegments}
                activeLocalMatchIdx={props.activeLocalMatchIdx}
              />
            );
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
                {renderHighlightedInlineTokens(block.tokens, props.isUserBubble, getActiveLocalIdx)}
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
                  {(ln) => (
                    <p class="break-words">
                      {renderHighlightedInlineTokens(ln, props.isUserBubble, getActiveLocalIdx)}
                    </p>
                  )}
                </For>
              </blockquote>
            );
          }
          if (block.type === 'table') {
            return (
              <div
                data-testid="chat-md-table"
                class={`my-1.5 overflow-x-auto rounded-xl border ${
                  props.isUserBubble
                    ? 'border-white/25 bg-black/15'
                    : 'border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-lowest)]'
                }`}
              >
                <table class="w-full border-collapse text-[11px]">
                  <thead>
                    <tr
                      class={
                        props.isUserBubble
                          ? 'bg-black/20 border-b border-white/20'
                          : 'bg-[var(--md-sys-color-surface-container-highest)] border-b border-[var(--md-sys-color-outline-variant)]'
                      }
                    >
                      <For each={block.headers}>
                        {(header, idx) => (
                          <th
                            class={`px-2.5 py-1.5 font-semibold whitespace-nowrap ${alignmentClass(
                              block.alignments[idx()]
                            )}`}
                          >
                            {renderHighlightedInlineTokens(header, props.isUserBubble, getActiveLocalIdx)}
                          </th>
                        )}
                      </For>
                    </tr>
                  </thead>
                  <tbody>
                    <For each={block.rows}>
                      {(row, rowIdx) => (
                        <tr
                          class={`${
                            rowIdx() % 2 === 1
                              ? props.isUserBubble
                                ? 'bg-black/10'
                                : 'bg-[var(--md-sys-color-surface-container-low)]/60'
                              : ''
                          } border-b last:border-b-0 ${
                            props.isUserBubble
                              ? 'border-white/15'
                              : 'border-[var(--md-sys-color-outline-variant)]/50'
                          }`}
                        >
                          <For each={row}>
                            {(cell, colIdx) => (
                              <td
                                class={`px-2.5 py-1.5 align-top break-words ${alignmentClass(
                                  block.alignments[colIdx()]
                                )}`}
                              >
                                {renderHighlightedInlineTokens(cell, props.isUserBubble, getActiveLocalIdx)}
                              </td>
                            )}
                          </For>
                        </tr>
                      )}
                    </For>
                  </tbody>
                </table>
              </div>
            );
          }
          if (block.type === 'checklist') {
            return (
              <ul data-testid="chat-md-checklist" class="space-y-1 pl-0.5">
                <For each={block.items}>
                  {(item) => (
                    <li class="flex items-start gap-1.5">
                      <span
                        class={`shrink-0 mt-0.5 ${
                          item.checked
                            ? props.isUserBubble
                              ? 'text-[var(--md-sys-color-on-primary)]'
                              : 'text-[var(--md-sys-color-success)]'
                            : props.isUserBubble
                            ? 'text-white/75'
                            : 'text-[var(--md-sys-color-on-surface-variant)]'
                        }`}
                        aria-hidden="true"
                      >
                        {item.checked ? (
                          <CheckSquare class="w-3.5 h-3.5" />
                        ) : (
                          <Square class="w-3.5 h-3.5" />
                        )}
                      </span>
                      <span class={`min-w-0 break-words ${item.checked ? 'opacity-80' : ''}`}>
                        {renderHighlightedInlineTokens(item.tokens, props.isUserBubble, getActiveLocalIdx)}
                      </span>
                    </li>
                  )}
                </For>
              </ul>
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
                        {renderHighlightedInlineTokens(item, props.isUserBubble, getActiveLocalIdx)}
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
                    <li class="break-words">
                      {renderHighlightedInlineTokens(item, props.isUserBubble, getActiveLocalIdx)}
                    </li>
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
                    {renderHighlightedInlineTokens(ln, props.isUserBubble, getActiveLocalIdx)}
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
