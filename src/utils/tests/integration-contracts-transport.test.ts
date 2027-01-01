import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  TEST_BOOTSTRAP_CONFIG_ALLOWLIST,
  resolveTestBootstrapConfig
} from '../userscript-helpers.ts';
import { loadUserscriptVm } from './integration-vm-harness.ts';

/**
 * Integration & Orchestration Contract Suite — Part 1 (Bootstrap, Live WS, PDF, Transcript & Drops).
 * Covers F-10A.1, F-10A.2, F-10B, F-10C, F-10D.1, and F-10D.2.
 */
test('F-10A.1: resolveTestBootstrapConfig enforces strict numeric allowlist, bounds, and prototype-pollution rejection + AUD-08 parity', () => {
  const vmEnv = loadUserscriptVm();
  const u = vmEnv.u;

  assert.deepEqual(
    JSON.parse(JSON.stringify(u.TEST_BOOTSTRAP_CONFIG_ALLOWLIST)),
    TEST_BOOTSTRAP_CONFIG_ALLOWLIST,
    'Userscript and TS helper share exact allowlist definition'
  );

  // Reject array or primitive inputs
  assert.deepEqual(resolveTestBootstrapConfig(null), { appliedKeys: [], rejectedKeys: [], overrides: {} });
  assert.deepEqual(resolveTestBootstrapConfig(['heartbeatMs']), { appliedKeys: [], rejectedKeys: [], overrides: {} });

  const maliciousInput: Record<string, unknown> = Object.create(null);
  maliciousInput.heartbeatMs = 300.9; // floor -> 300
  maliciousInput.staleMs = 1500;
  maliciousInput.askConcurrency = 1;
  maliciousInput.version = '9.9.9'; // non-allowlisted string
  maliciousInput.debug = 0; // non-allowlisted numeric
  maliciousInput.textModels = ['evil']; // non-allowlisted array
  maliciousInput.askLoadMs = 50; // below min (200)
  maliciousInput.askAnswerMs = 9999999; // above max (300000)
  maliciousInput.askSendTimeoutMs = Number.NaN; // non-finite
  Object.defineProperty(maliciousInput, '__proto__', { value: 123, enumerable: true });
  Object.defineProperty(maliciousInput, 'constructor', { value: 123, enumerable: true });

  const hRes = resolveTestBootstrapConfig(maliciousInput);
  const uRes = JSON.parse(JSON.stringify(u.resolveTestBootstrapConfig(maliciousInput)));
  assert.deepEqual(uRes, hRes, 'AUD-08 parity holds for resolveTestBootstrapConfig');
  assert.deepEqual(hRes.overrides, { heartbeatMs: 300, staleMs: 1500, askConcurrency: 1 });
  assert.ok(hRes.rejectedKeys.includes('version'));
  assert.ok(hRes.rejectedKeys.includes('debug'));
  assert.ok(hRes.rejectedKeys.includes('textModels'));
  assert.ok(hRes.rejectedKeys.includes('askLoadMs'));
  assert.ok(hRes.rejectedKeys.includes('askAnswerMs'));
  assert.ok(hRes.rejectedKeys.includes('askSendTimeoutMs'));
  assert.ok(hRes.rejectedKeys.includes('__proto__'));
  assert.ok(hRes.rejectedKeys.includes('constructor'));
});

test('F-10A.2: Userscript consumes lexical capability bootstrap before AskSemaphore construction, defaults debug=false, and locks out window globals', () => {
  const bootstrap = {
    heartbeatMs: 250,
    staleMs: 1200,
    askConcurrency: 1,
    askSendEventsMs: 180,
    askSendTimeoutMs: 1900,
    version: 'hacked',
    debug: true
  };
  const { u, mockWindow } = loadUserscriptVm({
    bootstrapConfig: bootstrap,
    windowBootstrapConfig: { heartbeatMs: 99 }
  });

  assert.equal('__yt_summariser_test_bootstrap' in mockWindow, false, 'Untrusted window bootstrap scrubbed after init');
  assert.equal(Object.isFrozen(u.appliedTestConfig), true, 'appliedTestConfig metadata is frozen');
  assert.equal(u.CONFIG.heartbeatMs, 250, 'Lexical capability overrides applied rather than untrusted window bootstrap');
  assert.equal(u.CONFIG.staleMs, 1200);
  assert.equal(u.CONFIG.askConcurrency, 1);
  assert.equal(u.CONFIG.askSendEventsMs, 180);
  assert.equal(u.CONFIG.askSendTimeoutMs, 1900);
  assert.equal(u.CONFIG.version, '2.13.0', 'Non-allowlisted CONFIG fields remain immutable against bootstrap');
  assert.equal(u.CONFIG.debug, false, 'H-02: Production CONFIG.debug defaults false even if bootstrap attempts debug=true');
  assert.equal(u.askLimiter.max, 1, 'askLimiter instantiated with bootstrapped CONFIG.askConcurrency');
  assert.deepEqual(Array.from(u.appliedTestConfig.rejectedKeys).sort(), ['debug', 'version']);

  // H-02: Unbootstrapped execution does NOT expose window.__yt_summariser_test even with poisoned window properties
  const unbootstrapped = loadUserscriptVm({
    authorizeTestHarness: false,
    windowBootstrapConfig: { heartbeatMs: 120 }
  });
  assert.equal(unbootstrapped.u, undefined, 'Unbootstrapped execution never exposes window.__yt_summariser_test');
  assert.equal('__yt_summariser_test' in unbootstrapped.mockWindow, false);

  const harnessSrc = fs.readFileSync(path.resolve(process.cwd(), 'harness.js'), 'utf8');
  assert.equal(/scriptContent\s*\.replace\s*\(/.test(harnessSrc), false, 'harness.js performs zero .replace() mutations on userscript source');
  assert.ok(harnessSrc.includes('assertTestConfigApplied'), 'harness.js strictly verifies startup bootstrap application');
});

test('F-10B: Live Follow-Up WebSocket handles async Blob frames, race after close, duplicate submit lock & disconnect cleanup', async () => {
  const wsInstances: any[] = [];
  class MockWebSocket {
    static OPEN = 1;
    static CLOSED = 3;
    readyState = 0;
    sent: string[] = [];
    closed = false;
    onopen: (() => void) | null = null;
    onmessage: ((evt: { data: any }) => Promise<void> | void) | null = null;
    onerror: ((err?: any) => void) | null = null;
    onclose: (() => void) | null = null;
    constructor(public url: string) {
      wsInstances.push(this);
    }
    send(payload: string) {
      this.sent.push(payload);
    }
    close() {
      if (this.closed) return;
      this.closed = true;
      this.readyState = 3;
      this.onclose?.();
    }
  }

  let restCalls = 0;
  const gmRequests: any[] = [];
  const { u, gmStore } = loadUserscriptVm({
    webSocketCtor: MockWebSocket,
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      if (url.includes(':generateContent')) {
        restCalls += 1;
        const bodyObj = JSON.parse(String(opts.data || '{}'));
        setTimeout(() => {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [{ content: { parts: [{ text: `REST reply for: ${bodyObj?.contents?.slice(-1)?.[0]?.parts?.[0]?.text || 'q'}` }] } }]
            })
          });
        }, 15);
      } else if (url.includes('/models')) {
        setTimeout(() => {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              models: [
                { name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] },
                { name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent'] }
              ]
            })
          });
        }, 5);
      } else {
        setTimeout(() => {
          opts.onload?.({ status: 404, responseText: '{}' });
        }, 5);
      }
      gmRequests.push(opts);
      return { abort: () => {} };
    }
  });

  gmStore.set('keys', [{ id: 'k1', name: 'Test', key: 'AIzaTestLiveKey' }]);
  const win = u.openForVideo({ videoId: 'LIVE_VM_01', title: 'Live WS Test' });
  win.status = 'done';
  win.text = '## TL;DR\nSolid-state electrolyte safety test.';
  win.followUpMode = 'live';
  win.liveFollowUpModel = 'gemini-3.8-live';
  win.renderAll();

  await win.startLiveFollowUpSession();
  const ws1 = wsInstances[0];
  assert.ok(ws1, 'MockWebSocket created');
  ws1.readyState = 1;
  ws1.onopen?.();
  assert.equal(win.liveSessionState, 'connected');
  assert.equal(ws1.sent.length, 1, 'Setup frame sent on open');

  // 1. Rapid double sendFollowUp invocation emits only 1 clientContent WS frame
  win.composerTa.value = 'First live question';
  const sendP1 = win.sendFollowUp();
  const sendP2 = win.sendFollowUp(); // blocked while busy
  assert.equal(ws1.sent.length, 2, 'Rapid duplicate sendFollowUp sends only one clientContent WS frame');

  // Deliver Blob frame resolved asynchronously via evt.data.text()
  const blobFrame = {
    text: async () =>
      JSON.stringify({
        serverContent: {
          modelTurn: { parts: [{ text: 'Live Blob chunk A. ' }] },
          turnComplete: false
        }
      })
  };
  await ws1.onmessage?.({ data: blobFrame });
  await ws1.onmessage?.({
    data: {
      text: async () =>
        JSON.stringify({
          serverContent: {
            modelTurn: { parts: [{ text: 'Chunk B.' }] },
            turnComplete: true
          }
        })
    }
  });
  await Promise.all([sendP1, sendP2]);
  assert.equal(restCalls, 0, 'Live WS response completed without invoking REST fallback');
  assert.equal(win.turns.length, 1);
  assert.equal(win.turns[0].a, 'Live Blob chunk A. Chunk B.');

  // 2. Async Blob evt.data.text() race: close window while text() is pending -> resolved chunk MUST NOT mutate closed window or cache!
  let resolveSlowBlob!: (val: string) => void;
  const slowBlobPromise = new Promise<string>((r) => {
    resolveSlowBlob = r;
  });
  win.composerTa.value = 'Raced live turn';
  const racedSend = win.sendFollowUp();
  const pendingMsgPromise = ws1.onmessage?.({
    data: { text: () => slowBlobPromise }
  });
  // Stop session and close window BEFORE slow Blob text resolves
  win.close();
  assert.equal(ws1.closed, true, 'Closing window cleanly closes active WebSocket');
  assert.equal(win.liveResponseBuffer, '');
  resolveSlowBlob(
    JSON.stringify({
      serverContent: {
        modelTurn: { parts: [{ text: 'Late ghost response' }] },
        turnComplete: true
      }
    })
  );
  await Promise.all([racedSend, pendingMsgPromise]);
  assert.equal(win.turns.length, 1, 'Closed window ignores late resolved Blob WS message');
  assert.equal(win.liveResponseBuffer, '', 'liveResponseBuffer stays empty after closed race');
  assert.equal(restCalls, 0, 'Intentional close does not fall back to REST');

  // 3. Disconnect mid-turn while window stays open falls back cleanly to single REST query
  const win2 = u.openForVideo({ videoId: 'LIVE_VM_02', title: 'Fallback WS Test' });
  win2.status = 'done';
  win2.text = 'Summary body';
  win2.followUpMode = 'live';
  win2.renderAll();
  await win2.startLiveFollowUpSession();
  const ws2 = wsInstances[1];
  ws2.readyState = 1;
  ws2.onopen?.();
  win2.liveResponseBuffer = 'stale partial';
  win2.composerTa.value = 'Fallback question';
  const fallbackSend = win2.sendFollowUp();
  ws2.onerror?.(new Error('socket dropped'));
  ws2.close();
  await fallbackSend;

  assert.equal(restCalls, 1, 'Unexpected WS disconnect mid-turn falls back to a single REST call');
  assert.equal(win2.turns.length, 1);
  assert.ok(win2.notes.some((n: string) => n.includes('Live WebSocket fell back cleanly to REST')));
  assert.equal(win2.liveResponseBuffer, '', 'Partial buffer reset after disconnect');
  win2.close();
});

test('F-10C: exportAsPdf builds literal safe text DOM nodes without HTML parsing and cleans up iframes on afterprint & print error', async () => {
  const { u, bodyEl } = loadUserscriptVm();
  const xssTitle = '<img src=x onerror=window.__xssTitle=1><script>window.__xss=1</script>';
  const fakeWin = {
    videoId: 'XSS_VID_01"&test=1',
    title: xssTitle,
    source: 'text',
    mode: 'summary',
    modelId: 'gemini-3.8-flash',
    text: '## TL;DR\n- Literal <b>HTML</b> & <script>alert(1)</script> stays escaped',
    fact: { text: 'Verified <svg onload=alert(2)> check.' },
    turns: [{ q: '<img src=x>', a: '<iframe src=javascript:alert(3)></iframe>' }]
  };

  u.exportAsPdf(fakeWin);
  const iframes1 = bodyEl.querySelectorAll('iframe');
  assert.equal(iframes1.length, 1, 'Hidden print iframe created for PDF export');
  const iframe1 = iframes1[0];
  const h1 = iframe1.contentDocument.body.querySelector('h1');
  assert.equal(h1.textContent, xssTitle, 'Title rendered via textContent preserves literal payload');
  assert.equal(iframe1.contentDocument.body.querySelector('script'), null, 'No script elements injected into print document');

  // Wait past 250ms printTimer firing
  await new Promise((r) => setTimeout(r, 310));
  assert.equal(iframe1.contentWindow.printCalls, 1, 'contentWindow.print() called once');
  iframe1.contentWindow.dispatchEvent({ type: 'afterprint' });
  iframe1.contentWindow.dispatchEvent({ type: 'afterprint' }); // idempotent repeat
  assert.equal(bodyEl.querySelectorAll('iframe').length, 0, 'afterprint removes print iframe cleanly and idempotently');

  // Print throwing error must also remove iframe synchronously in timer catch
  u.exportAsPdf(fakeWin);
  const iframe2 = bodyEl.querySelectorAll('iframe')[0];
  assert.ok(iframe2);
  iframe2.contentWindow.onPrintHook = () => {
    throw new Error('Print dialog cancelled / blocked');
  };
  await new Promise((r) => setTimeout(r, 310));
  assert.equal(bodyEl.querySelectorAll('iframe').length, 0, 'Print error immediately cleans up print iframe');
});

