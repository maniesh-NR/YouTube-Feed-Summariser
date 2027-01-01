import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  resolveHistoryKeyboardNavAction,
  stepHistorySelectionIndex
} from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';

test('History list keyboard navigation helpers and shortcut metadata maintain simulator and userscript parity', () => {
  // Empty list & wrapping math
  assert.equal(stepHistorySelectionIndex(0, 0, 1), -1);
  assert.equal(stepHistorySelectionIndex(0, -3, -1), -1);
  assert.equal(stepHistorySelectionIndex(-1, 4, 1), 0);
  assert.equal(stepHistorySelectionIndex(-1, 4, -1), 3);
  assert.equal(stepHistorySelectionIndex(99, 4, 1), 0);
  assert.equal(stepHistorySelectionIndex(0, 4, 1), 1);
  assert.equal(stepHistorySelectionIndex(3, 4, 1), 0);
  assert.equal(stepHistorySelectionIndex(0, 4, -1), 3);
  assert.equal(stepHistorySelectionIndex(2, 4, 0), 2);
  assert.equal(stepHistorySelectionIndex(9, 4, 0), 0);

  // Key event resolution rules
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'ArrowDown', targetTagName: 'INPUT', targetInputType: 'text' }),
    { action: 'move', delta: 1 }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'ArrowUp', targetTagName: 'DIV' }),
    { action: 'move', delta: -1 }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'Enter', targetTagName: 'input', targetInputType: 'text' }),
    { action: 'activate' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'Enter', targetTagName: 'BUTTON' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'Enter', targetTagName: 'A' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'Enter', targetTagName: 'INPUT', targetInputType: 'checkbox' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'ArrowDown', targetTagName: 'SELECT' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'ArrowDown', ctrlKey: true, targetTagName: 'INPUT' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'ArrowDown', metaKey: true, targetTagName: 'INPUT' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'ArrowDown', altKey: true, targetTagName: 'INPUT' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'ArrowDown', isComposing: true, targetTagName: 'INPUT' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'Enter', defaultPrevented: true, targetTagName: 'INPUT' }),
    { action: 'none' }
  );
  assert.deepEqual(
    resolveHistoryKeyboardNavAction({ key: 'ArrowDown', isGripOrResizeTarget: true, targetTagName: 'DIV' }),
    { action: 'none' }
  );

  // Command palette / keyboard shortcuts catalog parity
  const webNavShortcut = DEFAULT_KEYBOARD_SHORTCUTS.find((s) => s.id === 'history-list-nav');
  assert.ok(webNavShortcut, 'Web DEFAULT_KEYBOARD_SHORTCUTS includes history-list-nav');
  assert.equal(webNavShortcut?.scope, 'Overlays & Dialogs');
  assert.deepEqual(webNavShortcut?.keys, ['↑', '↓', 'Enter']);

  const { u } = loadUserscriptVmHarness();
  assert.equal(u.stepHistorySelectionIndex(0, 3, -1), 2);
  assert.equal(u.stepHistorySelectionIndex(2, 3, 1), 0);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveHistoryKeyboardNavAction({ key: 'ArrowDown', targetTagName: 'INPUT' }))),
    { action: 'move', delta: 1 }
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveHistoryKeyboardNavAction({ key: 'Enter', targetTagName: 'BUTTON' }))),
    { action: 'none' }
  );
  const usShortcuts = Array.from(u.DEFAULT_KEYBOARD_SHORTCUTS || []) as any[];
  const usNavShortcut = usShortcuts.find((s) => s?.id === 'history-list-nav');
  assert.ok(usNavShortcut, 'Userscript DEFAULT_KEYBOARD_SHORTCUTS includes history-list-nav');
  assert.deepEqual(Array.from(usNavShortcut.keys || []), ['↑', '↓', 'Enter']);
  assert.equal(usNavShortcut.scope, 'Overlays & Dialogs');
});

test('Userscript openHistoryDialog handles ArrowDown/ArrowUp/Enter keyboard navigation and capture routing', () => {
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      'sum:vid_k1': {
        videoId: 'vid_k1',
        title: 'First Chronological Video',
        text: 'First summary body.',
        mode: 'summary',
        ts: 1000
      },
      'sum:vid_k2': {
        videoId: 'vid_k2',
        title: 'Second Chronological Video',
        text: 'Second summary body.',
        mode: 'summary',
        ts: 2000
      },
      'sum:vid_k3': {
        videoId: 'vid_k3',
        title: 'Third Newest Video',
        text: 'Third summary body.',
        mode: 'summary',
        ts: 3000
      }
    }
  });
  const { u, ctx } = vmEnv;

  u.openHistoryDialog();
  const host = ctx.document.getElementById('yt-ai-summary-host');
  const shadow = host?.shadowRoot;
  assert.ok(shadow, 'Shadow root mounted');
  const scrim = shadow.querySelector('.yt-history-dialog-scrim');
  const box = shadow.querySelector('.yt-history-dialog-box');
  const searchInput = box?.querySelector('.yt-history-search-input');
  assert.ok(scrim && box && searchInput, 'History scrim, box, and search input rendered');
  assert.equal(typeof scrim._ytaisHandleKeydown, 'function');

  const cards = () => box.querySelectorAll('.yt-history-card');
  const activeCardId = () => {
    const act = cards().find((c: any) => c.classList.contains('is-keyboard-active'));
    return act ? act.getAttribute('data-history-card-id') : null;
  };

  // Initially highlights newest card (idx 0 = vid_k3)
  assert.equal(activeCardId(), 'vid_k3');
  assert.equal(searchInput.getAttribute('aria-activedescendant'), 'yt-us-history-card-vid_k3');
  assert.equal(searchInput.getAttribute('aria-controls'), 'yt-us-history-listbox');

  // Window capture keydown forwards ArrowDown -> idx 1 (vid_k2)
  ctx.window.__yt_test_allow_untrusted_events = true;
  let stopped = false;
  let prevented = false;
  ctx.window.dispatchEvent({
    type: 'keydown',
    key: 'ArrowDown',
    target: searchInput,
    isTrusted: true,
    composedPath: () => [searchInput, box, shadow, host, ctx.document, ctx.window],
    preventDefault: () => {
      prevented = true;
    },
    stopPropagation: () => {},
    stopImmediatePropagation: () => {
      stopped = true;
    }
  });
  assert.equal(prevented, true);
  assert.equal(stopped, true);
  assert.equal(activeCardId(), 'vid_k2');
  assert.equal(cards()[1].getAttribute('data-history-keyboard-active'), 'true');
  assert.equal(cards()[0].getAttribute('data-history-keyboard-active'), 'false');
  assert.equal(searchInput.getAttribute('aria-activedescendant'), 'yt-us-history-card-vid_k2');

  // ArrowUp twice wraps from idx 1 -> idx 0 -> idx 2 (vid_k1)
  scrim._ytaisHandleKeydown({
    key: 'ArrowUp',
    target: searchInput,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.equal(activeCardId(), 'vid_k3');
  scrim._ytaisHandleKeydown({
    key: 'ArrowUp',
    target: searchInput,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.equal(activeCardId(), 'vid_k1');
  assert.equal(searchInput.getAttribute('aria-activedescendant'), 'yt-us-history-card-vid_k1');

  // Pressing Enter on a checkbox or button inside a card must NOT trigger list activation
  const checkboxEl = cards()[0].querySelector('.yt-history-select-checkbox');
  assert.ok(checkboxEl, 'Card checkbox exists');
  assert.equal(
    scrim._ytaisHandleKeydown({
      key: 'Enter',
      target: checkboxEl,
      preventDefault: () => {},
      stopPropagation: () => {}
    }),
    false
  );
  assert.ok(shadow.querySelector('.yt-history-dialog-scrim'), 'Dialog stays open when Enter targets checkbox');

  // Pressing Enter from search input opens active card (vid_k1) and closes history dialog
  const activated = scrim._ytaisHandleKeydown({
    key: 'Enter',
    target: searchInput,
    preventDefault: () => {},
    stopPropagation: () => {}
  });
  assert.equal(activated, true);
  assert.equal(shadow.querySelector('.yt-history-dialog-scrim'), null, 'History dialog closes on Enter activation');
  const openWin = shadow.querySelector('.yt-floating-window[data-video-id="vid_k1"]') || u.activeWindows?.get?.('vid_k1');
  assert.ok(openWin, 'Floating summary window opened for highlighted entry');
});

test('Modular splits for 05b, 05d, 07b2, 10b2, and chat-drawer.ts remain in sync and within bounds', () => {
  const root = process.cwd();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'userscript/manifest.json'), 'utf8'));
  const names = (manifest.modules || []).map((m: { path: string }) => m.path);

  assert.equal(names.includes('userscript/src/05b1-transcript-extract-and-title-heuristics.js'), true);
  assert.equal(names.includes('userscript/src/05b2a-alt-title-models-and-metadata.js'), true);
  assert.equal(names.includes('userscript/src/05b2b-alt-title-visual-context.js'), true);
  assert.equal(names.includes('userscript/src/05d1-tts-playback-and-voice-helpers.js'), true);
  assert.equal(names.includes('userscript/src/05d2-url-security-media-and-settings-io.js'), true);
  assert.equal(names.includes('userscript/src/07b2a1-window-tts-cue-highlight-and-timers.js'), true);
  assert.equal(names.includes('userscript/src/07b2a2-window-tts-start-pause-and-stop.js'), true);
  assert.equal(names.includes('userscript/src/07b2b-window-tts-seek-waveform-and-ui.js'), true);
  assert.equal(names.includes('userscript/src/10b2a-styles-composer-and-settings.js'), true);
  assert.equal(names.includes('userscript/src/10b2b-styles-dialogs-and-history.js'), true);

  assert.equal(names.includes('userscript/src/05b-transcript-parsing-and-alt-titles.js'), false);
  assert.equal(names.includes('userscript/src/05b2-alt-title-models-metadata-and-visuals.js'), false);
  assert.equal(names.includes('userscript/src/05d-tts-voice-and-url-security.js'), false);
  assert.equal(names.includes('userscript/src/07b2-window-tts-playback-engine.js'), false);
  assert.equal(names.includes('userscript/src/07b2a-window-tts-core-playback.js'), false);
  assert.equal(names.includes('userscript/src/10b2-styles-composer-and-history.js'), false);

  const countLines = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length;
  assert.ok(countLines('userscript/src/05b1-transcript-extract-and-title-heuristics.js') < 650);
  assert.ok(countLines('userscript/src/05b2a-alt-title-models-and-metadata.js') < 480);
  assert.ok(countLines('userscript/src/05b2b-alt-title-visual-context.js') < 450);
  assert.ok(countLines('userscript/src/05d1-tts-playback-and-voice-helpers.js') < 650);
  assert.ok(countLines('userscript/src/05d2-url-security-media-and-settings-io.js') < 650);
  assert.ok(countLines('userscript/src/07b2a1-window-tts-cue-highlight-and-timers.js') < 550);
  assert.ok(countLines('userscript/src/07b2a2-window-tts-start-pause-and-stop.js') < 550);
  assert.ok(countLines('userscript/src/07b2b-window-tts-seek-waveform-and-ui.js') < 650);
  assert.ok(countLines('userscript/src/10b2a-styles-composer-and-settings.js') < 650);
  assert.ok(countLines('userscript/src/10b2b-styles-dialogs-and-history.js') < 650);

  assert.ok(countLines('src/utils/chat-drawer.ts') < 180, 'chat-drawer.ts is a slim barrel');
  assert.ok(countLines('src/utils/chat-types-and-constants.ts') < 300);
  assert.ok(countLines('src/utils/chat-thread-operations.ts') < 650);
  assert.ok(countLines('src/utils/chat-streaming-and-versions.ts') < 600);
});

test('Modular splits for 08b1a/08b1b and useSimTtsAndPodcastAudio remain in sync and within bounds', () => {
  const root = process.cwd();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'userscript/manifest.json'), 'utf8'));
  const names = (manifest.modules || []).map((m: { path: string }) => m.path);

  assert.equal(names.includes('userscript/src/08b1a1-dock-fullscreen-and-history-tab.js'), true);
  assert.equal(names.includes('userscript/src/08b1a2-history-dialog-shell-and-filters.js'), true);
  assert.equal(names.includes('userscript/src/08b1b-history-dialog-list-and-cards.js'), true);
  assert.equal(names.includes('userscript/src/08b1-dock-and-history-dialog.js'), false);

  const countLines = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length;
  assert.ok(countLines('userscript/src/08b1a1-dock-fullscreen-and-history-tab.js') < 450);
  assert.ok(countLines('userscript/src/08b1a2-history-dialog-shell-and-filters.js') < 500);
  assert.ok(countLines('userscript/src/08b1b-history-dialog-list-and-cards.js') < 500);

  assert.ok(countLines('src/hooks/useSimTtsAndPodcastAudio.ts') < 650, 'useSimTtsAndPodcastAudio.ts is modularized');
  assert.ok(countLines('src/hooks/sim-audio/types-and-refs.ts') < 250);
  assert.ok(countLines('src/hooks/sim-audio/podcast-audio-engine.ts') < 300);
  assert.ok(countLines('src/hooks/sim-audio/tts-playback-controls.ts') < 420);
});

