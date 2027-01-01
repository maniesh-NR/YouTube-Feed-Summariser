import { For, Show, type Component } from 'solid-js';
import { buildSearchSnippet, type ChatThread } from '../../utils/chat-drawer';
import { splitTextByHighlightTokens } from '../../utils/userscript-helpers';

export const ThreadMatchHighlight: Component<{ text: string; query: string }> = (props) => (
  <For each={splitTextByHighlightTokens(props.text, props.query)}>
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
);

export interface ChatThreadMatchListProps {
  threads: ChatThread[];
  activeThreadId: string;
  query: string;
  pinnedOnly: boolean;
  onSelectThread: (threadId: string) => void;
}

export const ChatThreadMatchList: Component<ChatThreadMatchListProps> = (props) => {
  const qLower = () => props.query.trim().toLowerCase();

  return (
    <div
      data-testid="chat-thread-match-list"
      role="listbox"
      aria-label="Matching chat threads"
      class="max-h-36 overflow-y-auto space-y-1 pt-0.5"
    >
      <Show
        when={props.threads.length > 0}
        fallback={
          <div
            data-testid="chat-thread-match-empty"
            class="px-2.5 py-1.5 rounded-lg border border-dashed border-[var(--md-sys-color-outline-variant)] text-[10.5px] text-[var(--md-sys-color-on-surface-variant)] text-center"
          >
            {props.pinnedOnly
              ? `No pinned threads match "${props.query.trim()}"`
              : `No threads match "${props.query.trim()}"`}
          </div>
        }
      >
        <For each={props.threads}>
          {(thread) => {
            const matchingMsg = () =>
              thread.messages.find((m) => m.content.toLowerCase().includes(qLower()));
            const snippet = () => {
              const hit = matchingMsg();
              return hit ? buildSearchSnippet(hit.content, props.query, 36).snippet : '';
            };
            const isActive = () => thread.id === props.activeThreadId;
            return (
              <button
                type="button"
                data-testid="chat-thread-match-item"
                data-thread-id={thread.id}
                role="option"
                aria-selected={isActive()}
                onClick={() => props.onSelectThread(thread.id)}
                class={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors cursor-pointer space-y-0.5 ${
                  isActive()
                    ? 'bg-[var(--md-sys-color-primary-container)]/50 border-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-surface)]'
                    : 'bg-[var(--md-sys-color-surface-container)] border-[var(--md-sys-color-outline-variant)]/80 hover:border-[var(--md-sys-color-primary)] hover:bg-[var(--md-sys-color-surface-container-high)] text-[var(--md-sys-color-on-surface)]'
                }`}
              >
                <div class="flex items-center justify-between gap-2 text-[11px] font-medium">
                  <span class="truncate">
                    {thread.pinned ? '★ ' : ''}
                    <ThreadMatchHighlight text={thread.title} query={props.query} />
                  </span>
                  <span class="font-mono tabular-nums text-[9.5px] text-[var(--md-sys-color-on-surface-variant)] shrink-0">
                    {thread.messages.length}
                  </span>
                </div>
                <Show when={thread.videoTitle && thread.videoTitle.toLowerCase().includes(qLower())}>
                  <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] truncate">
                    <ThreadMatchHighlight text={thread.videoTitle!} query={props.query} />
                  </div>
                </Show>
                <Show when={snippet()}>
                  <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)] line-clamp-1 break-words">
                    <ThreadMatchHighlight text={snippet()} query={props.query} />
                  </div>
                </Show>
              </button>
            );
          }}
        </For>
      </Show>
    </div>
  );
};
