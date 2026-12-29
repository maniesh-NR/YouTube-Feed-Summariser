import { createEffect, on, onCleanup } from 'solid-js';
import { resolveFocusTrapStep } from '../utils/userscript-helpers';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function getVisibleFocusableElements(container: HTMLElement | null | undefined): HTMLElement[] {
  if (!container) return [];
  return Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter((el) => {
    if (!el.isConnected) return false;
    if (el.getAttribute('aria-hidden') === 'true' || el.hidden) return false;
    if (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'hidden') return false;
    return el.offsetParent !== null || el.getClientRects().length > 0;
  });
}

export interface UseFocusTrapOptions {
  isOpen: () => boolean;
  getContainer: () => HTMLElement | null | undefined;
  initialFocus?: () => HTMLElement | null | undefined;
  shouldYield?: () => boolean;
  skipRestoreOnClose?: () => boolean;
  restoreFallback?: () => HTMLElement | null | undefined;
}

/**
 * Traps Tab/Shift+Tab focus inside a modal container while open, moves initial
 * focus safely, and restores focus back to the element that opened the modal.
 */
export function useFocusTrap(options: UseFocusTrapOptions): {
  suppressNextRestore: () => void;
} {
  let openerEl: HTMLElement | null = null;
  let suppressRestoreOnce = false;

  const suppressNextRestore = () => {
    suppressRestoreOnce = true;
  };

  let isTrapped = false;
  let focusTimer: ReturnType<typeof setTimeout> | null = null;
  let keydownHandler: ((e: KeyboardEvent) => void) | null = null;

  const detachTrap = () => {
    if (focusTimer !== null) {
      clearTimeout(focusTimer);
      focusTimer = null;
    }
    if (keydownHandler) {
      document.removeEventListener('keydown', keydownHandler, true);
      keydownHandler = null;
    }
  };

  const releaseTrap = () => {
    if (!isTrapped) return;
    isTrapped = false;
    detachTrap();

    const shouldSkip = suppressRestoreOnce || Boolean(options.skipRestoreOnClose?.());
    suppressRestoreOnce = false;
    const savedOpener = openerEl;
    openerEl = null;
    if (shouldSkip) return;

    setTimeout(() => {
      const currentActive = document.activeElement as HTMLElement | null;
      if (currentActive && currentActive !== document.body && currentActive.closest('[aria-modal="true"]')) {
        return;
      }
      const candidate =
        savedOpener && savedOpener.isConnected
          ? savedOpener
          : options.restoreFallback?.() || null;
      if (candidate && candidate.isConnected) {
        try {
          candidate.focus({ preventScroll: true });
        } catch {
          // Ignore restore focus errors
        }
      }
    }, 0);
  };

  createEffect(on(options.isOpen, (open) => {
    if (open && !isTrapped) {
      isTrapped = true;
      suppressRestoreOnce = false;
      const active = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
      openerEl = active && active !== document.body ? active : null;

      focusTimer = setTimeout(() => {
        focusTimer = null;
        const target = options.initialFocus?.();
        if (target && target.isConnected) {
          try {
            target.focus({ preventScroll: true });
          } catch {
            // Ignore focus errors in detached environments
          }
          return;
        }
        const container = options.getContainer();
        const first = getVisibleFocusableElements(container)[0];
        if (first) {
          try {
            first.focus({ preventScroll: true });
          } catch {
            // Ignore focus errors in detached environments
          }
        }
      }, 0);

      keydownHandler = (e: KeyboardEvent) => {
        if (e.key !== 'Tab') return;
        if (options.shouldYield?.()) return;
        const container = options.getContainer();
        if (!container) return;

        const focusables = getVisibleFocusableElements(container);
        if (focusables.length === 0) {
          e.preventDefault();
          container.focus();
          return;
        }

        const activeIdx = focusables.indexOf(document.activeElement as HTMLElement);
        const step = resolveFocusTrapStep({
          totalFocusable: focusables.length,
          activeIndex: activeIdx,
          shiftKey: e.shiftKey
        });
        if (!step.shouldTrap) return;

        e.preventDefault();
        e.stopPropagation();
        if (step.targetIndex >= 0 && focusables[step.targetIndex]) {
          focusables[step.targetIndex].focus();
        } else {
          container.focus();
        }
      };

      document.addEventListener('keydown', keydownHandler, true);
    } else if (!open && isTrapped) {
      releaseTrap();
    }
  }));

  onCleanup(() => {
    releaseTrap();
  });

  return { suppressNextRestore };
}
