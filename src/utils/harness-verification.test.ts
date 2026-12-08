import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  E2E_SUMMARY_NUMERIC_FIELDS,
  STAGE_SCHEMAS,
  evaluateAdversarialGate,
  normalizeLegacyStageRecord,
  parseE2eSummary,
  resolveUnitTestFiles,
  validateE2eStructuredSummary
} from '../../scripts/adversarial-gate.mjs';
import { buildHarnessStatus } from '../../scripts/harness-memory.mjs';
import { normalizeSuiteOutcome, runE2eSuites } from '../../scripts/e2e-runner.mjs';

function createTempStorageFixture() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-harness-f09-'));
  const realStorage = path.resolve(process.cwd(), 'sandbox-storage');
  const tmpStorage = path.join(tmpDir, 'sandbox-storage');
  fs.mkdirSync(path.join(tmpStorage, 'memory'), { recursive: true });
  fs.mkdirSync(path.join(tmpStorage, 'reviews'), { recursive: true });

  for (const rel of [
    'memory/workflow-policy.json',
    'memory/roadmap.json',
    'memory/state.json',
    'memory/episodes.jsonl',
    'reviews/consensus-ledger.json'
  ]) {
    fs.copyFileSync(path.join(realStorage, rel), path.join(tmpStorage, rel));
  }

  for (const name of fs.readdirSync(path.join(realStorage, 'reviews'))) {
    if (name.endsWith('-assessment.json')) {
      fs.copyFileSync(
        path.join(realStorage, 'reviews', name),
        path.join(tmpStorage, 'reviews', name)
      );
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
