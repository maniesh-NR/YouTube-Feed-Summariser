# Verification Results — Historical Execution 3E/4A vs. Current 4A-R2 Workspace

This document maintains strict provenance separation between:
1. **Newly executed checks on the current modified workspace** (which includes both Execution 3E baseline `96d7d9d656e093f5e921202d89164b4861def19a` AND the retained unpublished header progress bar + minimize background audio features),
2. **Historical Execution 3E baseline verification** (verified remotely on GitHub Actions Run `48043809781`), and
3. **Owner-supplied historical Execution 4A preflight claims** (whose temporary `/tmp` logs are no longer present).

---

## 1. Current Workspace Verification (Executed During Execution 4A-R2 on `2026-12-10`)

All checks ran cleanly on the live workspace **with unpublished features preserved and zero modifications to app, test, or CI files**.

| Check | Command | Exit Code | Outcome & Details | Duration |
|---|---|---|---|---|
| **Userscript Syntax** | `node --check youtube-feed-summariser.user.js` | `0` | Passed (`0` syntax errors across 33,028 lines) | `87 ms` (gate) |
| **TypeScript Lint** | `npm run lint` (`tsc --noEmit`) | `0` | Passed (`0` type/lint errors) | `3,347 ms` (gate) |
| **Unit & VM Parity Tests** | `npm run test:unit` (`tsx --test src/utils/*.test.ts`) | `0` | **133 / 133 passed** (`0` failed, `0` skipped — includes `131` baseline tests + tests `114` & `115` covering translated TTS progress & minimize background audio lifecycle) | `6,833 ms` standalone / `6,959 ms` gate |
| **Production Build** | `npm run build` (`vite build`) | `0` | Passed (`1,675` modules transformed; `dist/index.html` `2.38 kB`, `css` `67.25 kB`, `js` `1,030.61 kB`; non-fatal Vite `__dirname` native config & chunk-size warnings only) | `1,020 ms` standalone / `1,718 ms` gate |
| **Full Playwright E2E** | `node run_all_tests.js` | `0` | **1,174 / 1,174 passed across 5 / 5 suites** (`0` failed, `0` skipped, `0` unsupported, `0` not executed) | `191.69 s` (`191,692 ms`) |
| **Adversarial Harness Gate (Non-Destructive)** | `npm run harness:gate -- --no-write` | `0` | Passed (`historicalStagePreserved: true`, `persisted: false`, `fullyVerified: true`, `consensusReached: true` against Stage 5 criteria) | `202.45 s` total |

### Current Playwright E2E Per-Suite Breakdown (`node run_all_tests.js`)

| Suite ID | Name | Passed / Total | Failed / Skipped / Unsupported / Not Executed | Duration |
|---|---|---|---|---|
| `suite-1-menu-and-ui` | Menu Integration & UI Mechanics | `773 / 773` | `0 / 0 / 0 / 0` | `24,200 ms` |
| `suite-2-cache-and-tabs` | Caching & Cross-Tab Synchronization | `17 / 17` | `0 / 0 / 0 / 0` | `5,925 ms` |
| `suite-3-pipeline-and-api` | Gemini API Pipeline, Options, & Transcripts | `40 / 40` | `0 / 0 / 0 / 0` | `17,196 ms` |
| `suite-4-ask-and-images` | YouTube Ask Provider & Image Pipeline | `41 / 41` | `0 / 0 / 0 / 0` | `41,413 ms` |
| `suite-5-simulator-ui` | React Simulator Parity, Accessibility & Mobile Stress | `303 / 303` | `0 / 0 / 0 / 0` | `102,956 ms` |
| **Total** | **All 5 Suites** | **`1,174 / 1,174`** | **`0 / 0 / 0 / 0`** | **`191,692 ms`** |

**Coverage Note (`WC-OBS-01`):** Automated checks pass completely, and `test_simulator_ui.js` Section 13 covers basic minimize-audio checkbox/podcast dock behavior; however, dedicated assertions for `[data-testid="header-translated-tts-progress"]` across playback states and toggling off `"Continue audio when minimized"` while already minimized remain unadded in `test_simulator_ui.js` and `test_menu_and_ui.js` (tracked as `WC-OBS-01` for post-publication remediation).

---

## 2. Historical Execution 3E Baseline Verification (`96d7d9d656e093f5e921202d89164b4861def19a`)

Confirmed via `sandbox-storage/memory/state.json`, `sandbox-storage/reviews/consensus-ledger.json`, and remote GitHub Actions API:
- **Commit:** `96d7d9d656e093f5e921202d89164b4861def19a` (`chore: advance to execution-3e-tts-findings`)
- **GitHub Actions Run `48043809781`:** `conclusion: success`, `head_sha: 96d7d9d656e093f5e921202d89164b4861def19a` (`https://github.com/maniesh-NR/YouTube-Feed-Summariser/actions/runs/48043809781`)
- **Recorded Gate Metrics (`2026-12-08T10:31:18.431Z`):** Syntax `passed`, Unit `131/131`, Lint `passed`, Build `passed`, E2E `1174/1174` across `5/5` suites (`fullyVerified: true`, `consensusReached: true`).

---

## 3. Historical Execution 4A Reported Checks (Reconstructed Reference Only)

- Original Execution 4A was a read-only audit on the pre-feature baseline (`96d7d9d656e093f5e921202d89164b4861def19a`):
  - Owner-supplied Execution 4A materials reported `131/131` local unit tests passing with zero source modifications before temporary sandbox session loss.
  - Historical E2E results (`1,174 / 1,174` across `5 / 5` suites) were **inherited from the verified Execution 3E baseline (`48043809781`) rather than re-executed** during the original 4A read-only audit.
- Original `/tmp/yt-checkpoints/` logs/archives did not survive sandbox reset and are marked unavailable (`EVIDENCE_REGISTER.md`).
- Full current-workspace verification in Section 1 supersedes prior local logs for publication readiness of the retained workspace.

