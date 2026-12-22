// --- H-03 & M-02: Non-Overlapping Dialog Tiers, Overlay Priority Stack, Escape Arbitration & Incremental Rendering ---

export type DialogTierKey =
  | 'floating_window'
  | 'dock'
  | 'quick_menu'
  | 'history'
  | 'settings_modal'
  | 'lightbox'
  | 'confirm_dialog'
  | 'global_toast';

export type DialogPlatform = 'userscript' | 'simulator';

export interface DialogTierBounds {
  readonly base: number;
  readonly max: number;
}

export const DIALOG_Z_INDEX_TIERS: Readonly<Record<DialogPlatform, Readonly<Record<DialogTierKey, DialogTierBounds>>>> =
  Object.freeze({
    userscript: Object.freeze({
      floating_window: Object.freeze({ base: 2147481000, max: 2147481999 }),
      dock: Object.freeze({ base: 2147482000, max: 2147482099 }),
      quick_menu: Object.freeze({ base: 2147482100, max: 2147482199 }),
      history: Object.freeze({ base: 2147482200, max: 2147482399 }),
      settings_modal: Object.freeze({ base: 2147482400, max: 2147482599 }),
      lightbox: Object.freeze({ base: 2147482700, max: 2147482799 }),
      confirm_dialog: Object.freeze({ base: 2147482900, max: 2147482999 }),
      global_toast: Object.freeze({ base: 2147483600, max: 2147483640 })
    }),
    simulator: Object.freeze({
      floating_window: Object.freeze({ base: 30, max: 49 }),
      dock: Object.freeze({ base: 55, max: 69 }),
      quick_menu: Object.freeze({ base: 70, max: 79 }),
      history: Object.freeze({ base: 80, max: 99 }),
      settings_modal: Object.freeze({ base: 100, max: 119 }),
      lightbox: Object.freeze({ base: 120, max: 139 }),
      confirm_dialog: Object.freeze({ base: 140, max: 149 }),
      global_toast: Object.freeze({ base: 160, max: 199 })
    })
  });

export function computeTieredOverlayZIndex(
  tier: DialogTierKey | string,
  offset = 0,
  platform: DialogPlatform | string = 'userscript'
): number {
  const plat: DialogPlatform = platform === 'simulator' ? 'simulator' : 'userscript';
  const platTiers = DIALOG_Z_INDEX_TIERS[plat];
  const spec =
    Object.prototype.hasOwnProperty.call(platTiers, tier)
      ? platTiers[tier as DialogTierKey]
      : platTiers.floating_window;
  const maxOffset = Math.max(0, spec.max - spec.base);
  const safeOffset =
    typeof offset === 'number' && Number.isFinite(offset)
      ? Math.max(0, Math.min(maxOffset, Math.floor(offset)))
      : 0;
  return spec.base + safeOffset;
}

export function getOverlayTierPriority(tier: DialogTierKey | string): number {
  switch (tier) {
    case 'confirm_dialog':
      return 6;
    case 'lightbox':
      return 5;
    case 'settings_modal':
      return 4;
    case 'history':
      return 3;
    case 'quick_menu':
      return 2;
    case 'dock':
      return 1;
    default:
      return 0;
  }
}

export type OverlayAriaKind =
  | 'confirm'
  | 'confirm_dialog'
  | 'lightbox'
  | 'settings'
  | 'settings_modal'
  | 'history'
  | 'quick_menu';

export function resolveOverlayAriaAttrs(
  kind: OverlayAriaKind | string,
  platform: DialogPlatform | string = 'userscript'
): { role: 'alertdialog' | 'dialog'; ariaModal: 'true' | 'false' } {
  const plat: DialogPlatform = platform === 'simulator' ? 'simulator' : 'userscript';
  if (kind === 'confirm' || kind === 'confirm_dialog') {
    return { role: 'alertdialog', ariaModal: 'true' };
  }
  if (kind === 'lightbox') {
    return { role: 'dialog', ariaModal: 'true' };
  }
  if (kind === 'settings' || kind === 'settings_modal') {
    return { role: 'dialog', ariaModal: plat === 'simulator' ? 'true' : 'false' };
  }
  return { role: 'dialog', ariaModal: 'false' };
}

export interface OverlayStackEntryLike {
  id?: string | null;
  tier: DialogTierKey | string;
  zIndex?: number;
  seq?: number;
  connected?: boolean;
}

export function sortOverlayStackByPriority<T extends OverlayStackEntryLike>(
  entries: ReadonlyArray<T> | null | undefined
): T[] {
  if (!Array.isArray(entries) || entries.length === 0) return [];
  const connected = entries.filter((entry) => Boolean(entry) && entry.connected !== false);
  return connected.slice().sort((a, b) => {
    const pDiff = getOverlayTierPriority(b.tier) - getOverlayTierPriority(a.tier);
    if (pDiff !== 0) return pDiff;
    const zA = typeof a.zIndex === 'number' && Number.isFinite(a.zIndex) ? a.zIndex : 0;
    const zB = typeof b.zIndex === 'number' && Number.isFinite(b.zIndex) ? b.zIndex : 0;
    if (zB !== zA) return zB - zA;
    const sA = typeof a.seq === 'number' && Number.isFinite(a.seq) ? a.seq : 0;
    const sB = typeof b.seq === 'number' && Number.isFinite(b.seq) ? b.seq : 0;
    return sB - sA;
  });
}

export function getTopmostConnectedOverlay<T extends OverlayStackEntryLike>(
  entries: ReadonlyArray<T> | null | undefined
): T | null {
  const sorted = sortOverlayStackByPriority(entries);
  return sorted.length > 0 ? sorted[0] : null;
}

export interface EscapeDismissInput {
  defaultPrevented?: boolean;
  isComposing?: boolean;
  activeTagName?: string | null;
  inInlineTurnEdit?: boolean;
  inTranscriptSearch?: boolean;
  hasTranscriptSearchQuery?: boolean;
  inRatingNote?: boolean;
  hasOpenRatingNote?: boolean;
  openPopoverKind?: 'overflow' | 'export' | 'menu' | string | null;
  openOverlays?: ReadonlyArray<OverlayStackEntryLike> | null;
  inReadabilityMode?: boolean;
  hasActiveWindow?: boolean;
}

export type EscapeDismissAction =
  | 'ignore'
  | 'close_overlay'
  | 'close_popover'
  | 'cancel_turn_edit'
  | 'clear_transcript_search'
  | 'close_rating_note'
  | 'exit_readability'
  | 'minimize_window';

export function resolveEscapeDismissTarget(state: EscapeDismissInput | null | undefined): {
  action: EscapeDismissAction;
  reason: string;
  overlayId: string | null;
  popoverKind: string | null;
} {
  if (!state || state.defaultPrevented || state.isComposing) {
    return { action: 'ignore', reason: 'composing_or_prevented', overlayId: null, popoverKind: null };
  }
  if (String(state.activeTagName || '').trim().toLowerCase() === 'select') {
    return { action: 'ignore', reason: 'native_select_open', overlayId: null, popoverKind: null };
  }
  const topOverlay = getTopmostConnectedOverlay(state.openOverlays);
  if (topOverlay && (topOverlay.tier === 'confirm_dialog' || topOverlay.tier === 'lightbox')) {
    return {
      action: 'close_overlay',
      reason: 'blocking_overlay',
      overlayId: topOverlay.id ? String(topOverlay.id) : null,
      popoverKind: null
    };
  }
  if (state.openPopoverKind) {
    return {
      action: 'close_popover',
      reason: 'open_popover',
      overlayId: null,
      popoverKind: String(state.openPopoverKind)
    };
  }
  if (state.inInlineTurnEdit) {
    return {
      action: 'cancel_turn_edit',
      reason: 'inline_turn_edit',
      overlayId: null,
      popoverKind: null
    };
  }
  if (state.inTranscriptSearch && state.hasTranscriptSearchQuery) {
    return {
      action: 'clear_transcript_search',
      reason: 'transcript_search',
      overlayId: null,
      popoverKind: null
    };
  }
  if (state.inRatingNote || state.hasOpenRatingNote) {
    return {
      action: 'close_rating_note',
      reason: 'rating_note',
      overlayId: null,
      popoverKind: null
    };
  }
  if (topOverlay) {
    return {
      action: 'close_overlay',
      reason: 'top_overlay',
      overlayId: topOverlay.id ? String(topOverlay.id) : null,
      popoverKind: null
    };
  }
  if (state.inReadabilityMode) {
    return {
      action: 'exit_readability',
      reason: 'readability_mode',
      overlayId: null,
      popoverKind: null
    };
  }
  if (state.hasActiveWindow) {
    return {
      action: 'minimize_window',
      reason: 'active_window',
      overlayId: null,
      popoverKind: null
    };
  }
  return {
    action: 'ignore',
    reason: 'nothing_open',
    overlayId: null,
    popoverKind: null
  };
}

export function resolveFocusTrapStep(options: {
  totalFocusable: number;
  activeIndex: number;
  shiftKey?: boolean;
}): { shouldTrap: boolean; targetIndex: number } {
  const total =
    typeof options?.totalFocusable === 'number' && Number.isFinite(options.totalFocusable)
      ? Math.max(0, Math.floor(options.totalFocusable))
      : 0;
  const active =
    typeof options?.activeIndex === 'number' && Number.isFinite(options.activeIndex)
      ? Math.floor(options.activeIndex)
      : -1;
  const shiftKey = Boolean(options?.shiftKey);
  if (total <= 0) {
    return { shouldTrap: true, targetIndex: -1 };
  }
  if (active < 0 || active >= total) {
    return { shouldTrap: true, targetIndex: shiftKey ? total - 1 : 0 };
  }
  if (!shiftKey && active === total - 1) {
    return { shouldTrap: true, targetIndex: 0 };
  }
  if (shiftKey && active === 0) {
    return { shouldTrap: true, targetIndex: total - 1 };
  }
  return { shouldTrap: false, targetIndex: -1 };
}

export type RenderAllAction = 'skip_closed' | 'dock_only' | 'mount_modal' | 'update_incremental';

export function resolveRenderAllAction(state: {
  closed?: boolean;
  isOpen?: boolean;
  isMaximized?: boolean;
  hasMountedDom?: boolean;
  forceRebuild?: boolean;
} | null | undefined): RenderAllAction {
  if (!state || state.closed) return 'skip_closed';
  if (!state.isOpen && !state.isMaximized) return 'dock_only';
  if (state.forceRebuild || !state.hasMountedDom) return 'mount_modal';
  return 'update_incremental';
}

export function resolvePreserveBodyScrollTop(options: {
  prevScrollTop?: number;
  resetScroll?: boolean;
  scrollToBottom?: boolean;
} | null | undefined): number | null {
  if (options?.resetScroll) return 0;
  if (options?.scrollToBottom) return null;
  const raw = options?.prevScrollTop;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
}
