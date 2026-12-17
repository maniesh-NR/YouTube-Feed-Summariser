# Execution 4D-2 — Unified Host-Assisted Compatibility Handoff Kit (`Section 22`)

Because the AI Studio container runs headless `chromium_headless_shell` without GUI extensions (Tampermonkey, Violentmonkey, `ajayyy/DeArrow`), Firefox desktop, WebKit/Safari, OS TTS voices, or microphone/speaker hardware, **one unified cross-platform runner (`scripts/host-compat-verify.mjs` + Windows PowerShell wrapper `scripts/run-host-compat.ps1`)** prepares and records the remaining host verification (`C-01..C-19`).

---

## 1. Security & Privacy Guarantees of the Handoff Scripts
- **Isolated Profile Only:** Every browser launch allocates a fresh temporary directory via `fs.mkdtempSync(os.tmpdir())` (`--user-data-dir=...` for Chromium/Edge/Brave, `-no-remote -profile ...` for Firefox). Personal browser profiles, bookmarks, history, cookies, and saved passwords are **never** touched or read.
- **No Credential Persistence:** `scripts/run-host-compat.ps1 -ProbeGemini` prompts via `Read-Host -AsSecureString`, holds `GEMINI_API_KEY` only in process memory during the child run, clears `Env:GEMINI_API_KEY` in `finally`, and **never** writes the key into command history, JSON reports, or disk.
- **Zero Paid Upgrades Required:** Exercises Chromium/Edge/Brave/Firefox + free-tier Tampermonkey/Violentmonkey + DeArrow extensions and public CC video `https://www.youtube.com/watch?v=aqz-KE-bpKQ`.

---

## 2. Step-by-Step Windows Host Execution Procedure

1. **Candidate Source Verification (Before Testing):**
   ```powershell
   bun install --frozen-lockfile
   npm run verify:integrity
   npm run test:unit
   ```
   Confirm `authoritativeVersion` reports `2.12.0` and `hygieneOk: true`.

2. **Quick Preflight Dry-Run (Zero Network / Zero Browser Spawn):**
   ```powershell
   .\scripts\run-host-compat.ps1 -Browser none -DryRun
   ```

3. **Launch Isolated Desktop Browser + Live API Pre-Check + Interactive Sign-Off:**
   ```powershell
   # Chrome / Edge / Brave + interactive signoff + memory-only Gemini key probe:
   .\scripts\run-host-compat.ps1 -Browser chrome -ProbeGemini -Interactive

   # Firefox desktop pass:
   .\scripts\run-host-compat.ps1 -Browser firefox -Interactive
   ```
   - Inside the freshly opened browser window:
     1. Install **Tampermonkey** (and separately **Violentmonkey** in another isolated profile run) from the browser's official extension store.
     2. Create a new script, paste `/youtube-feed-summariser.user.js` (`v2.12.0`), verify `@name YouTube Feed Summariser (Gemini)` and `@namespace local.yt-feed-summariser`, and save.
     3. *(For `C-11`)* Install **`ajayyy/DeArrow`** from Chrome Web Store / AMO alongside YTAIS.
     4. Open **Manage Gemini API keys** and enter a dedicated budget-capped free-tier Gemini key (avoid reusing unconstrained keys).
   - Verify these host scenarios cleanly:
     - **`C-01 / C-02 / C-04 / C-05` (TM/VM Runtime + `@connect` + `.abort()`):** Summarize a video, verify `@connect` prompt appears only for `generativelanguage.googleapis.com` and `commons.wikimedia.org`, click **Close** / press **Esc** mid-request to confirm `GM_xmlhttpRequest.abort()` stops cleanly without resurrection (`H-04` / `ASYNC-OBS-03`), and confirm `window.__YTAIS_TEST_HARNESS_CAPABILITY__` is rejected from page console (`SEC-OBS-04`).
     - **`C-07 / C-09 / C-19` (Live Watch, SPA & CSP/TT):** Open Chrome DevTools -> **Issues** tab; browse Home -> Watch -> Shorts -> Back -> Search (`aqz-KE-bpKQ` + >45m chaptered lecture); test `[MM:SS]` player seek, full-screen dock hiding, `"ⓘ AI: synthetic media"` badge on AI-labeled video, and confirm **`0` Trusted Types / CSP violations** across Summary, Settings, History, Readability, Lightbox, and Alertdialog.
     - **`C-10 / C-17` (Multi-Tab & GM Storage Upgrade):** Open 2 YouTube tabs; update theme / clear cache in Tab A and verify Tab B syncs immediately with `0` loops (`STORE-OBS-01`). In TM Storage tab, seed `{ title: "Legacy", turns: [{ speaker: "Host 1", text: "Hi" }] }` under `pod:aqz-KE-bpKQ`, reload, confirm `pod_legacy_*` playback & Clear Cache preservation of user Q&A/keys.
     - **`C-11` (Real DeArrow):** Verify `.cbCustomTitle` preserved vs format-only copies + `cbShowOriginal` switchback + Regenerate title.
     - **`C-12 / C-13 / C-14 / C-15` (Live Gemini + Live WSS + Commons):** Trigger 1 short summary, 1 translation, 1 fact-check, 1 Live Q&A turn + abrupt disconnect, *"Re-check available Gemini models"*, and verify console contains **zero** leaked `AIza...` keys or `?key=` URLs.
     - **`C-16 / C-18` (OS Voices, Mic, Clipboard & Print/PDF):** Test Read Aloud Pause/Resume + Minimize Continue toggle, test mic (`SpeechRecognition`), Copy JSON / Export `.md`, and Print -> Save as PDF in Light/Sepia/Dark.

4. **macOS Safari Note (`C-03`):**
   - Not runnable on Windows/Linux. If WebKit/Safari support is ever promoted from best-effort, verify on macOS Safari + Userscripts app; otherwise keep `C-03` explicitly scoped as best-effort / non-primary in `README.md`.

5. **Evidence Collection, Redaction & Cleanup:**
   - Capture sanitized screenshots & `HOST_COMPAT_RUN_RESULT.json` (ensure zero DevTools HAR/network headers or `?key=` query URLs are saved in screenshots).
   - Delete temporary browser profile dirs (`%TEMP%\yfs-host-compat-*`) and revoke/rotate test API keys if screen-shared.
