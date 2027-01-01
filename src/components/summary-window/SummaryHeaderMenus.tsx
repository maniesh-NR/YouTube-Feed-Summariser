import { Show, type Component } from 'solid-js';
import {
  Clock,
  Columns2,
  Copy,
  Download,
  ExternalLink,
  FileCode,
  FileText,
  Grid2x2,
  Layers,
  LayoutGrid,
  Maximize2,
  MoreHorizontal,
  PanelLeft,
  PanelRight,
  Printer,
  SlidersHorizontal
} from 'lucide-solid';
import type { WindowSnapPreset, WindowTilingLayout } from '../../utils/userscript-helpers';

export interface SummaryHeaderExportMenuProps {
  exportMenuOpen: boolean;
  openWindowsCount?: number;
  hasBatchOpen: boolean;
  onToggleExportMenu: () => void;
  onExportTxt: () => void;
  onExportPdf: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onCopyMarkdown: () => void;
  onBatchExportOpen?: (format: 'md' | 'json' | 'copy_md') => void;
}

export const SummaryHeaderExportMenu: Component<SummaryHeaderExportMenuProps> = (props) => {
  return (
    <div class="relative">
      <button
        type="button"
        onClick={props.onToggleExportMenu}
        class={`p-1.5 rounded-full transition-colors flex items-center gap-1 text-xs yt-win-export-btn cursor-pointer ${
          props.exportMenuOpen
            ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
            : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
        }`}
        title="Export summary / transcript (.txt, .pdf, .json, or .md)"
        aria-label="Export summary"
      >
        <Download class="w-4 h-4" />
      </button>

      {props.exportMenuOpen && (
        <div class="absolute right-0 top-9 w-64 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-2 z-50 text-xs text-[var(--md-sys-color-on-surface)] yt-export-popover space-y-1">
          <div class="text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider px-2 py-1">
            Export Content
          </div>
          <button
            type="button"
            onClick={props.onExportTxt}
            class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
          >
            <FileText class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
            <div>
              <div class="font-medium text-[var(--md-sys-color-on-surface)]">Export as Text (.txt)</div>
              <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                Formatted plain text with metadata
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={props.onExportPdf}
            class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
          >
            <Printer class="w-4 h-4 text-[var(--md-sys-color-success)] flex-shrink-0" />
            <div>
              <div class="font-medium text-[var(--md-sys-color-on-surface)]">Export as PDF (.pdf)</div>
              <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                Printable serif document layout
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={props.onExportJson}
            class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item yt-export-json-btn cursor-pointer"
          >
            <FileCode class="w-4 h-4 text-[var(--md-sys-color-tertiary)] flex-shrink-0" />
            <div>
              <div class="font-medium text-[var(--md-sys-color-on-surface)]">Export as JSON (.json)</div>
              <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                Structured data with persona &amp; metadata
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={props.onExportMarkdown}
            class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item yt-export-md-btn cursor-pointer"
          >
            <Download class="w-4 h-4 text-[var(--md-sys-color-warning)] flex-shrink-0" />
            <div>
              <div class="font-medium text-[var(--md-sys-color-on-surface)]">
                Export Markdown / Obsidian (.md)
              </div>
              <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                Frontmatter, Q&amp;A, ratings &amp; chapters
              </div>
            </div>
          </button>
          <button
            type="button"
            onClick={props.onCopyMarkdown}
            class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item yt-export-copy-md-btn cursor-pointer"
          >
            <Copy class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
            <div>
              <div class="font-medium text-[var(--md-sys-color-on-surface)]">Copy Markdown Bundle</div>
              <div class="text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
                Copy full Obsidian bundle to clipboard
              </div>
            </div>
          </button>

          <Show when={props.hasBatchOpen}>
            <div class="pt-1.5 mt-1.5 border-t border-[var(--md-sys-color-outline-variant)] space-y-1">
              <div class="text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider px-2 py-0.5 tabular-nums">
                Batch ({props.openWindowsCount} Open)
              </div>
              <button
                type="button"
                data-testid="win-batch-export-md"
                onClick={() => props.onBatchExportOpen?.('md')}
                class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
              >
                <Download class="w-4 h-4 text-[var(--md-sys-color-primary)] flex-shrink-0" />
                <span class="font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
                  Export All Open ({props.openWindowsCount}) (.md)
                </span>
              </button>
              <button
                type="button"
                data-testid="win-batch-export-json"
                onClick={() => props.onBatchExportOpen?.('json')}
                class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
              >
                <FileCode class="w-4 h-4 text-[var(--md-sys-color-tertiary)] flex-shrink-0" />
                <span class="font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
                  Export All Open ({props.openWindowsCount}) (.json)
                </span>
              </button>
              <button
                type="button"
                data-testid="win-batch-copy-md"
                onClick={() => props.onBatchExportOpen?.('copy_md')}
                class="w-full text-left p-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2.5 transition-colors yt-export-item cursor-pointer"
              >
                <Copy class="w-4 h-4 text-[var(--md-sys-color-success)] flex-shrink-0" />
                <span class="font-medium text-[var(--md-sys-color-on-surface)] whitespace-nowrap">
                  Copy All Open (.md)
                </span>
              </button>
            </div>
          </Show>
        </div>
      )}
    </div>
  );
};

export interface SummaryHeaderOverflowMenuProps {
  headerOverflowOpen: boolean;
  openWindowsCount?: number;
  hasBatchOpen: boolean;
  safeVideoWatchUrl: string | null;
  onToggleHeaderOverflow: (e: MouseEvent) => void;
  onCloseHeaderOverflow: () => void;
  onExportTxt: () => void;
  onExportJson: () => void;
  onExportMarkdown: () => void;
  onCopyMarkdown: () => void;
  onBatchExportOpen?: (format: 'md' | 'json' | 'copy_md') => void;
  onOpenHistory: () => void;
  onOpenSettings: () => void;
  onCopyVideoUrl: () => void;
}

export const SummaryHeaderOverflowMenu: Component<SummaryHeaderOverflowMenuProps> = (props) => {
  return (
    <div class="relative">
      <button
        type="button"
        onClick={props.onToggleHeaderOverflow}
        class={`p-1.5 rounded-full transition-colors yt-win-overflow-btn cursor-pointer ${
          props.headerOverflowOpen
            ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
            : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
        }`}
        title="More actions"
        aria-label="More window actions"
      >
        <MoreHorizontal class="w-4 h-4" />
      </button>

      {props.headerOverflowOpen && (
        <div
          onClick={(e) => e.stopPropagation()}
          class="absolute right-0 top-9 w-56 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-1.5 z-50 text-xs text-[var(--md-sys-color-on-surface)] yt-win-overflow-menu space-y-1 max-h-[75vh] overflow-y-auto"
        >
          <button
            type="button"
            onClick={() => {
              props.onCloseHeaderOverflow();
              props.onExportTxt();
            }}
            class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
          >
            <FileText class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
            <span>Export as Text (.txt)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              props.onCloseHeaderOverflow();
              props.onExportJson();
            }}
            class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
          >
            <FileCode class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)]" />
            <span>Export as JSON (.json)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              props.onCloseHeaderOverflow();
              props.onExportMarkdown();
            }}
            class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer yt-overflow-export-md-btn"
          >
            <Download class="w-3.5 h-3.5 text-[var(--md-sys-color-warning)]" />
            <span>Export Markdown (.md)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              props.onCloseHeaderOverflow();
              props.onCopyMarkdown();
            }}
            class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer yt-overflow-copy-md-btn"
          >
            <Copy class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
            <span>Copy Markdown Bundle</span>
          </button>
          <Show when={props.hasBatchOpen}>
            <button
              type="button"
              onClick={() => {
                props.onCloseHeaderOverflow();
                props.onBatchExportOpen?.('md');
              }}
              class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
            >
              <Download class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)]" />
              <span>Export All Open ({props.openWindowsCount}) (.md)</span>
            </button>
          </Show>
          <button
            type="button"
            onClick={() => {
              props.onCloseHeaderOverflow();
              props.onOpenHistory();
            }}
            class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
          >
            <Clock class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
            <span>History</span>
          </button>
          <button
            type="button"
            onClick={() => {
              props.onCloseHeaderOverflow();
              props.onOpenSettings();
            }}
            class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
          >
            <SlidersHorizontal class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
            <span>Settings &amp; Formatting</span>
          </button>
          <button
            type="button"
            onClick={() => {
              props.onCloseHeaderOverflow();
              props.onCopyVideoUrl();
            }}
            class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer"
          >
            <Copy class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
            <span>Copy video URL</span>
          </button>
          {props.safeVideoWatchUrl && (
            <a
              href={props.safeVideoWatchUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={props.onCloseHeaderOverflow}
              class="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2"
            >
              <ExternalLink class="w-3.5 h-3.5 text-[var(--md-sys-color-on-surface-variant)]" />
              <span>Open video in new tab</span>
            </a>
          )}
        </div>
      )}
    </div>
  );
};

export {
  SummaryHeaderLayoutPopover,
  type SummaryHeaderLayoutPopoverProps
} from './SummaryHeaderLayoutPopover';
