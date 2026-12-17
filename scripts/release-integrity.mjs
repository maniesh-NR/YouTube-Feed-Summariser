#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(process.cwd());

export const BLOCKED_OR_INACTIVE_EXECUTION_STATUSES = new Set([
  'blocked',
  'blocked-in-preflight',
  'blocked-in-preflight-awaiting-4a-r2-publication',
  'halted',
  'halted-in-preflight-superseded',
  'partial',
  'partially_completed',
  'failed',
  'rejected',
  'superseded'
]);

export const COMPLETABLE_EXECUTION_STATUSES = new Set([
  'active',
  'in_progress',
  'ready_for_verification',
  'completed',
  'completed-locally-verified'
]);

export const VALID_CRITERION_STATUSES = new Set([
  'passed',
  'verified',
  'implemented-and-locally-verified',
  'failed',
  'blocked',
  'pending',
  'open',
  'skipped',
  'not_executed'
]);

export const PASSING_CRITERION_STATUSES = new Set([
  'passed',
  'verified',
  'implemented-and-locally-verified'
]);

export const MANIFEST_EXCLUSION_PATTERNS = [
  'node_modules/**',
  'dist/**',
  'coverage/**',
  '.git/**',
  '.playwright-cli/**',
  '.tempmediaStorage/**',
  '.aistudio/**',
  'sandbox-storage/backups/**',
  'sandbox-storage/quarantine/**',
  'public/assets/aistudio/**',
  'sandbox-storage/memory/state.json',
  'sandbox-storage/memory/episodes.jsonl',
  'sandbox-storage/reviews/consensus-ledger.json',
  'sandbox-storage/reviews/**/PUBLICATION_MANIFEST.json',
  'sandbox-storage/reviews/**/RECOVERY_METADATA.md'
];

export function readJsonSafe(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return fallback;
  }
}

export function sha256Buffer(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

export function sha256FileSafe(filePath) {
  try {
    return sha256Buffer(fs.readFileSync(filePath));
  } catch {
    return null;
  }
}

export function isPlainObject(val) {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

export function collectManifestFiles(rootDir = DEFAULT_ROOT) {
  const root = path.resolve(rootDir);
  const included = new Set();

  const walk = (relDir) => {
    const absDir = path.join(root, relDir);
    if (!fs.existsSync(absDir)) return;
    const entries = fs.readdirSync(absDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      if (
        rel === 'sandbox-storage/backups' ||
        rel === 'sandbox-storage/quarantine' ||
        rel === 'public/assets/aistudio' ||
        rel === 'sandbox-storage/memory/state.json' ||
        rel === 'sandbox-storage/memory/episodes.jsonl' ||
        rel === 'sandbox-storage/reviews/consensus-ledger.json' ||
        entry.name === 'PUBLICATION_MANIFEST.json' ||
        entry.name === 'RECOVERY_METADATA.md' ||
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === 'coverage' ||
        entry.name === '.git' ||
        entry.name === '.playwright-cli' ||
        entry.name === '.tempmediaStorage' ||
        entry.name === '.aistudio'
      ) {
        continue;
      }
      if (entry.isDirectory()) {
        walk(rel);
      } else if (entry.isFile()) {
        included.add(rel);
      }
    }
  };

  // Top-level tracked project files (deterministic sorted order)
  if (fs.existsSync(root)) {
    const topEntries = fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of topEntries) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === 'coverage' ||
        entry.name === '.git' ||
        entry.name === '.playwright-cli' ||
        entry.name === '.tempmediaStorage' ||
        entry.name === '.aistudio'
      ) {
        continue;
      }
      if (entry.isFile()) {
        included.add(entry.name);
      }
    }
  }

  for (const dir of ['src', 'scripts', '.github', 'YouTube-Feed-Summariser', 'public', 'sandbox-storage/memory', 'sandbox-storage/reviews']) {
    walk(dir);
  }

  return Array.from(included).sort((a, b) => a.localeCompare(b));
}

export function computeSourceManifestDigest(rootDir = DEFAULT_ROOT) {
  const root = path.resolve(rootDir);
  const files = collectManifestFiles(root);
  const hash = crypto.createHash('sha256');
  for (const rel of files) {
    const full = path.join(root, rel);
    const contentHash = sha256FileSafe(full);
    hash.update(rel);
    hash.update('\0');
    hash.update(contentHash || 'missing');
    hash.update('\n');
  }
  return {
    sourceManifestDigest: hash.digest('hex'),
    sourceFileCount: files.length,
    excludedPatterns: [...MANIFEST_EXCLUSION_PATTERNS]
  };
}

export function detectGitIdentity(rootDir = DEFAULT_ROOT) {
  const root = path.resolve(rootDir);
  const gitDir = path.join(root, '.git');
  if (!fs.existsSync(gitDir)) {
    return { gitRepositoryPresent: false, gitCommitSha: null, gitDirty: null };
  }
  try {
    const sha = execFileSync('git', ['rev-parse', 'HEAD'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    }).trim();
    const statusOut = execFileSync('git', ['status', '--porcelain'], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe']
    }).trim();
    return {
      gitRepositoryPresent: true,
      gitCommitSha: /^[0-9a-f]{40}$/i.test(sha) ? sha.toLowerCase() : null,
      gitDirty: statusOut.length > 0
    };
  } catch {
    return { gitRepositoryPresent: true, gitCommitSha: null, gitDirty: null };
  }
}

export function classifyBaselineReference(rawRef) {
  if (!rawRef || typeof rawRef !== 'string' || !rawRef.trim()) {
    return { raw: null, kind: 'unspecified', gitCommitSha: null, localSnapshotId: null };
  }
  const trimmed = rawRef.trim();
  if (/^[0-9a-f]{40}$/i.test(trimmed)) {
    return {
      raw: trimmed,
      kind: 'git-commit',
      gitCommitSha: trimmed.toLowerCase(),
      localSnapshotId: null
    };
  }
  if (trimmed.startsWith('snap-')) {
    return {
      raw: trimmed,
      kind: 'local-snapshot',
      gitCommitSha: null,
      localSnapshotId: trimmed
    };
  }
  return {
    raw: trimmed,
    kind: 'other',
    gitCommitSha: null,
    localSnapshotId: null
  };
}

export function computeCandidateIdentity(options = {}) {
  const rootDir = path.resolve(options.rootDir || DEFAULT_ROOT);
  const storageRoot = path.resolve(options.storageRoot || path.join(rootDir, 'sandbox-storage'));
  const manifestInfo = computeSourceManifestDigest(rootDir);
  const pkg = readJsonSafe(path.join(rootDir, 'package.json'), {});
  const lockfilePath = path.join(rootDir, 'bun.lock');
  const lockfileSha256 = sha256FileSafe(lockfilePath);
  const git = detectGitIdentity(rootDir);
  const state = readJsonSafe(path.join(storageRoot, 'memory', 'state.json'), {});
  const latestBackup = readJsonSafe(path.join(storageRoot, 'backups', 'latest.json'), null);
  const backupMeta = latestBackup || state?.lastBackup || null;
  const pubMeta = readJsonSafe(path.join(storageRoot, 'memory', 'execution-manifest.json'), {})?.publicationState || {};

  return {
    schemaVersion: '1.0.0',
    sourceManifestDigest: manifestInfo.sourceManifestDigest,
    sourceFileCount: manifestInfo.sourceFileCount,
    excludedPatterns: manifestInfo.excludedPatterns,
    lockfilePath: fs.existsSync(lockfilePath) ? 'bun.lock' : null,
    lockfileSha256,
    packageVersion: typeof pkg?.version === 'string' ? pkg.version : null,
    gitRepositoryPresent: git.gitRepositoryPresent,
    gitCommitSha: git.gitCommitSha,
    gitDirty: git.gitDirty,
    localCheckpointId: backupMeta?.id || null,
    localArchiveSha256: backupMeta?.archiveSha256 || null,
    localWorkspaceDigest: backupMeta?.workspaceDigest || null,
    baselineReference: classifyBaselineReference(options.baselineCommit),
    verificationTargetIdentity: options.verificationTargetIdentity || null,
    evaluatedAt: options.evaluatedAt || new Date().toISOString(),
    publicationStatus:
      git.gitRepositoryPresent && git.gitCommitSha && !git.gitDirty
        ? (pubMeta.publicationStatus || 'published-unverified-remote')
        : (pubMeta.publicationStatus || 'publication-pending'),
    remoteCiStatus: pubMeta.remoteCiStatus || 'historical-3e-only',
    releaseApprovalStatus: pubMeta.releaseApprovalStatus || 'blocked-pending-release-requirements'
  };
}

export function verifyVersionConsistency(rootDir = DEFAULT_ROOT, options = {}) {
  const root = path.resolve(rootDir);
  const storageRoot = path.resolve(options.storageRoot || path.join(root, 'sandbox-storage'));
  const errors = [];
  const versions = {};

  const pkg = readJsonSafe(path.join(root, 'package.json'), null);
  if (!pkg || typeof pkg.version !== 'string' || !pkg.version.trim()) {
    errors.push('package.json missing valid "version" string.');
  } else {
    versions.packageJson = pkg.version.trim();
  }

  const metadata = readJsonSafe(path.join(root, 'metadata.json'), null);
  if (metadata && typeof metadata.description === 'string') {
    const descMatch = metadata.description.match(/\bv(\d+\.\d+\.\d+)\b/);
    versions.metadataDescription = descMatch ? descMatch[1] : null;
    if (!descMatch) {
      errors.push('metadata.json description missing expected vX.Y.Z version tag.');
    }
  } else {
    errors.push('metadata.json missing or unreadable.');
  }

  const userscriptPath = path.join(root, 'youtube-feed-summariser.user.js');
  if (fs.existsSync(userscriptPath)) {
    const usSrc = fs.readFileSync(userscriptPath, 'utf8');
    const headerMatch = usSrc.match(/^\/\/\s*@version\s+([^\s]+)/m);
    const configMatch = usSrc.match(/version:\s*['"]([^'"]+)['"]/);
    versions.userscriptHeader = headerMatch ? headerMatch[1].trim() : null;
    versions.userscriptConfig = configMatch ? configMatch[1].trim() : null;
    if (!versions.userscriptHeader) errors.push('youtube-feed-summariser.user.js missing // @version header.');
    if (!versions.userscriptConfig) errors.push('youtube-feed-summariser.user.js missing CONFIG.version string.');
  } else {
    errors.push('youtube-feed-summariser.user.js not found.');
  }

  const indexHtmlPath = path.join(root, 'index.html');
  if (fs.existsSync(indexHtmlPath)) {
    const html = fs.readFileSync(indexHtmlPath, 'utf8');
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    if (!titleMatch || (metadata?.name && titleMatch[1].trim() !== metadata.name.trim())) {
      errors.push(`index.html <title> must match metadata.json name ("${metadata?.name || 'unknown'}").`);
    }
    const metaDescMatch = html.match(/<meta\s+name=["']description["'][^>]*content=["'][^"']*\bv(\d+\.\d+\.\d+)\b/i);
    const ogDescMatch = html.match(/<meta\s+property=["']og:description["'][^>]*content=["'][^"']*\bv(\d+\.\d+\.\d+)\b/i);
    versions.indexHtmlDescription = metaDescMatch ? metaDescMatch[1] : null;
    versions.indexHtmlOgDescription = ogDescMatch ? ogDescMatch[1] : null;
    if (!versions.indexHtmlDescription) {
      errors.push('index.html <meta name="description"> missing expected vX.Y.Z version string.');
    }
    if (!versions.indexHtmlOgDescription) {
      errors.push('index.html <meta property="og:description"> missing expected vX.Y.Z version string.');
    }
  } else {
    errors.push('index.html not found.');
  }

  const manifest = readJsonSafe(path.join(storageRoot, 'memory', 'execution-manifest.json'), null);
  if (manifest && typeof manifest.authoritativeVersion === 'string') {
    versions.executionManifest = manifest.authoritativeVersion.trim();
  } else if (options.requireManifestVersion !== false && manifest) {
    errors.push('execution-manifest.json missing authoritativeVersion.');
  }

  const expectedVersion = options.expectedVersion || versions.executionManifest || versions.packageJson || null;
  if (expectedVersion) {
    for (const [label, found] of Object.entries(versions)) {
      if (found && found !== expectedVersion) {
        errors.push(`Version mismatch in ${label}: expected "${expectedVersion}", found "${found}".`);
      }
    }
  } else {
    errors.push('Unable to determine authoritative expectedVersion.');
  }

  return {
    ok: errors.length === 0,
    expectedVersion,
    versions,
    errors
  };
}

export function verifyCiWorkflowConfig(rootDir = DEFAULT_ROOT) {
  const root = path.resolve(rootDir);
  const wfPath = path.join(root, '.github', 'workflows', 'ci.yml');
  const errors = [];
  const warnings = [];

  if (!fs.existsSync(wfPath)) {
    return {
      ok: false,
      workflowPath: '.github/workflows/ci.yml',
      errors: ['Missing .github/workflows/ci.yml'],
      warnings
    };
  }

  const raw = fs.readFileSync(wfPath, 'utf8');
  const lines = raw.split(/\r?\n/);

  // Structural YAML validation for workflow invariants (never brittle line-grep alone)
  if (!/^on:\s*$/m.test(raw)) errors.push('ci.yml missing top-level "on:" trigger mapping.');
  if (/pull_request_target\b/.test(raw)) errors.push('ci.yml must not use privileged pull_request_target trigger.');
  if (!/^permissions:\s*\n\s+contents:\s*read\b/m.test(raw)) {
    errors.push('ci.yml must explicitly restrict permissions to "contents: read".');
  }
  if (/write-all|secrets\.|GITHUB_TOKEN/.test(raw) && !/permissions:\s*\n\s+contents:\s*read\b/m.test(raw)) {
    errors.push('ci.yml uses elevated token permissions.');
  }

  // Parse steps `- name:` / `uses:` / `run:` inside `jobs.verify.steps`
  const steps = [];
  let inSteps = false;
  let stepsIndent = -1;
  let currentStep = null;

  for (const line of lines) {
    if (!line.trim() || line.trim().startsWith('#')) continue;
    const indent = line.search(/\S/);
    const trimmed = line.trim();

    if (/^steps:\s*$/.test(trimmed)) {
      inSteps = true;
      stepsIndent = indent;
      continue;
    }

    if (inSteps) {
      if (indent <= stepsIndent && !trimmed.startsWith('-')) {
        if (currentStep) steps.push(currentStep);
        currentStep = null;
        inSteps = false;
        continue;
      }
      if (trimmed.startsWith('- ')) {
        if (currentStep) steps.push(currentStep);
        currentStep = {};
        const afterDash = trimmed.slice(2).trim();
        const kv = afterDash.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
        if (kv) currentStep[kv[1]] = kv[2];
      } else if (currentStep) {
        const kv = trimmed.match(/^([a-zA-Z0-9_-]+):\s*(.*)$/);
        if (kv) currentStep[kv[1]] = kv[2];
      }
    }
  }
  if (currentStep) steps.push(currentStep);

  if (steps.length === 0) {
    errors.push('ci.yml contains no parsed workflow steps under jobs.verify.steps.');
  }

  const runCommands = steps.map((s) => String(s.run || '')).filter(Boolean);
  const usesActions = steps.map((s) => String(s.uses || '')).filter(Boolean);

  if (!runCommands.some((r) => /bun install --frozen-lockfile/.test(r))) {
    errors.push('ci.yml must install dependencies via "bun install --frozen-lockfile".');
  }

  if (!runCommands.some((r) => /verify:integrity|release-integrity\.mjs/.test(r))) {
    errors.push('ci.yml must invoke repository integrity verification (verify:integrity).');
  }

  // Must invoke execution-aware gate (either bare `harness:gate` now execution-aware or explicit `harness:gate:release` / `--execution=` / `--current`),
  // AND must NOT hardcode historical `--stage=stage-5-offline-export-bundle` as the primary release gate!
  const gateInvocations = runCommands.filter((r) => /harness:gate|adversarial-gate\.mjs/.test(r));
  if (gateInvocations.length === 0) {
    errors.push('ci.yml missing harness:gate invocation.');
  } else {
    for (const cmd of gateInvocations) {
      if (/--stage[=\s]+stage-5/.test(cmd)) {
        errors.push('ci.yml must not verify historical stage-5-offline-export-bundle as the CI release gate.');
      }
      if (/--skip-e2e|--reduced/.test(cmd)) {
        errors.push('ci.yml must not run harness:gate in reduced or --skip-e2e mode.');
      }
    }
    if (!gateInvocations.some((cmd) => /harness:gate:release|--current|--execution=/.test(cmd))) {
      errors.push('ci.yml gate step should explicitly target current release/execution (--current, harness:gate:release, or --execution=).');
    }
  }

  if (runCommands.some((r) => /sandbox-backup\.mjs\s+--verify/.test(r))) {
    errors.push('ci.yml must not depend on local-only sandbox-storage/backups/*.tar.gz archives.');
  }

  if (!usesActions.some((u) => /^actions\/upload-artifact@/.test(u))) {
    errors.push('ci.yml should upload verification/diagnostic artifacts via actions/upload-artifact.');
  }

  for (const act of usesActions) {
    const cleanAct = act.replace(/\s+#.*$/, '').trim();
    const [, ref] = cleanAct.split('@');
    if (ref && !/^[0-9a-f]{40}$/i.test(ref.trim())) {
      warnings.push(`Action "${cleanAct}" uses tag "@${ref}" rather than immutable 40-char commit SHA (GitHub SHA lookup unavailable offline).`);
    }
  }

  if (steps.some((s) => /bun-version:\s*latest/.test(String(s['bun-version'] || '')) || /\bbun-version:\s*latest\b/.test(raw))) {
    errors.push('ci.yml must pin a concrete bun-version rather than floating "latest".');
  }

  return {
    ok: errors.length === 0,
    workflowPath: '.github/workflows/ci.yml',
    parsedStepsCount: steps.length,
    usesActions,
    runCommands,
    errors,
    warnings
  };
}

export function verifyBackupManifestIntegrity(rootDir = DEFAULT_ROOT, options = {}) {
  const root = path.resolve(rootDir);
  const storageRoot = path.resolve(options.storageRoot || path.join(root, 'sandbox-storage'));
  const backupsDir = path.join(storageRoot, 'backups');
  const indexPath = path.join(backupsDir, 'index.json');
  const latestPath = path.join(backupsDir, 'latest.json');
  const requireArchives = Boolean(options.requireArchives);
  const errors = [];

  if (!fs.existsSync(indexPath) && !fs.existsSync(latestPath)) {
    if (requireArchives) {
      errors.push('Missing sandbox-storage/backups/index.json and latest.json.');
    }
    return {
      ok: errors.length === 0,
      archivesChecked: 0,
      localArchivesPresent: false,
      errors
    };
  }

  const index = readJsonSafe(indexPath, null);
  const latest = readJsonSafe(latestPath, null);

  if (fs.existsSync(indexPath) && (!isPlainObject(index) || !Array.isArray(index.backups))) {
    errors.push('Malformed sandbox-storage/backups/index.json.');
  }
  if (fs.existsSync(latestPath) && (!isPlainObject(latest) || !latest.id || !latest.archiveSha256)) {
    errors.push('Malformed sandbox-storage/backups/latest.json.');
  }

  let archivesChecked = 0;
  let localArchivesPresent = false;

  if (latest && latest.archivePath) {
    const absArchive = path.join(root, latest.archivePath);
    if (fs.existsSync(absArchive)) {
      localArchivesPresent = true;
      archivesChecked += 1;
      const actualSha = sha256FileSafe(absArchive);
      if (actualSha !== latest.archiveSha256) {
        errors.push(`Backup checksum mismatch for ${latest.id}: expected ${latest.archiveSha256}, got ${actualSha}.`);
      }
      const stat = fs.statSync(absArchive);
      if (typeof latest.bytes === 'number' && stat.size !== latest.bytes) {
        errors.push(`Backup byte size mismatch for ${latest.id}: expected ${latest.bytes}, got ${stat.size}.`);
      }
    } else if (requireArchives) {
      errors.push(`Required local backup archive missing at ${latest.archivePath}.`);
    }
  }

  return {
    ok: errors.length === 0,
    latestSnapshotId: latest?.id || null,
    archivesChecked,
    localArchivesPresent,
    errors
  };
}

export function validateExecutionManifest(rootDir = DEFAULT_ROOT, options = {}) {
  const root = path.resolve(rootDir);
  const storageRoot = path.resolve(options.storageRoot || path.join(root, 'sandbox-storage'));
  const manifestPath = path.join(storageRoot, 'memory', 'execution-manifest.json');
  const errors = [];

  if (!fs.existsSync(manifestPath)) {
    return {
      ok: false,
      manifest: null,
      manifestPath: path.relative(root, manifestPath),
      errors: [`Missing execution manifest at ${path.relative(root, manifestPath)}`]
    };
  }

  const manifest = readJsonSafe(manifestPath, null);
  if (!isPlainObject(manifest)) {
    return {
      ok: false,
      manifest: null,
      manifestPath: path.relative(root, manifestPath),
      errors: [`Malformed JSON in execution manifest at ${path.relative(root, manifestPath)}`]
    };
  }

  if (typeof manifest.authoritativeVersion !== 'string' || !manifest.authoritativeVersion.trim()) {
    errors.push('execution-manifest.json missing authoritativeVersion.');
  }
  if (typeof manifest.activeExecutionId !== 'string' || !manifest.activeExecutionId.trim()) {
    errors.push('execution-manifest.json missing activeExecutionId.');
  }
  if (!isPlainObject(manifest.executions)) {
    errors.push('execution-manifest.json missing "executions" object.');
  } else if (manifest.activeExecutionId && !isPlainObject(manifest.executions[manifest.activeExecutionId])) {
    errors.push(`activeExecutionId "${manifest.activeExecutionId}" is not registered in manifest.executions.`);
  }

  return {
    ok: errors.length === 0,
    manifest,
    manifestPath: path.relative(root, manifestPath),
    errors
  };
}

export function validateAcceptanceCriteriaRecord(rootDir = DEFAULT_ROOT, executionEntry, options = {}) {
  const root = path.resolve(rootDir);
  const storageRoot = path.resolve(options.storageRoot || path.join(root, 'sandbox-storage'));
  const errors = [];
  const executionId = executionEntry?.executionId;
  const relAcPath = executionEntry?.acceptanceCriteriaPath;

  if (!relAcPath || typeof relAcPath !== 'string') {
    return {
      ok: false,
      acceptancePath: null,
      record: null,
      errors: [`Execution "${executionId}" missing acceptanceCriteriaPath in manifest.`]
    };
  }

  const absAcPath = path.isAbsolute(relAcPath)
    ? relAcPath
    : relAcPath.startsWith('sandbox-storage/')
      ? path.join(storageRoot, relAcPath.slice('sandbox-storage/'.length))
      : path.resolve(root, relAcPath);

  if (!fs.existsSync(absAcPath)) {
    return {
      ok: false,
      acceptancePath: relAcPath,
      record: null,
      errors: [`Missing acceptance criteria file at "${relAcPath}" for execution "${executionId}".`]
    };
  }

  return validateAcceptanceRecordContent(relAcPath, absAcPath, executionEntry, options);
}

function validateAcceptanceRecordContent(displayPath, absPath, executionEntry, options = {}) {
  const errors = [];
  const record = readJsonSafe(absPath, null);
  if (!isPlainObject(record)) {
    return {
      ok: false,
      acceptancePath: displayPath,
      record: null,
      errors: [`Malformed acceptance criteria JSON at "${displayPath}".`]
    };
  }

  const executionId = executionEntry.executionId;
  const recordExecId = record.executionId ?? record.execution;
  if (recordExecId !== executionId) {
    errors.push(`Acceptance record executionId mismatch: expected "${executionId}", got "${recordExecId}".`);
  }

  const recordVersion = record.version ?? record.versionLocked;
  if (recordVersion && executionEntry.version && recordVersion !== executionEntry.version) {
    errors.push(`Acceptance record version mismatch: expected "${executionEntry.version}", got "${recordVersion}".`);
  }

  const criteria = Array.isArray(record.criteria)
    ? record.criteria
    : Array.isArray(record.acceptanceCriteria)
      ? record.acceptanceCriteria
      : null;

  if (!criteria || criteria.length === 0) {
    errors.push(`Acceptance record "${displayPath}" missing non-empty criteria array.`);
    return { ok: false, acceptancePath: displayPath, record, errors };
  }

  const seenIds = new Set();
  const nonPassing = [];
  for (const c of criteria) {
    if (!isPlainObject(c) || !c.id || !c.status) {
      errors.push(`Malformed criterion entry in "${displayPath}" (requires id and status).`);
      continue;
    }
    if (seenIds.has(c.id)) {
      errors.push(`Duplicate criterion ID "${c.id}" in "${displayPath}".`);
    }
    seenIds.add(c.id);
    const st = String(c.status).toLowerCase();
    if (!VALID_CRITERION_STATUSES.has(st)) {
      errors.push(`Unsupported criterion status "${c.status}" on "${c.id}" in "${displayPath}".`);
    } else if (!PASSING_CRITERION_STATUSES.has(st)) {
      nonPassing.push(`${c.id}:${st}`);
    }
  }

  if (nonPassing.length > 0 && !options.allowNonPassingCriteria) {
    errors.push(`Incomplete or failed acceptance criteria in "${displayPath}": ${nonPassing.join(', ')}`);
  }

  // Contradiction check: claims passed/completed/consensusReached while any criteria failed/pending/blocked
  const overallStatus = String(record.status || record.overallStatus || '').toLowerCase();
  if (nonPassing.length > 0 && (overallStatus === 'passed' || overallStatus === 'completed' || record.consensusReached === true)) {
    errors.push(`Contradictory acceptance state in "${displayPath}": summary status claims passed/complete while criteria are incomplete (${nonPassing.join(', ')}).`);
  }

  if (record.releaseApproved === true && record.publicationStatus !== 'published') {
    errors.push(`Contradictory acceptance state in "${displayPath}": releaseApproved cannot be true while publicationStatus is "${record.publicationStatus || 'unspecified'}".`);
  }

  return {
    ok: errors.length === 0,
    acceptancePath: displayPath,
    criteriaCount: criteria.length,
    nonPassingCriteria: nonPassing,
    record,
    errors
  };
}

export function verifyRequiredArtifacts(rootDir = DEFAULT_ROOT, artifactSpecs = [], options = {}) {
  const root = path.resolve(rootDir);
  const storageRoot = path.resolve(options.storageRoot || path.join(root, 'sandbox-storage'));
  const errors = [];
  const checked = [];

  for (const spec of artifactSpecs || []) {
    const rel = typeof spec === 'string' ? spec : spec?.path;
    if (!rel || typeof rel !== 'string') {
      errors.push('Invalid requiredArtifact specification (missing path).');
      continue;
    }
    const abs = path.isAbsolute(rel)
      ? rel
      : rel.startsWith('sandbox-storage/')
        ? path.join(storageRoot, rel.slice('sandbox-storage/'.length))
        : path.resolve(root, rel);
    if (!fs.existsSync(abs)) {
      errors.push(`Missing required integrity artifact: ${rel}`);
      continue;
    }
    const sha = sha256FileSafe(abs);
    if (typeof spec === 'object' && spec.sha256 && sha !== spec.sha256) {
      errors.push(`Required integrity artifact checksum mismatch for ${rel}: expected ${spec.sha256}, got ${sha}`);
      continue;
    }
    checked.push({ path: rel, sha256: sha });
  }

  return { ok: errors.length === 0, checked, errors };
}

export const REQUIRED_GITIGNORE_PATTERNS = [
  '.env*',
  '.playwright-cli/',
  '.tempmediaStorage/',
  '.aistudio/',
  'sandbox-storage/backups/*.tar.gz',
  'sandbox-storage/quarantine/',
  'public/assets/aistudio/'
];

export function verifyPublicationHygiene(rootDir = DEFAULT_ROOT) {
  const root = path.resolve(rootDir);
  const errors = [];
  const warnings = [];

  // 1. Legacy AI Studio upload dir must not remain in publishable public/
  const legacyUploadDir = path.join(root, 'public', 'assets', 'aistudio');
  if (fs.existsSync(legacyUploadDir)) {
    const walkCount = (dir) => {
      let count = 0;
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (entry.isDirectory()) count += walkCount(path.join(dir, entry.name));
        else if (entry.isFile()) count += 1;
      }
      return count;
    };
    const leftoverCount = walkCount(legacyUploadDir);
    if (leftoverCount > 0) {
      errors.push(`Publishable directory public/assets/aistudio still contains ${leftoverCount} file(s); quarantine outside public/.`);
    }
  }

  // 2. Verify .gitignore excludes local archives, quarantine, and ephemeral tool dirs when .gitignore is present
  const gitignorePath = path.join(root, '.gitignore');
  if (fs.existsSync(gitignorePath)) {
    const giLines = fs
      .readFileSync(gitignorePath, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l && !l.startsWith('#'));
    for (const pat of REQUIRED_GITIGNORE_PATTERNS) {
      if (!giLines.includes(pat)) {
        errors.push(`.gitignore missing required publication exclusion "${pat}".`);
      }
    }
  } else {
    warnings.push('.gitignore not present in rootDir (skipped in minimal fixture mode).');
  }

  // 3. Scan collectManifestFiles for live private keys / raw session captures / non-synthetic API keys
  const files = collectManifestFiles(root);
  const isSyntheticKey = (tok) => /Test|Dummy|Fake|Mock|Example|Sample|Invalid|Redacted|Valid|0000|1234|aaaa/i.test(tok);

  for (const rel of files) {
    if (rel.startsWith('sandbox-storage/reviews/') || rel.endsWith('.png') || rel.endsWith('.jpg') || rel.endsWith('.woff2')) {
      continue;
    }
    const abs = path.join(root, rel);
    let text;
    try {
      const buf = fs.readFileSync(abs);
      if (buf.subarray(0, 1024).includes(0)) continue;
      text = buf.toString('utf8');
    } catch {
      continue;
    }

    if (/-----BEGIN (?:RSA |EC |OPENSSH |DSA |PGP )?PRIVATE KEY-----/.test(text)) {
      errors.push(`Publication hygiene failure: private key header detected in "${rel}".`);
    }
    if (/\b(?:ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/.test(text)) {
      errors.push(`Publication hygiene failure: GitHub token pattern detected in "${rel}".`);
    }
    const aizaMatches = text.match(/\bAIza[0-9A-Za-z_-]{35}\b/g) || [];
    for (const tok of aizaMatches) {
      if (!isSyntheticKey(tok)) {
        errors.push(`Publication hygiene failure: potential non-synthetic Google API key pattern detected in "${rel}".`);
        break;
      }
    }
    const isTestFile = rel.endsWith('.test.ts') || rel.startsWith('test_');
    if (!isTestFile && /"(?:USER_ACCOUNT_NAME|DATASYNC_ID)"\s*:\s*"[^"]+"/.test(text)) {
      errors.push(`Publication hygiene failure: raw YouTube session field detected in "${rel}".`);
    }
  }

  return {
    ok: errors.length === 0,
    checkedFiles: files.length,
    errors,
    warnings
  };
}

export function verifyExecutionIntegrity(options = {}) {
  const rootDir = path.resolve(options.rootDir || DEFAULT_ROOT);
  const storageRoot = path.resolve(options.storageRoot || path.join(rootDir, 'sandbox-storage'));
  const manifestRes = validateExecutionManifest(rootDir, { storageRoot });
  const versionRes = verifyVersionConsistency(rootDir, {
    storageRoot,
    expectedVersion: manifestRes.manifest?.authoritativeVersion
  });
  const workflowRes = verifyCiWorkflowConfig(rootDir);
  const backupRes = verifyBackupManifestIntegrity(rootDir, {
    storageRoot,
    requireArchives: Boolean(options.requireArchives)
  });
  const hygieneRes = verifyPublicationHygiene(rootDir);

  let artifactRes = { ok: true, checked: [], errors: [] };
  const targetExecId = options.executionId || manifestRes.manifest?.activeExecutionId || null;
  const execEntry = targetExecId ? manifestRes.manifest?.executions?.[targetExecId] : null;
  if (execEntry && Array.isArray(execEntry.requiredArtifacts) && execEntry.requiredArtifacts.length > 0) {
    artifactRes = verifyRequiredArtifacts(rootDir, execEntry.requiredArtifacts, { storageRoot });
  }

  const allErrors = [
    ...manifestRes.errors,
    ...versionRes.errors,
    ...workflowRes.errors,
    ...backupRes.errors,
    ...hygieneRes.errors,
    ...artifactRes.errors
  ];

  return {
    ok: allErrors.length === 0,
    executionId: targetExecId,
    manifest: manifestRes,
    version: versionRes,
    workflow: workflowRes,
    backup: backupRes,
    hygiene: hygieneRes,
    artifacts: artifactRes,
    errors: allErrors
  };
}

export function verifyRecordedExecutionEvidence(options = {}) {
  const rootDir = path.resolve(options.rootDir || DEFAULT_ROOT);
  const storageRoot = path.resolve(options.storageRoot || path.join(rootDir, 'sandbox-storage'));
  const executionId = String(options.executionId || '');
  const ledger = readJsonSafe(path.join(storageRoot, 'reviews', 'consensus-ledger.json'), { executions: {} });
  const rec = ledger?.executions?.[executionId];
  const errors = [];

  if (!rec) {
    return {
      ok: false,
      staleEvidence: false,
      executionId,
      errors: [`No recorded execution evidence found in consensus-ledger.json for "${executionId}".`]
    };
  }

  if (!rec.consensusReached || !rec.fullyVerified) {
    errors.push(`Recorded evidence for "${executionId}" is not fully verified/consensus-approved.`);
  }

  const recordedId = rec.candidateIdentity;
  if (!isPlainObject(recordedId) || !recordedId.sourceManifestDigest || !recordedId.lockfileSha256) {
    errors.push(`Recorded evidence for "${executionId}" lacks sourceManifestDigest / lockfileSha256 identity binding (cannot rule out stale evidence).`);
    return { ok: false, staleEvidence: true, executionId, errors };
  }

  const currentId = computeCandidateIdentity({ rootDir, storageRoot, verificationTargetIdentity: executionId });
  if (recordedId.sourceManifestDigest !== currentId.sourceManifestDigest) {
    errors.push(
      `Stale verification evidence for "${executionId}": recorded sourceManifestDigest (${recordedId.sourceManifestDigest}) !== current sourceManifestDigest (${currentId.sourceManifestDigest}).`
    );
  }
  if (recordedId.lockfileSha256 !== currentId.lockfileSha256) {
    errors.push(
      `Stale verification evidence for "${executionId}": recorded lockfileSha256 (${recordedId.lockfileSha256}) !== current lockfileSha256 (${currentId.lockfileSha256}).`
    );
  }
  if (recordedId.packageVersion && currentId.packageVersion && recordedId.packageVersion !== currentId.packageVersion) {
    errors.push(
      `Version mismatch in recorded evidence for "${executionId}": recorded (${recordedId.packageVersion}) !== current (${currentId.packageVersion}).`
    );
  }

  return {
    ok: errors.length === 0,
    staleEvidence: errors.length > 0,
    executionId,
    recordedIdentity: recordedId,
    currentIdentity: currentId,
    errors
  };
}

function main() {
  const args = process.argv.slice(2);
  const requireArchives = args.includes('--require-archives');
  const checkRecordedIdx = args.findIndex((a) => a.startsWith('--verify-recorded'));
  const execArg = args.find((a) => a.startsWith('--execution='))?.split('=')[1];

  const integrity = verifyExecutionIntegrity({
    rootDir: DEFAULT_ROOT,
    executionId: execArg,
    requireArchives
  });

  const candidateIdentity = computeCandidateIdentity({
    rootDir: DEFAULT_ROOT,
    verificationTargetIdentity: integrity.executionId
  });

  let recordedCheck = null;
  if (checkRecordedIdx !== -1) {
    const rawVal = args[checkRecordedIdx].includes('=')
      ? args[checkRecordedIdx].split('=')[1]
      : integrity.executionId;
    recordedCheck = verifyRecordedExecutionEvidence({
      rootDir: DEFAULT_ROOT,
      executionId: rawVal
    });
  }

  const ok = integrity.ok && (recordedCheck ? recordedCheck.ok : true);
  console.log(
    JSON.stringify(
      {
        ok,
        executionId: integrity.executionId,
        version: integrity.version,
        workflowOk: integrity.workflow.ok,
        workflowWarnings: integrity.workflow.warnings,
        workflowErrors: integrity.workflow.errors,
        hygieneOk: integrity.hygiene.ok,
        hygiene: integrity.hygiene,
        backup: integrity.backup,
        artifacts: integrity.artifacts,
        candidateIdentity,
        ...(recordedCheck ? { recordedEvidenceCheck: recordedCheck } : {}),
        errors: [...integrity.errors, ...(recordedCheck?.errors || [])]
      },
      null,
      2
    )
  );
  process.exit(ok ? 0 : 2);
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  main();
}
