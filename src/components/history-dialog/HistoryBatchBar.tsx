import { Show, type Component } from 'solid-js';
import { Copy, Download, FileCode } from 'lucide-solid';

interface HistoryBatchBarProps {
  selectedCount: number;
  filteredCount: number;
  targetsCount: number;
  anyFilterActive: boolean;
  batchStatus: string | null;
  onTriggerBatch: (format: 'md' | 'json' | 'copy_md') => void;
}

export const HistoryBatchBar: Component<HistoryBatchBarProps> = (props) => {
  return (
    <div class="px-5 py-2.5 border-t border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] flex items-center justify-between gap-2 flex-wrap text-xs yt-history-batch-bar">
      <div class="flex items-center gap-2 text-[var(--md-sys-color-on-surface-variant)]">
        <span class="font-medium tabular-nums">
          {props.selectedCount > 0
            ? `${props.selectedCount} selected (of ${props.filteredCount})`
            : props.anyFilterActive
            ? `${props.filteredCount} matched`
            : `${props.filteredCount} saved`}
        </span>
        <Show when={props.batchStatus}>
          {(msg) => (
            <span
              data-testid="history-batch-status"
              class="text-[11px] font-medium text-[var(--md-sys-color-primary)]"
            >
              {msg()}
            </span>
          )}
        </Show>
      </div>
      <div class="flex items-center gap-1.5 flex-wrap">
        <button
          type="button"
          data-testid="history-batch-export-md"
          disabled={props.targetsCount === 0}
          onClick={() => props.onTriggerBatch('md')}
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
          title="Download selected or matching summaries as a single Obsidian Markdown bundle (.md)"
        >
          <Download class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
          <span>
            {props.selectedCount > 0
              ? `Export Selected (${props.selectedCount}) (.md)`
              : props.anyFilterActive
              ? 'Export Filtered (.md)'
              : 'Export (.md)'}
          </span>
        </button>
        <button
          type="button"
          data-testid="history-batch-export-json"
          disabled={props.targetsCount === 0}
          onClick={() => props.onTriggerBatch('json')}
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
          title="Download selected or matching summaries as structured JSON (.json)"
        >
          <FileCode class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)]" />
          <span>Export (.json)</span>
        </button>
        <button
          type="button"
          data-testid="history-batch-copy-md"
          disabled={props.targetsCount === 0}
          onClick={() => props.onTriggerBatch('copy_md')}
          class="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--md-sys-color-surface-container-high)] hover:bg-[var(--md-sys-color-surface-container-highest)] border border-[var(--md-sys-color-outline-variant)] text-[var(--md-sys-color-on-surface)] font-medium disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0 yt-history-batch-btn"
          title="Copy selected or matching summaries Markdown bundle to clipboard"
        >
          <Copy class="w-3.5 h-3.5 text-[var(--md-sys-color-success)]" />
          <span>Copy (.md)</span>
        </button>
      </div>
    </div>
  );
};
