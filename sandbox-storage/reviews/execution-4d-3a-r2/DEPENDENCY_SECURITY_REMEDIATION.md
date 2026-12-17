# Execution 4D-3A-R2 — Dependency & Dev-Server Security Remediation

- **Advisory Remediated:** `GHSA-p4f5-76q4-ffq7` (`CVE-2026-140097` — Vite critical dev-server vulnerability affecting `vite >=8.3.0 <8.3.7`)
- **Application Version:** `2.12.0` (unchanged)

---

## 1. Before vs. After Dependency & Audit Evidence

| Item | Before (`4D-3A-R1` / `f814b162`) | After (`4D-3A-R2`) |
|---|---|---|
| `package.json` `"vite"` spec | `^8.3.5` (pinned/resolved `8.3.5`) | `^8.4.4` |
| Resolved `node_modules/vite/package.json` | `8.3.5` | `8.4.4` |
| Resolved `node_modules/rolldown/package.json` | `1.2.15` | `1.5.1` |
| `bun.lock` SHA-256 | `6757d8c30bded2aa714d1de35e813c004ee17f5589d8261da6eda11bee6fae7f` | `d1f4a07b1b30966c50ad581b437104c5aefe3c3db649da5640f8fff41371e8e2` |
| `bun audit --json` result | Reported `GHSA-p4f5-76q4-ffq7` (critical) | `{}` (`exit 0`, **`0` advisories**) |
| `bun install --frozen-lockfile` | Passed against old lockfile | Passed cleanly against regenerated lockfile |

---

## 2. Development Server Loopback Hardening (`127.0.0.1` Default)

To avoid unnecessarily binding `0.0.0.0` on developer laptops while keeping AI Studio cloud previews functional:

1. **`vite.config.ts` (`resolveDefaultDevHost(env)`):**
   - Explicit override: returns `env.VITE_DEV_HOST.trim()` when non-empty.
   - Managed preview sandbox detection (`env.K_SERVICE || env.APPLET_ID || env.GOOGLE_RUNTIME`): returns `'0.0.0.0'` so AI Studio preview iframe routing on port `3000` stays reachable.
   - Standard local workstations & CI (`env` without cloud markers): defaults strictly to `'127.0.0.1'`.
2. **`package.json` Scripts:**
   - `"dev": "vite --port=3000"` (uses `resolveDefaultDevHost()` — loopback `'127.0.0.1'` on Windows/macOS/Linux laptops; `'0.0.0.0'` inside AI Studio runtime)
   - `"dev:local": "vite --port=3000 --host=127.0.0.1"`
   - `"dev:aistudio": "vite --port=3000 --host=0.0.0.0"`
3. **E2E Harness Alignment (`test_simulator_ui.js`):**
   - Serves Vite preview explicitly on `127.0.0.1:3000` during offline Playwright simulator verification.
4. **Regression Test Coverage (`src/utils/harness-verification.test.ts`, Test `4D-3A-R2.1`):**
   - Asserts `vite >= 8.4.4`, `rolldown >= 1.5.1`, `resolveDefaultDevHost({}) === '127.0.0.1'`, managed sandbox detection (`APPLET_ID`, `K_SERVICE`, `GOOGLE_RUNTIME`), and explicit `VITE_DEV_HOST` override.
