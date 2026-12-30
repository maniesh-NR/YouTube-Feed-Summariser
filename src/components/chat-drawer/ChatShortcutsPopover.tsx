import type { Component } from 'solid-js';
import { CHAT_DRAWER_SHORTCUTS } from '../../utils/chat-drawer';

export interface ChatShortcutsPopoverProps {
  drawerWidth: number;
}

export const ChatShortcutsPopover: Component<ChatShortcutsPopoverProps> = (props) => (
  <div
    data-testid="chat-shortcuts-popover"
    role="dialog"
    aria-label="AI chat keyboard shortcuts"
    class="absolute right-3 top-full mt-1 w-64 rounded-xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-high)] shadow-xl p-2.5 z-20 space-y-1.5"
  >
    <div class="flex items-center justify-between pb-1 border-b border-[var(--md-sys-color-outline-variant)]/60">
      <span class="text-[11px] font-semibold text-[var(--md-sys-color-on-surface)]">
        Keyboard Shortcuts
      </span>
      <span class="text-[10px] font-mono text-[var(--md-sys-color-on-surface-variant)]">
        {props.drawerWidth}px
      </span>
    </div>
    <div class="space-y-1">
      {CHAT_DRAWER_SHORTCUTS.map((sc) => (
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <span class="text-[var(--md-sys-color-on-surface-variant)] truncate">
            {sc.label}
          </span>
          <kbd class="px-1.5 py-0.5 rounded border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container)] text-[10px] font-mono text-[var(--md-sys-color-on-surface)] shrink-0">
            {sc.keys}
          </kbd>
        </div>
      ))}
    </div>
    <p class="pt-1 border-t border-[var(--md-sys-color-outline-variant)]/60 text-[10px] text-[var(--md-sys-color-on-surface-variant)]">
      Drag left border or use Arrow keys on handle to resize. Double-click to reset.
    </p>
  </div>
);
