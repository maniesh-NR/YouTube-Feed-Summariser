# Execution 4D-3A-R3 — Host Compatibility Handoff Kit (`4D-3B`)

- **Status:** All local and container-level prerequisites met. **Execution `4D-3B` remains pending on the owner's Windows machine** using `scripts/host-compat-verify.mjs` and `scripts/run-host-compat.ps1`.
- **Target Version:** `2.12.0` (locked)

---

## 1. Safety & Profile Isolation Guarantees

- **Ephemeral Profiles Only:** All host runs spawn temporary profiles via `fs.mkdtempSync(os.tmpdir())`; user bookmarks, history, extensions, and cookies remain untouched.
- **Zero Key Persistence:** `-ProbeGemini` holds interactive keys strictly in memory during execution and scrubs environment variables in `finally`.
- **Sanitized Results:** Output is written to `sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json` without raw keys, tokens, or session identifiers.

---

## 2. Full Verification Suite (`C-01` through `C-19`)

| Case ID | Scope | Target Behavior Verified |
|---|---|---|
| **C-01** | Chrome / Chromium desktop | Tampermonkey `@grant`, `@connect`, isolated sandbox execution |
| **C-02** | Firefox desktop | Tampermonkey / Violentmonkey compatibility |
| **C-03** | WebKit / Safari | macOS Userscripts compatibility (advisory) |
| **C-04** | Tampermonkey runtime | `GM_xmlhttpRequest.abort()` on Escape/Close, `@connect` allowlist |
| **C-05** | Violentmonkey runtime | `GM_addValueChangeListener`, popup menu integration |
| **C-06** | Simulator SPA | Desktop 1440x900 view, zero console errors/warnings |
| **C-07** | Live YouTube Watch | `ytd-watch-metadata`, HTML5 player seek `[MM:SS]`, AI badge |
| **C-08** | Mobile Viewport | Responsive layout at 375x812 (< 540px) |
| **C-09** | YouTube SPA Transitions | `yt-navigate-finish` across feed -> watch -> shorts -> watch |
| **C-10** | Multi-Tab Storage Sync | `GM_addValueChangeListener` cross-tab synchronization |
| **C-11** | DeArrow Coexistence | Preservation and coexistence with `ajayyy/DeArrow` titles |
| **C-12** | Live Gemini REST | `generateContent` via REST, rate-limit backoff handling |
| **C-13** | Live Gemini WebSocket | `BidiGenerateContent` WebSocket connection and teardown |
| **C-14** | Model Discovery | `/v1beta/models` endpoint probing and model selection |
| **C-15** | Wikimedia Commons | Public domain image search and fallback resolution |
| **C-16** | Speech & Audio | Web Speech synthesis, SpeechRecognition mic capture |
| **C-17** | Storage Upgrade | Schema migration (`pod:` -> `pod_legacy_`), quota handling |
| **C-18** | Clipboard & Export | **One-click Copy Markdown Bundle**, Copy JSON, Export .md, Print/PDF |
| **C-19** | Security & CSP | YouTube CSP conformance, Trusted Types zero violation |
