import type { ResizeDirection } from '../../utils/userscript-helpers';

export interface ResizeHandleMeta {
  dir: ResizeDirection;
  orientation: 'horizontal' | 'vertical';
  label: string;
  title: string;
  cls: string;
}

export const RESIZE_HANDLE_META: ResizeHandleMeta[] = [
  {
    dir: 'n',
    orientation: 'horizontal',
    label: 'Resize height from top',
    title: 'Drag or press Arrow keys to resize height from top',
    cls: 'left-3 right-3 top-0 h-1.5 cursor-ns-resize z-30 hover:bg-[var(--md-sys-color-primary)]/30 yt-resize-n'
  },
  {
    dir: 'e',
    orientation: 'vertical',
    label: 'Resize width',
    title: 'Drag or press Arrow keys to resize width',
    cls: 'top-3 bottom-3 right-0 w-1.5 cursor-ew-resize z-30 hover:bg-[var(--md-sys-color-primary)]/30 yt-resize-e'
  },
  {
    dir: 'w',
    orientation: 'vertical',
    label: 'Resize width from left',
    title: 'Drag or press Arrow keys to resize width from left',
    cls: 'top-3 bottom-3 left-0 w-1.5 cursor-ew-resize z-30 hover:bg-[var(--md-sys-color-primary)]/30 yt-resize-w'
  },
  {
    dir: 's',
    orientation: 'horizontal',
    label: 'Resize height',
    title: 'Drag or press Arrow keys to resize height',
    cls: 'left-3 right-3 bottom-0 h-1.5 cursor-ns-resize z-30 hover:bg-[var(--md-sys-color-primary)]/30 yt-resize-s'
  },
  {
    dir: 'nw',
    orientation: 'horizontal',
    label: 'Resize corner top-left',
    title: 'Drag or press Arrow keys to resize top-left corner',
    cls: 'left-0 top-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-nw'
  },
  {
    dir: 'ne',
    orientation: 'horizontal',
    label: 'Resize corner top-right',
    title: 'Drag or press Arrow keys to resize top-right corner',
    cls: 'right-0 top-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-ne'
  },
  {
    dir: 'se',
    orientation: 'horizontal',
    label: 'Resize summary window',
    title: 'Drag or press Arrow keys to resize bottom-right corner',
    cls: 'right-0 bottom-0 w-3.5 h-3.5 cursor-nwse-resize z-40 yt-resize-se'
  },
  {
    dir: 'sw',
    orientation: 'horizontal',
    label: 'Resize corner bottom-left',
    title: 'Drag or press Arrow keys to resize bottom-left corner',
    cls: 'left-0 bottom-0 w-3.5 h-3.5 cursor-nesw-resize z-40 yt-resize-sw'
  }
];
