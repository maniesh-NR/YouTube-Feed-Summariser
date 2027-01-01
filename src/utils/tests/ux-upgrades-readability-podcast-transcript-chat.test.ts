import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildFilteredTranscriptCopyText,
  splitTextByHighlightTokens
} from '../userscript-helpers';
import {
  buildReadabilitySectionCopyText,
  computeReadabilityScrollProgress,
  extractReadabilitySections
} from '../../components/readability/readability-theme';
import { buildSearchSnippet, filterChatThreads, type ChatThread } from '../chat-drawer';
import { loadUserscriptVmHarness } from './vm-harness';

test('Readability section jump bar and scroll reading progress work across Simulator and Userscript VM', () => {
  const blocks = [
    { type: 'heading', text: 'Overview' },
    { type: 'paragraph', text: 'Intro paragraph.' },
    { type: 'heading', text: 'Key Metrics' },
    { type: 'bullet', text: 'Efficiency rose 18%.' },
    { type: 'heading', text: '   ' }
  ];

  const simSections = extractReadabilitySections(blocks);
  assert.deepEqual(simSections, [
    { index: 0, text: 'Overview', id: 'yt-rd-sec-0' },
    { index: 2, text: 'Key Metrics', id: 'yt-rd-sec-2' }
  ]);
  assert.equal(computeReadabilityScrollProgress({ scrollTop: 0, scrollHeight: 1200, clientHeight: 400 }), 0);
  assert.equal(computeReadabilityScrollProgress({ scrollTop: 400, scrollHeight: 1200, clientHeight: 400 }), 50);
  assert.equal(computeReadabilityScrollProgress({ scrollTop: 800, scrollHeight: 1200, clientHeight: 400 }), 100);
  assert.equal(computeReadabilityScrollProgress({ scrollTop: 0, scrollHeight: 350, clientHeight: 400 }), 100);
  assert.ok(buildReadabilitySectionCopyText(blocks, 0).includes('## Overview'));

  const { u, ctx } = loadUserscriptVmHarness();
  const vmSections = JSON.parse(JSON.stringify(u.extractReadabilitySections(blocks)));
  assert.deepEqual(vmSections, simSections);
  assert.equal(u.computeReadabilityScrollProgress({ scrollTop: 400, scrollHeight: 1200, clientHeight: 400 }), 50);

  const win = u.openForVideo({ videoId: 'vid_rd_toc', title: 'Reader TOC', mode: 'summary' });
  win.mode = 'summary';
  win.status = 'done';
  win.text = [
    '## Executive Summary',
    'Core synthesis line.',
    '## Technical Appendix',
    'Detailed benchmark comparison.'
  ].join('\n');
  win.toggleReadability(true);

  const tocBar = win.bodyEl.querySelector('[data-testid="readability-toc-bar"]');
  const tocItems = win.bodyEl.querySelectorAll('[data-testid="readability-toc-item"]');
  const progressBar = win.bodyEl.querySelector('[data-testid="readability-progress-bar"]');
  const progressPct = win.bodyEl.querySelector('[data-testid="readability-progress-pct"]');
  assert.ok(tocBar && tocItems.length === 2 && progressBar && progressPct);

  let scrolledTargetSec = '';
  const targetSecEl = win.bodyEl.querySelector('[data-readability-sec="2"]') || win.bodyEl.querySelectorAll('[data-readability-sec]')[1];
  assert.ok(targetSecEl);
  targetSecEl.scrollIntoView = () => {
    scrolledTargetSec = targetSecEl.getAttribute('data-readability-sec') || 'scrolled';
  };
  tocItems[1].click();
  assert.equal(tocItems[1].getAttribute('aria-current'), 'true');
  assert.equal(tocItems[0].getAttribute('aria-current'), null);
  assert.ok(scrolledTargetSec.length > 0, 'Clicking TOC item scrolls target section into view');

  win.readabilityContainer.scrollTop = 300;
  win.readabilityContainer.scrollHeight = 900;
  win.readabilityContainer.clientHeight = 300;
  win.readabilityContainer.dispatchEvent(new ctx.Event('scroll'));
  assert.equal(progressBar.style.width, '50%');
  assert.equal(progressPct.textContent, '50% read');

  const root = process.cwd();
  const simReadabilitySrc =
    fs.readFileSync(path.join(root, 'src/components/ReadabilityModal.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(root, 'src/components/readability/ReadabilityControlsBar.tsx'), 'utf8');
  for (const tid of ['readability-toc-bar', 'readability-toc-item', 'readability-progress-bar', 'readability-progress-pct']) {
    assert.equal(simReadabilitySrc.includes(tid), true, `Simulator readability includes ${tid}`);
  }
});

test('Podcast search shows count chip, keeps 0/0 empty nav with disabled arrows, and steps matches safely', () => {
  const { u } = loadUserscriptVmHarness({ locationHref: 'https://www.youtube.com/watch?v=vid_pod_cnt' });
  const win = u.openForVideo({ videoId: 'vid_pod_cnt', title: 'Podcast Count Test', mode: 'podcast' });
  win.mode = 'podcast';
  win.podcastEpisode = {
    id: 'ep_cnt',
    title: 'Fusion Cells',
    turns: [
      { id: 't1', speaker: 'Maya', role: 'Host', voiceName: 'Aoede', pitch: 1, text: 'Solid-state battery breakthroughs start here.', timestampSec: 10 },
      { id: 't2', speaker: 'Devon', role: 'Analyst', voiceName: 'Charon', pitch: 1, text: 'Commercial scaling faces cost barriers.', timestampSec: 40 },
      { id: 't3', speaker: 'Maya', role: 'Host', voiceName: 'Aoede', pitch: 1, text: 'Solid-state packs double range safely.', timestampSec: 90 }
    ]
  };
  win.renderBody();

  const countChip = () => win.bodyEl.querySelector('[data-testid="podcast-search-count"]');
  const matchNav = () => win.bodyEl.querySelector('[data-testid="podcast-match-nav"]');
  const navLabel = () => win.bodyEl.querySelector('[data-testid="podcast-match-nav-label"]');
  const prevBtn = () => win.bodyEl.querySelector('[data-testid="podcast-match-prev"]');
  const nextBtn = () => win.bodyEl.querySelector('[data-testid="podcast-match-next"]');
  const searchInput = win.bodyEl.querySelector('.yt-podcast-search-input');

  assert.equal(countChip().textContent, '3 turns');
  assert.equal(matchNav().style.display, 'none');

  searchInput.value = 'solid-state';
  searchInput.dispatchEvent({ type: 'input', target: searchInput, preventDefault() {} });
  assert.equal(countChip().textContent, '2 of 3');
  assert.equal(matchNav().style.display, 'inline-flex');
  assert.equal(matchNav().classList.contains('empty'), false);
  assert.equal(navLabel().textContent, '1/2');
  assert.equal(prevBtn().disabled, false);
  assert.equal(nextBtn().disabled, false);

  assert.equal(win.bodyEl.querySelector('.yt-podcast-turn[data-active-match="true"]')?.getAttribute('data-turn-idx'), '0');
  nextBtn().click();
  assert.equal(navLabel().textContent, '2/2');
  assert.equal(win.bodyEl.querySelector('.yt-podcast-turn[data-active-match="true"]')?.getAttribute('data-turn-idx'), '2');
  prevBtn().click();
  assert.equal(navLabel().textContent, '1/2');
  assert.equal(win.bodyEl.querySelector('.yt-podcast-turn[data-active-match="true"]')?.getAttribute('data-turn-idx'), '0');

  searchInput.value = 'nonexistent_token_xyz';
  searchInput.dispatchEvent({ type: 'input', target: searchInput, preventDefault() {} });
  assert.equal(countChip().textContent, '0 of 3');
  assert.equal(matchNav().style.display, 'inline-flex');
  assert.equal(matchNav().classList.contains('empty'), true);
  assert.equal(navLabel().textContent, '0/0');
  assert.equal(prevBtn().disabled, true);
  assert.equal(nextBtn().disabled, true);

  const root = process.cwd();
  const filterBarSrc = fs.readFileSync(path.join(root, 'src/components/podcast-studio/PodcastFilterBar.tsx'), 'utf8');
  const listSrc = fs.readFileSync(path.join(root, 'src/components/podcast-studio/PodcastDialogueList.tsx'), 'utf8');
  assert.equal(filterBarSrc.includes('data-testid="podcast-search-count"'), true);
  assert.equal(filterBarSrc.includes('data-testid="podcast-match-nav-label"'), true);
  assert.equal(filterBarSrc.includes("'0/0'"), true);
  assert.equal(listSrc.includes('data-active-match='), true);
});

test('Copy filtered transcript button copies filtered lines with accurate live count and Simulator parity', () => {
  const sampleTx = [
    '## Transcript',
    '[00:05] Quantum error correction overview.',
    '[00:25] Sponsored by NordVPN use promo code SAVE20.',
    '[00:45] Logical qubits beat physical qubits.'
  ].join('\n');

  const queryOnly = buildFilteredTranscriptCopyText(sampleTx, 'qubits', { filterOnly: false, hidePromos: true });
  assert.equal(queryOnly.lineCount, 1);
  assert.equal(queryOnly.text, '[00:45] Logical qubits beat physical qubits.');

  const noSponsorOnly = buildFilteredTranscriptCopyText(sampleTx, '', { filterOnly: false, hidePromos: true });
  assert.equal(noSponsorOnly.lineCount, 3);
  assert.equal(noSponsorOnly.text.includes('NordVPN'), false);

  const clipboardWrites: string[] = [];
  const { u, ctx, win: vmWin } = loadUserscriptVmHarness({
    gmValues: {
      'trn:vid_tx_copy': {
        videoId: 'vid_tx_copy',
        title: 'Quantum Copy Test',
        text: sampleTx,
        model: 'gemini-3.5-flash-lite',
        ts: Date.now()
      }
    }
  });
  ctx.GM_setClipboard = (text: string) => {
    clipboardWrites.push(String(text));
  };
  vmWin.navigator.clipboard = {
    writeText: async (text: string) => {
      clipboardWrites.push(String(text));
    }
  };
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.buildFilteredTranscriptCopyText(sampleTx, 'qubits', { filterOnly: false, hidePromos: true }))),
    queryOnly
  );

  const win = u.openForVideo({ videoId: 'vid_tx_copy', title: 'Quantum Copy Test', mode: 'transcript' });
  win.mode = 'transcript';
  win.text = sampleTx;
  win.status = 'done';
  win.transcriptHideSponsors = false;
  win.renderAll();

  const copyFilteredBtn = win.bodyEl.querySelector('[data-testid="transcript-copy-filtered-btn"]');
  assert.ok(copyFilteredBtn);
  assert.equal(copyFilteredBtn.style.display, 'none', 'Hidden when no query or sponsor filter is active');

  win.transcriptSearchQuery = 'Quantum';
  win.refreshTranscriptBody();
  assert.equal(copyFilteredBtn.style.display, 'inline-flex');
  assert.equal(copyFilteredBtn.disabled, false);
  assert.ok(copyFilteredBtn.textContent.includes('Copy filtered (1)'));

  const beforeWrites = clipboardWrites.length;
  copyFilteredBtn.click();
  assert.equal(clipboardWrites.length, beforeWrites + 1);
  assert.equal(clipboardWrites[clipboardWrites.length - 1], '[00:05] Quantum error correction overview.');

  win.transcriptSearchQuery = 'unmatched_query_term';
  win.refreshTranscriptBody();
  assert.equal(copyFilteredBtn.disabled, true);
  assert.ok(copyFilteredBtn.textContent.includes('Copy filtered (0)'));

  const root = process.cwd();
  const txToolbarSrc = fs.readFileSync(path.join(root, 'src/components/summary-window/TranscriptToolbar.tsx'), 'utf8');
  const txTabSrc = fs.readFileSync(path.join(root, 'src/components/summary-window/TranscriptTabSection.tsx'), 'utf8');
  assert.equal(txToolbarSrc.includes('data-testid="transcript-copy-filtered-btn"'), true);
  assert.equal(txTabSrc.includes('buildFilteredTranscriptCopyText'), true);
});

test('Chat drawer thread search match list highlights matched text across Simulator components', () => {
  const threads: ChatThread[] = [
    {
      id: 'th1',
      title: 'Fusion Reactor Notes',
      roleId: 'default',
      videoTitle: 'Tokamak Coil Design',
      pinned: true,
      createdAt: 1000,
      updatedAt: 2000,
      messages: [
        { id: 'm1', role: 'user', content: 'How do plasma magnets confine heat?', timestamp: 1500 }
      ]
    },
    {
      id: 'th2',
      title: 'Cooking Notes',
      roleId: 'default',
      videoTitle: 'Sourdough Basics',
      createdAt: 1000,
      updatedAt: 1200,
      messages: [{ id: 'm2', role: 'user', content: 'Starter hydration ratio', timestamp: 1100 }]
    }
  ];

  const matched = filterChatThreads(threads, 'plasma');
  assert.equal(matched.length, 1);
  assert.equal(matched[0].id, 'th1');
  const snippet = buildSearchSnippet(matched[0].messages[0].content, 'plasma', 36).snippet;
  assert.equal(splitTextByHighlightTokens(snippet, 'plasma').some((s) => s.match && s.text.toLowerCase() === 'plasma'), true);

  const root = process.cwd();
  const matchListSrc = fs.readFileSync(path.join(root, 'src/components/chat-drawer/ChatThreadMatchList.tsx'), 'utf8');
  const threadBarSrc = fs.readFileSync(path.join(root, 'src/components/chat-drawer/ChatThreadBar.tsx'), 'utf8');
  const crossSrc = fs.readFileSync(path.join(root, 'src/components/chat-drawer/ChatCrossThreadSearchResults.tsx'), 'utf8');

  assert.equal(threadBarSrc.includes('ChatThreadMatchList'), true);
  assert.equal(matchListSrc.includes('data-testid="chat-thread-match-list"'), true);
  assert.equal(matchListSrc.includes('data-testid="chat-thread-match-item"'), true);
  assert.equal(matchListSrc.includes('data-testid="chat-thread-match-empty"'), true);
  assert.equal(matchListSrc.includes('data-testid="chat-thread-search-highlight"'), true);
  assert.equal(crossSrc.includes('data-testid="chat-thread-search-highlight"'), true);
});
