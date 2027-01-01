import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  filterKeyboardShortcutGroups,
  groupKeyboardShortcutsByScope
} from '../helpers/command-palette';
import { loadUserscriptVmHarness } from './vm-harness';

test('summary window keyboard shortcuts popover works in userscript VM and all cycle splits stay under 450 lines', () => {
  const { u, ctx } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=vid_shortcuts_popover'
  });
  const win = u.openForVideo({
    videoId: 'vid_shortcuts_popover',
    title: 'Shortcuts Popover Test',
    mode: 'summary'
  });
  assert.ok(win);

  const btn = win.windowBox.querySelector('[data-testid="win-shortcuts-btn"]');
  assert.ok(btn, 'Expected header shortcuts button in userscript summary window');
  assert.equal(btn.getAttribute('aria-expanded'), 'false');

  let btnFocused = 0;
  btn.focus = () => { btnFocused += 1; };

  btn.dispatchEvent(new ctx.Event('click'));
  const popover = win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]');
  assert.ok(popover, 'Clicking header button opens shortcuts popover');
  assert.equal(btn.getAttribute('aria-expanded'), 'true');
  assert.equal(popover.getAttribute('role'), 'dialog');
  assert.ok((popover.textContent || '').includes('Transcript View'));
  assert.ok((popover.textContent || '').includes('Resize transcript font'));

  // Escape closes popover and restores focus
  ctx.document.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]'), null);
  assert.equal(btn.getAttribute('aria-expanded'), 'false');
  assert.ok(btnFocused >= 1, 'Escape restores focus to shortcuts button');

  // Reopen and close via outside mousedown
  btn.dispatchEvent(new ctx.Event('click'));
  assert.ok(win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]'));
  const outsideEl = ctx.document.createElement('div');
  const outsideEv = new ctx.Event('mousedown');
  outsideEv.target = outsideEl;
  ctx.document.dispatchEvent(outsideEv);
  assert.equal(win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]'), null);
  assert.equal(btn.getAttribute('aria-expanded'), 'false');

  // Verify simulator contract and <450-line limits across this cycle's splits
  const root = process.cwd();
  const read = (p: string) => fs.readFileSync(path.join(root, p), 'utf8');
  const countLines = (p: string) => read(p).split('\n').length;

  const simPopSrc = read('src/components/summary-window/SummaryHeaderShortcutsPopover.tsx');
  assert.ok(simPopSrc.includes('data-testid="win-shortcuts-btn"'));
  assert.ok(simPopSrc.includes('data-testid="win-shortcuts-popover"'));
  assert.ok(simPopSrc.includes('Transcript View'));

  const splitTargets = [
    'userscript/src/05g1-transcript-fetch-routes.js',
    'userscript/src/05g1b-transcript-route-b-and-loader.js',
    'userscript/src/10b2a-styles-composer-and-settings.js',
    'userscript/src/10b2a2-styles-settings-and-accent.js',
    'userscript/src/10b2b-styles-dialogs-and-history.js',
    'userscript/src/10b2b2-styles-history-cards-and-footer.js',
    'src/utils/helpers/media-playback.ts',
    'src/utils/helpers/media-playback/exclusive-and-tts.ts',
    'src/utils/helpers/media-playback/shortcuts-and-progress.ts',
    'src/utils/chat-bookmarks.ts',
    'src/utils/chat-bookmarks/collect-and-export.ts',
    'src/utils/chat-bookmarks/import-and-merge.ts',
    'src/hooks/useSimFollowUpAndTranslate.ts',
    'src/hooks/sim-followup/follow-up-runner.ts',
    'src/components/TitleComparisonModal.tsx',
    'src/components/title-comparison/TitleComparisonTraceBar.tsx',
    'src/components/title-comparison/TitleComparisonDiffView.tsx',
    'src/components/feed-simulator/FeedControlsToolbar.tsx',
    'src/components/feed-simulator/FeedSearchFilterBar.tsx',
    'src/utils/chat-drawer.test.ts',
    'src/utils/chat-drawer-advanced.test.ts'
  ];
  for (const rel of splitTargets) {
    const lines = countLines(rel);
    assert.ok(lines < 450, `Expected ${rel} to be < 450 lines, got ${lines}`);
  }
});

test('shortcuts search filter works across helper, userscript popover, userscript dialog, and simulator contracts', () => {
  const groups = [
    { scope: 'Transcript View', items: [{ action: 'Resize transcript font', keys: ['-', '+', '0'] }] },
    ...groupKeyboardShortcutsByScope(DEFAULT_KEYBOARD_SHORTCUTS, 'simulator')
  ];
  assert.equal(filterKeyboardShortcutGroups(groups, '').length, groups.length);
  assert.equal(filterKeyboardShortcutGroups(groups, '   ').length, groups.length);
  const byMulti = filterKeyboardShortcutGroups(groups, 'transcript font');
  assert.equal(byMulti.length, 1);
  assert.equal(byMulti[0].items[0].action, 'Resize transcript font');
  const byKey = filterKeyboardShortcutGroups(groups, 'ctrl');
  assert.ok(byKey.some((g) => g.items.some((i) => i.keys.some((k) => k.toLowerCase().includes('ctrl')))));
  assert.equal(filterKeyboardShortcutGroups(groups, 'zzzz-no-match').length, 0);

  const { u, ctx } = loadUserscriptVmHarness({ locationHref: 'https://www.youtube.com/watch?v=vid_sc_search' });
  const win = u.openForVideo({ videoId: 'vid_sc_search', title: 'Search Shortcuts', mode: 'summary' });
  const popBtn = win.windowBox.querySelector('[data-testid="win-shortcuts-btn"]');
  popBtn.dispatchEvent(new ctx.Event('click'));
  const pop = win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]');
  const popInput = pop.querySelector('[data-testid="win-shortcuts-search"]');
  const popClear = pop.querySelector('[data-testid="win-shortcuts-search-clear"]');
  assert.ok(popInput && popClear);
  popInput.value = 'font';
  popInput.dispatchEvent(new ctx.Event('input'));
  assert.ok((pop.textContent || '').includes('Transcript View'));
  assert.equal((pop.textContent || '').includes('Podcast Studio'), false);
  assert.equal(popClear.style.display, 'inline-flex');
  popInput.value = 'zzzzzz';
  popInput.dispatchEvent(new ctx.Event('input'));
  assert.ok(pop.querySelector('[data-testid="win-shortcuts-empty"]'));
  // First Escape clears filter and keeps popover open; second closes popover
  ctx.document.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.ok(win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]'));
  assert.equal(popInput.value, '');
  assert.ok((pop.textContent || '').includes('Podcast Studio'));
  popInput.value = 'mute';
  popInput.dispatchEvent(new ctx.Event('input'));
  popClear.dispatchEvent(new ctx.Event('click'));
  assert.equal(popInput.value, '');
  assert.equal(popClear.style.display, 'none');
  ctx.document.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(win.windowBox.querySelector('[data-testid="win-shortcuts-popover"]'), null);

  // Full Keyboard Shortcuts dialog search filter in userscript VM
  u.openKeyboardShortcutsDialog();
  const findInTree = (node: any, pred: (n: any) => boolean): any => {
    if (!node) return null;
    if (pred(node)) return node;
    for (const ch of node.children || node.childNodes || []) {
      const hit = findInTree(ch, pred);
      if (hit) return hit;
    }
    return null;
  };
  const modalRoot = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot || ctx.document.body;
  const dlg = findInTree(modalRoot, (n) => n.className === 'yt-shortcuts-dialog');
  const dlgInput = findInTree(dlg, (n) => n.getAttribute?.('data-testid') === 'shortcuts-modal-search');
  const dlgClear = findInTree(dlg, (n) => n.getAttribute?.('data-testid') === 'shortcuts-modal-search-clear');
  assert.ok(dlg && dlgInput && dlgClear, 'Expected shortcuts dialog search controls');
  dlgInput.value = 'podcast';
  dlgInput.dispatchEvent(new ctx.Event('input'));
  assert.ok((dlg.textContent || '').includes('Podcast Studio'));
  assert.equal(dlgClear.style.display, 'inline-flex');
  dlgInput.value = 'zzzzzz';
  dlgInput.dispatchEvent(new ctx.Event('input'));
  assert.ok(findInTree(dlg, (n) => n.getAttribute?.('data-testid') === 'shortcuts-modal-empty'));
  dlg.dispatchEvent(new ctx.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(dlgInput.value, '');
  assert.ok(findInTree(modalRoot, (n) => n.className === 'yt-shortcuts-dialog'), 'Escape clears filter before closing dialog');

  const root = process.cwd();
  const popSrc = fs.readFileSync(path.join(root, 'src/components/summary-window/SummaryHeaderShortcutsPopover.tsx'), 'utf8');
  const modalSrc = fs.readFileSync(path.join(root, 'src/components/KeyboardShortcutsModal.tsx'), 'utf8');
  for (const needle of ['win-shortcuts-search', 'win-shortcuts-search-clear', 'win-shortcuts-empty', 'filterKeyboardShortcutGroups']) {
    assert.ok(popSrc.includes(needle), `Popover missing ${needle}`);
  }
  for (const needle of ['shortcuts-modal-search', 'shortcuts-modal-search-clear', 'shortcuts-modal-empty', 'filterKeyboardShortcutGroups']) {
    assert.ok(modalSrc.includes(needle), `Modal missing ${needle}`);
  }
});
