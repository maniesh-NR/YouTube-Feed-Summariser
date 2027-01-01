import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  computeTranscriptReadingProgress,
  resolveTranscriptFontShortcutAction,
  resolveTranscriptProgressScrubTarget
} from '../helpers/transcript';
import { loadUserscriptVmHarness } from './vm-harness';

test('transcript reading progress and font shortcut helpers match simulator and userscript VM', () => {
  const { u } = loadUserscriptVmHarness();

  const cases = [
    { scrollTop: 0, scrollHeight: 1000, clientHeight: 400, activeCueIndex: -1, totalCues: 10 },
    { scrollTop: 300, scrollHeight: 1000, clientHeight: 400, activeCueIndex: 2, totalCues: 10 },
    { scrollTop: 600, scrollHeight: 1000, clientHeight: 400, activeCueIndex: 2, totalCues: 10 },
    { scrollTop: 999, scrollHeight: 1000, clientHeight: 400, activeCueIndex: 0, totalCues: 10 },
    { scrollTop: 0, scrollHeight: 350, clientHeight: 400, activeCueIndex: 4, totalCues: 10 },
    { scrollTop: 0, scrollHeight: 1000, clientHeight: 400, activeCueIndex: 4, totalCues: 10 },
    { scrollTop: 0, scrollHeight: 0, clientHeight: 0, activeCueIndex: 0, totalCues: 1 },
    { scrollTop: 0, scrollHeight: 0, clientHeight: 0, activeCueIndex: -1, totalCues: 0 }
  ];

  for (const input of cases) {
    const sim = computeTranscriptReadingProgress(input);
    const vmRes = u.computeTranscriptReadingProgress(input);
    assert.deepEqual(
      { percent: vmRes.percent, source: vmRes.source },
      { percent: sim.percent, source: sim.source },
      `parity for ${JSON.stringify(input)}`
    );
  }

  assert.equal(computeTranscriptReadingProgress(cases[1]).percent, 50);
  assert.equal(computeTranscriptReadingProgress(cases[1]).source, 'scroll');
  assert.equal(computeTranscriptReadingProgress(cases[2]).percent, 100);
  assert.equal(computeTranscriptReadingProgress(cases[4]).percent, 50);
  assert.equal(computeTranscriptReadingProgress(cases[4]).source, 'playback');
  assert.equal(computeTranscriptReadingProgress(cases[7]).percent, 0);
  assert.equal(computeTranscriptReadingProgress(cases[7]).source, 'none');

  const keyCases = [
    { key: '-', target: { tagName: 'DIV' } },
    { key: '_', target: { tagName: 'DIV' } },
    { key: '+', target: { tagName: 'DIV' } },
    { key: '=', target: { tagName: 'DIV' } },
    { key: '0', target: { tagName: 'DIV' } },
    { key: 'a', target: { tagName: 'DIV' } },
    { key: '-', ctrlKey: true, target: { tagName: 'DIV' } },
    { key: '+', metaKey: true, target: { tagName: 'DIV' } },
    { key: '0', altKey: true, target: { tagName: 'DIV' } },
    { key: '-', target: { tagName: 'INPUT' } },
    { key: '+', target: { tagName: 'TEXTAREA' } },
    { key: '0', target: { tagName: 'SELECT' } },
    { key: '+', target: { tagName: 'DIV', isContentEditable: true } }
  ];

  for (const ev of keyCases) {
    assert.equal(
      u.resolveTranscriptFontShortcutAction(ev),
      resolveTranscriptFontShortcutAction(ev),
      `shortcut parity for ${JSON.stringify(ev)}`
    );
  }

  assert.equal(resolveTranscriptFontShortcutAction(keyCases[0]), 'dec');
  assert.equal(resolveTranscriptFontShortcutAction(keyCases[1]), 'dec');
  assert.equal(resolveTranscriptFontShortcutAction(keyCases[2]), 'inc');
  assert.equal(resolveTranscriptFontShortcutAction(keyCases[3]), 'inc');
  assert.equal(resolveTranscriptFontShortcutAction(keyCases[4]), 'reset');
  assert.equal(resolveTranscriptFontShortcutAction(keyCases[6]), null);
  assert.equal(resolveTranscriptFontShortcutAction(keyCases[9]), null);
  assert.equal(resolveTranscriptFontShortcutAction(keyCases[12]), null);
});

test('userscript VM harness provides native rAF/cAF, flushAnimationFrames, and event.target', () => {
  const { ctx, makeStub, flushAnimationFrames } = loadUserscriptVmHarness();
  let fired = 0;
  let canceledFired = 0;
  let receivedTs = -1;

  const id1 = ctx.requestAnimationFrame((ts: number) => {
    fired += 1;
    receivedTs = ts;
  });
  const id2 = ctx.requestAnimationFrame(() => {
    canceledFired += 1;
  });
  assert.ok(id1 > 0 && id2 > id1);
  ctx.cancelAnimationFrame(id2);
  flushAnimationFrames(123);
  assert.equal(fired, 1);
  assert.equal(receivedTs, 123);
  assert.equal(canceledFired, 0);

  const el = makeStub('INPUT');
  let seenTarget: any = null;
  let seenCurrentTarget: any = null;
  let seenKey = '';
  el.addEventListener('keydown', (e: any) => {
    seenTarget = e.target;
    seenCurrentTarget = e.currentTarget;
    seenKey = e.key;
  });
  el.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: '+' }));
  assert.equal(seenTarget, el);
  assert.equal(seenCurrentTarget, el);
  assert.equal(seenKey, '+');
});

test('userscript transcript view renders progress bar and responds to scroll and font shortcuts', () => {
  const { u, ctx } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_progress_test'
  });
  const win = u.openForVideo({
    videoId: 'vid_progress_test',
    title: 'Progress Test',
    mode: 'transcript'
  });
  assert.ok(win);
  win.mode = 'transcript';
  win.transcriptFontSize = 12;
  win.text = '[0:00] First cue\n[0:10] Second cue\n[0:20] Third cue\n[0:30] Fourth cue';
  win.renderBody();

  const bar = win.bodyEl.querySelector('[data-testid="transcript-progress-bar"]');
  assert.ok(bar, 'Expected transcript progress bar element in userscript transcript view');
  assert.equal(bar.getAttribute('role'), 'progressbar');
  assert.equal(bar.getAttribute('aria-valuemin'), '0');
  assert.equal(bar.getAttribute('aria-valuemax'), '100');

  const container = win.bodyEl.querySelector('.yt-transcript-container');
  assert.ok(container, 'Expected transcript container');
  container.scrollTop = 200;
  container.scrollHeight = 600;
  container.clientHeight = 200;
  container.dispatchEvent(new ctx.Event('scroll'));
  const wrap = win.bodyEl.querySelector('[data-testid="transcript-progress-wrap"]');
  assert.ok(wrap, 'Expected transcript progress wrap element');
  assert.equal(bar.getAttribute('aria-valuenow'), '50');
  assert.equal(wrap.getAttribute('data-progress-source'), 'scroll');

  container.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: '+' }));
  assert.equal(win.transcriptFontSize, 13);
  container.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: '-' }));
  assert.equal(win.transcriptFontSize, 12);
  container.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: '+' }));
  assert.equal(win.transcriptFontSize, 13);
  container.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: '0' }));
  assert.equal(win.transcriptFontSize, 12);
});

test('simulator contracts and targeted module splits stay under size limits', () => {
  const root = process.cwd();
  const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
  const countLines = (p: string) => read(p).split('\n').length;

  const progressSrc = read('src/components/summary-window/TranscriptProgressBar.tsx');
  assert.ok(progressSrc.includes('role="progressbar"'));
  assert.ok(progressSrc.includes('data-testid="transcript-progress-bar"'));
  assert.ok(progressSrc.includes('data-progress-source'));

  const tabSrc =
    read('src/components/summary-window/TranscriptTabSection.tsx') +
    '\n' +
    read('src/components/summary-window/useTranscriptTabController.ts');
  assert.ok(tabSrc.includes('TranscriptProgressBar'));
  assert.ok(tabSrc.includes('handleTranscriptKeyDown'));
  assert.ok(tabSrc.includes('computeTranscriptReadingProgress'));

  const toolbarSrc = read('src/components/summary-window/TranscriptToolbar.tsx');
  assert.ok(toolbarSrc.includes('0 resets'));

  assert.ok(countLines('src/components/SettingsModal.tsx') < 450, 'SettingsModal.tsx should be < 450 lines');
  assert.ok(countLines('src/components/FloatingSummaryWindow.tsx') < 450, 'FloatingSummaryWindow.tsx should be < 450 lines');
  assert.ok(countLines('src/utils/tests/vm-harness.ts') < 450, 'vm-harness.ts should be < 450 lines');
  assert.ok(countLines('src/utils/tests/vm-mock-dom.ts') < 450, 'vm-mock-dom.ts should be < 450 lines');
  assert.ok(countLines('userscript/src/07a1b-window-constructor-and-core-jobs.js') < 450);
  assert.ok(countLines('userscript/src/10a2-styles-podcast-studio.js') < 450);
  assert.ok(countLines('userscript/src/10c1-styles-readability-and-exports.js') < 450);
  assert.ok(countLines('userscript/src/05c-cache-prefs-and-podcast-store.js') < 450);
  assert.ok(countLines('userscript/src/05c2-podcast-store-and-prefs.js') < 450);
  assert.ok(countLines('userscript/src/06b2-fallback-policy-and-producer.js') < 450);
  assert.ok(countLines('userscript/src/06b2b-producer-gemini-pipeline.js') < 450);
  assert.ok(countLines('userscript/src/10a3a-styles-toolbar-and-tts-controls.js') < 450);
  assert.ok(countLines('userscript/src/10a3a2-styles-tts-sliders-and-rates.js') < 450);
  assert.ok(countLines('src/components/ReadabilityModal.tsx') < 450);
  assert.ok(countLines('src/components/AiChatDrawer.tsx') < 450);
  assert.ok(countLines('src/hooks/useSimTtsAndPodcastAudio.ts') < 450);
  assert.ok(countLines('src/utils/title-comparison/metrics-and-diff.ts') < 450);
  assert.ok(countLines('src/utils/title-comparison/sandbox-and-presets.ts') < 450);
  assert.ok(countLines('src/utils/chat-thread-operations/threads-and-cleanup.ts') < 450);
  assert.ok(countLines('src/utils/chat-thread-operations/export-roles-and-context.ts') < 450);
  assert.ok(countLines('src/utils/sim-view-props/feed-and-windows.ts') < 450);
  assert.ok(countLines('src/utils/sim-view-props/overlays-and-drawer.ts') < 450);
});

test('resolveTranscriptProgressScrubTarget matches simulator and userscript VM and drives scrub/tooltip UX', () => {
  const { u, ctx } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_scrub_test'
  });

  const sampleCues = [
    { lineIndex: 0, tsStr: '[0:00]', startSec: 0, text: 'Opening intro remark here' },
    { lineIndex: 1, tsStr: '[0:15]', startSec: 15, text: 'Deep dive into quantum optics and photonics across a very long sentence that should truncate cleanly' },
    { lineIndex: 2, tsStr: '[0:30]', startSec: 30, text: 'Final summary takeaway' }
  ];

  const scrubCases = [
    { ratio: -0.25, scrollHeight: 1000, clientHeight: 400, cues: sampleCues },
    { ratio: 0, scrollHeight: 1000, clientHeight: 400, cues: sampleCues },
    { ratio: 0.5, scrollHeight: 1000, clientHeight: 400, cues: sampleCues },
    { ratio: 1.4, scrollHeight: 1000, clientHeight: 400, cues: sampleCues },
    { ratio: 0.5, scrollHeight: 300, clientHeight: 400, cues: [] }
  ];

  for (const input of scrubCases) {
    const sim = resolveTranscriptProgressScrubTarget(input);
    const vmRes = u.resolveTranscriptProgressScrubTarget(input);
    assert.deepEqual(
      {
        ratio: vmRes.ratio,
        percent: vmRes.percent,
        scrollTop: vmRes.scrollTop,
        cueIndex: vmRes.cueIndex,
        cueTs: vmRes.cue?.tsStr ?? null,
        tooltipLabel: vmRes.tooltipLabel
      },
      {
        ratio: sim.ratio,
        percent: sim.percent,
        scrollTop: sim.scrollTop,
        cueIndex: sim.cueIndex,
        cueTs: sim.cue?.tsStr ?? null,
        tooltipLabel: sim.tooltipLabel
      },
      `scrub parity for ${JSON.stringify(input)}`
    );
  }

  assert.equal(resolveTranscriptProgressScrubTarget(scrubCases[0]).percent, 0);
  assert.equal(resolveTranscriptProgressScrubTarget(scrubCases[2]).scrollTop, 300);
  assert.equal(resolveTranscriptProgressScrubTarget(scrubCases[2]).cueIndex, 1);
  assert.ok(resolveTranscriptProgressScrubTarget(scrubCases[2]).tooltipLabel.endsWith('...'));
  assert.equal(resolveTranscriptProgressScrubTarget(scrubCases[3]).percent, 100);
  assert.equal(resolveTranscriptProgressScrubTarget(scrubCases[4]).cueIndex, -1);

  const win = u.openForVideo({
    videoId: 'vid_scrub_test',
    title: 'Scrub Test',
    mode: 'transcript'
  });
  assert.ok(win);
  win.mode = 'transcript';
  win.text = '[0:00] Alpha cue\n[0:10] Beta cue\n[0:20] Gamma cue\n[0:30] Delta cue';
  win.renderBody();

  const bar = win.bodyEl.querySelector('[data-testid="transcript-progress-bar"]');
  const wrap = win.bodyEl.querySelector('[data-testid="transcript-progress-wrap"]');
  const tooltip = win.bodyEl.querySelector('[data-testid="transcript-progress-tooltip"]');
  const container = win.bodyEl.querySelector('.yt-transcript-container');
  assert.ok(bar && wrap && tooltip && container);
  assert.equal(bar.getAttribute('tabindex'), '0');
  assert.equal(tooltip.getAttribute('role'), 'tooltip');

  container.scrollHeight = 800;
  container.clientHeight = 200;
  const scrubbed = win.scrubTranscriptProgressToRatio(0.5);
  assert.ok(scrubbed);
  assert.equal(scrubbed.percent, 50);
  assert.equal(container.scrollTop, 300);
  assert.equal(bar.getAttribute('aria-valuenow'), '50');
  assert.equal(wrap.getAttribute('data-progress-source'), 'playback');
  assert.equal(bar.getAttribute('aria-valuetext'), scrubbed.tooltipLabel);

  bar.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: 'ArrowRight' }));
  assert.equal(bar.getAttribute('aria-valuenow'), '55');
  bar.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: 'Home' }));
  assert.equal(bar.getAttribute('aria-valuenow'), '0');
  bar.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: 'End' }));
  assert.equal(bar.getAttribute('aria-valuenow'), '100');

  bar.getBoundingClientRect = () => ({ left: 100, width: 200, top: 0, height: 10, right: 300, bottom: 10 });
  const hoverEv = new ctx.Event('mousemove');
  hoverEv.clientX = 200;
  bar.dispatchEvent(hoverEv);
  assert.equal(tooltip.style.display, 'block');
  assert.ok((tooltip.textContent || '').includes('[0:20]'));
  bar.dispatchEvent(new ctx.Event('mouseleave'));
  assert.equal(tooltip.style.display, 'none');
});
