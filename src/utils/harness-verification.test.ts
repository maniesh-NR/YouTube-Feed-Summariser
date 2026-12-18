import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  E2E_SUMMARY_NUMERIC_FIELDS,
  STAGE_SCHEMAS,
  defaultRunCheck,
  evaluateAdversarialGate,
  extractFailureDiagnostics,
  normalizeLegacyStageRecord,
  parseE2eSummary,
  resolveProcessSpec,
  resolveUnitTestFiles,
  sanitizeDiagnosticText,
  validateE2eStructuredSummary
} from '../../scripts/adversarial-gate.mjs';
import {
  classifyBaselineReference,
  classifyPublicationPath,
  collectManifestFiles,
  computeCandidateIdentity,
  computeSourceManifestDigest,
  validateAcceptanceCriteriaRecord,
  validateExecutionManifest,
  verifyBackupManifestIntegrity,
  verifyCiWorkflowConfig,
  verifyExecutionIntegrity,
  verifyPublicationHygiene,
  verifyPublicationTreeHygiene,
  verifyRecordedExecutionEvidence,
  verifyRequiredArtifacts,
  verifyVersionConsistency
} from '../../scripts/release-integrity.mjs';
import { buildHarnessStatus } from '../../scripts/harness-memory.mjs';
import { normalizeSuiteOutcome, runE2eSuites } from '../../scripts/e2e-runner.mjs';
import { resolveDefaultDevHost } from '../../vite.config.ts';

function createTempStorageFixture() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-harness-f09-'));
  const realStorage = path.resolve(process.cwd(), 'sandbox-storage');
  const tmpStorage = path.join(tmpDir, 'sandbox-storage');
  fs.mkdirSync(path.join(tmpStorage, 'memory'), { recursive: true });
  fs.mkdirSync(path.join(tmpStorage, 'reviews'), { recursive: true });

  for (const rel of [
    'memory/workflow-policy.json',
    'memory/roadmap.json',
    'memory/execution-manifest.json',
    'memory/state.json',
    'memory/episodes.jsonl',
    'reviews/consensus-ledger.json'
  ]) {
    const src = path.join(realStorage, rel);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(tmpStorage, rel));
    }
  }
  const manifestObj = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'memory', 'execution-manifest.json'), 'utf8'));
  if (!fs.existsSync(path.join(tmpStorage, 'memory', 'state.json'))) {
    fs.writeFileSync(
      path.join(tmpStorage, 'memory', 'state.json'),
      JSON.stringify({
        schemaVersion: '1.0.0',
        currentStageId: 'stage-5-offline-export-bundle',
        latestExecution: { executionId: manifestObj.activeExecutionId }
      }, null, 2) + '\n'
    );
  }
  if (!fs.existsSync(path.join(tmpStorage, 'memory', 'episodes.jsonl'))) {
    fs.writeFileSync(path.join(tmpStorage, 'memory', 'episodes.jsonl'), '');
  }
  if (!fs.existsSync(path.join(tmpStorage, 'reviews', 'consensus-ledger.json'))) {
    fs.writeFileSync(
      path.join(tmpStorage, 'reviews', 'consensus-ledger.json'),
      JSON.stringify({
        schemaVersion: '1.0.0',
        stages: {
          'stage-2-dom-spa-storage-hardening': {
            stageId: 'stage-2-dom-spa-storage-hardening',
            status: 'completed',
            consensusReached: true,
            automatedChecks: { unit: { ok: true }, lint: { ok: true }, build: { ok: true }, e2e: { ok: true } }
          },
          'stage-5-offline-export-bundle': {
            stageId: 'stage-5-offline-export-bundle',
            verificationMode: 'full',
            fullyVerified: true,
            consensusReached: true,
            requiredChecks: {
              declared: ['unit:tsx-helpers', 'e2e:run_all_tests', 'build:vite', 'lint:tsc'],
              satisfied: ['unit:tsx-helpers', 'e2e:run_all_tests', 'build:vite', 'lint:tsc'],
              failed: [],
              skipped: [],
              unsupported: []
            }
          }
        },
        executions: {}
      }, null, 2) + '\n'
    );
  }
  const realReviewsDir = path.join(realStorage, 'reviews');
  if (fs.existsSync(realReviewsDir)) {
    for (const ent of fs.readdirSync(realReviewsDir, { withFileTypes: true })) {
      if (!ent.isDirectory() || !ent.name.startsWith('execution-')) continue;
      const srcSub = path.join(realReviewsDir, ent.name);
      const dstSub = path.join(tmpStorage, 'reviews', ent.name);
      fs.mkdirSync(dstSub, { recursive: true });
      for (const child of fs.readdirSync(srcSub)) {
        if (child === 'PUBLICATION_MANIFEST.json' || child === 'RECOVERY_METADATA.md') continue;
        const srcChild = path.join(srcSub, child);
        if (fs.statSync(srcChild).isFile()) {
          fs.copyFileSync(srcChild, path.join(dstSub, child));
        }
      }
    }
  }

  for (const name of fs.readdirSync(path.join(realStorage, 'reviews'))) {
    const src = path.join(realStorage, 'reviews', name);
    const dst = path.join(tmpStorage, 'reviews', name);
    if (name.endsWith('-assessment.json')) {
      fs.copyFileSync(src, dst);
    } else if (fs.statSync(src).isDirectory() && name.startsWith('execution-')) {
      fs.mkdirSync(dst, { recursive: true });
      for (const child of fs.readdirSync(src)) {
        if ((child.endsWith('.json') || child.endsWith('.md')) && child !== 'PUBLICATION_MANIFEST.json' && child !== 'RECOVERY_METADATA.md') {
          fs.copyFileSync(path.join(src, child), path.join(dst, child));
        }
      }
    }
  }

  return { tmpDir, tmpStorage };
}

function makeAllPassCheckRunner(e2eStdout = '') {
  return (key: string) => {
    if (key === 'unit') {
      return { ok: true, skipped: false, status: 'passed', durationMs: 12, stdout: '# tests 120\n# pass 120\n' };
    }
    if (key === 'e2e') {
      return {
        ok: true,
        skipped: false,
        status: 'passed',
        durationMs: 34,
        stdout:
          e2eStdout ||
          'E2E_SUMMARY_JSON:{"allPassed":true,"suitesTotal":5,"suitesPassed":5,"suitesFailed":0,"suitesNotExecuted":0,"totalPassed":1150,"totalFailed":0,"totalSkipped":0,"totalUnsupported":0,"totalNotExecuted":0,"totalChecks":1150}'
      };
    }
    return { ok: true, skipped: false, status: 'passed', durationMs: 10, stdout: 'ok' };
  };
}

test('F-09.1: Stage 0-5 schemas distinguish Stage 1b (no E2E) and Stage 0-4 browser:chromium-* without inventing checks', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    // Stage 1b omits e2e:run_all_tests and browser:* checks
    const stage1b: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-1b-multi-team-audit-and-roadmap',
      noWrite: true,
      runCheck: (key: string) => {
        if (key === 'e2e') {
          throw new Error('E2E must not be invented/executed for stage-1b unless requested');
        }
        return makeAllPassCheckRunner()(key);
      }
    });
    assert.equal(stage1b.exitCode, 0);
    assert.equal(stage1b.currentVerification.fullyVerified, true);
    assert.equal(stage1b.currentVerification.consensusReached, true);
    assert.equal(stage1b.currentVerification.automatedChecks.e2e.status, 'not_executed');
    assert.deepEqual(stage1b.currentVerification.requiredChecks.declared, STAGE_SCHEMAS['stage-1b-multi-team-audit-and-roadmap'].requiredChecks);

    // Stage 0 declares browser:chromium-multi-window: without explicit browser evidence it must be not_executed (never passed, never unsupported)
    const stage0NoBrowser: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-0-baseline-examination',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(stage0NoBrowser.exitCode, 2);
    assert.equal(stage0NoBrowser.currentVerification.fullyVerified, false);
    assert.equal(stage0NoBrowser.currentVerification.consensusReached, false);
    assert.deepEqual(stage0NoBrowser.currentVerification.requiredChecks.unsupported, []);
    assert.deepEqual(stage0NoBrowser.currentVerification.requiredChecks.notExecuted, ['browser:chromium-multi-window']);

    // Supplying explicit browser evidence satisfies Stage 0
    const stage0WithBrowser: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-0-baseline-examination',
      noWrite: true,
      browserEvidence: { 'browser:chromium-multi-window': 'passed' },
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(stage0WithBrowser.exitCode, 0);
    assert.equal(stage0WithBrowser.currentVerification.fullyVerified, true);
    assert.equal(stage0WithBrowser.currentVerification.consensusReached, true);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('F-09.2: Gate rejects unknown/unsupported checks, reduced/skipped mode, and never treats missing checks as passed', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const roadmapPath = path.join(tmpStorage, 'memory', 'roadmap.json');
    const roadmap = JSON.parse(fs.readFileSync(roadmapPath, 'utf8'));
    roadmap.stages = roadmap.stages.map((s: any) =>
      s.id === 'stage-5-offline-export-bundle'
        ? { ...s, requiredChecks: [...s.requiredChecks, 'unknown:hardware_probe'] }
        : s
    );
    fs.writeFileSync(roadmapPath, JSON.stringify(roadmap, null, 2));

    const unsupportedRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-5-offline-export-bundle',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(unsupportedRes.exitCode, 2);
    assert.equal(unsupportedRes.currentVerification.fullyVerified, false);
    assert.equal(unsupportedRes.currentVerification.consensusReached, false);
    assert.deepEqual(unsupportedRes.currentVerification.requiredChecks.unsupported, ['unknown:hardware_probe']);

    const reducedRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-5-offline-export-bundle',
      skipE2e: true,
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(reducedRes.exitCode, 2);
    assert.equal(reducedRes.currentVerification.verificationMode, 'reduced');
    assert.equal(reducedRes.currentVerification.fullyVerified, false);
    assert.ok(reducedRes.currentVerification.requiredChecks.skipped.includes('e2e:run_all_tests'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('F-09.3: Legacy historicalEvidence normalization separates pre-v1 records from currentVerification cleanly', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const ledger = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'reviews', 'consensus-ledger.json'), 'utf8'));
    const roadmap = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'memory', 'roadmap.json'), 'utf8'));
    const stage2Obj = roadmap.stages.find((s: any) => s.id === 'stage-2-dom-spa-storage-hardening');
    const normalizedStage2: any = normalizeLegacyStageRecord(ledger.stages['stage-2-dom-spa-storage-hardening'], stage2Obj);

    assert.equal(normalizedStage2?.provenance, 'legacy-ledger-pre-v1');
    assert.equal(normalizedStage2?.fullyVerified, null);
    assert.ok(normalizedStage2?.checkStatuses.satisfied.includes('unit:tsx-helpers'));
    assert.ok(normalizedStage2?.checkStatuses.notRecordedInLegacyLedger.includes('browser:chromium-spa-stress'));

    const fixtureState = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'memory', 'state.json'), 'utf8'));
    const status: any = buildHarnessStatus({ storageRoot: tmpStorage });
    assert.ok(status.historicalEvidence);
    assert.equal(status.historicalEvidence.stageId, 'stage-5-offline-export-bundle');
    assert.equal(status.historicalEvidence.normalizedLedger?.provenance, 'modern-ledger-v1');
    assert.equal(status.currentExecution?.executionId, fixtureState.latestExecution?.executionId ?? null);
    assert.ok(status.currentExecution?.executionId, 'currentExecution tracks active recorded executionId');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('F-09.4: Completed Stage 5 historical ledger and state are preserved by default; --execution writes only execution records', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const stateBefore = fs.readFileSync(path.join(tmpStorage, 'memory', 'state.json'), 'utf8');
    const ledgerBefore = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'reviews', 'consensus-ledger.json'), 'utf8'));

    // Normal gate evaluation on completed Stage 5 must preserve Stage 5 history untouched
    const gateRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-5-offline-export-bundle',
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(gateRes.exitCode, 0);
    assert.equal(gateRes.historicalStagePreserved, true);
    assert.equal(gateRes.persisted, false);
    assert.equal(fs.readFileSync(path.join(tmpStorage, 'memory', 'state.json'), 'utf8'), stateBefore);

    // Register synthetic test execution in isolated fixture manifest before running explicit --execution test
    const manifestPath = path.join(tmpStorage, 'memory', 'execution-manifest.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    manifest.executions['execution-3d-test-run'] = {
      executionId: 'execution-3d-test-run',
      status: 'active',
      version: manifest.authoritativeVersion,
      scope: ['F-09', 'F-10'],
      historicalPreManifestRecord: true
    };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));

    // Explicit --execution evaluation records under executions/latestExecution only
    const execRes: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-3d-test-run',
      baselineCommit: '503a75600d02b5baa0febe8951dacf4f0bd41c69',
      scope: ['F-09', 'F-10'],
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(execRes.exitCode, 0);
    assert.equal(execRes.persisted, true);

    const stateAfter = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'memory', 'state.json'), 'utf8'));
    const ledgerAfter = JSON.parse(fs.readFileSync(path.join(tmpStorage, 'reviews', 'consensus-ledger.json'), 'utf8'));
    assert.deepEqual(stateAfter.lastVerification, JSON.parse(stateBefore).lastVerification);
    assert.deepEqual(ledgerAfter.stages['stage-5-offline-export-bundle'], ledgerBefore.stages['stage-5-offline-export-bundle']);
    assert.equal(stateAfter.latestExecution.executionId, 'execution-3d-test-run');
    assert.ok(ledgerAfter.executions['execution-3d-test-run'].fullyVerified);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('F-09.5: Gate blocks consensus on dissenting verdict, missing role, or unresolved BLOCKER/HIGH finding', () => {
  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const assessmentPath = path.join(tmpStorage, 'reviews', 'stage-5-offline-export-bundle-assessment.json');
    const assessment = JSON.parse(fs.readFileSync(assessmentPath, 'utf8'));
    assessment.roleReviews[0].verdict = 'REJECT';
    assessment.roleReviews[0].findings[0].status = 'open';
    fs.writeFileSync(assessmentPath, JSON.stringify(assessment, null, 2));

    const blocked: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-5-offline-export-bundle',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(blocked.exitCode, 2);
    assert.equal(blocked.currentVerification.fullyVerified, true);
    assert.equal(blocked.currentVerification.consensusReached, false);
    assert.ok(blocked.diagnostics.nonApproved.some((x: string) => x.includes('REJECT')));
    assert.ok(blocked.diagnostics.openCriticalFindings.length >= 1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('F-09.6: E2E runner continues subsequent safe suites on exception, records failure, and preserves stack trace', async () => {
  const executed: string[] = [];
  const logs: string[] = [];
  const summary: any = await runE2eSuites(
    [
      {
        id: 's1',
        name: 'Suite 1',
        expectedTotal: 10,
        run: async () => {
          executed.push('s1');
          return { passed: 10, failed: 0, skipped: 0, unsupported: 0, notExecuted: 0, total: 10 };
        }
      },
      {
        id: 's2',
        name: 'Suite 2 Explodes',
        expectedTotal: 5,
        run: async ({ tracker }: { tracker: any }) => {
          executed.push('s2');
          tracker.recordPass(2);
          throw new Error('Boom during assertion #3');
        }
      },
      {
        id: 's3',
        name: 'Suite 3 Still Runs',
        expectedTotal: 8,
        run: async () => {
          executed.push('s3');
          return { passed: 8, failed: 0, skipped: 0, unsupported: 0, notExecuted: 0, total: 8 };
        }
      }
    ],
    {
      logger: {
        error: (...a: any[]) => logs.push(a.join(' ')),
        log: () => {}
      }
    }
  );

  assert.deepEqual(executed, ['s1', 's2', 's3']);
  assert.equal(summary.allPassed, false);
  assert.equal(summary.suitesTotal, 3);
  assert.equal(summary.suitesPassed, 2);
  assert.equal(summary.suitesFailed, 1);
  assert.equal(summary.totalPassed, 20);
  assert.equal(summary.totalFailed, 1);
  assert.equal(summary.totalNotExecuted, 2);
  assert.equal(summary.totalChecks, 23);
  assert.equal(summary.suites[1].total, 5);
  assert.ok(summary.suites[1].error?.stack.includes('Boom during assertion #3'));
  assert.ok(logs.some((l) => l.includes('Boom during assertion #3')));
});

test('F-09.7: E2E runner stops safely on unsafe suite failure and marks remaining suites not_executed', async () => {
  const executed: string[] = [];
  const summary: any = await runE2eSuites(
    [
      {
        id: 's1',
        name: 'Safe Pre',
        expectedTotal: 4,
        run: async () => {
          executed.push('s1');
          return { passed: 4, total: 4 };
        }
      },
      {
        id: 's2-unsafe',
        name: 'Corrupts Shared Runtime',
        expectedTotal: 6,
        unsafeToContinue: true,
        run: async () => {
          executed.push('s2-unsafe');
          throw new Error('Fatal unsafe environment failure');
        }
      },
      {
        id: 's3-after',
        name: 'Should Not Run',
        expectedTotal: 9,
        run: async () => {
          executed.push('s3-after');
          return { passed: 9, total: 9 };
        }
      }
    ],
    {
      stopOnUnsafe: true,
      logger: { error: () => {}, log: () => {} }
    }
  );

  assert.deepEqual(executed, ['s1', 's2-unsafe']);
  assert.equal(summary.allPassed, false);
  assert.equal(summary.suitesFailed, 1);
  assert.equal(summary.suitesNotExecuted, 1);
  assert.equal(summary.suites[2].status, 'not_executed');
  assert.equal(summary.suites[2].notExecuted, 9);
  assert.equal(summary.totalNotExecuted, 5 + 9);
});

test('F-09.8: E2E accounting rejects tautological totals and tracks skipped/unsupported/notExecuted accurately', async () => {
  const partial = normalizeSuiteOutcome({ id: 'a', name: 'A', expectedTotal: 10 }, { passed: 7 });
  assert.equal(partial.ok, false);
  assert.equal(partial.passed, 7);
  assert.equal(partial.notExecuted, 3);
  assert.equal(partial.total, 10);

  const mixed = await runE2eSuites(
    [
      {
        id: 's-mixed',
        name: 'Mixed',
        expectedTotal: 10,
        run: async () => ({ passed: 8, skipped: 1, unsupported: 1, total: 10 })
      }
    ],
    { logger: { error: () => {}, log: () => {} } }
  );
  assert.equal(mixed.allPassed, false);
  assert.equal(mixed.totalPassed, 8);
  assert.equal(mixed.totalSkipped, 1);
  assert.equal(mixed.totalUnsupported, 1);
  assert.equal(mixed.totalChecks, 10);
});

test('F-09.9: E2E runner executes beforeEachSuite/afterEachSuite cleanup even when a suite throws', async () => {
  const events: string[] = [];
  await runE2eSuites(
    [
      {
        id: 's-ok',
        name: 'OK',
        expectedTotal: 1,
        run: async () => {
          events.push('run:s-ok');
          return { passed: 1, total: 1 };
        }
      },
      {
        id: 's-err',
        name: 'Err',
        expectedTotal: 1,
        run: async () => {
          events.push('run:s-err');
          throw new Error('fail cleanup test');
        }
      }
    ],
    {
      beforeEachSuite: (s: any) => events.push(`before:${s.id}`),
      afterEachSuite: (s: any) => events.push(`after:${s.id}`),
      logger: { error: () => {}, log: () => {} }
    }
  );
  assert.deepEqual(events, [
    'before:s-ok',
    'run:s-ok',
    'after:s-ok',
    'before:s-err',
    'run:s-err',
    'after:s-err'
  ]);
});

test('F-09.10: parseE2eSummary reflects dynamic suite counts and fails gate if structured E2E has non-zero skipped/notExecuted', () => {
  const summaryText = parseE2eSummary({
    ok: true,
    skipped: false,
    stdout:
      'E2E_SUMMARY_JSON:{"allPassed":true,"suitesTotal":3,"suitesPassed":3,"suitesFailed":0,"suitesNotExecuted":0,"totalPassed":42,"totalFailed":0,"totalSkipped":0,"totalUnsupported":0,"totalNotExecuted":0,"totalChecks":42}'
  });
  assert.equal(summaryText, 'passed (42/42 across 3/3 suites)');

  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const blockedOnE2eCounts: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-5-offline-export-bundle',
      noWrite: true,
      runCheck: makeAllPassCheckRunner(
        'E2E_SUMMARY_JSON:{"allPassed":false,"suitesTotal":5,"suitesPassed":4,"suitesFailed":0,"suitesNotExecuted":1,"totalPassed":1000,"totalFailed":0,"totalSkipped":0,"totalUnsupported":0,"totalNotExecuted":10,"totalChecks":1010}'
      )
    });
    assert.equal(blockedOnE2eCounts.exitCode, 2);
    assert.equal(blockedOnE2eCounts.currentVerification.fullyVerified, false);
    assert.ok(blockedOnE2eCounts.diagnostics.failedAutomatedChecks.includes('e2e'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  const unitFiles = resolveUnitTestFiles(process.cwd());
  assert.ok(unitFiles.includes('src/utils/userscript-helpers.test.ts'));
});

test('F-09.11: E2E cleanup failure fails suite/overall run, over-count mismatch fails, and gate rejects missing E2E summary', async () => {
  const cleanupSummary: any = await runE2eSuites(
    [
      {
        id: 's-cleanup-err',
        name: 'Cleanup Fails',
        expectedTotal: 3,
        run: async () => ({ passed: 3, total: 3 })
      }
    ],
    {
      afterEachSuite: () => {
        throw new Error('Browser close leaked handle');
      },
      logger: { error: () => {}, log: () => {} }
    }
  );
  assert.equal(cleanupSummary.allPassed, false);
  assert.equal(cleanupSummary.suitesFailed, 1);
  assert.equal(cleanupSummary.suitesPassed, 0);
  assert.equal(cleanupSummary.totalFailed, 1);
  assert.equal(cleanupSummary.suites[0].status, 'failed');
  assert.equal(cleanupSummary.suites[0].ok, false);
  assert.ok(cleanupSummary.suites[0].cleanupError?.message.includes('Browser close leaked handle'));

  const overCountNoTotal = normalizeSuiteOutcome({ id: 'o1', name: 'O1', expectedTotal: 10 }, { passed: 12 });
  assert.equal(overCountNoTotal.countMismatch, true);
  assert.equal(overCountNoTotal.ok, false);

  const overCountExplicitMatch = normalizeSuiteOutcome({ id: 'o2', name: 'O2', expectedTotal: 10 }, { passed: 12, total: 10 });
  assert.equal(overCountExplicitMatch.countMismatch, true);
  assert.equal(overCountExplicitMatch.ok, false);

  const { tmpDir, tmpStorage } = createTempStorageFixture();
  try {
    const missingSummaryGate: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      stageId: 'stage-5-offline-export-bundle',
      noWrite: true,
      runCheck: (key: string) => {
        if (key === 'e2e') {
          return { ok: true, skipped: false, status: 'passed', durationMs: 10, stdout: 'no structured line' };
        }
        return makeAllPassCheckRunner()(key);
      }
    });
    assert.equal(missingSummaryGate.exitCode, 2);
    assert.equal(missingSummaryGate.currentVerification.fullyVerified, false);
    assert.ok(missingSummaryGate.diagnostics.failedAutomatedChecks.includes('e2e'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('F-09.12: Strict E2E summary schema validator enforces required fields, integer types, bucket/suite invariants, and process exit status', () => {
  const validFiveSuiteSummary = {
    allPassed: true,
    durationMs: 175000,
    suitesTotal: 5,
    suitesPassed: 5,
    suitesFailed: 0,
    suitesNotExecuted: 0,
    totalPassed: 1163,
    totalFailed: 0,
    totalSkipped: 0,
    totalUnsupported: 0,
    totalNotExecuted: 0,
    totalChecks: 1163,
    suites: [
      { id: 'suite-1-menu-and-ui', passed: 767, total: 767 },
      { id: 'suite-2-cache-and-tabs', passed: 17, total: 17 },
      { id: 'suite-3-pipeline-and-api', passed: 40, total: 40 },
      { id: 'suite-4-ask-and-images', passed: 41, total: 41 },
      { id: 'suite-5-simulator-ui', passed: 298, total: 298 }
    ]
  };

  assert.deepEqual(E2E_SUMMARY_NUMERIC_FIELDS.length, 10);
  const directValid: any = validateE2eStructuredSummary(validFiveSuiteSummary);
  assert.equal(directValid.valid, true);
  assert.equal(directValid.invalidField, null);

  const runGateWithE2e = (e2eResult: Record<string, any>) => {
    const { tmpDir, tmpStorage } = createTempStorageFixture();
    try {
      return evaluateAdversarialGate({
        storageRoot: tmpStorage,
        stageId: 'stage-5-offline-export-bundle',
        noWrite: true,
        runCheck: (key: string) => {
          if (key === 'e2e') return e2eResult;
          return makeAllPassCheckRunner()(key);
        }
      });
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  };

  const acceptValid: any = runGateWithE2e({
    ok: true,
    skipped: false,
    status: 'passed',
    durationMs: 50,
    stdout: `E2E_SUMMARY_JSON:${JSON.stringify(validFiveSuiteSummary)}`
  });
  assert.equal(acceptValid.exitCode, 0);
  assert.equal(acceptValid.currentVerification.fullyVerified, true);
  assert.equal(acceptValid.currentVerification.automatedChecks.e2e.summary, 'passed (1163/1163 across 5/5 suites)');

  const assertRejectedCase = (
    name: string,
    payload: Record<string, any>,
    expectedFieldHint: string,
    processOverrides: Record<string, any> = {}
  ) => {
    const res: any = runGateWithE2e({
      ok: true,
      skipped: false,
      status: 'passed',
      durationMs: 12,
      stdout: `E2E_SUMMARY_JSON:${JSON.stringify(payload)}`,
      ...processOverrides
    });
    assert.equal(res.exitCode, 2, `${name}: gate must fail with exitCode 2`);
    assert.equal(res.currentVerification.fullyVerified, false, `${name}: fullyVerified must be false`);
    assert.equal(res.currentVerification.consensusReached, false, `${name}: consensusReached must be false`);
    assert.ok(res.diagnostics.failedAutomatedChecks.includes('e2e'), `${name}: e2e must be in failedAutomatedChecks`);
    const diagText = `${res.diagnostics.e2eValidationError || ''} ${res.checksRaw.e2e?.error || ''}`;
    assert.ok(diagText.includes(expectedFieldHint), `${name}: diagnostic "${diagText}" should mention "${expectedFieldHint}"`);
  };

  // Minimal misleading payload like { allPassed: true, totalChecks: 1 }
  assertRejectedCase('Minimal misleading summary', { allPassed: true, totalChecks: 1 }, 'suitesTotal');

  // Missing required fields
  const noTotalPassed = { ...validFiveSuiteSummary };
  delete (noTotalPassed as any).totalPassed;
  assertRejectedCase('Missing totalPassed', noTotalPassed, 'totalPassed');

  const noSuitesTotal = { ...validFiveSuiteSummary };
  delete (noSuitesTotal as any).suitesTotal;
  assertRejectedCase('Missing suitesTotal', noSuitesTotal, 'suitesTotal');

  const noAllPassed = { ...validFiveSuiteSummary };
  delete (noAllPassed as any).allPassed;
  assertRejectedCase('Missing allPassed', noAllPassed, 'allPassed');

  // Wrong field types
  assertRejectedCase('Wrong numeric field type', { ...validFiveSuiteSummary, totalPassed: '1163' }, 'totalPassed');
  assertRejectedCase('Wrong boolean field type', { ...validFiveSuiteSummary, allPassed: 'true' }, 'allPassed');

  // Negative and fractional counts
  assertRejectedCase('Negative count', { ...validFiveSuiteSummary, totalSkipped: -1 }, 'totalSkipped');
  assertRejectedCase('Fractional count', { ...validFiveSuiteSummary, totalPassed: 1162.5 }, 'totalPassed');

  // Bucket totals not matching totalChecks
  assertRejectedCase(
    'Bucket sum mismatch',
    { ...validFiveSuiteSummary, totalPassed: 1162, totalChecks: 1163 },
    'totalChecks'
  );

  // suitesPassed not matching suitesTotal
  assertRejectedCase(
    'suitesPassed !== suitesTotal',
    { ...validFiveSuiteSummary, suitesPassed: 4, suitesTotal: 5 },
    'suitesPassed'
  );

  // Non-zero skipped / unsupported / failed / notExecuted (even when summed into totalChecks & allPassed spoofed true)
  assertRejectedCase(
    'Non-zero skipped',
    { ...validFiveSuiteSummary, totalPassed: 1162, totalSkipped: 1, totalChecks: 1163 },
    'totalSkipped'
  );
  assertRejectedCase(
    'Non-zero unsupported',
    { ...validFiveSuiteSummary, totalPassed: 1162, totalUnsupported: 1, totalChecks: 1163 },
    'totalUnsupported'
  );
  assertRejectedCase(
    'Non-zero failed',
    { ...validFiveSuiteSummary, totalPassed: 1162, totalFailed: 1, totalChecks: 1163 },
    'totalFailed'
  );
  assertRejectedCase(
    'Non-zero notExecuted',
    { ...validFiveSuiteSummary, totalPassed: 1162, totalNotExecuted: 1, totalChecks: 1163 },
    'totalNotExecuted'
  );

  // Process exit failure rejected even if E2E_SUMMARY_JSON claims allPassed: true
  assertRejectedCase('Process failed status', validFiveSuiteSummary, 'process', {
    ok: false,
    status: 'failed'
  });
  assertRejectedCase('Non-zero exitCode with ok=true', validFiveSuiteSummary, 'exitCode=1', {
    ok: true,
    status: 'passed',
    exitCode: 1
  });
});

// ---------------------------------------------------------------------------
// Execution 4D-1: Release Engineering, Execution-Aware CI & Candidate Identity
// ---------------------------------------------------------------------------

function createMiniCandidateRepoFixture() {
  const realRoot = process.cwd();
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-mini-repo-4d1-'));
  for (const f of ['package.json', 'bun.lock', 'metadata.json', 'index.html', 'youtube-feed-summariser.user.js', 'README.md', 'PROJECT_MEMORY.md', '.gitignore', '.gitattributes']) {
    if (fs.existsSync(path.join(realRoot, f))) {
      fs.copyFileSync(path.join(realRoot, f), path.join(repoDir, f));
    }
  }
  fs.mkdirSync(path.join(repoDir, '.github', 'workflows'), { recursive: true });
  fs.copyFileSync(path.join(realRoot, '.github', 'workflows', 'ci.yml'), path.join(repoDir, '.github', 'workflows', 'ci.yml'));
  fs.mkdirSync(path.join(repoDir, 'scripts'), { recursive: true });
  for (const s of ['adversarial-gate.mjs', 'release-integrity.mjs', 'harness-memory.mjs', 'sandbox-backup.mjs', 'host-compat-verify.mjs', 'run-host-compat.ps1']) {
    if (fs.existsSync(path.join(realRoot, 'scripts', s))) {
      fs.copyFileSync(path.join(realRoot, 'scripts', s), path.join(repoDir, 'scripts', s));
    }
  }
  fs.mkdirSync(path.join(repoDir, 'src', 'utils'), { recursive: true });
  fs.writeFileSync(path.join(repoDir, 'src', 'marker.ts'), 'export const marker = 1;\n');
  for (const srcRel of ['src/App.tsx', 'src/utils/simulator-storage.ts', 'src/utils/userscript-helpers.ts']) {
    if (fs.existsSync(path.join(realRoot, srcRel))) {
      fs.copyFileSync(path.join(realRoot, srcRel), path.join(repoDir, srcRel));
    }
  }

  const storageRoot = path.join(repoDir, 'sandbox-storage');
  fs.mkdirSync(path.join(storageRoot, 'memory'), { recursive: true });
  fs.mkdirSync(path.join(storageRoot, 'reviews', 'execution-4d-1'), { recursive: true });
  for (const rel of [
    'memory/workflow-policy.json',
    'memory/roadmap.json',
    'memory/execution-manifest.json',
    'memory/state.json',
    'memory/episodes.jsonl',
    'reviews/consensus-ledger.json',
    'reviews/stage-5-offline-export-bundle-assessment.json',
    'reviews/execution-4d-1/EXECUTION_4D_1_ACCEPTANCE_CRITERIA.json'
  ]) {
    const srcPath = path.join(realRoot, 'sandbox-storage', rel);
    if (fs.existsSync(srcPath)) {
      fs.copyFileSync(srcPath, path.join(storageRoot, rel));
    }
  }
  const miniManifest = JSON.parse(fs.readFileSync(path.join(storageRoot, 'memory', 'execution-manifest.json'), 'utf8'));
  if (!fs.existsSync(path.join(storageRoot, 'memory', 'state.json'))) {
    fs.writeFileSync(
      path.join(storageRoot, 'memory', 'state.json'),
      JSON.stringify({ schemaVersion: '1.0.0', currentStageId: 'stage-5-offline-export-bundle', latestExecution: { executionId: miniManifest.activeExecutionId } }, null, 2) + '\n'
    );
  }
  if (!fs.existsSync(path.join(storageRoot, 'memory', 'episodes.jsonl'))) {
    fs.writeFileSync(path.join(storageRoot, 'memory', 'episodes.jsonl'), '');
  }
  if (!fs.existsSync(path.join(storageRoot, 'reviews', 'consensus-ledger.json'))) {
    fs.writeFileSync(
      path.join(storageRoot, 'reviews', 'consensus-ledger.json'),
      JSON.stringify({ schemaVersion: '1.0.0', stages: {}, executions: {} }, null, 2) + '\n'
    );
  }
  const activeExec = miniManifest?.executions?.[miniManifest?.activeExecutionId];
  for (const spec of activeExec?.requiredArtifacts || []) {
    const rel = typeof spec === 'string' ? spec : spec?.path;
    if (!rel) continue;
    const srcArt = path.join(realRoot, rel);
    const dstArt = path.join(repoDir, rel);
    if (fs.existsSync(srcArt) && fs.statSync(srcArt).isFile()) {
      fs.mkdirSync(path.dirname(dstArt), { recursive: true });
      fs.copyFileSync(srcArt, dstArt);
    }
  }
  const realReviewsRoot = path.join(realRoot, 'sandbox-storage', 'reviews');
  for (const ent of fs.readdirSync(realReviewsRoot, { withFileTypes: true })) {
    if (!ent.isDirectory() || !ent.name.startsWith('execution-')) continue;
    const srcDir = path.join(realReviewsRoot, ent.name);
    const dstDir = path.join(storageRoot, 'reviews', ent.name);
    fs.mkdirSync(dstDir, { recursive: true });
    for (const child of fs.readdirSync(srcDir)) {
      if (child !== 'PUBLICATION_MANIFEST.json' && child !== 'RECOVERY_METADATA.md') {
        const srcChild = path.join(srcDir, child);
        if (fs.statSync(srcChild).isFile()) {
          fs.copyFileSync(srcChild, path.join(dstDir, child));
        }
      }
    }
  }
  return { repoDir, storageRoot };
}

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

    // Malformed acceptance record (explicitly test execution-4d-1 record)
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

    // Missing execution manifest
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
    // Existing blocked 4B execution must fail release/execution gate
    const blocked4b: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4b-security-and-production-hardening',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(blocked4b.exitCode, 2);
    assert.equal(blocked4b.blockedReason, 'blocked_or_partial_execution');

    // Halted 4A-R1 execution rejected
    const halted4a: any = evaluateAdversarialGate({
      storageRoot: tmpStorage,
      executionId: 'execution-4a-r1-audit-publication',
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(halted4a.exitCode, 2);
    assert.equal(halted4a.blockedReason, 'blocked_or_partial_execution');

    // Partial status rejected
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

    // Contradiction: criterion pending while consensusReached: true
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

    // Contradiction: releaseApproved: true while publicationStatus is publication-pending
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

    // CI mode without backups directory should succeed cleanly when requireArchives is false
    assert.equal(verifyBackupManifestIntegrity(repoDir, { storageRoot, requireArchives: false }).ok, true);
    assert.equal(verifyBackupManifestIntegrity(repoDir, { storageRoot, requireArchives: true }).ok, false);

    // Missing required artifact fails verifyExecutionIntegrity
    fs.unlinkSync(path.join(repoDir, 'README.md'));
    const missingArt = verifyExecutionIntegrity({ rootDir: repoDir, storageRoot });
    assert.equal(missingArt.ok, false);
    assert.ok(missingArt.errors.some((e: string) => e.includes('README.md')));

    // Checksum mismatch on required artifact fails verifyRequiredArtifacts
    fs.writeFileSync(path.join(repoDir, 'README.md'), 'tampered readme\n');
    const badSha = verifyRequiredArtifacts(repoDir, [{ path: 'README.md', sha256: 'a'.repeat(64) }], { storageRoot });
    assert.equal(badSha.ok, false);
    assert.ok(badSha.errors.some((e: string) => e.includes('checksum mismatch')));

    // Backup archive checksum mismatch detected when tarball present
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
    // Run execution-aware gate in isolated repo & persist candidateIdentity into isolated consensus-ledger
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

    // Mutating excluded runtime metadata (state.json / episodes.jsonl / PUBLICATION_MANIFEST.json / RECOVERY_METADATA.md) must NOT invalidate source digest
    const digestBefore = computeSourceManifestDigest(repoDir).sourceManifestDigest;
    fs.appendFileSync(path.join(storageRoot, 'memory', 'episodes.jsonl'), '{"ts":"2026-12-15T17:00:00Z","type":"backup","summary":"test"}\n');
    fs.writeFileSync(path.join(storageRoot, 'reviews', 'execution-4d-1', 'PUBLICATION_MANIFEST.json'), '{"generated":true}\n');
    fs.writeFileSync(path.join(storageRoot, 'reviews', 'execution-4d-1', 'RECOVERY_METADATA.md'), '# recovery\n');
    assert.equal(computeSourceManifestDigest(repoDir).sourceManifestDigest, digestBefore);
    assert.equal(verifyRecordedExecutionEvidence({ rootDir: repoDir, storageRoot, executionId: execId }).ok, true);

    // Mutating tracked source code invalidates recorded evidence immediately
    fs.writeFileSync(path.join(repoDir, 'src', 'marker.ts'), 'export const marker = 2;\n');
    const staleAfterSrc = verifyRecordedExecutionEvidence({ rootDir: repoDir, storageRoot, executionId: execId });
    assert.equal(staleAfterSrc.ok, false);
    assert.equal(staleAfterSrc.staleEvidence, true);
    assert.ok(staleAfterSrc.errors.some((e: string) => e.includes('Stale verification evidence')));

    // Gate with verifyRecorded: true rejects stale evidence cleanly
    const staleGate: any = evaluateAdversarialGate({
      rootDir: repoDir,
      storageRoot,
      verifyRecorded: true,
      noWrite: true,
      runCheck: makeAllPassCheckRunner()
    });
    assert.equal(staleGate.exitCode, 2);
    assert.equal(staleGate.blockedReason, 'stale_recorded_evidence');

    // Lockfile tampering also rejected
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

    // 1. Legacy Stage 5 hardcoded in CI must fail
    fs.writeFileSync(wfPath, baseWf.replace('npm run harness:gate:release -- --no-write --report-out=coverage/ci-gate-report.json', 'npm run harness:gate -- --stage=stage-5-offline-export-bundle'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);

    // 2. Reduced --skip-e2e in CI must fail
    fs.writeFileSync(wfPath, baseWf.replace('--no-write', '--no-write --skip-e2e'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);

    // 3. Privileged pull_request_target must fail
    fs.writeFileSync(wfPath, baseWf.replace('pull_request:', 'pull_request_target:'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);

    // 4. Floating bun-version: latest must fail
    fs.writeFileSync(wfPath, baseWf.replace("bun-version: '1.4.5'", 'bun-version: latest'));
    assert.equal(verifyCiWorkflowConfig(tmpRepo).ok, false);

    // 5. Missing contents: read permissions must fail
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
  assert.equal(integrityJson.version.expectedVersion, '2.12.0');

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
  assert.equal(status.authoritativeVersion, '2.12.0');
  assert.equal(status.activeExecutionId, manifest.activeExecutionId);
  assert.equal(status.executionManifestValid, true);
  assert.ok(status.candidateIdentity.sourceManifestDigest && status.candidateIdentity.sourceManifestDigest.length === 64);
  assert.ok(status.executionsSummary.blocked.includes('execution-4b-security-and-production-hardening'));
  assert.equal(status.releaseGovernanceStatus.publicationStatus, 'publication-pending');
  assert.equal(status.releaseGovernanceStatus.releaseApprovalStatus, 'blocked-pending-release-requirements');
});

test('4D-2.1: verifyPublicationHygiene passes real repository and rejects public/assets/aistudio leftovers, missing .gitignore exclusions, and non-synthetic tokens/keys', () => {
  const realHygiene: any = verifyPublicationHygiene(process.cwd());
  assert.equal(realHygiene.ok, true, `Expected real repository hygiene check to pass: ${realHygiene.errors.join('; ')}`);

  const { repoDir } = createMiniCandidateRepoFixture();
  try {
    fs.writeFileSync(
      path.join(repoDir, '.gitignore'),
      fs.readFileSync(path.join(process.cwd(), '.gitignore'), 'utf8')
    );
    assert.equal(verifyPublicationHygiene(repoDir).ok, true);

    // 1. Rejects leftover file under public/assets/aistudio/
    const aistudioDir = path.join(repoDir, 'public', 'assets', 'aistudio');
    fs.mkdirSync(aistudioDir, { recursive: true });
    fs.writeFileSync(path.join(aistudioDir, 'leaked_paste'), 'raw html paste');
    const leftoverRes: any = verifyPublicationHygiene(repoDir);
    assert.equal(leftoverRes.ok, false);
    assert.ok(leftoverRes.errors.some((e: string) => e.includes('public/assets/aistudio')));
    fs.rmSync(path.join(repoDir, 'public'), { recursive: true, force: true });

    // 2. Rejects missing required .gitignore pattern
    fs.writeFileSync(path.join(repoDir, '.gitignore'), 'node_modules/\ndist/\n');
    const missingGiRes: any = verifyPublicationHygiene(repoDir);
    assert.equal(missingGiRes.ok, false);
    assert.ok(missingGiRes.errors.some((e: string) => e.includes('.gitignore missing required publication exclusion')));
    fs.writeFileSync(
      path.join(repoDir, '.gitignore'),
      fs.readFileSync(path.join(process.cwd(), '.gitignore'), 'utf8')
    );

    // 3. Rejects leaked GitHub PAT & private key header in tracked file
    const leakedPat = ['ghp', '_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'].join('');
    fs.writeFileSync(path.join(repoDir, 'src', 'marker.ts'), `export const tok = '${leakedPat}';\n`);
    const patRes: any = verifyPublicationHygiene(repoDir);
    assert.equal(patRes.ok, false);
    assert.ok(patRes.errors.some((e: string) => e.includes('GitHub token pattern')));

    const privHeader = ['-----BEGIN', ' PRIVATE KEY-----'].join('');
    fs.writeFileSync(path.join(repoDir, 'src', 'marker.ts'), `${privHeader}\n`);
    const privRes: any = verifyPublicationHygiene(repoDir);
    assert.equal(privRes.ok, false);
    assert.ok(privRes.errors.some((e: string) => e.includes('private key header')));
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test('4D-2.2: verifyCiWorkflowConfig enforces zero warnings on 40-char SHA-pinned GitHub Actions and warns on floating tag refs', () => {
  const realWf: any = verifyCiWorkflowConfig(process.cwd());
  assert.equal(realWf.ok, true);
  assert.deepEqual(realWf.warnings, [], `Expected 0 SHA-pinning warnings in ci.yml: ${realWf.warnings.join('; ')}`);

  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-ci-sha-test-'));
  try {
    const wfPath = path.join(tmpRepo, '.github', 'workflows', 'ci.yml');
    fs.mkdirSync(path.dirname(wfPath), { recursive: true });
    const realCi = fs.readFileSync(path.join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8');
    fs.writeFileSync(wfPath, realCi.replace(/actions\/checkout@[0-9a-f]{40}(?:\s+#[^\n]*)?/, 'actions/checkout@v4'));
    const unpinnedRes: any = verifyCiWorkflowConfig(tmpRepo);
    assert.equal(unpinnedRes.ok, true);
    assert.ok(unpinnedRes.warnings.some((w: string) => w.includes('actions/checkout@v4')));
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Execution 4D-3A-R1: CI-OBS-02 & PUB-OBS-03 Regression Suite
// ---------------------------------------------------------------------------

test('4D-3A.1 (CI-OBS-02): Adversarial gate retains failing middle-of-stream test identity, assertion, stack, exitCode, and totals while sanitizing secrets and DOM captures', () => {
  // Build a >50 KB TAP stream where test #100 of 200 fails right in the middle
  const tapLines: string[] = ['TAP version 13'];
  for (let i = 1; i <= 200; i++) {
    if (i === 100) {
      tapLines.push('not ok 100 - 38. Isolated backup failure probe in middle of long run');
      tapLines.push('  ---');
      tapLines.push('  duration_ms: 42.5');
      tapLines.push('  location: \'/home/devuser/work/src/utils/userscript-helpers.test.ts:1510:5\'');
      tapLines.push('  failureType: \'testCodeFailure\'');
      tapLines.push('  error: |-');
      tapLines.push('    AssertionError [ERR_ASSERTION]: Archive missing at https://example.test/?key=AIzaSyMockLeakSecret12345678901234567');
      tapLines.push('  name: \'AssertionError\'');
      tapLines.push('  code: \'ERR_ASSERTION\'');
      tapLines.push('  actual: \'missing-archive\'');
      tapLines.push('  expected: \'valid-archive\'');
      tapLines.push('  stack: |-');
      tapLines.push('    TestContext.<anonymous> (/Users/devuser/project/src/utils/userscript-helpers.test.ts:1510:5)');
      tapLines.push('    <ytd-app><div id="secret-dom">RAW DOM PAYLOAD</div></ytd-app>');
      tapLines.push('  ...');
    } else {
      tapLines.push(`ok ${i} - Passing synthetic check #${i} ${'x'.repeat(230)}`);
    }
  }
  tapLines.push('# tests 200');
  tapLines.push('# pass 199');
  tapLines.push('# fail 1');
  tapLines.push('# skipped 0');
  const rawTap = tapLines.join('\n');
  assert.ok(rawTap.length > 48000, 'Fixture exceeds 45 KB');

  const diag = extractFailureDiagnostics(rawTap, 1, 7500);
  assert.ok(diag.boundedError.length <= 7500, 'Output stays within size budget');
  assert.equal(diag.failureDetails.exitCode, 1);
  assert.deepEqual(diag.failureDetails.totals, { tests: 200, pass: 199, fail: 1, skipped: 0 });
  assert.equal(diag.failureDetails.totalFailingExtracted, 1);
  assert.equal(diag.failureDetails.failingTests[0].index, 100);
  assert.match(diag.failureDetails.failingTests[0].name, /38\. Isolated backup failure probe/);
  assert.equal(diag.failureDetails.failingTests[0].assertionType, 'AssertionError');
  assert.equal(diag.failureDetails.failingTests[0].actual, "'missing-archive'");
  assert.equal(diag.failureDetails.failingTests[0].expected, "'valid-archive'");
  assert.ok(diag.boundedError.includes('not ok 100 - 38. Isolated backup failure probe'));
  // Ensure sensitive tokens, ?key=, DOM capture, and user home directories were redacted
  assert.equal(diag.boundedError.includes('AIzaSyMockLeakSecret12345678901234567'), false);
  assert.equal(diag.boundedError.includes('RAW DOM PAYLOAD'), false);
  assert.equal(diag.boundedError.includes('/home/devuser/'), false);
  assert.equal(diag.boundedError.includes('/Users/devuser/'), false);
  assert.ok(diag.boundedError.includes('[REDACTED]') || diag.boundedError.includes('[REDACTED_TOKEN]'));
  assert.ok(diag.boundedError.includes('[REDACTED_DOM_CAPTURE]'));
  assert.ok(diag.boundedError.includes('<USER_HOME>'));

  // Also test real failing child process via defaultRunCheck + evaluateAdversarialGate wiring
  const tmpFailScript = path.join(os.tmpdir(), `yt-ci-obs02-${Date.now()}.mjs`);
  fs.writeFileSync(
    tmpFailScript,
    `console.log('TAP version 13');
for (let i = 1; i <= 150; i++) {
  if (i === 77) {
    console.log('not ok 77 - Middle Child Check Failure');
    console.log('  ---');
    console.log('  name: "AssertionError"');
    console.log('  error: "Expected 1 to equal 2 with ghp_' + 'AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"');
    console.log('  expected: "2"');
    console.log('  actual: "1"');
    console.log('  ...');
  } else {
    console.log('ok ' + i + ' - pad ' + 'a'.repeat(280));
  }
}
console.log('# tests 150\\n# pass 149\\n# fail 1');
// Allow piped stdout to drain before the expected nonzero exit.
process.exitCode = 1;`
  );
  try {
    const checkRes: any = defaultRunCheck('node', [tmpFailScript], process.cwd());
    assert.equal(checkRes.ok, false);
    assert.equal(checkRes.exitCode, 1);
    assert.equal(checkRes.failureDetails.failingTests[0].index, 77);
    assert.equal(checkRes.error.includes('AbCdEfGhIjKlMnOpQrStUvWxYz0123456789'), false);

    const { tmpDir, tmpStorage } = createTempStorageFixture();
    try {
      const gateRes: any = evaluateAdversarialGate({
        storageRoot: tmpStorage,
        noWrite: true,
        runCheck: (key: string) => (key === 'unit' ? checkRes : makeAllPassCheckRunner()(key))
      });
      assert.equal(gateRes.exitCode, 2);
      assert.equal(gateRes.currentVerification.automatedChecks.unit.failureDetails.failingTests[0].index, 77);
      assert.equal(gateRes.diagnostics.failedCheckDetails.unit.totals.fail, 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(tmpFailScript, { force: true });
  }
  assert.equal(sanitizeDiagnosticText('Cookie: SAPISID=abc\n').includes('SAPISID=abc'), false);
});

function initTempGitRepo(repoDir: string) {
  execFileSync('git', ['init'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.email', 'test@example.invalid'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['config', 'user.name', 'Test Runner'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['add', '-A'], { cwd: repoDir, stdio: 'pipe' });
  execFileSync('git', ['commit', '-m', 'init fixture'], { cwd: repoDir, stdio: 'pipe' });
}

test('4D-3A.2 (PUB-OBS-03): Rejects prohibited archive already tracked in Git even when .gitignore excludes its path and sourceManifestDigest matches', () => {
  const { repoDir, storageRoot } = createMiniCandidateRepoFixture();
  try {
    const cleanDigest = computeSourceManifestDigest(repoDir).sourceManifestDigest;
    initTempGitRepo(repoDir);

    // Clean git-tracked tree passes
    const cleanGitRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'git-tracked' });
    assert.equal(cleanGitRes.ok, true, `Clean git fixture should pass: ${cleanGitRes.errors.join('; ')}`);

    // Force-track a prohibited backup tarball despite .gitignore excluding sandbox-storage/backups/*.tar.gz
    const backupsDir = path.join(storageRoot, 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    fs.writeFileSync(path.join(backupsDir, 'snap-20261115-084630-leaked.tar.gz'), 'prohibited-backup-tarball');
    execFileSync('git', ['add', '-f', 'sandbox-storage/backups/snap-20261115-084630-leaked.tar.gz'], {
      cwd: repoDir,
      stdio: 'pipe'
    });

    // Source candidate digest STILL matches cleanly, yet publication-tree hygiene MUST reject it
    assert.equal(computeSourceManifestDigest(repoDir).sourceManifestDigest, cleanDigest);
    const leakedGitRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'auto' });
    assert.equal(leakedGitRes.ok, false);
    assert.equal(leakedGitRes.mode, 'git-tracked');
    assert.ok(leakedGitRes.prohibitedPaths.some((p: any) => p.path.includes('snap-20261115-084630-leaked.tar.gz')));

    const fullIntegrity: any = verifyExecutionIntegrity({ rootDir: repoDir, storageRoot });
    assert.equal(fullIntegrity.ok, false);
    assert.ok(fullIntegrity.errors.some((e: string) => e.includes('snap-20261115-084630-leaked.tar.gz')));
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test('4D-3A.3 (PUB-OBS-03): Private local untracked archive does NOT trigger false failure in local-workspace or git-tracked modes', () => {
  const { repoDir, storageRoot } = createMiniCandidateRepoFixture();
  try {
    const backupsDir = path.join(storageRoot, 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    fs.writeFileSync(path.join(backupsDir, 'snap-local-private-checkpoint.tar.gz'), 'private-local-only');

    // Local-workspace (no .git) permits ignored local backups
    const localRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'local-workspace' });
    assert.equal(localRes.ok, true, `Local workspace mode must allow local private backups: ${localRes.errors.join('; ')}`);

    // Git-tracked repo where archive is untracked and gitignored also passes
    initTempGitRepo(repoDir);
    const gitRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'git-tracked' });
    assert.equal(gitRes.ok, true, `Git-tracked mode ignores untracked gitignored backups: ${gitRes.errors.join('; ')}`);
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test('4D-3A.4 (PUB-OBS-03): Clean Git checkout with approved governance metadata passes even when latest.json references absent archive; non-git mode=' +
  "'git-tracked' reports explicit unverified status", () => {
  const { repoDir, storageRoot } = createMiniCandidateRepoFixture();
  try {
    // Non-git tree requested with mode='git-tracked' must NOT fabricate pass
    const noGitRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'git-tracked' });
    assert.equal(noGitRes.ok, false);
    assert.equal(noGitRes.gitInspectionStatus, 'git-unavailable-not-verified');

    // Add approved non-manifest governance files (including latest.json referencing an absent tarball)
    fs.writeFileSync(path.join(storageRoot, 'README.md'), '# Governance Storage\n');
    fs.mkdirSync(path.join(storageRoot, 'backups'), { recursive: true });
    fs.writeFileSync(
      path.join(storageRoot, 'backups', 'latest.json'),
      JSON.stringify({ id: 'snap-absent', archiveSha256: 'a'.repeat(64), archivePath: 'sandbox-storage/backups/snap-absent.tar.gz' })
    );
    fs.writeFileSync(path.join(storageRoot, 'backups', 'index.json'), JSON.stringify({ backups: [] }));
    fs.writeFileSync(path.join(storageRoot, 'reviews', 'execution-4d-2', 'PUBLICATION_MANIFEST.json'), '{}');
    fs.writeFileSync(path.join(storageRoot, 'reviews', 'execution-4d-2', 'RECOVERY_METADATA.md'), '# recovery\n');

    initTempGitRepo(repoDir);
    const cleanRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'git-tracked' });
    assert.equal(cleanRes.ok, true, `Approved governance metadata should pass: ${cleanRes.errors.join('; ')}`);
    assert.ok(cleanRes.approvedNonManifestPaths.some((a: any) => a.path === 'sandbox-storage/README.md'));
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test('4D-3A.5 (PUB-OBS-03): Sanitized export staging mode rejects non-manifest prohibited or unclassified files and scans review files without blind exemptions', () => {
  const { repoDir, storageRoot } = createMiniCandidateRepoFixture();
  try {
    // Clean sanitized-export tree passes
    const okStage: any = verifyPublicationTreeHygiene(repoDir, { mode: 'sanitized-export' });
    assert.equal(okStage.ok, true, `Clean sanitized export failed: ${okStage.errors.join('; ')}`);

    // Unclassified extra file rejected in sanitized-export
    fs.writeFileSync(path.join(repoDir, 'sandbox-storage', 'stray-private-note.txt'), 'stray');
    const strayRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'sanitized-export' });
    assert.equal(strayRes.ok, false);
    assert.ok(strayRes.unclassifiedPaths.some((u: any) => u.path === 'sandbox-storage/stray-private-note.txt'));
    fs.rmSync(path.join(repoDir, 'sandbox-storage', 'stray-private-note.txt'));

    // Archive file rejected in sanitized-export even if under sandbox-storage/backups/
    fs.mkdirSync(path.join(storageRoot, 'backups'), { recursive: true });
    fs.writeFileSync(path.join(storageRoot, 'backups', 'snap-export-leak.tar.gz'), 'leak');
    const tarStageRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'sanitized-export' });
    assert.equal(tarStageRes.ok, false);
    assert.ok(tarStageRes.prohibitedPaths.some((p: any) => p.path.includes('snap-export-leak.tar.gz')));
    fs.rmSync(path.join(storageRoot, 'backups'), { recursive: true, force: true });

    // Review file containing raw YouTube session field MUST be caught (no blind sandbox-storage/reviews/ exemption!)
    const leakedReview = path.join(storageRoot, 'reviews', 'execution-4d-2', 'RAW_LEAK_CHECK.md');
    fs.writeFileSync(leakedReview, '{"USER_ACCOUNT_NAME":"private.user@example.org"}\n');
    const reviewLeakRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'sanitized-export' });
    assert.equal(reviewLeakRes.ok, false);
    assert.ok(reviewLeakRes.errors.some((e: string) => e.includes('RAW_LEAK_CHECK.md')));
  } finally {
    fs.rmSync(repoDir, { recursive: true, force: true });
  }
});

test('4D-3A.6 (PUB-OBS-03): CI workflow validation rejects removal of verify:publication-tree enforcement step', () => {
  const realWf: any = verifyCiWorkflowConfig(process.cwd());
  assert.equal(realWf.ok, true, `Expected real ci.yml to pass: ${realWf.errors.join('; ')}`);
  assert.equal(realWf.warnings.length, 0);

  const tmpRepo = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-ci-pubtree-'));
  try {
    const wfPath = path.join(tmpRepo, '.github', 'workflows', 'ci.yml');
    fs.mkdirSync(path.dirname(wfPath), { recursive: true });
    const baseWf = fs.readFileSync(path.join(process.cwd(), '.github', 'workflows', 'ci.yml'), 'utf8');
    fs.writeFileSync(wfPath, baseWf.replace('npm run verify:publication-tree', 'echo skipped-pub-tree'));
    const missingPubStep = verifyCiWorkflowConfig(tmpRepo);
    assert.equal(missingPubStep.ok, false);
    assert.ok(missingPubStep.errors.some((e: string) => e.includes('verify:publication-tree')));
  } finally {
    fs.rmSync(tmpRepo, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// Execution 4D-3A-R2: Vite Security & Windows Portability Regression Tests
// ---------------------------------------------------------------------------

function compareSemverTuple(a: string, b: string): number {
  const pa = a.split('-')[0].split('.').map((n) => Number(n) || 0);
  const pb = b.split('-')[0].split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  }
  return 0;
}

test('4D-3A-R2.1 (DEP-SEC): Vite & Rolldown versions patch GHSA-p4f5-76q4-ffq7 and dev server defaults to loopback 127.0.0.1 outside sandboxes', () => {
  const root = process.cwd();
  const vitePkg = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', 'vite', 'package.json'), 'utf8'));
  const rolldownPkgPath = path.join(root, 'node_modules', 'rolldown', 'package.json');
  assert.ok(compareSemverTuple(vitePkg.version, '8.3.7') >= 0, `Vite ${vitePkg.version} must be >= 8.3.7 to patch GHSA-p4f5-76q4-ffq7`);
  if (fs.existsSync(rolldownPkgPath)) {
    const rolldownPkg = JSON.parse(fs.readFileSync(rolldownPkgPath, 'utf8'));
    assert.ok(compareSemverTuple(rolldownPkg.version, '1.2.17') >= 0, `Rolldown ${rolldownPkg.version} must be >= 1.2.17`);
  }

  const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.dev.includes('0.0.0.0'), false, 'Default package.json dev script must not hardcode --host=0.0.0.0');
  assert.ok(pkg.scripts['dev:local']?.includes('127.0.0.1'), 'package.json exposes explicit loopback dev:local script');
  assert.equal(pkg.dependencies.vite, '^8.4.4');

  // Loopback default outside cloud sandbox env markers
  assert.equal(resolveDefaultDevHost({}), '127.0.0.1');
  assert.equal(resolveDefaultDevHost({ VITE_DEV_HOST: '127.0.0.1', APPLET_ID: 'sandbox' }), '127.0.0.1');
  assert.equal(resolveDefaultDevHost({ APPLET_ID: 'sandbox' }), '0.0.0.0');

  const simTestSrc = fs.readFileSync(path.join(root, 'test_simulator_ui.js'), 'utf8');
  assert.ok(simTestSrc.includes("host: '127.0.0.1'"), 'Playwright simulator server binds strictly to 127.0.0.1');
});

test('4D-3A-R2.2 (WIN-PORT): Windows npm/npx command resolution, backslash path hygiene, CRLF diagnostics, and cross-platform scripts behave consistently', () => {
  const npmWin = resolveProcessSpec('npm', ['run', 'lint'], 'win32');
  assert.equal(npmWin.command, 'npm.cmd');
  assert.equal(npmWin.shell, true);
  assert.deepEqual(npmWin.args, ['run', 'lint']);

  const npxWin = resolveProcessSpec('npx', ['--yes', 'tsx'], 'win32');
  assert.equal(npxWin.command, 'npx.cmd');
  assert.equal(npxWin.shell, true);

  const nodeWin = resolveProcessSpec('node', ['run_all_tests.js'], 'win32');
  assert.equal(nodeWin.command, 'node');
  assert.equal(nodeWin.shell, false);

  const npmLinux = resolveProcessSpec('npm', ['run', 'lint'], 'linux');
  assert.equal(npmLinux.command, 'npm');
  assert.equal(npmLinux.shell, false);

  // Windows backslash paths normalize cleanly in publication hygiene classifier & home redaction
  const winBackslashArchive = classifyPublicationPath('sandbox-storage\\backups\\snap-test.tar.gz', new Set());
  assert.equal(winBackslashArchive.status, 'prohibited');
  assert.equal(winBackslashArchive.classification, 'prohibited-backup-archive');

  const redactedWinHome = sanitizeDiagnosticText('Error in C:\\Users\\ExampleOwner\\repo\\script.mjs');
  assert.equal(redactedWinHome.includes('ExampleOwner'), false);
  assert.ok(redactedWinHome.includes('<USER_HOME>'));

  // CRLF TAP output parsing matches LF cleanly
  const crlfDiag = extractFailureDiagnostics(
    'TAP version 13\r\nnot ok 2 - Windows CRLF test\r\n  ---\r\n  name: "AssertionError"\r\n  error: "boom"\r\n  ...\r\n# tests 2\r\n# pass 1\r\n# fail 1\r\n',
    1,
    4000
  );
  assert.equal(crlfDiag.failureDetails.totalFailingExtracted, 1);
  assert.equal(crlfDiag.failureDetails.failingTests[0].index, 2);

  // Top-level .gitattributes enforces consistent LF hashes & clean script uses cross-platform Node fs.rmSync
  const gitattributes = fs.readFileSync(path.join(process.cwd(), '.gitattributes'), 'utf8');
  assert.ok(gitattributes.includes('* text=auto eol=lf'));
  const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.clean.startsWith('rm '), false);

  // test_simulator_ui.js uses fileURLToPath instead of file://${process.argv[1]}
  const simTestSrc = fs.readFileSync(path.join(process.cwd(), 'test_simulator_ui.js'), 'utf8');
  assert.equal(simTestSrc.includes('file://${process.argv[1]}'), false);
  assert.ok(simTestSrc.includes('fileURLToPath(import.meta.url)'));
});

test('4D-3A-R2.3 (PRIV-GOV): Quarantine recovery assets stay excluded from source manifest and governance acceptance records classify cleanly', () => {
  const manifestFiles = collectManifestFiles(process.cwd());
  assert.equal(
    manifestFiles.some((p: string) => p.startsWith('sandbox-storage/quarantine/') || p.endsWith('.bundle') || p.endsWith('.tar.gz')),
    false,
    'Private recovery bundles, tarballs, and quarantine files must never enter source manifest'
  );

  const acClass = classifyPublicationPath('sandbox-storage/reviews/execution-4d-3a-r2/EXECUTION_4D_3A_R2_ACCEPTANCE_CRITERIA.json', new Set());
  assert.equal(acClass.status, 'allowed');
  assert.equal(acClass.classification, 'approved-acceptance-record');

  const qClass = classifyPublicationPath('sandbox-storage/quarantine/recovered-history/repo-history-pre-cleanup.bundle', new Set());
  assert.equal(qClass.status, 'prohibited');
  assert.equal(qClass.classification, 'prohibited-quarantine-artifact');
});



