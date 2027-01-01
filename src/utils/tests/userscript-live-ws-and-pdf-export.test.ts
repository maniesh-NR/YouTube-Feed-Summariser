import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUserscriptVmHarness } from './vm-harness';

function createMockWebSocketCtor(behavior: {
  onSend?: (ws: any, payload: any, sentFrames: any[]) => void;
} = {}) {
  const instances: any[] = [];
  class MockWebSocket {
    url: string;
    readyState = 0;
    onopen: (() => void) | null = null;
    onmessage: ((evt: { data: string }) => any) | null = null;
    onerror: ((evt?: any) => void) | null = null;
    onclose: (() => void) | null = null;
    sent: any[] = [];
    closeCalls = 0;

    constructor(url: string) {
      this.url = url;
      instances.push(this);
      const t = setTimeout(() => {
        if (this.readyState === 0) {
          this.readyState = 1;
          this.onopen?.();
        }
      }, 5);
      t?.unref?.();
    }

    send(raw: string) {
      const parsed = JSON.parse(raw);
      this.sent.push(parsed);
      behavior.onSend?.(this, parsed, this.sent);
    }

    close() {
      this.closeCalls += 1;
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.onclose?.();
    }

    emitServerMessage(obj: any) {
      return this.onmessage?.({ data: JSON.stringify(obj) });
    }
  }
  return { MockWebSocket, instances };
}

test('79. F-04: Connected Live WebSocket dispatches follow-up exclusively over WebSocket with zero REST calls and no duplicate [Live Voice] turn', async () => {
  const restUrls: string[] = [];
  const { MockWebSocket, instances } = createMockWebSocketCtor({
    onSend(ws, payload) {
      if (payload?.clientContent?.turns) {
        setTimeout(() => {
          ws.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Live part 1. ' }] } } });
          ws.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Live part 2.' }] }, turnComplete: true } });
        }, 10);
      }
    }
  });

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      restUrls.push(String(opts.url || ''));
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_f04_ws_only', 'Live WS Exclusive');
  win.followUpMode = 'live';
  win.status = 'done';
  win.text = '## TL;DR\nOriginal summary.';
  win.composerTa = makeStub('textarea');

  await win.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(instances.length, 1);
  assert.equal(win.liveSessionState, 'connected');

  win.composerTa.value = 'What was the main conclusion?';
  await win.sendFollowUp();

  assert.equal(restUrls.length, 0, 'Connected Live WS must make zero REST :generateContent calls');
  assert.equal(win.turns.length, 1, 'Exactly one turn must be recorded (no duplicate [Live Voice] turn)');
  assert.equal(win.turns[0].q, 'What was the main conclusion?');
  assert.equal(win.turns[0].a, 'Live part 1. Live part 2.');
  assert.equal(win.busy, false);
  assert.equal(win.status, 'done');

  win.close();
});

test('80. F-04: Disconnected Live follow-up mode dispatches a single REST call without touching WebSocket', async () => {
  const restGenerateCalls: string[] = [];
  const { MockWebSocket, instances } = createMockWebSocketCtor();

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          restGenerateCalls.push(url);
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'REST single response.' }] } }]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_f04_rest_only', 'Disconnected REST Only');
  win.followUpMode = 'live';
  win.liveWs = null;
  win.status = 'done';
  win.text = '## TL;DR\nSummary text.';
  win.composerTa = makeStub('textarea');
  win.composerTa.value = 'Answer via REST?';

  await win.sendFollowUp();
  assert.equal(instances.length, 0);
  assert.equal(restGenerateCalls.length, 1, 'Exactly one REST call must execute when WS is disconnected');
  assert.equal(win.turns.length, 1);
  assert.equal(win.turns[0].a, 'REST single response.');
});

test('81. F-04: Live WebSocket error or timeout falls back cleanly to a single REST call and suppresses late WS frames', async () => {
  const restGenerateCalls: string[] = [];
  const { MockWebSocket, instances } = createMockWebSocketCtor({
    onSend(ws, payload) {
      if (payload?.clientContent?.turns) {
        // Trigger send failure via error event immediately after send
        setTimeout(() => {
          ws.onerror?.(new Error('WS frame write failed'));
        }, 5);
      }
    }
  });

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: {
      keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }],
      lastKeyId: 'k1',
      lastModel: 'gemini-3.8-flash'
    },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          restGenerateCalls.push(url);
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({
              candidates: [{ content: { parts: [{ text: 'Fallback REST answer.' }] } }]
            })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_f04_fallback', 'WS Fallback');
  win.followUpMode = 'live';
  win.status = 'done';
  win.text = 'Summary';
  win.composerTa = makeStub('textarea');

  await win.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const ws1 = instances[0];

  win.composerTa.value = 'Fallback question';
  await win.sendFollowUp();

  assert.equal(restGenerateCalls.length, 1, 'Must fall back to single REST request on WS failure');
  assert.equal(win.turns.length, 1);
  assert.equal(win.turns[0].a, 'Fallback REST answer.');

  // Late frame from invalidated ws1 must be ignored completely
  await ws1.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Stale late WS answer' }] }, turnComplete: true } });
  assert.equal(win.turns.length, 1, 'Late ws1 frame after REST fallback must not append duplicate turn');

  // Now test WS timeout (socket stays connected technically, but waiter times out and late turn arrives afterwards)
  const { MockWebSocket: TimeoutWs, instances: timeoutInstances } = createMockWebSocketCtor();
  const vmEnv2 = loadUserscriptVmHarness({
    webSocketCtor: TimeoutWs,
    gmValues: { keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }], lastKeyId: 'k1' },
    gmXhr: (opts: any) => {
      const url = String(opts.url || '');
      const t = setTimeout(() => {
        if (url.includes('/models?')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] })
          });
          return;
        }
        if (url.includes(':generateContent')) {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'REST timeout recovery.' }] } }] })
          });
          return;
        }
        opts.onload?.({ status: 200, responseText: '{}' });
      }, 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const win2 = new vmEnv2.u.SummaryWindow('vid_f04_timeout', 'WS Timeout Recovery');
  win2.followUpMode = 'live';
  win2.opts.liveTurnTimeoutMs = 55;
  win2.status = 'done';
  win2.text = 'Summary';
  win2.composerTa = vmEnv2.makeStub('textarea');

  await win2.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const ws2 = timeoutInstances[0];

  win2.composerTa.value = 'Timed out WS turn';
  await win2.sendFollowUp();
  assert.equal(win2.turns.length, 1);
  assert.equal(win2.turns[0].a, 'REST timeout recovery.');

  // Simulate late WS chunks & turnComplete arriving after timeout fallback already closed ws2
  await ws2.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Late chunk' }] }, turnComplete: true } });
  assert.equal(win2.turns.length, 1, 'Late timeout WS frame must never create duplicate turn');
});

test('82. F-04: Out-of-order / stale Live session messages are ignored without corrupting turns', async () => {
  const { MockWebSocket, instances } = createMockWebSocketCtor({
    onSend(ws, payload) {
      if (payload?.clientContent?.turns && instances.length === 2 && ws === instances[1]) {
        setTimeout(() => {
          ws.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Session 2 fresh answer.' }] }, turnComplete: true } });
        }, 10);
      }
    }
  });

  const vmEnv = loadUserscriptVmHarness({
    webSocketCtor: MockWebSocket,
    gmValues: { keys: [{ id: 'k1', name: 'K1', key: 'AIzaTestKey' }], lastKeyId: 'k1' }
  });

  const { u, makeStub } = vmEnv;
  const win = new u.SummaryWindow('vid_f04_order', 'Out of order guard');
  win.followUpMode = 'live';
  win.status = 'done';
  win.text = 'Summary';
  win.composerTa = makeStub('textarea');

  await win.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const ws1 = instances[0];

  // Replace with session 2
  await win.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const ws2 = instances[1];
  assert.ok(ws1.closeCalls >= 1, 'Previous WS session must be closed when starting new session');
  assert.notEqual(ws1, ws2);

  // Out-of-order frame delivered to superseded ws1 must be ignored
  await ws1.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Stale ws1 reply' }] }, turnComplete: true } });
  assert.equal(win.turns.length, 0);

  win.composerTa.value = 'Fresh session question';
  await win.sendFollowUp();
  assert.equal(win.turns.length, 1);
  assert.equal(win.turns[0].a, 'Session 2 fresh answer.');

  win.close();
});

