# Ready-to-Paste OpenCode Prompt — Close CI & Execute 4D-3B Host Compatibility

Copy everything in the block below into OpenCode on your Windows laptop:

```text
# EXECUTION 4D-3A-R4 CI CLOSURE & EXECUTION 4D-3B HOST COMPATIBILITY CAMPAIGN

Act as a Principal Release Engineer, Windows Host QA Lead, Application Security Engineer, and Independent Software Quality Assurance Lead on my Windows laptop via OpenCode.

Repository: https://github.com/maniesh-NR/YouTube-Feed-Summariser
Target Integration Branch: main
Application Version: 2.12.0 — STRICTLY LOCKED
Current Execution: execution-4d-3a-r4-definitive-publication-and-ci-closure
Next Execution (Part B): execution-4d-3b-host-compatibility

Read the governance files and `sandbox-storage/reviews/execution-4d-3a-r4/EXECUTION_4D_3A_R4_FINAL_REPORT.md` first. Do NOT claim any check passed without fresh command output on this Windows machine. Never print credentials, tokens, API keys, cookies, or personal browser profile contents.

---
## PART A — UNTRACK PROHIBITED ARCHIVE, PUSH CANDIDATE BRANCH & CLOSE REMOTE CI

1. **Reconcile with Remote main (HEAD: 64570a9343358d5eca89499d24ed471aa808d00f):**
   - Ensure local clone is up to date:
     ```powershell
     git checkout main
     git pull origin main
     ```
   - Confirm current remote CI run 50058409228 failed at Step 6 because `sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz` remained tracked in git.

2. **Create Candidate Branch & Untrack Prohibited Archive:**
   - Create candidate branch:
     ```powershell
     git checkout -b fix/4d-3a-r3-publication-hygiene-closure
     ```
   - Untrack the prohibited backup archive:
     ```powershell
     git rm --cached -- sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz
     ```
   - Overlay the new 4D-3A-R4 governance deliverables from the AI Studio export (`sandbox-storage/reviews/execution-4d-3a-r4/` and updated `sandbox-storage/memory/execution-manifest.json`).

3. **Verify Local Hygiene & Release Integrity:**
   - Run verification in PowerShell:
     ```powershell
     bun install --frozen-lockfile
     npm run verify:integrity
     npm run verify:publication-tree
     ```
   - Both commands must exit with code 0. Confirm `git ls-files | Select-String "\.tar\.gz"` returns nothing.
   - Verify candidate digest matches: `sourceManifestDigest` must be `fa5aeb11dc2592041821b8154fbda01e5b19da1ffcb81edddd87aadf24a5a6ad` (196 files).

4. **Commit, Push & Open Draft PR:**
   - Commit candidate:
     ```powershell
     git commit -m "fix(release): untrack prohibited historical backup archive"
     git push -u origin fix/4d-3a-r3-publication-hygiene-closure
     ```
   - Open Draft Pull Request targeting main:
     ```powershell
     gh pr create --draft --base main `
       --title "fix(release): untrack prohibited historical backup archive (4D-3A-R4)" `
       --body "Untracks snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz from Git index to resolve CI failure 50058409228 at Step 6, completes 4D-3A-R4 reconciliation, and preserves version 2.12.0 locked."
     ```
   - Monitor GitHub Actions on the Draft PR until the complete workflow passes (`conclusion: success`).
   - Record PR URL, branch SHA, tested commit SHA, and green Actions run URL.

---
## PART B — EXECUTION 4D-3B: FULL WINDOWS HOST BROWSER & USERSCRIPT COMPATIBILITY CAMPAIGN

Once Part A remote CI is green:

1. **Run Isolated Browser Passes via `scripts/run-host-compat.ps1`:**
   - Dry-run:
     ```powershell
     .\scripts\run-host-compat.ps1 -Browser none -DryRun
     ```
   - Chrome pass (isolated temp profile via mkdtempSync, zero personal cookies):
     ```powershell
     .\scripts\run-host-compat.ps1 -Browser chrome -ProbeGemini -Interactive
     ```
   - Edge & Firefox passes:
     ```powershell
     .\scripts\run-host-compat.ps1 -Browser edge -Interactive
     .\scripts\run-host-compat.ps1 -Browser firefox -Interactive
     ```

2. **Exercise All Matrix Cases (`C-01` through `C-19`):**
   - Tampermonkey/Violentmonkey `@connect` allowlist, Esc/Close abort cancellation (`H-04`), page-context test isolation.
   - Live YouTube Watch seek `[MM:SS]`, Home -> Watch -> Shorts -> Watch SPA transitions, fullscreen auto-hide, multi-tab sync, `DeArrow` coexistence, AI synthetic media label, zero Trusted Types / CSP violations.
   - Transcript search term text highlighting: active term highlighting with `<mark class="yt-transcript-highlight">`, Enter/Shift+Enter navigation, match counter, smooth centering.
   - Live Gemini REST, WebSocket, model discovery, Commons lookup, speech synthesis, mic capture, and one-click `Copy Markdown Bundle` across Floating Summary and Readability modal.

3. **Report Matrix Results:**
   - Save results to `sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json`.
   - Report pass/fail counts honestly (maintaining `releaseApproved: false` until final independent review and owner merge decision).
```
