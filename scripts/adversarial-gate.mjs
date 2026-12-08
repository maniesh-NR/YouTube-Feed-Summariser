#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const DEFAULT_ROOT = path.resolve(process.cwd());

export const CHECK_STATUSES = ['passed', 'failed', 'skipped', 'unsupported', 'not_executed'];

export const AUTOMATED_CHECK_MAP = {
  'syntax:userscript': 'syntax',
  'unit:tsx-helpers': 'unit',
  'e2e:run_all_tests': 'e2e',
  'lint:tsc': 'lint',
  'build:vite': 'build'
};

export const MANUAL_BROWSER_CHECKS = new Set([
  'browser:chromium-multi-window',
  'browser:chromium-autotitle-dearrow',
  'browser:chromium-spa-stress',
  'browser:chromium-mobile-desktop'
]);

export const STAGE_SCHEMAS = {
  'stage-0-baseline-examination': {
    stageId: 'stage-0-baseline-examination',
    requiredChecks: [
      'unit:tsx-helpers',
      'e2e:run_all_tests',
      'build:vite',
      'lint:tsc',
      'browser:chromium-multi-window'
    ],
    requiresE2e: true,
    requiresManualBrowser: true
  },
  'stage-1a-autotitle-dearrow-hardening': {
    stageId: 'stage-1a-autotitle-dearrow-hardening',
    requiredChecks: [
      'unit:tsx-helpers',
      'e2e:run_all_tests',
      'build:vite',
      'lint:tsc',
      'browser:chromium-autotitle-dearrow'
    ],
    requiresE2e: true,
    requiresManualBrowser: true
  },
  'stage-1b-multi-team-audit-and-roadmap': {
    stageId: 'stage-1b-multi-team-audit-and-roadmap',
    requiredChecks: ['unit:tsx-helpers', 'build:vite', 'lint:tsc'],
    requiresE2e: false,
    requiresManualBrowser: false
  },
  'stage-1-ask-pipeline-resilience': {
    stageId: 'stage-1-ask-pipeline-resilience',
    requiredChecks: [
      'unit:tsx-helpers',
      'e2e:run_all_tests',
      'build:vite',
      'lint:tsc',
      'browser:chromium-multi-window'
    ],
    requiresE2e: true,
    requiresManualBrowser: true
  },
  'stage-2-dom-spa-storage-hardening': {
    stageId: 'stage-2-dom-spa-storage-hardening',
    requiredChecks: [
      'unit:tsx-helpers',
      'e2e:run_all_tests',
      'build:vite',
      'lint:tsc',
      'browser:chromium-spa-stress'
    ],
    requiresE2e: true,
    requiresManualBrowser: true
  },
  'stage-3-accessibility-keyboard-nav': {
    stageId: 'stage-3-accessibility-keyboard-nav',
    requiredChecks: [
      'unit:tsx-helpers',
      'e2e:run_all_tests',
      'build:vite',
      'lint:tsc',
      'browser:chromium-mobile-desktop'
    ],
    requiresE2e: true,
    requiresManualBrowser: true
  },
  'stage-4-architecture-and-ux-features': {
    stageId: 'stage-4-architecture-and-ux-features',
    requiredChecks: [
      'unit:tsx-helpers',
      'e2e:run_all_tests',
      'build:vite',
      'lint:tsc',
      'browser:chromium-multi-window'
    ],
    requiresE2e: true,
    requiresManualBrowser: true
  },
  'stage-5-offline-export-bundle': {
    stageId: 'stage-5-offline-export-bundle',
    requiredChecks: ['unit:tsx-helpers', 'e2e:run_all_tests', 'build:vite', 'lint:tsc'],
    requiresE2e: true,
    requiresManualBrowser: false
  }
};

export const EXECUTION_REQUIRED_CHECKS = [
  'syntax:userscript',
  'unit:tsx-helpers',
  'e2e:run_all_tests',
  'build:vite',
  'lint:tsc'
];

export function readJson(p, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJson(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

export function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const t = argv[i];
    if (t.startsWith('--')) {
      const eq = t.indexOf('=');
      if (eq !== -1) {
        out[t.slice(2, eq)] = t.slice(eq + 1);
      } else if (argv[i + 1] && !argv[i + 1].startsWith('--')) {
        out[t.slice(2)] = argv[i + 1];
        i++;
      } else {
        out[t.slice(2)] = true;
      }
    }
  }
  return out;
}

export function defaultRunCheck(cmd, args, rootDir = DEFAULT_ROOT) {
  const start = Date.now();
  try {
    const stdout = execFileSync(cmd, args, {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 25 * 1024 * 1024
    });
    return {
      ok: true,
      skipped: false,
      status: 'passed',
      durationMs: Date.now() - start,
      outputTail: stdout.trim().split('\n').slice(-8).join('\n'),
      stdout
    };
  } catch (err) {
    const combined = `${err.stdout || ''}\n${err.stderr || ''}\n${err.message || ''}`.trim();
    const boundedError =
      combined.length > 8000
        ? `${combined.slice(0, 2500)}\n...\n${combined.slice(-5500)}`
        : combined;
    return {
      ok: false,
      skipped: false,
      status: 'failed',
      durationMs: Date.now() - start,
      stdout: err.stdout ? String(err.stdout) : '',
      error: boundedError
    };
  }
}

export function resolveUnitTestFiles(rootDir = DEFAULT_ROOT) {
  const pkg = readJson(path.join(rootDir, 'package.json'), null);
  const unitScript = String(pkg?.scripts?.['test:unit'] || '');
  const tokens = unitScript.split(/\s+/).filter((t) => /\.test\.[cm]?[jt]sx?$/.test(t));
  if (tokens.length > 0) {
    return tokens;
  }
  const candidates = [
    'src/utils/clipboard.test.ts',
    'src/utils/userscript-helpers.test.ts',
    'src/utils/harness-verification.test.ts',
    'src/utils/integration-contracts.test.ts'
  ];
  const existing = candidates.filter((rel) => fs.existsSync(path.join(rootDir, rel)));
  return existing.length > 0 ? existing : ['src/utils/clipboard.test.ts', 'src/utils/userscript-helpers.test.ts'];
}

export function resolveUnitRunner(rootDir = DEFAULT_ROOT) {
  const localTsx = path.join(rootDir, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const testFiles = resolveUnitTestFiles(rootDir);
  if (fs.existsSync(localTsx)) {
    return ['node', [localTsx, '--test', ...testFiles]];
  }
  return ['npx', ['--yes', 'tsx', '--test', ...testFiles]];
}

export function parseUnitSummary(check) {
  if (!check || check.status === 'not_executed') return 'not_executed';
  if (check.skipped || check.status === 'skipped') return `skipped (${check.reason || 'reduced mode'})`;
  if (!check.ok) {
    const m = String(check.stdout || '').match(/# pass (\d+)/);
    const total = String(check.stdout || '').match(/# tests (\d+)/);
    if (m && total) return `failed (${m[1]}/${total[1]})`;
    return 'failed';
  }
  const m = String(check.stdout || '').match(/# pass (\d+)/);
  const total = String(check.stdout || '').match(/# tests (\d+)/);
  if (m && total) return `passed (${m[1]}/${total[1]})`;
  return 'passed';
}

export const E2E_SUMMARY_NUMERIC_FIELDS = [
  'suitesTotal',
  'suitesPassed',
  'suitesFailed',
  'suitesNotExecuted',
  'totalPassed',
  'totalFailed',
  'totalSkipped',
  'totalUnsupported',
  'totalNotExecuted',
  'totalChecks'
];

export function validateE2eStructuredSummary(summary) {
  if (!summary || typeof summary !== 'object' || Array.isArray(summary)) {
    return {
      valid: false,
      invalidField: 'summary',
      reason: 'Missing or non-object E2E_SUMMARY_JSON payload.'
    };
  }

  for (const field of E2E_SUMMARY_NUMERIC_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(summary, field) || summary[field] === undefined || summary[field] === null) {
      return {
        valid: false,
        invalidField: field,
        reason: `E2E_SUMMARY_JSON missing required field "${field}".`
      };
    }
    const val = summary[field];
    if (typeof val !== 'number' || !Number.isFinite(val)) {
      return {
        valid: false,
        invalidField: field,
        reason: `E2E_SUMMARY_JSON field "${field}" must be a finite number (got ${typeof val}: ${String(val)}).`
      };
    }
    if (!Number.isInteger(val)) {
      return {
        valid: false,
        invalidField: field,
        reason: `E2E_SUMMARY_JSON field "${field}" must be an integer (got ${val}).`
      };
    }
    if (val < 0) {
      return {
        valid: false,
        invalidField: field,
        reason: `E2E_SUMMARY_JSON field "${field}" must be non-negative (got ${val}).`
      };
    }
  }

  if (!Object.prototype.hasOwnProperty.call(summary, 'allPassed') || summary.allPassed === undefined || summary.allPassed === null) {
    return {
      valid: false,
      invalidField: 'allPassed',
      reason: 'E2E_SUMMARY_JSON missing required field "allPassed".'
    };
  }
  if (typeof summary.allPassed !== 'boolean') {
    return {
      valid: false,
      invalidField: 'allPassed',
      reason: `E2E_SUMMARY_JSON field "allPassed" must be a boolean (got ${typeof summary.allPassed}).`
    };
  }

  if (summary.suitesTotal <= 0) {
    return {
      valid: false,
      invalidField: 'suitesTotal',
      reason: `E2E_SUMMARY_JSON invariant failed: suitesTotal must be > 0 (got ${summary.suitesTotal}).`
    };
  }
  if (summary.suitesPassed !== summary.suitesTotal) {
    return {
      valid: false,
      invalidField: 'suitesPassed',
      reason: `E2E_SUMMARY_JSON invariant failed: suitesPassed (${summary.suitesPassed}) !== suitesTotal (${summary.suitesTotal}).`
    };
  }
  if (summary.suitesFailed !== 0) {
    return {
      valid: false,
      invalidField: 'suitesFailed',
      reason: `E2E_SUMMARY_JSON invariant failed: suitesFailed must be 0 (got ${summary.suitesFailed}).`
    };
  }
  if (summary.suitesNotExecuted !== 0) {
    return {
      valid: false,
      invalidField: 'suitesNotExecuted',
      reason: `E2E_SUMMARY_JSON invariant failed: suitesNotExecuted must be 0 (got ${summary.suitesNotExecuted}).`
    };
  }
  if (summary.totalChecks <= 0) {
    return {
      valid: false,
      invalidField: 'totalChecks',
      reason: `E2E_SUMMARY_JSON invariant failed: totalChecks must be > 0 (got ${summary.totalChecks}).`
    };
  }

  const bucketSum =
    summary.totalPassed +
    summary.totalFailed +
    summary.totalSkipped +
    summary.totalUnsupported +
    summary.totalNotExecuted;
  if (bucketSum !== summary.totalChecks) {
    return {
      valid: false,
      invalidField: 'totalChecks',
      reason: `E2E_SUMMARY_JSON invariant failed: status buckets sum (${bucketSum}) !== totalChecks (${summary.totalChecks}).`
    };
  }

  for (const zeroField of ['totalFailed', 'totalSkipped', 'totalUnsupported', 'totalNotExecuted']) {
    if (summary[zeroField] !== 0) {
      return {
        valid: false,
        invalidField: zeroField,
        reason: `E2E_SUMMARY_JSON invariant failed: ${zeroField} must be 0 (got ${summary[zeroField]}).`
      };
    }
  }

  if (summary.allPassed !== true) {
    return {
      valid: false,
      invalidField: 'allPassed',
      reason: `E2E_SUMMARY_JSON invariant failed: allPassed must be true (got ${summary.allPassed}).`
    };
  }

  return {
    valid: true,
    invalidField: null,
    reason: null
  };
}

export function parseE2eStructuredSummary(stdout) {
  const lines = String(stdout || '').split('\n');
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i].trim();
    if (line.startsWith('E2E_SUMMARY_JSON:')) {
      try {
        return JSON.parse(line.slice('E2E_SUMMARY_JSON:'.length));
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function parseE2eSummary(check) {
  if (!check || check.status === 'not_executed') {
    return check?.reason ? `not_executed (${check.reason})` : 'not_executed';
  }
  if (check.skipped || check.status === 'skipped') {
    return `skipped (${check.reason || 'reduced mode'})`;
  }
  const structured = parseE2eStructuredSummary(check.stdout);
  if (structured) {
    const validation = validateE2eStructuredSummary(structured);
    if (validation.valid && check.ok) {
      const suiteLabel = `${structured.suitesPassed}/${structured.suitesTotal} suites`;
      return `passed (${structured.totalPassed}/${structured.totalChecks} across ${suiteLabel})`;
    }
    const hasDisplayCounts =
      typeof structured.totalChecks === 'number' &&
      Number.isFinite(structured.totalChecks) &&
      typeof structured.totalPassed === 'number' &&
      Number.isFinite(structured.totalPassed) &&
      typeof structured.suitesTotal === 'number' &&
      Number.isFinite(structured.suitesTotal);
    if (hasDisplayCounts && structured.allPassed === false) {
      const suiteLabel = `${structured.suitesPassed ?? structured.suitesTotal}/${structured.suitesTotal} suites`;
      return `failed (${structured.totalPassed}/${structured.totalChecks} passed, ${structured.totalFailed} failed, ${structured.totalSkipped} skipped, ${structured.totalUnsupported} unsupported, ${structured.totalNotExecuted} not_executed across ${suiteLabel})`;
    }
    return `failed (${validation.valid ? (check.error || 'E2E process exited unsuccessfully') : validation.reason})`;
  }
  if (!check.ok) return check.error ? `failed (${check.error})` : 'failed';
  return 'failed (Missing or non-object E2E_SUMMARY_JSON payload.)';
}

/**
 * Produces an explicit normalized representation of a historical consensus-ledger entry
 * without altering historical fields or inventing verification claims that weren't recorded.
 */
export function normalizeLegacyStageRecord(stageRecord, roadmapStage = null) {
  if (!stageRecord || typeof stageRecord !== 'object') return null;
  const stageId = stageRecord.stageId || roadmapStage?.id || 'unknown-stage';
  const schema = STAGE_SCHEMAS[stageId] || null;
  const declared = Array.isArray(roadmapStage?.requiredChecks)
    ? roadmapStage.requiredChecks
    : schema?.requiredChecks || [];

  const isModernRecord =
    Boolean(stageRecord.requiredChecks) &&
    typeof stageRecord.fullyVerified === 'boolean';

  if (isModernRecord) {
    return {
      stageId,
      provenance: 'modern-ledger-v1',
      evaluatedAt: stageRecord.evaluatedAt || null,
      consensusReached: Boolean(stageRecord.consensusReached),
      fullyVerified: Boolean(stageRecord.fullyVerified),
      declaredRequiredChecks: stageRecord.requiredChecks?.declared || declared,
      checkStatuses: {
        satisfied: stageRecord.requiredChecks?.satisfied || [],
        failed: stageRecord.requiredChecks?.failed || [],
        skipped: stageRecord.requiredChecks?.skipped || [],
        unsupported: stageRecord.requiredChecks?.unsupported || [],
        notExecuted: stageRecord.requiredChecks?.notExecuted || []
      },
      automatedChecks: stageRecord.automatedChecks || {}
    };
  }

  // Legacy schema (Stages 0-4): map recorded fields without inventing missing evidence
  const recordedAuto = stageRecord.automatedChecks || {};
  const satisfied = [];
  const failed = [];
  const notRecorded = [];

  for (const reqId of declared) {
    const autoKey = AUTOMATED_CHECK_MAP[reqId];
    if (autoKey) {
      if (recordedAuto[autoKey] && recordedAuto[autoKey].ok === true) {
        satisfied.push(reqId);
      } else if (recordedAuto[autoKey] && recordedAuto[autoKey].ok === false) {
        failed.push(reqId);
      } else {
        notRecorded.push(reqId);
      }
    } else if (MANUAL_BROWSER_CHECKS.has(reqId)) {
      if (recordedAuto[reqId]?.ok === true) {
        satisfied.push(reqId);
      } else {
        notRecorded.push(reqId);
      }
    } else {
      notRecorded.push(reqId);
    }
  }

  return {
    stageId,
    provenance: 'legacy-ledger-pre-v1',
    evaluatedAt: stageRecord.evaluatedAt || null,
    consensusReached: Boolean(stageRecord.consensusReached),
    fullyVerified: null, // Explicitly unknown in pre-v1 records lacking modern check accounting
    declaredRequiredChecks: declared,
    checkStatuses: {
      satisfied,
      failed,
      skipped: [],
      unsupported: [],
      notExecuted: [],
      notRecordedInLegacyLedger: notRecorded
    },
    automatedChecks: recordedAuto
  };
}

export function evaluateAdversarialGate(options = {}) {
  const rootDir = path.resolve(options.rootDir || DEFAULT_ROOT);
  const storageRoot = path.resolve(options.storageRoot || path.join(rootDir, 'sandbox-storage'));
  const memoryDir = path.join(storageRoot, 'memory');
  const reviewsDir = path.join(storageRoot, 'reviews');
  const policyPath = path.join(memoryDir, 'workflow-policy.json');
  const roadmapPath = path.join(memoryDir, 'roadmap.json');
  const statePath = path.join(memoryDir, 'state.json');
  const ledgerPath = path.join(reviewsDir, 'consensus-ledger.json');
  const episodesPath = path.join(memoryDir, 'episodes.jsonl');

  const state = readJson(statePath, {});
  const policy = readJson(policyPath, {});
  const roadmap = readJson(roadmapPath, { stages: [] });
  const ledger = readJson(ledgerPath, { schemaVersion: '1.0.0', stages: {} });

  const executionId = options.executionId ? String(options.executionId) : '';
  const stageId = String(options.stageId || state.currentStageId || 'stage-0-baseline-examination');
  const assessmentPath = options.assessmentPath
    ? path.resolve(options.assessmentPath)
    : path.join(reviewsDir, `${stageId}-assessment.json`);
  const assessment = options.assessment || readJson(assessmentPath, null);

  if (!executionId && !assessment) {
    return {
      exitCode: 2,
      missingAssessment: true,
      assessmentPath: path.relative(rootDir, assessmentPath),
      error: `GATE BLOCKED: Missing adversarial assessment file at ${path.relative(rootDir, assessmentPath)}`
    };
  }

  const stageObj = Array.isArray(roadmap?.stages)
    ? roadmap.stages.find((s) => s.id === stageId) || null
    : null;
  const stageSchema = STAGE_SCHEMAS[stageId] || null;

  const declaredRequiredChecks = executionId
    ? [...EXECUTION_REQUIRED_CHECKS]
    : Array.isArray(stageObj?.requiredChecks)
      ? stageObj.requiredChecks
      : stageSchema?.requiredChecks || ['unit:tsx-helpers', 'e2e:run_all_tests', 'build:vite', 'lint:tsc'];

  const isReducedMode = Boolean(options.skipE2e || options.reduced);
  const verificationMode = isReducedMode ? 'reduced' : 'full';
  const e2eRequiredByTarget = executionId
    ? true
    : declaredRequiredChecks.includes('e2e:run_all_tests') || Boolean(options.forceE2e);

  const requiredRoles = (policy?.adversarialConsensusPolicy?.roles || []).map((r) => r.id);
  const reviews = Array.isArray(assessment?.roleReviews) ? assessment.roleReviews : [];

  const missingRoles = requiredRoles.filter((rid) => !reviews.some((rev) => rev.roleId === rid));
  const nonApproved = reviews.filter((rev) => rev.verdict !== 'APPROVE').map((r) => `${r.roleId}:${r.verdict}`);
  const openCriticalFindings = [];
  for (const rev of reviews) {
    for (const f of rev.findings || []) {
      const sev = String(f.severity || '').toUpperCase();
      if ((sev === 'BLOCKER' || sev === 'HIGH') && f.status !== 'resolved') {
        openCriticalFindings.push(`${rev.roleId}:${f.id}:${sev}`);
      }
    }
  }

  const runCheckFn =
    typeof options.runCheck === 'function'
      ? options.runCheck
      : (key, cmd, args) => defaultRunCheck(cmd, args, rootDir);

  const [unitCmd, unitArgs] = resolveUnitRunner(rootDir);

  const rawSyntax = runCheckFn('syntax', 'node', ['--check', 'youtube-feed-summariser.user.js']);
  const rawUnit = runCheckFn('unit', unitCmd, unitArgs);
  const rawLint = runCheckFn('lint', 'npm', ['run', 'lint']);
  const rawBuild = runCheckFn('build', 'npm', ['run', 'build']);
  const rawE2e = isReducedMode
    ? {
        ok: false,
        skipped: true,
        status: 'skipped',
        durationMs: 0,
        reason: 'Skipped via reduced-check mode (--skip-e2e / --reduced); E2E check NOT verified.'
      }
    : e2eRequiredByTarget
      ? runCheckFn('e2e', 'node', ['run_all_tests.js'])
      : {
          ok: false,
          skipped: false,
          status: 'not_executed',
          durationMs: 0,
          reason: `Not required by stage "${stageId}" schema.`
        };

  // Enforce process exit success and strict E2E structured summary validation
  const evaluatedRawE2e = rawE2e ? { ...rawE2e } : rawE2e;
  let e2eValidationError = null;
  let e2eInvalidField = null;
  if (evaluatedRawE2e && !evaluatedRawE2e.skipped && evaluatedRawE2e.status !== 'not_executed') {
    const processExitedOk =
      Boolean(evaluatedRawE2e.ok) &&
      evaluatedRawE2e.status !== 'failed' &&
      (evaluatedRawE2e.exitCode === undefined || evaluatedRawE2e.exitCode === 0);
    const parsedE2e = parseE2eStructuredSummary(evaluatedRawE2e.stdout);
    const summaryValidation = validateE2eStructuredSummary(parsedE2e);

    if (!processExitedOk || !summaryValidation.valid) {
      const validationMsg = !processExitedOk
        ? `E2E process exited unsuccessfully (status=${evaluatedRawE2e.status || 'failed'}, ok=${Boolean(evaluatedRawE2e.ok)}${evaluatedRawE2e.exitCode !== undefined ? `, exitCode=${evaluatedRawE2e.exitCode}` : ''})${summaryValidation.valid ? '' : `; ${summaryValidation.reason}`}.`
        : summaryValidation.reason;
      e2eInvalidField = !processExitedOk
        ? (summaryValidation.valid ? 'processExit' : summaryValidation.invalidField)
        : summaryValidation.invalidField;
      e2eValidationError = validationMsg;
      evaluatedRawE2e.ok = false;
      evaluatedRawE2e.status = 'failed';
      evaluatedRawE2e.error = evaluatedRawE2e.error
        ? `${evaluatedRawE2e.error}\n${validationMsg}`
        : validationMsg;
    }
  }

  const normalizeRawCheck = (res, required) => {
    if (!res) {
      return {
        ok: false,
        skipped: false,
        status: required ? 'not_executed' : 'not_executed',
        durationMs: 0
      };
    }
    const status = res.status
      ? res.status
      : res.skipped
        ? 'skipped'
        : res.ok
          ? 'passed'
          : 'failed';
    return {
      ...res,
      status,
      ok: Boolean(res.ok && status === 'passed' && !res.skipped)
    };
  };

  const checks = {
    syntax: normalizeRawCheck(rawSyntax, true),
    unit: normalizeRawCheck(rawUnit, declaredRequiredChecks.includes('unit:tsx-helpers')),
    lint: normalizeRawCheck(rawLint, declaredRequiredChecks.includes('lint:tsc')),
    build: normalizeRawCheck(rawBuild, declaredRequiredChecks.includes('build:vite')),
    e2e: normalizeRawCheck(evaluatedRawE2e, e2eRequiredByTarget)
  };

  const browserEvidence = options.browserEvidence || {};

  const satisfiedRequiredChecks = [];
  const failedRequiredChecks = [];
  const skippedRequiredChecks = [];
  const unsupportedRequiredChecks = [];
  const notExecutedRequiredChecks = [];

  for (const reqId of declaredRequiredChecks) {
    const mappedKey = AUTOMATED_CHECK_MAP[reqId];
    if (mappedKey) {
      const res = checks[mappedKey];
      if (!res || res.status === 'not_executed') {
        notExecutedRequiredChecks.push(reqId);
      } else if (res.skipped || res.status === 'skipped') {
        skippedRequiredChecks.push(reqId);
      } else if (res.ok && res.status === 'passed') {
        satisfiedRequiredChecks.push(reqId);
      } else {
        failedRequiredChecks.push(reqId);
      }
      continue;
    }

    if (MANUAL_BROWSER_CHECKS.has(reqId)) {
      const ev = browserEvidence[reqId];
      if (ev === 'passed' || ev?.status === 'passed' || ev?.ok === true) {
        satisfiedRequiredChecks.push(reqId);
      } else if (ev === 'failed' || ev?.status === 'failed' || ev?.ok === false) {
        failedRequiredChecks.push(reqId);
      } else if (ev === 'skipped' || ev?.status === 'skipped') {
        skippedRequiredChecks.push(reqId);
      } else {
        notExecutedRequiredChecks.push(reqId);
      }
      continue;
    }

    unsupportedRequiredChecks.push(reqId);
  }

  const executedCheckEntries = Object.entries(checks).filter(([, v]) => v.status !== 'not_executed');
  const skippedAutomatedChecks = Object.entries(checks)
    .filter(([, v]) => v.skipped || v.status === 'skipped')
    .map(([k]) => k);
  const failedAutomatedChecks = executedCheckEntries
    .filter(([, v]) => !v.skipped && v.status !== 'passed')
    .map(([k]) => k);

  const allExecutedChecksPassed =
    failedAutomatedChecks.length === 0 &&
    skippedAutomatedChecks.length === 0;

  const targetKnown = Boolean(executionId || stageObj);
  const allRequiredChecksSatisfied =
    targetKnown &&
    declaredRequiredChecks.length > 0 &&
    failedRequiredChecks.length === 0 &&
    skippedRequiredChecks.length === 0 &&
    unsupportedRequiredChecks.length === 0 &&
    notExecutedRequiredChecks.length === 0;

  const fullyVerified =
    !isReducedMode &&
    allExecutedChecksPassed &&
    allRequiredChecksSatisfied;

  const roleConsensusPassed = executionId
    ? true
    : missingRoles.length === 0 &&
      reviews.length >= (policy?.adversarialConsensusPolicy?.minIndependentRoles || 3) &&
      nonApproved.length === 0 &&
      openCriticalFindings.length === 0 &&
      Boolean(assessment?.roadmapExamined);

  const consensusReached = roleConsensusPassed && fullyVerified;

  const now = options.now || new Date().toISOString();
  const historicalEvidence = executionId
    ? null
    : normalizeLegacyStageRecord(ledger.stages?.[stageId], stageObj);

  const currentVerification = {
    ...(executionId ? { executionId } : { stageId }),
    evaluatedAt: now,
    verificationMode,
    fullyVerified,
    consensusReached,
    missingRoles: executionId ? [] : missingRoles,
    nonApproved: executionId ? [] : nonApproved,
    openCriticalFindings: executionId ? [] : openCriticalFindings,
    rolesEvaluated: executionId
      ? []
      : reviews.map((r) => ({
          roleId: r.roleId,
          verdict: r.verdict,
          findingsCount: (r.findings || []).length,
          resolvedCount: (r.findings || []).filter((f) => f.status === 'resolved').length
        })),
    requiredChecks: {
      declared: declaredRequiredChecks,
      satisfied: satisfiedRequiredChecks,
      failed: failedRequiredChecks,
      skipped: skippedRequiredChecks,
      unsupported: unsupportedRequiredChecks,
      notExecuted: notExecutedRequiredChecks
    },
    automatedChecks: Object.fromEntries(
      Object.entries(checks).map(([k, v]) => [
        k,
        {
          status: v.status,
          ok: Boolean(v.ok && !v.skipped && v.status === 'passed'),
          skipped: Boolean(v.skipped || v.status === 'skipped'),
          durationMs: v.durationMs,
          ...(k === 'unit' ? { summary: parseUnitSummary(v) } : {}),
          ...(k === 'e2e' ? { summary: parseE2eSummary(v) } : {}),
          ...(v.reason ? { reason: v.reason } : {})
        }
      ])
    )
  };

  const existingStageLedger = ledger.stages?.[stageId];
  const isCompletedHistoricalStage =
    !executionId &&
    stageObj?.status === 'completed' &&
    Boolean(existingStageLedger);
  const shouldPersist =
    !options.noWrite &&
    (Boolean(executionId) || !isCompletedHistoricalStage || Boolean(options.overwriteCompleted));

  if (shouldPersist) {
    if (executionId) {
      ledger.executions = ledger.executions || {};
      ledger.executions[executionId] = {
        ...currentVerification,
        ...(options.baselineCommit ? { baselineCommit: options.baselineCommit } : {}),
        ...(Array.isArray(options.scope) ? { scope: options.scope } : {}),
        ...(Array.isArray(options.deferredFindings) ? { deferredFindings: options.deferredFindings } : {}),
        harnessGate: consensusReached ? 'passed' : 'blocked'
      };
      writeJson(ledgerPath, ledger);

      const execRecord = {
        executionId,
        ...(options.baselineCommit ? { baselineCommit: options.baselineCommit } : {}),
        ...(Array.isArray(options.scope) ? { scope: options.scope } : {}),
        ...(Array.isArray(options.deferredFindings) ? { deferredFindings: options.deferredFindings } : {}),
        evaluatedAt: now,
        consensusReached,
        verification: {
          unitTests: parseUnitSummary(checks.unit),
          e2eTests: parseE2eSummary(checks.e2e),
          build: checks.build.ok ? 'passed' : 'failed',
          lint: checks.lint.ok ? 'passed' : 'failed',
          syntaxCheck: checks.syntax.ok ? 'passed' : 'failed',
          harnessGate: consensusReached ? 'passed' : 'blocked',
          verificationMode,
          fullyVerified
        }
      };

      const nextState = {
        ...state,
        latestExecution: execRecord,
        executions: {
          ...(state.executions || {}),
          [executionId]: execRecord
        }
      };
      writeJson(statePath, nextState);
    } else {
      ledger.stages = ledger.stages || {};
      ledger.stages[stageId] = currentVerification;
      writeJson(ledgerPath, ledger);

      const prevLastVerification = { ...(state.lastVerification || {}) };
      delete prevLastVerification.unsupportedRequiredChecks;
      delete prevLastVerification.notExecutedRequiredChecks;

      const nextState = {
        ...state,
        stageStatus: consensusReached
          ? 'consensus_reached'
          : isReducedMode
            ? 'partial_verification_only'
            : 'blocked_by_adversarial_gate',
        lastVerification: {
          ...prevLastVerification,
          verificationMode,
          fullyVerified,
          syntaxCheck: checks.syntax.ok ? 'passed' : 'failed',
          unitTests: parseUnitSummary(checks.unit),
          e2eTests: parseE2eSummary(checks.e2e),
          lint: checks.lint.ok ? 'passed' : 'failed',
          build: checks.build.ok ? 'passed' : 'failed',
          ...(unsupportedRequiredChecks.length > 0 ? { unsupportedRequiredChecks } : {}),
          ...(notExecutedRequiredChecks.length > 0 ? { notExecutedRequiredChecks } : {})
        },
        updatedAt: now
      };
      writeJson(statePath, nextState);
    }

    fs.mkdirSync(memoryDir, { recursive: true });
    fs.appendFileSync(
      episodesPath,
      JSON.stringify({
        ts: now,
        type: 'adversarial-gate',
        stage: executionId || stageId,
        summary: consensusReached
          ? `${executionId ? `Execution ${executionId}` : `Stage ${stageId}`} passed unanimous adversarial consensus and automated verification (${parseUnitSummary(checks.unit)}, ${parseE2eSummary(checks.e2e)}).`
          : `${executionId ? `Execution ${executionId}` : `Stage ${stageId}`} BLOCKED at adversarial gate (mode=${verificationMode}, fullyVerified=${fullyVerified}, missingRoles=${missingRoles.join(',') || 'none'}, dissent=${nonApproved.join(',') || 'none'}, openCritical=${openCriticalFindings.join(',') || 'none'}, failedChecks=${failedAutomatedChecks.join(',') || 'none'}, skippedChecks=${skippedAutomatedChecks.join(',') || 'none'}, notExecutedRequired=${notExecutedRequiredChecks.join(',') || 'none'}, unsupportedRequired=${unsupportedRequiredChecks.join(',') || 'none'}).`
      }) + '\n',
      'utf8'
    );
  }

  return {
    exitCode: consensusReached ? 0 : 2,
    historicalStagePreserved: isCompletedHistoricalStage && !options.overwriteCompleted && !executionId,
    persisted: shouldPersist,
    historicalEvidence,
    currentVerification,
    checksRaw: checks,
    diagnostics: {
      missingRoles,
      nonApproved,
      openCriticalFindings,
      failedAutomatedChecks,
      skippedAutomatedChecks,
      failedRequiredChecks,
      skippedRequiredChecks,
      unsupportedRequiredChecks,
      notExecutedRequiredChecks,
      ...(e2eInvalidField ? { e2eInvalidField } : {}),
      ...(e2eValidationError ? { e2eValidationError } : {})
    }
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const result = evaluateAdversarialGate({
    stageId: args.stage,
    executionId: args.execution,
    storageRoot: args['storage-root'],
    baselineCommit: args['baseline-commit'] ? String(args['baseline-commit']) : undefined,
    scope: args.scope ? String(args.scope).split(',').map((s) => s.trim()).filter(Boolean) : undefined,
    deferredFindings: args['deferred-findings']
      ? String(args['deferred-findings']).split(',').map((s) => s.trim()).filter(Boolean)
      : undefined,
    skipE2e: Boolean(args['skip-e2e']),
    reduced: Boolean(args.reduced),
    forceE2e: Boolean(args['with-e2e']),
    noWrite: Boolean(args['no-write'] || args['verify-only']),
    overwriteCompleted: Boolean(args['overwrite-completed'])
  });

  if (result.missingAssessment) {
    console.error(result.error);
    process.exit(2);
  }

  const d = result.diagnostics;
  const cv = result.currentVerification;
  if (d.skippedAutomatedChecks.length > 0 || d.skippedRequiredChecks.length > 0) {
    console.error(
      `[adversarial-gate] REDUCED MODE: Skipped checks (${[...new Set([...d.skippedAutomatedChecks, ...d.skippedRequiredChecks])].join(', ')}). Cannot mark fullyVerified.`
    );
  }
  if (d.notExecutedRequiredChecks.length > 0) {
    console.error(
      `[adversarial-gate] NOT EXECUTED REQUIRED CHECKS for "${cv.stageId || cv.executionId}": ${d.notExecutedRequiredChecks.join(', ')} (manual/unexecuted checks cannot pass automatically).`
    );
  }
  if (d.unsupportedRequiredChecks.length > 0) {
    console.error(
      `[adversarial-gate] UNSUPPORTED REQUIRED CHECKS for "${cv.stageId || cv.executionId}": ${d.unsupportedRequiredChecks.join(', ')} (not treated as passed).`
    );
  }
  for (const key of d.failedAutomatedChecks) {
    console.error(`[adversarial-gate] FAILED check "${key}":\n${result.checksRaw[key]?.error || 'Unknown error'}`);
  }
  if (result.historicalStagePreserved) {
    console.log(`[adversarial-gate] Preserved completed historical record for "${cv.stageId}" (non-destructive verification).`);
  }

  console.log(
    JSON.stringify(
      {
        historicalStagePreserved: result.historicalStagePreserved,
        persisted: result.persisted,
        historicalEvidence: result.historicalEvidence,
        currentVerification: result.currentVerification
      },
      null,
      2
    )
  );
  process.exit(result.exitCode);
}

const isEntrypoint =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isEntrypoint) {
  main();
}
