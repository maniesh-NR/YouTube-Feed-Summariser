# Execution 4D-2 — Artifact Classification & Archive Separation Plan (`PUB-OBS-02`)

## 1. Current Local Archive Inventory (Pre-Closeout)
- **Active archive directory:** `sandbox-storage/backups/`
- **Retained snapshot archives (FIFO cap `30`):** `30` `.tar.gz` files totaling **`418,745,614` bytes (`~399.35 MiB`)** (spanning `snap-20261130-091925-prompt-end` through `snap-20261216-125257-pre-4d-2`).
- **Exclusion invariant:** Future backups exclude `sandbox-storage/quarantine/` (via `workflow-policy.json` & `scripts/sandbox-backup.mjs`), preventing the 7.83 MiB raw attachment pastes from bloating new prompt-end snapshots.

---

## 2. Six-Class Artifact Taxonomy (`Section 10`)

| Class | Category | Concrete Workspace Paths | Publishable to GitHub `main`? | Included in `sourceManifestDigest`? |
|---|---|---|---|---|
| **A** | Required publishable application files | `youtube-feed-summariser.user.js`, `src/App.tsx`, `src/components/*`, `src/utils/userscript-helpers.ts`, `src/utils/simulator-storage.ts`, `src/utils/clipboard.ts`, `src/index.css`, `src/main.tsx`, `index.html`, `package.json`, `bun.lock`, `metadata.json`, `tsconfig.json`, `vite.config.ts`, `LICENSE`, `YouTube-Feed-Summariser/*`, `.github/workflows/ci.yml`, `.gitignore`, `.env.example`, `scripts/*.mjs`, `scripts/*.ps1` | **Yes** | **Yes** |
| **B** | Publishable tests and documentation | `README.md`, `PROJECT_MEMORY.md`, `WORKFLOW.md`, `update_memory.py`, `src/utils/*.test.ts`, `harness.js`, `shim.js`, `watch.js`, `run_all_tests.js`, `test_*.js` | **Yes** | **Yes** |
| **C** | Publishable sanitized verification evidence | `sandbox-storage/memory/execution-manifest.json`, `roadmap.json`, `workflow-policy.json`, sanitized reports & acceptance JSONs under `sandbox-storage/reviews/` | **Yes** | **Yes** *(except volatile `state.json`, `episodes.jsonl`, `consensus-ledger.json`, `PUBLICATION_MANIFEST.json`, `RECOVERY_METADATA.md`)* |
| **D** | Private recovery archives & mutable local ledgers | `sandbox-storage/backups/*.tar.gz`, `sandbox-storage/backups/*.json`, mutable `state.json`, `episodes.jsonl`, `consensus-ledger.json` | **NO** | **No** *(tarballs ignored via `.gitignore` & `MANIFEST_EXCLUSION_PATTERNS`)* |
| **E** | Sensitive quarantined historical artifacts | `sandbox-storage/quarantine/aistudio-attachments/*` (`12` moved uploads) | **NO** | **No** *(ignored via `.gitignore` & `MANIFEST_EXCLUSION_PATTERNS`)* |
| **F** | Temporary or regenerable artifacts | `node_modules/`, `dist/`, `build/`, `coverage/`, `.playwright-cli/`, `.tempmediaStorage/`, `.aistudio/`, `.env*` (other than `.env.example`) | **NO** | **No** *(ignored via `.gitignore` & `MANIFEST_EXCLUSION_PATTERNS`)* |

---

## 3. Off-Box Durability Limitation Statement
- No external durable bucket/S3/private remote destination is mounted inside the AI Studio sandbox container.
- All `.tar.gz` archives are strictly preserved locally in `sandbox-storage/backups/` with SHA-256 verification and never deleted by automation; off-box durable storage requires the owner to export or archive `sandbox-storage/backups/` and `sandbox-storage/quarantine/` outside the container before recycling.
