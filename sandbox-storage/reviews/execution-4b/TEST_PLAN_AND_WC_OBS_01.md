# Execution 4B / 4B-R2 — Test Plan (`H-01`, `H-02`, `M-01`, and `WC-OBS-01`)

- **Status:** **IMPLEMENTED & LOCALLY VERIFIED (Execution 4B-R2)** — Unit/VM & contract tests: **143/143 PASS**; Playwright E2E: **1213/1213 PASS across 5/5 suites** (Suite 1: `792/792`, Suite 2: `17/17`, Suite 3: `40/40`, Suite 4: `41/41`, Suite 5: `323/323`). Publication pending AI Studio GitHub push.

---

## 1. Unit & VM Parity Tests (`src/utils/userscript-helpers.test.ts` + Simulator Helpers)

1. **`H-01` URL Sanitization & Sink Helpers:**
   - Reject `javascript:alert(1)`, `JavaScript:...`, mixed-case/whitespace/control-char obfuscated schemes (`\u0001javascript:`), `vbscript:`, `file:///etc/passwd`, `data:text/html,...`, scheme-relative `//evil.example`, empty/whitespace strings, and `data:image/svg+xml` in external URL helpers.
   - Accept normalized `https://commons.wikimedia.org/...`, `http://example.com/a?b=1`, and strict raster `data:image/(png|jpeg|webp|gif);base64,...` ONLY inside `isSafeGeneratedImageUrl`.
   - `sanitizeYouTubeVideoId`: rejects `abc/../../watch`, `abc?foo=1`, `abc#bar`, empty strings; accepts `dQw4w9WgXcQ`, `D_quantum_101`.
   - Confirm exported parity in `youtube-feed-summariser.user.js` via VM extraction.
2. **`H-02` Production Debug & Log Redaction:**
   - Assert production userscript initializes with `CONFIG.debug === false` when `__yt_summariser_test_bootstrap` does not explicitly request debug logging.
   - Assert Ask timeout failure path logs sanitized metadata without `outerHTML` substrings and without `?key=` leaks.
   - Assert `redactSensitiveLogText()` masks `?key=...`, `&key=...`, and `AIza...` tokens while preserving message clarity.
   - Assert unbootstrapped browser session does **NOT** expose `window.__yt_summariser_test`.

---

## 2. Targeted Playwright UI E2E Additions

### 2A. `H-01` & `H-02` Browser Integration (`test_menu_and_ui.js` & `test_simulator_ui.js`)
- Markdown link `[bad](javascript:alert(1))` and injected/mocked unsafe Wikimedia `fileUrl` or grounding `s.uri` render inert `<span>` / fallback text (never executable `href`, zero dialogs/navigations triggered).
- Generated `[[IMAGE ...]]` card click opens in-app safe image lightbox instead of `window.open('data:...')`.
- Watch popups and anchors carry `rel="noopener noreferrer"` and encoded `videoId`.
- Unbootstrapped userscript page evaluates `typeof window.__yt_summariser_test === 'undefined'` and `CONFIG.debug === false`, while `harness.js` bootstrapped test sessions still verify `assertTestConfigApplied(page)`.

### 2B. `M-01` Non-Blocking Cache-Clear Dialog (`test_menu_and_ui.js`)
- Fail test if `window.confirm` is invoked during userscript History "Clear All History".
- Opening dialog renders `.yt-confirm-dialog-scrim[role="alertdialog"][aria-modal="true"]` with focus inside dialog, without pausing active speech/audio or closing parent History dialog on `Escape`.
- Cancel keeps cached summaries intact and restores focus to trigger button; Confirm clears cache (`getAllCachedSummaries().length === 0`), keeps open windows open, and closes confirmation dialog cleanly.

### 2C. `WC-OBS-01` Unpublished Feature Coverage Gap Analysis

**Existing Baseline Already Covered:**
- `src/utils/userscript-helpers.test.ts` (Tests `114` & `115`): pure helper + VM parity coverage for `computeTranslatedTranscriptTtsProgress` and `continueAudioOnMinimize`.
- `test_simulator_ui.js` Section 13 (`925-980`): verifies synchronized `"Continue audio when minimized"` checkboxes default `true`, minimizing while Podcast is playing keeps `Podcast Playing` dock badge, dock Pause/Resume/Stop work without restoring, and unchecking *before* minimize stops playback on minimize.

**Remaining E2E Assertions Required for Full §8.1 & §8.2 Coverage:**

#### §8.1 Header Translated-Transcript TTS Progress Bar (`[data-testid="header-translated-tts-progress"]`)
1. Absent / hidden before TTS starts.
2. Appears and updates percentage (`0% < pct < 100%`) while translated transcript TTS is actively speaking across multi-segment cues.
3. Advances proportionally across subsequent transcript segments/utterances.
4. Updates cleanly across seek / skip / rewind controls without double-counting previously spoken segments.
5. Remains visible and reflects `Paused` state when TTS is paused (preserving progress %).
6. Disappears cleanly (or resets hidden) when TTS is stopped (`Stop` action).
7. Re-appears with restored progress when minimizing and restoring a window mid-playback.
8. Userscript `.yt-win-tts-header-progress` mirrors visibility, advancement, pause persistence, and stop cleanup.

#### §8.2 Continued Audio When Minimized + Edge Cases
1. Minimize window while **summary/transcript TTS** is playing with setting **ON** (`true`): TTS continues, dock tab displays playing indicator & pause/resume/stop controls, and controls do not maximize window.
2. Toggle `"Continue audio when minimized"` **OFF while an already-minimized window is actively playing** (Podcast AND TTS cases): audio stops immediately and dock playing badge clears.
3. Toggle `"Continue audio when minimized"` **OFF while an already-minimized window is paused**: paused playback session terminates and paused badge clears.
4. Toggle setting back **ON**: previously stopped audio does **NOT** auto-resume unexpectedly.
5. Closing a minimized window while background audio is playing immediately stops audio and removes dock audio badge/state.
6. Playing audio from a second window maintains single active speaker exclusivity when first window is minimized.
7. Userscript runtime parity in `test_menu_and_ui.js` for minimize with `continueAudioOnMinimize` ON vs OFF.
