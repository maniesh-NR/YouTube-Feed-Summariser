# I-01 & I-02 — Static Credential-Handling Assessment, External Origin Inventory & Privacy Disclosures

- **Execution ID:** `execution-4d-1-release-engineering-and-governance`
- **Findings Assessed:** `I-01` (*Gemini Live WebSocket authentication URL query parameter and Simulator localStorage credential storage*) & `I-02` (*External origin inventory and privacy disclosure completeness*, preparation only)
- **Related Controls Reviewed:** `SEC-OBS-01..05` (`H-01`, `H-02`)
- **Explicit Policy Boundaries:** No broad authentication redesign conducted in 4D-1; UI key masking is **never** equated to encryption at rest; `I-01` is dispositioned explicitly as an accepted architectural limitation pending owner release approval and key-handling controls rather than falsely closed.

---

## 1. Credential Flows & Trust Boundaries (Source-Verified)

| Surface / Mechanism | Exact Source Evidence | How Credentials Are Handled | Trust Boundary & Residual Risk |
|---|---|---|---|
| **Gemini REST API calls (`generateContent`, `decisions`, `models`)** | `youtube-feed-summariser.user.js:11604`, `11868` (`GM_xmlhttpRequest` / `fetch`) | Passes key via `x-goog-api-key` HTTP request header over `https://generativelanguage.googleapis.com`. No URL `?key=` query string on REST endpoints. | Sent over TLS directly from browser/userscript runtime to Google Gemini API. Key resides in browser process memory during active requests. |
| **Gemini Live WebSocket (`BidiGenerateContent`)** | `youtube-feed-summariser.user.js:20651–20659` (`wss://generativelanguage.googleapis.com/.../BidiGenerateContent?key=${encodeURIComponent(keyObj.key)}`) | Browser standard `WebSocket` constructor cannot send custom HTTP auth headers (`x-goog-api-key`), so auth token is embedded in the `wss://` query string. Source comment explicitly warns never to log `wsUrl`. | **Accepted limitation (Browser WebSocket API constraint):** URL query string travels over encrypted WSS TLS to Google, **but** any local proxy/devtools network trace, uncaught third-party telemetry, or raw URL error dump capturing `wsUrl` would expose `?key=`. Local log sanitizer strips `[?&](key|...)=` and `AIza...` tokens. |
| **Userscript Key Storage (`GM_getValue('keys')`)** | `youtube-feed-summariser.user.js:4096–4113` | API key profiles stored as plaintext array under Tampermonkey/Violentmonkey `GM_setValue('keys', ...)` (legacy `gemini_api_key` migrated once and deleted). Preserved across updates matching `@name` + `@namespace`. | Isolated from `www.youtube.com` page scripts only if userscript manager enforces `@grant` sandbox separation. **Not encrypted at rest** beyond browser profile OS encryption; compromised extensions or OS profile read access can recover keys. |
| **React Simulator Storage (`localStorage['yt_sim_api_keys']`)** | `src/App.tsx:1166–1178`, `youtube-feed-summariser.user.js:703` | Simulator saves user-entered keys in **plaintext JSON** in browser `localStorage` under `yt_sim_api_keys`. `SettingsModal.tsx:2271` displays `••••${last4}` and line `2296` uses `<input type="password">`. | **High origin-level exposure caveat:** UI `••••` masking is visual only and provides **zero encryption at rest**. Any same-origin script, devtools access, or shared workstation browser session hosting the Simulator can read `localStorage['yt_sim_api_keys']`. Intended strictly for developer/personal preview, not shared kiosks. |
| **Error & Diagnostic Logging (`CONFIG.debug`, `redactSensitiveLogText`)** | `youtube-feed-summariser.user.js:182`, `226–289`, `571`, `11445` | `CONFIG.debug` defaults to `false` (overridable only if `GM_getValue('debug_mode', false) === true`). `redactSensitiveLogText()` + `sanitizeLogArg()` scrub query `key`/`api_key`/`token`/`secret`, `AIza*` strings, `Authorization`/`x-goog-api-key` headers, and `outerHTML`/`innerHTML` keys from debug output. Ask timeout (`290`) emits safe counts without host DOM dumps. | Reduces accidental console leakage of keys or private feed DOM, **Wait/Residual:** `sanitizeLogArg()` runs inside userscript logging wrappers; raw uncaught browser network errors outside wrappers or enabling `debug_mode` still warrants caution. Does not scrub keys outside regex patterns if non-`AIza` enterprise tokens appear. |
| **Settings Export / Import (`yt-feed-summariser-settings` v1)** | `youtube-feed-summariser.user.js:8545–8615`, `SettingsModal.tsx:2388–2412` | Export omits `apiKeys` by default (`includeApiKeys: false`). Enabling opt-in displays explicit plaintext warning banner before generating JSON. Imports capped at 512 KB and sanitize prototype keys. | Exporting with `Include API keys` checked writes **plaintext JSON** to disk or clipboard — users must store or delete such files securely. |
| **Test Harness Isolation (`__YTAIS_TEST_HARNESS_CAPABILITY__`)** | `youtube-feed-summariser.user.js:186–224` | Only recognizes lexical/closure-scoped `__YTAIS_TEST_HARNESS_CAPABILITY__` (explicitly rejecting `window`/`globalThis` properties) and scrubs legacy `window.__yt_summariser_test_bootstrap` / `__yt_summariser_test_hook`. | Prevents untrusted YouTube page scripts from toggling internal test mode or timeouts in real browser extension sandboxes; `window.__yt_summariser_test` API surface still exists under grant isolation (see `SEC-OBS-04`). |

---

## 2. Static Artifact & Credential Hygiene Audit

- **Production Artifacts (`youtube-feed-summariser.user.js`, `src/**`, `dist/**`, `scripts/**`, `sandbox-storage/**`, `README.md`, `PROJECT_MEMORY.md`):**
  - Scanned all workspace files for `AIza[0-9A-Za-z_-]{10,}` and live secret patterns: **zero** owner Gemini keys exist in source, built `dist/`, unit/E2E tests, governance records, or backup `.tar.gz` manifests.
  - All unit and E2E test keys are strictly synthetic mock tokens (e.g., `AIzaTest...`, `AIzaSyDummy...`, `AIzaValid`).
- **Flagged Workspace Attachment Hygiene (`public/assets/aistudio/`):**
  - Three historical user-uploaded debug text attachments (`Paste_October_29__2026_-_5_52PM_e9396afe`, `Paste_November_03__2026_-_6_43PM_ba4065ed`, `Paste_November_04__2026_-_8_28PM_04533bdb`) contain raw pasted YouTube HTML snippets showing `USER_ACCOUNT_NAME` (`Maniesh Ramanayake`) and YouTube's public web-client `LINK_API_KEY` / `VOZ_API_KEY` config fields. Preserved untouched during `4D-1` and flagged in `PUBLICATION_MANIFEST.json` / `RELEASE_ACCEPTANCE_CHECKLIST.md` for owner review/exclusion prior to public GitHub push.

---

## 3. External Origin & Privacy Data-Flow Inventory (`I-02` Prep)

| Origin / Channel | Purpose & Feature | Data Transmitted | Security / Privacy Controls | Release Notes |
|---|---|---|---|---|
| `https://www.youtube.com` | Host DOM integration, caption/transcript extraction, Watch metadata, embedded player seek | Local playback/transcript fetch in authenticated user session (same-site cookies) | `@match https://www.youtube.com/*`, `@noframes`; zero external telemetry | Real YouTube A/B DOM behavior scheduled in `4D-2` |
| `https://i.ytimg.com` | Storyboard sprite grids, video frame crops (`hqdefault.jpg` / `sddefault.jpg`), hover previews | Video ID thumbnail requests (GET) | `referrerPolicy="no-referrer"`, validated video ID via `sanitizeYouTubeVideoId` | Covered in `4D-2` CSP/network check |
| `https://generativelanguage.googleapis.com` (REST + `wss://`) | Summaries, alt-titles, transcript/translation, fact-check search grounding, Nano Banana images, TTS/podcast audio, `gemini-decision-1`, Live voice/text Q&A | User-selected video title/transcript/prompt + optional audio frames + user Gemini API key (`x-goog-api-key` header on REST; `?key=` on WSS Live) | TLS + `redactSensitiveLogText`; user-supplied BYO key; zero developer proxy server | Data subject to user's Google AI Studio / Gemini API terms; `4D-2` validates real non-mocked quota/key errors |
| `https://commons.wikimedia.org` | Optional fallback inline diagrams (`fetchWikimediaVisual` + search link) | Search keyword query derived from diagram placeholder description | `safeExternalUrl` (`http:/https:` only, no credentials), `@connect commons.wikimedia.org`, `rel="noopener noreferrer"` | `4D-2` verifies real CORS/connect permission in TM/VM |
| `ajayyy/DeArrow` DOM (and optional extension coexistence) | Reading community non-clickbait titles injected into YouTube DOM (script does **not** directly call `sponsor.ajay.app` API unless future opt-in) | Read-only local DOM inspection of `.cbCustomTitle` / `.cbOriginalShown` + optional prompt comparison sent to Gemini if user enables Decision coordinator | Respects DeArrow priority; does not overwrite original/DeArrow state destructively | `4D-2` tests real Chrome Web Store DeArrow extension coexistence |
| `https://fonts.googleapis.com` / `fonts.gstatic.com` | React Simulator UI fonts (`index.html:14–16` only; NOT used by userscript) | Standard static stylesheet/font GET from Vite Simulator only | Simulator dev/preview UI only; userscript uses local Shadow DOM font stacks | Safe for local SPA; note privacy for hosted preview |
| User-opened External Citation / Image URLs | Clickable sources & image links in summaries/fact-checks | Target URL navigation on explicit user click | `safeExternalUrl()` (`http:` / `https:` only, rejects `javascript:`, `data:`, control chars, `@` userinfo), `rel="noopener noreferrer"`, `referrerPolicy="no-referrer"` | Enforced across Summary Window, Readability Modal & Lightbox |

---

## 4. User Security, Rotation & Revocation Guidance

1. **Key Hygiene:** Create a dedicated, billing-capped **Gemini API key** in Google AI Studio for browser userscript usage rather than reusing unconstrained project keys.
2. **Untrusted / Shared Devices:** Never enter real Gemini API keys into the React Simulator (`localStorage['yt_sim_api_keys']`) or enable *"Include API keys in export"* on shared machines.
3. **Key Revocation & Replacement:** If a diagnostic trace, screen-share, exported settings `.json`, or local workstation profile is ever exposed, **immediately delete/rotate the key** inside Google AI Studio and update **Manage Gemini API keys** in Tampermonkey/Violentmonkey.

---

## 5. Explicit `I-01` Risk Disposition

- **Classification:** **`Accepted limitation, subject to final release approval`** (NOT marked *Resolved* merely from UI masking or documentation).
- **Justification:**
  1. `H-02` (`4B-R2`) mitigated primary logging leakage (`CONFIG.debug: false`, `redactSensitiveLogText`, `sanitizeLogArg`).
  2. Browser-native `WebSocket` (`wss://...BidiGenerateContent?key=`) and client-only userscript / SPA storage (`GM_getValue`, `localStorage`) cannot avoid client-held keys without introducing a separate backend token-exchange proxy (explicitly outside 4D-1's static client-side architecture).
  3. Releasing publicly requires owner signoff accepting this client-side BYO-key security model plus prominent user warnings (reconciled in `README.md` & `RELEASE_ACCEPTANCE_CHECKLIST.md`).
