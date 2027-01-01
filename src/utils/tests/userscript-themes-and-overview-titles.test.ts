import test from 'node:test';
import assert from 'node:assert/strict';
import {
  shouldShowHistoryTab,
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
  hasAiMadeBadgeInRoot,
  sanitizeGeneratedAltTitle
} from '../userscript-helpers';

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
