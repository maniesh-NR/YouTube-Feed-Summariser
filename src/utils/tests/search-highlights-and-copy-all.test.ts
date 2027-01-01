import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  formatAllShortcutGroupsCopyText,
  formatHistorySearchCountBadge,
  groupKeyboardShortcutsByScope
} from '../userscript-helpers';
import { buildReadabilitySectionCopyText } from '../../components/readability/readability-theme';
import { loadUserscriptVmHarness } from './vm-harness';

test('formatAllShortcutGroupsCopyText formats grouped shortcuts and matches userscript VM parity', () => {
  const groups = groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS.slice(0, 3));
  const formatted = formatAllShortcutGroupsCopyText(groups);
  assert.ok(formatted.length > 0);
  assert.ok(formatted.includes(groups[0].scope));
  assert.equal(formatAllShortcutGroupsCopyText([]), '');

  const { u } = loadUserscriptVmHarness();
  assert.equal(typeof u.formatAllShortcutGroupsCopyText, 'function');
  assert.equal(u.formatAllShortcutGroupsCopyText(groups), formatted);
  assert.equal(u.formatAllShortcutGroupsCopyText([]), '');
});

test('formatHistorySearchCountBadge matches Simulator and userscript VM parity', () => {
  assert.equal(formatHistorySearchCountBadge({ isFiltering: false, filteredCount: 6, totalCount: 6 }), '6 saved');
  assert.equal(formatHistorySearchCountBadge({ isFiltering: true, filteredCount: 2, totalCount: 6 }), '2 of 6');
  assert.equal(formatHistorySearchCountBadge({ isFiltering: true, filteredCount: 0, totalCount: 6 }), '0 matches');

  const { u } = loadUserscriptVmHarness();
  assert.equal(typeof u.formatHistorySearchCountBadge, 'function');
  assert.equal(u.formatHistorySearchCountBadge({ isFiltering: false, filteredCount: 6, totalCount: 6 }), '6 saved');
  assert.equal(u.formatHistorySearchCountBadge({ isFiltering: true, filteredCount: 2, totalCount: 6 }), '2 of 6');
  assert.equal(u.formatHistorySearchCountBadge({ isFiltering: true, filteredCount: 0, totalCount: 6 }), '0 matches');
});

test('Copy All button, search highlights, counter badges, and Esc clear shortcuts maintain parity without innerHTML', () => {
  const root = process.cwd();
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

  const popoverSrc = read('src/components/summary-window/SummaryHeaderShortcutsPopover.tsx');
  const modalSrc = read('src/components/KeyboardShortcutsModal.tsx');
  const cmdSrc = read('src/components/CommandPaletteModal.tsx');
  const histCardSrc = read('src/components/HistoryDialogCard.tsx');
  const histToolbarSrc = read('src/components/history-dialog/HistoryFilterToolbar.tsx');
  const histModalSrc = read('src/components/HistoryDialogModal.tsx');
  const settingsModalSrc = read('src/components/SettingsModal.tsx');
  const settingsFilterSrc = read('src/components/settings/settings-row-filter.ts');
  const txRowSrc = read('src/components/summary-window/TranscriptCueRow.tsx');
  const txSectionSrc = read('src/components/summary-window/TranscriptTabSection.tsx');
  const txToolbarSrc = read('src/components/summary-window/TranscriptToolbar.tsx');

  const usShortcutsSrc = read('userscript/src/08c2-keyboard-shortcuts-dialog.js');
  const usCmdSrc =
    read('userscript/src/08c1-command-palette-modal.js') +
    '\n' +
    read('userscript/src/08c1b-command-palette-dialog.js');
  const usHistToolbarSrc = read('userscript/src/08b1a1-dock-fullscreen-and-history-tab.js');
  const usHistCardSrc =
    read('userscript/src/08b1b-history-dialog-list-and-cards.js') +
    '\n' +
    read('userscript/src/08b1b2-history-dialog-renderer.js');
  const usSettingsSrc = read('userscript/src/08a1a1-settings-dialog-shell-and-search.js');
  const usTxSearchBarSrc = read('userscript/src/07d2a1-window-ratings-and-transcript-search-bar.js');
  const usTxBodySrc = read('userscript/src/07d2b-window-transcript-body-and-speech.js');
  const usTxMarkSrc = read('userscript/src/07d2b2-window-transcript-search-and-speech.js');
  const usEscSrc = read('userscript/src/11a1-keyboard-and-escape-events.js');
  const usCssSrc = read('userscript/src/10c2b-styles-command-palette-and-shadow.js');

  assert.match(popoverSrc, /shortcuts-copy-all-btn/);
  assert.match(modalSrc, /shortcuts-copy-all-btn/);
  assert.match(usShortcutsSrc, /shortcuts-copy-all-btn/);
  assert.match(usCssSrc, /\.yt-shortcuts-copy-all-btn/);

  assert.match(cmdSrc, /cmd-palette-highlight/);
  assert.match(usCmdSrc, /cmd-palette-highlight/);
  assert.match(usCmdSrc, /yt-cmd-palette-mark/);

  assert.match(histCardSrc, /history-search-highlight/);
  assert.match(histModalSrc, /searchQuery=\{props\.historySearch\}/);
  assert.match(usHistCardSrc, /history-search-highlight/);
  assert.match(usHistCardSrc, /yt-history-mark/);

  assert.match(settingsFilterSrc, /settings-search-highlight/);
  assert.match(usSettingsSrc, /settings-search-highlight/);
  assert.match(usSettingsSrc, /yt-settings-mark/);

  // Transcript token highlighting
  assert.match(txRowSrc, /splitTextByHighlightTokens/);
  assert.match(txRowSrc, /transcript-search-highlight/);
  assert.match(txSectionSrc, /splitTextByHighlightTokens/);
  assert.match(usTxBodySrc, /splitTextByHighlightTokens/);
  assert.match(usTxMarkSrc, /splitTextByHighlightTokens/);
  assert.match(usTxMarkSrc, /transcript-search-highlight/);

  // Match counter badges in History and Settings search
  assert.match(histToolbarSrc, /data-testid="history-search-count"/);
  assert.match(usHistToolbarSrc, /history-search-count/);
  assert.match(usHistCardSrc, /formatHistorySearchCountBadge/);
  assert.match(settingsModalSrc, /data-testid="settings-search-count"/);
  assert.match(usSettingsSrc, /settings-search-count/);

  // Clear-search Escape keyboard shortcuts across overlays & transcript search
  for (const src of [popoverSrc, modalSrc, cmdSrc, histToolbarSrc, settingsModalSrc, txToolbarSrc]) {
    assert.match(src, /aria-keyshortcuts="Escape"/);
    assert.match(src, /title="Clear search \(Esc\)"/);
  }
  assert.match(cmdSrc, /data-testid="command-palette-search-clear-btn"/);
  assert.match(histToolbarSrc, /data-testid="history-search-clear-btn"/);
  assert.match(txToolbarSrc, /data-testid="transcript-search-clear-btn"/);
  assert.match(usCmdSrc, /command-palette-search-clear-btn/);
  assert.match(usHistToolbarSrc, /history-search-clear-btn/);
  assert.match(usSettingsSrc, /settings-search-clear-btn/);
  assert.match(usTxSearchBarSrc, /transcript-search-clear-btn/);
  assert.match(usEscSrc, /_ytaisClearSearch/);

  for (const src of [
    popoverSrc,
    modalSrc,
    cmdSrc,
    histCardSrc,
    settingsFilterSrc,
    txRowSrc,
    usShortcutsSrc,
    usCmdSrc,
    usHistCardSrc,
    usSettingsSrc,
    usTxMarkSrc
  ]) {
    assert.doesNotMatch(src, /\.innerHTML\s*=/);
  }
  assert.ok(usCssSrc.split('\n').length < 450, '10c2b stays strictly under 450 lines');
});

test('Userscript VM renders highlights, match counters, and Esc clears non-empty searches before closing', () => {
  const { u, ctx, makeStub } = loadUserscriptVmHarness({
    gmValues: {
      'sum:hl_vid_1': {
        videoId: 'hl_vid_1',
        title: 'Quantum Error Correction Guide',
        text: 'Surface codes stabilize logical qubits.',
        mode: 'summary',
        ts: 2000
      },
      'sum:hl_vid_2': {
        videoId: 'hl_vid_2',
        title: 'RISC-V Server Architecture',
        text: 'Vector units accelerate sparse math.',
        mode: 'summary',
        ts: 1500
      }
    }
  });

  // 1. Copy All + Escape clear in Keyboard Shortcuts dialog
  u.openKeyboardShortcutsDialog();
  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  assert.ok(shadow);
  const copyAllBtn = shadow.querySelector('[data-testid="shortcuts-copy-all-btn"]');
  assert.ok(copyAllBtn, 'Copy All button rendered in Keyboard Shortcuts dialog');
  const scInput = shadow.querySelector('.yt-shortcuts-search-input');
  assert.ok(scInput);
  scInput.value = 'Space';
  scInput.dispatchEvent({ type: 'input', target: scInput });
  assert.equal(typeof scInput._ytaisClearSearch, 'function');
  scInput._ytaisClearSearch();
  assert.equal(scInput.value, '');

  // 2. Command Palette highlights & clear button
  u.openCommandPaletteDialog();
  const cmdInput = shadow.querySelector('.yt-cmd-palette-input');
  const cmdClearBtn = shadow.querySelector('[data-testid="command-palette-search-clear-btn"]');
  assert.ok(cmdInput && cmdClearBtn);
  cmdInput.value = 'settings';
  cmdInput.dispatchEvent({ type: 'input', target: cmdInput });
  assert.ok(shadow.querySelectorAll('[data-testid="cmd-palette-highlight"]').length > 0);
  cmdClearBtn.dispatchEvent({ type: 'click', stopPropagation: () => {} });
  assert.equal(cmdInput.value, '');

  // 3. History search highlights & match counter badge
  u.openHistoryDialog();
  const histInput = shadow.querySelector('.yt-history-search-input');
  const histCount = shadow.querySelector('[data-testid="history-search-count"]');
  assert.ok(histInput && histCount);
  assert.equal(histCount.textContent, '2 saved');
  histInput.value = 'Quantum';
  histInput.dispatchEvent({ type: 'input', target: histInput });
  assert.ok(shadow.querySelectorAll('[data-testid="history-search-highlight"]').length > 0);
  assert.equal(histCount.textContent, '1 of 2');
  histInput._ytaisClearSearch?.();
  assert.equal(histInput.value, '');
  assert.equal(histCount.textContent, '2 saved');

  // 4. Settings search highlights & match counter badge
  u.openSettingsDialog();
  const setInput = shadow.querySelector('[data-testid="settings-search-input"]');
  const setCount = shadow.querySelector('[data-testid="settings-search-count"]');
  assert.ok(setInput && setCount);
  setInput.value = 'theme';
  setInput.dispatchEvent({ type: 'input', target: setInput });
  assert.ok(shadow.querySelectorAll('[data-testid="settings-search-highlight"]').length > 0);
  assert.match(setCount.textContent, /match/);

  setInput.value = '';
  setInput.dispatchEvent({ type: 'input', target: setInput });
  assert.equal(shadow.querySelectorAll('[data-testid="settings-search-highlight"]').length, 0);

  // 5. Transcript multi-token highlights in SummaryWindow
  const txWin = new u.SummaryWindow('hl_tx_vid', 'Transcript Highlight Test');
  txWin.status = 'done';
  txWin.mode = 'transcript';
  txWin.text = '[00:00] Quantum error correction uses logical qubits.\n[00:15] Unrelated audio segment.';
  txWin.transcriptSearchQuery = 'quantum qubits';
  txWin.transcriptFilterOnly = true;
  txWin.bodyEl = makeStub('div');
  txWin.renderBody();
  const txMarks = txWin.bodyEl.querySelectorAll('[data-testid="transcript-search-highlight"]');
  assert.equal(txMarks.length, 2, 'Highlights both tokens in matching transcript cue line');
  assert.deepEqual(txMarks.map((m: any) => m.textContent), ['Quantum', 'qubits']);
  txWin.close();
});

test('Podcast & Chat Escape-clear hints, Follow-up match counter chip, and Readability section copy button keep parity & VM behavior', () => {
  const root = process.cwd();
  const read = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8');

  // 1. Static parity across Simulator & Userscript
  const podFilterSrc = read('src/components/podcast-studio/PodcastFilterBar.tsx');
  const podListSrc = read('src/components/podcast-studio/PodcastDialogueList.tsx');
  const chatThreadBarSrc = read('src/components/chat-drawer/ChatThreadBar.tsx');
  const chatMsgSearchSrc = read('src/components/chat-drawer/ChatMessageSearchBar.tsx');
  const fuBarSrc = read('src/components/summary-window/FollowUpThreadSearchBar.tsx');
  const fuSecSrc = read('src/components/summary-window/FollowUpThreadSection.tsx');
  const readabilityModalSrc = read('src/components/ReadabilityModal.tsx');

  const usPodFilterSrc =
    read('userscript/src/07e2b-window-podcast-waveform-and-search.js') +
    '\n' +
    read('userscript/src/07e2c-window-podcast-search-controls.js');
  const usPodCardsSrc = read('userscript/src/07e1a2b-window-podcast-cards-and-export.js');
  const usFuBarSrc = read('userscript/src/07d1b1-window-body-factcheck-and-thread-bar.js');
  const usFuMarkSrc = read('userscript/src/07d2b2-window-transcript-search-and-speech.js');
  const usReadBodySrc = read('userscript/src/07f2b-window-readability-content.js');
  const usReadCssSrc = read('userscript/src/10c1b-styles-exports-and-popovers.js');

  assert.match(podFilterSrc, /data-testid="podcast-search-clear-btn"/);
  assert.match(podFilterSrc, /aria-keyshortcuts="Escape"/);
  assert.match(podListSrc, /data-testid="podcast-search-highlight"/);
  assert.match(usPodFilterSrc, /podcast-search-clear-btn/);
  assert.match(usPodFilterSrc, /_ytaisClearSearch/);
  assert.match(usPodCardsSrc, /podcast-search-highlight/);

  assert.match(chatThreadBarSrc, /chat-thread-search-clear-btn/);
  assert.match(chatThreadBarSrc, /aria-keyshortcuts="Escape"/);
  assert.match(chatMsgSearchSrc, /chat-msg-search-clear-btn/);
  assert.match(chatMsgSearchSrc, /aria-keyshortcuts="Escape"/);

  assert.match(fuBarSrc, /data-testid="followup-search-count"/);
  assert.match(fuBarSrc, /data-testid="followup-search-highlight"/);
  assert.match(fuSecSrc, /FollowUpThreadSearchBar/);
  assert.match(usFuBarSrc, /followup-search-count/);
  assert.match(usFuMarkSrc, /followup-search-highlight/);

  assert.match(readabilityModalSrc, /data-testid="readability-copy-section-btn"/);
  assert.match(usReadBodySrc, /readability-copy-section-btn/);
  assert.match(usReadCssSrc, /\.yt-readability-copy-section-btn/);
  for (const s of [podFilterSrc, fuBarSrc, readabilityModalSrc, usPodFilterSrc, usFuBarSrc, usFuMarkSrc, usReadBodySrc]) {
    assert.doesNotMatch(s, /\.innerHTML\s*=/);
  }

  // 2. Helper & VM parity for buildReadabilitySectionCopyText
  const sampleBlocks = [
    { type: 'heading', text: 'Overview' },
    { type: 'p', text: 'Intro paragraph.' },
    { type: 'bullet', text: 'First point' },
    { type: 'bullet', text: 'Second point' },
    { type: 'frame', ts: '01:05', text: 'Architecture slide' },
    { type: 'heading', text: 'Next Section' },
    { type: 'p', text: 'Should not leak into Overview copy.' }
  ];
  const expectedCopy = buildReadabilitySectionCopyText(sampleBlocks, 0);
  assert.equal(
    expectedCopy,
    '## Overview\n\nIntro paragraph.\n\n- First point\n- Second point\n\n[Frame 01:05] Architecture slide'
  );
  assert.equal(buildReadabilitySectionCopyText(sampleBlocks, 1), '');

  let copiedClipboard = '';
  const { u, ctx, makeStub } = loadUserscriptVmHarness();
  ctx.GM_setClipboard = (txt: string) => {
    copiedClipboard = String(txt || '');
  };
  assert.equal(u.buildReadabilitySectionCopyText(sampleBlocks, 0), expectedCopy);

  // 3. Follow-up active match counter chip & highlights in SummaryWindow VM
  const fuWin = new u.SummaryWindow('fu_chip_vid', 'Follow-Up Chip Test');
  fuWin.status = 'done';
  fuWin.mode = 'summary';
  fuWin.text = '## Overview\nBattery chemistry details.';
  fuWin.turns = [
    { q: 'How dense is sodium electrolyte?', a: 'Sodium electrolytes cut cost.' },
    { q: 'What about cycle stability?', a: 'Stable over 3,000 cycles.' }
  ];
  fuWin.threadSearchQuery = 'sodium';
  fuWin.bodyEl = makeStub('div');
  fuWin.renderBody();

  const chip = fuWin.bodyEl.querySelector('[data-testid="followup-search-count"]');
  const fuMarks = fuWin.bodyEl.querySelectorAll('[data-testid="followup-search-highlight"]');
  assert.ok(chip && (chip.className || '').includes('active'));
  assert.equal(chip.textContent, '1 of 2');
  assert.equal(fuMarks.length, 2);

  const nextBtn = fuWin.bodyEl.querySelector('[data-testid="followup-search-next-btn"]');
  nextBtn.dispatchEvent({ type: 'click', stopPropagation: () => {} });
  assert.equal(fuWin.bodyEl.querySelector('[data-testid="followup-search-count"]').textContent, '2 of 2');

  const fuSearchInput = fuWin.bodyEl.querySelector('[data-testid="followup-search-input"]');
  fuSearchInput._ytaisClearSearch?.();
  assert.equal(fuWin.threadSearchQuery, '');
  fuWin.close();

  // 4. Readability copy-section buttons in SummaryWindow VM
  const rdWin = new u.SummaryWindow('rd_copy_vid', 'Readability Copy Test');
  rdWin.status = 'done';
  rdWin.mode = 'summary';
  rdWin.readabilityMode = true;
  rdWin.text = '## Core Findings\nSodium ions diffuse quickly.\n- 3000 cycles verified\n\n## Conclusion\nReady for pilot lines.';
  rdWin.bodyEl = makeStub('div');
  rdWin.renderBody();

  const copyBtns = rdWin.bodyEl.querySelectorAll('[data-testid="readability-copy-section-btn"]');
  assert.equal(copyBtns.length, 2);
  copyBtns[0].dispatchEvent({ type: 'click', stopPropagation: () => {} });
  assert.ok(copiedClipboard.includes('## Core Findings'));
  assert.ok(copiedClipboard.includes('Sodium ions diffuse quickly.'));
  assert.equal(copiedClipboard.includes('## Conclusion'), false);
  rdWin.close();
});
