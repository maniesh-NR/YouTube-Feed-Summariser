import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createVmMockDom } from './vm-mock-dom';

interface CachedUserscriptFile {
  stamp: string;
  rawSource: string;
}

const USERSCRIPT_PATH = path.resolve(process.cwd(), 'youtube-feed-summariser.user.js');
let cachedUserscriptFile: CachedUserscriptFile | null = null;
let cachedScriptsStamp = '';
const compiledUserscriptScripts = new Map<string, vm.Script>();

export function getCachedUserscriptSource(userscriptPath: string = USERSCRIPT_PATH): { rawSource: string; stamp: string } {
  const st = fs.statSync(userscriptPath);
  const stamp = `${userscriptPath}:${st.mtimeMs}:${st.size}`;
  if (cachedUserscriptFile && cachedUserscriptFile.stamp === stamp) {
    return { rawSource: cachedUserscriptFile.rawSource, stamp };
  }
  const rawSource = fs.readFileSync(userscriptPath, 'utf8');
  cachedUserscriptFile = { stamp, rawSource };
  if (cachedScriptsStamp !== stamp) {
    compiledUserscriptScripts.clear();
    cachedScriptsStamp = stamp;
  }
  return { rawSource, stamp };
}

export function wrapAuthorizedUserscriptSource(rawSource: string, bootstrapConfig: unknown = null): string {
  return `(function () {\nconst __YTAIS_TEST_HARNESS_CAPABILITY__ = Object.freeze({\n  authorized: true,\n  bootstrapConfig: ${JSON.stringify(bootstrapConfig)}\n});\n${rawSource}\n})();`;
}

export function getCompiledUserscriptScript(options: {
  authorizeTestHarness?: boolean;
  bootstrapConfig?: unknown;
  userscriptPath?: string;
} = {}): vm.Script {
  const { rawSource } = getCachedUserscriptSource(options.userscriptPath);
  const authorize = options.authorizeTestHarness !== false;
  const bootstrapJson = authorize ? JSON.stringify(options.bootstrapConfig ?? null) : 'unauth';
  const cacheKey = `${authorize ? '1' : '0'}:${bootstrapJson}`;
  let script = compiledUserscriptScripts.get(cacheKey);
  if (!script) {
    const source = authorize
      ? wrapAuthorizedUserscriptSource(rawSource, options.bootstrapConfig ?? null)
      : rawSource;
    script = new vm.Script(source, { filename: 'youtube-feed-summariser.user.js' });
    compiledUserscriptScripts.set(cacheKey, script);
  }
  return script;
}

export function runUserscriptVmInContext(
  ctx: vm.Context,
  options: {
    authorizeTestHarness?: boolean;
    bootstrapConfig?: unknown;
    userscriptPath?: string;
  } = {}
): void {
  const script = getCompiledUserscriptScript(options);
  script.runInContext(ctx);
}

export function loadUserscriptVmHarness(overrides: {
  gmValues?: Record<string, any>;
  gmXhr?: (opts: any) => any;
  fetchImpl?: (url: string, opts?: any) => Promise<any>;
  openImpl?: (url: string, target?: string, features?: string) => any;
  webSocketCtor?: any;
  audioCtor?: any;
  speechSynthesis?: any;
  speechRecognitionCtor?: any;
  speechUtteranceCtor?: any;
  locationHref?: string;
  authorizeTestHarness?: boolean;
  bootstrapConfig?: unknown;
  windowOverrides?: Record<string, any>;
} = {}) {
  const gmStore: Record<string, any> = Object.assign({}, overrides.gmValues || {});
  const gmSetCalls: Array<{ key: string; value: any }> = [];
  const consoleWarns: any[][] = [];
  const windowOpenCalls: Array<{ url: any; target: any; features: any; popup: any }> = [];

  const { doc, makeStub } = createVmMockDom();
  const rootWinListeners = new Map<string, Set<any>>();
  let nextRafId = 1;
  const pendingRafs = new Map<number, (ts: number) => void>();

  const requestAnimationFrame = (cb: (ts: number) => void): number => {
    if (typeof cb !== 'function') return 0;
    const id = nextRafId++;
    pendingRafs.set(id, cb);
    return id;
  };
  const cancelAnimationFrame = (id: number): void => {
    pendingRafs.delete(id);
  };
  const flushAnimationFrames = (timestamp = Date.now()): number => {
    const entries = Array.from(pendingRafs.entries());
    pendingRafs.clear();
    for (const [, cb] of entries) {
      cb(timestamp);
    }
    return entries.length;
  };

  const parsedUrl = new URL(overrides.locationHref || 'https://www.youtube.com/watch?v=testVid1');
  const win: any = {
    location: {
      href: parsedUrl.href,
      pathname: parsedUrl.pathname,
      search: parsedUrl.search,
      origin: parsedUrl.origin
    },
    innerWidth: 1440,
    innerHeight: 900,
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    requestAnimationFrame,
    cancelAnimationFrame,
    addEventListener: (type: string, fn: (ev: any) => void) => {
      if (!type || typeof fn !== 'function') return;
      let set = rootWinListeners.get(type);
      if (!set) { set = new Set(); rootWinListeners.set(type, set); }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: (ev: any) => void) => { rootWinListeners.get(type)?.delete(fn); },
    dispatchEvent: (ev: any) => {
      const type = typeof ev === 'string' ? ev : ev?.type;
      if (!type) return true;
      const payload = typeof ev === 'string'
        ? { type: ev, target: win, currentTarget: win }
        : Object.assign(ev, ev.target == null ? { target: win } : null, ev.currentTarget == null ? { currentTarget: win } : null);
      for (const fn of Array.from(rootWinListeners.get(type) || [])) fn.call(win, payload);
      return true;
    },
    navigator: { userAgent: 'node-vm' },
    speechSynthesis: overrides.speechSynthesis || { getVoices: () => [], cancel: () => {} },
    document: doc,
    AbortController,
    AbortSignal: typeof AbortSignal !== 'undefined' ? AbortSignal : undefined,
    SpeechRecognition: overrides.speechRecognitionCtor,
    Audio: overrides.audioCtor || class {
      volume = 1;
      play() { return Promise.resolve(); }
      pause() {}
    },
    WebSocket: overrides.webSocketCtor,
    open: (url: string, target?: string, features?: string) => {
      const popup = overrides.openImpl ? overrides.openImpl(url, target, features) : { opener: win, closed: false };
      windowOpenCalls.push({ url, target, features, popup });
      return popup;
    }
  };
  if (overrides.windowOverrides) Object.assign(win, overrides.windowOverrides);
  win.window = win;

  const ctxConsole = {
    log: (..._a: any[]) => {},
    warn: (...a: any[]) => { consoleWarns.push(a); },
    error: (...a: any[]) => { consoleWarns.push(a); }
  };

  const pendingTimeouts = new Map<any, { handle: any; ms: number; fn: (...a: any[]) => void; args: any[]; trigger: () => void }>();

  const makeEventCtor = (base?: boolean) =>
    class {
      type: string;
      target: any;
      currentTarget: any;
      defaultPrevented = false;
      key = '';
      shiftKey = false;
      ctrlKey = false;
      metaKey = false;
      altKey = false;
      constructor(type: string, init?: Record<string, any>) {
        this.type = type;
        if (!base && init && typeof init === 'object') Object.assign(this, init);
      }
      preventDefault() { this.defaultPrevented = true; }
      stopPropagation() {}
    };

  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console: ctxConsole,
    requestAnimationFrame,
    cancelAnimationFrame,
    setTimeout: (fn: (...a: any[]) => void, ms?: number, ...args: any[]) => {
      const delayMs = Number(ms) || 0;
      let handle: any = null;
      const run = () => { pendingTimeouts.delete(handle); fn(...args); };
      handle = setTimeout(run, ms);
      if (delayMs >= 5000) handle?.unref?.();
      pendingTimeouts.set(handle, {
        handle,
        ms: delayMs,
        fn,
        args,
        trigger: () => {
          if (!pendingTimeouts.has(handle)) return;
          clearTimeout(handle);
          pendingTimeouts.delete(handle);
          fn(...args);
        }
      });
      return handle;
    },
    clearTimeout: (handle: any) => { pendingTimeouts.delete(handle); clearTimeout(handle); },
    setInterval: (fn: (...a: any[]) => void, ms?: number, ...args: any[]) => {
      const h = setInterval(fn, ms, ...args);
      h?.unref?.();
      return h;
    },
    clearInterval,
    AbortController,
    AbortSignal: typeof AbortSignal !== 'undefined' ? AbortSignal : undefined,
    WebSocket: overrides.webSocketCtor,
    Audio: win.Audio,
    Image: class { src = ''; onload: any = null; onerror: any = null; },
    fetch: overrides.fetchImpl || (() => Promise.reject(new Error('No mock fetch configured'))),
    URL,
    Blob,
    Uint8Array,
    atob: typeof atob === 'function' ? atob : (b64: string) => Buffer.from(b64, 'base64').toString('binary'),
    Promise, JSON, Math, Date, RegExp, Error, Map, Set, Array, Object, String, Number, Boolean,
    Node: Object.assign(function Node() {}, { TEXT_NODE: 3, ELEMENT_NODE: 1 }),
    NodeFilter: { SHOW_ALL: 0xffffffff, SHOW_ELEMENT: 1, SHOW_TEXT: 4 },
    Element: function Element() {},
    HTMLElement: function HTMLElement() {},
    SVGElement: function SVGElement() {},
    CSS: { escape: (s: string) => s },
    MutationObserver: class { observe() {} disconnect() {} },
    ResizeObserver: class { observe() {} disconnect() {} },
    SpeechSynthesisUtterance: overrides.speechUtteranceCtor || class {
      text: string; rate = 1; volume = 1; pitch = 1; voice: any = null;
      constructor(t = '') { this.text = String(t); }
    },
    Event: makeEventCtor(false),
    InputEvent: makeEventCtor(false),
    KeyboardEvent: makeEventCtor(false),
    CustomEvent: class {
      constructor(public type: string, public detail?: any) {}
    },
    GM_getValue: (k: string, d: any) => (Object.prototype.hasOwnProperty.call(gmStore, k) ? gmStore[k] : d),
    GM_setValue: (k: string, v: any) => { gmStore[k] = v; gmSetCalls.push({ key: k, value: v }); },
    GM_deleteValue: (k: string) => { delete gmStore[k]; },
    GM_listValues: () => Object.keys(gmStore),
    GM_addValueChangeListener: () => 1,
    GM_registerMenuCommand: () => 1,
    GM_addStyle: () => {},
    GM_setClipboard: () => {},
    GM_xmlhttpRequest: (opts: any) => {
      if (overrides.gmXhr) return overrides.gmXhr(opts);
      const t = setTimeout(() => opts.onload?.({ status: 200, responseText: '{}' }), 5);
      return { abort: () => clearTimeout(t) };
    }
  };

  vm.createContext(ctx);
  runUserscriptVmInContext(ctx, {
    authorizeTestHarness: overrides.authorizeTestHarness,
    bootstrapConfig: overrides.bootstrapConfig
  });
  return {
    u: win.__yt_summariser_test,
    win,
    doc,
    ctx,
    gmStore,
    gmSetCalls,
    consoleWarns,
    windowOpenCalls,
    makeStub,
    flushAnimationFrames,
    getPendingTimeouts: () => Array.from(pendingTimeouts.values())
  };
}
