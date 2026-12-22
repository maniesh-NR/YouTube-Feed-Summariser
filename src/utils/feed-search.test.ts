import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FEED_SEARCH_PREFS,
  collectFeedTopics,
  filterAndSortMockVideos,
  filterMockVideos,
  hasActiveFeedSearchPrefs,
  looksClickbaitTitle,
  matchesFeedTypeFilter,
  normalizeFeedSearchPrefs,
  normalizeFeedSearchTerms,
  normalizeFeedSortOption,
  normalizeFeedTypeFilter,
  parseDurationSecondsFallback,
  parseViewsCount,
  type SearchableFeedVideo
} from './feed-search';

const SAMPLE_VIDEOS: SearchableFeedVideo[] = [
  {
    id: 'v1',
    title: 'THIS CHANGES EVERYTHING! Intel & AMD are FINISHED!',
    originalTitle: 'THIS CHANGES EVERYTHING! Intel & AMD are FINISHED!',
    dearrowTitle: 'New RISC-V 128-Core Server Processor Announced',
    aiTitle: 'RISC-V 128-Core Server Chip Architecture Overview',
    channel: 'Tech Frontier',
    badge: 'Hardware',
    views: '1.4M views • 2 days ago',
    duration: '12:00',
    durationSeconds: 720,
    heatmapMarkers: [{ startMs: 60000, durationMs: 30000, intensityScore: 0.9 }]
  },
  {
    id: 'v2',
    title: "NASA's Webb Telescope Just Found Something TERRIFYING!",
    originalTitle: "NASA's Webb Telescope Just Found Something TERRIFYING!",
    dearrowTitle: 'JWST Detects Carbon Molecules in Exoplanet K2-18b',
    aiTitle: 'Webb Telescope Spectroscopy of Exoplanet K2-18b',
    channel: 'Astro Science',
    badge: 'Astrophysics',
    views: '850K views • 5 days ago',
    duration: '48:30',
    durationSeconds: 2910
  },
  {
    id: 'v3',
    title: 'Dua Lipa - Levitating (Official Music Video)',
    originalTitle: 'Dua Lipa - Levitating (Official Music Video)',
    channel: 'Dua Lipa VEVO',
    badge: 'Official Artist Channel',
    views: '920M views • 3 years ago',
    duration: '03:50',
    durationSeconds: 230,
    isMusic: true
  },
  {
    id: 'v4',
    title: 'Synthetic Rain City Walk',
    originalTitle: 'Synthetic Rain City Walk',
    aiTitle: 'Ambient neon city walk generated with AI video tools',
    channel: 'Pixel Lab',
    badge: 'Hardware',
    views: '12,400 views • 1 week ago',
    duration: '1:05:10',
    isAiGenerated: true
  }
];

test('normalizeFeedSearchTerms trims, lowercases, and splits whitespace terms', () => {
  assert.deepEqual(normalizeFeedSearchTerms('   '), []);
  assert.deepEqual(normalizeFeedSearchTerms('  Webb   ASTRO '), ['webb', 'astro']);
});

test('filterMockVideos returns all videos for blank or whitespace queries', () => {
  assert.equal(filterMockVideos(SAMPLE_VIDEOS, '').length, 4);
  assert.equal(filterMockVideos(SAMPLE_VIDEOS, '   \t  ').length, 4);
});

test('filterMockVideos matches case-insensitively across titles, channel, and badge', () => {
  assert.deepEqual(
    filterMockVideos(SAMPLE_VIDEOS, 'risc-v').map((v) => v.id),
    ['v1']
  );
  assert.deepEqual(
    filterMockVideos(SAMPLE_VIDEOS, 'spectroscopy').map((v) => v.id),
    ['v2']
  );
  assert.deepEqual(
    filterMockVideos(SAMPLE_VIDEOS, 'DUA LIPA').map((v) => v.id),
    ['v3']
  );
  assert.deepEqual(
    filterMockVideos(SAMPLE_VIDEOS, 'astrophysics').map((v) => v.id),
    ['v2']
  );
});

test('filterMockVideos requires all multi-word terms to match across video metadata', () => {
  assert.deepEqual(
    filterMockVideos(SAMPLE_VIDEOS, 'webb astro').map((v) => v.id),
    ['v2']
  );
  assert.deepEqual(
    filterMockVideos(SAMPLE_VIDEOS, 'intel hardware').map((v) => v.id),
    ['v1']
  );
  assert.deepEqual(
    filterMockVideos(SAMPLE_VIDEOS, 'webb hardware').map((v) => v.id),
    []
  );
});

test('filterMockVideos returns empty array when no videos match', () => {
  assert.deepEqual(filterMockVideos(SAMPLE_VIDEOS, 'nonexistent-topic-xyz'), []);
});

test('normalizeFeedSearchPrefs sanitizes invalid payloads and caps query length', () => {
  assert.deepEqual(normalizeFeedSearchPrefs(null), DEFAULT_FEED_SEARCH_PREFS);
  assert.deepEqual(normalizeFeedSearchPrefs([]), DEFAULT_FEED_SEARCH_PREFS);
  assert.equal(normalizeFeedSortOption('invalid_sort'), 'default');
  assert.equal(normalizeFeedSortOption(' views_desc '), 'views_desc');
  assert.equal(normalizeFeedTypeFilter('bogus'), 'all');
  assert.equal(normalizeFeedTypeFilter('dearrow'), 'dearrow');

  const sanitized = normalizeFeedSearchPrefs({
    query: 'x'.repeat(250),
    sortBy: 'duration_desc',
    topic: '  Hardware  ',
    typeFilter: 'ai_generated'
  });
  assert.equal(sanitized.query.length, 200);
  assert.equal(sanitized.sortBy, 'duration_desc');
  assert.equal(sanitized.topic, 'Hardware');
  assert.equal(sanitized.typeFilter, 'ai_generated');
});

test('hasActiveFeedSearchPrefs detects query, topic, typeFilter, and sort changes', () => {
  assert.equal(hasActiveFeedSearchPrefs({ ...DEFAULT_FEED_SEARCH_PREFS }), false);
  assert.equal(hasActiveFeedSearchPrefs({ ...DEFAULT_FEED_SEARCH_PREFS, query: '   ' }), false);
  assert.equal(hasActiveFeedSearchPrefs({ ...DEFAULT_FEED_SEARCH_PREFS, query: 'webb' }), true);
  assert.equal(hasActiveFeedSearchPrefs({ ...DEFAULT_FEED_SEARCH_PREFS, sortBy: 'views_desc' }), true);
  assert.equal(hasActiveFeedSearchPrefs({ ...DEFAULT_FEED_SEARCH_PREFS, topic: 'Hardware' }), true);
  assert.equal(hasActiveFeedSearchPrefs({ ...DEFAULT_FEED_SEARCH_PREFS, typeFilter: 'music' }), true);
});

test('parseViewsCount and parseDurationSecondsFallback parse human-readable strings', () => {
  assert.equal(parseViewsCount('1.4M views • 2 days ago'), 1_400_000);
  assert.equal(parseViewsCount('850K views'), 850_000);
  assert.equal(parseViewsCount('2.5B views'), 2_500_000_000);
  assert.equal(parseViewsCount('12,400 views'), 12_400);
  assert.equal(parseViewsCount(undefined), 0);

  assert.equal(parseDurationSecondsFallback({ id: 'a', title: 'a', channel: 'c', badge: 'b', durationSeconds: 95 }), 95);
  assert.equal(parseDurationSecondsFallback({ id: 'b', title: 'b', channel: 'c', badge: 'b', duration: '03:50' }), 230);
  assert.equal(parseDurationSecondsFallback({ id: 'c', title: 'c', channel: 'c', badge: 'b', duration: '1:05:10' }), 3910);
  assert.equal(parseDurationSecondsFallback({ id: 'd', title: 'd', channel: 'c', badge: 'b', duration: 'bad' }), 0);
});

test('looksClickbaitTitle, collectFeedTopics, and matchesFeedTypeFilter classify videos accurately', () => {
  assert.equal(looksClickbaitTitle('THIS CHANGES EVERYTHING! Intel & AMD are FINISHED!'), true);
  assert.equal(looksClickbaitTitle('Why this fails!!'), true);
  assert.equal(looksClickbaitTitle('Calm engineering talk on distributed consensus'), false);

  assert.deepEqual(collectFeedTopics(SAMPLE_VIDEOS), ['Astrophysics', 'Hardware', 'Official Artist Channel']);

  assert.equal(matchesFeedTypeFilter(SAMPLE_VIDEOS[0], 'dearrow'), true);
  assert.equal(matchesFeedTypeFilter(SAMPLE_VIDEOS[2], 'dearrow'), false);
  assert.equal(matchesFeedTypeFilter(SAMPLE_VIDEOS[3], 'ai_generated'), true);
  assert.equal(matchesFeedTypeFilter(SAMPLE_VIDEOS[2], 'music'), true);
  assert.equal(matchesFeedTypeFilter(SAMPLE_VIDEOS[0], 'has_heatmap'), true);
  assert.equal(matchesFeedTypeFilter(SAMPLE_VIDEOS[1], 'has_heatmap'), false);
  assert.equal(matchesFeedTypeFilter(SAMPLE_VIDEOS[0], 'clickbait'), true);
  assert.equal(matchesFeedTypeFilter(SAMPLE_VIDEOS[3], 'clickbait'), false);
});

test('filterAndSortMockVideos combines topic, type, keyword filters and all sort options', () => {
  assert.deepEqual(
    filterAndSortMockVideos(SAMPLE_VIDEOS, { sortBy: 'views_desc' }).map((v) => v.id),
    ['v3', 'v1', 'v2', 'v4']
  );
  assert.deepEqual(
    filterAndSortMockVideos(SAMPLE_VIDEOS, { sortBy: 'duration_desc' }).map((v) => v.id),
    ['v4', 'v2', 'v1', 'v3']
  );
  assert.deepEqual(
    filterAndSortMockVideos(SAMPLE_VIDEOS, { sortBy: 'duration_asc' }).map((v) => v.id),
    ['v3', 'v1', 'v2', 'v4']
  );
  assert.deepEqual(
    filterAndSortMockVideos(SAMPLE_VIDEOS, { sortBy: 'title_asc' }).map((v) => v.id),
    ['v3', 'v2', 'v4', 'v1']
  );
  assert.deepEqual(
    filterAndSortMockVideos(SAMPLE_VIDEOS, { sortBy: 'channel_asc' }).map((v) => v.id),
    ['v2', 'v3', 'v4', 'v1']
  );
  assert.deepEqual(
    filterAndSortMockVideos(SAMPLE_VIDEOS, { topic: 'Hardware', typeFilter: 'dearrow', query: 'risc' }).map((v) => v.id),
    ['v1']
  );
  assert.deepEqual(
    filterAndSortMockVideos(SAMPLE_VIDEOS, { topic: 'Hardware', typeFilter: 'music' }),
    []
  );
});
