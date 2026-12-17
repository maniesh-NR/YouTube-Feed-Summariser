# Execution 4D-3A-R1 — Updated Unified Host-Assisted Compatibility Handoff Kit (`4D-3B`)

Because `4D-3A-R1` intentionally scopes out live Windows/macOS GUI extension testing, **Execution `4D-3B`** remains gated until executed on the owner's desktop browser host using `scripts/host-compat-verify.mjs` + `scripts/run-host-compat.ps1` (updated for `execution-4d-3b-host-compatibility` and `C-18` Copy Markdown Bundle coverage).

---

## 1. Security & Privacy Guarantees (Unchanged)

- **Isolated Profile Only:** Every run spawns a temporary directory via `fs.mkdtempSync(os.tmpdir())`; real bookmarks, history, cookies, and extensions are untouched.
- **No Credential Persistence:** `-ProbeGemini` holds any interactive key strictly in memory during child execution and scrubs environment vars in `finally`.
- **Sanitized Reporting:** Output defaults to `sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json` with zero `AIza...`, `?key=`, or session headers.

---

## 2. Updated Windows / Desktop Host Execution Procedure (`C-01..C-19`)

1. **Pull Clean Candidate & Run Local Hygiene + Unit Checks:**
   ```powershell
   bun install --frozen-lockfile
   npm run verify:integrity
   npm run verify:publication-tree
   npm run test:unit
   ```
   Confirm `version: 2.12.0`, `hygieneOk: true`, and `verify:publication-tree` reports `ok: true` (`git-tracked` or `sanitized-export`).

2. **Preflight Dry-Run:**
   ```powershell
   .\scripts\run-host-compat.ps1 -Browser none -DryRun
   ```

3. **Run Isolated Chrome / Edge / Firefox Interactive Passes:**
   ```powershell
   .\scripts\run-host-compat.ps1 -Browser chrome -ProbeGemini -Interactive
   .\scripts\run-host-compat.ps1 -Browser firefox -Interactive
   ```
   Verify all host scenarios:
   - **`C-01 / C-02 / C-04 / C-05`:** Tampermonkey & Violentmonkey `@connect` allowlist (`generativelanguage.googleapis.com`, `commons.wikimedia.org`), `GM_xmlhttpRequest.abort()` cancellation on Esc/Close (`H-04`), and page-context rejection of `window.__YTAIS_TEST_HARNESS_CAPABILITY__`.
   - **`C-07 / C-09 / C-19`:** Live Watch seek `[MM:SS]`, Home/Watch/Shorts SPA transitions, fullscreen dock hiding, `"ⓘ AI: synthetic media"` badge, and `0` DevTools Trusted Types / CSP violations.
   - **`C-10 / C-17`:** Multi-tab `GM_addValueChangeListener` sync & `pod:` -> `pod_legacy_` migration on Tampermonkey/Violentmonkey.
   - **`C-11`:** Live `ajayyy/DeArrow` title preservation & switchback.
   - **`C-12 / C-13 / C-14 / C-15`:** Live Gemini REST summarize/translate/fact-check, Live Q&A WebSocket + abrupt close, model probe, and Commons public lookup (0 leaked keys in console).
   - **`C-16 / C-18`:** OS TTS Pause/Resume/Minimize, SpeechRecognition mic, **one-click `Copy Markdown Bundle` (`.yt-export-copy-md-btn` & `.yt-readability-copy-md-btn`)**, Copy JSON, Export `.md`, and Print/PDF across Light/Sepia/Dark.

---

## 3. Ready-to-Paste `Execution 4D-3B` Prompt (Windows Host / OpenCode)

```text
# EXECUTION 4D-3B — HOST COMPATIBILITY CAMPAIGN & REMOTE RE-RECONCILIATION

Repository: https://github.com/maniesh-NR/YouTube-Feed-Summariser (branch: main, version: 2.12.0 locked)
Execution ID: execution-4d-3b-host-compatibility

1. Verify local checkout hygiene and candidate integrity first:
   - bun install --frozen-lockfile
   - npm run verify:integrity
   - npm run verify:publication-tree
   - npm run test:unit && npm run lint && npm run build
   Confirm zero prohibited tracked artifacts (.tar.gz, quarantine, .aistudio, raw captures).

2. Run the unified isolated host-compatibility harness (isolated temp profiles only):
   - .\scripts\run-host-compat.ps1 -Browser none -DryRun
   - .\scripts\run-host-compat.ps1 -Browser chrome -ProbeGemini -Interactive
   - .\scripts\run-host-compat.ps1 -Browser firefox -Interactive
   Exercise C-01..C-19 including C-18 one-click "Copy Markdown Bundle" in both the Export menu and Readability modal, plus Tampermonkey/Violentmonkey/DeArrow live YouTube checks. Never read personal browser profiles or log real API keys.

3. Save sanitized results to sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json and compatibility matrix evidence without any raw keys, ?key= query URLs, or session cookies.

4. Verify GitHub remote main CI status after pushing the clean commit (and optional owner git-filter-repo cleanup + API key rotation), then report final matrix pass/fail counts honestly.
```
