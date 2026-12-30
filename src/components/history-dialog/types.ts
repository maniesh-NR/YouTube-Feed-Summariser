import type { ResizeDirection, WindowBounds } from '../../utils/userscript-helpers';
import type { ChatTurn, HistoryItem, MockVideo } from '../SimulatorTypes';

export interface HistoryDialogModalProps {
  historyOpen: boolean;
  setHistoryOpen: (open: boolean) => void;
  historyBounds: WindowBounds;
  historyZIndex: number;
  onFocusHistory: () => void;
  onStartHistoryDrag: (e: MouseEvent) => void;
  onStartHistoryResize: (dir: ResizeDirection) => (e: MouseEvent) => void;
  onHistoryResizeKeyDown: (dir: ResizeDirection) => (e: KeyboardEvent) => void;
  onHistoryGripKeyDown: (e: KeyboardEvent) => void;
  onOpenSettings: () => void;
  historySearch: string;
  setHistorySearch: (search: string) => void;
  closedSummaries: HistoryItem[];
  pinnedHistoryIds?: string[];
  onTogglePinHistory?: (id: string) => void;
  onReopenSummary: (item: HistoryItem) => void;
  onDeleteFromHistory: (id: string) => void;
  onBulkDeleteFromHistory?: (
    ids: string[],
    triggerEl?: HTMLElement | null,
    onDeleted?: (deletedIds: string[]) => void
  ) => void;
  onClearAllHistory: (triggerEl?: HTMLElement | null) => void;
  videos: MockVideo[];
  conversationTurns?: Record<string, ChatTurn[]>;
  factCheckResults?: Record<string, unknown>;
  onBatchExportHistory?: (
    format: 'md' | 'json' | 'copy_md',
    items: HistoryItem[],
    filterQuery: string,
    mode?: 'selected' | 'all_filtered'
  ) => void;
}

export const HISTORY_RESIZE_HANDLES: Array<{
  dir: ResizeDirection;
  orientation: 'horizontal' | 'vertical';
  label: string;
  cls: string;
}> = [
  {
    dir: 'n',
    orientation: 'horizontal',
    label: 'Resize history top',
    cls: 'left-3 right-3 top-0 h-1.5 cursor-ns-resize z-30 yt-resize-n'
  },
  {
    dir: 's',
    orientation: 'horizontal',
    label: 'Resize history bottom',
    cls: 'left-3 right-3 bottom-0 h-1.5 cursor-ns-resize z-30 yt-resize-s'
  },
  {
    dir: 'e',
    orientation: 'vertical',
    label: 'Resize history right',
    cls: 'top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 yt-resize-e'
  },
  {
    dir: 'w',
    orientation: 'vertical',
    label: 'Resize history left',
    cls: 'top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 yt-resize-w'
  },
  {
    dir: 'nw',
    orientation: 'horizontal',
    label: 'Resize history top-left corner',
    cls: 'left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-nw'
  },
  {
    dir: 'ne',
    orientation: 'horizontal',
    label: 'Resize history top-right corner',
    cls: 'right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-ne'
  },
  {
    dir: 'sw',
    orientation: 'horizontal',
    label: 'Resize history bottom-left corner',
    cls: 'left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-sw'
  },
  {
    dir: 'se',
    orientation: 'horizontal',
    label: 'Resize history bottom-right corner',
    cls: 'right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-se'
  }
];
