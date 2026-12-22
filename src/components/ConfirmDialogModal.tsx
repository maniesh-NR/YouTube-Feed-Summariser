import React from 'react';
import { computeTieredOverlayZIndex } from '../utils/userscript-helpers';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
}

interface ConfirmDialogModalProps {
  dialog: ConfirmDialogState | null;
  cancelBtnRef: React.RefObject<HTMLButtonElement | null>;
  acceptBtnRef: React.RefObject<HTMLButtonElement | null>;
  onResolve: (accepted: boolean) => void;
}

export const ConfirmDialogModal: React.FC<ConfirmDialogModalProps> = ({
  dialog,
  cancelBtnRef,
  acceptBtnRef,
  onResolve
}) => {
  if (!dialog) return null;

  return (
    <div
      className="fixed inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 yt-confirm-dialog-scrim"
      style={{ zIndex: computeTieredOverlayZIndex('confirm_dialog', 0, 'simulator') }}
      data-testid="sim-confirm-dialog-scrim"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="sim-confirm-dialog-title"
      aria-describedby="sim-confirm-dialog-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onResolve(false);
      }}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] shadow-2xl p-5 space-y-3 yt-confirm-dialog-box"
        onClick={(e) => e.stopPropagation()}
      >
        <h3
          id="sim-confirm-dialog-title"
          className="text-base font-semibold text-[var(--md-sys-color-on-surface)] yt-confirm-dialog-title"
        >
          {dialog.title}
        </h3>
        <p
          id="sim-confirm-dialog-desc"
          className="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)] yt-confirm-dialog-message"
        >
          {dialog.message}
        </p>
        <div className="pt-2 flex items-center justify-end gap-2.5 yt-confirm-dialog-actions">
          <button
            ref={cancelBtnRef}
            type="button"
            onClick={() => onResolve(false)}
            className="px-4 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-highest)] text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-confirm-cancel-btn"
          >
            {dialog.cancelLabel}
          </button>
          <button
            ref={acceptBtnRef}
            type="button"
            onClick={() => onResolve(true)}
            className={`px-4 py-1.5 rounded-full text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-confirm-accept-btn ${
              dialog.danger
                ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/40 hover:opacity-90 yt-confirm-danger-btn'
                : 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90'
            }`}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
