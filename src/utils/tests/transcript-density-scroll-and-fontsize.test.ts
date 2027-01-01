import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  TRANSCRIPT_FONT_SIZE_STEPS,
  DEFAULT_TRANSCRIPT_FONT_SIZE,
  normalizeTranscriptFontSize,
  stepTranscriptFontSize
} from '../helpers/transcript';
import { loadUserscriptVmHarness } from './vm-harness';

test('Transcript compact vs comfortable line spacing toggle persists and updates container classes in userscript', () => {
  const sampleTranscript = [
    '## Transcript',
    '[00:05] First cue line.',
    '[00:45] Second cue line.',
    '[01:20] Third cue line.'
  ].join('\n');

  const { u, ctx } = loadUserscriptVmHarness({
    gmValues: {
      'trn:vid_density': {
        videoId: 'vid_density',
        title: 'Density Test Video',
        text: sampleTranscript,
        model: 'gemini-3.5-flash-lite',
        ts: Date.now()
      }
    }
  });

  const win = u.openForVideo({
    id: 'vid_density',
    videoId: 'vid_density',
    title: 'Density Test Video',
    mode: 'transcript',
    source: 'video'
  });
  win.mode = 'transcript';
  win.text = sampleTranscript;
  win.status = 'done';
  win.renderAll();

  const toggleBtn = win.bodyEl.querySelector('[data-testid="transcript-density-toggle"]');
  assert.ok(toggleBtn, 'Transcript toolbar renders density toggle button');
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(toggleBtn.getAttribute('data-density'), 'comfortable');

  const containerBefore = win.bodyEl.querySelector('.yt-transcript-container');
  assert.ok(containerBefore);
  assert.equal(containerBefore.getAttribute('data-density'), 'comfortable');
  assert.equal(containerBefore.classList.contains('yt-transcript-compact'), false);

  toggleBtn.click();
  assert.equal(u.getTranscriptCompactDensity(), true);
  assert.equal(ctx.GM_getValue('transcript_compact_density', false), true);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(toggleBtn.getAttribute('data-density'), 'compact');
  assert.equal(containerBefore.getAttribute('data-density'), 'compact');
  assert.equal(containerBefore.classList.contains('yt-transcript-compact'), true);

  win.refreshTranscriptBody();
  const containerReloaded = win.bodyEl.querySelector('.yt-transcript-container');
  assert.ok(containerReloaded);
  assert.equal(containerReloaded.getAttribute('data-density'), 'compact');
  assert.equal(containerReloaded.classList.contains('yt-transcript-compact'), true);

  toggleBtn.click();
  assert.equal(u.getTranscriptCompactDensity(), false);
  assert.equal(ctx.GM_getValue('transcript_compact_density', true), false);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'false');
  assert.equal(containerReloaded.getAttribute('data-density'), 'comfortable');
  assert.equal(containerReloaded.classList.contains('yt-transcript-compact'), false);
});

test('Userscript manual scroll pauses Follow-Along and shows Sync-to-cue button that jumps back & resumes', async () => {
  const sampleTranscript = [
    '## Transcript',
    '[00:05] Opening calibration.',
    '[01:20] Active focus segment.',
    '[02:45] Closing summary.'
  ].join('\n');

  const { u, ctx } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_manual_scroll',
    gmValues: {
      'trn:vid_manual_scroll': {
        videoId: 'vid_manual_scroll',
        title: 'Manual Scroll Test',
        text: sampleTranscript,
        model: 'gemini-3.5-flash-lite',
        ts: Date.now()
      }
    }
  });

  const videoEl = ctx.document.createElement('video');
  videoEl.className = 'html5-main-video';
  videoEl.currentTime = 0;
  videoEl.paused = false;
  ctx.document.body.appendChild(videoEl);

  const win = u.openForVideo({
    videoId: 'vid_manual_scroll',
    title: 'Manual Scroll Test',
    mode: 'transcript'
  });
  win.mode = 'transcript';
  win.text = sampleTranscript;
  win.status = 'done';
  win.renderAll();

  const scrollCalls: Array<{ text: string; block: string }> = [];
  for (const line of Array.from<any>(win.bodyEl.querySelectorAll('.yt-transcript-line'))) {
    line.scrollIntoView = (opts: any) => {
      scrollCalls.push({ text: String(line.textContent || ''), block: String(opts?.block || 'nearest') });
    };
  }
  win.attachWatchVideoPlaybackSync();

  videoEl.currentTime = 82;
  videoEl.dispatchEvent(new ctx.Event('timeupdate'));

  const syncCueBtn = win.bodyEl.querySelector('[data-testid="transcript-sync-cue-btn"]');
  assert.ok(syncCueBtn, 'Sync-to-cue button exists in transcript toolbar');
  assert.equal(syncCueBtn.style.display, 'none', 'Sync-to-cue button hidden while Follow-Along stays synced');

  const container = win.bodyEl.querySelector('.yt-transcript-container');
  container.dispatchEvent(new ctx.Event('scroll'));
  assert.equal(win.followAlong, true);
  assert.equal(Boolean(win._followAlongPausedByScroll), false);
  assert.equal(syncCueBtn.style.display, 'none');

  win._lastAutoScrollAt = Date.now() - 500;
  container.dispatchEvent(new ctx.Event('scroll'));

  assert.equal(win.followAlong, false, 'Manual scroll pauses Follow-Along lock');
  assert.equal(win._followAlongPausedByScroll, true);
  assert.equal(syncCueBtn.style.display, 'inline-flex', 'Sync-to-cue button appears after manual scroll');
  assert.equal(syncCueBtn.getAttribute('data-paused-by-scroll'), 'true');
  assert.ok(String(win.transcriptFollowBtn?.textContent || '').includes('Follow-Along: Paused'));

  const activeLine = win.bodyEl.querySelector('.yt-transcript-line-playing');
  assert.equal(activeLine?.getAttribute('data-scroll-synced'), 'paused');

  syncCueBtn.click();
  assert.equal(win.followAlong, true);
  assert.equal(win._followAlongPausedByScroll, false);
  assert.equal(syncCueBtn.style.display, 'none');
  assert.equal(syncCueBtn.getAttribute('data-paused-by-scroll'), 'false');
  assert.equal(activeLine?.getAttribute('data-scroll-synced'), 'true');
  assert.ok(activeLine?.classList?.contains('yt-transcript-jump-flash'), 'Active cue flashes after clicking Sync-to-cue');
  assert.equal(scrollCalls.length >= 2, true, 'Sync-to-cue scrolls back to active cue');
});

test('Transcript A- and A+ font size controls enforce bounds, persist, and match userscript parity', () => {
  const { u, ctx } = loadUserscriptVmHarness({
    gmValues: {
      'trn:vid_fontsize': {
        videoId: 'vid_fontsize',
        title: 'Font Size Test Video',
        text: '## Transcript\n[00:05] Opening line.\n[00:35] Follow-up detail.',
        model: 'gemini-3.5-flash-lite',
        ts: Date.now()
      }
    }
  });

  assert.deepEqual(Array.from(u.TRANSCRIPT_FONT_SIZE_STEPS), Array.from(TRANSCRIPT_FONT_SIZE_STEPS));
  assert.equal(normalizeTranscriptFontSize(undefined), DEFAULT_TRANSCRIPT_FONT_SIZE);
  assert.equal(normalizeTranscriptFontSize(15), 14);
  assert.equal(normalizeTranscriptFontSize(99), 16);
  assert.equal(normalizeTranscriptFontSize(4), 11);
  assert.equal(u.normalizeTranscriptFontSize(15), normalizeTranscriptFontSize(15));
  assert.equal(stepTranscriptFontSize(11, -1), 11);
  assert.equal(stepTranscriptFontSize(12, 1), 13);
  assert.equal(stepTranscriptFontSize(16, 1), 16);
  assert.equal(u.stepTranscriptFontSize(12, 1), stepTranscriptFontSize(12, 1));
  assert.equal(u.stepTranscriptFontSize(16, 1), stepTranscriptFontSize(16, 1));

  const root = process.cwd();
  const toolbarSrc = fs.readFileSync(path.join(root, 'src/components/summary-window/TranscriptToolbar.tsx'), 'utf8');
  const tabSrc =
    fs.readFileSync(path.join(root, 'src/components/summary-window/TranscriptTabSection.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(root, 'src/components/summary-window/useTranscriptTabController.ts'), 'utf8');
  assert.equal(toolbarSrc.includes('data-testid="transcript-font-dec"'), true);
  assert.equal(toolbarSrc.includes('data-testid="transcript-font-inc"'), true);
  assert.equal(toolbarSrc.includes('data-testid="transcript-font-size-label"'), true);
  assert.equal(tabSrc.includes('stepTranscriptFontSize'), true);
  assert.equal(tabSrc.includes('yt-tx-fs-16'), true);

  const win = u.openForVideo({
    id: 'vid_fontsize',
    videoId: 'vid_fontsize',
    title: 'Font Size Test Video',
    mode: 'transcript',
    source: 'video'
  });
  win.mode = 'transcript';
  win.text = '## Transcript\n[00:05] Opening line.\n[00:35] Follow-up detail.';
  win.status = 'done';
  win.renderAll();

  const decBtn = win.bodyEl.querySelector('[data-testid="transcript-font-dec"]');
  const incBtn = win.bodyEl.querySelector('[data-testid="transcript-font-inc"]');
  const label = win.bodyEl.querySelector('[data-testid="transcript-font-size-label"]');
  const container = win.bodyEl.querySelector('.yt-transcript-container');
  assert.ok(decBtn && incBtn && label && container);
  assert.equal(container.getAttribute('data-font-size'), '12');
  assert.equal(container.classList.contains('yt-tx-fs-12'), true);

  decBtn.click();
  assert.equal(u.getTranscriptFontSize(), 11);
  assert.equal(ctx.GM_getValue('transcript_font_size', 12), 11);
  assert.equal(decBtn.disabled, true);
  assert.equal(container.getAttribute('data-font-size'), '11');
  assert.equal(container.classList.contains('yt-tx-fs-11'), true);

  incBtn.click();
  incBtn.click();
  incBtn.click();
  incBtn.click();
  assert.equal(u.getTranscriptFontSize(), 16);
  assert.equal(ctx.GM_getValue('transcript_font_size', 12), 16);
  assert.equal(incBtn.disabled, true);
  assert.equal(container.getAttribute('data-font-size'), '16');
  assert.equal(container.classList.contains('yt-tx-fs-16'), true);
  assert.equal(container.getAttribute('data-changing'), 'true');
  assert.equal(container.classList.contains('yt-tx-fs-changing'), true);

  const scaleEl = win.bodyEl.querySelector('[data-testid="transcript-font-scale"]');
  assert.ok(scaleEl, 'Renders 5-step high-contrast font scale indicator');
  assert.equal(scaleEl.getAttribute('data-step'), '5', 'Scale step indicator reaches step 5 at 16px');
  assert.equal(label.getAttribute('aria-live'), 'polite', 'Font size readout announces updates politely');

  const indexCss = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');
  const usCss = fs.readFileSync(path.join(root, 'userscript/src/10a3b1-styles-toast-and-transcript-bar.js'), 'utf8');
  assert.equal(toolbarSrc.includes('data-testid="transcript-font-scale"'), true);
  assert.equal(indexCss.includes('yt-tx-fs-pulse'), true);
  assert.equal(indexCss.includes('transition: font-size 180ms'), true);
  assert.equal(usCss.includes('yt-tx-fs-pulse'), true);
  assert.equal(usCss.includes('transition: font-size 180ms'), true);
  assert.equal(usCss.includes('prefers-reduced-motion: reduce'), true);
});
