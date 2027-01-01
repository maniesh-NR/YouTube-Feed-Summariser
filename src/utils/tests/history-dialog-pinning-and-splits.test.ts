import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadUserscriptVmHarness } from './vm-harness';
test('Userscript openHistoryDialog supports pinning persistence, multi-select export, and confirmed bulk delete', async () => {
  const now = Date.now();
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      'sum:vid_alpha': {
        videoId: 'vid_alpha',
        title: 'Alpha Overview',
        text: 'Alpha summary text.',
        persona: 'executive',
        model: 'gemini-3.8-flash',
        ts: now
      },
      'sum:vid_beta': {
        videoId: 'vid_beta',
        title: 'Beta Deep Dive',
        text: 'Beta summary text.',
        persona: 'technical',
        model: 'gemini-3.8-flash',
        ts: now - 2000
      },
      'trn:vid_gamma': {
        videoId: 'vid_gamma',
        title: 'Gamma Transcript',
        text: '[00:10] Gamma transcript segment.',
        model: 'gemini-3.5-flash-lite',
        ts: now - 4000
      }
    }
  });
  const { u, ctx, gmStore } = vmEnv;

  let copiedPayload = '';
  ctx.GM_setClipboard = (text: string) => {
    copiedPayload = String(text || '');
  };
  ctx.navigator.clipboard = {
    writeText: async (text: string) => {
      copiedPayload = String(text || '');
    }
  };

  u.openHistoryDialog();
  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  assert.ok(shadow, 'Shadow root mounted');
  const box = shadow.querySelector('.yt-history-dialog-box');
  assert.ok(box, 'History dialog box rendered');

  // Initial card order sorted by newest timestamp first: alpha, beta, gamma
  assert.deepEqual(
    box.querySelectorAll('.yt-history-card').map((c: any) => c.getAttribute('data-history-card-id')),
    ['vid_alpha', 'vid_beta', 'vid_gamma']
  );

  // Pin oldest entry (vid_gamma) -> moves to top with .is-pinned & Pinned badge, saved in history_pinned_ids
  box.querySelector('.yt-history-pin-btn[data-history-pin-btn="vid_gamma"]').click();
  assert.deepEqual(
    box.querySelectorAll('.yt-history-card').map((c: any) => c.getAttribute('data-history-card-id')),
    ['vid_gamma', 'vid_alpha', 'vid_beta']
  );
  assert.ok(box.querySelector('.yt-history-card[data-history-card-id="vid_gamma"]').classList.contains('is-pinned'));
  assert.ok(box.querySelector('.yt-history-pinned-badge[data-history-pinned-badge="vid_gamma"]'));
  assert.deepEqual(JSON.parse(JSON.stringify(gmStore.history_pinned_ids)), ['vid_gamma']);

  // Close & reopen History dialog -> pin order persists
  box.querySelector('.yt-win-close-btn').click();
  u.openHistoryDialog();
  const reopenedBox = shadow.querySelector('.yt-history-dialog-box');
  assert.deepEqual(
    reopenedBox.querySelectorAll('.yt-history-card').map((c: any) => c.getAttribute('data-history-card-id')),
    ['vid_gamma', 'vid_alpha', 'vid_beta']
  );

  // Select All -> Deselect All, then Clear Selection
  const selectAllBtn = reopenedBox.querySelector('.yt-history-select-all-btn');
  assert.equal(selectAllBtn.textContent, 'Select All (3)');
  selectAllBtn.click();
  assert.equal(reopenedBox.querySelector('.yt-history-selected-count').textContent, '3 selected');
  assert.equal(selectAllBtn.textContent, 'Deselect All');
  reopenedBox.querySelector('.yt-history-clear-selection-btn').click();
  assert.equal(reopenedBox.querySelector('.yt-history-selected-count').textContent, '0 selected');

  // Select 2 items (vid_gamma + vid_beta) and run Copy (.md) batch export
  const cbGamma = reopenedBox.querySelector('.yt-history-select-checkbox[data-history-select="vid_gamma"]');
  cbGamma.checked = true;
  cbGamma.dispatchEvent({ type: 'change', target: cbGamma });
  const cbBeta = reopenedBox.querySelector('.yt-history-select-checkbox[data-history-select="vid_beta"]');
  cbBeta.checked = true;
  cbBeta.dispatchEvent({ type: 'change', target: cbBeta });

  assert.equal(reopenedBox.querySelector('.yt-history-selected-count').textContent, '2 selected');
  assert.equal(reopenedBox.querySelector('.yt-history-batch-md-label').textContent, 'Export Selected (2) (.md)');

  reopenedBox.querySelector('.yt-history-batch-copy-md-btn').click();
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(copiedPayload.includes('# Batch Summary Export — Selected History (2) (2)'));
  assert.ok(copiedPayload.includes('version: "2.13.0"'));
  assert.ok(copiedPayload.includes('Gamma Transcript'));
  assert.ok(copiedPayload.includes('Beta Deep Dive'));
  assert.ok(!copiedPayload.includes('Alpha Overview'));
  assert.equal(reopenedBox.querySelector('.yt-history-batch-status').textContent, 'Copied 2 (.md)');

  // Bulk delete -> Cancel keeps items, Confirm deletes only selected items & prunes history_pinned_ids
  reopenedBox.querySelector('.yt-history-bulk-delete-btn').click();
  const confirmCancelBtn = shadow.querySelector('.yt-confirm-cancel-btn');
  assert.ok(confirmCancelBtn, 'Custom Shadow confirm dialog opened on bulk delete');
  confirmCancelBtn.click();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(reopenedBox.querySelectorAll('.yt-history-card').length, 3);

  reopenedBox.querySelector('.yt-history-bulk-delete-btn').click();
  const confirmAcceptBtn = shadow.querySelector('.yt-confirm-accept-btn');
  assert.ok(confirmAcceptBtn, 'Confirm accept button available');
  confirmAcceptBtn.click();
  await new Promise((r) => setTimeout(r, 20));

  assert.deepEqual(
    reopenedBox.querySelectorAll('.yt-history-card').map((c: any) => c.getAttribute('data-history-card-id')),
    ['vid_alpha']
  );
  assert.deepEqual(JSON.parse(JSON.stringify(gmStore.history_pinned_ids)), []);
  assert.equal(Object.prototype.hasOwnProperty.call(gmStore, 'sum:vid_beta'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(gmStore, 'trn:vid_gamma'), false);
  assert.equal(Object.prototype.hasOwnProperty.call(gmStore, 'sum:vid_alpha'), true);
});

test('Userscript openHistoryDialog filters podcast mode entries, clears empty filters, and reopens into podcast mode', () => {
  const now = Date.now();
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      'sum:vid_sum_only': {
        videoId: 'vid_sum_only',
        title: 'Summary Only Video',
        text: 'Concise summary text.',
        mode: 'summary',
        persona: 'executive',
        model: 'gemini-3.8-flash',
        ts: now
      },
      'sum:vid_pod_meta': {
        videoId: 'vid_pod_meta',
        title: 'Dual Saved Podcast Summary',
        text: 'Summary plus podcast episode.',
        mode: 'podcast',
        persona: 'podcast_script',
        model: 'gemini-3.8-flash',
        ts: now - 1000
      },
      pod_index: {
        vid_pod_meta: now - 1000,
        vid_pod_solo: now - 2000
      },
      'pod:vid_pod_meta': {
        videoId: 'vid_pod_meta',
        title: 'Dual Saved Podcast Summary',
        model: 'gemini-3.8-flash',
        updatedAt: now - 1000,
        turns: [{ speaker: 'Alex', text: 'First dual turn.' }]
      },
      'pod:vid_pod_solo': {
        videoId: 'vid_pod_solo',
        title: 'Standalone Audio Podcast Episode',
        model: 'gemini-3.8-flash',
        updatedAt: now - 2000,
        turns: [
          { speaker: 'Maya', text: 'Welcome to our standalone podcast episode.' },
          { speaker: 'Leo', text: 'Today we examine solid-state electrolytes.' }
        ]
      }
    }
  });
  const { u, ctx } = vmEnv;

  u.openHistoryDialog();
  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  assert.ok(shadow, 'Shadow root mounted');
  const box = shadow.querySelector('.yt-history-dialog-box');
  assert.ok(box, 'History dialog box rendered');

  // Standalone pod:vid_pod_solo included once without duplicating vid_pod_meta
  assert.equal(box.querySelector('.yt-history-mode-btn[data-history-mode="all"]')?.textContent, 'All (3)');
  assert.equal(box.querySelector('.yt-history-mode-btn[data-history-mode="summary"]')?.textContent, 'Summary (1)');
  assert.equal(box.querySelector('.yt-history-mode-btn[data-history-mode="transcript"]')?.textContent, 'Transcript (0)');
  assert.equal(box.querySelector('.yt-history-mode-btn[data-history-mode="podcast"]')?.textContent, 'Podcast (2)');

  // Filter down to podcast entries and verify Podcast mode badge + order
  box.querySelector('.yt-history-mode-btn[data-history-mode="podcast"]').click();
  assert.equal(box.querySelectorAll('.yt-history-card').length, 2);
  const soloCard = box.querySelector('.yt-history-card[data-history-card-id="vid_pod_solo"]');
  assert.ok(soloCard, 'Standalone podcast card rendered');
  assert.equal(soloCard.querySelector('.yt-history-badge.mode')?.textContent, 'Podcast');
  assert.ok(soloCard.querySelector('.yt-history-snippet')?.textContent?.includes('Maya:'));

  // Empty filter state renders "Clear active filters" button that restores cards
  const searchInput = box.querySelector('.yt-history-search-input');
  searchInput.value = 'zz_nonexistent_token_999';
  searchInput.dispatchEvent({ type: 'input', target: searchInput });
  assert.equal(box.querySelectorAll('.yt-history-card').length, 0);
  const emptyResetBtn = box.querySelector('.yt-history-empty-reset-btn');
  assert.ok(emptyResetBtn, 'Empty filter state shows Clear active filters button');
  assert.equal(emptyResetBtn.textContent, 'Clear active filters');
  emptyResetBtn.click();
  assert.equal(box.querySelectorAll('.yt-history-card').length, 3);

  // Reopen standalone podcast entry directly into podcast mode
  ctx.requestAnimationFrame = (fn: any) => ctx.setTimeout(fn, 0);
  ctx.cancelAnimationFrame = (id: any) => ctx.clearTimeout(id);
  const reopenCard = box.querySelector('.yt-history-card[data-history-card-id="vid_pod_solo"]');
  const reopenSoloBtn = reopenCard?.querySelector('.yt-history-reopen-btn');
  assert.ok(reopenSoloBtn, 'Reopen button available on standalone podcast card');
  reopenSoloBtn.click();
  const openedSolo = u.activeWindows?.get?.('vid_pod_solo');
  assert.ok(openedSolo, 'openForVideo created active SummaryWindow for standalone podcast');
  assert.equal(openedSolo.mode, 'podcast');
});

test('Modular splits for App.tsx, userscript-helpers.ts, 07e1, and 10c remain in sync with manifest.json', () => {
  const root = process.cwd();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'userscript/manifest.json'), 'utf8'));
  const files: Array<{ path: string; lineCount: number }> = manifest.modules || [];
  const names = files.map((m) => m.path);

  assert.equal(names.includes('userscript/src/07e1a1-window-podcast-hosts-and-prefetch.js'), true);
  assert.equal(names.includes('userscript/src/07e1a2-window-podcast-script-and-turns.js'), true);
  assert.equal(names.includes('userscript/src/07e1b1-window-podcast-audio-player.js'), true);
  assert.equal(names.includes('userscript/src/07e1b2-window-podcast-waveform-and-voice.js'), true);
  assert.equal(names.includes('userscript/src/10c1-styles-readability-and-exports.js'), true);
  assert.equal(names.includes('userscript/src/10c2a-styles-light-theme-palette.js'), true);
  assert.equal(names.includes('userscript/src/10c2b-styles-command-palette-and-shadow.js'), true);
  assert.equal(names.includes('userscript/src/07e1-window-podcast-engine.js'), false);
  assert.equal(names.includes('userscript/src/07e1a-window-podcast-generation.js'), false);
  assert.equal(names.includes('userscript/src/07e1b-window-podcast-playback.js'), false);
  assert.equal(names.includes('userscript/src/10c-styles-readability-themes-and-shadow.js'), false);

  const countLines = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length;
  assert.ok(countLines('src/App.tsx') < 160, 'App.tsx slimmed via useSimController');
  assert.ok(countLines('src/hooks/useSimController.ts') < 280);
  assert.ok(countLines('src/hooks/useSimControllerCore.ts') < 450);
  assert.ok(countLines('src/utils/userscript-helpers.ts') < 100, 'userscript-helpers.ts is a slim barrel');
  assert.ok(countLines('userscript/src/07e1a1-window-podcast-hosts-and-prefetch.js') < 500);
  assert.ok(countLines('userscript/src/07e1a2-window-podcast-script-and-turns.js') < 500);
  assert.ok(countLines('userscript/src/07e1b1-window-podcast-audio-player.js') < 500);
  assert.ok(countLines('userscript/src/07e1b2-window-podcast-waveform-and-voice.js') < 500);
  assert.ok(countLines('userscript/src/10c1-styles-readability-and-exports.js') < 800);
  assert.ok(countLines('userscript/src/10c2a-styles-light-theme-palette.js') < 450);
  assert.ok(countLines('userscript/src/10c2b-styles-command-palette-and-shadow.js') < 450);
});

