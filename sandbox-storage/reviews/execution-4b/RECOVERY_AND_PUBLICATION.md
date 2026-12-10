# Execution 4B Recovery & Publication Guide

## Why Execution 4B Stopped at Preflight

Remote `main` on `maniesh-NR/YouTube-Feed-Summariser` is still at Execution 3E commit `96d7d9d656e093f5e921202d89164b4861def19a` (`CI Run #48043809781` `success`). Execution 4A-R2 audit records, the retained header TTS progress bar & minimize background audio features, and now Execution 4B's non-destructive preflight/design records reside in `/app/applet` only. Per Section 2, remediation of `H-01`, `H-02`, `M-01`, and `WC-OBS-01` must not begin against an unpublished baseline.

---

## Required Steps Before Resuming Execution 4B Implementation

1. **Publish Workspace via AI Studio GitHub Integration:**
   - Open AI Studio's built-in GitHub integration panel.
   - Commit and push the current verified workspace to `maniesh-NR/YouTube-Feed-Summariser` (`main`).
   - Suggested commit summary:
     `feat: add translated TTS progress bar, minimize audio setting, and execution-4a/4b-preflight governance records`
2. **Wait for Remote GitHub Actions CI Verification:**
   - Confirm CI workflow succeeds on the newly pushed commit SHA on `main`.
3. **Resume Execution 4B Implementation Cleanly:**
   - Verify remote `main` HEAD matches the new published commit and CI is `success`.
   - Implement approved design specs in order:
     - **Step 1 (`H-01`):** `src/utils/userscript-helpers.ts`, `youtube-feed-summariser.user.js`, `FloatingSummaryWindow.tsx`, `HistoryDock.tsx`, `ReadabilityModal.tsx`
     - **Step 2 (`H-02`):** `CONFIG.debug = false`, log sanitization, `window.__yt_summariser_test` / `harness.js` lockdown
     - **Step 3 (`M-01`):** Accessible non-blocking in-shadow cache-clear confirmation dialog
     - **Step 4 (`WC-OBS-01` + 4B tests):** `userscript-helpers.test.ts`, `test_simulator_ui.js`, `test_menu_and_ui.js`
   - Run full syntax + `unit` + `tsc` + `vite build` + `run_all_tests.js` + `npm run harness:gate -- --execution=execution-4b-security-and-production-hardening` and create the post-remediation backup checkpoint.
