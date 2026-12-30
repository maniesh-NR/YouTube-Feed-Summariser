import { Show, createEffect, on, onCleanup, type Component } from 'solid-js';
import { Portal } from 'solid-js/web';
import { X } from 'lucide-solid';
import {
  computeTieredOverlayZIndex,
  resolveFocusTrapStep,
  resolveOverlayAriaAttrs
} from '../../utils/userscript-helpers';

export interface SummaryImageLightboxProps {
  image: { src: string; caption: string } | null;
  onClose: (restoreFocus?: boolean) => void;
}

export const SummaryImageLightbox: Component<SummaryImageLightboxProps> = (props) => {
  const lightboxBoxRef = { current: null as HTMLDivElement | null };

  createEffect(
    on(
      () => props.image,
      (current) => {
        if (!current) return;
        const raf = requestAnimationFrame(() => {
          const box = lightboxBoxRef.current;
          if (!box) return;
          const closeBtn = box.querySelector('button[aria-label="Close image preview"]') as HTMLElement | null;
          try {
            (closeBtn || box).focus();
          } catch {}
        });
        const onKeyDown = (e: KeyboardEvent) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            e.stopImmediatePropagation();
            props.onClose(true);
            return;
          }
          if (e.key === 'Tab') {
            const box = lightboxBoxRef.current;
            if (!box) return;
            const focusables = Array.from(
              box.querySelectorAll<HTMLElement>(
                'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
              )
            ).filter((el) => el.isConnected && (el.offsetParent !== null || el.getClientRects().length > 0));
            if (focusables.length === 0) {
              e.preventDefault();
              box.focus();
              return;
            }
            const activeIdx = focusables.indexOf(document.activeElement as HTMLElement);
            const step = resolveFocusTrapStep({
              totalFocusable: focusables.length,
              activeIndex: activeIdx,
              shiftKey: e.shiftKey
            });
            if (step.shouldTrap) {
              e.preventDefault();
              e.stopPropagation();
              if (step.targetIndex >= 0) {
                focusables[step.targetIndex]?.focus();
              } else {
                box.focus();
              }
            }
          }
        };
        window.addEventListener('keydown', onKeyDown, true);
        onCleanup(() => {
          cancelAnimationFrame(raf);
          window.removeEventListener('keydown', onKeyDown, true);
        });
      }
    )
  );

  return (
    <Show when={props.image}>
      {(img) => {
        const lightboxAria = resolveOverlayAriaAttrs('lightbox', 'simulator');
        return (
          <Portal mount={document.body}>
            <div
              role={lightboxAria.role}
              aria-modal={lightboxAria.ariaModal}
              aria-label={`Image preview: ${img().caption}`}
              onClick={() => props.onClose(true)}
              style={{ 'z-index': computeTieredOverlayZIndex('lightbox', 0, 'simulator') }}
              class="fixed inset-0 bg-black/75 flex items-center justify-center p-4 yt-image-lightbox-scrim"
            >
              <div
                ref={(el) => {
                  lightboxBoxRef.current = el;
                }}
                tabindex={-1}
                onClick={(e) => e.stopPropagation()}
                class="w-full max-w-2xl bg-[var(--md-sys-color-surface-container-low)] border border-[var(--md-sys-color-outline-variant)] rounded-2xl overflow-hidden shadow-2xl yt-image-lightbox-box"
              >
                <div class="flex items-center justify-between gap-3 px-4 py-3 border-b border-[var(--md-sys-color-outline-variant)]">
                  <span class="text-xs font-semibold text-[var(--md-sys-color-on-surface)] truncate">
                    {img().caption}
                  </span>
                  <button
                    type="button"
                    onClick={() => props.onClose(true)}
                    aria-label="Close image preview"
                    class="p-1 rounded-full hover:bg-[var(--md-sys-color-surface-container-highest)] text-[var(--md-sys-color-on-surface-variant)] cursor-pointer"
                  >
                    <X class="w-4 h-4" />
                  </button>
                </div>
                <div class="p-4 flex items-center justify-center bg-black/30 max-h-[70vh] overflow-auto">
                  <img
                    src={img().src}
                    alt={img().caption}
                    referrerpolicy="no-referrer"
                    class="max-w-full max-h-[60vh] rounded-lg"
                  />
                </div>
              </div>
            </div>
          </Portal>
        );
      }}
    </Show>
  );
};
