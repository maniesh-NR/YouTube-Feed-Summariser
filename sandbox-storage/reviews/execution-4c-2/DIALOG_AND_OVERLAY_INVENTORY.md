# M-02 Dialog, Overlay, Popover & Window Inventory

Exact inventory of every dialog, modal overlay, floating utility window, and popover across `/youtube-feed-summariser.user.js` and the React Simulator (`/src/App.tsx`, `/src/components/*`).

---

## 1. Z-Index Tier Contract (Non-Overlapping Monotonic Ordering)

Defined in pure helper `DIALOG_Z_INDEX_TIERS` (`/src/utils/userscript-helpers.ts`, mirrored verbatim into `/youtube-feed-summariser.user.js`):

`FLOATING_WINDOW < DOCK < QUICK_MENU < HISTORY < SETTINGS_MODAL < IMAGE_LIGHTBOX < CONFIRM_DIALOG < GLOBAL_TOAST`

| Tier Key | Layer Classification | Userscript Range (`CSS` + `style.zIndex`) | React Simulator Range |
|---|---|---:|---:|
| `floating_window` | Non-modal floating summary window (click-through scrim) | `2147481000 .. 2147481999` | `30 .. 49` |
| `dock` | Bottom dock (`yt-dock`) | `2147482000` | `55` |
| `quick_menu` | Modeless floating utility menu (`yt-quick-menu-scrim`) | `2147482100 .. 2147482199` | `70 .. 79` |
| `history` | Modeless floating utility window (`yt-history-dialog-scrim`) | `2147482200 .. 2147482399` | `80 .. 89` |
| `settings_modal` | Settings & Control Center (`yt-settings-dialog-scrim` / `yt-key-dialog-scrim`) | `2147482400 .. 2147482599` (userscript: modeless floating; React: modal backdrop) | `100 .. 119` |
| `lightbox` | Modal image preview (`yt-image-lightbox-scrim`) | `2147482700 .. 2147482799` | `120 .. 129` |
| `confirm_dialog` | Blocking confirmation dialog (`yt-confirm-dialog-scrim`) | `2147482900 .. 2147482999` | `140 .. 149` |
| `global_toast` | Non-interactive toast notification (`yt-global-toast`) | `2147483600` | `160` |

### Pre-4C-2 Z-Index Stacking Bugs Identified
1. **Userscript Lightbox Underneath Utility Windows:** `.yt-modal-scrim` CSS fixed `z-index` at `2147483050`, while `openQuickMenuWindow` wrote `2147483065`, `openSettingsDialog` wrote `2147483064`, and `openHistoryDialog` wrote `2147483060`. Opening Quick Menu / Settings / History left them stacked *above* Image Lightbox!
2. **Userscript Floating Scrim vs Dock Collision:** `.yt-floating-scrim` and `.yt-dock` both used `2147483001`, creating DOM-order ties.
3. **React Simulator Lightbox Stacked Inside Transformed Window:** `FloatingSummaryWindow.tsx` rendered `.yt-image-lightbox-scrim` inside the floating window box (which has `transform: scale(1.015)` on desktop focus), trapping `z-50` inside the window's stacking context instead of layering above the dock, sibling windows, and utility dialogs.
4. **React Simulator Shared `topZCounterRef` Mixing Floating Windows & Overlays:** Clicking/focusing a floating summary window incremented the exact same counter used by `historyZIndex`, `quickMenuZIndex`, and `settingsZIndex`, allowing a floating summary window (`> 88`) to overlap `History` (`65`), `QuickMenu` (`70`), or `Settings` (`85`).

---

## 2. Complete Surface Inventory

| Surface | Type | Userscript Selector / Creator | React Component | Pre-4C-2 Defects | 4C-2 Contract |
|---|---|---|---|---|---|
| **Summary Floating Window** | Persistent multi-instance floating window | `.yt-window-box` (`SummaryWindow`) | `FloatingSummaryWindow.tsx` | Full rebuild on `renderAll()`; popover leak/Escape miss | Tier `floating_window`; incremental updates; inline Escape closes popovers / turn edit / transcript search before window minimize |
| **Header Overflow / Export Popovers** | Transient anchored menu | `.yt-win-overflow-menu`, `.yt-export-menu` | `headerOverflowOpen`, `exportMenuOpen` | Untracked 30ms click listener timeout; not dismissed on Escape; mutually overlapping | Tracked cleanup + `Escape` dismisses popover first without minimizing parent window |
| **Quick Menu** | Modeless floating utility dialog | `.yt-quick-menu-scrim` (`openQuickMenuWindow`) | `QuickMenuWindow.tsx` | Missing `role="dialog"` / `aria-modal="false"` in userscript; no opener focus restore; higher z-index than Lightbox/Settings | `role="dialog" aria-modal="false"`; unified stack registration; canonical `_ytaisClose`; focus initial action & restore opener with fallback on close |
| **History Dialog** | Modeless floating utility dialog | `.yt-history-dialog-scrim` (`openHistoryDialog`) | `HistoryDock.tsx` | Missing `role="dialog"` / `aria-modal="false"` in userscript; fixed hardcoded Escape priority below QuickMenu even if History opened later; no opener focus restore | `role="dialog" aria-modal="false"`; stack-aware Escape; canonical `_ytaisClose`; initial focus (`searchInput` / close); opener focus restore with fallback |
| **Settings & Control Center** | Utility dialog (modeless click-through scrim in userscript; modal backdrop in React) | `.yt-settings-dialog-scrim.yt-key-dialog-scrim` (`openSettingsDialog`) | `SettingsModal.tsx` | Userscript lacked `role`/`aria-modal="false"`/focus restore; re-open & Reset All bypassed canonical close cleanup; React `SettingsModal` lacked Tab focus trap & opener focus restore | Userscript: `role="dialog" aria-modal="false"`, stack-aware Escape, canonical `_ytaisClose`, focus restore. React: `role="dialog" aria-modal="true"`, Tab/Shift+Tab focus trap, opener focus restore with fallback |
| **Image Lightbox** | Blocking modal dialog | `.yt-image-lightbox-scrim` (`openImageLightbox`) | Portaled Lightbox in `FloatingSummaryWindow.tsx` | Userscript lacked Tab focus trap, fell back safely on detached opener only poorly, and sat below utility windows; React trapped inside window stacking context and lacked Tab trap/opener restore | Portal/scrim at `lightbox` tier, `role="dialog" aria-modal="true"`, Tab/Shift+Tab trap, Escape closes cleanly, opener focus restore with detached fallback |
| **Confirm Dialog** | Blocking alert dialog | `.yt-confirm-dialog-scrim` (`showShadowConfirmDialog`) | Confirm overlay in `App.tsx` | Tab trap hardcoded only 2 buttons and didn't fallback cleanly if `triggerEl` detached | `role="alertdialog" aria-modal="true"`, reusable Tab trap (`resolveFocusTrapStep`), `confirm` tier, stack-registered `_ytaisClose`, opener focus restore with fallback |
