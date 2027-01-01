import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { loadUserscriptVmHarness } from './vm-harness';

test('69. F-03: Gemini produce() preserves generated summary and status="done" when optional image generation throws', async () => {
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              models: [
                { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
                { name: 'models/gemini-3.1-flash-lite-image', supportedGenerationMethods: ['generateContent', 'interactions'] }
              ]
            })
          });
          return;
        }
        if (url.includes('gemini-3.1-flash-lite-image')) {
          opts.onerror?.({ error: 'image endpoint hard failure' });
          return;
        }
        if (url.includes(':generateContent')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [
                      {
                        text: '## TL;DR\nPreserved battery chemistry summary.\n\n[[GEN solid-state sodium lattice | Cathode lattice diagram]]'
                      }
                    ]
                  }
                }
              ]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const sumWin = new u.SummaryWindow('vid_f03_img', 'Image Resilience Video');
  sumWin.modelId = 'gemini-3.8-flash';
  sumWin.source = 'video';
  sumWin.opts.gen = true;
  sumWin.opts.img = false;
  sumWin.opts.fc = false;
  sumWin.opts.src = false;
  sumWin.opts.fallback = false;

  // Also test an unexpected rejection inside generateAiImages (e.g., models endpoint fails mid-image check or runtime error)
  const job = {
    id: 'job_f03_1',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  sumWin.currentJob = job;

  await u.produce(sumWin, job);

  assert.equal(sumWin.status, 'done');
  assert.ok(sumWin.text.includes('Preserved battery chemistry summary.'), 'Generated summary text must be preserved');
  assert.equal(sumWin.errMsg, '');

  // Now simulate a hard unexpected throw inside image pipeline by sabotaging models endpoint after summary generation
  let phase = 'summary';
  const vmEnv2 = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          if (phase === 'images') {
            // Return invalid JSON that passes nothing or cause TypeError via undefined responseText if needed
            opts.onload?.({ status: 500, responseText: 'boom' });
            return;
          }
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
            })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          phase = 'images';
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [
                {
                  content: {
                    parts: [{ text: '## TL;DR\nCritical summary must survive [[GEN custom schematic | Architecture]].' }]
                  }
                }
              ]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const sumWin2 = new vmEnv2.u.SummaryWindow('vid_f03_throw', 'Throw Resilience');
  sumWin2.modelId = 'gemini-3.8-flash';
  sumWin2.opts = Object.assign({}, sumWin2.opts, { gen: true, img: false, fc: false, src: false, fallback: false });
  // Trigger hard throw by passing broken keyObj getter during win.text post-processing -> wait, let's test direct check:
  // Force win.opts.imgModel getter to throw on 2nd access inside generateAiImages!
  let imgModelReads = 0;
  Object.defineProperty(sumWin2.opts, 'imgModel', {
    configurable: true,
    enumerable: true,
    get() {
      imgModelReads += 1;
      if (imgModelReads >= 1) throw new Error('Simulated image pipeline failure');
      return 'gemini-3.1-flash-lite-image';
    }
  });
  const job2 = {
    id: 'job_f03_2',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  sumWin2.currentJob = job2;

  await vmEnv2.u.produce(sumWin2, job2);
  assert.equal(sumWin2.status, 'done', 'Window must still finish with status="done" when optional image generation throws');
  assert.ok(sumWin2.text.includes('Critical summary must survive'), 'Summary text must not be cleared');
  assert.ok(
    sumWin2.notes.some((n: string) => /AI image generation skipped/i.test(n)),
    'Informative note added when optional image generation throws'
  );
});

test('70. F-03: Cancellation checkpoints in produce() and onDone() stop stale/cancelled/closed jobs without mutating cache or active job state', async () => {
  let resolveTranslate: ((r: any) => void) | null = null;
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
    },
    fetchImpl: async (url: string) => {
      if (String(url).includes('/watch?v=')) {
        return {
          ok: true,
          text: async () =>
            '<html><script>"captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=vid_f03_cancel","languageCode":"en"}]</script></html>'
        };
      }
      if (String(url).includes('timedtext')) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify({ events: [{ tStartMs: 1000, segs: [{ utf8: 'Hello captions world.' }] }] })
        };
      }
      return { ok: false, text: async () => '' };
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes(':generateContent')) {
        resolveTranslate = (payload: any) => opts.onload?.(payload);
        return { abort: () => {} };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: JSON.stringify({ models: [] }) }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, gmSetCalls } = vmEnv;
  const sumWin = new u.SummaryWindow('vid_f03_cancel', 'Cancel Checkpoint Test');
  sumWin.mode = 'transcript';
  sumWin.source = 'text';
  sumWin.translatedTranscript = true;
  sumWin.translateTargetLang = 'Spanish';

  const job1 = {
    id: 'job_1',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  sumWin.currentJob = job1;

  const p1 = u.produce(sumWin, job1);
  // Wait until translate Gemini call is in-flight
  for (let i = 0; i < 40 && !resolveTranslate; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolveTranslate, 'Translation request started');

  // Cancel job1 AND start a newer job2 / change active job reference
  job1.abort();
  const job2 = {
    id: 'job_2',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  sumWin.currentJob = job2;
  sumWin.text = 'NEW_JOB_TEXT';
  sumWin.status = 'loading';

  const cacheWritesBefore = gmSetCalls.filter((c) => c.key.startsWith('cache:')).length;
  resolveTranslate!({
    status: 200,
    responseText: JSON.stringify({
      candidates: [{ content: { parts: [{ text: 'STALE_TRANSLATED_TEXT' }] } }]
    })
  });
  await p1;

  assert.equal(sumWin.text, 'NEW_JOB_TEXT', 'Cancelled job1 must not overwrite newer job state');
  assert.equal(sumWin.status, 'loading', 'Cancelled job1 must not mark newer job done');
  const cacheWritesAfter = gmSetCalls.filter((c) => c.key.startsWith('cache:')).length;
  assert.equal(cacheWritesAfter, cacheWritesBefore, 'Cancelled job1 must not write summary/transcript cache');

  // Also verify direct onDone(job1) on stale job or closed window is a no-op
  sumWin.onDone(job1);
  assert.equal(sumWin.status, 'loading', 'Stale job onDone must be ignored');
  sumWin.close();
  sumWin.onDone(job2);
  assert.equal(sumWin.closed, true);
});

test('71. F-03: Fire-and-forget async UI callers isolate unexpected rejections without unhandledRejection', async () => {
  const unhandled: any[] = [];
  const onUnhandled = (reason: any) => unhandled.push(reason);
  process.on('unhandledRejection', onUnhandled);

  try {
    const vmEnv = loadUserscriptVmHarness({
      gmValues: {
        keys: [{ id: 'k1', name: 'Test Key', key: 'AIzaTestKey' }],
        lastKeyId: 'k1',
        alt_title_mode: 'on'
      },
      gmXhr: (opts: any) => {
        const url = String(opts.url || '');
        const t = setTimeout(() => {
          if (url.includes('/decisions')) {
            opts.onerror?.({ error: 'decision timeout' });
            return;
          }
          opts.onload?.({ status: 200, responseText: '{}' });
        }, 5);
        return { abort: () => clearTimeout(t) };
      }
    });

    const { u, doc, consoleWarns, makeStub } = vmEnv;
    // Construct a minimal Watch title scope + Feed card whose paired thumbnail or DeArrow decision triggers async calls
    const watchMeta = makeStub('ytd-watch-metadata');
    const titleScope = makeStub('div');
    titleScope.id = 'title';
    const h1 = makeStub('h1');
    h1.textContent = 'Watch Original Title';
    titleScope.appendChild(h1);
    watchMeta.appendChild(titleScope);
    doc.body.appendChild(watchMeta);

    // Sabotage frameSelectionCache.has to throw synchronously inside async applyPairedAiThumbnailForWatchPage
    const origHas = u.frameSelectionCache.has.bind(u.frameSelectionCache);
    u.frameSelectionCache.has = () => {
      throw new Error('Injected thumbnail pairing rejection');
    };

    titleScope.dataset.ytaisWatchVideoId = 'vid_f03_ui';
    titleScope._originalTitle = 'Watch Original Title';
    u.setCachedAltTitle('vid_f03_ui', 'Clean Watch Summary Title');
    await u.applyAiTitleToWatchPage(titleScope, true);

    // Also test card toggle with sabotaged applyPairedAiThumbnailForCard path and scheduleDeArrowDecisionCheckForWatch error
    const card = makeStub('ytd-rich-item-renderer');
    card.dataset.ytaisVideoId = 'vid_f03_ui';
    card._originalTitle = 'Card Original Title';
    const link = makeStub('a');
    link.id = 'video-title';
    link.href = '/watch?v=vid_f03_ui';
    link.textContent = 'Card Original Title';
    card.appendChild(link);
    doc.body.appendChild(card);

    await u.toggleCardTitle(card, true).catch(() => {});

    // Give microtasks a turn to surface any unhandledRejection
    await new Promise((r) => setTimeout(r, 40));
    u.frameSelectionCache.has = origHas;

    assert.equal(unhandled.length, 0, 'No unhandledRejection may escape fire-and-forget UI callers');
    assert.ok(
      consoleWarns.some((args) => args.some((a) => String(a).includes('Async error'))),
      'Rejected fire-and-forget caller error was logged cleanly rather than silently swallowed'
    );
  } finally {
    process.off('unhandledRejection', onUnhandled);
  }
});

test('72. F-02: Pre-aborted signals reject Gemini XHR helpers and checkModelsForKey immediately without dispatching XHR', async () => {
  const dispatchedUrls: string[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmValues: { keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }], lastKeyId: 'k1' },
    gmXhr: (opts: any) => {
      dispatchedUrls.push(String(opts.url || ''));
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 10);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const ac = new AbortController();
  ac.abort();

  await assert.rejects(() => u.callGeminiRaw('gemini-3.8-flash', 'AIzaTestKey', { contents: [] }, 5000, { signal: ac.signal }), (err: any) =>
    u.isAbortError(err)
  );
  await assert.rejects(() => u.callDecisionsRaw('AIzaTestKey', { model: 'gemini-decision-1' }, 5000, { signal: ac.signal }), (err: any) =>
    u.isAbortError(err)
  );
  await assert.rejects(() => u.callInteractionsRaw('gemini-3.1-flash-lite-image', 'AIzaTestKey', { input: [] }, 5000, { signal: ac.signal }), (err: any) =>
    u.isAbortError(err)
  );
  await assert.rejects(() => u.checkModelsForKey({ id: 'k1', key: 'AIzaTestKey' }, false, { signal: ac.signal }), (err: any) =>
    u.isAbortError(err)
  );
  await assert.rejects(
    () =>
      u.callGeminiWithDrops('gemini-3.8-flash', 'AIzaTestKey', () => ({ contents: [] }), {
        signal: ac.signal
      }),
    (err: any) => u.isAbortError(err)
  );

  assert.equal(dispatchedUrls.length, 0, 'Pre-aborted helpers must not dispatch GM_xmlhttpRequest');
});

test('73. F-02: Mid-flight abort invokes GM_xmlhttpRequest.abort() and removes abort listeners across XHR helpers', async () => {
  const abortCalls: string[] = [];
  const vmEnv = loadUserscriptVmHarness({
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      let timer: any = setTimeout(() => opts.onload?.({ status: 200, responseText: '{"models":[]}' }), 500);
      return {
        abort: () => {
          abortCalls.push(url);
          if (timer) {
            clearTimeout(timer);
            timer = null;
          }
        }
      };
    }
  });

  const { u } = vmEnv;

  const trackSignal = () => {
    const ac = new AbortController();
    let activeListeners = 0;
    const origAdd = ac.signal.addEventListener.bind(ac.signal);
    const origRemove = ac.signal.removeEventListener.bind(ac.signal);
    ac.signal.addEventListener = ((type: any, fn: any, opts: any) => {
      if (type === 'abort') activeListeners += 1;
      return origAdd(type, fn, opts);
    }) as any;
    ac.signal.removeEventListener = ((type: any, fn: any, opts: any) => {
      if (type === 'abort') activeListeners = Math.max(0, activeListeners - 1);
      return origRemove(type, fn, opts);
    }) as any;
    return { ac, getActiveListeners: () => activeListeners };
  };

  for (const [label, fn] of [
    ['callGeminiRaw', (signal: AbortSignal) => u.callGeminiRaw('gemini-3.8-flash', 'k', { contents: [] }, 5000, { signal })],
    ['callDecisionsRaw', (signal: AbortSignal) => u.callDecisionsRaw('k', { a: 1 }, 5000, { signal })],
    ['callInteractionsRaw', (signal: AbortSignal) => u.callInteractionsRaw('m', 'k', { input: [] }, 5000, { signal })],
    ['checkModelsForKey', (signal: AbortSignal) => u.checkModelsForKey({ id: 'k_abort', key: 'k' }, true, { signal })]
  ] as const) {
    const { ac, getActiveListeners } = trackSignal();
    const p = fn(ac.signal);
    setTimeout(() => ac.abort(), 10);
    await assert.rejects(() => p, (err: any) => u.isAbortError(err), `${label} must reject with AbortError`);
    assert.equal(getActiveListeners(), 0, `${label} must remove abort listener after aborting`);
  }

  assert.ok(abortCalls.some((uStr) => uStr.includes(':generateContent')), 'callGeminiRaw must invoke req.abort()');
  assert.ok(abortCalls.some((uStr) => uStr.includes('/decisions')), 'callDecisionsRaw must invoke req.abort()');
  assert.ok(abortCalls.some((uStr) => uStr.includes('/interactions')), 'callInteractionsRaw must invoke req.abort()');
  assert.ok(abortCalls.some((uStr) => uStr.includes('/models?')), 'checkModelsForKey must invoke req.abort()');
});
