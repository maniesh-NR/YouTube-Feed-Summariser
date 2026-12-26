import assert from 'node:assert/strict';
import test from 'node:test';
import {
  isSafeMarkdownUrl,
  parseInlineMarkdown,
  parseMarkdownBlocks,
  splitMarkdownTableCells
} from './chat-markdown.ts';

test('isSafeMarkdownUrl permits only credential-free http/https URLs', () => {
  assert.equal(isSafeMarkdownUrl('https://example.com/docs?a=1'), 'https://example.com/docs?a=1');
  assert.equal(isSafeMarkdownUrl('http://localhost:3000/test'), 'http://localhost:3000/test');
  assert.equal(isSafeMarkdownUrl('javascript:alert(1)'), null);
  assert.equal(isSafeMarkdownUrl('JAVASCRIPT:void(0)'), null);
  assert.equal(isSafeMarkdownUrl('data:text/html,<script>alert(1)</script>'), null);
  assert.equal(isSafeMarkdownUrl('vbscript:msgbox(1)'), null);
  assert.equal(isSafeMarkdownUrl('//evil.example/path'), null);
  assert.equal(isSafeMarkdownUrl('https://user:pass@example.com'), null);
  assert.equal(isSafeMarkdownUrl('not a url'), null);
  assert.equal(isSafeMarkdownUrl(''), null);
});

test('parseMarkdownBlocks parses fenced code blocks, headings, lists, blockquotes, and hr', () => {
  const sample = [
    '# Title',
    '',
    'Intro line',
    'Second line',
    '',
    '> Quote line 1',
    '> Quote line 2',
    '',
    '- alpha',
    '- beta',
    '',
    '3. third',
    '4. fourth',
    '',
    '---',
    '',
    '```ts',
    'const x = 1;',
    'console.log(x);',
    '```'
  ].join('\n');

  const blocks = parseMarkdownBlocks(sample);
  assert.deepEqual(blocks[0], { type: 'heading', level: 1, text: 'Title' });
  assert.deepEqual(blocks[1], { type: 'spacer' });
  assert.deepEqual(blocks[2], { type: 'paragraph', lines: ['Intro line', 'Second line'] });
  assert.deepEqual(blocks[4], { type: 'blockquote', lines: ['Quote line 1', 'Quote line 2'] });
  assert.deepEqual(blocks[6], { type: 'ul', items: ['alpha', 'beta'] });
  assert.deepEqual(blocks[8], { type: 'ol', items: ['third', 'fourth'], start: 3 });
  assert.deepEqual(blocks[10], { type: 'hr' });
  assert.deepEqual(blocks[12], {
    type: 'code',
    lang: 'ts',
    code: 'const x = 1;\nconsole.log(x);',
    closed: true
  });
});

test('parseMarkdownBlocks parses GFM pipe tables with column alignments and code-safe cell splitting', () => {
  const tableMd = [
    'Summary before table',
    '| Feature | Support | Notes |',
    '| :--- | :---: | ---: |',
    '| `a \\| b` | **Yes** | 100% |',
    '| Checklists | ~~Beta~~ | Pending |'
  ].join('\n');

  const blocks = parseMarkdownBlocks(tableMd);
  assert.deepEqual(blocks[0], { type: 'paragraph', lines: ['Summary before table'] });
  assert.deepEqual(blocks[1], {
    type: 'table',
    headers: ['Feature', 'Support', 'Notes'],
    alignments: ['left', 'center', 'right'],
    rows: [
      ['`a | b`', '**Yes**', '100%'],
      ['Checklists', '~~Beta~~', 'Pending']
    ]
  });
});

test('splitMarkdownTableCells handles short/uneven rows and escaped pipes inside code spans', () => {
  assert.deepEqual(splitMarkdownTableCells('| `foo | bar` | baz |'), ['`foo | bar`', 'baz']);
  const padded = parseMarkdownBlocks('| A | B | C |\n| --- | --- | --- |\n| only-one |');
  assert.deepEqual(padded[0], {
    type: 'table',
    headers: ['A', 'B', 'C'],
    alignments: ['none', 'none', 'none'],
    rows: [['only-one', '', '']]
  });
});

test('parseMarkdownBlocks parses GFM task checklists separately from plain bullet lists', () => {
  const md = [
    '- [ ] Open task',
    '- [x] Completed item',
    '- [X] Also checked',
    '- Regular bullet after checklist'
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.deepEqual(blocks[0], {
    type: 'checklist',
    items: [
      { checked: false, text: 'Open task' },
      { checked: true, text: 'Completed item' },
      { checked: true, text: 'Also checked' }
    ]
  });
  assert.deepEqual(blocks[1], {
    type: 'ul',
    items: ['Regular bullet after checklist']
  });
});

test('parseMarkdownBlocks handles unclosed streaming fenced code blocks safely', () => {
  const partial = '```python\ndef hi():\n    return 42';
  const blocks = parseMarkdownBlocks(partial);
  assert.deepEqual(blocks, [
    {
      type: 'code',
      lang: 'python',
      code: 'def hi():\n    return 42',
      closed: false
    }
  ]);
});

test('parseMarkdownBlocks normalizes CRLF and strips trailing spacers', () => {
  const blocks = parseMarkdownBlocks('Hello\r\n\r\n');
  assert.deepEqual(blocks, [{ type: 'paragraph', lines: ['Hello'] }]);
});

test('parseInlineMarkdown parses bold, italic, strikethrough, inline code, and safe/unsafe links', () => {
  const tokens = parseInlineMarkdown(
    'Try **bold**, *italic*, ~~old~~, `x * 2`, [Docs](https://example.com), and [Click](javascript:alert(1)).'
  );
  assert.deepEqual(tokens, [
    { type: 'text', value: 'Try ' },
    { type: 'bold', value: 'bold' },
    { type: 'text', value: ', ' },
    { type: 'italic', value: 'italic' },
    { type: 'text', value: ', ' },
    { type: 'strike', value: 'old' },
    { type: 'text', value: ', ' },
    { type: 'code', value: 'x * 2' },
    { type: 'text', value: ', ' },
    { type: 'link', label: 'Docs', href: 'https://example.com/' },
    { type: 'text', value: ', and ' },
    { type: 'text', value: 'Click' },
    { type: 'text', value: '.' }
  ]);
});

test('parseInlineMarkdown handles unmatched markers and multiplication signs gracefully', () => {
  assert.deepEqual(parseInlineMarkdown('2 * 3 * 4 = 24 and **unclosed and ~~partial'), [
    { type: 'text', value: '2 * 3 * 4 = 24 and **unclosed and ~~partial' }
  ]);
});
