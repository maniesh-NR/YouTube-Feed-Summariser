# Execution 4C-2 — Baseline and Preflight Verification

**Execution ID:** `execution-4c-2-rendering-and-dialog-lifecycle`
**Target Repository:** `maniesh-NR/YouTube-Feed-Summariser` (`main`)
**Workspace:** `/app/applet`
**Application Version:** `2.12.0` (locked — no increment authorized)
**Scope:** `H-03` (Rendering & DOM Preservation), `M-02` (Dialog/Overlay Ownership, Escape/Keyboard Arbitration, Accessibility & Stacking), Carried-Forward Observations Assessment

---

## 1. Authoritative Baseline Model

### 1.1 Historical Remote Baseline
- **Commit SHA:** `96d7d9d656e093f5e921202d89164b4861def19a` (Execution 3E)
- **GitHub Actions CI Run ID:** `48043809781` (passed on 3E; does **not** verify local post-3E workspace changes)
- **Environmental Constraint:** Workspace lacks `.git` and terminal GitHub credentials; remote main remains at Execution 3E under the standing local-development continuation policy.

### 1.2 Local Authoritative Starting Checkpoint (from Execution 4C-1)
- **Snapshot ID:** `snap-20261213-042545-prompt-end-4c-1`
- **File Count:** `216`
- **Archive Size:** `14,507,967` bytes
- **Manifest Workspace Digest:** `b96f55655bb2d85605fb909446188da1616030db55e1427b33a92fdcd98657f8`
- **Archive SHA-256:** `2cfe10126498ec9a49c0d8d5940c80fe5a1c4fe4ed5867a319c16e004628d009`

### 1.3 Pre-4C-2 Recovery Checkpoint
Created immediately prior to Execution 4C-2 edits via `npm run backup -- --label="pre-4c-2" --stage="execution-4c-2-pre"`:
- **Snapshot ID:** `snap-20261213-053932-pre-4c-2`
- **File Count:** `216`
- **Archive SHA-256:** `deb0af442108407f6c9aed369af3cba51dab966a6cd33d5c1a1d23cd3d0dfc1a`
- **Backup Integrity Check (`npm run backup:verify`):** `PASS`

---

## 2. Application Version & Parity Verification

| Artifact | Version Observed |
|---|---|
| `package.json` | `2.12.0` |
| `youtube-feed-summariser.user.js` (`@version`) | `2.12.0` |
| `metadata.json` / UI / Simulator display | `2.12.0` |

Userscript syntax check (`node --check youtube-feed-summariser.user.js`) passed cleanly on the pre-4C-2 baseline.

---

## 3. Baseline Measured H-03 Rendering Benchmark (Before Remediation)

Executed headless Chromium via Playwright (`createHarness({ headless: true })`) on unmodified `/youtube-feed-summariser.user.js`:
- Scenario: Opened `SummaryWindow` for `H03_BENCH_VID`, sought embedded player (`win.seekPlayer(45)`), scrolled body to `scrollTop = 180`, typed `"Unsent baseline draft"` into `.yt-composer-textarea` with selection `[6, 12]` and active focus, then executed `20` rapid `win.renderAll()` iterations simulating incremental streaming / notes / translation / background state updates while observing `MutationObserver` `childList` mutations on `#yt-ai-summary-host` ShadowRoot.

| Metric | Measured Baseline (Before 4C-2) | Defect Evidenced |
|---|---:|---|
| Burst iterations | `20` | — |
| Total `MutationObserver` `childList` mutations | `442` | ~22.1 structural node mutations per `renderAll()` |
| Elapsed time (`20` iterations) | `146.1 ms` | Full subtree teardown/rebuild per update |
| Modal scrims removed from DOM | `20` | Entire floating window torn down every update |
| Connected `<iframe>` players removed | `1` (initial active iframe detached) | Active embedded player destroyed; `win.playerIframe` left holding stale detached reference (`hasIframeInDomBefore: true` -> `hasIframeInDomAfter: false`, `sameConnectedIframe: false`) |
| Same `.yt-modal-scrim` instance preserved | `false` | Destroyed & recreated |
| Same `.yt-window-box` instance preserved | `false` | Destroyed & recreated |
| Same `.yt-composer-textarea` instance preserved | `false` | Destroyed & recreated |
| Composer draft preserved (`"Unsent baseline draft"`) | `false` (`""`) | Unsubmitted follow-up draft wiped on background update |
| Composer focus preserved | `false` | Active focus lost |
| Composer selection range `[6, 12]` preserved | `false` (`[0, 0]`) | Caret/selection reset |
| Body `scrollTop` (`180`) preserved | `false` (`0`) | Scroll position snapped back to top |

This measured baseline directly confirms Severity **High (`H-03`)**: any background progress notification, storage sync (`keys`, `syncFromStorage`), translation/fact-check state transition, or notes update calling `renderAll()` destroyed the entire floating window, killed active player playback, wiped unsaved composer drafts/selections/focus, and reset reader scroll position.
