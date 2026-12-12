# Execution 4B / 4B-R2 Spec — `M-01` Non-Blocking In-Shadow & React Cache-Clear Confirmation Dialog

- **Finding:** `M-01` (Medium)
- **Status:** **IMPLEMENTED & LOCALLY VERIFIED (Execution 4B-R2)** — Publication pending AI Studio GitHub push; implemented across both Userscript and Simulator History/Settings clear flows.

---

## 1. Problem Inventory

- **Userscript (`youtube-feed-summariser.user.js:24222`):**
  Clicking `"Clear All History"` in the History dialog footer invokes synchronous native `if (confirm('Clear all cached summaries? (Open windows will remain)')) { clearAllCache(); updateDockHistoryTab(); renderList(); }`.
  - Also check `:23533` in Settings (`Clear All Saved History` button `.yt-settings-clear-history-btn`), which currently invokes `clearAllCache()` immediately without confirmation (should be aligned or confirmed consistently if desired; verify `test_menu_and_ui.js` expectations first!).
- **Secondary native prompt note (`youtube-feed-summariser.user.js:15505`):** Uses native `prompt()` for manual custom Gemini model ID entry — out of `M-01` scope (`confirm()` cache-clear), logged for future 4C/4D UI polish.
- **React Simulator (`SettingsModal.tsx:2122`, `HistoryDock.tsx:316`, `App.tsx:4144`):** Already executes cache clearing without `window.confirm()`, meaning only the userscript violates non-blocking UI consistency.

---

## 2. Target Design for Userscript Confirmation Modal

1. **Modal Shell & Styling (Shadow DOM Native, Material You Theme Aware):**
   - Reusable helper `showShadowConfirmDialog({ title, message, confirmLabel, cancelLabel, danger = true, triggerEl })` returning a `Promise<boolean>` (or callback-driven with single-resolve guard).
   - Renders inside `modalsContainer` with `.yt-confirm-dialog-scrim` (`z-index` higher than `.yt-history-dialog-scrim` / `.yt-settings-dialog-scrim`) and `.yt-confirm-dialog-box`.
   - Attributes: `role="alertdialog"`, `aria-modal="true"`, `aria-labelledby`, `aria-describedby`.
   - Visible body text explicitly preserves the cache semantics notice:
     `"Clear all cached summaries? Open windows will remain."`

2. **Keyboard & Focus Accessibility (`setupKeyboardListeners` at `:32097-32131`):**
   - Update `setupKeyboardListeners` Priority Order so `.yt-confirm-dialog-scrim` sits at the **very top** of the Escape chain:
     1. `.yt-confirm-dialog-scrim` -> cancels/resolves `false` cleanly (does NOT close parent `.yt-history-dialog-scrim` underneath!)
     2. `.yt-key-dialog-scrim`
     3. `.yt-quick-menu-scrim`
     4. `.yt-history-dialog-scrim`
     5. `maximizedWindow`
   - Move focus into the Cancel button by default (preventing accidental Enter double-confirm on destructive actions), handle `Tab`/`Shift+Tab` focus trapping inside the 2-button dialog, and restore focus to `triggerEl` (`.yt-history-footer .yt-del-btn`) on Cancel/Escape or to the History search/close control after Confirm.
   - Attach `_ytaisClose` handler on `.yt-confirm-dialog-scrim` matching existing `.yt-quick-menu-scrim` / `.yt-history-dialog-scrim` patterns.

3. **Non-Blocking Runtime Guarantees:**
   - Zero calls to `window.confirm` anywhere in production code paths.
   - Open `activeWindows`, active Web Speech TTS (`window.speechSynthesis`), and podcast `<audio>` timers continue uninterrupted while the dialog is open and after confirming.
   - Guard against double-invocation / double-confirm (`let settled = false`).
