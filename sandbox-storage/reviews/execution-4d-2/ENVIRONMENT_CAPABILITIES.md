# Execution 4D-2 — Sandbox Environment Capability Inventory (`Section 13`)

Verified directly against `/app/applet` Linux container (`x86_64`, Debian 12 `bookworm`, kernel `4.19.0-gvisor`):

| Capability / Surface | Observed State in AI Studio Sandbox | Impact on `4D-2` Execution Matrix (`C-01..C-19`) |
|---|---|---|
| **Operating System & Display** | `Linux localhost 4.19.0-gvisor x86_64`; `DISPLAY=` *(headless only)* | Headless Chromium supported; no desktop GUI window manager or hardware audio/mic |
| **Runtimes & Tooling** | `Node.js v22.24.0` (native global `WebSocket` & `fetch`), `Bun 1.4.5`, `git 2.34.1` (no `.git` dir in `/app/applet`) | Supports live HTTPS REST + `wss://` WebSocket probes & clean staging verification without `git init` |
| **Chromium / Playwright Binary** | `playwright@1.64.1`; `Google Chrome for Testing 155.0.8059.12` (`/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell`; no full desktop `google-chrome`) | Supports automated mocked & live-localhost Playwright verification (`C-06`, `C-08`, plus read-only DOM/CSP probes) |
| **Firefox & WebKit Browsers** | `/ms-playwright/firefox-1555` absent (`false`), `/ms-playwright/webkit-2370` absent (`false`), no system Firefox/Safari | Real Firefox (`C-02`) and Safari/WebKit (`C-03`) are **BLOCKED** locally -> shifted to Host Handoff (`run-host-compat.ps1` / macOS optional) |
| **Tampermonkey & Violentmonkey** | Not installed (`chromium_headless_shell` does not run Chrome Web Store extension runtime profiles) | Real `@grant` sandbox, `GM_xmlhttpRequest.abort()`, extension upgrades (`C-01, C-04, C-05, C-10, C-17`) **BLOCKED** -> Host Handoff |
| **`ajayyy/DeArrow` Extension** | Not installed | Real extension injection & coexistence (`C-11`) **BLOCKED** -> Host Handoff (`shim.js` covers deterministic DOM parity only) |
| **Network Connectivity** | Live outbound HTTPS + `wss://` reachable (`www.youtube.com`, `generativelanguage.googleapis.com`, `commons.wikimedia.org`) | Real network checks (`C-12, C-13, C-14, C-15, C-19`) partially verifiable via bounded Node/Playwright probes without bypassing auth |
| **Authorized Gemini Credential** | `GEMINI_API_KEY` env var available securely in shell environment (never logged/printed/stored in repo) | Enabled bounded live `/v1beta/models`, REST `generateContent`, invalid-key 400 redaction, and `v1alpha` Live WS handshake |
| **YouTube Account Session** | Unauthenticated public watch/feed HTTP only | Logged-in personalized subscriptions/channel feeds tested anonymously or via host owner browser; private/DRM never bypassed |
| **Audio Output, OS Voices & Mic** | No physical speakers, no OS TTS voices (`speechSynthesis.getVoices()` empty headless), no microphone hardware | Real audio playback & `SpeechRecognition` (`C-16`) **BLOCKED/PARTIAL** -> Host Handoff |
| **Browser Storage (`GM_*` / `localStorage`)** | `localStorage` & Node `vm` shims active locally; physical TM/VM IndexedDB/SQLite extension quota absent | `STORE-OBS-02` & schema migration tested in JS/Playwright; physical TM/VM storage migration (`C-17`) -> Host Handoff |
