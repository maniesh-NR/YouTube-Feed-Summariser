import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import {
  defaultRunCheck,
  evaluateAdversarialGate,
  extractFailureDiagnostics,
  resolveProcessSpec,
  sanitizeDiagnosticText
} from '../../../scripts/adversarial-gate.mjs';
import {
  classifyPublicationPath,
  collectManifestFiles,
  computeSourceManifestDigest,
  verifyCiWorkflowConfig,
  verifyExecutionIntegrity,
  verifyPublicationHygiene,
  verifyPublicationTreeHygiene
} from '../../../scripts/release-integrity.mjs';
import { resolveDefaultDevHost } from '../../../vite.config.ts';
import {
  createMiniCandidateRepoFixture,
  createTempStorageFixture,
  makeAllPassCheckRunner
} from './harness-test-fixtures';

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

test('4D-3A.1 (CI-OBS-02): Adversarial gate retains failing middle-of-stream test identity, assertion, stack, exitCode, and totals while sanitizing secrets and DOM captures', () => {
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
  assert.equal(diag.boundedError.includes('AIzaSyMockLeakSecret12345678901234567'), false);
  assert.equal(diag.boundedError.includes('RAW DOM PAYLOAD'), false);
  assert.equal(diag.boundedError.includes('/home/devuser/'), false);
  assert.equal(diag.boundedError.includes('/Users/devuser/'), false);
  assert.ok(diag.boundedError.includes('[REDACTED]') || diag.boundedError.includes('[REDACTED_TOKEN]'));
  assert.ok(diag.boundedError.includes('[REDACTED_DOM_CAPTURE]'));
  assert.ok(diag.boundedError.includes('<USER_HOME>'));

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

    const cleanGitRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'git-tracked' });
    assert.equal(cleanGitRes.ok, true, `Clean git fixture should pass: ${cleanGitRes.errors.join('; ')}`);

    const backupsDir = path.join(storageRoot, 'backups');
    fs.mkdirSync(backupsDir, { recursive: true });
    fs.writeFileSync(path.join(backupsDir, 'snap-20261115-084630-leaked.tar.gz'), 'prohibited-backup-tarball');
    execFileSync('git', ['add', '-f', 'sandbox-storage/backups/snap-20261115-084630-leaked.tar.gz'], {
      cwd: repoDir,
      stdio: 'pipe'
    });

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

    const localRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'local-workspace' });
    assert.equal(localRes.ok, true, `Local workspace mode must allow local private backups: ${localRes.errors.join('; ')}`);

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
    const noGitRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'git-tracked' });
    assert.equal(noGitRes.ok, false);
    assert.equal(noGitRes.gitInspectionStatus, 'git-unavailable-not-verified');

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
    const okStage: any = verifyPublicationTreeHygiene(repoDir, { mode: 'sanitized-export' });
    assert.equal(okStage.ok, true, `Clean sanitized export failed: ${okStage.errors.join('; ')}`);

    fs.writeFileSync(path.join(repoDir, 'sandbox-storage', 'stray-private-note.txt'), 'stray');
    const strayRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'sanitized-export' });
    assert.equal(strayRes.ok, false);
    assert.ok(strayRes.unclassifiedPaths.some((u: any) => u.path === 'sandbox-storage/stray-private-note.txt'));
    fs.rmSync(path.join(repoDir, 'sandbox-storage', 'stray-private-note.txt'));

    fs.mkdirSync(path.join(storageRoot, 'backups'), { recursive: true });
    fs.writeFileSync(path.join(storageRoot, 'backups', 'snap-export-leak.tar.gz'), 'leak');
    const tarStageRes: any = verifyPublicationTreeHygiene(repoDir, { mode: 'sanitized-export' });
    assert.equal(tarStageRes.ok, false);
    assert.ok(tarStageRes.prohibitedPaths.some((p: any) => p.path.includes('snap-export-leak.tar.gz')));
    fs.rmSync(path.join(storageRoot, 'backups'), { recursive: true, force: true });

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

  const winBackslashArchive = classifyPublicationPath('sandbox-storage\\backups\\snap-test.tar.gz', new Set());
  assert.equal(winBackslashArchive.status, 'prohibited');
  assert.equal(winBackslashArchive.classification, 'prohibited-backup-archive');

  const redactedWinHome = sanitizeDiagnosticText('Error in C:\\Users\\ExampleOwner\\repo\\script.mjs');
  assert.equal(redactedWinHome.includes('ExampleOwner'), false);
  assert.ok(redactedWinHome.includes('<USER_HOME>'));

  const crlfDiag = extractFailureDiagnostics(
    'TAP version 13\r\nnot ok 2 - Windows CRLF test\r\n  ---\r\n  name: "AssertionError"\r\n  error: "boom"\r\n  ...\r\n# tests 2\r\n# pass 1\r\n# fail 1\r\n',
    1,
    4000
  );
  assert.equal(crlfDiag.failureDetails.totalFailingExtracted, 1);
  assert.equal(crlfDiag.failureDetails.failingTests[0].index, 2);

  const gitattributes = fs.readFileSync(path.join(process.cwd(), '.gitattributes'), 'utf8');
  assert.ok(gitattributes.includes('* text=auto eol=lf'));
  const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.clean.startsWith('rm '), false);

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
