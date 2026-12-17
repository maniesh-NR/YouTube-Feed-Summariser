# Dependency, Lockfile & Build Reproducibility Review (`Execution 4D-1`)

- **Package Manager / Lockfile:** `bun v1.4.5` (`bun.lock`, `lockfileVersion: 2`); `package-lock.json` is intentionally absent (`npm` runs scripts only).
- **Policy Guardrail:** No broad dependency upgrade campaign conducted; this document records exact observed package versions, licenses, lockfile verification, and advisory results.

---

## 1. Runtime vs. Development Dependency Inventory

Verified directly against installed `node_modules/<pkg>/package.json` and workspace import scans:

### Runtime `dependencies` (`10` packages)
| Package | `package.json` Range | Installed Version | License | Runtime Usage in Repo |
|---|---|---|---|---|
| `react` | `^19.0.1` | `19.3.1` | `MIT` | React Simulator UI (`src/*`) |
| `react-dom` | `^19.0.1` | `19.3.1` | `MIT` | React Simulator DOM mount & lightbox `createPortal` |
| `lucide-react` | `^0.546.0` | `0.546.0` | `ISC` | Simulator UI icons (`src/components/*`) |
| `@vitejs/plugin-react` | `^6.1.1` | `6.1.2` | `MIT` | Build plugin in `vite.config.ts` (build-time; template placed in `dependencies`) |
| `@tailwindcss/vite` | `^4.3.3` | `4.3.3` | `MIT` | Build plugin in `vite.config.ts` (build-time; template placed in `dependencies`) |
| `vite` | `^8.3.0` | `8.3.5` | `MIT` | Dev server & production bundler (template placed in `dependencies`) |
| `@google/genai` | `^2.4.0` | `2.31.0` | `Apache-2.0` | **Unused in code** (0 imports in `src/`, `scripts/`, or userscript; AI Studio template dependency) |
| `express` | `^4.21.2` | `4.22.3` | `MIT` | **Unused in code** (0 imports; no `server.ts`; AI Studio template dependency) |
| `dotenv` | `^17.2.3` | `17.4.2` | `BSD-2-Clause` | **Unused in code** (0 imports; AI Studio template dependency) |
| `motion` | `^12.23.24` | `12.43.0` | `MIT` | **Unused in code** (`0` imports; string mentions only in docs/test comments) |

### Development `devDependencies` (`10` packages)
| Package | `package.json` Range | Installed Version | License | Usage in Repo |
|---|---|---|---|---|
| `typescript` | `^7.0.2` | `7.0.2` | `Apache-2.0` | TypeScript checking (`npm run lint`) |
| `tsx` | `^4.21.0` | `4.23.15` | `MIT` | Node `test:unit` TypeScript test runner |
| `playwright` | `^1.64.1` | `1.64.1` | `Apache-2.0` | 5-suite E2E browser harness (`run_all_tests.js`) |
| `tailwindcss` | `^4.3.3` | `4.3.3` | `MIT` | CSS utility framework (`src/index.css`) |
| `@types/node` | `^22.14.0` | `22.20.5` | `MIT` | Type definitions |
| `@types/react` | `^19.3.0` | `19.3.0` | `MIT` | React types |
| `@types/react-dom` | `^19.3.0` | `19.3.0` | `MIT` | React DOM types |
| `@types/express` | `^4.17.21` | `4.17.25` | `MIT` | Template server types (unused) |
| `autoprefixer` | `^10.4.21` | `10.6.1` | `MIT` | PostCSS template devDep (unused directly) |
| `esbuild` | `^0.25.0` | `0.25.12` | `MIT` | Transitive/template devDep |

- **Licensing Summary:** All 20 direct packages use permissive OSI licenses (`MIT`, `Apache-2.0`, `ISC`, `BSD-2-Clause`). Zero GPL/AGPL copyleft conflicts exist.

---

## 2. Lockfile Consistency & Build Reproducibility

- **`bun install --frozen-lockfile --dry-run`:** Executed locally -> **PASS (`done` in 9.00ms)**, confirming `bun.lock` (`lockfileVersion: 2`) matches `package.json` cleanly with deterministic resolution.
- **`npm run build` (`vite build`):** Reproducible production SPA emitted into `/dist/` (`index.html` + hashed JS/CSS bundle). Standalone userscript (`/youtube-feed-summariser.user.js`) has zero build step and zero npm runtime dependencies; it ships verbatim with browser/GM APIs only.

---

## 3. Security Advisory Audit & Confirmed Finding (`DEP-OBS-01`)

- **`npm audit --json`:** Failed locally with `ENOLOCK` (expected because repository locks dependencies via `bun.lock`, not `package-lock.json`).
- **`bun audit --json`:** Executed against reachable Bun advisory feed and returned **1 High-severity advisory**:
  - **Advisory:** `GHSA-37g9-w4hg-h9qr` (`https://github.com/advisories/GHSA-37g9-w4hg-h9qr`)
  - **Package / Version:** `ws@8.22.0` (`>=8.0.0 <8.23.0`)
  - **Title:** *ws: Memory exhaustion DoS via unbounded automatic pong responses* (CWE-400 / CWE-770, CVSS `7.5` High)
  - **Dependency Path (`bun why ws`):** `ws@8.22.0` <- `@google/genai@2.31.0` <- `react-example` (root `package.json`).
  - **Actual Runtime Impact Assessment:**
    - **Userscript (`youtube-feed-summariser.user.js`):** Zero impact (uses browser native `WebSocket` and `GM_xmlhttpRequest`; bundles zero npm libraries).
    - **React Simulator (`dist/`):** Zero runtime impact (`@google/genai` has zero imports anywhere in `src/`, `scripts/`, or Vite bundles).
    - **Build/CI Host Risk:** Only exists as an unused transitive dependency inside `node_modules` installed from AI Studio template dependencies.
  - **Separately Identified Remediation Item (`DEP-OBS-01`):** Recommend removing unused template dependencies (`@google/genai`, `express`, `dotenv`, `@types/express`) or updating `ws >= 8.23.0` cleanly in a bounded post-4D-1 packaging/upgrade task with owner signoff (respecting 4D-1's prohibition against unapproved dependency upgrade campaigns and AI Studio `metadata.json` capability compatibility).
- **CI Note:** Advisory queries depend on outbound registry/advisory reachability; offline environments cannot prove newly disclosed CVEs after the audit timestamp.
