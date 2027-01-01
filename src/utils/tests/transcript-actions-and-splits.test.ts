import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { computeTranscriptStats, parseJumpTimecodeInput } from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';
test('Transcript tab Copy and Jump cue actions work in userscript and match simulator contract', () => {
  const simContentSrc = [
    'src/components/summary-window/TranscriptTabSection.tsx',
    'src/components/summary-window/TranscriptToolbar.tsx',
    'src/components/summary-window/TranscriptCueRow.tsx',
    'src/components/summary-window/transcript-prefs.ts'
  ]
    .map((p) => fs.readFileSync(path.resolve(process.cwd(), p), 'utf8'))
    .join('\n');
  assert.equal(simContentSrc.includes('yt-transcript-copy-btn'), true, 'Simulator renders transcript Copy button');
  assert.equal(simContentSrc.includes('yt-transcript-cue-jump-btn'), true, 'Simulator renders cue Jump button');
  assert.equal(simContentSrc.includes('yt-transcript-cue-copy-btn'), true, 'Simulator renders cue Copy button');
  assert.equal(simContentSrc.includes('transcript-cue-copy-btn'), true, 'Simulator tags cue Copy button with testid');
  assert.equal(simContentSrc.includes('yt-transcript-export-srt-btn'), true, 'Simulator renders SRT export button');
  assert.equal(simContentSrc.includes('yt-transcript-export-vtt-btn'), true, 'Simulator renders VTT export button');
  assert.equal(simContentSrc.includes('role="switch"'), true, 'Simulator renders Hide promos as accessible switch');
  assert.equal(simContentSrc.includes('yt-transcript-switch-track'), true, 'Simulator renders sliding switch track');
  assert.equal(simContentSrc.includes('transcript-sponsor-banner'), true, 'Simulator renders sponsor hidden banner');
  assert.equal(simContentSrc.includes('ytais_transcript_hide_sponsors'), true, 'Simulator persists Hide promos preference');
  assert.equal(simContentSrc.includes('transcript-jump-input'), true, 'Simulator renders jump-to-timecode input');
  assert.equal(simContentSrc.includes('transcript-jump-btn'), true, 'Simulator renders jump-to-timecode Go button');
  assert.equal(simContentSrc.includes('data-start-sec={props.tsStr ? props.cueSec : undefined}'), true, 'Simulator tags transcript cue rows with data-start-sec');

  const cssLight = fs.readFileSync(
    path.resolve(process.cwd(), 'userscript/src/10c2a-styles-light-theme-palette.js'),
    'utf8'
  );
  assert.equal(cssLight.includes('.yt-transcript-copy-btn'), true, 'Light theme styles transcript Copy button');
  assert.equal(cssLight.includes('.yt-transcript-cue-jump-btn'), true, 'Light theme styles cue Jump button');
  assert.equal(cssLight.includes('.yt-transcript-cue-copy-btn'), true, 'Light theme styles cue Copy button');

  const sampleTranscript = [
    '## Transcript',
    '[00:05] Welcome to our solid-state battery deep dive.',
    '[01:20] Dendrite suppression improves cycle life dramatically.',
    '[02:45] Commercial scaling begins next year.'
  ].join('\n');

  const { u, ctx } = loadUserscriptVmHarness({
    gmValues: {
      'trn:vid_tx_actions': {
        videoId: 'vid_tx_actions',
        title: 'Solid-State Deep Dive',
        text: sampleTranscript,
        model: 'gemini-3.5-flash-lite',
        ts: Date.now()
      }
    }
  });

  let copiedText = '';
  ctx.GM_setClipboard = (text: string) => {
    copiedText = String(text || '');
  };
  ctx.navigator.clipboard = {
    writeText: async (text: string) => {
      copiedText = String(text || '');
    }
  };
  ctx.requestAnimationFrame = (fn: any) => ctx.setTimeout(fn, 0);
  ctx.cancelAnimationFrame = (id: any) => ctx.clearTimeout(id);

  const win = u.openForVideo({
    videoId: 'vid_tx_actions',
    title: 'Solid-State Deep Dive',
    mode: 'transcript'
  });
  assert.ok(win, 'SummaryWindow opened in transcript mode');
  win.mode = 'transcript';
  win.text = sampleTranscript;

  const seekCalls: number[] = [];
  win.seekPlayer = (sec: number) => {
    seekCalls.push(sec);
  };

  const searchBar = win.buildTranscriptSearch();
  const copyBtn = searchBar.querySelector('.yt-transcript-copy-btn');
  assert.ok(copyBtn, 'Userscript transcript search bar includes .yt-transcript-copy-btn');
  copyBtn.click();
  assert.equal(copiedText, sampleTranscript, 'Copy button copies full transcript text');

  // Filtered copy mode copies only matching lines + heading
  win.transcriptSearchQuery = 'dendrite';
  win.transcriptFilterOnly = true;
  copyBtn.click();
  assert.equal(
    copiedText,
    '## Transcript\n[01:20] Dendrite suppression improves cycle life dramatically.',
    'Copy button copies filtered lines when Filter lines is active'
  );

  win.transcriptSearchQuery = '';
  win.transcriptFilterOnly = false;
  const txBody = win.buildTranscriptBody();
  const jumpBtns = txBody.querySelectorAll('.yt-transcript-cue-jump-btn');
  assert.equal(jumpBtns.length, 3, 'Each timestamped transcript cue renders a Jump button');
  jumpBtns[1].click();
  assert.deepEqual(seekCalls, [80], 'Clicking Jump on [01:20] seeks video player to 80 seconds');

  const cueCopyBtns = txBody.querySelectorAll('.yt-transcript-cue-copy-btn');
  assert.equal(cueCopyBtns.length, 3, 'Each timestamped transcript cue renders a Copy cue button');
  copiedText = '';
  cueCopyBtns[1].click();
  assert.equal(
    copiedText,
    '[01:20] Dendrite suppression improves cycle life dramatically.',
    'Clicking Copy cue copies timestamp and cue text'
  );
  assert.equal(cueCopyBtns[1].textContent, 'Copied', 'Copy cue button flips label to Copied');
  assert.equal(cueCopyBtns[1].classList.contains('copied'), true, 'Copy cue button adds copied class');

  // Verify SRT and VTT export buttons exist and trigger downloads cleanly
  const srtBtn = searchBar.querySelector('.yt-transcript-export-srt-btn');
  const vttBtn = searchBar.querySelector('.yt-transcript-export-vtt-btn');
  assert.ok(srtBtn, 'Userscript transcript search bar includes .yt-transcript-export-srt-btn');
  assert.ok(vttBtn, 'Userscript transcript search bar includes .yt-transcript-export-vtt-btn');

  const downloads: Array<{ filename: string; content: string; type: string }> = [];
  const origBlob = ctx.Blob;
  ctx.Blob = class MockBlob {
    parts: any[];
    type: string;
    constructor(parts: any[], opts: any = {}) {
      this.parts = parts;
      this.type = opts.type || '';
    }
  };
  const origCreateUrl = ctx.URL.createObjectURL;
  let lastBlob: any = null;
  ctx.URL.createObjectURL = (b: any) => {
    lastBlob = b;
    return 'blob:mock-subtitles';
  };
  ctx.URL.revokeObjectURL = () => {};
  const origCreateEl = ctx.document.createElement.bind(ctx.document);
  ctx.document.createElement = (tag: string) => {
    const el = origCreateEl(tag);
    if (tag === 'a') {
      const origClick = el.click?.bind(el);
      el.click = () => {
        downloads.push({
          filename: String(el.download || ''),
          content: String(lastBlob?.parts?.join('') || ''),
          type: String(lastBlob?.type || '')
        });
        if (origClick) origClick();
      };
    }
    return el;
  };
  try {
    srtBtn.click();
    vttBtn.click();
  } finally {
    ctx.Blob = origBlob;
    ctx.URL.createObjectURL = origCreateUrl;
    ctx.document.createElement = origCreateEl;
  }

  assert.equal(downloads.length, 2, 'Clicking SRT and VTT triggers two downloads');
  assert.ok(downloads[0].filename.endsWith('.srt'), 'SRT download uses .srt extension');
  assert.ok(downloads[0].content.includes('00:00:05,000 --> 00:01:20,000'), 'SRT cue timestamps formatted correctly');
  assert.ok(downloads[0].content.includes('00:02:45,000 --> 00:02:50,000'), 'Last SRT cue defaults to +5s duration');
  assert.ok(downloads[1].filename.endsWith('.vtt'), 'VTT download uses .vtt extension');
  assert.ok(downloads[1].content.startsWith('WEBVTT\n\n'), 'VTT file starts with WEBVTT header');
  assert.ok(downloads[1].content.includes('00:01:20.000 --> 00:02:45.000'), 'VTT cue timestamps use dot milliseconds');

  // Zero-drift parity check for subtitle helpers
  assert.equal(u.formatSrtTimestamp(3661.25), '01:01:01,250');
  assert.equal(u.formatVttTimestamp(3661.25), '01:01:01.250');
  assert.equal(u.formatTranscriptAsSrt(sampleTranscript), downloads[0].content);
  assert.equal(u.formatTranscriptAsVtt(sampleTranscript), downloads[1].content);

  // Verify Hide promos toggle hides sponsor/promo lines from view, search, Copy, SRT, and VTT
  const promoTranscript = [
    '## Transcript',
    '[00:05] Welcome to our battery efficiency test.',
    '[00:30] This video is sponsored by NordVPN — use code SAVE20 for 20% off.',
    '[01:20] Dendrite suppression improves cycle life dramatically.',
    '[02:10] Join our Patreon for early raw spreadsheets.'
  ].join('\n');
  win.text = promoTranscript;
  win.transcriptSearchQuery = '';
  win.transcriptFilterOnly = false;
  win.transcriptHideSponsors = false;
  const promoSearchBar = win.buildTranscriptSearch();
  const hidePromosBtn = promoSearchBar.querySelector('.yt-transcript-hide-sponsors-btn');
  assert.ok(hidePromosBtn, 'Userscript transcript search bar includes .yt-transcript-hide-sponsors-btn');
  assert.equal(hidePromosBtn.getAttribute('role'), 'switch');
  assert.equal(hidePromosBtn.getAttribute('aria-checked'), 'false');
  assert.ok(hidePromosBtn.querySelector('.yt-transcript-switch-track'), 'Switch includes sliding track element');
  assert.ok(hidePromosBtn.textContent?.includes('Hide promos (2)'), 'Shows detected sponsor/promo line count');

  hidePromosBtn.click();
  assert.equal(hidePromosBtn.getAttribute('aria-checked'), 'true');
  assert.equal(ctx.GM_getValue('transcript_hide_sponsors', false), true, 'Persists enabled switch state to GM storage');
  assert.ok(hidePromosBtn.textContent?.includes('Promos hidden (2)'), 'Updates button label when promos hidden');

  const promoFilteredBody = win.buildTranscriptBody();
  assert.equal(
    promoFilteredBody.querySelectorAll('.yt-transcript-cue-jump-btn').length,
    2,
    'Hiding promos removes both sponsor/promo cues from display'
  );
  const sponsorBanner = promoFilteredBody.querySelector('.yt-transcript-sponsor-banner');
  assert.ok(sponsorBanner, 'Shows hidden sponsor/promo banner when lines are hidden');
  const showAllBtn = sponsorBanner.querySelector('.yt-transcript-sponsor-show-btn');
  assert.ok(showAllBtn, 'Banner includes Show all button');

  // Copy excludes sponsor/promo lines when Hide promos is active
  const promoCopyBtn = promoSearchBar.querySelector('.yt-transcript-copy-btn');
  promoCopyBtn.click();
  assert.ok(!copiedText.includes('NordVPN'), 'Copied transcript omits NordVPN sponsor line');
  assert.ok(!copiedText.includes('Patreon'), 'Copied transcript omits Patreon promo line');
  assert.ok(copiedText.includes('Dendrite suppression'), 'Copied transcript preserves content lines');

  // Clicking Show all in banner turns switch off, persists false, and restores full transcript
  showAllBtn.click();
  assert.equal(hidePromosBtn.getAttribute('aria-checked'), 'false');
  assert.equal(ctx.GM_getValue('transcript_hide_sponsors', true), false, 'Persists disabled switch state on Show all');
  const promoRestoredBody = win.buildTranscriptBody();
  assert.equal(
    promoRestoredBody.querySelectorAll('.yt-transcript-cue-jump-btn').length,
    4,
    'Clicking Show all restores all 4 timestamped cues'
  );
  assert.equal(
    promoRestoredBody.querySelector('.yt-transcript-sponsor-banner'),
    null,
    'Sponsor banner disappears once switch is off'
  );

  // Verify word count & reading time stats badge updates dynamically and matches helper parity
  const statsBadge = promoSearchBar.querySelector('.yt-transcript-stats-badge');
  assert.ok(statsBadge, 'Userscript transcript search bar includes .yt-transcript-stats-badge');
  const fullStats = computeTranscriptStats(promoTranscript);
  assert.equal(statsBadge.textContent, fullStats.label, 'Stats badge displays full transcript word count and read time');
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.computeTranscriptStats(promoTranscript))),
    fullStats,
    'Userscript computeTranscriptStats matches simulator helper exactly'
  );
  hidePromosBtn.click();
  win.buildTranscriptBody();
  const filteredPromoStats = computeTranscriptStats(
    [
      '## Transcript',
      '[00:05] Welcome to our battery efficiency test.',
      '[01:20] Dendrite suppression improves cycle life dramatically.'
    ].join('\n')
  );
  assert.equal(
    statsBadge.textContent,
    filteredPromoStats.label,
    'Stats badge updates when Hide promos removes sponsor/promo lines'
  );
  assert.equal(u.computeTranscriptStats('').label, '0 words');
  assert.equal(computeTranscriptStats('word '.repeat(420)).label, '420 words · 2 min read');
  assert.equal(u.computeTranscriptStats('word '.repeat(420)).label, '420 words · 2 min read');

  // Persisted switch state is restored automatically in a freshly opened window instance
  assert.equal(ctx.GM_getValue('transcript_hide_sponsors', false), true, 'Switch remains persisted as enabled');
  const win2 = u.openForVideo({
    videoId: 'vid_tx_actions_persisted',
    title: 'Solid-State Followup',
    mode: 'transcript'
  });
  win2.mode = 'transcript';
  win2.text = promoTranscript;
  win2.transcriptHideSponsors = undefined;
  const searchBar2 = win2.buildTranscriptSearch();
  const hideBtn2 = searchBar2.querySelector('.yt-transcript-hide-sponsors-btn');
  assert.equal(hideBtn2.getAttribute('role'), 'switch');
  assert.equal(hideBtn2.getAttribute('aria-checked'), 'true', 'Fresh window restores persisted switch state');
  hideBtn2.click();
  assert.equal(ctx.GM_getValue('transcript_hide_sponsors', true), false, 'Disabling on fresh window persists false');

  // Verify Jump-to-timecode parser and Transcript tab UI
  assert.equal(parseJumpTimecodeInput('1:20'), 80);
  assert.equal(parseJumpTimecodeInput('[04:30]'), 270);
  assert.equal(parseJumpTimecodeInput('1:02:03'), 3723);
  assert.equal(parseJumpTimecodeInput('90'), 90);
  assert.equal(parseJumpTimecodeInput('90s'), 90);
  assert.equal(parseJumpTimecodeInput('1:99'), null);
  assert.equal(parseJumpTimecodeInput('abc'), null);
  assert.equal(parseJumpTimecodeInput(''), null);

  const jumpForm = promoSearchBar.querySelector('.yt-transcript-jump-form');
  const jumpInput = promoSearchBar.querySelector('.yt-transcript-jump-input');
  assert.ok(jumpForm && jumpInput, 'Userscript transcript toolbar renders jump-to-timecode form & input');
  const jumpSeeks: number[] = [];
  win.seekPlayer = (sec: number) => jumpSeeks.push(sec);
  win.transcriptHideSponsors = false;
  win.buildTranscriptBody();
  jumpInput.value = '1:25';
  jumpForm.dispatchEvent(new ctx.Event('submit', { cancelable: true }));
  assert.deepEqual(jumpSeeks, [85], 'Submitting 1:25 seeks video player to 85s');
  const flashedCue = win.transcriptCues.find((c: any) => c.startSec === 80);
  assert.ok(flashedCue?.lineEl?.classList?.contains('yt-transcript-jump-flash'), 'Closest prior cue [01:20] flashes on jump');
});
