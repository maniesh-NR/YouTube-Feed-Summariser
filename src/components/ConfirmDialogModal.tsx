import { Show } from 'solid-js';
import { computeTieredOverlayZIndex } from '../utils/userscript-helpers';

export interface ConfirmDialogState {
  title: string;
  message: string;
  confirmLabel: string;
  cancelLabel: string;
  danger?: boolean;
}

export interface MutableRefBox<T> {
  current: T;
}

interface ConfirmDialogModalProps {
  dialog: ConfirmDialogState | null;
  cancelBtnRef: MutableRefBox<HTMLButtonElement | null>;
  acceptBtnRef: MutableRefBox<HTMLButtonElement | null>;
  onResolve: (accepted: boolean) => void;
}

export function ConfirmDialogModal(props: ConfirmDialogModalProps) {
  return (
    <Show when={props.dialog}>
      {(dialog) => (
        <div
          class="fixed inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-4 yt-confirm-dialog-scrim"
          style={{ 'z-index': computeTieredOverlayZIndex('confirm_dialog', 0, 'simulator') }}
          data-testid="sim-confirm-dialog-scrim"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="sim-confirm-dialog-title"
          aria-describedby="sim-confirm-dialog-desc"
          onClick={(e) => {
            if (e.target === e.currentTarget) props.onResolve(false);
          }}
        >
          <div
            class="w-full max-w-md rounded-2xl border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-low)] text-[var(--md-sys-color-on-surface)] shadow-2xl p-5 space-y-3 yt-confirm-dialog-box"
            onClick={(e) => e.stopPropagation()}
          >
            <h3
              id="sim-confirm-dialog-title"
              class="text-base font-semibold text-[var(--md-sys-color-on-surface)] yt-confirm-dialog-title"
            >
              {dialog().title}
            </h3>
            <p
              id="sim-confirm-dialog-desc"
              class="text-xs leading-relaxed text-[var(--md-sys-color-on-surface-variant)] yt-confirm-dialog-message"
            >
              {dialog().message}
            </p>
            <div class="pt-2 flex items-center justify-end gap-2.5 yt-confirm-dialog-actions">
              <button
                ref={(el) => {
                  props.cancelBtnRef.current = el;
                }}
                type="button"
                onClick={() => props.onResolve(false)}
                class="px-4 py-1.5 rounded-full border border-[var(--md-sys-color-outline-variant)] bg-[var(--md-sys-color-surface-container-highest)] text-xs font-medium text-[var(--md-sys-color-on-surface)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-confirm-cancel-btn"
              >
                {dialog().cancelLabel}
              </button>
              <button
                ref={(el) => {
                  props.acceptBtnRef.current = el;
                }}
                type="button"
                onClick={() => props.onResolve(true)}
                class={`px-4 py-1.5 rounded-full text-xs font-semibold focus-visible:outline-2 focus-visible:outline-[var(--md-sys-color-primary)] cursor-pointer yt-confirm-accept-btn ${
                  dialog().danger
                    ? 'bg-[var(--md-sys-color-error-container)] text-[var(--md-sys-color-on-error-container)] border border-[var(--md-sys-color-error)]/40 hover:opacity-90 yt-confirm-danger-btn'
                    : 'bg-[var(--md-sys-color-primary)] text-[var(--md-sys-color-on-primary)] hover:opacity-90'
                }`}
              >
                {dialog().confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </Show>
  );
}
