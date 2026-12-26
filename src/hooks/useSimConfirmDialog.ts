import { createEffect, createSignal, on, onCleanup } from 'solid-js';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
  onConfirm: () => void;
}

export interface UseSimConfirmDialogParams {
  resolveFocusTrapStep: (args: {
    totalFocusable: number;
    activeIndex: number;
    shiftKey: boolean;
  }) => { shouldTrap: boolean; targetIndex: number };
}

export function useSimConfirmDialog(params: UseSimConfirmDialogParams) {
  const [confirmDialog, setConfirmDialog] = createSignal<ConfirmDialogState | null>(null);
  const confirmTriggerElRef: { current: HTMLElement | null } = { current: null };
  const confirmCancelBtnRef: { current: HTMLButtonElement | null } = { current: null };
  const confirmAcceptBtnRef: { current: HTMLButtonElement | null } = { current: null };
  const confirmSettledRef: { current: boolean } = { current: false };

  const closeConfirmDialog = (confirmed = false) => {
    if (!confirmDialog() || confirmSettledRef.current) return;
    confirmSettledRef.current = true;
    const activeDialog = confirmDialog();
    if (!activeDialog) return;
    const triggerEl = confirmTriggerElRef.current;
    setConfirmDialog(null);
    if (confirmed) {
      activeDialog.onConfirm();
    } else if (triggerEl && triggerEl.isConnected) {
      requestAnimationFrame(() => {
        try {
          triggerEl.focus();
        } catch {}
      });
    }
  };

  createEffect(
    on(
      () => [confirmDialog()],
      () => {
        if (!confirmDialog()) return;
        confirmSettledRef.current = false;
        const raf = requestAnimationFrame(() => {
          try {
            confirmCancelBtnRef.current?.focus();
          } catch {}
        });
        const onConfirmKeyDown = (e: KeyboardEvent) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            closeConfirmDialog(false);
            return;
          }
          if (e.key === 'Tab') {
            const cancelEl = confirmCancelBtnRef.current;
            const acceptEl = confirmAcceptBtnRef.current;
            if (!cancelEl || !acceptEl) return;
            const activeIndex =
              document.activeElement === cancelEl ? 0 : document.activeElement === acceptEl ? 1 : -1;
            const step = params.resolveFocusTrapStep({
              totalFocusable: 2,
              activeIndex,
              shiftKey: e.shiftKey
            });
            if (step.shouldTrap) {
              e.preventDefault();
              if (step.targetIndex >= 0) {
                (step.targetIndex === 0 ? cancelEl : acceptEl).focus();
              }
            }
          }
        };
        window.addEventListener('keydown', onConfirmKeyDown, true);
        onCleanup(() => {
          cancelAnimationFrame(raf);
          window.removeEventListener('keydown', onConfirmKeyDown, true);
        });
      }
    )
  );

  return {
    confirmDialog,
    setConfirmDialog,
    confirmTriggerElRef,
    confirmCancelBtnRef,
    confirmAcceptBtnRef,
    closeConfirmDialog
  };
}
