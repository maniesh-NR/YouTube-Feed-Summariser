import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { resolveTranscriptPlaybackCue, type TranscriptCue } from '../helpers/transcript';
import { loadUserscriptVmHarness } from './vm-harness';

test('resolveTranscriptPlaybackCue handles boundaries, reverse seeks, duplicate timestamps, and parity', () => {
  const { u } = loadUserscriptVmHarness();
  const makeCue = (startSec: number, text: string, rawIndex: number, tsStr: string): TranscriptCue => ({
    lineIndex: rawIndex,
    rawLine: `[${tsStr}] ${text}`,
    tsStr,
    startSec,
    text,
    spokenText: text,
    charStart: 0,
    charEnd: text.length
  });
  const cues: TranscriptCue[] = [
    makeCue(5, 'Intro', 0, '00:05'),
    makeCue(30, 'Sponsor', 1, '00:30'),
    makeCue(30, 'Second branch at same mark', 2, '00:30'),
    makeCue(80, 'Deep dive', 3, '01:20'),
    makeCue(165, 'Wrap up', 4, '02:45')
  ];

  // Empty or pre-first cue resolves to first cue when before startSec, or -1 if empty
  assert.deepEqual(resolveTranscriptPlaybackCue([], 10), {
    cueIndex: -1,
    cue: null,
    changed: false
  });
  assert.equal(resolveTranscriptPlaybackCue(cues, 0, -1).cueIndex, 0);
  assert.equal(resolveTranscriptPlaybackCue(cues, 79, 0).cueIndex, 2);
  assert.equal(resolveTranscriptPlaybackCue(cues, 80, 2).cueIndex, 3);
  assert.equal(resolveTranscriptPlaybackCue(cues, 80, 3).changed, false);

  // Duplicate timestamp resolves deterministically to the latest matching cue index <= targetSec
  assert.equal(resolveTranscriptPlaybackCue(cues, 32, 2).cueIndex, 2);
  assert.equal(resolveTranscriptPlaybackCue(cues, 32, 2).changed, false);

  // Reverse seek back from 170s to 6s
  const rev = resolveTranscriptPlaybackCue(cues, 6, 4);
  assert.equal(rev.cueIndex, 0);
  assert.equal(rev.changed, true);

  // Exact parity between TypeScript helper and userscript VM helper
  for (const [sec, prevIdx] of [
    [0, -1],
    [12, 0],
    [32, 2],
    [85, 1],
    [180, 3]
  ]) {
    const simRes = resolveTranscriptPlaybackCue(cues, sec, prevIdx);
    const vmRes = JSON.parse(JSON.stringify(u.resolveTranscriptPlaybackCue(cues, sec, prevIdx)));
    assert.deepEqual(vmRes, simRes, `Parity match at ${sec}s (prev=${prevIdx})`);
  }
});

test('Userscript auto-highlights and scrolls active transcript cue on <video> timeupdate/seeked and respects Follow-Along Lock', () => {
  const sampleTranscript = [
    '## Transcript',
    '[00:05] Welcome to our solid-state battery deep dive.',
    '[01:20] Dendrite suppression improves cycle life dramatically.',
    '[02:45] Commercial scaling begins next year.'
  ].join('\n');

  const { u, ctx } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_sync_1',
    gmValues: {
      'trn:vid_sync_1': {
        videoId: 'vid_sync_1',
        title: 'Solid-State Deep Dive',
        text: sampleTranscript,
        model: 'gemini-3.5-flash-lite',
        ts: Date.now()
      }
    }
  });

  // Mount a mock watch <video> element in the VM document
  const videoEl = ctx.document.createElement('video');
  videoEl.className = 'html5-main-video';
  videoEl.currentTime = 0;
  videoEl.paused = false;
  ctx.document.body.appendChild(videoEl);

  const scrollCalls: Array<{ text: string; behavior: string }> = [];
  const win = u.openForVideo({
    videoId: 'vid_sync_1',
    title: 'Solid-State Deep Dive',
    mode: 'transcript'
  });
  assert.ok(win, 'SummaryWindow opened');
  win.mode = 'transcript';
  win.text = sampleTranscript;
  win.renderAll();

  const attachSpyScroll = () => {
    const lines = Array.from<any>(win.bodyEl.querySelectorAll('.yt-transcript-line'));
    for (const line of lines) {
      (line as any).scrollIntoView = (opts: any) => {
        scrollCalls.push({
          text: String(line.textContent || ''),
          behavior: String(opts?.behavior || 'auto')
        });
      };
    }
  };
  attachSpyScroll();

  assert.equal(win.attachWatchVideoPlaybackSync(), true, 'Attaches to matching watch <video>');

  // Advance playback to 82s -> cue [01:20] becomes active, gets indicator, and scrolls
  videoEl.currentTime = 82;
  videoEl.dispatchEvent(new ctx.Event('timeupdate'));

  let playingLines = win.bodyEl.querySelectorAll('.yt-transcript-line-playing');
  assert.equal(playingLines.length, 1, 'Exactly one cue has .yt-transcript-line-playing');
  assert.equal(playingLines[0].getAttribute('data-start-sec'), '80');
  assert.equal(playingLines[0].getAttribute('data-scroll-synced'), 'true');
  assert.ok(playingLines[0].querySelector('.yt-playback-indicator'), 'Active cue renders .yt-playback-indicator');
  assert.equal(scrollCalls.length, 1, 'Auto-scrolls once when cue transitions to [01:20]');

  // Second timeupdate within same cue (84s) does NOT re-scroll spuriously
  videoEl.currentTime = 84;
  videoEl.dispatchEvent(new ctx.Event('timeupdate'));
  assert.equal(scrollCalls.length, 1, 'Does not re-scroll while still in same cue');

  // Toggle Follow-Along Lock OFF -> sets data-scroll-synced="paused" and suppresses auto-scroll on next cue
  win.followAlong = false;
  win.highlightActiveTranscriptLine(win.currentPlaybackCue, { kind: 'playback', forceScroll: false });
  assert.equal(playingLines[0].getAttribute('data-scroll-synced'), 'paused');

  videoEl.currentTime = 170;
  videoEl.dispatchEvent(new ctx.Event('timeupdate'));
  playingLines = win.bodyEl.querySelectorAll('.yt-transcript-line-playing');
  assert.equal(playingLines.length, 1);
  assert.equal(playingLines[0].getAttribute('data-start-sec'), '165');
  assert.equal(playingLines[0].getAttribute('data-scroll-synced'), 'paused');
  assert.equal(scrollCalls.length, 1, 'Does not scroll when Follow-Along Lock is paused');

  // Re-enabling Follow-Along Lock immediately catches up scroll via buildTranscriptSearch button
  const followBtn = win.bodyEl.querySelector('.yt-follow-along-btn');
  assert.ok(followBtn, 'Transcript search bar includes Follow-Along Lock button');
  followBtn.click();
  assert.equal(win.followAlong, true);
  assert.equal(playingLines[0].getAttribute('data-scroll-synced'), 'true');
  assert.equal(scrollCalls.length, 2, 'Toggling Follow-Along ON immediately scrolls to current cue');

  // stopTts() with keepPlayback preserves the active video playback cue highlight
  win.stopTts();
  playingLines = win.bodyEl.querySelectorAll('.yt-transcript-line-playing');
  assert.equal(playingLines.length, 1, 'Stopping TTS preserves video playback cue highlight');
  assert.equal(playingLines[0].getAttribute('data-start-sec'), '165');
});

test('Simulator transcript playback highlight, scroll lock, and playback toggle contracts stay intact', () => {
  const root = process.cwd();
  const sessionSrc = fs.readFileSync(path.join(root, 'src/hooks/useSimWindowSessionState.ts'), 'utf8');
  const transcriptTabSrc = [
    'src/components/summary-window/TranscriptTabSection.tsx',
    'src/components/summary-window/TranscriptToolbar.tsx',
    'src/components/summary-window/TranscriptCueRow.tsx',
    'src/components/summary-window/transcript-prefs.ts'
  ]
    .map((p) => fs.readFileSync(path.join(root, p), 'utf8'))
    .join('\n');
  const floatingWinSrc = fs.readFileSync(path.join(root, 'src/components/FloatingSummaryWindow.tsx'), 'utf8');

  assert.equal(sessionSrc.includes('simPlaybackPlaying'), true);
  assert.equal(sessionSrc.includes('handleToggleSimPlayback'), true);
  assert.equal(sessionSrc.includes('stopSimPlayback'), true);

  assert.equal(transcriptTabSrc.includes('resolveTranscriptPlaybackCue'), true);
  assert.equal(transcriptTabSrc.includes('yt-transcript-line-playing'), true);
  assert.equal(transcriptTabSrc.includes('yt-playback-indicator'), true);
  assert.equal(transcriptTabSrc.includes('data-testid="transcript-playback-toggle"'), true);
  assert.equal(transcriptTabSrc.includes('data-testid="transcript-density-toggle"'), true);
  assert.equal(transcriptTabSrc.includes('ytais_transcript_compact_density'), true);
  assert.equal(transcriptTabSrc.includes('yt-transcript-compact'), true);
  assert.equal(transcriptTabSrc.includes("prefers-reduced-motion: reduce"), true);
  assert.equal(transcriptTabSrc.includes('data-testid="transcript-sync-cue-btn"'), true);
  assert.equal(transcriptTabSrc.includes('yt-transcript-sync-cue-btn'), true);
  assert.equal(transcriptTabSrc.includes('manualScrollPaused'), true);
  assert.equal(transcriptTabSrc.includes('handleContainerScroll'), true);
  assert.equal(transcriptTabSrc.includes('handleSyncToActiveCue'), true);
  assert.equal(transcriptTabSrc.includes('Follow-Along: Paused'), true);

  assert.equal(floatingWinSrc.includes('data-testid="banner-playback-toggle"'), true);
});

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

  // Toggle to Compact
  toggleBtn.click();
  assert.equal(u.getTranscriptCompactDensity(), true);
  assert.equal(ctx.GM_getValue('transcript_compact_density', false), true);
  assert.equal(toggleBtn.getAttribute('aria-pressed'), 'true');
  assert.equal(toggleBtn.getAttribute('data-density'), 'compact');
  assert.equal(containerBefore.getAttribute('data-density'), 'compact');
  assert.equal(containerBefore.classList.contains('yt-transcript-compact'), true);

  // Freshly re-rendered transcript body honors persisted compact preference
  win.refreshTranscriptBody();
  const containerReloaded = win.bodyEl.querySelector('.yt-transcript-container');
  assert.ok(containerReloaded);
  assert.equal(containerReloaded.getAttribute('data-density'), 'compact');
  assert.equal(containerReloaded.classList.contains('yt-transcript-compact'), true);

  // Toggle back to Comfortable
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

  // Scroll event immediately after programmatic auto-scroll (< 350ms guard) does NOT pause Follow-Along
  const container = win.bodyEl.querySelector('.yt-transcript-container');
  container.dispatchEvent(new ctx.Event('scroll'));
  assert.equal(win.followAlong, true);
  assert.equal(Boolean(win._followAlongPausedByScroll), false);
  assert.equal(syncCueBtn.style.display, 'none');

  // Advance past the 350ms auto-scroll grace window and trigger manual user scroll
  win._lastAutoScrollAt = Date.now() - 500;
  container.dispatchEvent(new ctx.Event('scroll'));

  assert.equal(win.followAlong, false, 'Manual scroll pauses Follow-Along lock');
  assert.equal(win._followAlongPausedByScroll, true);
  assert.equal(syncCueBtn.style.display, 'inline-flex', 'Sync-to-cue button appears after manual scroll');
  assert.equal(syncCueBtn.getAttribute('data-paused-by-scroll'), 'true');
  assert.ok(String(win.transcriptFollowBtn?.textContent || '').includes('Follow-Along: Paused'));

  const activeLine = win.bodyEl.querySelector('.yt-transcript-line-playing');
  assert.equal(activeLine?.getAttribute('data-scroll-synced'), 'paused');

  // Clicking Sync-to-cue resumes Follow-Along, scrolls & flashes active cue, and hides Sync-to-cue button
  syncCueBtn.click();
  assert.equal(win.followAlong, true);
  assert.equal(win._followAlongPausedByScroll, false);
  assert.equal(syncCueBtn.style.display, 'none');
  assert.equal(syncCueBtn.getAttribute('data-paused-by-scroll'), 'false');
  assert.equal(activeLine?.getAttribute('data-scroll-synced'), 'true');
  assert.ok(activeLine?.classList?.contains('yt-transcript-jump-flash'), 'Active cue flashes after clicking Sync-to-cue');
  assert.equal(scrollCalls.length >= 2, true, 'Sync-to-cue scrolls back to active cue');
});
