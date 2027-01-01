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

test('Modular splits for 02a/02b2/03b2/04a2/05e/05g/06b/08a1b/08a2/09a2/09b2/10a3/10b1, podcast helper, and test suites stay synced and under limits', () => {
  const root = process.cwd();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'userscript/manifest.json'), 'utf8'));
  const modules: Array<{ path: string; lineCount: number }> = manifest.modules || [];
  const names = modules.map((m) => m.path);

  assert.equal(modules.length, 103, 'Userscript manifest tracks 103 modular files');
  for (const removed of [
    'userscript/src/00-config-and-state.js',
    'userscript/src/01-storage-and-retention.js',
    'userscript/src/02a-dom-icons-and-formatting.js',
    'userscript/src/02b1-chapters-and-exports.js',
    'userscript/src/02b2-pdf-speech-and-batch-export.js',
    'userscript/src/03b2-models-tts-and-followup.js',
    'userscript/src/04a2-titles-personas-and-watch.js',
    'userscript/src/05e-async-gemini-and-decisions.js',
    'userscript/src/05g-transcript-fetch-and-youtube-ask.js',
    'userscript/src/06a-markdown-factcheck-and-visuals.js',
    'userscript/src/06b-tts-images-and-producer.js',
    'userscript/src/07a1-overlay-manager-and-window-core.js',
    'userscript/src/07a2a-window-dock-bounds-and-player.js',
    'userscript/src/07b1-window-toolbar-and-tts-controls.js',
    'userscript/src/07c1-window-composer-and-options.js',
    'userscript/src/07c2a-window-followup-live-voice-and-query.js',
    'userscript/src/07d1b-window-body-factcheck-and-followup.js',
    'userscript/src/07d2-window-ratings-transcript-and-speech.js',
    'userscript/src/07e1a-window-podcast-generation.js',
    'userscript/src/07e1b-window-podcast-playback.js',
    'userscript/src/07f-window-readability-and-exports.js',
    'userscript/src/08a1b-settings-dialog-summaries-and-titles.js',
    'userscript/src/08a2-settings-dialog-media-and-keys.js',
    'userscript/src/08b1a-dock-fullscreen-and-history-shell.js',
    'userscript/src/09a2-dearrow-and-thumbnails.js',
    'userscript/src/09b1-feed-cards-and-titles.js',
    'userscript/src/09b2-feed-observers-and-css.js',
    'userscript/src/10a3-styles-toolbar-tts-and-transcript.js',
    'userscript/src/10b1-styles-controls-and-thread.js',
    'userscript/src/10c2-styles-light-theme-palette-and-shadow.js',
    'userscript/src/11b-migration-init-and-tests.js'
  ]) {
    assert.equal(names.includes(removed), false, `${removed} removed after split`);
  }

  for (const added of [
    'userscript/src/01a-storage-taxonomy-and-eviction.js',
    'userscript/src/01b-storage-reconcile-and-gm-wrappers.js',
    'userscript/src/02a1-dom-helpers-and-icons.js',
    'userscript/src/02a2-math-formatting-and-editorial.js',
    'userscript/src/02b2a-pdf-speech-and-subtitles.js',
    'userscript/src/02b2b-followup-metrics-and-batch-export.js',
    'userscript/src/03b2a-models-tts-and-voice-profiles.js',
    'userscript/src/03b2b-followup-branches-stars-and-search.js',
    'userscript/src/04a2a-titles-personas-and-watch-title.js',
    'userscript/src/04a2b-watch-revert-and-thumbnails.js',
    'userscript/src/05e1-async-abort-models-and-decisions.js',
    'userscript/src/05e2-dearrow-decisions-and-gemini-raw.js',
    'userscript/src/05g1-transcript-fetch-routes.js',
    'userscript/src/05g2-youtube-ask-provider.js',
    'userscript/src/06a1-markdown-dom-renderer.js',
    'userscript/src/06a2-factcheck-and-visual-coordinator.js',
    'userscript/src/06b1-tts-translate-and-ai-images.js',
    'userscript/src/06b2-fallback-policy-and-producer.js',
    'userscript/src/07a1a-overlay-manager-and-focus-trap.js',
    'userscript/src/07a1b-window-constructor-and-core-jobs.js',
    'userscript/src/07b1a-window-toolbar-and-options-row.js',
    'userscript/src/07b1b-window-tts-controls-and-voices.js',
    'userscript/src/07c1a-window-advanced-panel-and-selects.js',
    'userscript/src/07c1b-window-composer-and-incremental-sync.js',
    'userscript/src/07d2a-window-ratings-and-transcript-search.js',
    'userscript/src/07d2b-window-transcript-body-and-speech.js',
    'userscript/src/07f1-window-mode-and-theme-sync.js',
    'userscript/src/07f2-window-readability-view.js',
    'userscript/src/07f3-window-exports-and-render-all.js',
    'userscript/src/08a1b1-settings-dialog-summaries-and-templates.js',
    'userscript/src/08a1b2-settings-dialog-language-and-titles.js',
    'userscript/src/08a2a-settings-dialog-podcast-tts-and-history.js',
    'userscript/src/08a2b-settings-dialog-keys-and-transfer.js',
    'userscript/src/09a2a-dearrow-formatting-and-thumbnails.js',
    'userscript/src/09a2b-dearrow-dom-inspection-and-sync.js',
    'userscript/src/09b1a-feed-cards-and-rules.js',
    'userscript/src/09b1b-feed-ai-titles-and-refresh.js',
    'userscript/src/09b2a-feed-visibility-and-queue.js',
    'userscript/src/09b2b-feed-mutations-and-css.js',
    'userscript/src/10a3a-styles-toolbar-and-tts-controls.js',
    'userscript/src/10a3b-styles-toast-and-transcript.js',
    'userscript/src/10b1a-styles-controls-visuals-and-lightbox.js',
    'userscript/src/10b1b-styles-confirm-factcheck-and-thread.js',
    'userscript/src/11b1-migration-and-init.js',
    'userscript/src/11b2-test-surface-core.js',
    'userscript/src/11b3-test-surface-extended.js'
  ]) {
    assert.equal(names.includes(added), true, `${added} present in manifest.json`);
  }

  const countLines = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length;
  for (const mod of modules) {
    const actualLines = countLines(mod.path);
    assert.ok(actualLines <= 800, `${mod.path} (${actualLines} lines) stays <= 800 lines`);
  }

  // Newly split modules all stay well under 600 lines
  for (const mod of [
    'userscript/src/01a-storage-taxonomy-and-eviction.js',
    'userscript/src/01b-storage-reconcile-and-gm-wrappers.js',
    'userscript/src/02a1-dom-helpers-and-icons.js',
    'userscript/src/02a2-math-formatting-and-editorial.js',
    'userscript/src/02b2a-pdf-speech-and-subtitles.js',
    'userscript/src/02b2b-followup-metrics-and-batch-export.js',
    'userscript/src/07d2a-window-ratings-and-transcript-search.js',
    'userscript/src/07d2b-window-transcript-body-and-speech.js',
    'userscript/src/07f1-window-mode-and-theme-sync.js',
    'userscript/src/07f2-window-readability-view.js',
    'userscript/src/07f3-window-exports-and-render-all.js',
    'userscript/src/08a1b1-settings-dialog-summaries-and-templates.js',
    'userscript/src/08a1b2-settings-dialog-language-and-titles.js',
    'userscript/src/09b1a-feed-cards-and-rules.js',
    'userscript/src/09b1b-feed-ai-titles-and-refresh.js',
    'userscript/src/09b2a-feed-visibility-and-queue.js',
    'userscript/src/09b2b-feed-mutations-and-css.js',
    'userscript/src/10b1a-styles-controls-visuals-and-lightbox.js',
    'userscript/src/10b1b-styles-confirm-factcheck-and-thread.js',
    'userscript/src/11b1-migration-and-init.js',
    'userscript/src/11b2-test-surface-core.js',
    'userscript/src/11b3-test-surface-extended.js'
  ]) {
    assert.ok(countLines(mod) < 600, `${mod} stays < 600 lines`);
  }

  // Newly split 700+ userscript modules & simulator components stay well under 550 lines
  for (const removed of [
    'userscript/src/04b1-window-bounds-and-history-prefs.js',
    'userscript/src/04b2-summary-cache-and-invalidation.js',
    'userscript/src/07b2a-window-tts-core-playback.js',
    'userscript/src/08a1a-settings-dialog-shell-and-appearance.js',
    'userscript/src/10a1-styles-tokens-and-shell.js'
  ]) {
    assert.equal(names.includes(removed), false, `${removed} removed from manifest.json`);
  }
  for (const mod of [
    'userscript/src/04b1a-alt-titles-drafts-and-history-prefs.js',
    'userscript/src/04b1b-window-bounds-and-interactions.js',
    'userscript/src/04b2a-cache-index-rw-and-clear.js',
    'userscript/src/04b2b-dearrow-title-formatting-and-state.js',
    'userscript/src/07a2a1-window-dock-bounds-and-lifecycle.js',
    'userscript/src/07a2a2-window-player-seek-and-modal.js',
    'userscript/src/07b2a1-window-tts-cue-highlight-and-timers.js',
    'userscript/src/07b2a2-window-tts-start-pause-and-stop.js',
    'userscript/src/07d1b1-window-body-factcheck-and-thread-bar.js',
    'userscript/src/07d1b2-window-body-turns-and-scroll.js',
    'userscript/src/08a1a1-settings-dialog-shell-and-search.js',
    'userscript/src/08a1a2-settings-dialog-appearance-and-accent.js',
    'userscript/src/08b1a1-dock-fullscreen-and-history-tab.js',
    'userscript/src/08b1a2-history-dialog-shell-and-filters.js',
    'userscript/src/10a1a-styles-tokens-dock-and-floating-shell.js',
    'userscript/src/10a1b-styles-win-header-compact-and-ratings.js',
    'userscript/src/10c2a-styles-light-theme-palette.js',
    'userscript/src/10c2b-styles-command-palette-and-shadow.js'
  ]) {
    assert.equal(names.includes(mod), true, `${mod} present in manifest.json`);
    assert.ok(countLines(mod) < 550, `${mod} stays < 550 lines`);
  }
  for (const mod of [
    'userscript/src/00a-config-and-telemetry-redaction.js',
    'userscript/src/00b-overlay-tiers-and-runtime-caches.js',
    'userscript/src/02b1a-chapters-and-chunking.js',
    'userscript/src/02b1b-markdown-and-obsidian-export.js',
    'userscript/src/07c2a1-window-live-session-and-voice.js',
    'userscript/src/07c2a2-window-followup-query-execution.js',
    'userscript/src/07e1a1-window-podcast-hosts-and-prefetch.js',
    'userscript/src/07e1a2-window-podcast-script-and-turns.js',
    'userscript/src/07e1b1-window-podcast-audio-player.js',
    'userscript/src/07e1b2-window-podcast-waveform-and-voice.js'
  ]) {
    assert.equal(names.includes(mod), true, `${mod} present in manifest.json`);
    assert.ok(countLines(mod) < 500, `${mod} stays < 500 lines`);
  }
  for (const mod of modules) {
    assert.ok(countLines(mod.path) < 640, `${mod.path} (${countLines(mod.path)} lines) stays < 640 lines`);
  }

  // Simulator component & controller splits
  assert.ok(countLines('src/App.tsx') < 160);
  assert.ok(countLines('src/hooks/useSimController.ts') < 280);
  assert.ok(countLines('src/hooks/useSimControllerCore.ts') < 450);
  assert.ok(countLines('src/components/summary-window/SummaryContentSection.tsx') < 400);
  assert.ok(countLines('src/components/summary-window/SummaryActionAndTranslateBars.tsx') < 300);
  assert.ok(countLines('src/components/summary-window/SummaryFactCheckBox.tsx') < 220);
  assert.ok(countLines('src/components/summary-window/TranscriptTabSection.tsx') < 430);
  assert.ok(countLines('src/components/summary-window/TranscriptToolbar.tsx') < 380);
  assert.ok(countLines('src/components/summary-window/TranscriptCueRow.tsx') < 220);
  assert.ok(countLines('src/components/summary-window/transcript-prefs.ts') < 120);
  assert.ok(countLines('src/components/summary-window/SummaryWindowHeader.tsx') < 480);
  assert.ok(countLines('src/components/summary-window/SummaryHeaderMenus.tsx') < 500);
  assert.ok(countLines('src/components/OpenSummaryWindowsLayer.tsx') < 450);
  assert.ok(countLines('src/components/summary-window/open-windows-layer-types.ts') < 280);
  assert.ok(countLines('src/components/summary-window/open-windows-callbacks.ts') < 220);
  assert.ok(countLines('src/components/FloatingSummaryWindow.tsx') < 620);
  assert.ok(countLines('src/components/summary-window/SummaryImageLightbox.tsx') < 160);
  assert.ok(countLines('src/components/summary-window/resize-handles.ts') < 90);
  assert.ok(countLines('src/components/summary-window/chapter-jump.ts') < 120);
  assert.ok(countLines('src/components/HistoryDialogModal.tsx') < 560);
  assert.ok(countLines('src/components/history-dialog/HistoryFilterToolbar.tsx') < 250);
  assert.ok(countLines('src/components/history-dialog/HistoryBatchBar.tsx') < 100);
  assert.ok(countLines('src/components/HistoryDialogCard.tsx') < 250);
  assert.ok(countLines('src/components/AiChatDrawer.tsx') < 560);
  assert.ok(countLines('src/hooks/chat-drawer/useChatDrawerShortcuts.ts') < 220);
  assert.ok(countLines('src/hooks/chat-drawer/useChatDrawerNavigation.ts') < 220);
  assert.ok(countLines('src/components/PodcastStudioPanel.tsx') < 500);
  assert.ok(countLines('src/components/podcast-studio/PodcastSetupCard.tsx') < 260);
  assert.ok(countLines('src/components/podcast-studio/PodcastDialogueList.tsx') < 220);
  assert.ok(countLines('src/components/chat-drawer/ChatDrawerHeader.tsx') < 280);
  assert.ok(countLines('src/components/SettingsModal.tsx') < 630);
  assert.ok(countLines('src/components/settings/settings-modal-types.ts') < 190);
  assert.ok(countLines('src/components/settings/settings-transfer.ts') < 100);
  assert.ok(countLines('src/components/settings/settings-row-filter.ts') < 140);

  // Podcast & alt-titles helper splits
  assert.ok(countLines('src/utils/helpers/podcast.ts') < 20);
  assert.ok(countLines('src/utils/helpers/podcast/script-and-hosts.ts') < 500);
  assert.ok(countLines('src/utils/helpers/podcast/parts-and-interactions.ts') < 500);
  assert.ok(countLines('src/utils/helpers/podcast/waveforms-filter-and-export.ts') < 520);
  assert.ok(countLines('src/utils/helpers/alt-titles.ts') < 10);
  assert.ok(countLines('src/utils/helpers/alt-titles/mode-and-rules.ts') < 300);
  assert.ok(countLines('src/utils/helpers/alt-titles/transcript-synthesis.ts') < 380);
  assert.ok(countLines('src/utils/helpers/alt-titles/models-and-metadata.ts') < 350);

  assert.ok(countLines('src/utils/helpers/storage-retention.ts') < 20);
  assert.ok(countLines('src/utils/helpers/storage-retention/classification-and-sizing.ts') < 340);
  assert.ok(countLines('src/utils/helpers/storage-retention/eviction-and-compaction.ts') < 220);
  assert.ok(countLines('src/utils/helpers/storage-retention/reconcile-and-migration.ts') < 300);

  // Newly split userscript modules stay well under 620 lines
  for (const mod of [
    'userscript/src/06a1-markdown-dom-renderer.js',
    'userscript/src/06a2-factcheck-and-visual-coordinator.js',
    'userscript/src/07a1a-overlay-manager-and-focus-trap.js',
    'userscript/src/07a1b-window-constructor-and-core-jobs.js',
    'userscript/src/07b1a-window-toolbar-and-options-row.js',
    'userscript/src/07b1b-window-tts-controls-and-voices.js',
    'userscript/src/07c1a-window-advanced-panel-and-selects.js',
    'userscript/src/07c1b-window-composer-and-incremental-sync.js'
  ]) {
    assert.ok(countLines(mod) < 620, `${mod} stays < 620 lines`);
  }

  // Large test suite splits (top 5 800+ suites all < 500 lines)
  assert.ok(countLines('src/utils/userscript-helpers.test.ts') < 520);
  assert.ok(countLines('src/utils/tests/userscript-helpers-window-and-titles.test.ts') < 380);
  assert.ok(countLines('src/utils/tests/userscript-helpers-vm-parity.test.ts') < 480);
  assert.ok(countLines('src/utils/tests/history-search.test.ts') < 620);
  assert.ok(countLines('src/utils/tests/history-sort-and-nav.test.ts') < 540);
  assert.ok(countLines('src/utils/tests/transcript-actions-and-splits.test.ts') < 620);
  for (const tf of [
    'src/utils/tests/harness-release-integrity.test.ts',
    'src/utils/tests/harness-publication-and-portability.test.ts',
    'src/utils/tests/userscript-decision-coordinator.test.ts',
    'src/utils/tests/userscript-decision-coordinator-epoch.test.ts',
    'src/utils/tests/userscript-models-formatting-and-parity.test.ts',
    'src/utils/tests/userscript-models-visuals-and-followup-parity.test.ts',
    'src/utils/tests/integration-contracts-concurrency-and-storage.test.ts',
    'src/utils/tests/integration-contracts-overlay-and-storage.test.ts',
    'src/utils/tests/userscript-security-and-sinks.test.ts',
    'src/utils/tests/userscript-logging-and-harness-capability.test.ts'
  ]) {
    assert.ok(countLines(tf) < 500, `${tf} stays < 500 lines`);
  }
  for (const tf of [
    'src/utils/tests/userscript-themes-and-overview-titles.test.ts',
    'src/utils/tests/userscript-models-and-dearrow.test.ts',
    'src/utils/tests/userscript-audio-exclusivity-and-tts.test.ts',
    'src/utils/tests/userscript-audio-seek-and-progress.test.ts',
    'src/utils/tests/userscript-chapters-and-podcast.test.ts',
    'src/utils/tests/userscript-chapters-scrubber-and-podcast-export.test.ts',
    'src/utils/tests/userscript-audio-playback-and-voice.test.ts',
    'src/utils/tests/userscript-voice-input-and-exclusivity.test.ts',
    'src/utils/tests/userscript-alttitles-and-frames.test.ts',
    'src/utils/tests/userscript-alttitles-cancellation-and-limiter.test.ts',
    'src/utils/tests/userscript-storage-and-exports.test.ts',
    'src/utils/tests/userscript-backup-snap-and-batch-export.test.ts'
  ]) {
    assert.ok(countLines(tf) < 650, `${tf} stays < 650 lines`);
  }
});
