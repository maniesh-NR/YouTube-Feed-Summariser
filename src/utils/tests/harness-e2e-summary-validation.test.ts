import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  E2E_SUMMARY_NUMERIC_FIELDS,
  evaluateAdversarialGate,
  parseE2eSummary,
  resolveUnitTestFiles,
  validateE2eStructuredSummary
} from '../../../scripts/adversarial-gate.mjs';
import { normalizeSuiteOutcome, runE2eSuites } from '../../../scripts/e2e-runner.mjs';
import { createTempStorageFixture, makeAllPassCheckRunner } from './harness-test-fixtures';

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

  assertRejectedCase('Minimal misleading summary', { allPassed: true, totalChecks: 1 }, 'suitesTotal');

  const noTotalPassed = { ...validFiveSuiteSummary };
  delete (noTotalPassed as any).totalPassed;
  assertRejectedCase('Missing totalPassed', noTotalPassed, 'totalPassed');

  const noSuitesTotal = { ...validFiveSuiteSummary };
  delete (noSuitesTotal as any).suitesTotal;
  assertRejectedCase('Missing suitesTotal', noSuitesTotal, 'suitesTotal');

  const noAllPassed = { ...validFiveSuiteSummary };
  delete (noAllPassed as any).allPassed;
  assertRejectedCase('Missing allPassed', noAllPassed, 'allPassed');

  assertRejectedCase('Wrong numeric field type', { ...validFiveSuiteSummary, totalPassed: '1163' }, 'totalPassed');
  assertRejectedCase('Wrong boolean field type', { ...validFiveSuiteSummary, allPassed: 'true' }, 'allPassed');
  assertRejectedCase('Negative count', { ...validFiveSuiteSummary, totalSkipped: -1 }, 'totalSkipped');
  assertRejectedCase('Fractional count', { ...validFiveSuiteSummary, totalPassed: 1162.5 }, 'totalPassed');
  assertRejectedCase('Bucket sum mismatch', { ...validFiveSuiteSummary, totalPassed: 1162, totalChecks: 1163 }, 'totalChecks');
  assertRejectedCase('suitesPassed !== suitesTotal', { ...validFiveSuiteSummary, suitesPassed: 4, suitesTotal: 5 }, 'suitesPassed');
  assertRejectedCase('Non-zero skipped', { ...validFiveSuiteSummary, totalPassed: 1162, totalSkipped: 1, totalChecks: 1163 }, 'totalSkipped');
  assertRejectedCase('Non-zero unsupported', { ...validFiveSuiteSummary, totalPassed: 1162, totalUnsupported: 1, totalChecks: 1163 }, 'totalUnsupported');
  assertRejectedCase('Non-zero failed', { ...validFiveSuiteSummary, totalPassed: 1162, totalFailed: 1, totalChecks: 1163 }, 'totalFailed');
  assertRejectedCase('Non-zero notExecuted', { ...validFiveSuiteSummary, totalPassed: 1162, totalNotExecuted: 1, totalChecks: 1163 }, 'totalNotExecuted');
  assertRejectedCase('Process failed status', validFiveSuiteSummary, 'process', { ok: false, status: 'failed' });
  assertRejectedCase('Non-zero exitCode with ok=true', validFiveSuiteSummary, 'exitCode=1', { ok: true, status: 'passed', exitCode: 1 });
});
