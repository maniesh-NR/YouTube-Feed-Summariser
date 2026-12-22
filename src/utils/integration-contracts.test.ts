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
  initialGmData?: Record<string, any>;
  onGmList?: () => void;
  onGmGet?: (key: string) => void;
  onGmSet?: (key: string, val: any, store: Map<string, any>) => void;
} = {}) {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const rawSource = fs.readFileSync(userscriptPath, 'utf8');
  const authorizeTestHarness = options.authorizeTestHarness !== false;
  const source = authorizeTestHarness
    ? `(function () {\nconst __YTAIS_TEST_HARNESS_CAPABILITY__ = Object.freeze({\n  authorized: true,\n  bootstrapConfig: ${JSON.stringify(options.bootstrapConfig ?? null)}\n});\n${rawSource}\n})();`
    : rawSource;

  const gmStore = new Map<string, any>(Object.entries(options.initialGmData || {}));
  const gmValueListeners = new Map<string, Array<(name: string, oldVal: any, newVal: any, remote: boolean) => void>>();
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
    GM_getValue: (k: string, d: any) => {
      options.onGmGet?.(k);
      return gmStore.has(k) ? gmStore.get(k) : d;
    },
    GM_setValue: (k: string, v: any) => {
      if (options.onGmSet) {
        options.onGmSet(k, v, gmStore);
      } else {
        gmStore.set(k, v);
      }
    },
    GM_deleteValue: (k: string) => { gmStore.delete(k); },
    GM_listValues: () => {
      options.onGmList?.();
      return Array.from(gmStore.keys());
    },
    GM_addValueChangeListener: (key: string, fn: any) => {
      if (!gmValueListeners.has(key)) gmValueListeners.set(key, []);
      gmValueListeners.get(key)!.push(fn);
      return gmValueListeners.get(key)!.length;
    },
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
    gmStore,
    gmValueListeners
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

  // 1. Mode switch mid-flight aborts fact-check, avoids factStatus='error', and does not write stale cache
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

  // 2. Closing window mid-flight aborts & suppresses cache write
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

  // 3. Minimized completion still commits & persists using captured context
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

  // Start Spanish translation, then immediately supersede with Japanese before Spanish resolves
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

  // Even if Spanish somehow tries to deliver late response after abort, Japanese stays untouched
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

  // Mode switch during a 3rd translation aborts cleanly without error state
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

test('F-10D.5: H-04 generatePodcastFromSummary, continuePodcastGeneration, and prefetchPodcastTurnAudio enforce episodeId/genToken cancellation', async () => {
  const genCalls: Array<{
    idx: number;
    aborted: boolean;
    resolve: (text: string) => void;
    rejectStatus: (status: number, msg: string) => void;
  }> = [];
  const audioPrefetchCalls: Array<{ idx: number; aborted: boolean }> = [];

  const env = loadUserscriptVm({
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      const bodyStr = String(opts.data || '');
      if (url.includes('/v1beta/decisions')) {
        setTimeout(() => opts.onload?.({ status: 404, responseText: '{}' }), 0);
        return { abort: () => {} };
      }
      if (url.includes(':generateContent')) {
        if (url.includes('-tts') || bodyStr.includes('"AUDIO"')) {
          const idx = audioPrefetchCalls.length + 1;
          const aEntry = { idx, aborted: false };
          audioPrefetchCalls.push(aEntry);
          return {
            abort: () => {
              aEntry.aborted = true;
              opts.onabort?.();
            }
          };
        }
        const idx = genCalls.length + 1;
        const entry = {
          idx,
          aborted: false,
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
        genCalls.push(entry);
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
  gmStore.set('keys', [{ id: 'k_pod', name: 'Pod Key', key: 'AIzaTestKey12345' }]);

  const flush = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 4));
  };

  // 1. Closing during Part 1 generation aborts request and does NOT fall back to deterministic script or write storage
  const winClosePart1 = new u.SummaryWindow('vid_pod_close1', 'Pod Close Part 1');
  winClosePart1.mode = 'podcast';
  winClosePart1.status = 'done';
  winClosePart1.text = 'Section one summary.\n\nSection two details.';
  winClosePart1.podcastSummaryText = winClosePart1.text;
  const pClose1 = winClosePart1.generatePodcastFromSummary();
  await flush();
  assert.equal(genCalls.length, 1);
  winClosePart1.close();
  await pClose1;
  assert.equal(genCalls[0].aborted, true, 'Part 1 request aborted on close');
  assert.equal(winClosePart1.podcastEpisode, null, 'Closed window must not create deterministic fallback episode');
  assert.equal(gmStore.has('pod:vid_pod_close1'), false, 'Closed window must not persist podcast episode');

  // 2. Multi-part continuation + prefetch abortion when episode is regenerated mid-Part-2
  const winMulti = new u.SummaryWindow('vid_pod_multi', 'Pod Multi-Part');
  winMulti.mode = 'podcast';
  winMulti.status = 'done';
  // Construct > 1400 chars so splitSummaryIntoPodcastSections creates 2 parts
  winMulti.text = `${'First part explains distributed consensus. '.repeat(25)}\n\n${'Second part explains Raft log replication. '.repeat(25)}`;
  winMulti.podcastSummaryText = winMulti.text;
  const pMulti = winMulti.generatePodcastFromSummary();
  await flush();
  assert.equal(genCalls.length, 2);
  genCalls[1].resolve('TITLE: Consensus Show\nHOST_1 (Maya): Welcome to Part 1.\nHOST_2 (Leo): Glad to discuss consensus.');
  await pMulti;
  await flush();

  const ep1Id = winMulti.podcastEpisode?.episodeId;
  assert.ok(ep1Id && ep1Id.startsWith('pod_ep_'), 'Part 1 stamped with explicit episodeId');
  assert.equal(winMulti.podcastGeneratingMore, true, 'Continuation started for Part 2');
  assert.equal(genCalls.length, 3, 'Part 2 continuation script request in flight');
  assert.ok(audioPrefetchCalls.length >= 2, 'Upcoming turns prefetch started real audio XHRs');

  // Seed a stale prefetch waiter alongside the active ones
  const fakeCtrl = new AbortController();
  winMulti._podcastAudioWaiters.add(fakeCtrl);

  // Regenerate triggers cancelPodcastGeneration -> aborts Part 2 and pending audio waiters
  const pRegen = winMulti.generatePodcastFromSummary();
  await flush();
  assert.equal(genCalls[2].aborted, true, 'Part 2 continuation aborted when episode regenerated');
  assert.equal(fakeCtrl.signal.aborted, true, 'Pending podcast audio waiter aborted on regeneration');
  assert.equal(audioPrefetchCalls.every((c) => c.aborted), true, 'All in-flight TTS prefetch XHRs aborted on regeneration');
  assert.equal(winMulti.podcastAudioPrefetch.size, 0, 'Podcast audio prefetch cache cleared on regeneration');
  assert.equal(genCalls.length, 4);

  // Close second generation cleanly too
  winMulti.close();
  await pRegen;
  assert.equal(genCalls[3].aborted, true);
});

test('F-10D.6: H-04 submitPodcastInteraction enforces opSeq/episodeId/mode ownership, suppresses fallback on abort, and respects continueAudioOnMinimize', async () => {
  const qaCalls: Array<{
    idx: number;
    aborted: boolean;
    resolve: (text: string) => void;
  }> = [];
  let audioPlayCalls = 0;

  const env = loadUserscriptVm({
    onAudioPlay: async () => {
      audioPlayCalls += 1;
    },
    gmXhrImpl: (opts) => {
      const url = String(opts.url || '');
      if (url.includes('/v1beta/decisions')) {
        setTimeout(() => opts.onload?.({ status: 404, responseText: '{}' }), 0);
        return { abort: () => {} };
      }
      if (url.includes(':generateContent')) {
        const idx = qaCalls.length + 1;
        const entry = {
          idx,
          aborted: false,
          resolve: (text: string) => {
            opts.onload?.({
              status: 200,
              responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] })
            });
          }
        };
        qaCalls.push(entry);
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
  gmStore.set('keys', [{ id: 'k_qa', name: 'QA Key', key: 'AIzaTestKey12345' }]);

  const flush = async () => {
    for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 4));
  };

  const makeReadyPodcastWin = (videoId: string) => {
    const w = new u.SummaryWindow(videoId, `Pod ${videoId}`);
    w.mode = 'podcast';
    w.status = 'done';
    w.text = 'Podcast source summary text.';
    w.podcastSummaryText = w.text;
    w.podcastHosts = [
      { name: 'Maya', voiceName: 'Kore', pitch: 1.0, role: 'Host' },
      { name: 'Leo', voiceName: 'Puck', pitch: 1.0, role: 'Analyst' }
    ];
    w.podcastEpisode = {
      episodeId: u.createPodcastEpisodeId(w.podcastGenToken, Date.now()),
      title: 'Test Episode',
      hostCount: 2,
      hosts: w.podcastHosts,
      turns: [
        { id: 't1', speaker: 'Maya', role: 'Host', voiceName: 'Kore', pitch: 1.0, text: 'Hello everyone.' },
        { id: 't2', speaker: 'Leo', role: 'Analyst', voiceName: 'Puck', pitch: 1.0, text: 'Let us dive in.' }
      ],
      createdAt: Date.now(),
      isComplete: true,
      generatedParts: 1,
      totalParts: 1
    };
    return w;
  };

  // 1. Mode switch away from podcast mid-interaction aborts, suppresses fallback turn splicing, and never plays
  const wMode = makeReadyPodcastWin('vid_qa_mode');
  const pModeQa = wMode.submitPodcastInteraction('Why did this happen?');
  await flush();
  assert.equal(qaCalls.length, 1);
  assert.equal(wMode.podcastInteracting, true);
  wMode.mode = 'summary';
  wMode.onModeOrSourceChanged();
  await pModeQa;
  assert.equal(qaCalls[0].aborted, true, 'Switching away from podcast cancels in-flight listener Q&A');
  assert.equal(wMode.podcastInteracting, false);
  assert.equal(wMode.podcastEpisode.turns.length, 2, 'Stale/aborted Q&A must not fall back or splice turns');
  assert.equal(audioPlayCalls, 0);
  wMode.close();

  // 2. Minimized completion with continueAudioOnMinimize=false persists turns WITHOUT auto-playing
  u.setContinueAudioOnMinimize(false);
  const wMinQuiet = makeReadyPodcastWin('vid_qa_quiet');
  wMinQuiet.minimize();
  let playedTurnIdx: number | null = null;
  wMinQuiet.playPodcastFromTurn = (idx: number) => {
    playedTurnIdx = idx;
  };
  const pMinQuiet = wMinQuiet.submitPodcastInteraction('Answer quietly while minimized');
  await flush();
  assert.equal(qaCalls.length, 2);
  qaCalls[1].resolve('HOST_1 (Maya): Here is the quiet minimized answer.');
  await pMinQuiet;
  assert.equal(wMinQuiet.podcastEpisode.turns.length, 4, 'User question + host response appended');
  assert.equal(playedTurnIdx, null, 'Minimized with continueAudioOnMinimize=false must NOT auto-play');
  wMinQuiet.close();

  // 3. Minimized completion with continueAudioOnMinimize=true DOES play response
  u.setContinueAudioOnMinimize(true);
  const wMinPlay = makeReadyPodcastWin('vid_qa_play');
  wMinPlay.minimize();
  let playedMinIdx: number | null = null;
  wMinPlay.playPodcastFromTurn = (idx: number) => {
    playedMinIdx = idx;
  };
  const pMinPlay = wMinPlay.submitPodcastInteraction('Play answer while minimized');
  await flush();
  assert.equal(qaCalls.length, 3);
  qaCalls[2].resolve('HOST_1 (Maya): Playing your minimized answer now.');
  await pMinPlay;
  assert.ok(playedMinIdx !== null && playedMinIdx >= 2, 'Minimized with continueAudioOnMinimize=true plays spliced response');
  wMinPlay.close();
});

test('F-10D.7: H-03 / M-02 AUD-08 1:1 verbatim helper mirror and SummaryWindow incremental renderAll VM contract', () => {
  const userscriptPath = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
  const helpersPath = path.resolve(process.cwd(), 'src/utils/userscript-helpers.ts');
  const overlayHelpersPath = path.resolve(process.cwd(), 'src/utils/helpers/overlay-dialogs.ts');
  const userscriptSrc = fs.readFileSync(userscriptPath, 'utf8');
  const helpersSrc =
    fs.readFileSync(helpersPath, 'utf8') + '\n' + fs.readFileSync(overlayHelpersPath, 'utf8');

  const requiredSymbols = [
    'DIALOG_Z_INDEX_TIERS',
    'computeTieredOverlayZIndex',
    'getOverlayTierPriority',
    'resolveOverlayAriaAttrs',
    'sortOverlayStackByPriority',
    'getTopmostConnectedOverlay',
    'resolveEscapeDismissTarget',
    'resolveFocusTrapStep',
    'resolveRenderAllAction',
    'resolvePreserveBodyScrollTop'
  ];
  for (const sym of requiredSymbols) {
    assert.ok(helpersSrc.includes(sym), `helpers exports ${sym}`);
    assert.ok(userscriptSrc.includes(sym), `userscript mirrors ${sym}`);
  }

  const env = loadUserscriptVm();
  const { u } = env;
  const win = new u.SummaryWindow('vid_f10d7', 'Incremental Render Contract');
  win.status = 'done';
  win.text = 'Initial summary v1';

  // When not yet open and not closed, renderAll stays dock-only unless showModal() mounted DOM
  assert.equal(
    u.resolveRenderAllAction({
      closed: win.closed,
      isOpen: win.isOpen,
      isMaximized: win.isOpen,
      hasMountedDom: Boolean(win.modalScrim && win.windowBox && win.modalScrim.isConnected)
    }),
    'dock_only'
  );
  win.showModal();
  const initialModal = win.modalScrim;
  const initialBox = win.windowBox;
  const initialComposer = win.composerWrapEl;
  assert.ok(initialModal && initialBox, 'showModal mounts modalScrim & windowBox');

  // Repeated renderAll calls update in place instead of tearing down scrim/window identity
  win.text = 'Updated summary v2';
  win.renderAll();
  win.translatedLang = 'Japanese';
  win.translatedText = 'Koushin sareta youyaku';
  win.renderAll();
  assert.equal(win.modalScrim, initialModal, 'renderAll preserves modalScrim instance');
  assert.equal(win.windowBox, initialBox, 'renderAll preserves floating windowBox instance');
  assert.equal(win.composerWrapEl, initialComposer, 'renderAll preserves composerWrapEl instance');

  // Closed windows skip renderAll and never resurrect
  win.close();
  assert.equal(win.closed, true);
  win.renderAll();
  assert.equal(win.isOpen, false);
  assert.equal(u.resolveRenderAllAction({ closed: win.closed, isOpen: true, isMaximized: true, hasMountedDom: true }), 'skip_closed');
});

test('F-10D.8: M-02 disconnected overlay stack pruning and idempotent close contract in userscript VM', () => {
  const env = loadUserscriptVm();
  const { u } = env;

  assert.equal(typeof u.getConnectedOverlayStackEntries, 'function', 'getConnectedOverlayStackEntries exposed on test harness');
  assert.equal(u.getConnectedOverlayStackEntries().length, 0);

  // Confirm dialog -> Cancel settles promise false once even if closed twice
  let resolvedVal: boolean | null = null;
  const confirmPromise = u.showShadowConfirmDialog({
    title: 'Reset?',
    message: 'Testing double-close idempotency.',
    confirmLabel: 'Reset',
    cancelLabel: 'Keep'
  }).then((v: boolean) => {
    resolvedVal = v;
    return v;
  });

  const entriesDuringConfirm = u.getConnectedOverlayStackEntries();
  assert.ok(entriesDuringConfirm.length >= 1);
  assert.equal(entriesDuringConfirm[entriesDuringConfirm.length - 1].tier, 'confirm_dialog');

  u.closeActiveConfirmDialog(false);
  u.closeActiveConfirmDialog(true);
  return confirmPromise.then((res: boolean) => {
    assert.equal(res, false);
    assert.equal(resolvedVal, false, 'Double close resolves once with first settlement');
    assert.equal(u.getConnectedOverlayStackEntries().length, 0, 'Overlay stack empty after close');
  });
});

test('F-10D.9: M-03 cache index reconciliation, zero-scan readCache/count, clearAllCache open/Class-A/Q&A preservation, and 4C-1 async epoch suppression in userscript VM', async () => {
  let listCalls = 0;
  let payloadReadsDuringCount = 0;
  let trackingCountReads = false;

  const initialGmData: Record<string, any> = {
    keys: [{ id: 'k1', name: 'Primary', key: 'AIzaTestPrimaryKey' }],
    response_ratings: { 'v_closed:summary': { rating: 'up', updatedAt: 123 } },
    'draft:v_closed': 'Saved user draft',
    'chat:v_closed': [{ role: 'user', text: 'Keep my chat' }],
    chat_index: { v_closed: 100 },
    'sum:v_closed': { videoId: 'v_closed', title: 'Closed', text: 'Closed summary', ts: 100 },
    'sum:v_orphan': { videoId: 'v_orphan', title: 'Orphan', text: 'Orphan summary', ts: 150 },
    'sum:v_open': { videoId: 'v_open', title: 'Open', text: 'Open summary', ts: 200 },
    'pod:v_pod_ai': { title: 'AI Pod', createdAt: 100, turns: [{ speaker: 'Host', text: 'Hi' }] },
    'pod:v_pod_qa': { title: 'QA Pod', createdAt: 200, turns: [{ speaker: 'You', text: 'Question?', isUser: true }] },
    cache_index: { 'sum:v_dangling': 500, 'sum:v_closed': 100, 'sum:v_open': 200 }
  };

  const env = loadUserscriptVm({
    initialGmData,
    onGmList: () => {
      listCalls++;
    },
    onGmGet: (k: string) => {
      if (trackingCountReads && (k.startsWith('sum:') || k.startsWith('sut:') || k.startsWith('trn:') || k.startsWith('trt:'))) {
        payloadReadsDuringCount++;
      }
    }
  });
  const { u, gmStore } = env;

  // Startup migration adopted v_orphan & pruned v_dangling
  const idxAfterBoot = u.getCacheIndex();
  assert.ok('sum:v_orphan' in idxAfterBoot, 'Startup reconciliation adopts orphaned sum: key');
  assert.equal('sum:v_dangling' in idxAfterBoot, false, 'Startup reconciliation prunes dangling index key');

  // Routine readCache & getCachedSummariesCount do NOT trigger GM_listValues or full payload scans
  const listBeforeRoutine = listCalls;
  trackingCountReads = true;
  const cachedCount = u.getCachedSummariesCount();
  trackingCountReads = false;
  assert.equal(cachedCount, 3);
  assert.equal(payloadReadsDuringCount, 0, 'Check 49a invariant: getCachedSummariesCount reads zero summary payloads');
  const readHit = u.readCache('v_closed', 'summary', 'video', true, 'executive');
  assert.equal(readHit?.text, 'Closed summary');
  assert.equal(listCalls, listBeforeRoutine, 'readCache and getCachedSummariesCount never call GM_listValues on clean index');

  // Capture 4C-1 async tokens BEFORE clearAllCache
  const staleClosedToken = u.captureCacheAsyncToken('v_closed');
  const openWin = u.openForVideo({ videoId: 'v_open', title: 'Open' });
  const openToken = u.captureCacheAsyncToken('v_open');

  const clearStats = u.clearAllCache();
  assert.ok(clearStats.clearedCacheCount >= 2, 'Closed + orphan cache entries cleared');
  assert.equal(clearStats.preservedOpenCount, 1, 'Open window summary preserved');
  assert.equal(clearStats.clearedPodCount, 1, 'AI-only regenerable pod deleted');
  assert.equal(clearStats.preservedProtectedPodCount, 1, 'Class E Q&A podcast preserved');

  assert.ok(gmStore.has('sum:v_open'), 'Open summary stays in GM storage');
  assert.ok('sum:v_open' in u.getCacheIndex(), 'Open summary stays indexed in cache_index after clear');
  assert.equal(gmStore.has('sum:v_closed'), false);
  assert.equal(gmStore.has('sum:v_orphan'), false);
  assert.equal(gmStore.has('pod:v_pod_ai'), false);
  assert.ok(gmStore.has('pod:v_pod_qa'), 'Q&A podcast remains in GM storage');
  assert.ok(gmStore.has('keys'), 'Class A API keys untouched');
  assert.ok(gmStore.has('draft:v_closed'), 'Class A draft untouched');
  assert.ok(gmStore.has('chat:v_closed'), 'Class A chat history untouched');
  assert.ok(gmStore.has('response_ratings'), 'Class A ratings untouched');

  // Stale in-flight async write for cleared closed video is suppressed
  assert.equal(u.isCacheWriteSuppressed('v_closed', staleClosedToken.cacheEpoch, staleClosedToken.videoEpoch), true);
  const suppressedWrite = u.writeCache('v_closed', 'summary', 'video', { title: 'Resurrect?', text: 'Should not write' }, 'executive', {
    expectedCacheEpoch: staleClosedToken.cacheEpoch,
    expectedVideoEpoch: staleClosedToken.videoEpoch
  });
  assert.equal(suppressedWrite.ok, false);
  assert.equal(gmStore.has('sum:v_closed'), false, 'Cleared closed summary is never resurrected by stale in-flight completion');

  // Open window retains ability to update its own cache if needed, then closes cleanly
  const openWrite = u.writeCache('v_open', 'summary', 'video', { title: 'Open v2', text: 'Updated open summary' }, 'executive', {
    expectedCacheEpoch: openToken.cacheEpoch,
    expectedVideoEpoch: openToken.videoEpoch
  });
  assert.equal(openWrite.ok, true);
  openWin.close();
});

test('F-10D.10: M-04 bounded retention, QuotaExceededError recovery, interrupted migration recovery, future-schema deferral & ASYNC-OBS-02 listener safety in userscript VM', () => {
  // 1. QuotaExceededError on write triggers regenerable eviction & succeeds while protecting Class A & Q&A
  let failOnce = true;
  const quotaEnv = loadUserscriptVm({
    initialGmData: {
      keys: [{ id: 'kActive', name: 'Key', key: 'AIzaValid' }],
      'draft:v_q': 'Important user draft',
      'sum:v_evictable': { videoId: 'v_evictable', title: 'Old Closed', text: 'Old summary body', ts: 100 },
      cache_index: { 'sum:v_evictable': 100 },
      'pod:v_qa_keep': { title: 'User QA', createdAt: 100, turns: [{ speaker: 'You', text: 'User question', isUser: true }] },
      pod_index: { v_qa_keep: 100 }
    },
    onGmSet: (k: string, v: any, store: Map<string, any>) => {
      if (k === 'sum:v_new_quota' && failOnce) {
        failOnce = false;
        const e: any = new Error('QuotaExceededError');
        e.name = 'QuotaExceededError';
        throw e;
      }
      store.set(k, v);
    }
  });
  const wq = quotaEnv.u.writeCache('v_new_quota', 'summary', 'video', { title: 'New', text: 'New summary' }, 'executive', {
    silentQuotaToast: true
  });
  assert.equal(wq.ok, true, 'QuotaExceededError recovers after evicting regenerable closed entries');
  assert.ok(quotaEnv.gmStore.has('keys'));
  assert.ok(quotaEnv.gmStore.has('draft:v_q'));
  assert.ok(quotaEnv.gmStore.has('pod:v_qa_keep'));

  // 2. Bounded ai_made (<= 500), models_cache (<= 25 + 7d TTL + orphan pruning), pod:* (<= 40) & stale win cleanup
  const seededBulk: Record<string, any> = {
    keys: [{ id: 'kLive1', name: 'Live', key: 'AIza1' }],
    models_cache: {
      kLive1: { ts: Date.now(), ids: ['gemini-3-flash'] },
      kExpired: { ts: Date.now() - 8 * 86400_000, ids: ['gemini-2'] },
      kOrphan: { ts: Date.now(), ids: ['gemini-3-flash'] }
    },
    'win:v_stale_win': { busy: false, hb: Date.now() - 8 * 86400_000 },
    'win:v_active_win': { busy: true, hb: Date.now() - 10 * 86400_000 },
    'pod:v_legacy_unwritten': { title: 'Legacy Pod', createdAt: 777, turns: [{ speaker: 'Host', text: 'Alpha' }] }
  };
  for (let i = 0; i < 508; i++) {
    seededBulk[`ai_made:v_ai_${i}`] = true;
  }
  const bulkEnv = loadUserscriptVm({
    initialGmData: seededBulk
  });
  const aiCount = Array.from(bulkEnv.gmStore.keys()).filter((k) => k.startsWith('ai_made:')).length;
  assert.equal(aiCount, 500, 'Migration enforces 500-entry bound on ai_made:*');
  assert.deepEqual(Object.keys(bulkEnv.gmStore.get('models_cache')), ['kLive1'], 'Expired & orphan models_cache keys pruned');
  assert.equal(bulkEnv.gmStore.has('win:v_stale_win'), false, 'Stale >7d non-busy window cleaned during migration');
  assert.equal(bulkEnv.gmStore.has('win:v_active_win'), true, 'Busy active window preserved across migration');

  // ASYNC-OBS-02: Legacy podcast normalized lazily WITHOUT rewriting raw storage unless modified
  const rawLegacyBefore = JSON.stringify(bulkEnv.gmStore.get('pod:v_legacy_unwritten'));
  assert.equal('episodeId' in bulkEnv.gmStore.get('pod:v_legacy_unwritten'), false, 'Migration leaves legacy pod payload untouched until edited');
  const normEp = bulkEnv.u.normalizeLegacyPodcastEpisode(bulkEnv.gmStore.get('pod:v_legacy_unwritten'), 'v_legacy_unwritten');
  assert.ok(normEp.episode.episodeId.startsWith('pod_legacy_'));
  assert.equal(JSON.stringify(bulkEnv.gmStore.get('pod:v_legacy_unwritten')), rawLegacyBefore, 'Read/normalization does not mutate raw stored podcast');

  // Interrupted migration recovery + cross-tab GM_addValueChangeListener without write feedback loop
  let setCallsDuringListener = 0;
  const recEnv = loadUserscriptVm({
    initialGmData: {
      ytais_storage_schema: { version: 1, status: 'in_progress', startedAt: 100 }
    },
    onGmSet: (k, v, store) => {
      setCallsDuringListener++;
      store.set(k, v);
    }
  });
  assert.equal(recEnv.gmStore.get('ytais_storage_schema').status, 'complete');
  assert.equal(recEnv.gmStore.get('ytais_storage_schema').recoveredFromInterruption, true);

  setCallsDuringListener = 0;
  const cacheIdxListeners = recEnv.gmValueListeners.get('cache_index') || [];
  for (const fn of cacheIdxListeners) {
    fn('cache_index', {}, { 'sum:remote_1': Date.now() }, true);
  }
  assert.equal(setCallsDuringListener, 0, 'Cross-tab cache_index listener must not echo GM_setValue back to storage');

  // Future schema version (> 1) defers migration & writes safely
  const futEnv = loadUserscriptVm({
    initialGmData: {
      ytais_storage_schema: { version: 3, status: 'complete' },
      future_custom_key: 'do_not_drop'
    }
  });
  assert.equal(futEnv.u.getStorageMigrationState().lastResult.status, 'future_version_deferred');
  const blockedFutWrite = futEnv.u.safeGmSet('sum:v_fut', { videoId: 'v_fut', text: 'blocked' });
  assert.equal(blockedFutWrite.ok, false);
  assert.equal(blockedFutWrite.reason, 'future_schema_deferred');
  assert.equal(futEnv.gmStore.get('future_custom_key'), 'do_not_drop');
});

test('F-10D.11: 4D-2 Live WS setup frame never sends [object Object], handles outputTranscription, and STORE-OBS-02 enforces universal safe storage writes under version > 1', async () => {
  // 1. Live WebSocket setup payload & outputTranscription extraction inside full userscript VM
  const wsInstances: any[] = [];
  class MockWebSocket {
    readyState = 0;
    sent: string[] = [];
    closed = false;
    onopen: (() => void) | null = null;
    onmessage: ((ev: any) => any) | null = null;
    onerror: ((err: any) => void) | null = null;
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

  const env = loadUserscriptVm({
    webSocketCtor: MockWebSocket,
    initialGmData: {
      keys: [{ id: 'k1', name: 'Live', key: 'AIzaTestLiveKey' }]
    }
  });
  const win = env.u.openForVideo({ videoId: 'LIVE_SETUP_4D2', title: 'Live Model Fix Check' });
  win.status = 'done';
  win.text = '## TL;DR\nSodium electrolyte stability.';
  win.followUpMode = 'live';
  win.liveFollowUpModel = 'gemini-3.8-live';
  win.renderAll();

  await win.startLiveFollowUpSession();
  const ws = wsInstances[0];
  assert.ok(ws);
  ws.readyState = 1;
  ws.onopen?.();
  const setupObj = JSON.parse(ws.sent[0]);
  assert.equal(setupObj.setup.model, 'models/gemini-3.8-live');
  assert.equal(setupObj.setup.model.includes('[object Object]'), false);
  assert.ok((setupObj.setup.systemInstruction?.parts?.[0]?.text || '').includes('Sodium electrolyte'));

  win.composerTa.value = 'What about cycle life?';
  const turnPromise = win.sendFollowUp();
  await ws.onmessage?.({
    data: JSON.stringify({
      serverContent: {
        outputTranscription: { text: 'Over 1,500 cycles at 45C.' },
        turnComplete: true
      }
    })
  });
  await turnPromise;
  assert.equal(win.turns[0].a, 'Over 1,500 cycles at 45C.');
  win.close();

  // 2. STORE-OBS-02 static invariant: zero unguarded GM_setValue/GM_deleteValue outside safeGmSet/safeGmDelete
  const userscriptSrc = fs.readFileSync(path.resolve(process.cwd(), 'youtube-feed-summariser.user.js'), 'utf8');
  const lines = userscriptSrc.split(/\r?\n/);
  const unguardedGmLines: number[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lineNo = i + 1;
    const trimmed = lines[i].trim();
    if (!trimmed || trimmed.startsWith('//') || trimmed.startsWith('*')) continue;
    // Allow only inside safeGmSet/safeGmDelete implementation lines
    if (/\b(?:GM_setValue|GM_deleteValue)\b/.test(lines[i])) {
      const prevWindow = lines.slice(Math.max(0, i - 40), i + 1).join('\n');
      if (!/function safeGmSet\b|function safeGmDelete\b/.test(prevWindow)) {
        unguardedGmLines.push(lineNo);
      }
    }
  }
  assert.deepEqual(unguardedGmLines, [], 'Userscript must route all GM_setValue/GM_deleteValue calls through safeGmSet/safeGmDelete');

  // 3. Simulator App.tsx must also route all localStorage writes through safeSimSetString/safeSimRemove/saveSimDraft
  const appSrc = fs.readFileSync(path.resolve(process.cwd(), 'src', 'App.tsx'), 'utf8');
  assert.equal(/\blocalStorage\.(?:setItem|removeItem)\b/.test(appSrc), false, 'src/App.tsx must not invoke raw localStorage.setItem/removeItem');

  // 4. Future-schema version > 1 defers ALL preference & window persistence setters in userscript VM
  let writeCountUnderFuture = 0;
  const futEnv = loadUserscriptVm({
    initialGmData: {
      ytais_storage_schema: { version: 2, status: 'complete' },
      keys: [{ id: 'kOrig', name: 'Orig', key: 'AIzaOrig' }]
    },
    onGmSet: (_k, _v, store) => {
      writeCountUnderFuture++;
      store.set(_k, _v);
    }
  });
  writeCountUnderFuture = 0;
  futEnv.u.saveStoredKeys([{ id: 'kNew', name: 'New', key: 'AIzaNew' }]);
  futEnv.u.saveGlobalOpts({ fc: false });
  futEnv.u.setLastModel('gemini-3.5-flash-lite');
  futEnv.u.setChannelTitleRule('Some Channel', 'exempt');
  const futWin = futEnv.u.openForVideo({ videoId: 'FUT_WIN_4D2', title: 'Future Window' });
  futWin.commit();
  futWin.close();
  assert.equal(writeCountUnderFuture, 0, 'All userscript preference and window persistence writes defer when schema version > 1');
});



