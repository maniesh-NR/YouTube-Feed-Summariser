import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUserscriptVmHarness } from './vm-harness';

test('74. F-02: runPolicy abort during retry backoff cancels immediately without retrying or falling back', async () => {
  const modelsTried: string[] = [];
  let abortScheduled = false;
  let jobRef: any = null;
  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1'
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
                { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] }
              ]
            })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          modelsTried.push(url);
          opts.onload?.({
            status: 503,
            responseText: JSON.stringify({ error: { message: 'Temporary overload' } })
          });
          if (!abortScheduled && jobRef) {
            abortScheduled = true;
            // Abort deterministically once runPolicy enters the 2500ms retry backoff after the 503
            setTimeout(() => jobRef.abort(), 25);
          }
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u } = vmEnv;
  const win = new u.SummaryWindow('vid_f02_retry', 'Retry Cancel Video');
  win.modelId = 'gemini-3.8-flash';
  const job = {
    id: 'job_retry_abort',
    cancelled: false,
    abortController: new AbortController(),
    abort() {
      this.cancelled = true;
      this.abortController.abort();
    }
  };
  jobRef = job;

  const startedAt = Date.now();
  await assert.rejects(
    () =>
      u.runPolicy(
        win,
        job,
        () => ({ makeBody: () => ({ contents: [] }) }),
        { retries: 3, fallback: true, startModel: 'gemini-3.8-flash' }
      ),
    (err: any) => u.isAbortError(err)
  );
  const elapsed = Date.now() - startedAt;

  assert.ok(elapsed < 800, `Expected immediate cancellation during retry backoff, took ${elapsed}ms`);
  assert.equal(modelsTried.length, 1, 'Aborted runPolicy must neither retry nor fall back to next model');
});

test('75. F-02: fetchWithTimeout & getTranscriptText propagate AbortSignal and never enter Route B or retry delay when aborted', async () => {
  let routeBCreatedIframe = false;
  const fetchCalls: string[] = [];

  const vmEnv = loadUserscriptVmHarness({
    fetchImpl: async (url: string, opts: any) => {
      fetchCalls.push(String(url));
      return new Promise((_resolve, reject) => {
        if (opts?.signal?.aborted) {
          const e = new Error('The operation was aborted');
          e.name = 'AbortError';
          reject(e);
          return;
        }
        opts?.signal?.addEventListener(
          'abort',
          () => {
            const e = new Error('The operation was aborted');
            e.name = 'AbortError';
            reject(e);
          },
          { once: true }
        );
      });
    }
  });

  const { u, doc } = vmEnv;
  const origCreateEl = doc.createElement;
  doc.createElement = (tag: string) => {
    if (String(tag).toLowerCase() === 'iframe') routeBCreatedIframe = true;
    return origCreateEl(tag);
  };

  const ac = new AbortController();
  setTimeout(() => ac.abort(), 15);

  const start = Date.now();
  await assert.rejects(
    () => u.getTranscriptText('vid_f02_tx', 2, ac.signal, { allowIframeFallback: true }),
    (err: any) => u.isAbortError(err)
  );
  const elapsed = Date.now() - start;

  assert.ok(elapsed < 500, `Aborted getTranscriptText should reject promptly without waiting retry delay (took ${elapsed}ms)`);
  assert.equal(fetchCalls.length, 1, 'Should only start initial watch fetch before abort');
  assert.equal(routeBCreatedIframe, false, 'Aborted Route A must not fall back to Route B iframe');

  // Verify fetchWithTimeout throws AbortError for external abort even when timeout is large
  const ac2 = new AbortController();
  setTimeout(() => ac2.abort(), 10);
  await assert.rejects(
    () => u.fetchWithTimeout('/watch?v=x', { signal: ac2.signal }, 30000),
    (err: any) => u.isAbortError(err)
  );
});

test('76. F-02: fetchTranscriptRouteB rejects within overall timeout before onload and cleans up iframe and abort listener', async () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u, doc } = vmEnv;

  const iframesCreated: any[] = [];
  const origCreateEl = doc.createElement;
  doc.createElement = (tag: string) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'iframe') iframesCreated.push(el);
    return el;
  };

  const ac = new AbortController();
  let activeAbortListeners = 0;
  const origAdd = ac.signal.addEventListener.bind(ac.signal);
  const origRemove = ac.signal.removeEventListener.bind(ac.signal);
  ac.signal.addEventListener = ((t: any, fn: any, opts: any) => {
    if (t === 'abort') activeAbortListeners += 1;
    return origAdd(t, fn, opts);
  }) as any;
  ac.signal.removeEventListener = ((t: any, fn: any, opts: any) => {
    if (t === 'abort') activeAbortListeners = Math.max(0, activeAbortListeners - 1);
    return origRemove(t, fn, opts);
  }) as any;

  // Never call iframe.onload; Route B must still fail cleanly at overallTimeoutMs
  await assert.rejects(
    () => u.fetchTranscriptRouteB('vid_never_loads', ac.signal, { overallTimeoutMs: 60 }),
    /timed out/i
  );

  assert.equal(iframesCreated.length, 1);
  assert.equal(iframesCreated[0].isConnected, false, 'Timed-out Route B iframe must be removed from DOM');
  assert.equal(activeAbortListeners, 0, 'Route B abort listener must be removed after settlement');

  // Now verify Route B mid-flight abort removes iframe immediately
  const ac2 = new AbortController();
  setTimeout(() => ac2.abort(), 15);
  await assert.rejects(
    () => u.fetchTranscriptRouteB('vid_abort_routeb', ac2.signal, { overallTimeoutMs: 5000 }),
    (err: any) => u.isAbortError(err)
  );
  assert.equal(iframesCreated.length, 2);
  assert.equal(iframesCreated[1].isConnected, false, 'Aborted Route B iframe must be removed from DOM');
});

test('77. F-02: runYouTubeAsk abort clears polling interval, removes listener and iframe, and frees semaphore', async () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u, doc } = vmEnv;

  let docQueryCount = 0;
  const iframesCreated: any[] = [];
  const origCreateEl = doc.createElement;
  doc.createElement = (tag: string) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'iframe') {
      const innerDoc = vmEnv.makeStub('document');
      const origQsAll = innerDoc.querySelectorAll.bind(innerDoc);
      innerDoc.querySelectorAll = (sel: string) => {
        docQueryCount += 1;
        return origQsAll(sel);
      };
      el.contentDocument = innerDoc;
      el.contentWindow = { document: innerDoc, focus() {} };
      iframesCreated.push(el);
    }
    return el;
  };

  const ac = new AbortController();
  let activeAbortListeners = 0;
  const origAdd = ac.signal.addEventListener.bind(ac.signal);
  const origRemove = ac.signal.removeEventListener.bind(ac.signal);
  ac.signal.addEventListener = ((t: any, fn: any, opts: any) => {
    if (t === 'abort') activeAbortListeners += 1;
    return origAdd(t, fn, opts);
  }) as any;
  ac.signal.removeEventListener = ((t: any, fn: any, opts: any) => {
    if (t === 'abort') activeAbortListeners = Math.max(0, activeAbortListeners - 1);
    return origRemove(t, fn, opts);
  }) as any;

  const p = u.runYouTubeAsk('vid_ask_abort', 'Summarize video', { isSummary: true, signal: ac.signal });
  await new Promise((r) => setTimeout(r, 150));
  ac.abort();

  await assert.rejects(() => p, (err: any) => u.isAbortError(err));
  const queriesAtAbort = docQueryCount;
  await new Promise((r) => setTimeout(r, 250));

  assert.equal(docQueryCount, queriesAtAbort, 'Polling interval must stop immediately after runYouTubeAsk abort');
  assert.equal(activeAbortListeners, 0, 'Abort listener must be removed after runYouTubeAsk settles');
  assert.equal(iframesCreated[0].isConnected, false, 'Ask helper iframe must be removed from DOM on abort');

  // Verify askLimiter semaphore was released cleanly by immediately starting & aborting another pre-aborted/short Ask
  const ac2 = new AbortController();
  setTimeout(() => ac2.abort(), 20);
  await assert.rejects(
    () => u.runYouTubeAsk('vid_ask_after', 'Follow up', { isSummary: false, signal: ac2.signal }),
    (err: any) => u.isAbortError(err)
  );
  assert.equal(iframesCreated.length, 2, 'Semaphore must be released so subsequent Ask calls are not deadlocked');
});

test('78. F-02: SummaryWindow.startJob() and close() abort only previous job without aborting new active job', async () => {
  const gmAborts: string[] = [];
  const resolvers: Array<{ url: string; onload: (r: any) => void }> = [];

  const vmEnv = loadUserscriptVmHarness({
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({
                models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }]
              })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      resolvers.push({ url, onload: opts.onload });
      return { abort: () => gmAborts.push(url) };
    }
  });

  const { u } = vmEnv;
  const win = new u.SummaryWindow('vid_f02_restart', 'Restart Isolation Video');
  win.modelId = 'gemini-3.8-flash';
  win.source = 'video';
  win.opts.img = false;
  win.opts.gen = false;
  win.opts.fc = false;
  win.opts.src = false;
  win.opts.fallback = false;

  win.startJob();
  const job1 = win.currentJob;
  for (let i = 0; i < 40 && resolvers.length < 1; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolvers.length >= 1, 'First job XHR started');

  win.startJob();
  const job2 = win.currentJob;
  assert.notEqual(job1, job2);
  assert.equal(job1.cancelled, true, 'job1 must be marked cancelled when job2 starts');
  assert.equal(job1.abortController.signal.aborted, true, 'job1 signal must be aborted');
  assert.equal(job2.cancelled, false, 'job2 must stay active');
  assert.equal(job2.abortController.signal.aborted, false, 'job2 signal must not be aborted');
  assert.ok(gmAborts.some((x) => x.includes(':generateContent')), 'job1 active XHR handle must be aborted');

  for (let i = 0; i < 40 && resolvers.length < 2; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolvers.length >= 2, 'Second job XHR started');
  resolvers[1].onload({
    status: 200,
    responseText: JSON.stringify({
      candidates: [{ content: { parts: [{ text: '## TL;DR\nSecond job clean completion.' }] } }]
    })
  });
  await new Promise((r) => setTimeout(r, 30));
  assert.equal(win.status, 'done');
  assert.ok(win.text.includes('Second job clean completion.'));

  win.close();
  assert.equal(job2.cancelled, true);
  assert.equal(job2.abortController.signal.aborted, true);
});
