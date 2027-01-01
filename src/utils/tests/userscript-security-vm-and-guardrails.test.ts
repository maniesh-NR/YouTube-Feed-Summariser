import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isSafeGeneratedImageUrl,
  isSafeHttpUrl,
  isSafeLocalSchematicDataUri,
  resolveCommonsVisualAsset,
  resolveImagePreviewState,
  safeExternalUrl,
  safeWatchUrl,
  sanitizeYouTubeVideoId
} from '../userscript-helpers';
import { loadUserscriptVmHarness } from './vm-harness';

test('119. H-01 Userscript VM parity, DOM link/fallback sinks, in-shadow image lightbox, and blob exports', async () => {
  const commonsMode: { kind: 'unsafe_thumb' | 'unsafe_file' } = { kind: 'unsafe_thumb' };
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      textRich: true
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      setTimeout(() => {
        if (url.includes('commons.wikimedia.org')) {
          const payload =
            commonsMode.kind === 'unsafe_thumb'
              ? {
                  query: {
                    pages: {
                      '1': {
                        title: 'File:Unsafe.png',
                        imageinfo: [{ thumburl: 'javascript:alert(1)', descriptionurl: 'javascript:evil()', width: 400 }]
                      }
                    }
                  }
                }
              : {
                  query: {
                    pages: {
                      '2': {
                        title: 'File:SafeThumb.png',
                        imageinfo: [
                          {
                            thumburl: 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Safe.png',
                            descriptionurl: 'https://user:pass@evil.com/page',
                            width: 400,
                            extmetadata: { Artist: { value: '<b>Lab</b>' }, LicenseShortName: { value: 'CC0' } }
                          }
                        ]
                      }
                    }
                  }
                };
          opts.onload?.({ status: 200, responseText: JSON.stringify(payload) });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => {} };
    }
  });
  const { u, ctx, windowOpenCalls } = vmEnv;

  const urlProbes = [
    'https://example.com/a?x=1',
    '  HTTPS://Example.org  ',
    'javascript:alert(1)',
    'https://user:pass@evil.com',
    'https://example.com/\x00null',
    '//evil.com/proto',
    'data:text/html,<script>',
    '/watch?v=v1'
  ];
  for (const probe of urlProbes) {
    assert.equal(u.safeExternalUrl(probe), safeExternalUrl(probe), `safeExternalUrl parity for ${probe}`);
    assert.equal(u.isSafeHttpUrl(probe), isSafeHttpUrl(probe), `isSafeHttpUrl parity for ${probe}`);
  }
  for (const vidProbe of ['dQw4w9WgXcQ', 'V1', '../bad', 'a?b=c', 'x\x00y']) {
    assert.equal(u.sanitizeYouTubeVideoId(vidProbe), sanitizeYouTubeVideoId(vidProbe));
    assert.equal(u.safeWatchUrl(vidProbe, { tSec: 42 }), safeWatchUrl(vidProbe, { tSec: 42 }));
  }
  const cleanSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>');
  const badSvg = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent('<svg onload="alert(1)"></svg>');
  for (const imgProbe of [
    'data:image/png;base64,iVBORw0KGgo=',
    'https://cdn.example.com/p.webp',
    cleanSvg,
    badSvg,
    'javascript:alert(1)'
  ]) {
    assert.equal(u.isSafeGeneratedImageUrl(imgProbe), isSafeGeneratedImageUrl(imgProbe));
    assert.equal(u.isSafeLocalSchematicDataUri(imgProbe), isSafeLocalSchematicDataUri(imgProbe));
    assert.deepEqual(
      JSON.parse(JSON.stringify(u.resolveImagePreviewState(imgProbe, { caption: 'Cap' }))),
      resolveImagePreviewState(imgProbe, { caption: 'Cap' })
    );
  }
  assert.deepEqual(
    JSON.parse(JSON.stringify(u.resolveCommonsVisualAsset({ thumbUrl: 'https://upload.wikimedia.org/a.png', fileUrl: 'javascript:evil()' }, 'fusion'))),
    resolveCommonsVisualAsset({ thumbUrl: 'https://upload.wikimedia.org/a.png', fileUrl: 'javascript:evil()' }, 'fusion')
  );

  const safeRedirectA = ctx.document.createElement('a');
  safeRedirectA.setAttribute('href', 'https://www.youtube.com/redirect?q=https%3A%2F%2Fdocs.example.org%2Fspec');
  safeRedirectA.textContent = 'Spec Link';
  assert.equal(u.domToMarkdown(safeRedirectA), '[Spec Link](https://docs.example.org/spec)');

  const badRedirectA = ctx.document.createElement('a');
  badRedirectA.setAttribute('href', 'https://www.youtube.com/redirect?q=javascript%3Aalert(1)');
  badRedirectA.textContent = 'Trap Link';
  assert.equal(u.domToMarkdown(badRedirectA), 'Trap Link');

  const mdWin = {
    videoId: 'VID_SAFE_1',
    opts: { img: true, gen: true },
    images: {
      i1: { url: 'data:text/html,<script>alert(1)</script>', model: 'gemini-3.1-flash-lite-image', prompt: 'Unsafe' },
      i2: { url: 'data:image/png;base64,iVBORw0KGgo=', model: 'gemini-3.1-flash-lite-image', prompt: 'Valid PNG' }
    }
  };
  const mdText = [
    'Check [Safe](https://example.org/ok) and [Creds](https://u:p@evil.com) and [JS](javascript:alert(1)).',
    '[[IMG tokamak schematic | Tokamak Diagram]]',
    '[[IMAGE 1 | Unsafe AI Image]]',
    '[[IMAGE 2 | Safe AI Image]]'
  ].join('\n');

  const rendered = u.renderMarkdownToDom(mdText, mdWin, () => {});
  const anchors = rendered.querySelectorAll('a');
  const blockedSpans = rendered.querySelectorAll('.yt-ext-link-disabled');
  assert.ok(anchors.some((a: any) => a.href === 'https://example.org/ok' && a.attrs?.rel === 'noopener noreferrer'));
  assert.ok(!anchors.some((a: any) => String(a.href).includes('evil.com') || String(a.href).includes('javascript:')));
  assert.equal(blockedSpans.length, 2, 'Both credentialed and javascript markdown links degrade to disabled spans');

  const aiCards = rendered.querySelectorAll('.yt-ai-image-card');
  assert.equal(aiCards.length, 2);
  const unsafeFallback = aiCards[0].querySelector('.yt-ai-image-fallback');
  assert.ok(unsafeFallback, 'Unsafe AI image renders fallback block');
  assert.equal(aiCards[0].querySelector('img'), null, 'Unsafe AI image does not mount an <img> element');

  const safeAiImg = aiCards[1].querySelector('img.yt-ai-img');
  assert.ok(safeAiImg);
  assert.equal(safeAiImg.src, 'data:image/png;base64,iVBORw0KGgo=');
  safeAiImg.click();
  assert.equal(windowOpenCalls.length, 0, 'Clicking generated image opens lightbox instead of window.open');

  const shadow = ctx.document.getElementById('yt-ai-summary-host')?.shadowRoot;
  const lightboxScrim = shadow?.querySelector('.yt-image-lightbox-scrim');
  assert.ok(lightboxScrim, 'In-shadow image lightbox scrim mounted');
  assert.equal(lightboxScrim.querySelector('.yt-image-lightbox-img')?.src, 'data:image/png;base64,iVBORw0KGgo=');

  const hostEl = ctx.document.getElementById('yt-ai-summary-host');
  vmEnv.win.dispatchEvent({
    type: 'keydown',
    key: 'Escape',
    isTrusted: true,
    composedPath: () => (hostEl ? [hostEl] : []),
    preventDefault() {},
    stopPropagation() {},
    stopImmediatePropagation() {}
  });
  assert.equal(shadow?.querySelector('.yt-image-lightbox-scrim'), null, 'Escape key closes image lightbox cleanly');
  assert.equal(u.closeImageLightbox(), false, 'Subsequent closeImageLightbox returns false when already closed');
  safeAiImg.dispatchEvent({ type: 'error', target: safeAiImg });
  assert.ok(aiCards[1].querySelector('.yt-ai-image-fallback'), 'Broken image triggers error fallback notice');

  const waitForSelector = async (root: any, sel: string, timeoutMs = 500) => {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const found = root?.querySelector(sel);
      if (found) return found;
      await new Promise((r) => setTimeout(r, 15));
    }
    return root?.querySelector(sel) || null;
  };
  const commonsCard = await waitForSelector(rendered, '.yt-commons-card');
  const commonsFallback = await waitForSelector(commonsCard, '.yt-commons-fallback');
  assert.ok(commonsFallback, 'Unsafe Commons thumbUrl falls back to schematic SVG');

  commonsMode.kind = 'unsafe_file';
  const rendered2 = u.renderMarkdownToDom('[[IMG clean tokamak | Safe Thumb]]', { videoId: 'VID_SAFE_2', opts: { img: true } }, () => {});
  const commonsCard2 = await waitForSelector(rendered2, '.yt-commons-card');
  const commonsImg2 = await waitForSelector(commonsCard2, 'img.yt-commons-img');
  assert.ok(commonsImg2, 'Valid Commons thumb mounts image even if fileUrl was malicious');
  assert.equal(commonsImg2.src, 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a2/Safe.png');
  const commonsLink2 = commonsCard2?.querySelector('a.yt-ext-link');
  assert.ok(commonsLink2?.href.startsWith('https://commons.wikimedia.org/w/index.php?search='), 'Unsafe Commons fileUrl falls back to searchPageUrl');
  commonsImg2.click();
  assert.equal(windowOpenCalls.length, 1);
  assert.ok(String(windowOpenCalls[0].url).startsWith('https://commons.wikimedia.org/w/index.php?search='));
  assert.equal(windowOpenCalls[0].features, 'noopener,noreferrer');
  commonsImg2.dispatchEvent({ type: 'error', target: commonsImg2 });
  assert.ok(commonsCard2?.querySelector('.yt-commons-fallback'), 'Commons image error restores schematic SVG fallback');

  const badWin = new u.SummaryWindow('../bad?x=1', 'Unsafe ID Video');
  const badRes = u.openSafeExternalWindow(vmEnv.win, u.safeWatchUrl(badWin.videoId));
  assert.equal(badRes.opened, false);
  assert.equal(windowOpenCalls.length, 1, 'Poisoned videoId never reaches window.open');

  const sumWin = new u.SummaryWindow('VID_BLOB_OK', 'Blob Export');
  sumWin.text = 'Summary text';
  let blobClickHref = '';
  const origCreateEl = ctx.document.createElement.bind(ctx.document);
  ctx.document.createElement = (tag: string) => {
    const node = origCreateEl(tag);
    if (tag === 'a') {
      node.click = () => {
        blobClickHref = node.href;
      };
    }
    return node;
  };
  sumWin.exportAsTxt();
  assert.ok(blobClickHref.startsWith('blob:'), 'Legitimate internal blob: export continues working cleanly');
});

test('120. H-01 source-to-sink guardrails hold across Userscript and Simulator without version drift', () => {
  const pkg = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
  const userscript = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const summaryWindowDir = path.resolve(process.cwd(), 'src/components/summary-window');
  const summaryWindowFiles = fs.existsSync(summaryWindowDir)
    ? fs.readdirSync(summaryWindowDir).map((f) => fs.readFileSync(path.join(summaryWindowDir, f), 'utf8')).join('\n')
    : '';
  const floatingWin = fs.readFileSync(path.resolve(process.cwd(), 'src/components/FloatingSummaryWindow.tsx'), 'utf8') + '\n' + summaryWindowFiles;
  const historyDock =
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDock.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/HistoryDialogModal.tsx'), 'utf8');
  const readability =
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/ReadabilityModal.tsx'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/components/readability/ReadabilityFactCheckCard.tsx'), 'utf8');

  assert.equal(pkg.version, '2.13.0');
  assert.ok(userscript.includes('// @version      2.13.0'));

  assert.equal(/window\.open\(\s*imgData\.url/.test(userscript), false, 'No direct window.open(imgData.url)');
  assert.equal(/window\.open\([^)]*'_blank'\s*\)/.test(userscript), false, 'No window.open without noopener,noreferrer');

  assert.equal(floatingWin.includes('rel="noreferrer"'), false, 'FloatingSummaryWindow uses rel="noopener noreferrer"');
  assert.ok(floatingWin.includes('resolveImagePreviewState'));
  assert.ok(floatingWin.includes('safeExternalUrl'));
  assert.ok(floatingWin.includes('safeWatchUrl'));
  assert.ok(historyDock.includes('safeWatchUrl'));
  assert.ok(readability.includes('safeExternalUrl'));
});
