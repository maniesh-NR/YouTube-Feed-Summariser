import assert from 'node:assert/strict';

export const ALLOWED_CHECK_STATUSES = ['passed', 'failed', 'skipped', 'unsupported', 'not_executed'];

/**
 * Normalizes a single E2E suite return value without ever equating `total` to `passed`
 * when checks fail, are skipped, are unsupported, or were not executed.
 */
export function normalizeSuiteOutcome(spec, rawResult, progress = {}) {
  const expectedTotal =
    Number.isFinite(Number(spec?.expectedTotal)) && Number(spec.expectedTotal) >= 0
      ? Math.floor(Number(spec.expectedTotal))
      : null;

  const rawPassed = Number(rawResult?.passed ?? progress?.passed ?? 0);
  const rawFailed = Number(rawResult?.failed ?? progress?.failed ?? 0);
  const rawSkipped = Number(rawResult?.skipped ?? progress?.skipped ?? 0);
  const rawUnsupported = Number(rawResult?.unsupported ?? progress?.unsupported ?? 0);
  const rawNotExecuted = Number(rawResult?.notExecuted ?? progress?.notExecuted ?? 0);

  const passed = Number.isFinite(rawPassed) && rawPassed >= 0 ? Math.floor(rawPassed) : 0;
  const failed = Number.isFinite(rawFailed) && rawFailed >= 0 ? Math.floor(rawFailed) : 0;
  const skipped = Number.isFinite(rawSkipped) && rawSkipped >= 0 ? Math.floor(rawSkipped) : 0;
  const unsupported = Number.isFinite(rawUnsupported) && rawUnsupported >= 0 ? Math.floor(rawUnsupported) : 0;

  let notExecuted = Number.isFinite(rawNotExecuted) && rawNotExecuted >= 0 ? Math.floor(rawNotExecuted) : 0;

  const explicitTotal =
    rawResult && Number.isFinite(Number(rawResult.total)) && Number(rawResult.total) >= 0
      ? Math.floor(Number(rawResult.total))
      : null;

  // Determine non-tautological baseline total from expectedTotal or explicitTotal when available.
  const targetTotal = expectedTotal !== null ? expectedTotal : explicitTotal;
  const accounted = passed + failed + skipped + unsupported + notExecuted;
  if (targetTotal !== null && accounted < targetTotal) {
    notExecuted += targetTotal - accounted;
  }

  const total = passed + failed + skipped + unsupported + notExecuted;
  const countMismatch =
    (expectedTotal !== null && total !== expectedTotal) ||
    (explicitTotal !== null && total !== explicitTotal) ||
    (expectedTotal !== null && explicitTotal !== null && explicitTotal !== expectedTotal);

  const ok =
    !countMismatch &&
    failed === 0 &&
    skipped === 0 &&
    unsupported === 0 &&
    notExecuted === 0 &&
    passed === total &&
    total > 0;

  return {
    id: spec.id,
    name: spec.name,
    status: ok ? 'passed' : 'failed',
    ok,
    passed,
    failed,
    skipped,
    unsupported,
    notExecuted,
    expectedTotal,
    total,
    countMismatch
  };
}

/**
 * Executes a list of E2E suites sequentially with isolated state cleanup,
 * continuing subsequent safe suites on exception unless marked unsafeToContinue.
 */
export async function runE2eSuites(suiteSpecs, options = {}) {
  const startTime = Date.now();
  const logger = options.logger || console;
  const beforeEachSuite = typeof options.beforeEachSuite === 'function' ? options.beforeEachSuite : null;
  const afterEachSuite = typeof options.afterEachSuite === 'function' ? options.afterEachSuite : null;
  const stopOnUnsafe = options.stopOnUnsafe !== false;

  const suiteResults = [];
  let abortedRemaining = false;
  let abortReason = '';

  for (let i = 0; i < suiteSpecs.length; i++) {
    const spec = suiteSpecs[i];
    if (abortedRemaining) {
      const expectedTotal =
        Number.isFinite(Number(spec?.expectedTotal)) && Number(spec.expectedTotal) >= 0
          ? Math.floor(Number(spec.expectedTotal))
          : 1;
      suiteResults.push({
        id: spec.id,
        name: spec.name,
        status: 'not_executed',
        ok: false,
        passed: 0,
        failed: 0,
        skipped: 0,
        unsupported: 0,
        notExecuted: expectedTotal,
        expectedTotal: Number.isFinite(Number(spec?.expectedTotal)) ? Math.floor(Number(spec.expectedTotal)) : null,
        total: expectedTotal,
        durationMs: 0,
        reason: abortReason || 'Not executed after preceding unsafe suite failure.'
      });
      continue;
    }

    const suiteStart = Date.now();
    const progress = {
      passed: 0,
      failed: 0,
      skipped: 0,
      unsupported: 0,
      notExecuted: 0
    };
    const tracker = {
      recordPass(n = 1) {
        progress.passed += Math.max(0, Math.floor(Number(n) || 0));
      },
      recordSkip(n = 1) {
        progress.skipped += Math.max(0, Math.floor(Number(n) || 0));
      },
      recordUnsupported(n = 1) {
        progress.unsupported += Math.max(0, Math.floor(Number(n) || 0));
      }
    };

    try {
      if (beforeEachSuite) {
        await beforeEachSuite(spec);
      }
      const rawResult = await spec.run({ tracker, progress });
      const normalized = normalizeSuiteOutcome(spec, rawResult, progress);
      suiteResults.push({
        ...normalized,
        durationMs: Date.now() - suiteStart,
        ...(rawResult?.unsafe ? { unsafe: true } : {})
      });
      if ((spec.unsafeToContinue || rawResult?.unsafe) && !normalized.ok && stopOnUnsafe) {
        abortedRemaining = true;
        abortReason = `Stopped remaining suites after unsafe failure in "${spec.id}".`;
      }
    } catch (err) {
      const expectedTotal =
        Number.isFinite(Number(spec?.expectedTotal)) && Number(spec.expectedTotal) >= 0
          ? Math.floor(Number(spec.expectedTotal))
          : null;
      const errPassed =
        Number.isFinite(Number(err?.passedBeforeFailure)) && Number(err.passedBeforeFailure) >= 0
          ? Math.floor(Number(err.passedBeforeFailure))
          : progress.passed;
      const failedCount = Math.max(1, progress.failed || 1);
      const accounted = errPassed + failedCount + progress.skipped + progress.unsupported;
      const notExecutedCount =
        expectedTotal !== null
          ? Math.max(0, expectedTotal - accounted)
          : progress.notExecuted;
      const total = accounted + notExecutedCount;

      const errorMessage = err?.message || String(err);
      const errorStack = err?.stack || String(err);
      logger.error(`\n❌ SUITE FAILURE [${spec.id} — ${spec.name}]:`);
      logger.error(errorStack);

      suiteResults.push({
        id: spec.id,
        name: spec.name,
        status: 'failed',
        ok: false,
        passed: errPassed,
        failed: failedCount,
        skipped: progress.skipped,
        unsupported: progress.unsupported,
        notExecuted: notExecutedCount,
        expectedTotal,
        total,
        durationMs: Date.now() - suiteStart,
        error: {
          message: errorMessage,
          stack: errorStack
        }
      });

      const isUnsafe = Boolean(spec.unsafeToContinue || err?.unsafeToContinue);
      if (isUnsafe && stopOnUnsafe) {
        abortedRemaining = true;
        abortReason = `Stopped remaining suites after unsafe exception in "${spec.id}": ${errorMessage}`;
      }
    } finally {
      if (afterEachSuite) {
        try {
          await afterEachSuite(spec);
        } catch (cleanupErr) {
          const cleanupMessage = cleanupErr?.message || String(cleanupErr);
          const cleanupStack = cleanupErr?.stack || String(cleanupErr);
          logger.error(`\n❌ CLEANUP FAILURE [${spec.id} — ${spec.name}]:`, cleanupStack);
          const currentResult = suiteResults[suiteResults.length - 1];
          if (currentResult && currentResult.id === spec.id) {
            currentResult.ok = false;
            currentResult.status = 'failed';
            currentResult.failed += 1;
            currentResult.total =
              currentResult.passed +
              currentResult.failed +
              currentResult.skipped +
              currentResult.unsupported +
              currentResult.notExecuted;
            currentResult.cleanupError = {
              message: cleanupMessage,
              stack: cleanupStack
            };
          }
          const isUnsafeCleanup = Boolean(spec.unsafeToContinue || cleanupErr?.unsafeToContinue);
          if (isUnsafeCleanup && stopOnUnsafe && !abortedRemaining) {
            abortedRemaining = true;
            abortReason = `Stopped remaining suites after unsafe cleanup failure in "${spec.id}": ${cleanupMessage}`;
          }
        }
      }
    }
  }

  const totalPassed = suiteResults.reduce((acc, s) => acc + s.passed, 0);
  const totalFailed = suiteResults.reduce((acc, s) => acc + s.failed, 0);
  const totalSkipped = suiteResults.reduce((acc, s) => acc + s.skipped, 0);
  const totalUnsupported = suiteResults.reduce((acc, s) => acc + s.unsupported, 0);
  const totalNotExecuted = suiteResults.reduce((acc, s) => acc + s.notExecuted, 0);
  const totalChecks = totalPassed + totalFailed + totalSkipped + totalUnsupported + totalNotExecuted;

  const suitesTotal = suiteResults.length;
  const suitesPassed = suiteResults.filter((s) => s.status === 'passed' && s.ok).length;
  const suitesFailed = suiteResults.filter((s) => s.status === 'failed').length;
  const suitesNotExecuted = suiteResults.filter((s) => s.status === 'not_executed').length;

  assert.equal(
    totalChecks,
    totalPassed + totalFailed + totalSkipped + totalUnsupported + totalNotExecuted,
    'E2E accounting invariant: totalChecks equals sum of check status buckets'
  );

  const allPassed =
    suitesTotal > 0 &&
    suitesPassed === suitesTotal &&
    suitesFailed === 0 &&
    suitesNotExecuted === 0 &&
    totalFailed === 0 &&
    totalSkipped === 0 &&
    totalUnsupported === 0 &&
    totalNotExecuted === 0 &&
    totalPassed === totalChecks &&
    totalChecks > 0;

  return {
    allPassed,
    durationMs: Date.now() - startTime,
    suitesTotal,
    suitesPassed,
    suitesFailed,
    suitesNotExecuted,
    totalPassed,
    totalFailed,
    totalSkipped,
    totalUnsupported,
    totalNotExecuted,
    totalChecks,
    suites: suiteResults
  };
}
