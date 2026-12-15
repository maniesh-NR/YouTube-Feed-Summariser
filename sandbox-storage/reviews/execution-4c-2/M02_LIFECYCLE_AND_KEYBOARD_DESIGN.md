# M-02 Dialog Lifecycle, Escape/Keyboard Arbitration & Accessibility Design

## 1. Canonical Ownership & Lifecycle Contract

Every dialog/overlay in `/youtube-feed-summariser.user.js` registers into a single active stack (`activeOverlayStack`) using `registerOverlayDialog(...)` and removes itself idempotently inside `unregisterOverlayDialog(...)`.

### Lifecycle Invariants
1. **Single Canonical Close Path (`scrim._ytaisClose`):**
   - Idempotent (`let closed = false; if (closed) return; closed = true;`).
   - Closes child confirm dialog if closing parent (`confirm` only owned when triggered from inside `settings`/`history`, or explicitly canceled cleanly).
   - Cleans up drag/resize listeners, Tab focus-trap listeners, and registered stack entry.
   - Removes DOM node cleanly (`scrim.remove()`).
   - Restores focus unless `{ skipRestoreFocus: true }` is passed (used only when immediately replacing an instance on re-open/reset or handing off directly to another dialog).
2. **Stale / External `.remove()` Resilience:**
   - Existing unit/E2E cleanup helpers occasionally call `.remove()` directly on scrims.
   - `getActiveOverlayStack()` filters out any entry where `!entry.scrimEl || !entry.scrimEl.isConnected` and automatically purges stale entries so removed dialogs never hijack `Escape`.
3. **Opener Focus Restoration with Detached Fallback:**
   - Capture opener via `getDeepActiveElement()` (`shadowRoot?.activeElement || document.activeElement`) when opening, or explicit `options.triggerEl`.
   - On close, check `openerEl?.isConnected && typeof openerEl.focus === 'function'`.
   - If opener is detached (`!isConnected`), walk ordered fallback targets:
     1. Topmost still-open underlying dialog's focus target (`.yt-win-close-btn` / heading / search input),
     2. Active focused summary window's `.yt-composer-textarea` or `.yt-win-close-btn`,
     3. Bottom-right `.yt-dock` focusable control or `.yt-topbar-launcher-btn`.

---

## 2. Dynamic Escape & Keyboard Arbitration (`resolveEscapeDismissTarget`)

Implemented as a pure shared decision function in `/src/utils/userscript-helpers.ts` and mirrored verbatim into `/youtube-feed-summariser.user.js`, called by **both** `setupKeyboardListeners()` (userscript capture phase) and `App.tsx` `handleKeyDown` (React simulator):

### Guard Conditions (Do NOT Dismiss Underlying Window/Overlay)
1. **Trust Check (userscript):** `if (!e.isTrusted && !window.__yt_test_allow_untrusted_events) return;` (preserves Check 69/71 Playwright harness compatibility).
2. **`defaultPrevented` or `isComposing`:** Respect `if (e.defaultPrevented || e.isComposing) return;`.
3. **Native `<select>` Control:** If Escape originates from an HTML `<select>` element, allow native browser popup dismissal without closing the dialog/window.
4. **Inline Escape Owners (Inside Summary Window):**
   - `.yt-turn-edit-input` (inline follow-up question editor): Escape cancels inline edit, restores focus to the turn's `.yt-turn-edit-btn` (or turn row), and calls `e.preventDefault(); e.stopImmediatePropagation();` — does **not** minimize the window.
   - `.yt-transcript-search-input` with non-empty query: Escape clears the search query while keeping focus inside the search box, calling `e.preventDefault(); e.stopImmediatePropagation();` — does **not** minimize the window.
   - Open Rating Note editor (`openRatingNoteKey` in React): Escape closes the inline note input without minimizing the window.
   - Open window popovers (`.yt-win-overflow-menu`, `.yt-export-menu`): Escape dismisses the popover first without closing any dialog or minimizing the window.

### Overlay Priority Arbitration (After Inline Checks)
When Escape proceeds to overlay/window dismissal:
1. Active open overlays sorted by **tier priority + recency/zIndex descending** (`confirm_dialog` > `lightbox` > dynamic highest z-index among open `[settings_modal, history, quick_menu]`):
   - Always dispatches `_ytaisClose()` on the topmost connected overlay ONLY (one surface per keypress) with `e.preventDefault(); e.stopImmediatePropagation();`.
2. If no overlay and no popover remain open, and an active `maximizedWindow` / focused floating window exists, minimize that top-most window (`e.preventDefault(); e.stopImmediatePropagation();`).
   - Readability Mode in React Simulator: pressing Escape exits Readability Mode or closes open lightbox first cleanly if open, else minimizes.

---

## 3. Accessibility & Focus Management Matrix

| Surface | ARIA Role & Modal Semantics | Initial Focus on Open | Tab Focus Trap | Opener Restore on Close |
|---|---|---|---|---|
| **Userscript Confirm** | `role="alertdialog"` + `aria-modal="true"` + `aria-labelledby` + `aria-describedby` | `.yt-confirm-cancel-btn` | Yes (`resolveFocusTrapStep` across all focusable children in `box`) | `afterConfirmFocusEl` / `triggerEl` + detached fallback |
| **Userscript Lightbox** | `role="dialog"` + `aria-modal="true"` + `aria-label` | `.yt-image-lightbox-close-btn` | Yes (`resolveFocusTrapStep` inside `box`) | `triggerEl` + detached fallback |
| **Userscript Settings / History / Quick Menu** | `role="dialog"` + `aria-modal="false"` (floating non-blocking scrim matching click-through behavior) + `aria-label` | History: `.yt-history-search-input`; QuickMenu: `.yt-quick-open-history-btn`; Settings: close/first tab | Modeless (natural Tab order remains reachable, click/focus raises within tier) | `openerEl` + detached fallback (`.yt-topbar-launcher-btn` / active window / dock) |
| **React Confirm** | `role="alertdialog"` + `aria-modal="true"` | `confirmCancelBtnRef` | Yes (uses `resolveFocusTrapStep`) | `confirmTriggerElRef` + detached fallback |
| **React Lightbox** (Portaled) | `role="dialog"` + `aria-modal="true"` | Close button | Yes (uses `resolveFocusTrapStep`) | Trigger thumbnail/button + detached fallback |
| **React SettingsModal** | `role="dialog"` + `aria-modal="true"` (blocking backdrop scrim) | Close button / active tab | Yes (uses `resolveFocusTrapStep` on `box`) | Opener + detached fallback |
| **React HistoryDock & QuickMenu** | `role="dialog"` + `aria-modal="false"` | Search input / primary item | Modeless | Opener + detached fallback on Escape / Close button |
