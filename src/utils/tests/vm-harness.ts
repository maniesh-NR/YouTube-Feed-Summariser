import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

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
  let activeShadowRoot: any = null;
  let activeDocRef: any = null;

  const makeStub = (tag = 'div'): any => {
    const listenerMap = new Map<string, Set<(ev: any) => void>>();
    const el: any = {
      tagName: String(tag).toUpperCase(),
      nodeType: 1,
      id: '',
      className: '',
      href: '',
      title: '',
      get textContent(): string {
        return this.childNodes.map((c: any) => String(c?.nodeValue ?? c?.textContent ?? '')).join('');
      },
      set textContent(v: any) {
        const str = v === null || v === undefined ? '' : String(v);
        this.children = [];
        if (!str) {
          this.childNodes = [];
          return;
        }
        let val = str;
        const textNode = {
          nodeType: 3,
          parentNode: this,
          get nodeValue() {
            return val;
          },
          set nodeValue(next: any) {
            val = next === null || next === undefined ? '' : String(next);
          },
          get textContent() {
            return val;
          },
          set textContent(next: any) {
            val = next === null || next === undefined ? '' : String(next);
          }
        };
        this.childNodes = [textNode];
      },
      get innerText(): string {
        return this.textContent;
      },
      set innerText(v: any) {
        this.textContent = v;
      },
      value: '',
      checked: false,
      disabled: false,
      hidden: false,
      tabIndex: 0,
      children: [] as any[],
      childNodes: [] as any[],
      dataset: {} as Record<string, string>,
      attrs: {} as Record<string, string>,
      parentElement: null as any,
      parentNode: null as any,
      isConnected: true,
      shadowRoot: null as any,
      get firstChild() {
        return this.childNodes[0] || null;
      },
      style: {
        _props: {} as Record<string, string>,
        setProperty(k: string, v: string) {
          this._props[k] = v;
        },
        removeProperty(k: string) {
          delete this._props[k];
        }
      },
      classList: {
        _sync() {
          return new Set(String(el.className || '').split(/\s+/).filter(Boolean));
        },
        add(...cls: string[]) {
          const set = this._sync();
          for (const c of cls) if (c) set.add(c);
          el.className = Array.from(set).join(' ');
        },
        remove(...cls: string[]) {
          const set = this._sync();
          for (const c of cls) set.delete(c);
          el.className = Array.from(set).join(' ');
        },
        contains(c: string) {
          return this._sync().has(c);
        },
        toggle(c: string, force?: boolean) {
          const set = this._sync();
          const next = force === undefined ? !set.has(c) : Boolean(force);
          if (next) set.add(c);
          else set.delete(c);
          el.className = Array.from(set).join(' ');
          return next;
        }
      },
      setAttribute(k: string, v: string) {
        const str = String(v);
        this.attrs[k] = str;
        if (k === 'id') this.id = str;
        if (k === 'type') this.type = str;
        if (k === 'href') this.href = str;
        if (k === 'src') this.src = str;
        if (k === 'alt') this.alt = str;
        if (k === 'title') this.title = str;
      },
      getAttribute(k: string) {
        return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
      },
      hasAttribute(k: string) {
        return Object.prototype.hasOwnProperty.call(this.attrs, k);
      },
      removeAttribute(k: string) {
        delete this.attrs[k];
      },
      appendChild(child: any) {
        if (!child) return child;
        if (child.nodeType === 11 && Array.isArray(child.childNodes)) {
          const moving = [...child.childNodes];
          child.childNodes = [];
          child.children = [];
          for (const item of moving) {
            this.appendChild(item);
          }
          return child;
        }
        child.parentNode = this;
        child.parentElement = this;
        if (child.nodeType === 1) this.children.push(child);
        this.childNodes.push(child);
        return child;
      },
      insertBefore(child: any, ref: any) {
        if (!child) return child;
        child.parentNode = this;
        child.parentElement = this;
        const idx = this.childNodes.indexOf(ref);
        if (idx === -1) {
          this.children.push(child);
          this.childNodes.push(child);
        } else {
          this.children.splice(idx, 0, child);
          this.childNodes.splice(idx, 0, child);
        }
        return child;
      },
      insertAdjacentElement(_pos: string, child: any) {
        return this.appendChild(child);
      },
      removeChild(child: any) {
        this.children = this.children.filter((c: any) => c !== child);
        this.childNodes = this.childNodes.filter((c: any) => c !== child);
        if (child) {
          child.parentNode = null;
          child.parentElement = null;
          child.isConnected = false;
        }
        return child;
      },
      remove() {
        if (this.parentNode && typeof this.parentNode.removeChild === 'function') {
          this.parentNode.removeChild(this);
        }
        this.isConnected = false;
      },
      addEventListener(type: string, fn: (ev: any) => void) {
        if (!type || typeof fn !== 'function') return;
        let set = listenerMap.get(type);
        if (!set) {
          set = new Set();
          listenerMap.set(type, set);
        }
        set.add(fn);
      },
      removeEventListener(type: string, fn: (ev: any) => void) {
        listenerMap.get(type)?.delete(fn);
      },
      dispatchEvent(ev: any) {
        const type = typeof ev === 'string' ? ev : ev?.type;
        if (!type) return true;
        const payload = typeof ev === 'string' ? { type: ev, target: el } : ev;
        const handlers = Array.from(listenerMap.get(type) || []);
        for (const fn of handlers) {
          fn.call(el, payload);
        }
        const inlineFn = (this as any)[`on${type}`];
        if (typeof inlineFn === 'function') {
          inlineFn.call(el, payload);
        }
        return true;
      },
      focus() {
        if (activeDocRef) activeDocRef.activeElement = el;
        if (activeShadowRoot) {
          let cur: any = el;
          while (cur) {
            if (cur === activeShadowRoot) {
              activeShadowRoot.activeElement = el;
              break;
            }
            cur = cur.parentNode;
          }
        }
      },
      select() {},
      click() {
        return this.dispatchEvent({
          type: 'click',
          target: el,
          preventDefault() {},
          stopPropagation() {}
        });
      },
      getBoundingClientRect() {
        return { top: 0, bottom: 100, left: 0, right: 200, width: 200, height: 100 };
      },
      getClientRects() {
        return [{ width: 200, height: 100 }];
      },
      querySelector(sel: string) {
        return findFirst(el, sel);
      },
      querySelectorAll(sel: string) {
        return findAll(el, sel);
      },
      closest() {
        return null;
      },
      matches(sel: string) {
        return matchesSimple(el, sel);
      },
      attachShadow() {
        const sr = makeStub('shadow-root');
        sr.activeElement = null;
        el.shadowRoot = sr;
        activeShadowRoot = sr;
        return sr;
      }
    };
    return el;
  };

  function getNodeAttrValue(node: any, attr: string): string | null {
    if (!node || !attr) return null;
    if (node.attrs && Object.prototype.hasOwnProperty.call(node.attrs, attr)) {
      return String(node.attrs[attr]);
    }
    if (attr === 'id' && node.id) return String(node.id);
    if (attr === 'href' && node.href) return String(node.href);
    if (attr === 'title' && node.title) return String(node.title);
    if (attr.startsWith('data-') && node.dataset) {
      const camel = attr.slice(5).replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
      if (Object.prototype.hasOwnProperty.call(node.dataset, camel)) {
        return String(node.dataset[camel]);
      }
    }
    return null;
  }

  function matchesSimple(node: any, sel: string): boolean {
    if (!node || !sel) return false;
    const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
    for (const part of parts) {
      const clean = part.replace(/^:scope\s*>\s*/, '').trim();
      if (!clean) continue;
      // Support compound tag/id/class/attribute segments like `a#video-title`, `[data-ytais-video-id="v1"]`, `[href*="/watch?v="]`
      const tokens = clean.match(/(\[[^\]]+\]|#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|^[a-zA-Z0-9_-]+)/g);
      if (tokens && tokens.join('') === clean) {
        let allMatched = true;
        for (const tok of tokens) {
          if (tok.startsWith('.')) {
            if (!node.classList?.contains(tok.slice(1))) {
              allMatched = false;
              break;
            }
          } else if (tok.startsWith('#')) {
            if (node.id !== tok.slice(1)) {
              allMatched = false;
              break;
            }
          } else if (tok.startsWith('[')) {
            const inner = tok.slice(1, -1).trim();
            const containsMatch = /^([a-zA-Z0-9_-]+)\*=["']?([^"']+)["']?$/.exec(inner);
            const exactMatch = /^([a-zA-Z0-9_-]+)=["']?([^"']*)["']?$/.exec(inner);
            if (containsMatch) {
              const v = getNodeAttrValue(node, containsMatch[1]);
              if (v === null || !v.includes(containsMatch[2])) {
                allMatched = false;
                break;
              }
            } else if (exactMatch) {
              const v = getNodeAttrValue(node, exactMatch[1]);
              if (v === null || v !== exactMatch[2]) {
                allMatched = false;
                break;
              }
            } else {
              if (getNodeAttrValue(node, inner) === null) {
                allMatched = false;
                break;
              }
            }
          } else {
            if (String(node.tagName || '').toLowerCase() !== tok.toLowerCase()) {
              allMatched = false;
              break;
            }
          }
        }
        if (allMatched) return true;
      } else if (clean.startsWith('.')) {
        const cls = clean.slice(1).split(/[.\s\[]/)[0];
        if (node.classList?.contains(cls)) return true;
      } else if (clean.startsWith('#')) {
        const id = clean.slice(1).split(/[.\s\[]/)[0];
        if (node.id === id) return true;
      } else if (/^[a-z0-9-]+$/i.test(clean)) {
        if (String(node.tagName || '').toLowerCase() === clean.toLowerCase()) return true;
      }
    }
    return false;
  }

  function findAll(root: any, sel: string): any[] {
    const out: any[] = [];
    const walk = (n: any) => {
      if (!n || !Array.isArray(n.children)) return;
      for (const ch of n.children) {
        if (matchesSimple(ch, sel)) out.push(ch);
        walk(ch);
      }
    };
    walk(root);
    return out;
  }

  function findFirst(root: any, sel: string): any {
    const walk = (n: any): any => {
      if (!n || !Array.isArray(n.children)) return null;
      for (const ch of n.children) {
        if (matchesSimple(ch, sel)) return ch;
        const inner = walk(ch);
        if (inner) return inner;
      }
      return null;
    };
    return walk(root);
  }

  const createDocumentStub = (): any => {
    const subDocEl = makeStub('html');
    const subHead = makeStub('head');
    const subBody = makeStub('body');
    subDocEl.appendChild(subHead);
    subDocEl.appendChild(subBody);
    const subDocListeners = new Map<string, Set<(ev: any) => void>>();
    const subDoc: any = {
      readyState: 'complete',
      hidden: false,
      activeElement: null,
      title: '',
      documentElement: subDocEl,
      head: subHead,
      body: subBody,
      createElement: (t: string) => {
        const node = makeStub(t);
        if (String(t).toLowerCase() === 'iframe') {
          const innerDoc = createDocumentStub();
          const winListeners = new Map<string, Set<{ fn: (ev: any) => void; once: boolean }>>();
          const innerWin: any = {
            document: innerDoc,
            focus: () => {},
            print: () => {},
            addEventListener: (type: string, fn: (ev: any) => void, opts?: any) => {
              if (!type || typeof fn !== 'function') return;
              let set = winListeners.get(type);
              if (!set) {
                set = new Set();
                winListeners.set(type, set);
              }
              set.add({ fn, once: Boolean(opts && typeof opts === 'object' ? opts.once : opts) });
            },
            removeEventListener: (type: string, fn: (ev: any) => void) => {
              const set = winListeners.get(type);
              if (!set) return;
              for (const entry of Array.from(set)) {
                if (entry.fn === fn) set.delete(entry);
              }
            },
            dispatchEvent: (ev: any) => {
              const type = typeof ev === 'string' ? ev : ev?.type;
              const set = winListeners.get(type);
              for (const entry of Array.from(set || [])) {
                if (entry.once) set?.delete(entry);
                entry.fn.call(innerWin, typeof ev === 'string' ? { type: ev } : ev);
              }
              return true;
            },
            _getListenerCount: (type: string) => winListeners.get(type)?.size || 0
          };
          node.contentDocument = innerDoc;
          node.contentWindow = innerWin;
        }
        return node;
      },
      createElementNS: (_: string, t: string) => makeStub(t),
      createDocumentFragment: () => {
        const frag = makeStub('#document-fragment');
        frag.nodeType = 11;
        return frag;
      },
      createTextNode: (t: string) => {
        let val = String(t);
        return {
          nodeType: 3,
          get nodeValue() {
            return val;
          },
          set nodeValue(next: any) {
            val = next === null || next === undefined ? '' : String(next);
          },
          get textContent() {
            return val;
          },
          set textContent(next: any) {
            val = next === null || next === undefined ? '' : String(next);
          }
        };
      },
      getElementById: (id: string) => findFirst(subDocEl, `#${id}`),
      querySelector: (s: string) => findFirst(subDocEl, s),
      querySelectorAll: (s: string) => findAll(subDocEl, s),
      addEventListener: (type: string, fn: (ev: any) => void) => {
        let set = subDocListeners.get(type);
        if (!set) {
          set = new Set();
          subDocListeners.set(type, set);
        }
        set.add(fn);
      },
      removeEventListener: (type: string, fn: (ev: any) => void) => {
        subDocListeners.get(type)?.delete(fn);
      },
      dispatchEvent: (ev: any) => {
        const type = typeof ev === 'string' ? ev : ev?.type;
        if (!type) return true;
        const payload = typeof ev === 'string' ? { type: ev, target: subDoc } : ev;
        for (const fn of Array.from(subDocListeners.get(type) || [])) {
          fn.call(subDoc, payload);
        }
        return true;
      }
    };
    return subDoc;
  };

  const doc: any = createDocumentStub();
  activeDocRef = doc;
  const rootWinListeners = new Map<string, Set<any>>();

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
    addEventListener: (type: string, fn: (ev: any) => void) => {
      if (!type || typeof fn !== 'function') return;
      let set = rootWinListeners.get(type);
      if (!set) {
        set = new Set();
        rootWinListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: (ev: any) => void) => {
      rootWinListeners.get(type)?.delete(fn);
    },
    dispatchEvent: (ev: any) => {
      const type = typeof ev === 'string' ? ev : ev?.type;
      if (!type) return true;
      const payload = typeof ev === 'string' ? { type: ev, target: win } : ev;
      for (const fn of Array.from(rootWinListeners.get(type) || [])) {
        fn.call(win, payload);
      }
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
      play() {
        return Promise.resolve();
      }
      pause() {}
    },
    WebSocket: overrides.webSocketCtor,
    open: (url: string, target?: string, features?: string) => {
      const popup = overrides.openImpl
        ? overrides.openImpl(url, target, features)
        : { opener: win, closed: false };
      windowOpenCalls.push({ url, target, features, popup });
      return popup;
    }
  };
  if (overrides.windowOverrides) {
    Object.assign(win, overrides.windowOverrides);
  }
  win.window = win;

  const ctxConsole = {
    log: (..._a: any[]) => {},
    warn: (...a: any[]) => {
      consoleWarns.push(a);
    },
    error: (...a: any[]) => {
      consoleWarns.push(a);
    }
  };

  const pendingTimeouts = new Map<
    any,
    { handle: any; ms: number; fn: (...a: any[]) => void; args: any[]; trigger: () => void }
  >();

  const ctx: any = {
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    navigator: win.navigator,
    location: win.location,
    localStorage: win.localStorage,
    console: ctxConsole,
    setTimeout: (fn: (...a: any[]) => void, ms?: number, ...args: any[]) => {
      const delayMs = Number(ms) || 0;
      let handle: any = null;
      const run = () => {
        pendingTimeouts.delete(handle);
        fn(...args);
      };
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
    clearTimeout: (handle: any) => {
      pendingTimeouts.delete(handle);
      clearTimeout(handle);
    },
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
    Image: class {
      src = '';
      onload: any = null;
      onerror: any = null;
    },
    fetch: overrides.fetchImpl || (() => Promise.reject(new Error('No mock fetch configured'))),
    URL,
    Blob,
    Uint8Array,
    atob: typeof atob === 'function' ? atob : (b64: string) => Buffer.from(b64, 'base64').toString('binary'),
    Promise,
    JSON,
    Math,
    Date,
    RegExp,
    Error,
    Map,
    Set,
    Array,
    Object,
    String,
    Number,
    Boolean,
    Node: Object.assign(function Node() {}, { TEXT_NODE: 3, ELEMENT_NODE: 1 }),
    Element: function Element() {},
    HTMLElement: function HTMLElement() {},
    SVGElement: function SVGElement() {},
    CSS: { escape: (s: string) => s },
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    SpeechSynthesisUtterance: overrides.speechUtteranceCtor || class {
      text: string;
      rate = 1;
      volume = 1;
      pitch = 1;
      voice: any = null;
      constructor(t = '') {
        this.text = String(t);
      }
    },
    Event: class {
      constructor(public type: string) {}
    },
    InputEvent: class {
      constructor(public type: string) {}
    },
    KeyboardEvent: class {
      constructor(public type: string) {}
    },
    CustomEvent: class {
      constructor(public type: string, public detail?: any) {}
    },
    GM_getValue: (k: string, d: any) => (Object.prototype.hasOwnProperty.call(gmStore, k) ? gmStore[k] : d),
    GM_setValue: (k: string, v: any) => {
      gmStore[k] = v;
      gmSetCalls.push({ key: k, value: v });
    },
    GM_deleteValue: (k: string) => {
      delete gmStore[k];
    },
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
    getPendingTimeouts: () => Array.from(pendingTimeouts.values())
  };
}

