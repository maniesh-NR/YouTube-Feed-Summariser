import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import {
  TEST_BOOTSTRAP_CONFIG_ALLOWLIST,
  resolveTestBootstrapConfig
} from './userscript-helpers.ts';

/**
 * Execution 3D (F-10) Integration & Orchestration Contract Suite.
 *
 * Architectural Testing Boundary (documented explicitly per F-10):
 * - This Node suite (`tsx --test`) validates pure helpers and runs the actual
 *   `youtube-feed-summariser.user.js` runtime inside an isolated `node:vm` context
 *   with mocked transport primitives (WebSocket, fetch, GM_xmlhttpRequest, print iframe)
 *   to deterministically test races, aborts, payload sanitization, and config bootstrap.
 * - Real React 19 UI behavioral tests (`src/App.tsx`, `FloatingSummaryWindow.tsx`,
 *   `SettingsModal.tsx`, `PodcastStudioPanel.tsx`) execute inside real headless Chromium
 *   via `test_simulator_ui.js` rather than Node grep checks or adding jsdom/@testing-library/react.
 */

function loadUserscriptVm(options: {
  bootstrapConfig?: unknown;
  authorizeTestHarness?: boolean;
  windowBootstrapConfig?: unknown;
  fetchImpl?: (url: string, init?: any) => Promise<any>;
  gmXhrImpl?: (opts: any) => any;
  webSocketCtor?: any;
  onAudioPlay?: (audio: any) => Promise<void>;
} = {}) {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const rawSource = fs.readFileSync(userscriptPath, 'utf8');
  const authorizeTestHarness = options.authorizeTestHarness !== false;
  const source = authorizeTestHarness
    ? `(function () {\nconst __YTAIS_TEST_HARNESS_CAPABILITY__ = Object.freeze({\n  authorized: true,\n  bootstrapConfig: ${JSON.stringify(options.bootstrapConfig ?? null)}\n});\n${rawSource}\n})();`
    : rawSource;

  const gmStore = new Map<string, any>();
  const appendedBodyNodes: any[] = [];

  const makeMockEl = (tag: string, ownerDoc?: any): any => {
    const attrs: Record<string, string> = {};
    const children: any[] = [];
    const listeners = new Map<string, Set<(ev?: any) => void>>();
    const classSet = new Set<string>();
    const el: any = {
      tagName: String(tag || 'div').toUpperCase(),
      nodeType: 1,
      style: {},
      dataset: {},
      className: '',
      _textContent: '',
      value: '',
      href: '',
      disabled: false,
      children,
      childNodes: children,
      parentNode: null,
      ownerDocument: ownerDoc || null,
      isConnected: true,
      get textContent() {
        if (this.children.length === 0) return this._textContent;
        return this.children.map((c: any) => c.textContent || '').join('') || this._textContent;
      },
      set textContent(v: string) {
        this._textContent = String(v ?? '');
        this.children.length = 0;
      },
      get firstChild() {
        return this.children[0] || null;
      },
      classList: {
        add: (...names: string[]) => {
          for (const n of names) classSet.add(n);
          el.className = Array.from(classSet).join(' ');
        },
        remove: (...names: string[]) => {
          for (const n of names) classSet.delete(n);
          el.className = Array.from(classSet).join(' ');
        },
        contains: (n: string) => classSet.has(n),
        toggle: (n: string, force?: boolean) => {
          const next = force === undefined ? !classSet.has(n) : Boolean(force);
          if (next) classSet.add(n);
          else classSet.delete(n);
          el.className = Array.from(classSet).join(' ');
          return next;
        }
      },
      setAttribute: (k: string, v: string) => { attrs[k] = String(v); },
      getAttribute: (k: string) => (k in attrs ? attrs[k] : null),
      hasAttribute: (k: string) => k in attrs,
      removeAttribute: (k: string) => { delete attrs[k]; },
      appendChild: (c: any) => {
        if (!c) return c;
        if (c.nodeType === 11 && Array.isArray(c.children)) {
          for (const child of c.children.slice()) el.appendChild(child);
          c.children.length = 0;
          return c;
        }
        c.parentNode = el;
        children.push(c);
        if (el === bodyEl) appendedBodyNodes.push(c);
        return c;
      },
      append: (...nodes: any[]) => {
        for (const n of nodes) {
          el.appendChild(typeof n === 'string' ? { nodeType: 3, textContent: n } : n);
        }
      },
      contains: (node: any) => node === el || children.some((c: any) => c === node || c.contains?.(node)),
      insertBefore: (c: any, ref: any) => {
        if (c) {
          c.parentNode = el;
          const idx = ref ? children.indexOf(ref) : 0;
          if (idx >= 0) children.splice(idx, 0, c);
          else children.unshift(c);
        }
        return c;
      },
      removeChild: (c: any) => {
        const idx = children.indexOf(c);
        if (idx !== -1) children.splice(idx, 1);
        if (c) c.parentNode = null;
        return c;
      },
      remove: () => {
        if (el.parentNode) el.parentNode.removeChild(el);
        el.isConnected = false;
      },
      addEventListener: (type: string, fn: (ev?: any) => void) => {
        if (!listeners.has(type)) listeners.set(type, new Set());
        listeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev?: any) => void) => {
        listeners.get(type)?.delete(fn);
      },
      dispatchEvent: (ev: any) => {
        for (const fn of Array.from(listeners.get(ev?.type) || [])) fn(ev);
        return true;
      },
      querySelector: (sel: string): any => {
        const queue = [...children];
        while (queue.length > 0) {
          const cur = queue.shift();
          if (!cur || cur.nodeType !== 1) continue;
          if (sel.startsWith('.')) {
            const cls = sel.slice(1);
            if (String(cur.className || '').split(/\s+/).includes(cls)) return cur;
          } else if (sel.toLowerCase() === cur.tagName.toLowerCase()) {
            return cur;
          }
          if (Array.isArray(cur.children)) queue.push(...cur.children);
        }
        return null;
      },
      querySelectorAll: (sel: string): any[] => {
        const out: any[] = [];
        const queue = [...children];
        while (queue.length > 0) {
          const cur = queue.shift();
          if (!cur || cur.nodeType !== 1) continue;
          if (sel.startsWith('.')) {
            const cls = sel.slice(1);
            if (String(cur.className || '').split(/\s+/).includes(cls)) out.push(cur);
          } else if (sel.toLowerCase() === cur.tagName.toLowerCase()) {
            out.push(cur);
          }
          if (Array.isArray(cur.children)) queue.push(...cur.children);
        }
        return out;
      },
      closest: () => null,
      attachShadow: () => {
        const sr = makeMockEl('shadow-root', ownerDoc);
        el.shadowRoot = sr;
        return sr;
      }
    };
    return el;
  };

  const docEl = makeMockEl('html');
  const headEl = makeMockEl('head');
  const bodyEl = makeMockEl('body');
  docEl.appendChild(headEl);
  docEl.appendChild(bodyEl);

  const createSubDocument = () => {
    const subHtml = makeMockEl('html');
    const subHead = makeMockEl('head');
    const subBody = makeMockEl('body');
    subHtml.appendChild(subHead);
    subHtml.appendChild(subBody);
    const subListeners = new Map<string, Set<(ev?: any) => void>>();
    const subWin: any = {
      addEventListener: (type: string, fn: (ev?: any) => void) => {
        if (!subListeners.has(type)) subListeners.set(type, new Set());
        subListeners.get(type)!.add(fn);
      },
      removeEventListener: (type: string, fn: (ev?: any) => void) => {
        subListeners.get(type)?.delete(fn);
      },
      dispatchEvent: (ev: any) => {
        for (const fn of Array.from(subListeners.get(ev?.type) || [])) fn(ev);
        return true;
      },
      focus: () => {},
      printCalls: 0,
      onPrintHook: null as null | (() => void),
      print() {
        subWin.printCalls += 1;
        if (typeof subWin.onPrintHook === 'function') subWin.onPrintHook();
      }
    };
    const subDoc: any = {
      documentElement: subHtml,
      head: subHead,
      body: subBody,
      title: '',
      createElement: (t: string) => makeMockEl(t, subDoc),
      createTextNode: (txt: string) => ({ nodeType: 3, textContent: String(txt || '') }),
      querySelector: (sel: string) => subHtml.querySelector(sel)
    };
    subWin.document = subDoc;
    return { subWin, subDoc };
  };

  const mockDocument: any = {
    readyState: 'complete',
    documentElement: docEl,
    head: headEl,
    body: bodyEl,
    createElement: (tag: string) => {
      const el = makeMockEl(tag, mockDocument);
      if (String(tag).toLowerCase() === 'iframe') {
        const { subWin, subDoc } = createSubDocument();
        el.contentWindow = subWin;
        el.contentDocument = subDoc;
      }
      return el;
    },
    createElementNS: (_ns: string, tag: string) => makeMockEl(tag, mockDocument),
    createDocumentFragment: () => {
      const frag = makeMockEl('document-fragment', mockDocument);
      frag.nodeType = 11;
      return frag;
    },
    createTextNode: (txt: string) => ({ nodeType: 3, textContent: String(txt || '') }),
    getElementById: (id: string) => bodyEl.querySelectorAll('div').find((n: any) => n.id === id) || null,
    querySelector: (sel: string) => docEl.querySelector(sel),
    querySelectorAll: (sel: string) => docEl.querySelectorAll(sel),
    addEventListener: () => {},
    removeEventListener: () => {}
  };

  const mockWindow: any = {
    location: { href: 'https://www.youtube.com/', pathname: '/', search: '', origin: 'https://www.youtube.com' },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: {
      _map: new Map<string, string>(),
      getItem(k: string) { return this._map.has(k) ? this._map.get(k) : null; },
      setItem(k: string, v: string) { this._map.set(k, String(v)); },
      removeItem(k: string) { this._map.delete(k); }
    },
    addEventListener: () => {},
    removeEventListener: () => {},
    navigator: { userAgent: 'node-vm', clipboard: { writeText: async () => {} } },
    speechSynthesis: { getVoices: () => [], cancel: () => {} },
    document: mockDocument
  };
  if (options.windowBootstrapConfig !== undefined) {
    mockWindow.__yt_summariser_test_bootstrap = options.windowBootstrapConfig;
  }
  mockWindow.window = mockWindow;

  const MockAudio = class {
    src: string;
    volume = 1;
    constructor(src = '') {
      this.src = src;
    }
    play() {
      if (options.onAudioPlay) return options.onAudioPlay(this);
      return Promise.resolve();
    }
    pause() {}
  };

  const fetchWrapper = async (url: string, init?: any) => {
    if (init?.signal?.aborted) {
      const err: any = new Error('Aborted');
      err.name = 'AbortError';
      throw err;
    }
    if (options.fetchImpl) {
      return options.fetchImpl(url, init);
    }
    return {
      ok: false,
      status: 404,
      text: async () => '',
      json: async () => ({})
    };
  };

  const context: Record<string, any> = {
    window: mockWindow,
    self: mockWindow,
    globalThis: mockWindow,
    document: mockDocument,
    navigator: mockWindow.navigator,
    location: mockWindow.location,
    localStorage: mockWindow.localStorage,
    console,
    setTimeout: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setTimeout(fn, ms, ...rest);
      h?.unref?.();
      return h;
    },
    clearTimeout,
    setInterval: (fn: (...a: any[]) => void, ms?: number, ...rest: any[]) => {
      const h = setInterval(fn, ms, ...rest);
      h?.unref?.();
      return h;
    },
    clearInterval,
    fetch: fetchWrapper,
    AbortController,
    AbortSignal,
    URL,
    Blob,
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    DOMException,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Audio: MockAudio,
    WebSocket: options.webSocketCtor,
    CSS: { escape: (s: string) => String(s) },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: class {},
    Event: class { constructor(public type: string) {} },
    CustomEvent: class { constructor(public type: string, public detail?: any) {} },
    GM_getValue: (k: string, d: any) => (gmStore.has(k) ? gmStore.get(k) : d),
    GM_setValue: (k: string, v: any) => { gmStore.set(k, v); },
    GM_deleteValue: (k: string) => { gmStore.delete(k); },
    GM_listValues: () => Array.from(gmStore.keys()),
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: (opts: any) => {
      if (options.gmXhrImpl) return options.gmXhrImpl(opts);
      return { abort: () => {} };
    }
  };
  if (options.webSocketCtor) {
    mockWindow.WebSocket = options.webSocketCtor;
  }

  vm.createContext(context);
  vm.runInContext(source, context, { filename: 'youtube-feed-summariser.user.js' });
  return {
    u: mockWindow.__yt_summariser_test,
    mockWindow,
    mockDocument,
    bodyEl,
    gmStore
  };
}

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
  assert.equal(u.CONFIG.version, '2.12.0', 'Non-allowlisted CONFIG fields remain immutable against bootstrap');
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

test('F-10D.1: fetchTranscriptRouteA covers A1 -> A2 (JSON3/XML) -> A3 (ANDROID -> IOS) + metadata merge + AbortSignal halt', async () => {
  // 1. A1 get_transcript succeeds -> does not call A2 timedtext or A3 player
  {
    const hits: string[] = [];
    const { u } = loadUserscriptVm({
      fetchImpl: async (url) => {
        hits.push(url);
        if (url.includes('/watch?v=A1_VID')) {
          return {
            ok: true,
            status: 200,
            text: async () => '<html>"getTranscriptEndpoint":{"params":"P_A1"},"INNERTUBE_API_KEY":"IT_KEY_1"</html>'
          };
        }
        if (url.includes('/youtubei/v1/get_transcript')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              actions: [{ updateEngagementPanelAction: { content: { transcriptSegmentRenderer: { startMs: '4500', snippet: { runs: [{ text: 'A1 segment' }] } } } } }]
            })
          };
        }
        return { ok: false, status: 404, text: async () => '' };
      }
    });
    const segs = await u.fetchTranscriptRouteA('A1_VID');
    assert.deepEqual(JSON.parse(JSON.stringify(segs)), [{ startMs: 4500, text: 'A1 segment' }]);
    assert.equal(hits.some((h) => h.includes('/youtubei/v1/player')), false, 'A1 short-circuits without hitting A3 player');
  }

  // 2. A1 fails (404) -> A2 captionTracks prefers manual English JSON3 & XML fallback without A3
  {
    const hits: string[] = [];
    const { u } = loadUserscriptVm({
      fetchImpl: async (url) => {
        hits.push(url);
        if (url.includes('/watch?v=A2_VID')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              '<script>"getTranscriptEndpoint":{"params":"P_FAIL"},"INNERTUBE_API_KEY":"IT_KEY_2","captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=A2_VID\\u0026lang=en","languageCode":"en"}]</script>'
          };
        }
        if (url.includes('/youtubei/v1/get_transcript')) {
          return { ok: false, status: 404, text: async () => 'missing' };
        }
        if (url.includes('fmt=json3')) {
          return { ok: false, status: 404, text: async () => '' };
        }
        if (url.includes('/api/timedtext?v=A2_VID')) {
          return {
            ok: true,
            status: 200,
            text: async () => '<transcript><text start="2.2" dur="1.5">XML &amp; caption fallback</text></transcript>'
          };
        }
        return { ok: false, status: 404, text: async () => '' };
      }
    });
    const segs = await u.fetchTranscriptRouteA('A2_VID');
    assert.deepEqual(JSON.parse(JSON.stringify(segs)), [{ startMs: 2200, text: 'XML & caption fallback' }]);
    assert.equal(hits.some((h) => h.includes('/youtubei/v1/player')), false, 'A2 short-circuits without hitting A3 player');
  }

  // 3. A3 ANDROID fails (500) -> falls back to IOS, picks manual English over ASR/French, updates watchMetadataCache
  {
    const playerClientsSeen: string[] = [];
    const timedtextHits: string[] = [];
    const { u } = loadUserscriptVm({
      fetchImpl: async (url, init) => {
        if (url.includes('/watch?v=A3_VID')) {
          return {
            ok: true,
            status: 200,
            text: async () => '<html><script>"INNERTUBE_API_KEY":"IT_KEY_3","VISITOR_DATA":"VIS_3"</script></html>'
          };
        }
        if (url.includes('/youtubei/v1/player')) {
          const payload = JSON.parse(String(init?.body || '{}'));
          const clientName = payload?.context?.client?.clientName;
          playerClientsSeen.push(clientName);
          if (clientName === 'ANDROID') {
            return { ok: false, status: 500, json: async () => ({}) };
          }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              videoDetails: {
                videoId: 'A3_VID',
                title: 'IOS Merged Title',
                author: 'IOS Author',
                shortDescription: 'Detailed technical description enriched from IOS player payload for metadata cache.',
                lengthSeconds: '420'
              },
              captions: {
                playerCaptionsTracklistRenderer: {
                  captionTracks: [
                    { baseUrl: 'https://www.youtube.com/api/timedtext?v=A3_VID&lang=es', languageCode: 'es', kind: 'asr' },
                    { baseUrl: 'https://www.youtube.com/api/timedtext?v=A3_VID&lang=en&kind=asr', languageCode: 'en', kind: 'asr' },
                    { baseUrl: 'https://www.youtube.com/api/timedtext?v=A3_VID&lang=en', languageCode: 'en' }
                  ]
                }
              }
            })
          };
        }
        if (url.includes('/api/timedtext')) {
          timedtextHits.push(url);
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ events: [{ tStartMs: 9100, segs: [{ utf8: 'IOS EN manual' }] }] })
          };
        }
        return { ok: false, status: 404, text: async () => '' };
      }
    });
    const segs = await u.fetchTranscriptRouteA('A3_VID');
    assert.deepEqual(playerClientsSeen, ['ANDROID', 'IOS'], 'Falls back cleanly from ANDROID to IOS InnerTube client');
    assert.equal(timedtextHits.length, 1);
    assert.ok(timedtextHits[0].includes('lang=en') && !timedtextHits[0].includes('kind=asr'), 'Prioritizes manual English captionTrack');
    assert.deepEqual(JSON.parse(JSON.stringify(segs)), [{ startMs: 9100, text: 'IOS EN manual' }]);
    const cachedMeta = u.watchMetadataCache.get('A3_VID');
    assert.equal(cachedMeta?.title, 'IOS Merged Title', 'A3 merges player metadata into watchMetadataCache');
    assert.equal(cachedMeta?.author, 'IOS Author');
  }

  // 4. Mid-chain AbortSignal abort during ANDROID halts before IOS is requested
  {
    const ctrl = new AbortController();
    const playerClientsSeen: string[] = [];
    const { u } = loadUserscriptVm({
      fetchImpl: async (url, init) => {
        if (url.includes('/watch?v=A3_ABORT')) {
          return {
            ok: true,
            status: 200,
            text: async () => '<html><script>"INNERTUBE_API_KEY":"IT_ABORT"</script></html>'
          };
        }
        if (url.includes('/youtubei/v1/player')) {
          const clientName = JSON.parse(String(init?.body || '{}'))?.context?.client?.clientName;
          playerClientsSeen.push(clientName);
          ctrl.abort();
          const err: any = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        }
        return { ok: false, status: 404, text: async () => '' };
      }
    });
    await assert.rejects(
      () => u.fetchTranscriptRouteA('A3_ABORT', ctrl.signal),
      (err: any) => u.isAbortError(err)
    );
    assert.deepEqual(playerClientsSeen, ['ANDROID'], 'Aborting during ANDROID stops chain before IOS client call');
  }
});

test('F-10D.2: callGeminiWithDrops handles multi-stage degradation, non-drop QUOTA/auth errors, mid-drop abort, and late responses', async () => {
  // 1. Multi-stage progressive drops: file_data -> mediaResolution -> thinking -> tools -> success on attempt 5
  {
    const bodies: any[] = [];
    const drops: Array<[string, string | undefined]> = [];
    const responses = [
      { status: 400, responseText: JSON.stringify({ error: { message: 'Unsupported file_data part' } }) },
      { status: 400, responseText: JSON.stringify({ error: { message: 'Invalid mediaResolution parameter' } }) },
      { status: 400, responseText: JSON.stringify({ error: { message: 'thinkingLevel unsupported' } }) },
      { status: 429, responseText: JSON.stringify({ error: { message: 'SearchGroundingToolQuota exceeded' } }) },
      { status: 200, responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Final clean answer' }] } }] }) }
    ];
    let idx = 0;
    const { u } = loadUserscriptVm({
      gmXhrImpl: (opts) => {
        bodies.push(JSON.parse(String(opts.data || '{}')));
        const next = responses[idx++];
        setTimeout(() => opts.onload?.(next), 5);
        return { abort: () => {} };
      }
    });

    const out = await u.callGeminiWithDrops(
      'gemini-3.8-flash',
      'AIzaDropTest',
      (flags: any) => ({ flags }),
      {
        onDrop: (kind: string, reason?: string) => drops.push([kind, reason])
      }
    );
    assert.equal(out.dropFileData, true);
    assert.equal(out.dropMediaRes, true);
    assert.equal(out.dropThink, true);
    assert.equal(out.dropTools, true);
    assert.equal(bodies.length, 5);
    assert.deepEqual(drops, [
      ['video_file_data', 'video_limit'],
      ['mediaResolution', undefined],
      ['thinking', undefined],
      ['tools', 'tool_quota']
    ]);
  }

  // 2. Non-drop 429 daily quota and 401 unauthorized reject immediately without dropping tools
  for (const errResp of [
    { status: 429, responseText: JSON.stringify({ error: { message: 'Daily quota exhausted for free tier' } }) },
    { status: 401, responseText: JSON.stringify({ error: { message: 'API key not valid' } }) }
  ]) {
    let attempts = 0;
    const { u } = loadUserscriptVm({
      gmXhrImpl: (opts) => {
        attempts += 1;
        setTimeout(() => opts.onload?.(errResp), 5);
        return { abort: () => {} };
      }
    });
    await assert.rejects(() =>
      u.callGeminiWithDrops('gemini-3.8-flash', 'AIzaKey', () => ({}))
    );
    assert.equal(attempts, 1, `Status ${errResp.status} fails on attempt 1 without dropping tools`);
  }

  // 3 & 4. Mid-drop AbortSignal abort halts further attempts and late onload after abort is ignored
  {
    const ctrl = new AbortController();
    let attempts = 0;
    let lateOnload: ((r: any) => void) | null = null;
    const { u } = loadUserscriptVm({
      gmXhrImpl: (opts) => {
        attempts += 1;
        if (attempts === 1) {
          setTimeout(() => opts.onload?.({ status: 400, responseText: JSON.stringify({ error: { message: 'Invalid mediaResolution' } }) }), 5);
        } else {
          lateOnload = opts.onload;
        }
        return { abort: () => {} };
      }
    });

    await assert.rejects(
      () =>
        u.callGeminiWithDrops('gemini-3.8-flash', 'AIzaKey', () => ({}), {
          signal: ctrl.signal,
          onDrop: () => {
            ctrl.abort();
          }
        }),
      (err: any) => u.isAbortError(err)
    );
    assert.equal(attempts, 1, 'Aborting inside onDrop prevents second Gemini request');

    // Also test abort while XHR 2 is in-flight -> late onload does not throw or resolve
    const ctrl2 = new AbortController();
    attempts = 0;
    const { u: u2 } = loadUserscriptVm({
      gmXhrImpl: (opts) => {
        attempts += 1;
        lateOnload = opts.onload;
        return { abort: () => {} };
      }
    });
    const p2 = u2.callGeminiWithDrops('gemini-3.8-flash', 'AIzaKey', () => ({}), { signal: ctrl2.signal });
    ctrl2.abort();
    await assert.rejects(() => p2, (err: any) => u2.isAbortError(err));
    assert.doesNotThrow(() => {
      lateOnload?.({ status: 200, responseText: JSON.stringify({ candidates: [] }) });
    });
  }
});
