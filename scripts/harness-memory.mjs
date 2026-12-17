#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeLegacyStageRecord } from './adversarial-gate.mjs';
import { computeCandidateIdentity, validateExecutionManifest } from './release-integrity.mjs';

const DEFAULT_ROOT = path.resolve(process.cwd());

function readJson(p, fallback = {}) {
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
  const out = { _: [] };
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
    } else {
      out._.push(t);
    }
  }
  return out;
}

export function buildHarnessStatus(options = {}) {
  const rootDir = path.resolve(options.rootDir || DEFAULT_ROOT);
  const storageRoot = path.resolve(options.storageRoot || path.join(rootDir, 'sandbox-storage'));
  const memoryDir = path.join(storageRoot, 'memory');
  const reviewsDir = path.join(storageRoot, 'reviews');
  const statePath = path.join(memoryDir, 'state.json');
  const roadmapPath = path.join(memoryDir, 'roadmap.json');
  const episodesPath = path.join(memoryDir, 'episodes.jsonl');
  const policyPath = path.join(memoryDir, 'workflow-policy.json');
  const ledgerPath = path.join(reviewsDir, 'consensus-ledger.json');

  const state = readJson(statePath);
  const roadmap = readJson(roadmapPath);
  const policy = readJson(policyPath);
  const ledger = readJson(ledgerPath, { stages: {}, executions: {} });
  const manifestRes = validateExecutionManifest(rootDir, { storageRoot });
  const manifest = manifestRes.manifest || null;

  const episodes = fs.existsSync(episodesPath)
    ? fs
        .readFileSync(episodesPath, 'utf8')
        .trim()
        .split(/\r?\n/)
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : [];

  const curStageObj = (roadmap.stages || []).find((s) => s.id === state.currentStageId) || null;
  const currentConsensus = ledger.stages?.[state.currentStageId] || null;
  const historicalEvidence = normalizeLegacyStageRecord(currentConsensus, curStageObj);

  const executionIds = Object.keys(manifest?.executions || state.executions || {});
  const executionsByStatus = {
    completed: [],
    active: [],
    blocked: [],
    halted: [],
    partial: [],
    other: []
  };

  for (const eid of executionIds) {
    const mEntry = manifest?.executions?.[eid];
    const st = String(mEntry?.status || state.executions?.[eid]?.status || 'completed').toLowerCase();
    if (st === 'completed' || st === 'completed-locally-verified') executionsByStatus.completed.push(eid);
    else if (st === 'active' || st === 'in_progress' || st === 'ready_for_verification') executionsByStatus.active.push(eid);
    else if (st.startsWith('blocked')) executionsByStatus.blocked.push(eid);
    else if (st.startsWith('halted')) executionsByStatus.halted.push(eid);
    else if (st.startsWith('partial')) executionsByStatus.partial.push(eid);
    else executionsByStatus.other.push(`${eid}:${st}`);
  }

  const candidateIdentity = computeCandidateIdentity({
    rootDir,
    storageRoot,
    verificationTargetIdentity: manifest?.activeExecutionId || state.latestExecution?.executionId || null
  });

  const pubState = manifest?.publicationState || {};

  return {
    currentStageId: state.currentStageId,
    stageStatus: state.stageStatus,
    activeExecutionId: manifest?.activeExecutionId || state.activeExecutionId || null,
    authoritativeVersion: manifest?.authoritativeVersion || candidateIdentity.packageVersion,
    executionManifestValid: manifestRes.ok,
    backupMode: policy?.backupPolicy?.mode || state.backupMode,
    consensusRule: policy?.adversarialConsensusPolicy?.consensusRule,
    consensusReachedForCurrentStage: Boolean(currentConsensus?.consensusReached),
    lastBackup: state.lastBackup,
    historicalEvidence: {
      stageId: state.currentStageId,
      lastVerification: state.lastVerification,
      normalizedLedger: historicalEvidence
    },
    currentExecution: state.latestExecution || null,
    executionsSummary: executionsByStatus,
    candidateIdentity,
    releaseGovernanceStatus: {
      publicationStatus: pubState.publicationStatus || 'publication-pending',
      remoteCiStatus: pubState.remoteCiStatus || 'historical-3e-only',
      historicalRemoteCommitSha: pubState.historicalRemoteCommitSha || '96d7d9d656e093f5e921202d89164b4861def19a',
      historicalRemoteCiRunId: pubState.historicalRemoteCiRunId || '48043809781',
      compatibility4d2Status: pubState.compatibility4d2Status || 'pending-after-4d-1',
      independentReviewStatus: pubState.independentReviewStatus || 'single-agent-self-review-only',
      releaseApprovalStatus: pubState.releaseApprovalStatus || 'blocked-pending-release-requirements'
    },
    lastVerification: state.lastVerification,
    recentEpisodes: episodes.slice(-5)
  };
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || 'status';
  const rootDir = DEFAULT_ROOT;
  const storageRoot = path.resolve(args['storage-root'] || path.join(rootDir, 'sandbox-storage'));
  const memoryDir = path.join(storageRoot, 'memory');
  const reviewsDir = path.join(storageRoot, 'reviews');
  const statePath = path.join(memoryDir, 'state.json');
  const roadmapPath = path.join(memoryDir, 'roadmap.json');
  const episodesPath = path.join(memoryDir, 'episodes.jsonl');
  const ledgerPath = path.join(reviewsDir, 'consensus-ledger.json');

  if (cmd === 'status') {
    console.log(JSON.stringify(buildHarnessStatus({ rootDir, storageRoot }), null, 2));
    return;
  }

  const state = readJson(statePath);
  const roadmap = readJson(roadmapPath);
  const ledger = readJson(ledgerPath, { stages: {} });

  if (cmd === 'record') {
    const type = String(args.type || 'note');
    const summary = String(args.summary || '').trim();
    if (!summary) {
      console.error('--summary is required');
      process.exit(1);
    }
    const entry = {
      ts: new Date().toISOString(),
      type,
      stage: String(args.stage || state.currentStageId),
      summary
    };
    fs.mkdirSync(memoryDir, { recursive: true });
    fs.appendFileSync(episodesPath, JSON.stringify(entry) + '\n', 'utf8');
    console.log(JSON.stringify({ recorded: true, entry }, null, 2));
    return;
  }

  if (cmd === 'advance') {
    const nextId = String(args.to || '');
    if (!nextId) {
      console.error('Usage: node scripts/harness-memory.mjs advance --to=<stageId>');
      process.exit(1);
    }
    const curStage = state.currentStageId;
    const curConsensus = ledger.stages?.[curStage];
    const hasMissingChecks =
      Array.isArray(curConsensus?.requiredChecks?.failed) && curConsensus.requiredChecks.failed.length > 0 ||
      Array.isArray(curConsensus?.requiredChecks?.skipped) && curConsensus.requiredChecks.skipped.length > 0 ||
      Array.isArray(curConsensus?.requiredChecks?.unsupported) && curConsensus.requiredChecks.unsupported.length > 0 ||
      Array.isArray(curConsensus?.requiredChecks?.notExecuted) && curConsensus.requiredChecks.notExecuted.length > 0;

    if (!curConsensus || !curConsensus.consensusReached || curConsensus.fullyVerified === false || hasMissingChecks) {
      console.error(
        `CONSENSUS BLOCK: Cannot advance from "${curStage}" to "${nextId}". Independent adversarial consensus and full verification have not been reached.`
      );
      process.exit(2);
    }
    const nextStageObj = (roadmap.stages || []).find((s) => s.id === nextId);
    if (!nextStageObj) {
      console.error(`Unknown stage in roadmap.json: ${nextId}`);
      process.exit(1);
    }
    const now = new Date().toISOString();
    roadmap.stages = roadmap.stages.map((s) => {
      if (s.id === curStage) return { ...s, status: 'completed', completedAt: now };
      if (s.id === nextId) return { ...s, status: 'in_progress', startedAt: now };
      return s;
    });
    roadmap.currentStageId = nextId;
    writeJson(roadmapPath, roadmap);

    const nextIdx = roadmap.stages.findIndex((s) => s.id === nextId);
    const following = nextIdx >= 0 && nextIdx + 1 < roadmap.stages.length ? roadmap.stages[nextIdx + 1].id : null;

    const nextState = {
      ...state,
      currentStageId: nextId,
      stageStatus: 'in_progress',
      nextStageId: following,
      updatedAt: now
    };
    writeJson(statePath, nextState);
    fs.appendFileSync(
      episodesPath,
      JSON.stringify({
        ts: now,
        type: 'stage-advance',
        stage: nextId,
        summary: `Advanced from ${curStage} to ${nextId} after unanimous adversarial consensus.`
      }) + '\n',
      'utf8'
    );
    console.log(JSON.stringify({ advanced: true, from: curStage, to: nextId }, null, 2));
    return;
  }

  console.error(`Unknown subcommand: ${cmd}`);
  process.exit(1);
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
