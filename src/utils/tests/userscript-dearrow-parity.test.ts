import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  isRelevantMutationSignal,
  cleanDeArrowEmojis,
  cleanDeArrowUnformattedTitle,
  cleanDeArrowPunctuation,
  formatDeArrowTitle,
  classifyDeArrowDomState
} from '../userscript-helpers';
import { wrapAuthorizedUserscriptSource } from './vm-harness';

test('DeArrow formatting helpers & DOM state classifier handle real DeArrow states + AUD-08 VM parity', () => {
  // 1. Formatting & cleaning
  assert.equal(cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'), 'New RISC-V Chip');
  assert.equal(cleanDeArrowUnformattedTitle('>New >Title'), 'New Title');
  assert.equal(cleanDeArrowPunctuation('What changed?!'), 'What changed?');
  assert.equal(cleanDeArrowPunctuation('WAIT FOR U.S.'), 'WAIT FOR U.S.');
  assert.equal(
    formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' }),
    'Insane RISC-V CPU benchmark results'
  );
  assert.equal(
    formatDeArrowTitle('New RISC-V 128-Core Server Processor Announced', { formatMode: 'clean' }),
    'New RISC-V 128-Core Server Processor Announced'
  );

  // 2. DOM classification states
  const activeCustom = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: 'Clean Community Title',
    cbCustomTitleHidden: false,
    originalTitleText: 'SHOCKING CLICKBAIT!',
    originalTitleHidden: true,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: false
  });
  assert.equal(activeCustom.hasDeArrowTitle, true);
  assert.equal(activeCustom.reason, 'custom_title_active');
  assert.equal(activeCustom.detectedDeArrowTitle, 'Clean Community Title');
  assert.equal(activeCustom.detectedOriginalTitle, 'SHOCKING CLICKBAIT!');

  const toggledOriginal = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: 'Clean Community Title',
    cbCustomTitleHidden: true,
    originalTitleText: 'SHOCKING CLICKBAIT!',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show DeArrow Title'
  });
  assert.equal(toggledOriginal.hasDeArrowTitle, true);
  assert.equal(toggledOriginal.reason, 'custom_title_toggled_original');
  assert.equal(toggledOriginal.isShowingOriginalOverlay, true);

  const thumbOnlyEmpty = classifyDeArrowDomState({
    hasCbCustomTitle: true,
    cbCustomTitleText: '',
    cbCustomTitleHidden: true,
    originalTitleText: 'Battery Breakthrough Review',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show Formatted'
  });
  assert.equal(thumbOnlyEmpty.hasDeArrowTitle, false);
  assert.equal(thumbOnlyEmpty.reason, 'thumbnail_only_empty_custom');

  const thumbOnlyMarker = classifyDeArrowDomState({
    hasCbCustomTitle: false,
    cbCustomTitleText: '',
    cbCustomTitleHidden: false,
    originalTitleText: 'Battery Breakthrough Review',
    originalTitleHidden: false,
    hasTitleButtonContainer: true,
    hasShowOriginalButton: true,
    hasOriginalShownClass: true,
    showOriginalTitleAttr: 'Show Formatted'
  });
  assert.equal(thumbOnlyMarker.hasDeArrowTitle, false);
  assert.equal(thumbOnlyMarker.reason, 'thumbnail_only_formatted_marker');

  // 3. style/class mutation signal filtering
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false }),
    false
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );
  assert.equal(
    isRelevantMutationSignal({ type: 'attributes', attributeName: 'class', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );

  // 4. AUD-08 VM Parity check
  const source = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const makeStub = (tag = 'div'): any => ({
    tagName: tag.toUpperCase(),
    style: {},
    dataset: {},
    children: [],
    childNodes: [],
    classList: { add: () => {}, remove: () => {}, contains: () => false, toggle: () => false },
    setAttribute: () => {},
    getAttribute: () => null,
    hasAttribute: () => false,
    removeAttribute: () => {},
    appendChild: (c: any) => c,
    insertBefore: (c: any) => c,
    remove: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    querySelector: () => null,
    querySelectorAll: () => [],
    closest: () => null,
    attachShadow: () => makeStub('shadow-root')
  });
  const doc: any = {
    readyState: 'complete',
    documentElement: makeStub('html'),
    head: makeStub('head'),
    body: makeStub('body'),
    createElement: (t: string) => makeStub(t),
    createElementNS: (_: string, t: string) => makeStub(t),
    createTextNode: (t: string) => ({ nodeType: 3, textContent: t }),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    removeEventListener: () => {}
  };
  const win: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: doc
  };
  win.window = win;
  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setTimeout(fn, ms);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number) => {
      const h = setInterval(fn, ms);
      h?.unref?.();
      return h;
    },
    clearInterval,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (_k: string, d: any) => d,
    GM_setValue: () => {},
    GM_deleteValue: () => {},
    GM_listValues: () => [],
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: () => {}
  };
  vm.createContext(ctx);
  vm.runInContext(wrapAuthorizedUserscriptSource(source), ctx, { filename: 'youtube-feed-summariser.user.js' });
  const u = win.__yt_summariser_test;

  assert.equal(u.cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'), cleanDeArrowEmojis('🔥 New RISC-V Chip 🚀'));
  assert.equal(u.cleanDeArrowPunctuation('What changed?!'), cleanDeArrowPunctuation('What changed?!'));
  assert.equal(
    u.formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' }),
    formatDeArrowTitle('🔥 INSANE RISC-V CPU BENCHMARK RESULTS!!!', { formatMode: 'sentence' })
  );
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.classifyDeArrowDomState({
      hasCbCustomTitle: true,
      cbCustomTitleText: 'Clean Community Title',
      cbCustomTitleHidden: false,
      originalTitleText: 'SHOCKING CLICKBAIT!',
      originalTitleHidden: true,
      hasTitleButtonContainer: true,
      hasShowOriginalButton: true,
      hasOriginalShownClass: false
    }))),
    activeCustom
  );
  assert.equal(
    u.isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: false, inTitleOrDeArrowSubtree: true }),
    true
  );
  assert.equal(
    u.isRelevantMutationSignal({ type: 'attributes', attributeName: 'style', inNoiseSubtree: true, inTitleOrDeArrowSubtree: false }),
    false
  );
});

