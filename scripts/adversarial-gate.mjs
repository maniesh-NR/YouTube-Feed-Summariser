#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  BLOCKED_OR_INACTIVE_EXECUTION_STATUSES,
  COMPLETABLE_EXECUTION_STATUSES,
  classifyBaselineReference,
  computeCandidateIdentity,
  isPlainObject,
  validateAcceptanceCriteriaRecord,
  validateExecutionManifest,
  verifyExecutionIntegrity,
  verifyRecordedExecutionEvidence
} from './release-integrity.mjs';

const DEFAULT_ROOT = path.resolve(process.cwd());

export const CHECK_STATUSES = ['passed', 'failed', 'skipped', 'unsupported', 'not_executed'];

export const AUTOMATED_CHECK_MAP = {
  'integrity:version-and-ci': 'integrity',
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
  'integrity:version-and-ci',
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

export function sanitizeDiagnosticText(rawText) {
  let text = String(rawText || '');
  text = text.replace(/([?&]key=)[^&\s"'`]+/gi, '$1[REDACTED]');
  text = text.replace(/(x-goog-api-key['":\s=]+)[^\s"'`,;]+/gi, '$1[REDACTED]');
  text = text.replace(/(Authorization['":\s=]+(?:Bearer\s+)?)[^\s"'`,;]+/gi, '$1[REDACTED]');
  text = text.replace(/(Cookie['":\s=]+)[^\r\n]+/gi, '$1[REDACTED_COOKIE]');
  text = text.replace(/\b(?:ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|AIza[0-9A-Za-z_-]{35})\b/g, '[REDACTED_TOKEN]');
  text = text.replace(/Paste_[A-Za-z0-9_-]+/g, 'Paste_[REDACTED]');
  text = text.replace(/<(?:!doctype|html|head|body|ytd-[a-z-]+)\b[\s\S]{0,2000}?(?:<\/(?:html|body|ytd-[a-z-]+)>|$)/gi, '[REDACTED_DOM_CAPTURE]');
  text = text.replace(/(?:\/home\/[^/\s]+|\/Users\/[^/\s]+|C:\\Users\\[^\\\s]+)/g, '<USER_HOME>');
  return text;
}

export function extractFailureDiagnostics(rawCombined, exitCode = 1, maxErrorChars = 7500) {
  const sanitized = sanitizeDiagnosticText(rawCombined).trim();
  const lines = sanitized.split(/\r?\n/);

  const parseNum = (rx) => {
    for (let i = lines.length - 1; i >= 0; i--) {
      const m = lines[i].match(rx);
      if (m) return Number(m[1]);
    }
    return null;
  };

  const totals = {
    tests: parseNum(/^#\s*tests\s+(\d+)/),
    pass: parseNum(/^#\s*pass\s+(\d+)/),
    fail: parseNum(/^#\s*fail\s+(\d+)/),
    skipped: parseNum(/^#\s*skipped\s+(\d+)/)
  };

  const failingTests = [];
  const failureBlocks = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const m = line.match(/^\s*not ok\s+(\d+)\s*-\s*(.+)$/);
    if (!m) continue;
    const testIndex = Number(m[1]);
    const testName = m[2].trim();
    const blockLines = [line];
    let assertionType = null;
    let errorMessage = null;
    let expectedVal = null;
    let actualVal = null;
    const stackLines = [];

    let j = i + 1;
    let inYaml = false;
    while (j < lines.length && j <= i + 45) {
      const next = lines[j];
      if (/^\s*(?:ok|not ok)\s+\d+\s*-/.test(next) || /^#\s*tests\s+\d+/.test(next)) break;
      blockLines.push(next);
      if (/^\s*---\s*$/.test(next)) {
        inYaml = true;
      } else if (/^\s*\.\.\.\s*$/.test(next) && inYaml) {
        j++;
        break;
      } else {
        const unquote = (s) => s.replace(/^(['"])(.*)\1$/, '$2');
        const errM = next.match(/^\s*error:\s*(.+)$/);
        if (errM && !errorMessage) errorMessage = unquote(errM[1].trim());
        const nameM = next.match(/^\s*name:\s*(.+)$/);
        if (nameM && !assertionType) assertionType = unquote(nameM[1].trim());
        const codeM = next.match(/^\s*code:\s*(.+)$/);
        if (codeM && !assertionType) assertionType = unquote(codeM[1].trim());
        const expM = next.match(/^\s*expected:\s*(.+)$/);
        if (expM && expectedVal === null) expectedVal = expM[1].trim().slice(0, 240);
        const actM = next.match(/^\s*actual:\s*(.+)$/);
        if (actM && actualVal === null) actualVal = actM[1].trim().slice(0, 240);
        if (/^\s*at\s+/.test(next) && stackLines.length < 6) {
          stackLines.push(next.trim());
        }
      }
      j++;
    }

    failingTests.push({
      index: testIndex,
      name: testName,
      assertionType: assertionType || (errorMessage && errorMessage.includes('AssertionError') ? 'AssertionError' : 'Error'),
      message: (errorMessage || 'Test failed').slice(0, 400),
      expected: expectedVal,
      actual: actualVal,
      stack: stackLines
    });
    if (failureBlocks.length < 6) {
      failureBlocks.push(blockLines.slice(0, 24).join('\n'));
    }
  }

  let boundedError;
  if (sanitized.length <= maxErrorChars) {
    boundedError = sanitized;
  } else if (failureBlocks.length > 0) {
    const headerSummary = [
      `Exit code: ${exitCode ?? 'unknown'}`,
      totals.tests !== null ? `Totals: ${totals.pass ?? 0}/${totals.tests} passed (${totals.fail ?? failingTests.length} failed)` : null
    ]
      .filter(Boolean)
      .join(' | ');
    const middle = failureBlocks.join('\n---\n').slice(0, Math.floor(maxErrorChars * 0.65));
    const tailBudget = Math.max(800, maxErrorChars - headerSummary.length - middle.length - 80);
    const tail = sanitized.slice(-tailBudget);
    boundedError = `${headerSummary}\n=== Extracted Failing Test Details (${failingTests.length}) ===\n${middle}\n=== Output Tail ===\n${tail}`;
    if (boundedError.length > maxErrorChars) {
      boundedError = boundedError.slice(0, maxErrorChars);
    }
  } else {
    const head = sanitized.slice(0, Math.floor(maxErrorChars * 0.3));
    const tail = sanitized.slice(-(maxErrorChars - head.length - 10));
    boundedError = `${head}\n...\n${tail}`;
  }

  return {
    boundedError,
    failureDetails: {
      exitCode: typeof exitCode === 'number' ? exitCode : 1,
      totals,
      failingTests: failingTests.slice(0, 10),
      totalFailingExtracted: failingTests.length,
      truncated: sanitized.length > maxErrorChars
    }
  };
}

export function resolveProcessSpec(cmd, args, platform = process.platform) {
  const cleanCmd = String(cmd || '');
  const cleanArgs = Array.isArray(args) ? [...args] : [];
  if (platform === 'win32' && /^(?:npm|npx|bun|yarn|pnpm)$/i.test(cleanCmd)) {
    const winCmd = cleanCmd.toLowerCase().endsWith('.cmd') || cleanCmd.toLowerCase().endsWith('.exe')
      ? cleanCmd
      : cleanCmd.toLowerCase() === 'bun'
        ? 'bun'
        : `${cleanCmd}.cmd`;
    return { command: winCmd, args: cleanArgs, shell: cleanCmd.toLowerCase() !== 'bun' };
  }
  return { command: cleanCmd, args: cleanArgs, shell: false };
}

export function defaultRunCheck(cmd, args, rootDir = DEFAULT_ROOT) {
  const start = Date.now();
  try {
    const spec = resolveProcessSpec(cmd, args);
    const stdout = execFileSync(spec.command, spec.args, {
      cwd: rootDir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 25 * 1024 * 1024,
      ...(spec.shell ? { shell: true } : {})
    });
    return {
      ok: true,
      skipped: false,
      status: 'passed',
      durationMs: Date.now() - start,
      outputTail: stdout.trim().split(/\r?\n/).slice(-8).join('\n'),
      stdout
    };
  } catch (err) {
    const exitCode = typeof err?.status === 'number' ? err.status : 1;
    const combined = `${err.stdout || ''}\n${err.stderr || ''}\n${err.message || ''}`.trim();
    const { boundedError, failureDetails } = extractFailureDiagnostics(combined, exitCode);
    return {
      ok: false,
      skipped: false,
      status: 'failed',
      exitCode,
      durationMs: Date.now() - start,
      stdout: err.stdout ? sanitizeDiagnosticText(String(err.stdout)) : '',
      error: boundedError,
      failureDetails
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
    'src/utils/tests/harness-gate-and-e2e.test.ts',
    'src/utils/tests/harness-release-integrity.test.ts',
    'src/utils/tests/integration-contracts-transport.test.ts',
    'src/utils/tests/integration-contracts-concurrency-and-storage.test.ts'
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
    fullyVerified: null,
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

function makeBlockedGateResult({
  error,
  code,
  targetMode,
  executionId = null,
  stageId = null,
  errors = [],
  candidateIdentity = null,
  extra = {}
}) {
  return {
    exitCode: 2,
    blockedReason: code,
    targetMode,
    historicalStagePreserved: false,
    persisted: false,
    historicalEvidence: null,
    error,
    errors: errors.length > 0 ? errors : [error],
    currentVerification: {
      ...(executionId ? { executionId } : { stageId: stageId || 'unresolved' }),
      targetMode,
      fullyVerified: false,
      consensusReached: false,
      blockedReason: code,
      errors: errors.length > 0 ? errors : [error],
      ...(candidateIdentity ? { candidateIdentity } : {})
    },
    diagnostics: {
      missingRoles: [],
      nonApproved: [],
      openCriticalFindings: [],
      failedAutomatedChecks: [],
      skippedAutomatedChecks: [],
      failedRequiredChecks: [],
      skippedRequiredChecks: [],
      unsupportedRequiredChecks: [],
      notExecutedRequiredChecks: [],
      validationErrors: errors.length > 0 ? errors : [error]
    },
    ...extra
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
  const ledger = readJson(ledgerPath, { schemaVersion: '1.0.0', stages: {}, executions: {} });

  // Target selection mode:
  // - Historical Stage mode runs ONLY when options.stageId is explicitly requested without executionId / current / releaseCandidate.
  // - Default bare invocation, --current, --release-candidate, and --execution=<id> ALL resolve strictly in execution-aware mode
  //   (NEVER silently falling back to historical Stage 5!).
  const explicitStageOnly =
    Boolean(options.stageId) &&
    !options.executionId &&
    !options.current &&
    !options.releaseCandidate;

  const targetMode = explicitStageOnly ? 'historical-stage' : 'execution';
  const now = options.now || new Date().toISOString();

  let executionId = options.executionId ? String(options.executionId).trim() : '';
  let manifestRes = null;
  let manifestEntry = null;
  let acceptanceRes = null;
  let candidateIdentity = null;

  if (targetMode === 'execution') {
    manifestRes = validateExecutionManifest(rootDir, { storageRoot });
    if (!manifestRes.ok || !manifestRes.manifest) {
      return makeBlockedGateResult({
        error: `GATE BLOCKED: Execution manifest invalid: ${manifestRes.errors.join('; ')}`,
        code: 'invalid_execution_manifest',
        targetMode,
        executionId: executionId || null,
        errors: manifestRes.errors
      });
    }

    if (!executionId) {
      executionId = String(manifestRes.manifest.activeExecutionId || '').trim();
    }

    if (!executionId || !isPlainObject(manifestRes.manifest.executions[executionId])) {
      const msg = `GATE BLOCKED: Unknown or unregistered execution ID "${executionId || '(empty)'}" in execution-manifest.json (historical Stage 5 fallback is disabled).`;
      return makeBlockedGateResult({
        error: msg,
        code: 'unknown_execution_id',
        targetMode,
        executionId: executionId || null,
        errors: [msg]
      });
    }

    manifestEntry = manifestRes.manifest.executions[executionId];
    const execStatus = String(manifestEntry.status || '').toLowerCase();
    const stateExecStatus = String(state?.executions?.[executionId]?.status || '').toLowerCase();
    const ledgerExecStatus = String(ledger?.executions?.[executionId]?.status || '').toLowerCase();
    const hasBlockedBlocker = Boolean(
      state?.executions?.[executionId]?.blocker || ledger?.executions?.[executionId]?.blocker
    );

    if (
      !execStatus ||
      BLOCKED_OR_INACTIVE_EXECUTION_STATUSES.has(execStatus) ||
      execStatus.startsWith('blocked') ||
      execStatus.startsWith('halted') ||
      execStatus.startsWith('partial') ||
      execStatus.startsWith('superseded') ||
      !COMPLETABLE_EXECUTION_STATUSES.has(execStatus) ||
      BLOCKED_OR_INACTIVE_EXECUTION_STATUSES.has(stateExecStatus) ||
      BLOCKED_OR_INACTIVE_EXECUTION_STATUSES.has(ledgerExecStatus) ||
      hasBlockedBlocker
    ) {
      const msg = `GATE BLOCKED: Execution "${executionId}" has non-approvable status "${manifestEntry.status || stateExecStatus || ledgerExecStatus}" and cannot pass release/acceptance gate.`;
      return makeBlockedGateResult({
        error: msg,
        code: 'blocked_or_partial_execution',
        targetMode,
        executionId,
        errors: [msg]
      });
    }

    if (
      manifestEntry.version &&
      manifestRes.manifest.authoritativeVersion &&
      manifestEntry.version !== manifestRes.manifest.authoritativeVersion
    ) {
      const msg = `GATE BLOCKED: Execution "${executionId}" declares version "${manifestEntry.version}" != authoritativeVersion "${manifestRes.manifest.authoritativeVersion}".`;
      return makeBlockedGateResult({
        error: msg,
        code: 'execution_version_mismatch',
        targetMode,
        executionId,
        errors: [msg]
      });
    }

    if (!manifestEntry.historicalPreManifestRecord || manifestEntry.acceptanceCriteriaPath) {
      acceptanceRes = validateAcceptanceCriteriaRecord(rootDir, manifestEntry, {
        storageRoot,
        allowNonPassingCriteria: false
      });
      if (!acceptanceRes.ok) {
        return makeBlockedGateResult({
          error: `GATE BLOCKED: Acceptance criteria validation failed for "${executionId}": ${acceptanceRes.errors.join('; ')}`,
          code: 'invalid_or_incomplete_acceptance_criteria',
          targetMode,
          executionId,
          errors: acceptanceRes.errors
        });
      }
    }

    candidateIdentity = computeCandidateIdentity({
      rootDir,
      storageRoot,
      baselineCommit: options.baselineCommit,
      verificationTargetIdentity: executionId,
      evaluatedAt: now
    });

    if (
      options.expectedSourceDigest &&
      String(options.expectedSourceDigest) !== candidateIdentity.sourceManifestDigest
    ) {
      const msg = `GATE BLOCKED: Candidate sourceManifestDigest mismatch (expected "${options.expectedSourceDigest}", actual "${candidateIdentity.sourceManifestDigest}").`;
      return makeBlockedGateResult({
        error: msg,
        code: 'candidate_identity_mismatch',
        targetMode,
        executionId,
        candidateIdentity,
        errors: [msg]
      });
    }

    if (options.verifyRecorded) {
      const recCheck = verifyRecordedExecutionEvidence({ rootDir, storageRoot, executionId });
      if (!recCheck.ok) {
        return makeBlockedGateResult({
          error: `GATE BLOCKED: Stale or unbound recorded evidence for "${executionId}": ${recCheck.errors.join('; ')}`,
          code: 'stale_recorded_evidence',
          targetMode,
          executionId,
          candidateIdentity,
          errors: recCheck.errors
        });
      }
    }
  }

  const stageId =
    targetMode === 'historical-stage'
      ? String(options.stageId)
      : String(state.currentStageId || 'stage-0-baseline-examination');

  const assessmentPath = options.assessmentPath
    ? path.resolve(options.assessmentPath)
    : path.join(reviewsDir, `${stageId}-assessment.json`);
  const assessment = targetMode === 'historical-stage' ? (options.assessment || readJson(assessmentPath, null)) : null;

  if (targetMode === 'historical-stage' && !assessment) {
    return {
      exitCode: 2,
      targetMode,
      missingAssessment: true,
      assessmentPath: path.relative(rootDir, assessmentPath),
      error: `GATE BLOCKED: Missing adversarial assessment file at ${path.relative(rootDir, assessmentPath)}`
    };
  }

  const stageObj =
    targetMode === 'historical-stage' && Array.isArray(roadmap?.stages)
      ? roadmap.stages.find((s) => s.id === stageId) || null
      : null;
  const stageSchema = targetMode === 'historical-stage' ? STAGE_SCHEMAS[stageId] || null : null;

  const declaredRequiredChecks =
    targetMode === 'execution'
      ? Array.isArray(manifestEntry?.requiredChecks) && manifestEntry.requiredChecks.length > 0
        ? [...manifestEntry.requiredChecks]
        : [...EXECUTION_REQUIRED_CHECKS]
      : Array.isArray(stageObj?.requiredChecks)
        ? stageObj.requiredChecks
        : stageSchema?.requiredChecks || ['unit:tsx-helpers', 'e2e:run_all_tests', 'build:vite', 'lint:tsc'];

  const isReducedMode = Boolean(options.skipE2e || options.reduced);
  const verificationMode = isReducedMode ? 'reduced' : 'full';
  const e2eRequiredByTarget =
    targetMode === 'execution'
      ? declaredRequiredChecks.includes('e2e:run_all_tests') || Boolean(options.forceE2e)
      : declaredRequiredChecks.includes('e2e:run_all_tests') || Boolean(options.forceE2e);

  const requiredRoles = (policy?.adversarialConsensusPolicy?.roles || []).map((r) => r.id);
  const reviews = Array.isArray(assessment?.roleReviews) ? assessment.roleReviews : [];

  const missingRoles =
    targetMode === 'historical-stage'
      ? requiredRoles.filter((rid) => !reviews.some((rev) => rev.roleId === rid))
      : [];
  const nonApproved =
    targetMode === 'historical-stage'
      ? reviews.filter((rev) => rev.verdict !== 'APPROVE').map((r) => `${r.roleId}:${r.verdict}`)
      : [];
  const openCriticalFindings = [];
  if (targetMode === 'historical-stage') {
    for (const rev of reviews) {
      for (const f of rev.findings || []) {
        const sev = String(f.severity || '').toUpperCase();
        if ((sev === 'BLOCKER' || sev === 'HIGH') && f.status !== 'resolved') {
          openCriticalFindings.push(`${rev.roleId}:${f.id}:${sev}`);
        }
      }
    }
  }

  const runCheckFn =
    typeof options.runCheck === 'function'
      ? options.runCheck
      : (key, cmd, args) => defaultRunCheck(cmd, args, rootDir);

  let rawIntegrity;
  if (declaredRequiredChecks.includes('integrity:version-and-ci')) {
    if (typeof options.runIntegrityCheck === 'function') {
      rawIntegrity = options.runIntegrityCheck();
    } else {
      const integ = verifyExecutionIntegrity({
        rootDir,
        storageRoot,
        executionId,
        requireArchives: Boolean(options.requireArchives)
      });
      rawIntegrity = {
        ok: integ.ok,
        skipped: false,
        status: integ.ok ? 'passed' : 'failed',
        durationMs: 0,
        error: integ.errors.length > 0 ? integ.errors.join('\n') : undefined,
        details: {
          expectedVersion: integ.version.expectedVersion,
          workflowOk: integ.workflow.ok,
          backupArchivesChecked: integ.backup.archivesChecked,
          requiredArtifactsChecked: integ.artifacts.checked.length
        }
      };
    }
  } else {
    rawIntegrity = {
      ok: false,
      skipped: false,
      status: 'not_executed',
      durationMs: 0,
      reason: 'Not declared for historical stage.'
    };
  }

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

  const normalizeRawCheck = (res) => {
    if (!res) {
      return {
        ok: false,
        skipped: false,
        status: 'not_executed',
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
    integrity: normalizeRawCheck(rawIntegrity),
    syntax: normalizeRawCheck(rawSyntax),
    unit: normalizeRawCheck(rawUnit),
    lint: normalizeRawCheck(rawLint),
    build: normalizeRawCheck(rawBuild),
    e2e: normalizeRawCheck(evaluatedRawE2e)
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

  const targetKnown = targetMode === 'execution' ? Boolean(manifestEntry) : Boolean(stageObj);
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

  const executionAcceptanceOk =
    targetMode === 'execution'
      ? Boolean(manifestEntry) && (acceptanceRes ? acceptanceRes.ok : Boolean(manifestEntry.historicalPreManifestRecord))
      : true;

  const roleConsensusPassed =
    targetMode === 'execution'
      ? executionAcceptanceOk
      : missingRoles.length === 0 &&
        reviews.length >= (policy?.adversarialConsensusPolicy?.minIndependentRoles || 3) &&
        nonApproved.length === 0 &&
        openCriticalFindings.length === 0 &&
        Boolean(assessment?.roadmapExamined);

  const consensusReached = roleConsensusPassed && fullyVerified;

  const historicalEvidence =
    targetMode === 'historical-stage'
      ? normalizeLegacyStageRecord(ledger.stages?.[stageId], stageObj)
      : null;

  const resolvedScope =
    options.scope || (Array.isArray(manifestEntry?.scope) ? manifestEntry.scope : undefined);
  const resolvedDeferred =
    options.deferredFindings ||
    (Array.isArray(manifestEntry?.deferredFindings) ? manifestEntry.deferredFindings : undefined);

  const baselineReference = options.baselineCommit
    ? classifyBaselineReference(options.baselineCommit)
    : undefined;

  const currentVerification = {
    ...(targetMode === 'execution' ? { executionId } : { stageId }),
    targetMode,
    evaluatedAt: now,
    verificationMode,
    fullyVerified,
    consensusReached,
    releaseApprovalStatus: 'blocked-pending-release-requirements',
    ...(candidateIdentity ? { candidateIdentity } : {}),
    ...(acceptanceRes
      ? {
          acceptanceCriteria: {
            path: acceptanceRes.acceptancePath,
            criteriaCount: acceptanceRes.criteriaCount,
            nonPassingCriteria: acceptanceRes.nonPassingCriteria,
            ok: acceptanceRes.ok
          }
        }
      : {}),
    missingRoles: targetMode === 'execution' ? [] : missingRoles,
    nonApproved: targetMode === 'execution' ? [] : nonApproved,
    openCriticalFindings: targetMode === 'execution' ? [] : openCriticalFindings,
    rolesEvaluated:
      targetMode === 'execution'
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
      Object.entries(checks)
        .filter(([k, v]) => targetMode === 'execution' || k !== 'integrity' || v.status !== 'not_executed')
        .map(([k, v]) => [
          k,
          {
            status: v.status,
            ok: Boolean(v.ok && !v.skipped && v.status === 'passed'),
            skipped: Boolean(v.skipped || v.status === 'skipped'),
            durationMs: v.durationMs,
            ...(k === 'unit' ? { summary: parseUnitSummary(v) } : {}),
            ...(k === 'e2e' ? { summary: parseE2eSummary(v) } : {}),
            ...(v.failureDetails ? { failureDetails: v.failureDetails } : {}),
            ...(v.details ? { details: v.details } : {}),
            ...(v.reason ? { reason: v.reason } : {})
          }
        ])
    )
  };

  const existingStageLedger = ledger.stages?.[stageId];
  const isCompletedHistoricalStage =
    targetMode === 'historical-stage' &&
    stageObj?.status === 'completed' &&
    Boolean(existingStageLedger);
  const shouldPersist =
    !options.noWrite &&
    (targetMode === 'execution' || !isCompletedHistoricalStage || Boolean(options.overwriteCompleted));

  if (shouldPersist) {
    if (targetMode === 'execution') {
      ledger.executions = ledger.executions || {};
      ledger.executions[executionId] = {
        ...currentVerification,
        ...(options.baselineCommit ? { baselineCommit: options.baselineCommit } : {}),
        ...(baselineReference ? { baselineReference } : {}),
        ...(Array.isArray(resolvedScope) ? { scope: resolvedScope } : {}),
        ...(Array.isArray(resolvedDeferred) ? { deferredFindings: resolvedDeferred } : {}),
        harnessGate: consensusReached ? 'passed' : 'blocked'
      };
      writeJson(ledgerPath, ledger);

      const execRecord = {
        executionId,
        status: consensusReached ? 'completed-locally-verified' : 'blocked-at-gate',
        ...(options.baselineCommit ? { baselineCommit: options.baselineCommit } : {}),
        ...(baselineReference ? { baselineReference } : {}),
        ...(Array.isArray(resolvedScope) ? { scope: resolvedScope } : {}),
        ...(Array.isArray(resolvedDeferred) ? { deferredFindings: resolvedDeferred } : {}),
        evaluatedAt: now,
        consensusReached,
        releaseApprovalStatus: 'blocked-pending-release-requirements',
        candidateIdentity,
        verification: {
          integrityCheck: checks.integrity.ok ? 'passed' : 'failed',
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
        activeExecutionId: executionId,
        latestExecution: execRecord,
        updatedAt: now,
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
        stage: targetMode === 'execution' ? executionId : stageId,
        summary: consensusReached
          ? `${targetMode === 'execution' ? `Execution ${executionId}` : `Stage ${stageId}`} passed execution-aware verification (${parseUnitSummary(checks.unit)}, ${parseE2eSummary(checks.e2e)}).`
          : `${targetMode === 'execution' ? `Execution ${executionId}` : `Stage ${stageId}`} BLOCKED at adversarial gate (mode=${verificationMode}, fullyVerified=${fullyVerified}, missingRoles=${missingRoles.join(',') || 'none'}, dissent=${nonApproved.join(',') || 'none'}, openCritical=${openCriticalFindings.join(',') || 'none'}, failedChecks=${failedAutomatedChecks.join(',') || 'none'}, skippedChecks=${skippedAutomatedChecks.join(',') || 'none'}, notExecutedRequired=${notExecutedRequiredChecks.join(',') || 'none'}, unsupportedRequired=${unsupportedRequiredChecks.join(',') || 'none'}).`
      }) + '\n',
      'utf8'
    );
  }

  const failedCheckDetails = Object.fromEntries(
    failedAutomatedChecks
      .map((k) => [
        k,
        checks[k]?.failureDetails ||
          extractFailureDiagnostics(checks[k]?.error || '', checks[k]?.exitCode ?? 1, 2000).failureDetails
      ])
  );

  return {
    exitCode: consensusReached ? 0 : 2,
    targetMode,
    historicalStagePreserved: isCompletedHistoricalStage && !options.overwriteCompleted && targetMode === 'historical-stage',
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
      ...(Object.keys(failedCheckDetails).length > 0 ? { failedCheckDetails } : {}),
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
    current: Boolean(args.current || args['release-candidate']),
    releaseCandidate: Boolean(args['release-candidate']),
    verifyRecorded: Boolean(args['verify-recorded']),
    expectedSourceDigest: args['expected-source-digest'] ? String(args['expected-source-digest']) : undefined,
    requireArchives: Boolean(args['require-archives']),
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

  if (args['report-out']) {
    const outPath = path.resolve(DEFAULT_ROOT, String(args['report-out']));
    writeJson(outPath, {
      exitCode: result.exitCode,
      targetMode: result.targetMode,
      blockedReason: result.blockedReason || null,
      error: result.error || null,
      historicalStagePreserved: Boolean(result.historicalStagePreserved),
      persisted: Boolean(result.persisted),
      currentVerification: result.currentVerification,
      diagnostics: result.diagnostics || null
    });
  }

  if (result.missingAssessment || result.blockedReason) {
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
        targetMode: result.targetMode,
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

const isEntrypoint = (() => {
  if (!process.argv[1]) return false;
  const argvPath = path.resolve(process.argv[1]);
  const modPath = path.resolve(fileURLToPath(import.meta.url));
  return process.platform === 'win32' ? argvPath.toLowerCase() === modPath.toLowerCase() : argvPath === modPath;
})();

if (isEntrypoint) {
  main();
}
