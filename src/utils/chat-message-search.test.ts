import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildHighlightedMarkdownBlocks,
  buildSearchSnippet,
  findCrossThreadMessageMatches,
  findThreadMessageMatches,
  resolveChatDrawerShortcutAction,
  resolveThreadSearchSummary,
  splitTextBySearchQuery,
  stepThreadSearchMatchIndex,
  type ChatMessage,
  type ChatThread
} from './chat-drawer.ts';

test('splitTextBySearchQuery splits repeated case-insensitive substring matches cleanly', () => {
  assert.deepEqual(splitTextBySearchQuery('Hello World', ''), [
    { text: 'Hello World', isMatch: false, localMatchIndex: -1 }
  ]);
  assert.deepEqual(splitTextBySearchQuery('', 'hello'), []);

  const segs = splitTextBySearchQuery('Foo bar foo and FOO!', 'foo', 2);
  assert.deepEqual(segs, [
    { text: 'Foo', isMatch: true, localMatchIndex: 2 },
    { text: ' bar ', isMatch: false, localMatchIndex: -1 },
    { text: 'foo', isMatch: true, localMatchIndex: 3 },
    { text: ' and ', isMatch: false, localMatchIndex: -1 },
    { text: 'FOO', isMatch: true, localMatchIndex: 4 },
    { text: '!', isMatch: false, localMatchIndex: -1 }
  ]);

  // Non-overlapping scanning on repeating pattern
  const overlap = splitTextBySearchQuery('aaaa', 'aa');
  assert.deepEqual(overlap, [
    { text: 'aa', isMatch: true, localMatchIndex: 0 },
    { text: 'aa', isMatch: true, localMatchIndex: 1 }
  ]);
});

test('buildHighlightedMarkdownBlocks aligns match indices across headings, inline styles, code blocks, links, and tables', () => {
  const md = [
    '## Sodium **Battery** Notes',
    '',
    'See [Battery Guide](https://example.com/battery-url) and `battery_cell`.',
    '',
    '| Metric | Battery |',
    '| --- | --- |',
    '| Cycle | High **battery** life |',
    '',
    '```ts',
    'const batteryPack = true;',
    '```'
  ].join('\n');

  const res = buildHighlightedMarkdownBlocks(md, 'battery');
  // Heading: 1, Link label: 1 (URL ignored), Inline code: 1, Table header: 1, Table cell: 1, Code block: 1 = 6 total
  assert.equal(res.totalMatches, 6);

  const codeBlock = res.blocks.find((b) => b.type === 'code');
  assert.ok(codeBlock && codeBlock.type === 'code');
  const codeMatch = codeBlock.codeSegments.find((s) => s.isMatch);
  assert.equal(codeMatch?.localMatchIndex, 5);
});

test('findThreadMessageMatches indexes multi-turn messages and resolves counts accurately', () => {
  const messages: ChatMessage[] = [
    { id: 'u1', role: 'user', content: 'Compare **RISC-V** with ARM.', timestamp: 100 },
    {
      id: 'm1',
      role: 'model',
      content: 'RISC-V is an open ISA.\n\n- Benefit: **RISC-V** extensibility',
      timestamp: 200
    },
    { id: 'u2', role: 'user', content: 'Thanks!', timestamp: 300 }
  ];

  const empty = findThreadMessageMatches(messages, '   ');
  assert.equal(empty.totalMatches, 0);
  assert.equal(empty.matches.length, 0);

  const found = findThreadMessageMatches(messages, 'risc-v');
  assert.equal(found.totalMatches, 3);
  assert.deepEqual(found.perMessageCounts, {
    u1: { count: 1, startGlobalIndex: 0 },
    m1: { count: 2, startGlobalIndex: 1 }
  });
  assert.deepEqual(found.matches, [
    { msgId: 'u1', msgIndex: 0, role: 'user', localIndex: 0, globalIndex: 0 },
    { msgId: 'm1', msgIndex: 1, role: 'model', localIndex: 0, globalIndex: 1 },
    { msgId: 'm1', msgIndex: 1, role: 'model', localIndex: 1, globalIndex: 2 }
  ]);
});

test('stepThreadSearchMatchIndex wraps cyclically and resolveThreadSearchSummary formats readable counters', () => {
  assert.equal(stepThreadSearchMatchIndex(0, 0, 1), -1);
  assert.equal(stepThreadSearchMatchIndex(0, 3, 1), 1);
  assert.equal(stepThreadSearchMatchIndex(2, 3, 1), 0);
  assert.equal(stepThreadSearchMatchIndex(0, 3, -1), 2);
  assert.equal(stepThreadSearchMatchIndex(1, 3, -1), 0);
  assert.equal(stepThreadSearchMatchIndex(-1, 3, -1), 2);

  assert.equal(resolveThreadSearchSummary(0, 0, ''), '');
  assert.equal(resolveThreadSearchSummary(0, 0, 'battery'), 'No matches');
  assert.equal(resolveThreadSearchSummary(0, 5, 'battery'), '1 of 5');
  assert.equal(resolveThreadSearchSummary(4, 5, 'battery'), '5 of 5');
  assert.equal(resolveThreadSearchSummary(99, 5, 'battery'), '5 of 5');
});

test('Alt+Shift+M resolves toggle_msg_search when drawer is open', () => {
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'M', code: 'KeyM', altKey: true, shiftKey: true, isOpen: true }),
    'toggle_msg_search'
  );
  assert.equal(
    resolveChatDrawerShortcutAction({ key: 'm', code: 'KeyM', altKey: true, shiftKey: true, isOpen: false }),
    'none'
  );
});

test('buildSearchSnippet strips markdown wrappers while keeping inline_code and centers around hit', () => {
  const longText = `${'intro padding text '.repeat(6)}**Important ` +
    '`inline_code` discovery** about caching efficiency.' +
    `${' trailing context words'.repeat(6)}`;
  const res = buildSearchSnippet(longText, 'inline_code', 30);
  assert.ok(res.snippet.startsWith('…'));
  assert.ok(res.snippet.endsWith('…'));
  assert.ok(res.snippet.includes('inline_code'));
  assert.ok(!res.snippet.includes('**'));
  assert.ok(res.segments.some((s) => s.isMatch && s.text === 'inline_code'));
});

test('findCrossThreadMessageMatches groups across threads, skips URL-only hits, and prioritizes active thread', () => {
  const threads: ChatThread[] = [
    {
      id: 't_other',
      title: 'Battery Architecture',
      roleId: 'preset_research',
      createdAt: 100,
      updatedAt: 500,
      messages: [
        { id: 'o1', role: 'user', content: 'Explain caching strategies for audio.', timestamp: 110 },
        { id: 'o2', role: 'model', content: 'Local caching speeds up caching replay significantly.', timestamp: 120 }
      ]
    },
    {
      id: 't_active',
      title: 'Current Chat',
      roleId: 'preset_research',
      createdAt: 200,
      updatedAt: 400,
      messages: [
        { id: 'a1', role: 'model', content: 'One caching note here.', timestamp: 210 }
      ]
    },
    {
      id: 't_url_only',
      title: 'Links Only',
      roleId: 'preset_research',
      createdAt: 300,
      updatedAt: 600,
      messages: [
        { id: 'u1', role: 'model', content: 'Read [the docs](https://example.com/caching-guide).', timestamp: 310 }
      ]
    }
  ];

  const empty = findCrossThreadMessageMatches(threads, '  ');
  assert.equal(empty.totalMatches, 0);
  assert.equal(empty.groups.length, 0);

  const res = findCrossThreadMessageMatches(threads, 'caching', { activeThreadId: 't_active' });
  assert.equal(res.totalMatches, 4);
  assert.equal(res.totalMessages, 3);
  assert.deepEqual(
    res.groups.map((g) => g.threadId),
    ['t_active', 't_other']
  );
  assert.equal(res.groups[0].totalMatches, 1);
  assert.equal(res.groups[1].totalMatches, 3);
  assert.equal(res.groups[1].hits.length, 2);
});

