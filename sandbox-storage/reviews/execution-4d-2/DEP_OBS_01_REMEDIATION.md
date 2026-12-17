# Execution 4D-2 — `DEP-OBS-01` Dependency Remediation & Audit Report

- **Advisory IDs:** `GHSA-37g9-w4hg-h9qr` / `CVE-2026-140009` (`ws` `< 8.23.0` — Memory exhaustion DoS via unbounded automatic pong responses, CVSS `7.5` High)
- **Prior Affected Dependency Path (4D-1):** `ws@8.22.0` <- `@google/genai@2.31.0` <- `package.json` (`"@google/genai": "^2.4.0"`)
- **Authoritative Version Check:** `package.json` remains locked at **`2.12.0`**.

---

## 1. Usage Investigation Before Removal
1. Searched all workspace files (`src/`, `scripts/`, `youtube-feed-summariser.user.js`, `vite.config.ts`, `test_*.js`):
   - **Zero (`0`) imports or references** to `@google/genai` or `ws` across runtime, tests, build plugins, or scripts.
   - Userscript (`youtube-feed-summariser.user.js`) has zero npm runtime dependencies and uses browser native `WebSocket` and `GM_xmlhttpRequest`.
   - React Simulator (`src/`) uses static preview simulation and has zero `@google/genai` SDK imports.
   - Note AI Studio container metadata (`metadata.json`) retains `MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API` independently of npm runtime dependencies; compilation (`compile_applet` / `vite build`) was verified unaffected after removal.

## 2. Narrowly Scoped Remediation Applied (Preferred Option #1)
1. Removed `"@google/genai": "^2.4.0"` from root `/package.json` `dependencies` without performing any unrelated package upgrade campaign.
2. Regenerated `/bun.lock` cleanly via `bun install`.
3. Verified deterministic lockfile hash change:
   - **4D-1 `bun.lock` SHA-256:** `281400e90649b6f7d2f8b192b048f8e6bd621005d5f03d95d0b3e98f6ec7e660`
   - **4D-2 `bun.lock` SHA-256:** `6757d8c30bded2aa714d1de35e813c004ee17f5589d8261da6eda11bee6fae7f`

## 3. Post-Remediation Verification
- **`bun why ws`:** Returns no dependency path (`ws` removed completely from installed `node_modules` and `bun.lock`).
- **`bun audit --json`:** Returns `{}` (**`0` security advisories**).
- **`bun install --frozen-lockfile --dry-run`:** Passes cleanly.
- **`npm run lint` & `npm run build` & `compile_applet`:** Pass cleanly with `0` errors.
- **Disposition:** **`DEP-OBS-01` -> Resolved with evidence.**
