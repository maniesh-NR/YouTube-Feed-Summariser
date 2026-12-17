# Execution 4D-3A-R2 — Windows Portability Audit & Hardening Report

**Scope Boundary:** Code-level portability fixes and cross-platform regression tests were implemented and verified on Linux Node `22.24.0` + Bun `1.4.5`. Native execution on Windows 11/10 remains **pending Windows host run**.

---

## 1. Portability Vectors Audited & Hardened

| Vector | Previous Fragility | Fix Applied | Files Modified |
|---|---|---|---|
| **Windows `ENOENT`/`EINVAL` on npm/npx spawn** | `execFileSync('npm' / 'npx')` fails on Windows without `.cmd` / `shell: true` | Added exported `resolveProcessSpec(cmd, args, platform)` resolving `npm.cmd`/`npx.cmd` with `shell: true` on `win32` | `scripts/adversarial-gate.mjs` |
| **ESM Entrypoint Check on `win32`** | `import.meta.url === \`file://${process.argv[1]}\`` fails on Windows backslashes (`D:\...`) and drive-letter casing | Replaced with `fileURLToPath(import.meta.url)` + `path.resolve(...)` + case-insensitive `win32` comparison | `test_simulator_ui.js`, `scripts/adversarial-gate.mjs`, `scripts/release-integrity.mjs`, `scripts/harness-memory.mjs` |
| **Tar List & CRLF Parsing** | `.split('\n')` left `\r` trailing bytes in `tar -tzf`, child output, and JSONL logs on Windows/bsdtar | Replaced with `.split(/\r?\n/)` and `.replace(/\\/g, '/')` across archive listings and log parsers | `scripts/sandbox-backup.mjs`, `scripts/adversarial-gate.mjs`, `scripts/harness-memory.mjs` |
| **Path Traversal & Windows Drive Paths** | `startsWith` string prefix check weak across mixed separators / drive boundaries | Replaced `validateSafeRelPath` containment with `path.relative()` root traversal check | `scripts/sandbox-backup.mjs` |
| **Windows `EBUSY` on `fs.rmSync`** | Immediate throw if Windows Defender/indexer holds transient handle on temp dir | Added `{ recursive: true, force: true, maxRetries: 3, retryDelay: 50 }` | `scripts/sandbox-backup.mjs` |
| **UNIX-Only `clean` Script** | `"clean": "rm -rf ..."` fails on `cmd.exe` | Replaced with `node -e` `fs.rmSync(..., { recursive: true, force: true })` | `package.json` |
| **Line-Ending Drift Across OS (`sourceManifestDigest`)** | Git `core.autocrlf=true` on Windows rewrites LF files to CRLF, changing `sourceManifestDigest` & `bun.lock` SHA-256 | Added `.gitattributes` enforcing `* text=auto eol=lf`, CRLF for `*.ps1`/`*.bat`/`*.cmd`, and binary treatment for archives/assets | `.gitattributes` |

---

## 2. Automated Portability Regression Suite

- Added **Test `4D-3A-R2.2`** in `src/utils/harness-verification.test.ts` verifying:
  - `resolveProcessSpec('npm', ['run', 'build'], 'win32')` -> `{ command: 'npm.cmd', shell: true }` vs `'linux'` -> `{ command: 'npm', shell: false }`
  - `defaultRunCheck` CRLF (`\r\n`) parsing
  - `listArchiveMembers` / `computeLineDelta` backslash & CRLF normalization
  - `.gitattributes` LF enforcement + `*.ps1 eol=crlf`
  - Cross-platform `clean` script in `package.json` and `fileURLToPath` usage in `test_simulator_ui.js`
- **Honest Disclosure:** Runtime verification on actual Windows `pwsh.exe` / `cmd.exe` / Windows bsdtar / Windows Defender belongs to the Windows host completion step in `EXECUTION_4D_3B_OPENCODE_PROMPT.md`.
