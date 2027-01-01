import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  defaultRunCheck,
  evaluateAdversarialGate
} from '../../../scripts/adversarial-gate.mjs';
import {
  classifyBaselineReference,
  computeSourceManifestDigest,
  validateAcceptanceCriteriaRecord,
  verifyBackupManifestIntegrity,
  verifyCiWorkflowConfig,
  verifyExecutionIntegrity,
  verifyRecordedExecutionEvidence,
  verifyRequiredArtifacts,
  verifyVersionConsistency
} from '../../../scripts/release-integrity.mjs';
import { buildHarnessStatus } from '../../../scripts/harness-memory.mjs';
import {
  createMiniCandidateRepoFixture,
  createTempStorageFixture,
  makeAllPassCheckRunner
} from './harness-test-fixtures';

test('4D-1.1: Bare default & --current gate resolve activeExecutionId in execution mode with NO silent Stage 5 fallback', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const manifest = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'memory', 'execution-manifest.json'), 'utf8'));
    const expectedActiveId = manifest.activeExecutionId;
    const ledgerBefore = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'reviews', 'consensus-ledger.json'), 'utf8'));
    const bareRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(bareRes.exitCode, 0);
    assert.equal(bareRes.targetMode, 'execution');
    assert.equal(bareRes.historicalStagePreserved, false);
    assert.equal(bareRes.currentVerification.executionId, expectedActiveId);
    assert.equal(bareRes.currentVerification.fullyVerified, true);
    assert.equal(bareRes.currentVerification.consensusReached, true);
    assert.equal(bareRes.currentVerification.releaseApprovalStatus, 'blocked-pending-release-requirements');

    const currentRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      current: true,
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(currentRes.exitCode, 0);
    assert.equal(currentRes.currentVerification.executionId, expectedActiveId);
    const ledgerAfter = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'reviews', 'consensus-ledger.json'), 'utf8'));
    assert.deepEqual(ledgerAfter.stages['stage-5-offline-export-bundle'], ledgerBefore.stages['stage-5-offline-export-bundle']);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4D-1.2: Gate rejects unknown execution IDs, missing manifest, malformed manifest, and malformed acceptance JSON', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const unknownRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-nonexistent-999',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(unknownRes.exitCode, 2);
    assert.equal(unknownRes.blockedReason, 'unknown_execution_id');
    assert.equal(unknownRes.currentVerification.consensusReached, false);

    const acPath = path.join(tmpStorage, 'reviews', 'execution-4d-1', 'EXECUTION_4D_1_ACCEPTANCE_CRITERIA.json');
    fs.writeFileSync(acPath, '{broken json');
    const badAcRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4d-1-release-engineering-and-governance',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(badAcRes.exitCode, 2);
    assert.equal(badAcRes.blockedReason, 'invalid_or_incomplete_acceptance_criteria');

    const manifestPath = path.join(tmpStorage, 'memory', 'execution-manifest.json');
    fs.writeFileSync(manifestPath, '{corrupted');
    const badManifestRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(badManifestRes.exitCode, 2);
    assert.equal(badManifestRes.blockedReason, 'invalid_execution_manifest');

    fs.unlinkSync(manifestPath);
    const missingManifestRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(missingManifestRes.exitCode, 2);
    assert.equal(missingManifestRes.blockedReason, 'invalid_execution_manifest');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4D-1.3: Gate rejects blocked, halted, partial, superseded execution statuses and unresolved blockers', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const blocked4b: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4b-security-and-production-hardening',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(blocked4b.exitCode, 2);
    assert.equal(blocked4b.blockedReason, 'blocked_or_partial_execution');

    const halted4a: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4a-r1-audit-publication',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(halted4a.exitCode, 2);
    assert.equal(halted4a.blockedReason, 'blocked_or_partial_execution');

    const manifestPath = path.join(tmpStorage, 'memory', 'execution-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.executions['execution-4d-1-release-engineering-and-governance'].status = 'partial';
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    const partialRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4d-1-release-engineering-and-governance',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(partialRes.exitCode, 2);
    assert.equal(partialRes.blockedReason, 'blocked_or_partial_execution');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4D-1.4: Contradictory, failing, missing, or prematurely releaseApproved acceptance criteria are rejected', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const manifestPath = path.join(tmpStorage, 'memory', 'execution-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const entry = manifest.executions['execution-4d-1-release-engineering-and-governance'];
    const acPath = path.join(tmpStorage, 'reviews', 'execution-4d-1', 'EXECUTION_4D_1_ACCEPTANCE_CRITERIA.json');

    const acObj = JSON.parse(fs.readFileSync(acPath, 'utf8'));
    acObj.consensusReached = true;
    acObj.criteria[0].status = 'pending';
    fs.writeFileSync(acPath, JSON.stringify(acObj, null, 2));

    const valContradict = validateAcceptanceCriteriaRecord(process.cwd(), entry, { storageRoot: tmpStorage });
    assert.equal(valContradict.ok, false);
    assert.ok(valContradict.errors.some((e: string) => e.includes('Contradictory acceptance state')));

    const gateContradict: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4d-1-release-engineering-and-governance',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(gateContradict.exitCode, 2);
    assert.equal(gateContradict.blockedReason, 'invalid_or_incomplete_acceptance_criteria');

    acObj.criteria[0].status = 'passed';
    delete acObj.consensusReached;
    acObj.releaseApproved = true;
    acObj.publicationStatus = 'publication-pending';
    fs.writeFileSync(acPath, JSON.stringify(acObj, null, 2));
    const gatePrematureRelease: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4d-1-release-engineering-and-governance',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(gatePrematureRelease.exitCode, 2);
    assert.equal(gatePrematureRelease.blockedReason, 'invalid_or_incomplete_acceptance_criteria');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4D-1.5: Baseline classifier distinguishes local snapshots from 40-char Git SHAs; expectedSourceDigest & version mismatches fail gate', () => {
  const snapRef = classifyBaselineReference('snap-20261214-201004-prompt-end-4c-3');
  assert.equal(snapRef.kind, 'local-snapshot');
  assert.equal(snapRef.localSnapshotId, 'snap-20261214-201004-prompt-end-4c-3');
  assert.equal(snapRef.gitCommitSha, null);

  const gitRef = classifyBaselineReference('96d7d9d656e093f5e921202d89164b4861def19a');
  assert.equal(gitRef.kind, 'git-commit');
  assert.equal(gitRef.gitCommitSha, '96d7d9d656e093f5e921202d89164b4861def19a');
  assert.equal(gitRef.localSnapshotId, null);

  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const mismatchRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      expectedSourceDigest: '0'.repeat(64),
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(mismatchRes.exitCode, 2);
    assert.equal(mismatchRes.blockedReason, 'candidate_identity_mismatch');

    const manifestPath = path.join(tmpStorage, 'memory', 'execution-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.executions['execution-4d-1-release-engineering-and-governance'].version = '9.9.9';
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    const versionMismatch: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4d-1-release-engineering-and-governance',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(versionMismatch.exitCode, 2);
    assert.equal(versionMismatch.blockedReason, 'execution_version_mismatch');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4D-1.6: Failed or missing mandatory checks and reduced mode fail execution-aware gate accurately', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const failedLint: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      noWrite: true,
      runCheck: (key: string) =>
        key === 'lint'
          ? { ok: false, skipped: false, status: 'failed', durationMs: 11, error: 'TS2322 type mismatch' }
          : makeAllPassCheckRunner()(key)
    });
    assert.equal(failedLint.exitCode, 2);
    assert.equal(failedLint.currentVerification.fullyVerified, false);
    assert.equal(failedLint.currentVerification.consensusReached, false);
    assert.ok(failedLint.diagnostics.failedRequiredChecks.includes('lint:tsc'));

    const missingIntegrity: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      noWrite: true,
      runIntegrityCheck: () => ({ ok: false, skipped: false, status: 'failed', error: 'missing artifact' }),
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(missingIntegrity.exitCode, 2);
    assert.ok(missingIntegrity.diagnostics.failedRequiredChecks.includes('integrity:version-and-ci'));

    const reducedMode: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      skipE2e: true,
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(reducedMode.exitCode, 2);
    assert.equal(reducedMode.currentVerification.verificationMode, 'reduced');
    assert.equal(reducedMode.currentVerification.fullyVerified, false);
    assert.ok(reducedMode.diagnostics.skippedRequiredChecks.includes('e2e:run_all_tests'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('4D-1.7: Integrity checker detects missing/corrupted required artifacts, version drift, and corrupted backup metadata without requiring local tarballs in CI mode', () => {
  const { repoDir, storageRoot } = createMiniCandidateRepoFixture();
  try {
    assert.equal(verifyVersionConsistency(repoDir, { storageRoot }).ok, true);
    assert.equal(verifyExecutionIntegrity({ rootDir: repoDir, storageRoot }).ok, true);

    assert.equal(verifyBackupManifestIntegrity(repoDir, { storageRoot, requireArchives: false }).ok, true);
    assert.equal(verifyBackupManifestIntegrity(repoDir, { storageRoot, requireArchives: true }).ok, false);

    fs.unlinkSync(path.join(repoDir, 'README.md'));
    const missingArt = verifyExecutionIntegrity({ rootDir: repoDir, storageRoot });
    assert.equal(missingArt.ok, false);
    assert.ok(missingArt.errors.some((e: string) => e.includes('README.md')));

    fs.writeFileSync(path.join(repoDir, 'README.md'), 'tampered readme\n');
    const badSha = verifyRequiredArtifacts(repoDir, [{ path: 'README.md', sha256: 'a'.repeat(64) }], { storageRoot });
    assert.equal(badSha.ok, false);
    assert.ok(badSha.errors.some((e: string) => e.includes('checksum mismatch')));

    const backupsDir = path.join(storageRoot, 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    fs.writeFileSync(path.join(backupsDir, 'snap-test.tar.gz'), 'corrupt-bytes');
    fs.writeFileSync(
      path.join(backupsDir, 'latest.json'),
      JSON.stringify({
        id: 'snap-test',
        archivePath: 'sandbox-storage/backups/snap-test.tar.gz',
        archiveSha256: 'f'.repeat(64),
        bytes: 1234
      })
    );
    const badBackup = verifyBackupManifestIntegrity(repoDir, { storageRoot, requireArchives: true });
    assert.equal(badBackup.ok, false);
    assert.ok(badBackup.errors.some((e: string) => e.includes('checksum mismatch')));
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test('4D-1.8: Evidence binding detects stale verification after source/lockfile edits while ignoring excluded mutable runtime metadata', () => {
  const { repoDir, storageRoot } = createMiniCandidateRepoFixture();
  try {
    const gateRun: any = evaluateAdversarialGate({
      rootDir: repoDir,
      storageRoot,
      executionId: 'execution-4d-1-release-engineering-and-governance',
      baselineCommit: 'snap-20261214-201004-prompt-end-4c-3',
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(gateRun.exitCode, 0);
    assert.equal(gateRun.persisted, true);

    const execId = 'execution-4d-1-release-engineering-and-governance';
    const cleanEvidence = verifyRecordedExecutionEvidence({ rootDir: repoDir, storageRoot, executionId: execId });
    assert.equal(cleanEvidence.ok, true);
    assert.equal(cleanEvidence.staleEvidence, false);

    const digestBefore = computeSourceManifestDigest(repoDir).sourceManifestDigest;
    fs.appendFileSync(path.join(storageRoot, 'memory', 'episodes.jsonl'), '{"ts":"2026-12-15T17:00:00Z","type":"backup","summary":"test"}\n');
    fs.writeFileSync(path.join(storageRoot, 'reviews', 'execution-4d-1', 'PUBLICATION_MANIFEST.json'), '{"generated":true}\n');
    fs.writeFileSync(path.join(storageRoot, 'reviews', 'execution-4d-1', 'RECOVERY_METADATA.md'), '# recovery\n');
    assert.equal(computeSourceManifestDigest(repoDir).sourceManifestDigest, digestBefore);
    assert.equal(verifyRecordedExecutionEvidence({ rootDir: repoDir, storageRoot, executionId: execId }).ok, true);

    fs.writeFileSync(path.join(repoDir, 'src', 'marker.ts'), 'export const marker = 2;\n');
    const staleAfterSrc = verifyRecordedExecutionEvidence({ rootDir: repoDir, storageRoot, executionId: execId });
    assert.equal(staleAfterSrc.ok, false);
    assert.equal(staleAfterSrc.staleEvidence, true);
    assert.ok(staleAfterSrc.errors.some((e: string) => e.includes('Stale verification evidence')));

    const staleGate: any = evaluateAdversarialGate({
      rootDir: repoDir,
      storageRoot,
      verifyRecorded: true,
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(staleGate.exitCode, 2);
    assert.equal(staleGate.blockedReason, 'stale_recorded_evidence');

    fs.writeFileSync(path.join(repoDir, 'src', 'marker.ts'), 'export const marker = 1;\n');
    fs.appendFileSync(path.join(repoDir, 'bun.lock'), '\n// tamper\n');
    const staleAfterLock = verifyRecordedExecutionEvidence({ rootDir: repoDir, storageRoot, executionId: execId });
    assert.equal(staleAfterLock.ok, false);
    assert.ok(staleAfterLock.errors.some((e: string) => e.includes('lockfileSha256')));
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test('4D-1.9: CI workflow structural validator passes real ci.yml and rejects pull_request_target, floating Bun, missing contents:read, Stage 5 CI fallback, or --skip-e2e', () => {
  const realWf: any = verifyCiWorkflowConfig(process.cwd());
  assert.equal(realWf.ok, true, `Expected real .github/workflows/ci.yml to pass: ${realWf.errors.join('; ')}`);
  assert.ok(realWf.parsedStepsCount >= 8);

  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-ci-wf-test-'));
  try {
    const wfPath = path.join(tmpRepo, '.github', 'workflows', 'ci.yml');
    fs.mkdirSync(path.dirname(wfPath), { recursive: true });
    const baseWf = fs.readFileSync(path.join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8');

    fs.writeFileSync(wfPath, baseWf.replace('npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json', 'npm run harness:gate -- --stage=stage-5-offline-export-bundle'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);

    fs.writeFileSync(wfPath, baseWf.replace('--no-write', '--no-write --skip-e2e'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);

    fs.writeFileSync(wfPath, baseWf.replace('pull_request:', 'pull_request_target:'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);

    fs.writeFileSync(wfPath, baseWf.replace("bun-version: '1.4.5'", 'bun-version: latest'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);

    fs.writeFileSync(wfPath, baseWf.replace('  contents: read', '  contents: write'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

test('4D-1.10: CLI subprocess integration verifies real exit codes for verify:integrity and negative gate flags', () => {
  const integrityOut = execFileSync('node', ['scripts/release-integrity.mjs'], {
    cwd: process.cwd(),
    encoding: 'utf8'
  });
  const integrityJson = JSON.parse(integrityOut);
  assert.equal(integrityJson.ok, true);
  assert.equal(integrityJson.version.expectedVersion, '2.13.0');

  const expectExit2 = (args: string[], expectedSubstr: string) => {
    let failedExitCode: number | null = null;
    let combined = '';
    try {
      execFileSync('node', args, { cwd: process.cwd(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    } catch (err: any) {
      failedExitCode = err.status;
      combined = `${err.stdout || ''}\n${err.stderr || ''}`;
    }
    assert.equal(failedExitCode, 2, `Command node ${args.join(' ')} must exit 2, got ${failedExitCode}`);
    assert.ok(combined.includes(expectedSubstr), `Expected output "${combined}" to include "${expectedSubstr}"`);
  };

  expectExit2(['scripts/adversarial-gate.mjs', '--execution=nonexistent-4d1-target', '--no-write'], 'Unknown or unregistered execution ID');
  expectExit2(['scripts/adversarial-gate.mjs', '--execution=execution-4b-security-and-production-hardening', '--no-write'], 'non-approvable status');
  expectExit2(['scripts/adversarial-gate.mjs', '--expected-source-digest=0000000000000000000000000000000000000000000000000000000000000000', '--no-write'], 'sourceManifestDigest mismatch');
});

test('4D-1.11: harness-memory status exposes activeExecutionId, candidateIdentity, executionsSummary, and blocked releaseGovernanceStatus', () => {
  const status: any = buildHarnessStatus({ rootDir: process.cwd() });
  const manifest = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'sandbox-storage', 'memory', 'execution-manifest.json'), 'utf8'));
  assert.equal(status.authoritativeVersion, '2.13.0');
  assert.equal(status.activeExecutionId, manifest.activeExecutionId);
  assert.equal(status.executionManifestValid, true);
  assert.ok(status.candidateIdentity.sourceManifestDigest && status.candidateIdentity.sourceManifestDigest.length === 64);
  assert.ok(status.executionsSummary.blocked.includes('execution-4b-security-and-production-hardening'));
  assert.equal(status.releaseGovernanceStatus.publicationStatus, 'publication-pending');
  assert.equal(status.releaseGovernanceStatus.releaseApprovalStatus, 'blocked-pending-release-requirements');
});
