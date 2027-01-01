import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  HISTORY_SORT_OPTIONS,
  hasActiveHistoryFilters,
  normalizeHistorySortOrder,
  sortHistoryEntriesWithPins,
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

  assert.equal(names.includes('userscript/src/03a1a-podcast-script-generation.js'), true);
  assert.equal(names.includes('userscript/src/03a1b-podcast-host-prompts.js'), true);
  assert.equal(names.includes('userscript/src/03a2a-podcast-turns-and-waveforms.js'), true);
  assert.equal(names.includes('userscript/src/03a2b-podcast-audio-export.js'), true);
  assert.equal(names.includes('userscript/src/07a2a1-window-dock-bounds-and-lifecycle.js'), true);
  assert.equal(names.includes('userscript/src/07a2a2-window-player-seek-and-modal.js'), true);
  assert.equal(names.includes('userscript/src/07a2b-window-header-and-title-controls.js'), true);
  assert.equal(names.includes('userscript/src/07c2a1-window-live-session-and-voice.js'), true);
  assert.equal(names.includes('userscript/src/07c2a2-window-followup-query-execution.js'), true);
  assert.equal(names.includes('userscript/src/07c2b-window-followup-turns-branches-and-translate.js'), true);

  assert.equal(names.includes('userscript/src/03a-podcast-core.js'), false);
  assert.equal(names.includes('userscript/src/03a1-podcast-script-and-prompts.js'), false);
  assert.equal(names.includes('userscript/src/03a2-podcast-turns-waveforms-and-exports.js'), false);
  assert.equal(names.includes('userscript/src/07a2-window-dock-bounds-and-header.js'), false);
  assert.equal(names.includes('userscript/src/07c2-window-followup-engine.js'), false);
  assert.equal(names.includes('userscript/src/07c2a-window-followup-live-voice-and-query.js'), false);

  const countLines = (rel: string) => fs.readFileSync(path.join(root, rel), 'utf8').split('\n').length;
  assert.ok(countLines('userscript/src/03a1a-podcast-script-generation.js') < 450);
  assert.ok(countLines('userscript/src/03a1b-podcast-host-prompts.js') < 450);
  assert.ok(countLines('userscript/src/03a2a-podcast-turns-and-waveforms.js') < 450);
  assert.ok(countLines('userscript/src/03a2b-podcast-audio-export.js') < 450);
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

