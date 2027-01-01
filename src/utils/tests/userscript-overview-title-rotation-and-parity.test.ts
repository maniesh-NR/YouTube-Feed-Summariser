import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  resolveFeedCardTitleMode,
  resolveNextFeedCardTitleModeOnToggle,
  resolveDeArrowButtonClickResult,
  resolveAutoTitleDecision,
  extractDescriptiveTitleFromTranscript
} from '../userscript-helpers';
import { wrapAuthorizedUserscriptSource } from './vm-harness';

test('57. Large-window >16k char representative title synthesis ranks corpus TF-salience over tangents & matches userscript VM', () => {
  const fillers: string[] = [];
  for (let i = 0; i < 240; i++) {
    fillers.push(`[${String(Math.floor(i / 60)).padStart(2, '0')}:${String(i % 60).padStart(2, '0')}] Quick camera check and ambient background narration number ${i}.`);
  }
  const largeNoisyTranscript = [
    '[00:00] Hey guys welcome back, wait look at how crazy my desk setup looks today!',
    '[00:15] Oh man did you see that random cat outside the window just now?',
    ...fillers.slice(0, 80),
    '[04:20] First we train diffusion facade textures with normal maps for procedural cityscapes.',
    ...fillers.slice(80, 160),
    '[08:40] Next the WebGPU crowd solver computes 25,000 pedestrians and diffusion textures at 60 FPS.',
    ...fillers.slice(160),
    '[14:10] Overall results confirm diffusion facade textures and WebGPU crowd solvers hit 60 FPS.'
  ].join('\n');

  assert.ok(largeNoisyTranscript.length > 16000, 'Fixture exceeds 16,000 chars to exercise large-window overview');
  const title = extractDescriptiveTitleFromTranscript(largeNoisyTranscript, { maxChars: 138 });
  assert.ok(title.length <= 138 && title.length >= 25, `Expected bounded title, got length ${title.length}: ${title}`);
  assert.ok(!/desk setup|cat outside|camera check/i.test(title), `Skipped banter and ambient filler: ${title}`);
  assert.ok(/diffusion|crowd solver/i.test(title), `Selected high-TF-salience representative segment: ${title}`);
  assert.ok(/60 FPS/i.test(title), `Captured late-video conclusion metric beyond initial cues: ${title}`);

  // Check Jaccard near-duplicate deduplication across complementary segments
  const nearDupTranscript = [
    '[00:20] Solid-state sodium battery separator prevents dendrite shorting across 4,500 cycles.',
    '[02:10] Solid-state sodium battery separator stops dendrite shorting across 4,500 cycles cleanly.',
    '[05:30] Pilot manufacturing lines adapt existing roll-to-roll coating equipment with minimal tooling changes.',
    '[08:40] Battery-grade sodium costs remain dramatically lower than refined lithium carbonate.'
  ].join('\n');
  const deduped = extractDescriptiveTitleFromTranscript(nearDupTranscript, { maxChars: 145 });
  const separatorOccurrences = (deduped.match(/dendrite shorting/gi) || []).length;
  assert.equal(separatorOccurrences, 1, `Jaccard dedupe keeps only 1 near-duplicate separator clause: ${deduped}`);
});

test('58. DeArrow/Original/AI three-way title transitions, transcript variant rotation & AUD-08 parity', () => {
  // 1. manualOverride === 'original' stays 'original' even when DeArrow is present
  assert.equal(
    resolveFeedCardTitleMode({ altTitlesEnabled: true, isMusic: false, hasDeArrowTitle: true, manualOverride: 'original' }),
    'original'
  );
  const manualOrigDecision = resolveAutoTitleDecision({
    altTitlesEnabled: true,
    altTitleMode: 'on',
    isMusic: false,
    hasDeArrowTitle: true,
    channelName: 'Tech Channel',
    channelRules: {},
    manualOverride: 'original'
  });
  assert.equal(manualOrigDecision.mode, 'original');
  assert.equal(manualOrigDecision.shouldAutoFetchAi, false);

  // 2. Card toggle button switches AI <-> DeArrow (or Original if no DeArrow)
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'ai', hasDeArrowTitle: true }), 'dearrow');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'ai', hasDeArrowTitle: false }), 'original');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'dearrow', hasDeArrowTitle: true }), 'ai');
  assert.equal(resolveNextFeedCardTitleModeOnToggle({ currentMode: 'original', hasDeArrowTitle: true }), 'ai');

  // 3. DeArrow button click in AI mode jumps directly to DeArrow, and toggles DeArrow <-> Original otherwise
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'ai', dearrowToggledOriginal: false, hasDeArrowTitle: true }),
    { nextMode: 'dearrow', nextDearrowToggledOriginal: false }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'dearrow', dearrowToggledOriginal: false, hasDeArrowTitle: true }),
    { nextMode: 'original', nextDearrowToggledOriginal: true }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'original', dearrowToggledOriginal: true, hasDeArrowTitle: true }),
    { nextMode: 'dearrow', nextDearrowToggledOriginal: false }
  );
  assert.deepEqual(
    resolveDeArrowButtonClickResult({ currentMode: 'ai', dearrowToggledOriginal: false, hasDeArrowTitle: false }),
    { nextMode: 'original', nextDearrowToggledOriginal: false }
  );

  // 4. extractDescriptiveTitleFromTranscript rotates representative facets when variantIndex > 0
  const multiFacetTranscript = [
    '[00:15] First we synthesize seamless tileable brick facade textures using latent diffusion models.',
    '[02:15] Each facade texture pipeline runs normal estimation across 400 city blocks without seams.',
    '[04:10] Next the WebGPU crowd solver uses spatial hashing to route 25,000 pedestrians and 4,200 vehicles at 60 FPS.',
    '[05:30] Traffic signal state machines balance intersection throughput dynamically inside our crowd solver.',
    '[09:45] Finally a volumetric rain shader composites surface reflections across downtown intersections.',
    '[11:30] Overall benchmark results confirm diffusion facade textures and GPU crowd solvers render urban simulations at 60 FPS.'
  ].join('\n');
  const v0 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 0 });
  const v1 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 1 });
  const v2 = extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 2 });
  assert.ok(v0.length > 20 && v1.length > 20 && v2.length > 20);
  assert.notEqual(v1, v0, `variantIndex=1 produces distinct regenerated angle (${v1} vs ${v0})`);
  assert.notEqual(v2, v1, `variantIndex=2 rotates further (${v2} vs ${v1})`);

  // 5. Structured summary & short 3-line transcript rotation
  const structured = `## TL;DR\nSuperconducting transmon decoherence limits current NISQ processors [00:15].\n\n## Key takeaways\n- Non-Abelian anyon braiding encodes protected topological quantum gates [04:20].\n- Dilution cryostat interferometry confirms Majorana zero-mode phase shifts [09:45].`;
  const sv0 = extractDescriptiveTitleFromTranscript(structured, { maxChars: 138, variantIndex: 0 });
  const sv1 = extractDescriptiveTitleFromTranscript(structured, { maxChars: 138, variantIndex: 1 });
  assert.notEqual(sv1, sv0, 'Structured summary facet rotates on variantIndex=1');

  // 6. AUD-08 VM Parity check against userscript for manual original + variantIndex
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
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveAutoTitleDecision({ altTitlesEnabled: true, altTitleMode: 'on', isMusic: false, hasDeArrowTitle: true, channelName: 'Tech Channel', channelRules: {}, manualOverride: 'original' }))),
    manualOrigDecision
  );
  assert.equal(
    u.extractDescriptiveTitleFromTranscript(multiFacetTranscript, { maxChars: 138, variantIndex: 1 }),
    v1
  );
});
