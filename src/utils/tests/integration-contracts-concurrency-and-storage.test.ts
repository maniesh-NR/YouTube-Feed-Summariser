import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUserscriptVm } from './integration-vm-harness.ts';

/**
 * Integration & Orchestration Contract Suite — Part 2A (Fact-Check & Translate Concurrency).
 * Covers F-10D.3 through F-10D.4.
 */
test('F-10D.3: H-04 SummaryWindow.runFactCheck aborts on close/startJob/modeSwitch, suppresses abort errors, and completes cleanly while minimized', async () => {
  const deferredFactChecks: Array<{
    resolve: (text: string) => void;
    rejectStatus: (status: number, msg: string) => void;
    aborted: boolean;
    signalSeen: boolean;
  }> = [];

  const env = loadUserscriptVm({
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        setTimeout(() => {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash' }] })
          });
        }, 0);
        return { abort: () => {} };
      }
      if (url.includes(':generateContent')) {
        const entry = {
          aborted: false,
          signalSeen: true,
          resolve: (text: string) => {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })
            });
          },
          rejectStatus: (status: number, message: string) => {
            opts.onload?.({
              status,
              responseText: JSON.stringify({ error: { message } })
            });
          }
        };
        deferredFactChecks.push(entry);
        return {
          abort: () => {
            entry.aborted = true;
            opts.onabort?.();
          }
        };
      }
      return { abort: () => {} };
    }
  });
  const { u, gmStore } = env;
  gmStore.set('keys', [{ id: 'k_fc', name: 'Fact Key', key: 'AIzaTestKey12345' }]);

  const flushMicrotasks = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 4));
  };

  const winMode = new u.SummaryWindow('vid_fc_mode', 'Fact Mode Video');
  winMode.opts = { ...winMode.opts, fallback: false, fc: true, src: false, factModel: 'gemini-2.5-flash' };
  winMode.status = 'done';
  winMode.mode = 'summary';
  winMode.source = 'transcript';
  winMode.text = 'Original summary text to fact check';
  const pMode = winMode.runFactCheck();
  await flushMicrotasks();
  assert.equal(deferredFactChecks.length, 1);
  assert.equal(winMode.factStatus, 'loading');

  winMode.mode = 'podcast';
  winMode.onModeOrSourceChanged();
  await pMode;
  assert.equal(deferredFactChecks[0].aborted, true, 'Switching away from summary aborts active fact-check XHR');
  assert.notEqual(winMode.factStatus, 'error', 'Aborting fact-check must not enter error state');
  deferredFactChecks[0].resolve('## Fact-check\nLate stale result');
  await flushMicrotasks();
  assert.equal(winMode.fact, null, 'Late fact-check response after mode switch is suppressed');
  winMode.close();

  const winClose = new u.SummaryWindow('vid_fc_close', 'Fact Close Video');
  winClose.opts = { ...winClose.opts, fallback: false, fc: true, src: false, factModel: 'gemini-2.5-flash' };
  winClose.status = 'done';
  winClose.mode = 'summary';
  winClose.source = 'transcript';
  winClose.text = 'Summary before close';
  const pClose = winClose.runFactCheck();
  await flushMicrotasks();
  assert.equal(deferredFactChecks.length, 2);
  winClose.close();
  await pClose;
  assert.equal(deferredFactChecks[1].aborted, true, 'Closing window aborts active fact-check');
  assert.equal(gmStore.has('sum:vid_fc_close:transcript'), false, 'Aborted fact-check must not write cache');

  const winMin = new u.SummaryWindow('vid_fc_min', 'Fact Minimized Video');
  winMin.opts = { ...winMin.opts, fallback: false, fc: true, src: false, factModel: 'gemini-2.5-flash' };
  winMin.status = 'done';
  winMin.mode = 'summary';
  winMin.source = 'transcript';
  winMin.text = 'Summary for minimized completion';
  const pMin = winMin.runFactCheck();
  await flushMicrotasks();
  assert.equal(deferredFactChecks.length, 3);
  winMin.minimize();
  assert.equal(winMin.isOpen, false);
  assert.equal(deferredFactChecks[2].aborted, false, 'Minimizing must not cancel active fact-check');
  deferredFactChecks[2].resolve('## Fact-check\nVerified while minimized');
  await pMin;
  assert.equal(winMin.factStatus, 'done');
  assert.ok(String(winMin.fact?.text || '').includes('Verified while minimized'));
  winMin.close();
});

test('F-10D.4: H-04 SummaryWindow.translateCurrentContent supersedes rapid language switch cleanly and cancels on modeSwitch/close', async () => {
  const translateCalls: Array<{
    idx: number;
    aborted: boolean;
    resolve: (text: string) => void;
    rejectAbort: () => void;
  }> = [];

  const env = loadUserscriptVm({
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      if (url.includes('/models?')) {
        setTimeout(() => {
          opts.onload?.({
            status: 200,
            responseText: JSON.stringify({ models: [{ name: 'models/gemini-2.5-flash' }] })
          });
        }, 0);
        return { abort: () => {} };
      }
      if (url.includes('/v1beta/decisions')) {
        setTimeout(() => {
          opts.onload?.({ status: 404, responseText: '{}' });
        }, 0);
        return { abort: () => {} };
      }
      if (url.includes(':generateContent')) {
        const idx = translateCalls.length + 1;
        const entry = {
          idx,
          aborted: false,
          resolve: (text: string) => {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })
            });
          },
          rejectAbort: () => opts.onabort?.()
        };
        translateCalls.push(entry);
        return {
          abort: () => {
            entry.aborted = true;
            opts.onabort?.();
          }
        };
      }
      return { abort: () => {} };
    }
  });
  const { u, gmStore } = env;
  gmStore.set('keys', [{ id: 'k_tr', name: 'Translate Key', key: 'AIzaTestKey12345' }]);

  const flush = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 4));
  };

  const win = new u.SummaryWindow('vid_tr_4c1', 'Translate Race');
  win.opts = { ...win.opts, fallback: false };
  win.status = 'done';
  win.mode = 'summary';
  win.source = 'transcript';
  win.text = 'Hello world summary';

  const pEs = win.translateCurrentContent('Spanish');
  await flush();
  assert.equal(translateCalls.length, 1);
  assert.equal(win.translating, true);
  assert.equal(win._translatingTargetLang, 'Spanish');

  const pJa = win.translateCurrentContent('Japanese');
  await flush();
  assert.equal(translateCalls[0].aborted, true, 'Request 1 (Spanish) aborted when Japanese is requested');
  assert.equal(translateCalls.length, 2);
  assert.equal(win._translatingTargetLang, 'Japanese');

  translateCalls[0].resolve('Hola mundo tarde');
  await pEs;
  assert.equal(win.translating, true, 'Spanish cleanup must not clear Japanese translating flag');

  translateCalls[1].resolve('Konnichiwa sekai');
  await pJa;
  assert.equal(win.translating, false);
  assert.equal(win.translatedLang, 'Japanese');
  assert.equal(win.translatedText, 'Konnichiwa sekai');
  assert.equal(win.translationActive, true);
  assert.equal(win.translateError, '');

  const pFr = win.translateCurrentContent('French');
  await flush();
  assert.equal(translateCalls.length, 3);
  win.mode = 'podcast';
  win.onModeOrSourceChanged();
  await pFr;
  assert.equal(translateCalls[2].aborted, true);
  assert.equal(win.translating, false);
  assert.equal(win.translateError, '');
  win.close();
});
