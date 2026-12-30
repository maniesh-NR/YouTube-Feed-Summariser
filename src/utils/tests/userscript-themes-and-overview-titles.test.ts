import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import {
  shouldShowHistoryTab,
  resolveFeedCardTitleMode,
  resolveNextFeedCardTitleModeOnToggle,
  resolveDeArrowButtonClickResult,
  sanitizeGeneratedAltTitle,
  resolveAutoTitleDecision,
  extractDescriptiveTitleFromTranscript,
  extractWatchMetadataFromHtml,
  normalizeContinueAudioOnMinimize,
  shouldStopPlaybackOnMinimize,
  PASTEL_ACCENT_PRESETS,
  ACCENT_CSS_VAR_KEYS,
  normalizeAccentColorHex,
  getContrastRatio,
  colorWheelPointToHex,
  hexToColorWheelPoint,
  resolveMaterialAccentPalette,
  resolveAccentCssVars,
  isPageInFullscreen,
  applyAiMadePrefix,
  sampleTranscriptForOverview,
  isWatchHtmlTaggedAiGenerated,
  hasAiMadeBadgeInRoot
} from '../userscript-helpers';
import {
  wrapAuthorizedUserscriptSource
} from './vm-harness';

test('54. Minimized audio setting gating, 12 pastel presets, color wheel math & WCAG contrast across Light/Dark themes', () => {
  // 1. Minimized audio gating (default ON, close always stops)
  assert.equal(normalizeContinueAudioOnMinimize(undefined), true);
  assert.equal(normalizeContinueAudioOnMinimize('false'), false);
  assert.equal(normalizeContinueAudioOnMinimize(true), true);
  assert.equal(shouldStopPlaybackOnMinimize(true, false), false, 'Minimizing keeps playback when setting is ON');
  assert.equal(shouldStopPlaybackOnMinimize(false, false), true, 'Minimizing stops playback when setting is OFF');
  assert.equal(shouldStopPlaybackOnMinimize(true, true), true, 'Closing (skipCommit=true) always stops playback');

  // 2. 12 curated pastel presets + WCAG AA contrast guarantee in both light & dark modes
  assert.equal(PASTEL_ACCENT_PRESETS.length, 12);
  const uniqueHexes = new Set(PASTEL_ACCENT_PRESETS.map((p) => p.hex));
  assert.equal(uniqueHexes.size, 12);

  for (const preset of PASTEL_ACCENT_PRESETS) {
    assert.equal(normalizeAccentColorHex(preset.hex.toLowerCase()), preset.hex);
    for (const mode of ['light', 'dark'] as const) {
      const palette = resolveMaterialAccentPalette(preset.hex, mode);
      assert.ok(palette, `Expected palette for ${preset.name} (${mode})`);
      const onPrimaryContrast = getContrastRatio(palette.primary, palette.onPrimary);
      const containerContrast = getContrastRatio(palette.primaryContainer, palette.onPrimaryContainer);
      assert.ok(
        onPrimaryContrast >= 4.5,
        `Primary/onPrimary contrast for ${preset.name} (${mode}) was ${onPrimaryContrast.toFixed(2)}`
      );
      assert.ok(
        containerContrast >= 5.5,
        `Container contrast for ${preset.name} (${mode}) was ${containerContrast.toFixed(2)}`
      );
      if (mode === 'light') {
        assert.ok(
          getContrastRatio(palette.primary, '#FFFFFF') >= 4.5,
          `Light primary vs white contrast failed for ${preset.name}`
        );
      } else {
        assert.ok(
          getContrastRatio(palette.primary, '#282A31') >= 4.5,
          `Dark primary vs container contrast failed for ${preset.name}`
        );
      }
      const vars = resolveAccentCssVars(preset.hex, mode);
      assert.equal(Object.keys(vars).length, ACCENT_CSS_VAR_KEYS.length);
    }
  }

  // 3. Default accent clears overrides
  assert.equal(normalizeAccentColorHex(''), '');
  assert.equal(resolveMaterialAccentPalette('', 'dark'), null);
  assert.deepEqual(resolveAccentCssVars('', 'light'), {});

  // 4. Interactive color wheel coordinate <-> hex mapping
  const wheelRed = colorWheelPointToHex(1, 0, 76);
  assert.equal(wheelRed, hslToHexExpect(0, 100, 76));
  const wheelYellow = colorWheelPointToHex(0.5, Math.sqrt(3) / 2, 76);
  const redPt = hexToColorWheelPoint(wheelRed);
  assert.ok(redPt.nx > 0.9 && Math.abs(redPt.ny) < 0.1, `Expected red point near +X axis, got ${JSON.stringify(redPt)}`);
  const yellowPt = hexToColorWheelPoint(wheelYellow);
  assert.ok(yellowPt.nx > 0.3 && yellowPt.ny > 0.6, `Expected yellow point in +X/+Y quadrant, got ${JSON.stringify(yellowPt)}`);
});

function hslToHexExpect(h: number, s: number, l: number): string {
  const hex = colorWheelPointToHex(
    (s / 100) * Math.cos((h * Math.PI) / 180),
    (s / 100) * Math.sin((h * Math.PI) / 180),
    l
  );
  return hex;
}

test('55. isPageInFullscreen detects native & YouTube fullscreen states and shouldShowHistoryTab hides history tab in fullscreen', () => {
  const nonFsDoc = {
    fullscreenElement: null,
    webkitFullscreenElement: null,
    mozFullScreenElement: null,
    msFullscreenElement: null,
    fullscreen: false,
    webkitIsFullScreen: false,
    querySelector: () => null
  } as unknown as Document;
  assert.equal(isPageInFullscreen(nonFsDoc), false);

  assert.equal(isPageInFullscreen({ fullscreenElement: {} } as unknown as Document), true);
  assert.equal(isPageInFullscreen({ webkitFullscreenElement: {} } as unknown as Document), true);
  assert.equal(isPageInFullscreen({ fullscreen: true } as unknown as Document), true);

  const matchedSelectors: string[] = [];
  const domFsDoc = {
    fullscreenElement: null,
    querySelector: (sel: string) => {
      matchedSelectors.push(sel);
      return sel.includes('ytp-fullscreen') ? ({ className: 'ytp-fullscreen' } as Element) : null;
    }
  } as unknown as Document;
  assert.equal(isPageInFullscreen(domFsDoc), true);
  assert.ok(matchedSelectors[0]?.includes('ytd-watch-flexy:not([hidden])[fullscreen]'));

  assert.equal(
    shouldShowHistoryTab({
      visibility: 'always',
      cachedCount: 4,
      activeTabCount: 2,
      showHistoryBottomTab: true,
      pageScope: 'all',
      currentPage: '/watch?v=abc',
      isFullscreen: true
    }),
    false
  );
  assert.equal(
    shouldShowHistoryTab({
      visibility: 'always',
      cachedCount: 4,
      activeTabCount: 2,
      showHistoryBottomTab: true,
      pageScope: 'all',
      currentPage: '/watch?v=abc',
      isFullscreen: false
    }),
    true
  );
});

test('56. Whole-video overview title extraction, 4-window sampling, and YouTube AI synthetic media detection', () => {
  // 1. applyAiMadePrefix strips legacy [AI made] prefixes instead of adding them to titles
  assert.equal(
    applyAiMadePrefix('Procedural urban simulation benchmarks', true),
    'Procedural urban simulation benchmarks'
  );
  assert.equal(
    applyAiMadePrefix('[AI made] [AI MADE] Procedural urban simulation benchmarks', true),
    'Procedural urban simulation benchmarks'
  );
  assert.equal(
    applyAiMadePrefix('Standard documentary film', false),
    'Standard documentary film'
  );
  const longTagged = sanitizeGeneratedAltTitle(
    'Headline: [AI made] ' + 'Very detailed technical breakdown of GPU terrain erosion and neural radiance rendering '.repeat(3),
    '',
    { isAiGenerated: true }
  );
  assert.equal(longTagged.startsWith('[AI made]'), false);
  assert.ok(longTagged.length <= 150);

  // 2. sampleTranscriptForOverview preserves opening, early-mid, late-mid, and conclusion segments
  const blocks: string[] = [];
  for (let i = 0; i < 60; i++) {
    blocks.push(`[${String(i).padStart(2, '0')}:00] Segment ${i} analyzing catalyst chemistry and electrode coatings across thermal cycles.`);
  }
  blocks[0] = '[00:00] Opening overview of solid-state cathode synthesis.';
  blocks[20] = '[20:00] Midpoint EIS impedance spectroscopy measurements.';
  blocks[59] = '[59:00] Final conclusion confirming 4,500-cycle durability target.';
  const sampled = sampleTranscriptForOverview(blocks.join('\n'), 2200);
  assert.ok(sampled.includes('[OPENING]'));
  assert.ok(sampled.includes('[CONCLUSION]'));
  assert.ok(sampled.includes('Opening overview of solid-state cathode synthesis'));
  assert.ok(sampled.includes('Final conclusion confirming 4,500-cycle durability target'));

  // 3. extractDescriptiveTitleFromTranscript skips conversational greetings/banter & uses whole-video overview
  const banterHeavyTranscript = [
    '[00:00] Hey guys welcome back to the channel!',
    '[00:08] Wait hold on let me fix my mic here, smash that subscribe button!',
    '[00:25] In this breakdown we compare aerogel thermal insulation tiles against standard vacuum panels.',
    '[03:40] Laboratory hot-plate tests hold a 420 Celsius delta across a 12 millimeter silica aerogel sheet.',
    '[07:15] Oh man look at that glow, what do you think about that?',
    '[10:50] Overall results confirm ultralight silica aerogel outperforms glass wool in aerospace fairings.',
    '[11:45] Thanks for watching everyone, see you next video!'
  ].join('\n');
  const overviewTitle = extractDescriptiveTitleFromTranscript(banterHeavyTranscript);
  assert.ok(!/^Hey guys|^Wait hold on/i.test(overviewTitle), `Expected greeting/banter skipped, got: ${overviewTitle}`);
  assert.ok(/aerogel|silica/i.test(overviewTitle), `Expected core technical topic captured, got: ${overviewTitle}`);
  assert.ok(/overall|aerospace|thermal|outperforms/i.test(overviewTitle), `Expected late-video takeaway synthesized, got: ${overviewTitle}`);

  // Structured summary prefers TL;DR / Key takeaways over raw intro banter
  const structuredSummary = `## TL;DR
Testing monolithic silica aerogel insulation under extreme 420C thermal gradients. [[FRAME 03:40 | Test rig]]

## Key takeaways
- Outperforms fiberglass in aerospace fairings by 4x weight reduction.`;
  const summaryTitle = extractDescriptiveTitleFromTranscript(structuredSummary);
  assert.ok(summaryTitle.includes('monolithic silica aerogel'));
  assert.ok(!summaryTitle.includes('[[FRAME'));

  // 4. Watch HTML & InnerTube synthetic media detection
  assert.equal(isWatchHtmlTaggedAiGenerated('{"containsSyntheticMedia":true}'), true);
  assert.equal(isWatchHtmlTaggedAiGenerated('Altered or synthetic content badge rendered'), true);
  assert.equal(isWatchHtmlTaggedAiGenerated('Normal documentary watch page HTML'), false);
  const metaAi = extractWatchMetadataFromHtml(
    '<script>var ytInitialPlayerResponse = {"videoDetails":{"title":"Demo","shortDescription":"Long clean description of the entire documentary topic."},"microformat":{"playerMicroformatRenderer":{"containsSyntheticMedia":true}}};</script>'
  );
  assert.equal(metaAi.isAiGenerated, true);

  // 5. Inspect-element AI badge DOM detection
  const badgeShapeAi = {
    tagName: 'BADGE-SHAPE',
    classList: { contains: (c: string) => c === 'ytBadgeShapeHost' },
    getAttribute: (n: string) => (n === 'aria-label' ? 'AI: Content was made with AI' : null),
    closest: () => null,
    querySelector: (sel: string) =>
      sel.includes('.ytBadgeShapeText') ? { textContent: 'AI' } : null,
    querySelectorAll: () => []
  };
  const rootWithAiBadge = {
    querySelectorAll: (sel: string) =>
      sel.includes('aria-label*="Content was made with AI"') || sel.includes('badge-shape')
        ? [badgeShapeAi]
        : [],
    querySelector: () => null
  } as unknown as ParentNode;
  assert.equal(hasAiMadeBadgeInRoot(rootWithAiBadge), true);

  const badge4kOnly = {
    tagName: 'BADGE-SHAPE',
    classList: { contains: (c: string) => c === 'ytBadgeShapeHost' },
    getAttribute: () => '4K Ultra HD',
    closest: () => null,
    querySelector: (sel: string) => (sel.includes('.ytBadgeShapeText') ? { textContent: '4K' } : null),
    querySelectorAll: () => []
  };
  const rootWith4kOnly = {
    querySelectorAll: () => [badge4kOnly],
    querySelector: () => null
  } as unknown as ParentNode;
  assert.equal(hasAiMadeBadgeInRoot(rootWith4kOnly), false);
});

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

