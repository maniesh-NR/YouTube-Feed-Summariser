import { For, Show, type Component } from 'solid-js';
import { type TableColumnAlignment } from '../../utils/chat-markdown';
import {
  type HighlightedInlineToken,
  type SearchTextSegment
} from '../../utils/chat-message-search';

export function alignmentClass(align: TableColumnAlignment | undefined): string {
  if (align === 'center') return 'text-center';
  if (align === 'right') return 'text-right';
  return 'text-left';
}

export const HighlightedSegments: Component<{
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
export function renderHighlightedInlineTokens(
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
