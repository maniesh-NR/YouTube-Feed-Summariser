import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export function loadUserscriptVm(options: {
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
