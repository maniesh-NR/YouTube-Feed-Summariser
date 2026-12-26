import { For, Show, type Component } from 'solid-js';
import { Check, Pencil, Plus, Trash2, X } from 'lucide-solid';
import type { ChatThread } from '../../utils/chat-drawer';

interface ChatThreadBarProps {
  threads: ChatThread[];
  activeThread: ChatThread;
  streaming: boolean;
  isRenaming: boolean;
  renameDraft: string;
  setRenameInputRef: (el: HTMLInputElement | undefined) => void;
  onRenameDraftChange: (val: string) => void;
  onStartRename: () => void;
  onSaveRename: () => void;
  onCancelRename: () => void;
  onSelectThread: (threadId: string) => void;
  onCreateThread: () => void;
  onDeleteThread: (threadId: string) => void;
}

export const ChatThreadBar: Component<ChatThreadBarProps> = (props) => {
  return (
    <div class="px-3.5 py-2 bg-[var(--md-sys-color-surface-container-low)] border-b border-[var(--md-sys-color-outline-variant)] flex items-center gap-1.5 text-xs">
      <Show
        when={!props.isRenaming}
        fallback={
          <>
            <input
              ref={(el) => props.setRenameInputRef(el)}
              type="text"
              data-testid="chat-rename-thread-input"
              value={props.renameDraft}
              onInput={(e) => props.onRenameDraftChange(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  props.onSaveRename();
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  props.onCancelRename();
                }
              }}
              maxLength={80}
              aria-label="Rename chat thread"
              placeholder="Thread title..."
              class="flex-1 min-w-0 bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-primary)] rounded-lg px-2 py-1 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none"
            />
            <button
              type="button"
              data-testid="chat-rename-save-btn"
              onClick={() => props.onSaveRename()}
              title="Save thread title"
              aria-label="Save thread title"
              class="p-1 rounded-lg bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90 cursor-pointer shrink-0"
            >
              <Check class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              data-testid="chat-rename-cancel-btn"
              onClick={() => props.onCancelRename()}
              title="Cancel rename"
              aria-label="Cancel thread rename"
              class="p-1 rounded-lg bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] cursor-pointer shrink-0"
            >
              <X class="w-3.5 h-3.5" />
            </button>
          </>
        }
      >
        <select
          data-testid="chat-thread-select"
          aria-label="Select chat conversation thread"
          value={props.activeThread.id}
          onChange={(e) => props.onSelectThread(e.currentTarget.value)}
          class="flex-1 min-w-0 truncate bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] rounded-lg px-2 py-1 text-xs text-[var(--md-sys-color-on-surface)] focus:outline-none focus:border-[var(--md-sys-color-primary)]"
        >
          <For each={props.threads}>
            {(thread) => (
              <option value={thread.id}>
                {thread.title} ({thread.messages.length})
              </option>
            )}
          </For>
        </select>
        <button
          type="button"
          data-testid="chat-rename-thread-btn"
          onClick={() => props.onStartRename()}
          disabled={props.streaming}
          title="Rename current thread"
          aria-label="Rename current chat thread"
          class="p-1 rounded-lg bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface-variant)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Pencil class="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          data-testid="chat-new-thread-btn"
          onClick={() => props.onCreateThread()}
          disabled={props.streaming}
          title="Start a new chat thread"
          aria-label="Start new chat thread"
          class="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--md-sys-color-surface-container)] border border-[var(--md-sys-color-outline-variant)] text-[11px] font-medium text-[var(--md-sys-color-on-surface)] hover:bg-[var(--md-sys-color-surface-container-high)] disabled:opacity-40 cursor-pointer shrink-0"
        >
          <Plus class="w-3 h-3" />
          <span>New</span>
        </button>
        <Show when={props.threads.length > 1}>
          <button
            type="button"
            data-testid="chat-delete-thread-btn"
            onClick={() => props.onDeleteThread(props.activeThread.id)}
            disabled={props.streaming}
            title="Delete current thread"
            aria-label="Delete current chat thread"
            class="p-1 rounded-lg text-[var(--md-sys-color-error)] hover:bg-[var(--md-sys-color-error-container)]/40 disabled:opacity-40 cursor-pointer shrink-0"
          >
            <Trash2 class="w-3.5 h-3.5" />
          </button>
        </Show>
      </Show>
    </div>
  );
};
