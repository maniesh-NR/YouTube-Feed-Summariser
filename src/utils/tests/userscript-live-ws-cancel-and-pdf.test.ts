import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadUserscriptVmHarness } from './vm-harness';

function createMockWebSocketCtor() {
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
    send(raw: string) { this.sent.push(JSON.parse(raw)); }
    close() {
      this.closeCalls += 1;
      if (this.readyState === 3) return;
      this.readyState = 3;
      this.onclose?.();
    }
    emitServerMessage(obj: any) { return this.onmessage?.({ data: JSON.stringify(obj) }); }
  }
  return { MockWebSocket, instances };
}

test('83. F-04: close() and startJob() mid-follow-up cancel WS/REST turns and block cache/history/commit/status corruption', async () => {
  let resolveRestFollowUp: ((r: any) => void) | null = null;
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
      if (url.includes('/models?')) {
        const t = setTimeout(
          () =>
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ models: [{ name: 'models/gemini-3.8-flash', supportedGenerationMethods: ['generateContent'] }] })
            }),
          5
        );
        return { abort: () => clearTimeout(t) };
      }
      if (url.includes(':generateContent')) {
        return {
          abort: () => {},
          _captured: (resolveRestFollowUp = (payload: any) => opts.onload?.(payload))
        };
      }
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  });

  const { u, makeStub, gmSetCalls } = vmEnv;

  const winA = new u.SummaryWindow('vid_f04_close', 'Close Mid-FollowUp');
  winA.followUpMode = 'live';
  winA.status = 'done';
  winA.text = 'Summary A';
  winA.composerTa = makeStub('textarea');
  await winA.startLiveFollowUpSession();
  await new Promise((r) => setTimeout(r, 20));
  const wsA = instances[0];

  winA.composerTa.value = 'Closed before answer';
  const pendingFollowA = winA.sendFollowUp();
  await new Promise((r) => setTimeout(r, 15));

  const writesBeforeClose = gmSetCalls.filter((c) => c.key.startsWith('cache:') || c.key.startsWith('chat:') || c.key.startsWith('win:')).length;
  winA.close();
  await pendingFollowA;
  await wsA.emitServerMessage({ serverContent: { modelTurn: { parts: [{ text: 'Post-close ghost reply' }] }, turnComplete: true } });

  assert.ok(wsA.closeCalls >= 1, 'close() must close open Live WebSocket');
  assert.equal(winA.turns.length, 0, 'Closed window must not append follow-up turns after close()');
  const writesAfterClose = gmSetCalls.filter((c) => c.key.startsWith('cache:') || c.key.startsWith('chat:') || c.key.startsWith('win:')).length;
  assert.equal(writesAfterClose, writesBeforeClose, 'Closed window must not write cache, chat history, or window state after close()');

  const winB = new u.SummaryWindow('vid_f04_restart', 'Restart Mid-FollowUp');
  winB.followUpMode = 'standard';
  winB.modelId = 'gemini-3.8-flash';
  winB.source = 'video';
  winB.opts.img = false;
  winB.opts.gen = false;
  winB.opts.fc = false;
  winB.opts.src = false;
  winB.opts.fallback = false;
  winB.status = 'done';
  winB.text = 'Original Summary B';
  winB.turns = [{ id: 't1', q: 'Initial Q', a: 'Initial A', model: 'gemini-3.8-flash' }];
  winB.composerTa = makeStub('textarea');
  winB.composerTa.value = 'Follow-up before regenerate';

  const prevResolve = resolveRestFollowUp;
  resolveRestFollowUp = null;
  const followPromise = winB.sendFollowUp();
  for (let i = 0; i < 40 && !resolveRestFollowUp; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolveRestFollowUp, 'Follow-up REST request initiated');
  const staleResponder = resolveRestFollowUp!;
  resolveRestFollowUp = prevResolve;

  winB.startJob();
  assert.equal(winB.status, 'loading', 'Restarted job must set status=loading');
  assert.equal(winB.busy, true);

  staleResponder({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'STALE_FOLLOWUP_ANSWER' }] } }] })
  });
  await followPromise;

  assert.equal(winB.status, 'loading', 'Stale follow-up finally must NOT overwrite restarted job status="done"');
  assert.equal(winB.busy, true, 'Stale follow-up finally must NOT clobber restarted job busy=false');
  assert.equal(winB.turns.length, 1, 'Stale follow-up must NOT append turn to restarted job');

  winB.status = 'done';
  winB.busy = false;
  resolveRestFollowUp = null;
  const regenPromise = winB.regenerateFollowUpTurn(0, 'Edited Q');
  for (let i = 0; i < 40 && !resolveRestFollowUp; i++) {
    await new Promise((r) => setTimeout(r, 10));
  }
  assert.ok(resolveRestFollowUp, 'Regenerate follow-up REST request initiated');
  const staleRegenResponder = resolveRestFollowUp!;

  winB.startJob();
  staleRegenResponder({
    status: 200,
    responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'STALE_REGEN_ANSWER' }] } }] })
  });
  await regenPromise;

  assert.equal(winB.status, 'loading', 'Stale regenerateFollowUpTurn must not overwrite restarted job status');
  assert.equal(winB.turns[0].a, 'Initial A', 'Stale regenerateFollowUpTurn must not mutate existing turn');

  winB.close();
});

test('84. F-05: exportAsPdf builds printable document via safe DOM nodes without HTML string sinks and handles afterprint, late afterprint, bounded fallback, print() error, and idempotent cleanup', async () => {
  const vmEnv = loadUserscriptVmHarness();
  const { u, doc, getPendingTimeouts } = vmEnv;

  const createdIframes: any[] = [];
  const sinkCalls: string[] = [];
  const printCalls: any[] = [];
  const removedListeners: string[] = [];

  const origCreateEl = doc.createElement;
  doc.createElement = (tag: string) => {
    const el = origCreateEl(tag);
    if (String(tag).toLowerCase() === 'iframe') {
      const innerDoc = el.contentDocument;
      innerDoc.open = () => { sinkCalls.push('open'); };
      innerDoc.write = () => { sinkCalls.push('write'); };
      innerDoc.writeln = () => { sinkCalls.push('writeln'); };
      innerDoc.close = () => { sinkCalls.push('close'); };
      const origRemoveEv = el.contentWindow.removeEventListener;
      el.contentWindow.removeEventListener = (type: string, fn: any) => {
        removedListeners.push(type);
        return origRemoveEv(type, fn);
      };
      el.contentWindow.print = () => { printCalls.push(el); };
      createdIframes.push(el);
    }
    return el;
  };

  const payload = '</title><img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
  const winStub = {
    videoId: 'vid&xss=1',
    title: payload,
    mode: 'summary',
    source: 'video',
    text: '## Heading <script>bad()</script>\n- Item <img src=x>\nBody <svg onload=alert(1)> text.',
    fact: { text: 'Verified claim <script>factXss()</script> <img src=x onerror=1>' },
    turns: [{ q: 'Question <script>q()</script>', a: 'Answer <img src=x>' }],
    showTtsFeedback: () => {}
  };

  const getNewTimersSince = (baselineHandles: Set<any>) =>
    getPendingTimeouts().filter(
      (t) => !baselineHandles.has(t.handle) && (t.ms === 250 || t.ms >= 4000 || t.fn?.name === 'cleanupPrintIframe')
    );

  const baseline1 = new Set(getPendingTimeouts().map((t) => t.handle));
  u.exportAsPdf(winStub);
  assert.equal(createdIframes.length, 1);
  const iframe1 = createdIframes[0];
  const innerDoc1 = iframe1.contentDocument;

  assert.equal(sinkCalls.length, 0, 'exportAsPdf must not call doc.open/write/writeln/close');
  assert.equal(innerDoc1.querySelectorAll('script').length, 0, 'Malicious title/body/fact/QA must not spawn script tags');
  assert.equal(innerDoc1.querySelectorAll('img').length, 0, 'Malicious title/body/fact/QA must not spawn img tags');
  assert.equal(innerDoc1.querySelectorAll('svg').length, 0, 'Malicious body must not spawn svg tags');
  const titleNode = innerDoc1.head.querySelector('title');
  assert.equal(titleNode?.textContent, payload, 'Title text must be preserved literally via textContent');
  const h1Node = innerDoc1.body.querySelector('h1');
  assert.equal(h1Node?.textContent, payload, 'H1 heading must be preserved literally via textContent');
  const linkNode = innerDoc1.body.querySelector('a');
  assert.ok(linkNode?.textContent.includes('watch?v=vid%26xss%3D1'), 'videoId query component must be URI-encoded');
  assert.ok(innerDoc1.body.querySelector('.fact-section')?.textContent?.includes('<script>factXss()</script>'));
  assert.ok(innerDoc1.body.querySelector('.qa-item')?.textContent?.includes('<script>q()</script>'));

  await new Promise((r) => setTimeout(r, 300));
  assert.equal(printCalls.length, 1, 'print() must be invoked once ready');
  assert.equal(iframe1.isConnected, true, 'Returning from print() must keep iframe connected until afterprint or fallback');
  assert.equal(iframe1.contentWindow._getListenerCount('afterprint'), 1);
  const fallbackTimers1 = getNewTimersSince(baseline1).filter((t) => t.ms >= 30000);
  assert.equal(fallbackTimers1.length, 1, 'Bounded fallback cleanup timer (>=30s) must be scheduled without premature 4s teardown');
  assert.equal(fallbackTimers1[0].ms, 60000);

  await new Promise((r) => setTimeout(r, 60));
  assert.equal(iframe1.isConnected, true, 'Iframe must survive well past initial print return while awaiting late afterprint');
  iframe1.contentWindow.dispatchEvent('afterprint');
  assert.equal(iframe1.isConnected, false, 'Late afterprint event must immediately remove print iframe');
  assert.equal(doc.body.querySelectorAll('iframe').length, 0);
  assert.equal(iframe1.contentWindow._getListenerCount('afterprint'), 0, 'All afterprint listeners must be cleared');
  assert.equal(getNewTimersSince(baseline1).length, 0, 'All PDF timers must be cleared after afterprint');
  assert.ok(removedListeners.includes('afterprint'));

  iframe1.contentWindow.dispatchEvent('afterprint');
  assert.equal(doc.body.querySelectorAll('iframe').length, 0);
  assert.equal(getNewTimersSince(baseline1).length, 0);

  const baseline2 = new Set(getPendingTimeouts().map((t) => t.handle));
  u.exportAsPdf(winStub);
  const iframeNoAfter = createdIframes[1];
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(iframeNoAfter.isConnected, true);
  assert.equal(iframeNoAfter.contentWindow._getListenerCount('afterprint'), 1);
  const fallbackTimerNoAfter = getNewTimersSince(baseline2).find((t) => t.ms === 60000);
  assert.ok(fallbackTimerNoAfter, 'Fallback timer must exist when afterprint never fires');
  fallbackTimerNoAfter!.trigger();
  assert.equal(iframeNoAfter.isConnected, false, 'Bounded fallback timer must remove iframe when afterprint never arrives');
  assert.equal(iframeNoAfter.contentWindow._getListenerCount('afterprint'), 0, 'Fallback cleanup must detach afterprint listener');
  assert.equal(doc.body.querySelectorAll('iframe').length, 0);
  assert.equal(getNewTimersSince(baseline2).length, 0, 'No pending PDF timers should remain after fallback cleanup');

  const origPrintDoc = doc.createElement;
  let printAttempted = false;
  doc.createElement = (tag: string) => {
    const el = origPrintDoc(tag);
    if (String(tag).toLowerCase() === 'iframe') {
      el.contentWindow.print = () => {
        printAttempted = true;
        throw new Error('Simulated print failure');
      };
    }
    return el;
  };
  const baseline3 = new Set(getPendingTimeouts().map((t) => t.handle));
  u.exportAsPdf(winStub);
  const iframeErr = createdIframes[2];
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(printAttempted, true);
  assert.equal(iframeErr.isConnected, false, 'Iframe must be removed immediately when print() throws');
  assert.equal(iframeErr.contentWindow._getListenerCount('afterprint'), 0);
  assert.equal(doc.body.querySelectorAll('iframe').length, 0);
  assert.equal(getNewTimersSince(baseline3).length, 0);

  const appPath = path.resolve(process.cwd(), 'src/App.tsx');
  const exportHookPath = path.resolve(process.cwd(), 'src/hooks/useSimExports.ts');
  const appSrc =
    fs.readFileSync(appPath, 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimController.ts'), 'utf8') +
    '\n' +
    fs.readFileSync(path.resolve(process.cwd(), 'src/hooks/useSimControllerCore.ts'), 'utf8');
  const exportHookSrc = fs.readFileSync(exportHookPath, 'utf8');
  assert.match(appSrc, /useSimExports\(/);
  assert.match(exportHookSrc, /const handleExportPdf =/);
  assert.match(exportHookSrc, /contentWin\.addEventListener\('afterprint', cleanupIframe, \{ once: true \}\)/);
  assert.match(exportHookSrc, /setTimeout\(cleanupIframe, 60000\)/);
  assert.equal(/\bdoc\.(?:open|write|writeln|close)\s*\(/.test(appSrc + '\n' + exportHookSrc), false);
});
