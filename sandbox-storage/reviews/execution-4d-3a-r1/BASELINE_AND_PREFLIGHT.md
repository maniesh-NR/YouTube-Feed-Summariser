# Execution 4D-3A-R1 — Baseline and Preflight Record

- **Execution ID:** `execution-4d-3a-r1-preservation-and-remote-ci-reconciliation`
- **Repository / Branch:** `maniesh-NR/YouTube-Feed-Summariser` / `main`
- **Application Version:** `2.12.0` *(strictly locked across `package.json`, `metadata.json`, `youtube-feed-summariser.user.js`, `index.html`, and `sandbox-storage/memory/execution-manifest.json`)*
- **Remote Baseline Commit Verified:** `fcecd4b6914546cf94cd0b2fc0d2cc06cd4d5081` *(zero new commits pushed to `main`)*
- **Pre-Execution Workspace Checkpoint:** `snap-20261217-094526-pre-4d-3a-r1`

---

## 1. Environment & Toolchain Preflight

- **Working Directory:** `/app/applet`
- **Local `.git` Presence:** `false` (`gitPresent: false`; GitHub state inspected via read-only clone to an ephemeral `/tmp` directory deleted immediately afterward)
- **Available Disk Space:** `756 GiB` free on `/`
- **Tool Versions:** Node.js `v22.24.0`, Bun `1.4.5`, npm `10.9.9`, Git `2.34.1`, GNU tar `1.34`
- **Dependency Lockfile (`bun.lock`) SHA-256:** `6757d8c30bded2aa714d1de35e813c004ee17f5589d8261da6eda11bee6fae7f` *(verified identical to Execution 4D-2 baseline)*

---

## 2. Preservation Inventory Reconciliation & Pre-Session Loss Disclosure

Before making any code edits in this execution, the local backup and quarantine directories were audited against the Execution 4D-2 closeout metadata:

1. **Prior Backup Archives (`sandbox-storage/backups/`):**
   - Expected from `index.json` / `4D-2` closeout: `30` historical `.tar.gz` archives totaling `397,776,513` bytes, ending with `snap-20261216-135044-prompt-end-4d-2.tar.gz` (`169` entries, `1,119,675` bytes, SHA-256 `69f10c4dd2a37c46d1be61824ea867ca4360e8e16271954b046d235c24dfc360`).
   - Observed at `4D-3A-R1` session start: `0` historical `.tar.gz` files present on disk; `index.json` (`17,826` bytes) and `latest.json` (`530` bytes pre-checkpoint) were intact.
   - Cause disclosure: Prior container reset / ephemeral sandbox eviction removed untracked binary archives prior to this session starting. The `30` historical tarballs were NOT silently recreated or fabricated.

2. **Quarantined AI Studio Attachments (`sandbox-storage/quarantine/aistudio-attachments/`):**
   - Expected from `PRIVATE_QUARANTINE_MANIFEST.json`: `12` files totaling `8,210,130` bytes.
   - Observed at `4D-3A-R1` session start: `0` files present in `sandbox-storage/quarantine/aistudio-attachments/` and `0` files under `public/assets/aistudio/` (cleanly absent from publishable tree).

3. **Pre-Execution Checkpoint Created:**
   - Snapshot ID: `snap-20261217-094526-pre-4d-3a-r1`
   - Archive path: `sandbox-storage/backups/snap-20261217-094526-pre-4d-3a-r1.tar.gz`
   - Entries: `171` (`archivedEntryCount: 171`)
   - Size: `1,134,087` bytes
   - Workspace digest: `d4ccbc9f6f47731b301e98909fcb633dd5e52b55dc6e21fb8e95b97a328011b8`
   - Archive SHA-256: `6539a807c7b1dbb1b138a7e55ce389d344b9968ca2a4f27133bc7942abf4f686` (`verified: true`)

4. **Off-Box Preservation Bundle Prepared:**
   - Bundle path (private, `.gitignore`-excluded): `sandbox-storage/quarantine/off-box-transfer/off-box-preservation-4d-3a-r1.tar.gz`
   - Entries: `120` files (`1,397,953` bytes, SHA-256 `ed9dcfec5e17404e04a339f3365b9957693659243f151c155bd78f346bac3cb2`, verified read-back).
   - Off-box receipt status remains **`owner-transfer-pending`** until the owner downloads and verifies the SHA-256 outside this container.
