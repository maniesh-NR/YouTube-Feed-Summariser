import { Show, type Component } from 'solid-js';
import {
  Columns2,
  Grid2x2,
  Layers,
  LayoutGrid,
  Maximize2,
  PanelLeft,
  PanelRight
} from 'lucide-solid';
import type { WindowSnapPreset, WindowTilingLayout } from '../../utils/userscript-helpers';

export interface SummaryHeaderLayoutPopoverProps {
  setContainerRef: (el: HTMLDivElement) => void;
  isLayoutOpen: boolean;
  hasSnapWindow: boolean;
  canTileMulti: boolean;
  openWindowsCount?: number;
  onToggleLayoutPopover: (e: MouseEvent) => void;
  onSnap: (preset: WindowSnapPreset) => void;
  onTile: (layout: WindowTilingLayout) => void;
}

export const SummaryHeaderLayoutPopover: Component<SummaryHeaderLayoutPopoverProps> = (props) => {
  return (
    <div
      ref={props.setContainerRef}
      class="relative"
      onMouseDown={(e) => e.stopPropagation()}
    >
      <button
        type="button"
        data-testid="win-layout-btn"
        onClick={props.onToggleLayoutPopover}
        aria-expanded={props.isLayoutOpen}
        aria-label="Window snap and tiling layouts"
        title="Snap or tile summary windows"
        class={`p-1.5 rounded-full transition-colors flex items-center gap-1 text-xs yt-win-layout-btn cursor-pointer ${
          props.isLayoutOpen
            ? 'bg-[var(--md-sys-color-secondary-container)] text-[var(--md-sys-color-on-secondary-container)]'
            : 'hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] hover:text-[var(--md-sys-color-on-surface)]'
        }`}
      >
        <LayoutGrid class="w-4 h-4" />
      </button>

      <Show when={props.isLayoutOpen}>
        <div
          data-testid="win-layout-popover"
          onClick={(e) => e.stopPropagation()}
          class="absolute right-0 top-9 w-56 bg-[var(--md-sys-color-surface-container-high)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl shadow-xl p-2 z-50 text-xs text-[var(--md-sys-color-on-surface)] yt-win-layout-popover space-y-1.5"
        >
          <Show when={props.hasSnapWindow}>
            <div class="text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider px-2 pt-0.5">
              Snap Window
            </div>
            <div class="grid grid-cols-2 gap-1">
              <button
                type="button"
                data-snap-preset="left"
                onClick={() => props.onSnap('left')}
                class="px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <PanelLeft class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" />
                <span>Snap Left</span>
              </button>
              <button
                type="button"
                data-snap-preset="right"
                onClick={() => props.onSnap('right')}
                class="px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <PanelRight class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" />
                <span>Snap Right</span>
              </button>
              <button
                type="button"
                data-snap-preset="top"
                onClick={() => props.onSnap('top')}
                class="px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Columns2 class="w-3.5 h-3.5 rotate-90 text-[var(--md-sys-color-tertiary)] shrink-0" />
                <span>Snap Top</span>
              </button>
              <button
                type="button"
                data-snap-preset="bottom"
                onClick={() => props.onSnap('bottom')}
                class="px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <Columns2 class="w-3.5 h-3.5 rotate-90 text-[var(--md-sys-color-tertiary)] shrink-0" />
                <span>Snap Bottom</span>
              </button>
            </div>
            <button
              type="button"
              data-snap-preset="full"
              onClick={() => props.onSnap('full')}
              class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
            >
              <Maximize2 class="w-3.5 h-3.5 text-[var(--md-sys-color-success)] shrink-0" />
              <span>Maximize Fit</span>
            </button>
          </Show>

          <Show when={props.canTileMulti}>
            <div class="pt-1.5 border-t border-[var(--md-sys-color-outline-variant)] space-y-1">
              <div class="text-[10px] font-bold text-[var(--md-sys-color-on-surface-variant)] uppercase tracking-wider px-2 tabular-nums">
                Tile {props.openWindowsCount} Windows
              </div>
              <button
                type="button"
                data-tile-layout="split_2"
                onClick={() => props.onTile('split_2')}
                class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Columns2 class="w-3.5 h-3.5 text-[var(--md-sys-color-primary)] shrink-0" />
                <span>Split Side-by-Side</span>
              </button>
              <button
                type="button"
                data-tile-layout="grid_2x2"
                onClick={() => props.onTile('grid_2x2')}
                class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Grid2x2 class="w-3.5 h-3.5 text-[var(--md-sys-color-tertiary)] shrink-0" />
                <span>2×2 Grid</span>
              </button>
              <button
                type="button"
                data-tile-layout="focus_stack"
                onClick={() => props.onTile('focus_stack')}
                class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <PanelLeft class="w-3.5 h-3.5 text-[var(--md-sys-color-success)] shrink-0" />
                <span>Focus + Stack</span>
              </button>
              <button
                type="button"
                data-tile-layout="cascade"
                onClick={() => props.onTile('cascade')}
                class="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-[var(--md-sys-color-surface-container-highest)] flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Layers class="w-3.5 h-3.5 text-[var(--md-sys-color-warning)] shrink-0" />
                <span>Cascade Deck</span>
              </button>
            </div>
          </Show>
        </div>
      </Show>
    </div>
  );
};
