# Execution 4D-3B — Host-Assisted Compatibility Readiness & Handoff

- **Handoff Status:** Code & scripts ready (`scripts/host-compat-verify.mjs`, `scripts/run-host-compat.ps1`, `tests/C-01..C-19`). **Actual 4D-3B campaign NOT YET STARTED** (intentionally deferred per Execution `4D-3A-R2` scope).
- **Authoritative Version:** `2.12.0` (locked)
- **Local Prerequisites Met:** `182/182` unit tests, `0` npm/bun audit vulnerabilities, clean `127.0.0.1` loopback dev server default, Windows script portability hardened (`npm.cmd`/`npx.cmd`, `.gitattributes`, CRLF handling, `clean` script).

---

## 1. Windows Host Entry Order

1. Complete **Part A** in `EXECUTION_4D_3B_OPENCODE_PROMPT.md` first (Windows hardware/tool preflight, off-box backup verification + optional owner `Downloads/` scan, clean Git checkout + `git rm --cached` on `snap-20261115`, push draft PR branch `fix/4d-3a-r2-publication-and-dependency-security`, obtain **green** GitHub Actions CI run).
2. Review `HISTORICAL_PRIVACY_DECISION.md` (`4D-3C`) and rotate the `Paste_October_29` Data API v3 key if owner-provisioned before making final repo history public.
3. Only after remote CI is green on the clean PR/main baseline, begin **Part B (Execution `4D-3B`)** using isolated browser profiles:
   - `.\scripts\run-host-compat.ps1 -Browser none -DryRun`
   - `.\scripts\run-host-compat.ps1 -Browser chrome -ProbeGemini -Interactive`
   - `.\scripts\run-host-compat.ps1 -Browser edge -Interactive`
   - `.\scripts\run-host-compat.ps1 -Browser firefox -Interactive`

---

## 2. Updated `C-01..C-19` Verification Highlights

- **Security & Isolation (`C-01..C-05`):** Verify Tampermonkey & Violentmonkey `@connect` allowlists, real `GM_xmlhttpRequest.abort()` teardown on Esc/Close (`H-04`), and page-context rejection of test harness hooks.
- **YouTube Live DOM & Navigation (`C-07..C-11`, `C-19`):** Live seek `[MM:SS]`, Home/Watch/Shorts SPA transitions, fullscreen dock suppression, `DeArrow` compatibility, `"ⓘ AI: synthetic media"` watermark, and `0` Trusted Types / CSP errors.
- **Live Gemini & Export Suite (`C-12..C-18`):** Live summarize/translate/fact-check, Live Q&A WebSocket, Commons lookup, OS TTS Pause/Resume, and **one-click `Copy Markdown Bundle`** (`C-18`) in both the Export menu (`.yt-export-copy-md-btn`) and Readability modal (`.yt-readability-copy-md-btn`).
- **Sanitized Output Target:** `sandbox-storage/reviews/execution-4d-3b/HOST_COMPAT_RUN_RESULT.json` (never write live API keys, query URLs, or personal browser profiles into the repository).
