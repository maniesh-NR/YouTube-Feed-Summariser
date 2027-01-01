import { For, Show, type Component } from 'solid-js';
import { ArrowUpRight } from 'lucide-solid';
import {
  formatChatMessageTimestamp,
  type CrossThreadSearchResult
} from '../../utils/chat-drawer';
import { splitTextByHighlightTokens } from '../../utils/userscript-helpers';

interface ChatCrossThreadSearchResultsProps {
  results: CrossThreadSearchResult;
  activeThreadId: string;
  onJumpToHit: (threadId: string, msgId: string) => void;
}

export const ChatCrossThreadSearchResults: Component<ChatCrossThreadSearchResultsProps> = (
  props
) => {
  return (
    <div
      data-testid="chat-cross-search-results"
      role="region"
      aria-label="Search results across all conversation threads"
      class="border-b border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] max-h-60 overflow-y-auto px-3 py-2 space-y-2 text-xs"
    >
      <div class="flex items-center justify-between text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
        <span data-testid="chat-cross-search-summary" class="font-mono tabular-nums">
          {props.results.totalMatches === 0
            ? 'No matches across any thread'
            : `${props.results.totalMatches} ${
                props.results.totalMatches === 1 ? 'match' : 'matches'
              } in ${props.results.groups.length} ${
                props.results.groups.length === 1 ? 'thread' : 'threads'
              }`}
        </span>
        <Show when={props.results.totalMatches > 0}>
          <span class="whitespace-nowrap">Click a result to jump</span>
        </Show>
      </div>

      <Show when={props.results.groups.length > 0}>
        <div class="space-y-2">
          <For each={props.results.groups}>
            {(group) => (
              <div
                data-testid="chat-cross-search-group"
                data-thread-id={group.threadId}
                class="space-y-1"
              >
                <div class="flex items-center justify-between gap-2 px-0.5 text-[10.5px]">
                  <span class="font-semibold text-[var(--md-sys-color-on-surface)] truncate">
                    <For each={splitTextByHighlightTokens(group.threadTitle, props.results.query)}>
                      {(seg) =>
                        seg.match ? (
                          <mark
                            data-testid="chat-thread-search-highlight"
                            class="bg-amber-300/60 dark:bg-amber-500/35 text-[var(--md-sys-color-on-surface)] rounded-[2px] px-0.5 font-semibold"
                          >
                            {seg.text}
                          </mark>
                        ) : (
                          <>{seg.text}</>
                        )
                      }
                    </For>
                    <Show when={group.threadId === props.activeThreadId}>
                      <span class="ml-1.5 font-normal text-[10px] text-[var(--md-sys-color-primary)]">
                        (current)
                      </span>
                    </Show>
                  </span>
                  <span class="font-mono tabular-nums text-[10px] text-[var(--md-sys-color-on-surface-variant)] shrink-0">
                    {group.totalMatches}
                  </span>
                </div>

                <div class="space-y-1">
                  <For each={group.hits}>
                    {(hit) => (
                      <button
                        type="button"
                        data-testid="chat-cross-search-hit"
                        data-thread-id={hit.threadId}
                        data-msg-id={hit.msgId}
                        onClick={() => props.onJumpToHit(hit.threadId, hit.msgId)}
                        class="w-full text-left rounded-lg border border-[var(--md-sys-color-outline-variant)]/80 bg-[var(--md-sys-color-surface-container)] hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)] px-2 py-1.5 space-y-1 cursor-pointer transition-colors group"
                      >
                        <div class="flex items-center justify-between gap-2 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                          <span class="font-mono tabular-nums">
                            {`${hit.role === 'user' ? 'You' : 'AI'}${
                              formatChatMessageTimestamp(hit.timestamp)
                                ? ` · ${formatChatMessageTimestamp(hit.timestamp)}`
                                : ''
                            }${hit.matchCount > 1 ? ` · ${hit.matchCount} hits` : ''}`}
                          </span>
                          <ArrowUpRight class="w-3 h-3 opacity-60 group-hover:opacity-100 group-hover:text-[var(--md-sys-color-primary)] shrink-0" />
                        </div>
                        <p class="text-[11px] leading-snug text-[var(--md-sys-color-on-surface)] line-clamp-2 break-words">
                          <For each={hit.snippetSegments}>
                            {(seg) =>
                              seg.isMatch ? (
                                <mark class="bg-amber-300/60 dark:bg-amber-500/35 text-[var(--md-sys-color-on-surface)] rounded-[2px] px-0.5">
                                  {seg.text}
                                </mark>
                              ) : (
                                <span>{seg.text}</span>
                              )
                            }
                          </For>
                        </p>
                      </button>
                    )}
                  </For>
                </div>
              </div>
            )}
          </For>
        </div>
      </Show>
    </div>
  );
};
