# Audit Limitations & Environment Constraints

## 1. Execution 4A Unverified / Mocked Runtime Boundaries (10 Historical Areas)

Even where automated syntax, unit, TypeScript lint, Vite build, and headless Playwright E2E checks succeed, the following production behaviors were **NOT** executed against live external environments during Execution 4A or Execution 4A-R2:

1. **Live YouTube DOM & SPA Mutations:** Real `youtube.com` watch/feed/shorts/channel DOM changes, authenticated session layouts, A/B experiments, and Polymer/ytd-element lifecycle variations outside Playwright fixture harnesses.
2. **Live Gemini API, Search Grounding & Imagen Calls:** Actual network latency, rate limiting, `429`/`5xx` model fallback behavior, token truncation, and real search-grounding URI structures from Google endpoints.
3. **Real Userscript Manager Runtimes (Tampermonkey / Violentmonkey / Greasemonkey):** Real `GM_xmlhttpRequest`, `GM_getValue`/`GM_setValue`, `@grant` sandbox isolation boundaries (pertinent to `H-02`), and CSP/Trusted-Types interaction on live `youtube.com`.
4. **Real Browser Web Speech API (`speechSynthesis` & `SpeechRecognition`):** Actual OS/browser voice enumeration, queued utterance timing quirks across Chrome/Edge/macOS/Windows/Linux, and hardware microphone permission flows.
5. **Userscript & Storage Version Upgrade Migration:** In-place upgrade path from earlier `2.x` persisted storage states inside a live userscript profile across browser restarts.
6. **Real-World Network Throttling, Captive Portals & Proxy Timeouts:** Non-mocked slow connections, dropped chunked responses, and partial media buffering failures.
7. **Long-Horizon Multi-Tab & Storage Quota Stress:** Weeks-long accumulation of cached summaries, podcast transcripts/audio metadata, AI tags (`M-04`), and multi-tab broadcast coordination across dozens of simultaneous tabs.
8. **Cross-Browser Engine Compatibility (Firefox & Safari):** Playwright tests target Chromium; WebKit/Safari and Gecko/Firefox `speechSynthesis`, Shadow DOM, and userscript-manager quirks remain unverified.
9. **Nested `YouTube-Feed-Summariser/` Directory Provenance (`L-01`):** Exact historical origin, license applicability (`YouTube-Feed-Summariser/LICENSE`), and release necessity of the nested folder were not settled without owner confirmation.
10. **Third-Party Supply Chain & CDN/External Link Behaviour:** External endpoint schema drift (Wikimedia Commons, DeArrow, external image hosts) and live runtime CSP behavior outside mock fixtures.

---

## 2. Execution 4A-R2 Sandbox & Publication Constraints

1. **No Local `.git` Directory:** `/app/applet` has no `.git` repository; git commands (`git status`, `git diff`, `git commit`, `git push`) cannot run locally. Remote repository publication is performed through **AI Studio's built-in GitHub integration** (which publishes the workspace snapshot, including both retained unpublished features and new Execution 4A/4A-R2 audit/governance files — see `PUBLICATION_MANIFEST.json`).
2. **Ephemeral `/tmp/yt-checkpoints/` Artifacts Unavailable:** Temporary checkpoints reported by the prior Execution 4A session did not persist across sandbox resets and cannot be re-hashed or independently verified. Durable recovery in Execution 4A-R2 relies on `sandbox-storage/backups/snap-20261208-103124-prompt-end.tar.gz`, `snap-20261210-092303-pre-4a-r2.tar.gz`, and the final prompt-end snapshot created at 4A-R2 closeout.
3. **Strict Read-Only Application Rule:** Execution 4A-R2 prohibits modifying application code, test suites, CI workflows, `metadata.json`, or `package.json` version (`2.12.0`). Any gaps uncovered in findings `H-01`–`L-02` or Workstream C (`WC-OBS-01`) are documented for Executions `4B`–`4D`, not patched in place.
