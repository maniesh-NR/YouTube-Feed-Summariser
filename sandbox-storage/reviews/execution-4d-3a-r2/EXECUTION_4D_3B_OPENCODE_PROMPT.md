# Ready-to-Paste OpenCode Prompt — Complete `4D-3A-R2` Remote Closure + Full `Execution 4D-3B` Host Compatibility Campaign

Copy everything inside the fenced block below into OpenCode on your Windows laptop:

```text
# EXECUTION 4D-3A-R2 WINDOWS CLOSURE & EXECUTION 4D-3B HOST COMPATIBILITY CAMPAIGN

Act as a Principal Release Engineer, Windows Host QA Lead, Application Security Engineer, and Independent Software Quality Assurance Lead on my Windows laptop via OpenCode.

Repository: https://github.com/maniesh-NR/YouTube-Feed-Summariser
Target Integration Branch: main
Application Version: 2.12.0 — STRICTLY LOCKED
Previous Sandbox Preparation Execution: execution-4d-3a-r2-recovery-security-and-ci-closure
New Execution ID (for Part B): execution-4d-3b-host-compatibility

Read the governance files and `sandbox-storage/reviews/execution-4d-3a-r2/EXECUTION_4D_3A_R2_FINAL_REPORT.md` first. Do NOT claim any check passed without fresh command output on this Windows machine. Never print credentials, tokens, API keys, cookies, or personal browser profile contents.

---
## PART A — COMPLETE `4D-3A-R2` WINDOWS PREFLIGHT, OFF-BOX RECOVERY & REMOTE CI CLOSURE (MUST FINISH FIRST)

1. **Mandatory Windows Host Preflight:**
   - Record OS version/architecture, local NTFS drive free space, RAM/virtual memory, `git --version`, Git Credential Manager status, `gh --version` + auth status (without printing tokens), `node -v`, `bun -v` (confirm `1.4.5`), and PowerShell `$PSVersionTable.PSVersion`.
   - Maintain 4 strictly separate directories outside personal browser profiles:
     1) Clean Git checkout (`YFS-checkout`)
     2) Restricted private recovery folder outside the checkout (`YFS-private-recovery`)
     3) Sanitized publication staging folder
     4) Diagnostic/verification logs folder

2. **Verify Off-Box Private Recovery & Scan Local Owner `Downloads/` (Optional Offline Missing Items):**
   - Copy `sandbox-storage/quarantine/recovered-history/` (`repo-history-pre-cleanup.bundle` 426,039,661 B, 25 backups, 10 attachments, `RECOVERY_SHA256SUMS.txt`, `4d-3a-r2-candidate-changes.patch`) and `sandbox-storage/backups/snap-20261217-*-prompt-end-4d-3a-r2.tar.gz` into `YFS-private-recovery`.
   - Verify all 36 SHA-256 hashes from `RECOVERY_SHA256SUMS.txt` at destination.
   - Read-only check `%USERPROFILE%\Downloads` for the 5 missing post-reset archives (`snap-20261215-162632-pre-4d-1`, `snap-20261215-165503-prompt-end-4d-1`, `snap-20261216-125257-pre-4d-2`, `snap-20261216-133413-prompt-end`, `snap-20261216-135044-prompt-end-4d-2`) or 2 prompt attachments (`Paste_December_15__2026_-_10_53PM_7a7e043f`, `Paste_December_16__2026_-_7_20PM_288ba462`); hash and quarantine any found, or keep recorded as `UNAVAILABLE` if absent.

3. **Apply `4D-3A-R2` Candidate on Clean Branch & Obtain Passing Remote CI:**
   - Clone/fetch `https://github.com/maniesh-NR/YouTube-Feed-Summariser` (`origin/main` baseline `f814b162...` or newer; if newer, reconcile before overlaying).
   - Create branch `fix/4d-3a-r2-publication-and-dependency-security`.
   - Untrack prohibited archive:
     `git rm --cached --ignore-unmatch sandbox-storage/backups/snap-20261115-084630-prompt-end-autotitle-dearrow.tar.gz`
   - Overlay sanitized `4D-3A-R2` candidate files / apply `4d-3a-r2-candidate-changes.patch` and confirm `git status` shows zero `.tar.gz`, zero `quarantine/`, zero `public/assets/aistudio/`, and zero `.aistudio/`.
   - Run full Windows verification before pushing:
     - `bun install --frozen-lockfile`
     - `bun audit --json` (confirm `0` advisories)
     - `npm run verify:integrity`
     - `npm run verify:publication-tree` (must exit `0` in `git-tracked` mode)
     - `npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json` (confirm green unit + 5/5 Playwright E2E suites)
   - Stage, commit (preserving version `2.12.0`), push `fix/4d-3a-r2-publication-and-dependency-security`, and open a **Draft PR** targeting `main`.
   - Monitor GitHub Actions on the Draft PR until the complete workflow (`Integrity, Lint, Build, Unit & Playwright E2E`) passes (`conclusion: success`) and record the green run URL, commit SHA, `sourceManifestDigest`, and `bun.lock` SHA-256 (`d1f4a07...`).
   - Stop after Part A if I only want remote CI closure, OR continue immediately to Part B if remote CI is green and `4D-3C` key hygiene is confirmed.

4. **Pause Point for `4D-3C` Owner Decision:**
   - Present `sandbox-storage/reviews/execution-4d-3a-r2/HISTORICAL_PRIVACY_DECISION.md` (`Paste_October_29` Data API v3 query key check/rotation + Option A `git-filter-repo` vs Option B fresh public repo). Do NOT rewrite public Git history or merge PRs without my explicit confirmation.

---
## PART B — EXECUTION `4D-3B`: FULL WINDOWS HOST BROWSER & USERSCRIPT COMPATIBILITY CAMPAIGN

Once Part A remote CI is green (do NOT release or bump `2.12.0`):

1. **Automated & Assisted Isolated Profile Verification (`scripts/run-host-compat.ps1`):**
   - Run dry-run preflight: `.\scripts\run-host-compat.ps1 -Browser none -DryRun`
   - Run isolated Chrome pass (temporary profile via `mkdtempSync`, zero personal cookies/history):
     `.\scripts\run-host-compat.ps1 -Browser chrome -ProbeGemini -Interactive`
   - Run isolated Edge & Firefox passes:
     `.\scripts\run-host-compat.ps1 -Browser edge -Interactive`
     `.\scripts\run-host-compat.ps1 -Browser firefox -Interactive`

2. **Execute All Host Matrix Cases (`C-01` through `C-19`):**
   - **`C-01..C-05`:** Tampermonkey + Violentmonkey `@connect` allowlists (`generativelanguage.googleapis.com`, `commons.wikimedia.org`), Esc/Close `GM_xmlhttpRequest.abort()` cancellation (`H-04`), and page-context rejection of test harness hooks.
   - **`C-07..C-11`, `C-19`:** Live YouTube Watch seek `[MM:SS]`, Home -> Watch -> Shorts -> Watch SPA navigation, fullscreen auto-hide, multi-tab `GM_addValueChangeListener` sync, `pod:` -> `pod_legacy_` migration, live `DeArrow` title compatibility, `"ⓘ AI: synthetic media"` label, and `0` Trusted Types / CSP console violations.
   - **`C-12..C-18`:** Live Gemini summarize/translate/fact-check, Live Q&A WebSocket + abrupt close, model probe, Commons public lookup, OS TTS Pause/Resume/Minimize, SpeechRecognition mic, and **one-click `Copy Markdown Bundle`** (`C-18`) across Floating Summary Export Menu (`.yt-export-copy-md-btn`), Readability Modal (`.yt-readability-copy-md-btn`), Copy JSON, Export `.md`, and Print/PDF in Light/Sepia/Dark themes.

3. **Write Sanitized `4D-3B` Artifacts & Gate Check:**
   - Save sanitized matrix results to `sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json`, update `execution-manifest.json` and `EXECUTION_4D_3B_ACCEPTANCE_CRITERIA.json`, verify `npm run verify:publication-tree` & `npm run verify:integrity` exit `0`, and present honest pass/fail counts (still holding `releaseApproved: false` until independent review `I-01` + `4D-3C` completion).
```
