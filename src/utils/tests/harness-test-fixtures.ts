import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export function createTempStorageFixture() {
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

export function makeAllPassCheckRunner(e2eStdout = '') {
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

export function createMiniCandidateRepoFixture() {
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
