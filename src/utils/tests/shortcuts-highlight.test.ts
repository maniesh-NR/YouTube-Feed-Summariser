import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { formatShortcutCopyText, splitTextByHighlightTokens } from '../helpers/command-palette';
import { loadUserscriptVmHarness } from './vm-harness';

function collectAllNodes(root: any, pred: (n: any) => boolean): any[] {
  const hits: any[] = [];
  const visit = (node: any) => {
    if (!node) return;
    if (pred(node)) hits.push(node);
    const kids = node.children || node.childNodes || [];
    for (const ch of kids) visit(ch);
  };
  visit(root);
  return hits;
}

test('splitTextByHighlightTokens handles empty, multi-token, overlapping, and unmatched queries', () => {
  assert.deepEqual(splitTextByHighlightTokens('', 'font'), []);
  assert.deepEqual(splitTextByHighlightTokens('Resize transcript font', ''), [
    { text: 'Resize transcript font', match: false }
  ]);
  assert.deepEqual(splitTextByHighlightTokens('Resize transcript font', '   '), [
    { text: 'Resize transcript font', match: false }
  ]);
  assert.deepEqual(splitTextByHighlightTokens('Resize transcript font', 'zzzz'), [
    { text: 'Resize transcript font', match: false }
  ]);

  assert.deepEqual(splitTextByHighlightTokens('Resize transcript font', 'TRANS font'), [
    { text: 'Resize ', match: false },
    { text: 'trans', match: true },
    { text: 'cript ', match: false },
    { text: 'font', match: true }
  ]);

  // Overlapping and adjacent token ranges merge cleanly without duplication
  assert.deepEqual(splitTextByHighlightTokens('Transcript View', 'trans script'), [
    { text: 'Transcript', match: true },
    { text: ' View', match: false }
  ]);
  assert.deepEqual(splitTextByHighlightTokens('Toggle TTS volume', 'tt ts'), [
    { text: 'Toggle ', match: false },
    { text: 'TTS', match: true },
    { text: ' volume', match: false }
  ]);

  // Duplicate tokens do not corrupt segmentation
  assert.deepEqual(splitTextByHighlightTokens('Ctrl / K', 'k k'), [
    { text: 'Ctrl / ', match: false },
    { text: 'K', match: true }
  ]);
});

test('shortcuts search highlighting renders safe <mark> nodes in userscript popover and dialog and clears cleanly', () => {
  const { u, ctx } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_sc_highlight'
  });
  const win = u.openForVideo({
    videoId: 'vid_sc_highlight',
    title: 'Highlight Shortcuts',
    mode: 'summary'
  });
  assert.ok(win);

  const isMark = (n: any) =>
    n.tagName === 'MARK' && n.getAttribute?.('data-testid') === 'shortcut-highlight';

  // Summary Window shortcuts popover
  const popBtn = win.windowBox.querySelector('[data-testid="win-shortcuts-btn"]');
  popBtn.dispatchEvent(new ctx.Event('click'));
  const pop = win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]');
  const popInput = pop.querySelector('[data-testid="win-shortcuts-search"]');
  const popClear = pop.querySelector('[data-testid="win-shortcuts-search-clear"]');

  assert.equal(collectAllNodes(pop, isMark).length, 0, 'No highlight marks when query is empty');

  popInput.value = 'font';
  popInput.dispatchEvent(new ctx.Event('input'));
  const popMarks = collectAllNodes(pop, isMark);
  assert.ok(popMarks.length >= 1, 'Expected <mark> highlight for popover query');
  assert.ok(popMarks.every((m) => String(m.textContent || '').toLowerCase() === 'font'));
  assert.ok(popMarks.every((m) => m.className === 'yt-shortcuts-mark'));

  popClear.dispatchEvent(new ctx.Event('click'));
  assert.equal(collectAllNodes(pop, isMark).length, 0, 'Clearing popover search removes highlight marks');

  ctx.document.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: 'Escape' }));

  // Full Keyboard Shortcuts dialog
  u.openKeyboardShortcutsDialog();
  const modalRoot = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot || ctx.document.body;
  const dlg = collectAllNodes(modalRoot, (n) => n.className === 'yt-shortcuts-dialog')[0];
  const dlgInput = collectAllNodes(dlg, (n) => n.getAttribute?.('data-testid') === 'shortcuts-modal-search')[0];
  const dlgClear = collectAllNodes(dlg, (n) => n.getAttribute?.('data-testid') === 'shortcuts-modal-search-clear')[0];
  assert.ok(dlg && dlgInput && dlgClear);

  assert.equal(collectAllNodes(dlg, isMark).length, 0, 'No highlight marks when dialog query is empty');

  dlgInput.value = 'podcast';
  dlgInput.dispatchEvent(new ctx.Event('input'));
  const dlgMarks = collectAllNodes(dlg, isMark);
  assert.ok(dlgMarks.length >= 2, 'Expected <mark> highlights across scope heading and action labels in dialog');
  assert.ok(dlgMarks.every((m) => String(m.textContent || '').toLowerCase() === 'podcast'));

  dlgClear.dispatchEvent(new ctx.Event('click'));
  assert.equal(collectAllNodes(dlg, isMark).length, 0, 'Clearing dialog search removes highlight marks');
});

test('simulator shortcuts popover and modal wire splitTextByHighlightTokens and safe highlight marks', () => {
  const root = process.cwd();
  const popSrc = fs.readFileSync(
    path.join(root, 'src/components/summary-window/SummaryHeaderShortcutsPopover.tsx'),
    'utf8'
  );
  const modalSrc = fs.readFileSync(
    path.join(root, 'src/components/KeyboardShortcutsModal.tsx'),
    'utf8'
  );
  const cssSrc = fs.readFileSync(
    path.join(root, 'userscript/src/10c2b-styles-command-palette-and-shadow.js'),
    'utf8'
  );

  for (const [label, src] of [
    ['SummaryHeaderShortcutsPopover.tsx', popSrc],
    ['KeyboardShortcutsModal.tsx', modalSrc]
  ] as const) {
    assert.ok(src.includes('splitTextByHighlightTokens'), `${label} uses splitTextByHighlightTokens`);
    assert.ok(src.includes('data-testid="shortcut-highlight"'), `${label} renders shortcut-highlight marks`);
    assert.ok(!src.includes('innerHTML'), `${label} avoids innerHTML`);
  }
  assert.ok(cssSrc.includes('.yt-shortcuts-mark'), 'Userscript stylesheet defines .yt-shortcuts-mark');
  assert.ok(cssSrc.includes('.yt-shortcuts-copy-btn'), 'Userscript stylesheet defines .yt-shortcuts-copy-btn');
});

test('formatShortcutCopyText formats shortcut rows cleanly and copy buttons work in userscript VM and simulator contracts', async () => {
  assert.equal(formatShortcutCopyText(null), '');
  assert.equal(formatShortcutCopyText({ action: 'Open Settings', keys: [] }), 'Open Settings');
  assert.equal(formatShortcutCopyText({ action: '', keys: ['Ctrl', 'K'] }), 'Ctrl + K');
  assert.equal(
    formatShortcutCopyText({ action: 'Open Command Palette', keys: ['Ctrl / ⌘', 'K'] }),
    'Open Command Palette (Ctrl / ⌘ + K)'
  );
  assert.equal(
    formatShortcutCopyText({ action: 'Resize transcript font', keys: ['-', '+', '0'] }),
    'Resize transcript font (- + + + 0)'
  );

  const { u, ctx } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_sc_copy'
  });
  let copied = '';
  ctx.GM_setClipboard = (text: string) => {
    copied = String(text ?? '');
  };

  const win = u.openForVideo({
    videoId: 'vid_sc_copy',
    title: 'Copy Shortcut Test',
    mode: 'summary'
  });
  const popBtn = win.windowBox.querySelector('[data-testid="win-shortcuts-btn"]');
  popBtn.dispatchEvent(new ctx.Event('click'));
  const pop = win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]');
  const popCopyBtns = collectAllNodes(
    pop,
    (n) => n.tagName === 'BUTTON' && n.getAttribute?.('data-testid') === 'shortcut-copy-btn'
  );
  assert.ok(popCopyBtns.length >= 2, 'Expected copy buttons on popover shortcut rows');
  popCopyBtns[0].dispatchEvent(new ctx.Event('click'));
  await new Promise((r) => setTimeout(r, 10));
  assert.equal(copied, 'Resize transcript font (- + + + 0)');
  assert.equal(popCopyBtns[0].getAttribute('data-copied'), 'true');
  assert.equal(popCopyBtns[0].textContent, '✓');

  copied = '';
  u.openKeyboardShortcutsDialog();
  const modalRoot = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot || ctx.document.body;
  const dlg = collectAllNodes(modalRoot, (n) => n.className === 'yt-shortcuts-dialog')[0];
  const dlgCopyBtns = collectAllNodes(
    dlg,
    (n) => n.tagName === 'BUTTON' && n.getAttribute?.('data-testid') === 'shortcut-copy-btn'
  );
  assert.ok(dlgCopyBtns.length >= 2, 'Expected copy buttons on dialog shortcut rows');
  dlgCopyBtns[0].dispatchEvent(new ctx.Event('click'));
  await new Promise((r) => setTimeout(r, 10));
  assert.ok(copied.includes('Open Command Palette'));
  assert.equal(dlgCopyBtns[0].getAttribute('data-copied'), 'true');

  const root = process.cwd();
  for (const rel of [
    'src/components/summary-window/SummaryHeaderShortcutsPopover.tsx',
    'src/components/KeyboardShortcutsModal.tsx'
  ]) {
    const src = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(src.includes('formatShortcutCopyText'), `${rel} uses formatShortcutCopyText`);
    assert.ok(src.includes('copyTextWithFallback'), `${rel} uses copyTextWithFallback`);
    assert.ok(src.includes('data-testid="shortcut-copy-btn"'), `${rel} renders shortcut-copy-btn`);
  }
});

