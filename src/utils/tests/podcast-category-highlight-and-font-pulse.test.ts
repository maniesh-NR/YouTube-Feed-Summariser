import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  PODCAST_TURN_CATEGORY_OPTIONS,
  normalizePodcastTurnCategory,
  computePodcastCategoryCounts,
  splitPodcastTextByQuery,
  filterPodcastEpisodeTurns
} from '../helpers/podcast/filter-and-sort';
import type { PodcastTurn } from '../helpers/podcast/script-and-hosts';
import { loadUserscriptVmHarness } from './vm-harness';

const SAMPLE_TURNS: PodcastTurn[] = [
  {
    id: 't1',
    speaker: 'Maya',
    role: 'Host',
    voiceName: 'Aoede',
    pitch: 1.0,
    text: 'Welcome to the show! Today we cover [Batteries] and solid-state safety (v2.0).',
    timestampSec: 12
  },
  {
    id: 't2',
    speaker: 'Devon',
    role: 'Systems Analyst',
    voiceName: 'Charon',
    pitch: 0.95,
    text: 'Solid-state electrolytes boost energy density without thermal runaway.',
    timestampSec: 85
  },
  {
    id: 't3',
    speaker: 'You',
    role: 'Listener',
    voiceName: 'Kore',
    pitch: 1.0,
    text: 'How soon do solid-state batteries reach mass-market EVs? <script>alert(1)</script>',
    isUser: true
  },
  {
    id: 't4',
    speaker: 'Maya',
    role: 'Host',
    voiceName: 'Aoede',
    pitch: 1.0,
    text: 'Automakers expect pilot packs in 2027, scaling after cost parity.',
    isResponse: true,
    timestampSec: 140
  }
];

test('podcast category helpers and safe query splitter match simulator and userscript VM', () => {
  const { u } = loadUserscriptVmHarness();

  assert.equal(normalizePodcastTurnCategory('hosts'), 'hosts');
  assert.equal(normalizePodcastTurnCategory('QA'), 'qa');
  assert.equal(normalizePodcastTurnCategory('timestamped'), 'timestamped');
  assert.equal(normalizePodcastTurnCategory('unknown'), 'all');
  assert.equal(u.normalizePodcastTurnCategory('QA'), 'qa');
  assert.equal(u.normalizePodcastTurnCategory('nope'), 'all');

  const simOptions = PODCAST_TURN_CATEGORY_OPTIONS.map((o) => ({ value: o.value, label: o.label }));
  const vmOptions = Array.from(u.PODCAST_TURN_CATEGORY_OPTIONS || []).map((o: any) => ({
    value: String(o.value),
    label: String(o.label)
  }));
  assert.deepEqual(vmOptions, simOptions);

  const simCounts = computePodcastCategoryCounts(SAMPLE_TURNS);
  const vmCounts = Array.from(u.computePodcastCategoryCounts(SAMPLE_TURNS) || []).map((c: any) => ({
    value: c.value,
    label: c.label,
    count: c.count
  }));
  assert.deepEqual(vmCounts, simCounts);
  assert.deepEqual(
    simCounts.map((c) => [c.value, c.count]),
    [
      ['all', 4],
      ['hosts', 2],
      ['qa', 2],
      ['timestamped', 3]
    ]
  );

  for (const category of ['all', 'hosts', 'qa', 'timestamped'] as const) {
    const simRes = filterPodcastEpisodeTurns(SAMPLE_TURNS, { category });
    const vmRes = u.filterPodcastEpisodeTurns(SAMPLE_TURNS, { category });
    assert.deepEqual(
      Array.from(vmRes.matches || []).map((m: any) => m.index),
      simRes.matches.map((m) => m.index),
      `category=${category} parity`
    );
    assert.equal(vmRes.category, simRes.category);
    assert.equal(vmRes.hasActiveFilter, category !== 'all');
  }

  // Case-insensitive, multi-hit, regex-special characters, and empty query
  const multi = splitPodcastTextByQuery('Solid-state beats SOLID-state cells', 'solid-state');
  assert.deepEqual(multi, [
    { text: 'Solid-state', match: true },
    { text: ' beats ', match: false },
    { text: 'SOLID-state', match: true },
    { text: ' cells', match: false }
  ]);
  const regexChars = splitPodcastTextByQuery('Check [Batteries] (v2.0) today', '[batteries] (v2.0)');
  assert.deepEqual(regexChars, [
    { text: 'Check ', match: false },
    { text: '[Batteries] (v2.0)', match: true },
    { text: ' today', match: false }
  ]);
  assert.deepEqual(splitPodcastTextByQuery('Plain text', '   '), [{ text: 'Plain text', match: false }]);
  assert.deepEqual(
    Array.from(u.splitPodcastTextByQuery('Check [Batteries] (v2.0) today', '[batteries] (v2.0)') || []).map(
      (s: any) => ({ text: s.text, match: s.match })
    ),
    regexChars
  );
});

test('userscript podcast studio renders category pills, safe search highlights, match jumper, and clickable speaker filters', () => {
  const { u, ctx } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=pod_cat_1'
  });
  (ctx as any).requestAnimationFrame = () => 0;

  const win = u.openForVideo({
    videoId: 'pod_cat_1',
    title: 'Battery Roundtable',
    mode: 'podcast'
  });
  assert.ok(win);
  win.mode = 'podcast';
  win.podcastEpisode = {
    id: 'ep_1',
    title: 'Solid-State Batteries',
    turns: SAMPLE_TURNS.map((t) => ({ ...t }))
  };
  win.renderBody();

  // Category filter pills appear with counts
  const pillsWrap = win.bodyEl.querySelector('.yt-podcast-category-pills');
  assert.ok(pillsWrap, 'Category filter pills row rendered');
  const qaPill = win.bodyEl.querySelector('[data-category="qa"]');
  assert.ok(qaPill, 'Q&A category pill rendered');
  assert.equal(qaPill.getAttribute('aria-pressed'), 'false');
  qaPill.click();
  assert.equal(win.podcastCategoryFilter, 'qa');
  assert.equal(qaPill.getAttribute('aria-pressed'), 'true');
  assert.equal(win.bodyEl.querySelectorAll('.yt-podcast-turn').length, 2, 'Q&A pill filters to 2 listener/reply turns');

  // Click Reset via All pill
  const allPill = win.bodyEl.querySelector('[data-category="all"]');
  allPill.click();
  assert.equal(win.bodyEl.querySelectorAll('.yt-podcast-turn').length, 4);

  // Search for keyword + speaker name and verify safe <mark> highlighting (no HTML injection)
  const searchInput = win.bodyEl.querySelector('.yt-podcast-search-input');
  searchInput.value = 'solid-state';
  searchInput.dispatchEvent({ type: 'input', target: searchInput, preventDefault() {} });

  const matchNav = win.bodyEl.querySelector('.yt-podcast-match-nav');
  assert.ok(matchNav, 'Match jumper rendered');
  assert.equal(matchNav.style.display, 'inline-flex');
  assert.equal(matchNav.querySelector('.yt-podcast-match-nav-label').textContent, '1/3');

  const marks = win.bodyEl.querySelectorAll('mark.yt-podcast-search-mark');
  assert.ok(marks.length >= 3, 'Matching keywords wrapped in <mark class="yt-podcast-search-mark">');
  const firstActiveCard = win.bodyEl.querySelector('.yt-podcast-turn[data-active-match="true"]');
  assert.ok(firstActiveCard, 'First matching turn marked active');

  // Verify raw <script> text is escaped as plain text node inside card, never created as a <script> element
  assert.equal(win.bodyEl.querySelectorAll('script').length, 0, 'No injected <script> element in podcast turns');

  // Step forward with match jumper button
  const nextBtn = win.bodyEl.querySelector('[data-testid="podcast-match-next"]');
  nextBtn.click();
  assert.equal(matchNav.querySelector('.yt-podcast-match-nav-label').textContent, '2/3');
  const secondActive = win.bodyEl.querySelector('.yt-podcast-turn[data-active-match="true"]');
  assert.ok(secondActive);
  assert.notEqual(secondActive.getAttribute('data-turn-idx'), firstActiveCard.getAttribute('data-turn-idx'));

  // Search by speaker name highlights the speaker button text too
  searchInput.value = 'Maya';
  searchInput.dispatchEvent({ type: 'input', target: searchInput, preventDefault() {} });
  const speakerMarks = win.bodyEl.querySelectorAll('.yt-podcast-speaker-quick-btn mark.yt-podcast-search-mark');
  assert.ok(speakerMarks.length >= 1, 'Speaker name highlighted with <mark>');

  // Clicking speaker button quick-filters by speaker
  const firstSpkBtn = win.bodyEl.querySelector('.yt-podcast-speaker-quick-btn');
  firstSpkBtn.click();
  assert.equal(win.podcastSpeakerFilter, 'Maya');
  assert.equal(win.bodyEl.querySelectorAll('.yt-podcast-turn').length, 2);
});

test('transcript A-/A+ font toggle exposes high-contrast directional indicators and meter semantics in simulator and userscript', () => {
  const root = process.cwd();
  const toolbarSrc = fs.readFileSync(path.join(root, 'src/components/summary-window/TranscriptToolbar.tsx'), 'utf8');
  const tabSrc = fs.readFileSync(path.join(root, 'src/components/summary-window/TranscriptTabSection.tsx'), 'utf8');
  const cssSrc = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');

  assert.ok(toolbarSrc.includes('data-contrast="high"'));
  assert.ok(toolbarSrc.includes('data-last-dir={props.fontSizeDir || undefined}'));
  assert.ok(toolbarSrc.includes('role="meter"'));
  assert.ok(toolbarSrc.includes('aria-valuemin={11}'));
  assert.ok(toolbarSrc.includes('aria-valuemax={16}'));
  assert.ok(toolbarSrc.includes('aria-valuenow={props.fontSize ?? 12}'));
  assert.ok(toolbarSrc.includes('Minimum font size reached (11px)'));
  assert.ok(toolbarSrc.includes('Maximum font size reached (16px)'));
  assert.ok(tabSrc.includes('fontSizeDir={ctrl.fontPulse().dir}') || tabSrc.includes('fontSizeDir={fontPulse().dir}'));
  assert.ok(cssSrc.includes('.yt-transcript-font-group[data-last-dir="dec"] .yt-transcript-font-dec-btn'));
  assert.ok(cssSrc.includes('.yt-transcript-font-group[data-last-dir="inc"] .yt-transcript-font-inc-btn'));
  assert.ok(cssSrc.includes('.yt-podcast-search-mark'));
  assert.ok(cssSrc.includes('.yt-podcast-search-active-match'));

  const { u } = loadUserscriptVmHarness({
    locationHref: 'https://www.youtube.com/watch?v=tx_dir_1',
    gmValues: {
      'trn:tx_dir_1': {
        videoId: 'tx_dir_1',
        title: 'Font Toggle Video',
        text: '## Transcript\n[00:05] Hello world.\n[00:15] Second cue.',
        model: 'gemini-3.5-flash-lite',
        ts: Date.now()
      }
    }
  });
  const win = u.openForVideo({ videoId: 'tx_dir_1', title: 'Font Toggle Video', mode: 'transcript' });
  win.mode = 'transcript';
  win.text = '## Transcript\n[00:05] Hello world.\n[00:15] Second cue.';
  win.renderAll();

  const group = win.bodyEl.querySelector('.yt-transcript-font-group');
  const scale = win.bodyEl.querySelector('[data-testid="transcript-font-scale"]');
  const decBtn = win.bodyEl.querySelector('[data-testid="transcript-font-dec"]');
  const incBtn = win.bodyEl.querySelector('[data-testid="transcript-font-inc"]');

  assert.equal(group.getAttribute('data-contrast'), 'high');
  assert.equal(scale.getAttribute('role'), 'meter');
  assert.equal(scale.getAttribute('aria-valuemin'), '11');
  assert.equal(scale.getAttribute('aria-valuemax'), '16');

  incBtn.click();
  assert.equal(group.getAttribute('data-changing'), 'true');
  assert.equal(group.getAttribute('data-last-dir'), 'inc');
  assert.equal(scale.getAttribute('aria-valuenow'), String(win.transcriptFontSize));

  decBtn.click();
  assert.equal(group.getAttribute('data-last-dir'), 'dec');
  assert.equal(scale.getAttribute('aria-valuenow'), String(win.transcriptFontSize));
});
