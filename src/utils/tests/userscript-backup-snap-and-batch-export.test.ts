import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  execFileSync
} from 'node:child_process';
import {
  computeSnapWindowBounds,
  computeTiledWindowLayouts,
  formatBatchSummaryExportMarkdown,
  formatBatchSummaryExportJson,
  computeMultiSpeakerWaveformAmplitudes
} from '../userscript-helpers';

test('132. CI-OBS-01 Backup CLI regression coverage across no-metadata, missing-archive, valid-archive, and stale/malformed metadata layouts', () => {
  const scriptPath = path.resolve(process.cwd(), 'scripts/sandbox-backup.mjs');

  const makeIsolatedRepo = () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'yt-backup-reg-'));
    fs.copyFileSync(path.resolve(process.cwd(), 'package.json'), path.join(dir, 'package.json'));
    fs.mkdirSync(path.join(dir, 'sandbox-storage', 'memory'), { recursive: true });
    fs.copyFileSync(
      path.resolve(process.cwd(), 'sandbox-storage', 'memory', 'workflow-policy.json'),
      path.join(dir, 'sandbox-storage', 'memory', 'workflow-policy.json')
    );
    return dir;
  };

  // A. No backup metadata present
  const noMetaDir = makeIsolatedRepo();
  try {
    const listOut = JSON.parse(execFileSync('node', [scriptPath, '--list'], { cwd: noMetaDir, encoding: 'utf8', stdio: 'pipe' }));
    assert.deepEqual(listOut.backups, []);
    assert.throws(
      () => execFileSync('node', [scriptPath, '--diff', 'latest'], { cwd: noMetaDir, encoding: 'utf8', stdio: 'pipe' }),
      /Snapshot not found/
    );
  } finally {
    fs.rmSync(noMetaDir, { recursive: true, force: true });
  }

  // B. Metadata present but referenced archive absent (exact GitHub CI checkout condition)
  const metaOnlyDir = makeIsolatedRepo();
  try {
    fs.mkdirSync(path.join(metaOnlyDir, 'sandbox-storage', 'backups'), { recursive: true });
    const fakeEntry = {
      id: 'snap-20261216-135044-prompt-end-4d-2',
      createdAt: '2026-12-16T13:50:45.223Z',
      stageId: 'stage-5-offline-export-bundle',
      archiveSha256: '69f10c4dd2a37c46d1be61824ea867ca4360e8e16271954b046d235c24dfc360',
      archivePath: 'sandbox-storage/backups/snap-20261216-135044-prompt-end-4d-2.tar.gz'
    };
    fs.writeFileSync(path.join(metaOnlyDir, 'sandbox-storage', 'backups', 'latest.json'), JSON.stringify(fakeEntry, null, 2));
    fs.writeFileSync(
      path.join(metaOnlyDir, 'sandbox-storage', 'backups', 'index.json'),
      JSON.stringify({ updatedAt: fakeEntry.createdAt, backups: [fakeEntry] }, null, 2)
    );
    assert.throws(
      () => execFileSync('node', [scriptPath, '--verify', 'latest'], { cwd: metaOnlyDir, encoding: 'utf8', stdio: 'pipe' }),
      /Archive missing/
    );
  } finally {
    fs.rmSync(metaOnlyDir, { recursive: true, force: true });
  }

  // C. Metadata present with valid isolated archive
  const validDir = makeIsolatedRepo();
  try {
    const rec = JSON.parse(
      execFileSync('node', [scriptPath, '--stage=execution-4d-3a-r1', '--label=isolated-valid'], {
        cwd: validDir,
        encoding: 'utf8',
        stdio: 'pipe'
      })
    );
    const verified = JSON.parse(execFileSync('node', [scriptPath, '--verify', rec.id], { cwd: validDir, encoding: 'utf8', stdio: 'pipe' }));
    assert.equal(verified.verified, true);
    assert.equal(verified.id, rec.id);
  } finally {
    fs.rmSync(validDir, { recursive: true, force: true });
  }

  // D. Stale / malformed metadata (corrupt index.json and empty backups array)
  const malformedDir = makeIsolatedRepo();
  try {
    fs.mkdirSync(path.join(malformedDir, 'sandbox-storage', 'backups'), { recursive: true });
    fs.writeFileSync(path.join(malformedDir, 'sandbox-storage', 'backups', 'index.json'), '{broken-json', 'utf8');
    fs.writeFileSync(path.join(malformedDir, 'sandbox-storage', 'backups', 'latest.json'), JSON.stringify({ id: 'snap-stale' }), 'utf8');
    assert.throws(
      () => execFileSync('node', [scriptPath, '--verify', 'latest'], { cwd: malformedDir, encoding: 'utf8', stdio: 'pipe' }),
      /Snapshot not found/
    );
  } finally {
    fs.rmSync(malformedDir, { recursive: true, force: true });
  }
});

test('133. One-click Copy Markdown Bundle quick action works across Userscript and Simulator UI', () => {
  const userscriptSrc = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const appSrc =
    fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/OpenSummaryWindowsLayer.tsx'), 'utf8');
  const exportHookSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimExports.ts'), 'utf8');
  const summaryWindowDir = path.resolve(process.cwd(), 'src/components/summary-window');
  const summaryWindowFiles = fs.existsSync(summaryWindowDir)
    ? fs.readdirSync(summaryWindowDir).map((f) => fs.readFileSync(path.join(summaryWindowDir, f), 'utf8')).join('\n')
    : '';
  const winSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8') + '\n' + summaryWindowFiles;
  const readabilityDir = path.resolve(process.cwd(), 'src/components/readability');
  const readabilityFiles = fs.existsSync(readabilityDir)
    ? fs.readdirSync(readabilityDir).map((f) => fs.readFileSync(path.join(readabilityDir, f), 'utf8')).join('\n')
    : '';
  const readSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/components/ReadabilityModal.tsx'), 'utf8') + '\n' + readabilityFiles;

  assert.match(userscriptSrc, /async function copyMarkdownBundle\s*\(/);
  assert.match(userscriptSrc, /yt-export-item yt-export-copy-md-btn/);
  assert.match(userscriptSrc, /copyAsMarkdown\s*\(\)/);
  assert.match(userscriptSrc, /max-height:\s*calc\(100%\s*-\s*64px\)/);

  assert.match(exportHookSrc, /const buildVideoMarkdownBundle\s*=/);
  assert.match(exportHookSrc, /const handleCopyMarkdown\s*=\s*async/);
  assert.match(appSrc, /onCopyMarkdown=\{/);
  assert.match(winSrc, /yt-export-copy-md-btn/);
  assert.match(winSrc, /yt-overflow-copy-md-btn/);
  assert.match(readSrc, /yt-readability-copy-md-btn/);
});

test('134. Window Snap Presets and Multi-Window Tiling layouts compute deterministic clamped bounds', () => {
  const desktopViewport = { width: 1440, height: 900 };
  const mobileViewport = { width: 390, height: 844 };

  // Snap tests (Desktop)
  const leftSnap = computeSnapWindowBounds('left', desktopViewport);
  assert.ok(leftSnap.left >= 12, 'Left snap has margin');
  assert.ok(leftSnap.width > 600, 'Left snap takes roughly half width on desktop');
  assert.equal(leftSnap.top, 12);

  const rightSnap = computeSnapWindowBounds('right', desktopViewport);
  assert.ok(rightSnap.left > leftSnap.width, 'Right snap is placed to the right of left snap');

  const fullSnap = computeSnapWindowBounds('full', desktopViewport);
  assert.ok(fullSnap.width >= 1400, 'Full snap expands to usable width');

  // Snap tests (Mobile reflows horizontally to top/bottom stacks)
  const mobileLeftSnap = computeSnapWindowBounds('left', mobileViewport);
  const mobileRightSnap = computeSnapWindowBounds('right', mobileViewport);
  assert.equal(mobileLeftSnap.left, mobileRightSnap.left, 'Mobile snaps span full width');
  assert.ok(mobileRightSnap.top > mobileLeftSnap.top, 'Mobile right snap stacks below left snap');

  // Multi-window tiling layouts
  const winIds = ['v1', 'v2', 'v3', 'v4'];
  const gridLayout = computeTiledWindowLayouts(winIds, 'grid_2x2', desktopViewport);
  assert.equal(Object.keys(gridLayout).length, 4);
  assert.ok(gridLayout.v1.left < gridLayout.v2.left, 'v1 is on the left col, v2 on the right');
  assert.ok(gridLayout.v3.top > gridLayout.v1.top, 'v3 is on the bottom row');

  const splitLayout = computeTiledWindowLayouts(['v1', 'v2'], 'split_2', desktopViewport);
  assert.equal(Object.keys(splitLayout).length, 2);
  assert.ok(splitLayout.v1.width > 650);
  assert.ok(splitLayout.v2.left > splitLayout.v1.left);

  const cascadeLayout = computeTiledWindowLayouts(winIds, 'cascade', desktopViewport);
  assert.equal(Object.keys(cascadeLayout).length, 4);
  assert.ok(cascadeLayout.v2.left > cascadeLayout.v1.left, 'Cascade steps rightward');
  assert.ok(cascadeLayout.v2.top > cascadeLayout.v1.top, 'Cascade steps downward');

  const focusLayout = computeTiledWindowLayouts(winIds, 'focus_stack', desktopViewport);
  assert.equal(Object.keys(focusLayout).length, 4);
  assert.ok(focusLayout.v1.width > focusLayout.v2.width, 'Focus window gets dominant width');
});

test('135. Batch Summary Export formats Obsidian Markdown and JSON with metadata, follow-ups, and TOC', () => {
  const sampleItems = [
    {
      videoId: 'v_alpha',
      title: 'Deep Dive into AI Systems',
      channel: 'Tech Channel',
      duration: '18:45',
      mode: 'summary',
      source: 'video',
      model: 'gemini-3.8-flash',
      persona: 'executive',
      summary: '## [01:23] Introduction\nKey points on AI architecture.\n## [08:45] Core Models\nScaling laws explained.',
      factCheck: 'All citations verified with 98% accuracy.',
      followUpQuestions: [
        {
          question: 'What was the conclusion?',
          answer: 'The system achieves low latency at scale.',
          model: 'gemini-3.8-flash'
        }
      ],
      timestamp: 1700000000000
    },
    {
      videoId: 'v_beta',
      title: 'Quantum Computing Update',
      channel: 'Science Daily',
      duration: '12:10',
      mode: 'summary',
      source: 'video',
      model: 'gemini-3.8-pro',
      persona: 'academic',
      summary: 'Quantum error correction advances.',
      timestamp: 1700000050000
    }
  ];

  // 1. Markdown batch export
  const md = formatBatchSummaryExportMarkdown(sampleItems, {
    scopeLabel: 'Selected Windows',
    filterQuery: 'AI',
    exportedAt: '2026-12-22T14:00:00.000Z'
  });

  assert.ok(md.includes('batch_export: true'), 'Frontmatter contains batch_export flag');
  assert.ok(md.includes('item_count: 2'), 'Frontmatter item count matches');
  assert.ok(md.includes('scope: "Selected Windows"'));
  assert.ok(md.includes('filter_query: "AI"'));
  assert.ok(md.includes('# Batch Summary Export — Selected Windows (2)'));
  assert.ok(md.includes('1. **Deep Dive into AI Systems** — Tech Channel · summary · `gemini-3.8-flash`'));
  assert.ok(md.includes('2. **Quantum Computing Update** — Science Daily · summary · `gemini-3.8-pro`'));
  assert.ok(md.includes('## 1. Deep Dive into AI Systems'));
  assert.ok(md.includes('### Fact-Check & Verification'));
  assert.ok(md.includes('#### Q1: What was the conclusion?'));
  assert.ok(md.includes('[01:23](https://www.youtube.com/watch?v=v_alpha&t=83s)'), 'Timestamps are linkified');

  // 2. JSON batch export
  const jsonStr = formatBatchSummaryExportJson(sampleItems, {
    scopeLabel: 'Filtered History',
    filterQuery: 'AI',
    exportedAt: '2026-12-22T14:00:00.000Z'
  });

  const parsed = JSON.parse(jsonStr);
  assert.equal(parsed.format, 'youtube-feed-summariser-batch');
  assert.equal(parsed.version, '2.13.0');
  assert.equal(parsed.count, 2);
  assert.equal(parsed.filterQuery, 'AI');
  assert.equal(parsed.items[0].videoId, 'v_alpha');
  assert.equal(parsed.items[0].videoUrl, 'https://www.youtube.com/watch?v=v_alpha');
  assert.equal(parsed.items[0].followUpQuestions.length, 1);
  assert.equal(parsed.items[1].videoId, 'v_beta');
});

test('136. computeMultiSpeakerWaveformAmplitudes handles idle, active/listening speakers, and bounds', () => {
  const speakers = [
    { speakerId: 'h1', name: 'Host A', voiceName: 'Kore', color: '#38bdf8', isSpeaking: true, pitch: 1.1 },
    { speakerId: 'h2', name: 'Host B', voiceName: 'Puck', color: '#a78bfa', isSpeaking: false, pitch: 0.9 }
  ];

  // Idle state produces flat baseline bars
  const idle = computeMultiSpeakerWaveformAmplitudes({ speakers, isPlaying: false, barCount: 12, timestamp: 1000 });
  assert.equal(idle.length, 2);
  assert.equal(idle[0].amplitudes.length, 12);
  assert.equal(idle[0].isSpeaking, false);
  assert.equal(idle[0].activeRatio, 0);
  assert.ok(idle[0].amplitudes.every((a) => a === 0.08));

  // Playing state differentiates speaking vs listening hosts and clamps amplitudes to [0, 1]
  const playing = computeMultiSpeakerWaveformAmplitudes({
    speakers,
    isPlaying: true,
    playbackRate: 1.25,
    barCount: 100, // clamped to max 32
    timestamp: 2500,
    boundaryPulse: 0.5
  });
  assert.equal(playing[0].amplitudes.length, 32);
  assert.equal(playing[0].isSpeaking, true);
  assert.equal(playing[1].isSpeaking, false);
  const avgSpeaking = playing[0].amplitudes.reduce((s, v) => s + v, 0) / playing[0].amplitudes.length;
  const avgListening = playing[1].amplitudes.reduce((s, v) => s + v, 0) / playing[1].amplitudes.length;
  assert.ok(avgSpeaking > avgListening, 'Speaking waveform energy must exceed listening host');
  assert.ok(playing[0].amplitudes.every((a) => a >= 0.12 && a <= 1.0));
  assert.ok(playing[1].amplitudes.every((a) => a >= 0 && a <= 1.0));

  // Minimum barCount clamping
  const minBars = computeMultiSpeakerWaveformAmplitudes({ speakers, isPlaying: true, barCount: 1, timestamp: 3000 });
  assert.equal(minBars[0].amplitudes.length, 4);
});
