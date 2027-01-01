import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DEFAULT_KEYBOARD_SHORTCUTS,
  HISTORY_SORT_OPTIONS,
  filterHistoryItems,
  hasActiveHistoryFilters,
  normalizeHistorySortOrder,
  resolveHistoryKeyboardNavAction,
  sortHistoryEntriesWithPins,
  stepHistorySelectionIndex,
  type HistorySearchableItem
} from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';
function makeSampleHistoryDataset(): HistorySearchableItem[] {
  return [
    {
      id: 'vid_sodium',
      videoId: 'vid_sodium',
      title: 'Solid-State Sodium Batteries: Replacing Lithium at Scale',
      channel: 'Energy Frontiers',
      mode: 'summary',
      model: 'gemini-3.8-flash',
      persona: 'executive',
      summary: 'Anode-free sodium cells reduce BOM cost by 35%. [[FRAME 02:15]]',
      fact: { text: 'Verified anode-free cell cost claims against DOE grid reports.' },
      turns: [
        {
          q: 'How does cold-weather charging compare to LFP?',
          a: 'Sodium-ion retains 85% capacity at -20C vs 62% for standard LFP packs.',
          starred: true
        }
      ]
    },
    {
      id: 'vid_riscv_tr',
      videoId: 'vid_riscv_tr',
      title: 'RISC-V 128-Core Datacenter Walkthrough',
      channel: 'Tech Frontier',
      mode: 'transcript',
      model: 'gemini-3.5-flash-lite',
      persona: 'technical',
      transcript: '[00:00] Welcome to the pipeline breakdown [01:30] Vector register width scales to 512 bits.',
      images: { 'fig-1': { url: 'https://i.ytimg.com/vi/vid_riscv_tr/hqdefault.jpg' } }
    },
    {
      id: 'vid_podcast_quiz',
      videoId: 'vid_podcast_quiz',
      title: 'Neurobiology of Sleep Spindles & Consolidation',
      channel: 'Synapse Lab',
      mode: 'podcast',
      model: 'gemma-4-31b-it',
      persona: 'quiz',
      summary: 'Two hosts quiz key concepts on NREM sleep architecture.',
      turns: [
        {
          q: 'What brain rhythm coordinates hippocampal replay?',
          versions: [
            { question: 'What brain rhythm coordinates hippocampal replay?', answer: 'Thalamocortical spindles coupled with slow oscillations.' },
            { question: 'What brain rhythm coordinates hippocampal replay?', answer: 'Thalamocortical spindles (11-16 Hz) nested in slow oscillations.' }
          ],
          activeVersionIndex: 1
        }
      ]
    },
    {
      id: 'vid_plain',
      videoId: 'vid_plain',
      title: 'Minimalist Coffee Pour-Over Dial-In',
      channel: 'Roast Notes',
      mode: 'summary',
      model: 'gemini-3.1-flash-lite',
      persona: 'chronological',
      summary: 'Water temperature 93C and medium-fine grind yield balanced extraction.'
    }
  ];
}

test('History sort order helpers support newest, oldest, title_asc, most_qa, and pin-first grouping with userscript parity', () => {
  assert.deepEqual(
    HISTORY_SORT_OPTIONS.map((o) => o.id),
    ['newest', 'oldest', 'title_asc', 'most_qa']
  );
  assert.equal(normalizeHistorySortOrder('oldest'), 'oldest');
  assert.equal(normalizeHistorySortOrder('TITLE_ASC'), 'title_asc');
  assert.equal(normalizeHistorySortOrder('most_qa'), 'most_qa');
  assert.equal(normalizeHistorySortOrder('unknown'), 'newest');

  assert.equal(hasActiveHistoryFilters({ sortBy: 'newest' }), false);
  assert.equal(hasActiveHistoryFilters({ sortBy: 'oldest' }), true);
  assert.equal(hasActiveHistoryFilters({ sortBy: 'title_asc' }), true);
  assert.equal(hasActiveHistoryFilters({ sortBy: 'most_qa' }), true);

  const sortableEntries = [
    {
      item: { id: 'z_mid', videoId: 'z_mid', title: 'Zebra Architecture', timestamp: 2000, turns: [{ q: 'Q1', a: 'A1' }] },
      matchScore: 40,
      matchedIn: [],
      qaSnippet: '',
      tags: []
    },
    {
      item: { id: 'a_old', videoId: 'a_old', title: 'Alpha Benchmarks', timestamp: 1000, turns: [{ q: 'Q1', a: 'A1' }, { q: 'Q2', a: 'A2' }, { q: 'Q3', a: 'A3' }] },
      matchScore: 20,
      matchedIn: [],
      qaSnippet: '',
      tags: []
    },
    {
      item: { id: 'm_new', videoId: 'm_new', title: 'Middle Tuning', timestamp: 3000, turns: [] },
      matchScore: 90,
      matchedIn: [],
      qaSnippet: '',
      tags: []
    }
  ];

  assert.deepEqual(
    sortHistoryEntriesWithPins(sortableEntries, [], { sortBy: 'newest' }).map((e) => e.item.id),
    ['m_new', 'z_mid', 'a_old']
  );
  assert.deepEqual(
    sortHistoryEntriesWithPins(sortableEntries, [], { sortBy: 'oldest' }).map((e) => e.item.id),
    ['a_old', 'z_mid', 'm_new']
  );
  assert.deepEqual(
    sortHistoryEntriesWithPins(sortableEntries, [], { sortBy: 'title_asc' }).map((e) => e.item.id),
    ['a_old', 'm_new', 'z_mid']
  );
  assert.deepEqual(
    sortHistoryEntriesWithPins(sortableEntries, [], { sortBy: 'most_qa' }).map((e) => e.item.id),
    ['a_old', 'z_mid', 'm_new']
  );
  // Pinned entry stays first regardless of sort order
  assert.deepEqual(
    sortHistoryEntriesWithPins(sortableEntries, ['m_new'], { sortBy: 'oldest' }).map((e) => e.item.id),
    ['m_new', 'a_old', 'z_mid']
  );
  // Search relevance takes priority when hasQuery=true and sortBy='newest'
  assert.deepEqual(
    sortHistoryEntriesWithPins(sortableEntries, [], { sortBy: 'newest', hasQuery: true }).map((e) => e.item.id),
    ['m_new', 'z_mid', 'a_old']
  );

  // Userscript parity check
  const { u } = loadUserscriptVmHarness();
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.HISTORY_SORT_OPTIONS)),
    JSON.parse(JSON.stringify(HISTORY_SORT_OPTIONS))
  );
  assert.equal(u.normalizeHistorySortOrder('title_asc'), 'title_asc');
  assert.deepEqual(
    Array.from(u.sortHistoryEntriesWithPins(sortableEntries, ['m_new'], { sortBy: 'most_qa' })).map((e: any) => e.item.id),
    ['m_new', 'a_old', 'z_mid']
  );
});

test('Userscript openHistoryDialog sort selector reorders entries and resets cleanly', () => {
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      'sum:vid_first': {
        videoId: 'vid_first',
        title: 'Zeta Oldest Most QA',
        text: 'First summary.',
        ts: 1000,
        turns: [
          { q: 'Q1', a: 'A1' },
          { q: 'Q2', a: 'A2' },
          { q: 'Q3', a: 'A3' }
        ]
      },
      'sum:vid_second': {
        videoId: 'vid_second',
        title: 'Alpha Mid Single QA',
        text: 'Second summary.',
        ts: 2000,
        turns: [{ q: 'Q1', a: 'A1' }]
      },
      'sum:vid_third': {
        videoId: 'vid_third',
        title: 'Beta Newest No QA',
        text: 'Third summary.',
        ts: 3000,
        turns: []
      }
    }
  });
  const { u, ctx } = vmEnv;

  u.openHistoryDialog();
  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  assert.ok(shadow, 'Shadow root mounted');
  const box = shadow.querySelector('.yt-history-dialog-box');
  assert.ok(box, 'History dialog box rendered');

  const cardOrder = () => box.querySelectorAll('.yt-history-card').map((c: any) => c.getAttribute('data-history-card-id'));
  const sortSel = box.querySelector('.yt-history-sort-select');
  assert.ok(sortSel, 'History sort select rendered');
  assert.equal(sortSel.value, 'newest');
  assert.deepEqual(cardOrder(), ['vid_third', 'vid_second', 'vid_first']);

  sortSel.value = 'oldest';
  sortSel.dispatchEvent({ type: 'change', target: sortSel });
  assert.deepEqual(cardOrder(), ['vid_first', 'vid_second', 'vid_third']);
  assert.notEqual(box.querySelector('.yt-history-reset-filters-btn').style.display, 'none');

  sortSel.value = 'title_asc';
  sortSel.dispatchEvent({ type: 'change', target: sortSel });
  assert.deepEqual(cardOrder(), ['vid_second', 'vid_third', 'vid_first']);

  sortSel.value = 'most_qa';
  sortSel.dispatchEvent({ type: 'change', target: sortSel });
  assert.deepEqual(cardOrder(), ['vid_first', 'vid_second', 'vid_third']);

  // Reset restores newest ordering & resets dropdown
  box.querySelector('.yt-history-reset-filters-btn').click();
  assert.equal(sortSel.value, 'newest');
  assert.deepEqual(cardOrder(), ['vid_third', 'vid_second', 'vid_first']);
});

test('Modular splits for 03a, 07a2, 07c2, and simulator-storage.ts remain in sync and within bounds', () => {
  const root = process.cwd();
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'userscript/manifest.json'), 'utf8'));
  const names = (manifest.modules || []).map((m: { path: string }) => m.path);

  assert.equal(names.includes('userscript/src/03a1-podcast-script-and-prompts.js'), true);
  assert.equal(names.includes('userscript/src/03a2-podcast-turns-waveforms-and-exports.js'), true);
  assert.equal(names.includes('userscript/src/07a2a1-window-dock-bounds-and-lifecycle.js'), true);
  assert.equal(names.includes('userscript/src/07a2a2-window-player-seek-and-modal.js'), true);
  assert.equal(names.includes('userscript/src/07a2b-window-header-and-title-controls.js'), true);
  assert.equal(names.includes('userscript/src/07c2a1-window-live-session-and-voice.js'), true);
  assert.equal(names.includes('userscript/src/07c2a2-window-followup-query-execution.js'), true);
  assert.equal(names.includes('userscript/src/07c2b-window-followup-turns-branches-and-translate.js'), true);

  assert.equal(names.includes('userscript/src/03a-podcast-core.js'), false);
  assert.equal(names.includes('userscript/src/07a2-window-dock-bounds-and-header.js'), false);
  assert.equal(names.includes('userscript/src/07c2-window-followup-engine.js'), false);
  assert.equal(names.includes('userscript/src/07c2a-window-followup-live-voice-and-query.js'), false);

  const countLines = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length;
  assert.ok(countLines('userscript/src/03a1-podcast-script-and-prompts.js') < 700);
  assert.ok(countLines('userscript/src/03a2-podcast-turns-waveforms-and-exports.js') < 700);
  assert.ok(countLines('userscript/src/07a2a1-window-dock-bounds-and-lifecycle.js') < 500);
  assert.ok(countLines('userscript/src/07a2a2-window-player-seek-and-modal.js') < 450);
  assert.ok(countLines('userscript/src/07a2b-window-header-and-title-controls.js') < 550);
  assert.ok(countLines('userscript/src/07c2a1-window-live-session-and-voice.js') < 500);
  assert.ok(countLines('userscript/src/07c2a2-window-followup-query-execution.js') < 500);
  assert.ok(countLines('userscript/src/07c2b-window-followup-turns-branches-and-translate.js') < 600);

  assert.ok(countLines('src/utils/simulator-storage.ts') < 20, 'simulator-storage.ts is a slim barrel');
  assert.ok(countLines('src/utils/storage/storage-core.ts') < 420);
  assert.ok(countLines('src/utils/storage/history-cache-storage.ts') < 400);
  assert.ok(countLines('src/utils/storage/podcast-chat-and-migration.ts') < 520);
});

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
  assert.equal(names.includes('userscript/src/05b2-alt-title-models-metadata-and-visuals.js'), true);
  assert.equal(names.includes('userscript/src/05d1-tts-playback-and-voice-helpers.js'), true);
  assert.equal(names.includes('userscript/src/05d2-url-security-media-and-settings-io.js'), true);
  assert.equal(names.includes('userscript/src/07b2a1-window-tts-cue-highlight-and-timers.js'), true);
  assert.equal(names.includes('userscript/src/07b2a2-window-tts-start-pause-and-stop.js'), true);
  assert.equal(names.includes('userscript/src/07b2b-window-tts-seek-waveform-and-ui.js'), true);
  assert.equal(names.includes('userscript/src/10b2a-styles-composer-and-settings.js'), true);
  assert.equal(names.includes('userscript/src/10b2b-styles-dialogs-and-history.js'), true);

  assert.equal(names.includes('userscript/src/05b-transcript-parsing-and-alt-titles.js'), false);
  assert.equal(names.includes('userscript/src/05d-tts-voice-and-url-security.js'), false);
  assert.equal(names.includes('userscript/src/07b2-window-tts-playback-engine.js'), false);
  assert.equal(names.includes('userscript/src/07b2a-window-tts-core-playback.js'), false);
  assert.equal(names.includes('userscript/src/10b2-styles-composer-and-history.js'), false);

  const countLines = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length;
  assert.ok(countLines('userscript/src/05b1-transcript-extract-and-title-heuristics.js') < 650);
  assert.ok(countLines('userscript/src/05b2-alt-title-models-metadata-and-visuals.js') < 700);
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

