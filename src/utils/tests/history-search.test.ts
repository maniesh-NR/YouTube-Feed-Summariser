import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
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

