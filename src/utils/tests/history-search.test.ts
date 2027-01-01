import test from 'node:test';
import assert from 'node:assert/strict';
import {
  HISTORY_FILTER_TAGS,
  MAX_PINNED_HISTORY_IDS,
  computeHistoryFacetCounts,
  extractHistoryItemTags,
  filterHistoryItems,
  formatBatchSummaryExportJson,
  formatBatchSummaryExportMarkdown,
  hasActiveHistoryFilters,
  normalizePinnedHistoryIds,
  resolveHistoryBulkTargets,
  sortHistoryEntriesWithPins,
  togglePinnedHistoryId,
  type BatchExportItemInput,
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

test('Cross-video history helpers extract tags, facet counts, and rank multi-token & Q&A matches', () => {
  const dataset = makeSampleHistoryDataset();

  assert.deepEqual(extractHistoryItemTags(dataset[0]), ['starred', 'has_qa', 'fact_checked', 'has_visuals']);
  assert.deepEqual(extractHistoryItemTags(dataset[1]), ['has_visuals']);
  assert.deepEqual(extractHistoryItemTags(dataset[2]), ['has_qa']);
  assert.deepEqual(extractHistoryItemTags(dataset[3]), []);

  const counts = computeHistoryFacetCounts(dataset);
  assert.equal(counts.total, 4);
  assert.deepEqual(counts.modes, { all: 4, summary: 2, transcript: 1, podcast: 1 });
  assert.deepEqual(counts.tags, { starred: 1, has_qa: 2, fact_checked: 1, has_visuals: 2 });
  assert.deepEqual(counts.personas, { executive: 1, technical: 1, quiz: 1, chronological: 1 });

  assert.equal(hasActiveHistoryFilters(null), false);
  assert.equal(hasActiveHistoryFilters({ query: '   ', mode: 'all', persona: 'all', tags: [] }), false);
  assert.equal(hasActiveHistoryFilters({ query: 'lfp' }), true);
  assert.equal(hasActiveHistoryFilters({ mode: 'transcript' }), true);
  assert.equal(hasActiveHistoryFilters({ persona: 'technical' }), true);
  assert.equal(hasActiveHistoryFilters({ tags: ['starred'] }), true);

  // Q&A deep search matches starred turn answer and extracts snippet
  const qaHits = filterHistoryItems(dataset, { query: '85% -20c' });
  assert.equal(qaHits.length, 1);
  assert.equal(qaHits[0].item.id, 'vid_sodium');
  assert.ok(qaHits[0].matchedIn.includes('qa'));
  assert.ok(qaHits[0].qaSnippet.startsWith('★ A:'));
  assert.ok(qaHits[0].qaSnippet.includes('-20C'));

  const qHits = filterHistoryItems(dataset, { query: 'cold-weather' });
  assert.equal(qHits.length, 1);
  assert.ok(qHits[0].qaSnippet.startsWith('★ Q:'));

  // Search also inspects active follow-up turn version answer
  const versionedQaHits = filterHistoryItems(dataset, { query: '11-16' });
  assert.equal(versionedQaHits.length, 1);
  assert.equal(versionedQaHits[0].item.id, 'vid_podcast_quiz');
  assert.ok(versionedQaHits[0].qaSnippet.startsWith('A:'));

  // Combined AND tag intersection + persona + mode filters
  const starredFact = filterHistoryItems(dataset, {
    mode: 'summary',
    persona: 'executive',
    tags: ['starred', 'fact_checked']
  });
  assert.equal(starredFact.length, 1);
  assert.equal(starredFact[0].item.id, 'vid_sodium');

  const visualsOnly = filterHistoryItems(dataset, { tags: ['has_visuals'] });
  assert.deepEqual(
    visualsOnly.map((e) => e.item.id),
    ['vid_sodium', 'vid_riscv_tr']
  );

  // Multi-field ranking: title match ranks above body/channel match
  const ranked = filterHistoryItems(
    [
      { id: 'body_hit', title: 'Overview', summary: 'Discusses sodium pricing' },
      { id: 'title_hit', title: 'Sodium Storage Economics', summary: 'Overview' }
    ],
    { query: 'sodium' }
  );
  assert.deepEqual(
    ranked.map((e) => e.item.id),
    ['title_hit', 'body_hit']
  );
});

test('Userscript parity & openHistoryDialog filter UI renders facets, tags, and Q&A hits', async () => {
  const dataset = makeSampleHistoryDataset();
  const now = Date.now();
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      'sum:vid_sodium': {
        videoId: 'vid_sodium',
        title: dataset[0].title,
        text: dataset[0].summary,
        persona: 'executive',
        model: 'gemini-3.8-flash',
        ts: now,
        turns: dataset[0].turns,
        fact: { text: 'DOE benchmark confirmed.' }
      },
      'trn:vid_riscv_tr': {
        videoId: 'vid_riscv_tr',
        title: dataset[1].title,
        text: dataset[1].transcript,
        model: 'gemini-3.5-flash-lite',
        ts: now - 5000,
        images: dataset[1].images
      },
      'sum:technical:vid_tech_qa': {
        videoId: 'vid_tech_qa',
        title: 'Compiler Vectorization Deep Dive',
        text: 'Loop unrolling and SIMD lanes.',
        persona: 'technical',
        model: 'gemma-4-31b-it',
        ts: now - 10000,
        turns: [
          { q: 'Does AVX-512 throttle frequency?', a: 'Modern Zen4 keeps boost clocks stable.' }
        ]
      }
    }
  });
  const { u, ctx } = vmEnv;

  // Parity check on exposed userscript helpers vs TS helpers
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.HISTORY_FILTER_TAGS)),
    JSON.parse(JSON.stringify(HISTORY_FILTER_TAGS))
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.computeHistoryFacetCounts(dataset))),
    JSON.parse(JSON.stringify(computeHistoryFacetCounts(dataset)))
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.filterHistoryItems(dataset, { query: 'lfp', tags: ['starred'] }))),
    JSON.parse(JSON.stringify(filterHistoryItems(dataset, { query: 'lfp', tags: ['starred'] })))
  );

  // Open userscript History dialog and test interactive controls
  u.openHistoryDialog();
  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  assert.ok(shadow, 'Shadow root mounted');
  const box = shadow.querySelector('.yt-history-dialog-box');
  assert.ok(box, 'History dialog box rendered');

  assert.equal(box.querySelectorAll('.yt-history-card').length, 3, 'All 3 cached summaries rendered initially');
  assert.equal(box.querySelector('.yt-history-mode-btn[data-history-mode="all"]')?.textContent, 'All (3)');
  assert.equal(box.querySelector('.yt-history-mode-btn[data-history-mode="summary"]')?.textContent, 'Summary (2)');
  assert.equal(box.querySelector('.yt-history-mode-btn[data-history-mode="transcript"]')?.textContent, 'Transcript (1)');
  assert.equal(box.querySelector('.yt-history-mode-btn[data-history-mode="podcast"]')?.textContent, 'Podcast (0)');

  // Filter by transcript mode
  box.querySelector('.yt-history-mode-btn[data-history-mode="transcript"]').click();
  assert.equal(box.querySelectorAll('.yt-history-card').length, 1);
  assert.ok(box.querySelector('.yt-history-card .yt-history-item-title').textContent.includes('RISC-V'));

  // Reset filters
  box.querySelector('.yt-history-reset-filters-btn').click();
  assert.equal(box.querySelectorAll('.yt-history-card').length, 3);

  // Toggle Starred tag + Q&A search query
  box.querySelector('.yt-history-tag-btn[data-history-tag="starred"]').click();
  assert.equal(box.querySelectorAll('.yt-history-card').length, 1);
  const searchInput = box.querySelector('.yt-history-search-input');
  searchInput.value = 'lfp';
  searchInput.dispatchEvent({ type: 'input', target: searchInput });
  assert.equal(box.querySelectorAll('.yt-history-card').length, 1);
  const qaMatchEl = box.querySelector('.yt-history-qa-match');
  assert.ok(qaMatchEl && qaMatchEl.textContent.includes('Matched in Q&A:'), 'Q&A match snippet rendered');
  assert.ok(box.querySelector('.yt-history-trait-badge[data-history-card-tag="fact_checked"]'), 'Trait badge rendered');

  // Filter by persona select
  box.querySelector('.yt-history-reset-filters-btn').click();
  const personaSel = box.querySelector('.yt-history-persona-select');
  personaSel.value = 'technical';
  personaSel.dispatchEvent({ type: 'change', target: personaSel });
  const titles = Array.from(box.querySelectorAll('.yt-history-item-title')).map((el: any) => el.textContent);
  assert.ok(titles.some((t) => t.includes('Compiler Vectorization')));
});

test('History pinning, bulk target resolution & batch export helpers match userscript parity', () => {
  // 1. normalizePinnedHistoryIds deduplicates, trims, drops blanks, and caps at MAX_PINNED_HISTORY_IDS
  assert.deepEqual(normalizePinnedHistoryIds([' v1 ', '', 'v2', 'v1', null, 'v3']), ['v1', 'v2', 'v3']);
  assert.deepEqual(normalizePinnedHistoryIds('not-an-array'), []);
  const oversized = Array.from({ length: MAX_PINNED_HISTORY_IDS + 15 }, (_, idx) => `vid_${idx}`);
  assert.equal(normalizePinnedHistoryIds(oversized).length, MAX_PINNED_HISTORY_IDS);

  // 2. togglePinnedHistoryId toggles & prepends newly pinned IDs
  const firstPin = togglePinnedHistoryId(['v2'], 'v1');
  assert.equal(firstPin.pinned, true);
  assert.deepEqual(firstPin.pinnedIds, ['v1', 'v2']);
  const unpin = togglePinnedHistoryId(firstPin.pinnedIds, 'v2');
  assert.equal(unpin.pinned, false);
  assert.deepEqual(unpin.pinnedIds, ['v1']);

  // 3. sortHistoryEntriesWithPins keeps pinned entries first (preserving filtered order) then unpinned entries
  const baseEntries = [
    { item: { id: 'a', videoId: 'a', title: 'Alpha' }, matchScore: 100, matchedIn: [], qaSnippet: '', tags: [] },
    { item: { id: 'b', videoId: 'b', title: 'Bravo' }, matchScore: 90, matchedIn: [], qaSnippet: '', tags: [] },
    { item: { id: 'c', videoId: 'c', title: 'Charlie' }, matchScore: 80, matchedIn: [], qaSnippet: '', tags: [] }
  ];
  const sortedPinned = sortHistoryEntriesWithPins(baseEntries, ['c', 'a']);
  assert.deepEqual(
    sortedPinned.map((e: any) => ({ id: e.item.id, pinned: e.pinned })),
    [
      { id: 'a', pinned: true },
      { id: 'c', pinned: true },
      { id: 'b', pinned: false }
    ]
  );

  // 4. resolveHistoryBulkTargets switches between selected subset & all filtered items
  const filteredItems = [{ videoId: 'a' }, { videoId: 'b' }, { videoId: 'c' }];
  const allFallback = resolveHistoryBulkTargets(filteredItems, ['stale_id']);
  assert.equal(allFallback.mode, 'all_filtered');
  assert.equal(allFallback.selectedCount, 0);
  assert.deepEqual(
    allFallback.targets.map((it) => it.videoId),
    ['a', 'b', 'c']
  );

  const selectedMode = resolveHistoryBulkTargets(filteredItems, ['c', 'a', 'stale_id']);
  assert.equal(selectedMode.mode, 'selected');
  assert.equal(selectedMode.selectedCount, 2);
  assert.deepEqual(
    selectedMode.targets.map((it) => it.videoId),
    ['a', 'c']
  );

  // 5. Userscript parity for pinning helpers + batch export Markdown/JSON (v2.13.0)
  const { u } = loadUserscriptVmHarness();
  assert.equal(u.MAX_PINNED_HISTORY_IDS, MAX_PINNED_HISTORY_IDS);
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.togglePinnedHistoryId(['v2'], 'v1'))),
    JSON.parse(JSON.stringify(firstPin))
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.sortHistoryEntriesWithPins(baseEntries, ['c', 'a']).map((e: any) => ({ id: e.item.id, pinned: e.pinned })))),
    [
      { id: 'a', pinned: true },
      { id: 'c', pinned: true },
      { id: 'b', pinned: false }
    ]
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveHistoryBulkTargets(filteredItems, ['c', 'a', 'stale_id']))),
    JSON.parse(JSON.stringify(selectedMode))
  );

  const batchInputs: BatchExportItemInput[] = [
    {
      videoId: 'vid_sodium',
      title: 'Sodium Batteries Explained',
      channel: 'Energy Lab',
      mode: 'summary',
      persona: 'executive',
      model: 'gemini-3.8-flash',
      summary: 'Key point at [01:30]. [[FRAME 01:30]]',
      factCheck: 'Verified metric at [02:00].',
      followUpQuestions: [
        {
          question: 'Cycle life?',
          answer: 'Over 4,000 cycles at [03:00].',
          model: 'gemini-3.8-flash',
          sources: [{ uri: 'https://example.com/report', title: 'DOE Report' }]
        }
      ],
      timestamp: 1735600000000
    }
  ];
  const exportOpts = {
    scopeLabel: 'Selected History (1)',
    filterQuery: 'sodium',
    exportedAt: '2026-12-28T12:00:00.000Z'
  };
  assert.equal(
    u.formatBatchSummaryExportMarkdown(batchInputs, exportOpts),
    formatBatchSummaryExportMarkdown(batchInputs, exportOpts)
  );
  assert.equal(
    u.formatBatchSummaryExportJson(batchInputs, exportOpts),
    formatBatchSummaryExportJson(batchInputs, exportOpts)
  );
});

