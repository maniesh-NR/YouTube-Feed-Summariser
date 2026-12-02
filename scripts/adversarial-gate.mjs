#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(process.cwd());
const STORAGE_ROOT = path.join(ROOT, 'sandbox-storage');
const MEMORY_DIR = path.join(STORAGE_ROOT, 'memory');
const REVIEWS_DIR = path.join(STORAGE_ROOT, 'reviews');
const POLICY_PATH = path.join(MEMORY_DIR, 'workflow-policy.json');
const ROADMAP_PATH = path.join(MEMORY_DIR, 'roadmap.json');
const STATE_PATH = path.join(MEMORY_DIR, 'state.json');
const LEDGER_PATH = path.join(REVIEWS_DIR, 'consensus-ledger.json');
const EPISODES_PATH = path.join(MEMORY_DIR, 'episodes.jsonl');

function readJson(p, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(p, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJson(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data, null, 2) + '\n', 'utf8');
}

function parseArgs(argv) {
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

function runCheck(cmd, args) {
  const start = Date.now();
  try {
    const stdout = execFileSync(cmd, args, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 25 * 1024 * 1024
    });
    return {
      ok: true,
      skipped: false,
      durationMs: Date.now() - start,
      outputTail: stdout.trim().split('\n').slice(-8).join('\n'),
      stdout
    };
  } catch (err) {
    const combined = `${err.stdout || ''}\n${err.stderr || ''}\n${err.message || ''}`.trim();
    return {
      ok: false,
      skipped: false,
      durationMs: Date.now() - start,
      error: combined.slice(-1200)
    };
  }
}

function resolveUnitRunner() {
  const localTsx = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
  const testFiles = ['src/utils/clipboard.test.ts', 'src/utils/userscript-helpers.test.ts'];
  if (fs.existsSync(localTsx)) {
    return ['node', [localTsx, '--test', ...testFiles]];
  }
  return ['npx', ['--yes', 'tsx', '--test', ...testFiles]];
}

function parseUnitSummary(check) {
  if (check.skipped) return 'skipped';
  if (!check.ok) return 'failed';
  const m = String(check.stdout || '').match(/# pass (\d+)/);
  const total = String(check.stdout || '').match(/# tests (\d+)/);
  if (m && total) return `passed (${m[1]}/${total[1]})`;
  return 'passed';
}

function parseE2eSummary(check) {
  if (check.skipped) return `skipped (${check.reason || 'reduced mode'})`;
  if (!check.ok) return 'failed';
  const m = String(check.stdout || '').match(/ALL ACCEPTANCE CHECKS PASSED:\s*(\d+\/\d+)/);
  if (m) return `passed (${m[1]} across 5 suites)`;
  return 'passed';
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const state = readJson(STATE_PATH, {});
  const policy = readJson(POLICY_PATH, {});
  const roadmap = readJson(ROADMAP_PATH, { stages: [] });
  const stageId = String(args.stage || state.currentStageId || 'stage-0-baseline-examination');
  const assessmentPath = path.join(REVIEWS_DIR, `${stageId}-assessment.json`);
  const assessment = readJson(assessmentPath, null);

  if (!assessment) {
    console.error(`GATE BLOCKED: Missing adversarial assessment file at ${path.relative(ROOT, assessmentPath)}`);
    process.exit(2);
  }

  const stageObj = Array.isArray(roadmap?.stages)
    ? roadmap.stages.find((s) => s.id === stageId) || null
    : null;
  const declaredRequiredChecks = Array.isArray(stageObj?.requiredChecks)
    ? stageObj.requiredChecks
    : ['unit:tsx-helpers', 'e2e:run_all_tests', 'build:vite', 'lint:tsc'];

  const isReducedMode = Boolean(args['skip-e2e'] || args.reduced);
  const verificationMode = isReducedMode ? 'reduced' : 'full';

  const requiredRoles = (policy?.adversarialConsensusPolicy?.roles || []).map((r) => r.id);
  const reviews = Array.isArray(assessment.roleReviews) ? assessment.roleReviews : [];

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

  // Execute mandatory automated verification checks (including E2E by default)
  const [unitCmd, unitArgs] = resolveUnitRunner();
  const checks = {
    syntax: runCheck('node', ['--check', 'youtube-feed-summariser.user.js']),
    unit: runCheck(unitCmd, unitArgs),
    lint: runCheck('npm', ['run', 'lint']),
    build: runCheck('npm', ['run', 'build']),
    e2e: isReducedMode
      ? {
          ok: false,
          skipped: true,
          durationMs: 0,
          reason: 'Skipped via reduced-check mode (--skip-e2e / --reduced); mandatory E2E check NOT verified.'
        }
      : runCheck('node', ['run_all_tests.js'])
  };

  // Validate declared roadmap requiredChecks strictly
  const checkMapping = {
    'unit:tsx-helpers': 'unit',
    'e2e:run_all_tests': 'e2e',
    'lint:tsc': 'lint',
    'build:vite': 'build'
  };

  const satisfiedRequiredChecks = [];
  const failedRequiredChecks = [];
  const skippedRequiredChecks = [];
  const unsupportedRequiredChecks = [];

  for (const reqId of declaredRequiredChecks) {
    const mappedKey = checkMapping[reqId];
    if (!mappedKey) {
      unsupportedRequiredChecks.push(reqId);
      continue;
    }
    const res = checks[mappedKey];
    if (!res || res.skipped) {
      skippedRequiredChecks.push(reqId);
    } else if (res.ok) {
      satisfiedRequiredChecks.push(reqId);
    } else {
      failedRequiredChecks.push(reqId);
    }
  }

  const skippedAutomatedChecks = Object.entries(checks)
    .filter(([, v]) => v.skipped)
    .map(([k]) => k);
  const failedAutomatedChecks = Object.entries(checks)
    .filter(([, v]) => !v.skipped && !v.ok)
    .map(([k]) => k);

  const allExecutedChecksPassed =
    failedAutomatedChecks.length === 0 &&
    skippedAutomatedChecks.length === 0;
  const allRoadmapChecksSatisfied =
    Boolean(stageObj) &&
    failedRequiredChecks.length === 0 &&
    skippedRequiredChecks.length === 0 &&
    unsupportedRequiredChecks.length === 0;

  const fullyVerified =
    !isReducedMode &&
    allExecutedChecksPassed &&
    allRoadmapChecksSatisfied;

  const consensusReached =
    missingRoles.length === 0 &&
    reviews.length >= (policy?.adversarialConsensusPolicy?.minIndependentRoles || 3) &&
    nonApproved.length === 0 &&
    openCriticalFindings.length === 0 &&
    Boolean(assessment.roadmapExamined) &&
    fullyVerified;

  if (skippedAutomatedChecks.length > 0 || skippedRequiredChecks.length > 0) {
    console.error(
      `[adversarial-gate] REDUCED MODE: Skipped mandatory checks (${[...new Set([...skippedAutomatedChecks, ...skippedRequiredChecks])].join(', ')}). Stage cannot be marked fully verified.`
    );
  }
  if (unsupportedRequiredChecks.length > 0) {
    console.error(
      `[adversarial-gate] UNSUPPORTED REQUIRED CHECKS in roadmap.json for "${stageId}": ${unsupportedRequiredChecks.join(', ')} (not treated as passed).`
    );
  }
  if (!stageObj) {
    console.error(`[adversarial-gate] Stage "${stageId}" was not found in ${path.relative(ROOT, ROADMAP_PATH)}.`);
  }
  for (const key of failedAutomatedChecks) {
    console.error(`[adversarial-gate] FAILED check "${key}":\n${checks[key].error || 'Unknown error'}`);
  }

  const now = new Date().toISOString();
  const ledger = readJson(LEDGER_PATH, { schemaVersion: '1.0.0', stages: {} });
  ledger.stages[stageId] = {
    stageId,
    evaluatedAt: now,
    verificationMode,
    fullyVerified,
    consensusReached,
    missingRoles,
    nonApproved,
    openCriticalFindings,
    rolesEvaluated: reviews.map((r) => ({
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
      unsupported: unsupportedRequiredChecks
    },
    automatedChecks: Object.fromEntries(
      Object.entries(checks).map(([k, v]) => [
        k,
        {
          ok: Boolean(v.ok && !v.skipped),
          skipped: Boolean(v.skipped),
          durationMs: v.durationMs,
          ...(k === 'unit' ? { summary: parseUnitSummary(v) } : {}),
          ...(k === 'e2e' ? { summary: parseE2eSummary(v) } : {}),
          ...(v.reason ? { reason: v.reason } : {})
        }
      ])
    )
  };
  writeJson(LEDGER_PATH, ledger);

  const prevLastVerification = { ...(state.lastVerification || {}) };
  delete prevLastVerification.unsupportedRequiredChecks;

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
      ...(unsupportedRequiredChecks.length > 0 ? { unsupportedRequiredChecks } : {})
    },
    updatedAt: now
  };
  writeJson(STATE_PATH, nextState);

  fs.mkdirSync(MEMORY_DIR, { recursive: true });
  fs.appendFileSync(
    EPISODES_PATH,
    JSON.stringify({
      ts: now,
      type: 'adversarial-gate',
      stage: stageId,
      summary: consensusReached
        ? `Stage ${stageId} passed unanimous adversarial consensus across ${reviews.length} roles and full automated verification (syntax, unit, lint, build, e2e).`
        : `Stage ${stageId} BLOCKED at adversarial gate (mode=${verificationMode}, fullyVerified=${fullyVerified}, missingRoles=${missingRoles.join(',') || 'none'}, dissent=${nonApproved.join(',') || 'none'}, openCritical=${openCriticalFindings.join(',') || 'none'}, failedChecks=${failedAutomatedChecks.join(',') || 'none'}, skippedChecks=${skippedAutomatedChecks.join(',') || 'none'}, unsupportedRequired=${unsupportedRequiredChecks.join(',') || 'none'}).`
    }) + '\n',
    'utf8'
  );

  console.log(JSON.stringify(ledger.stages[stageId], null, 2));
  if (!consensusReached) {
    process.exit(2);
  }
}

main();
