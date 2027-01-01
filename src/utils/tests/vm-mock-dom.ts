export interface VmMockDomController {
  doc: any;
  makeStub: (tag?: string) => any;
  matchesSimple: (node: any, sel: string) => boolean;
  findAll: (root: any, sel: string) => any[];
  findFirst: (root: any, sel: string) => any;
}

function normalizeEventPayload(ev: any, targetObj: any): any {
  if (typeof ev === 'string') {
    return {
      type: ev,
      target: targetObj,
      currentTarget: targetObj,
      preventDefault() {},
      stopPropagation() {}
    };
  }
  if (ev && typeof ev === 'object') {
    if (ev.target == null) {
      try {
        ev.target = targetObj;
      } catch (_) {
        return Object.assign({}, ev, { target: targetObj, currentTarget: ev.currentTarget ?? targetObj });
      }
    }
    if (ev.currentTarget == null) {
      try {
        ev.currentTarget = targetObj;
      } catch (_) {}
    }
    if (typeof ev.preventDefault !== 'function') {
      try { ev.preventDefault = () => {}; } catch (_) {}
    }
    if (typeof ev.stopPropagation !== 'function') {
      try { ev.stopPropagation = () => {}; } catch (_) {}
    }
  }
  return ev;
}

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

export function matchesSimple(node: any, sel: string): boolean {
  if (!node || !sel) return false;
  const parts = sel.split(',').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const clean = part.replace(/^:scope\s*>\s*/, '').trim();
    if (!clean) continue;
    const tokens = clean.match(/(\[[^\]]+\]|#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|^[a-zA-Z0-9_-]+)/g);
    if (tokens && tokens.join('') === clean) {
      let allMatched = true;
      for (const tok of tokens) {
        if (tok.startsWith('.')) {
          if (!node.classList?.contains(tok.slice(1))) { allMatched = false; break; }
        } else if (tok.startsWith('#')) {
          if (node.id !== tok.slice(1)) { allMatched = false; break; }
        } else if (tok.startsWith('[')) {
          const inner = tok.slice(1, -1).trim();
          const containsMatch = /^([a-zA-Z0-9_-]+)\*=["']?([^"']+)["']?$/.exec(inner);
          const exactMatch = /^([a-zA-Z0-9_-]+)=["']?([^"']*)["']?$/.exec(inner);
          if (containsMatch) {
            const v = getNodeAttrValue(node, containsMatch[1]);
            if (v === null || !v.includes(containsMatch[2])) { allMatched = false; break; }
          } else if (exactMatch) {
            const v = getNodeAttrValue(node, exactMatch[1]);
            if (v === null || v !== exactMatch[2]) { allMatched = false; break; }
          } else if (getNodeAttrValue(node, inner) === null) {
            allMatched = false;
            break;
          }
        } else if (String(node.tagName || '').toLowerCase() !== tok.toLowerCase()) {
          allMatched = false;
          break;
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

export function findAll(root: any, sel: string): any[] {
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

export function findFirst(root: any, sel: string): any {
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

export function createVmMockDom(): VmMockDomController {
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
      scrollTop: 0,
      scrollHeight: 0,
      clientHeight: 0,
      get textContent(): string {
        return this.childNodes.map((c: any) => String(c?.nodeValue ?? c?.textContent ?? '')).join('');
      },
      set textContent(v: any) {
        const str = v === null || v === undefined ? '' : String(v);
        this.children = [];
        if (!str) { this.childNodes = []; return; }
        let val = str;
        const textNode = {
          nodeType: 3,
          parentNode: this,
          get nodeValue() { return val; },
          set nodeValue(next: any) { val = next === null || next === undefined ? '' : String(next); },
          get textContent() { return val; },
          set textContent(next: any) { val = next === null || next === undefined ? '' : String(next); }
        };
        this.childNodes = [textNode];
      },
      get innerText(): string { return this.textContent; },
      set innerText(v: any) { this.textContent = v; },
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
      get firstChild() { return this.childNodes[0] || null; },
      style: {
        _props: {} as Record<string, string>,
        setProperty(k: string, v: string) { this._props[k] = v; },
        removeProperty(k: string) { delete this._props[k]; }
      },
      classList: {
        _sync() { return new Set(String(el.className || '').split(/\s+/).filter(Boolean)); },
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
        contains(c: string) { return this._sync().has(c); },
        toggle(c: string, force?: boolean) {
          const set = this._sync();
          const next = force === undefined ? !set.has(c) : Boolean(force);
          if (next) set.add(c); else set.delete(c);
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
      getAttribute(k: string) { return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null; },
      hasAttribute(k: string) { return Object.prototype.hasOwnProperty.call(this.attrs, k); },
      removeAttribute(k: string) { delete this.attrs[k]; },
      appendChild(child: any) {
        if (!child) return child;
        if (child.nodeType === 11 && Array.isArray(child.childNodes)) {
          const moving = [...child.childNodes];
          child.childNodes = [];
          child.children = [];
          for (const item of moving) this.appendChild(item);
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
        if (idx === -1) { this.children.push(child); this.childNodes.push(child); }
        else { this.children.splice(idx, 0, child); this.childNodes.splice(idx, 0, child); }
        return child;
      },
      insertAdjacentElement(_pos: string, child: any) { return this.appendChild(child); },
      removeChild(child: any) {
        this.children = this.children.filter((c: any) => c !== child);
        this.childNodes = this.childNodes.filter((c: any) => c !== child);
        if (child) { child.parentNode = null; child.parentElement = null; child.isConnected = false; }
        return child;
      },
      replaceChild(newChild: any, oldChild: any) {
        const idx = this.childNodes.indexOf(oldChild);
        if (idx === -1 || !newChild) return oldChild;
        if (newChild.nodeType === 11 && Array.isArray(newChild.childNodes)) {
          const moving = [...newChild.childNodes];
          newChild.childNodes = [];
          newChild.children = [];
          for (const item of moving) {
            item.parentNode = this;
            item.parentElement = this;
          }
          this.childNodes.splice(idx, 1, ...moving);
        } else {
          newChild.parentNode = this;
          newChild.parentElement = this;
          this.childNodes.splice(idx, 1, newChild);
        }
        if (oldChild) {
          oldChild.parentNode = null;
          oldChild.parentElement = null;
          oldChild.isConnected = false;
        }
        this.children = this.childNodes.filter((c: any) => c?.nodeType === 1);
        return oldChild;
      },
      normalize() {},
      remove() {
        if (this.parentNode && typeof this.parentNode.removeChild === 'function') this.parentNode.removeChild(this);
        this.isConnected = false;
      },
      addEventListener(type: string, fn: (ev: any) => void) {
        if (!type || typeof fn !== 'function') return;
        let set = listenerMap.get(type);
        if (!set) { set = new Set(); listenerMap.set(type, set); }
        set.add(fn);
      },
      removeEventListener(type: string, fn: (ev: any) => void) { listenerMap.get(type)?.delete(fn); },
      dispatchEvent(ev: any) {
        const type = typeof ev === 'string' ? ev : ev?.type;
        if (!type) return true;
        const payload = normalizeEventPayload(ev, el);
        for (const fn of Array.from(listenerMap.get(type) || [])) fn.call(el, payload);
        const inlineFn = (this as any)[`on${type}`];
        if (typeof inlineFn === 'function') inlineFn.call(el, payload);
        return true;
      },
      focus() {
        if (activeDocRef) activeDocRef.activeElement = el;
        if (activeShadowRoot) {
          let cur: any = el;
          while (cur) {
            if (cur === activeShadowRoot) { activeShadowRoot.activeElement = el; break; }
            cur = cur.parentNode;
          }
        }
      },
      select() {},
      click() {
        return this.dispatchEvent({ type: 'click', target: el, preventDefault() {}, stopPropagation() {} });
      },
      getBoundingClientRect() { return { top: 0, bottom: 100, left: 0, right: 200, width: 200, height: 100 }; },
      getClientRects() { return [{ width: 200, height: 100 }]; },
      querySelector(sel: string) { return findFirst(el, sel); },
      querySelectorAll(sel: string) { return findAll(el, sel); },
      closest() { return null; },
      matches(sel: string) { return matchesSimple(el, sel); },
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
              if (!set) { set = new Set(); winListeners.set(type, set); }
              set.add({ fn, once: Boolean(opts && typeof opts === 'object' ? opts.once : opts) });
            },
            removeEventListener: (type: string, fn: (ev: any) => void) => {
              const set = winListeners.get(type);
              if (!set) return;
              for (const entry of Array.from(set)) { if (entry.fn === fn) set.delete(entry); }
            },
            dispatchEvent: (ev: any) => {
              const type = typeof ev === 'string' ? ev : ev?.type;
              const set = winListeners.get(type);
              const payload = normalizeEventPayload(ev, innerWin);
              for (const entry of Array.from(set || [])) {
                if (entry.once) set?.delete(entry);
                entry.fn.call(innerWin, payload);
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
          get nodeValue() { return val; },
          set nodeValue(next: any) { val = next === null || next === undefined ? '' : String(next); },
          get textContent() { return val; },
          set textContent(next: any) { val = next === null || next === undefined ? '' : String(next); }
        };
      },
      createTreeWalker: (root: any, whatToShow = 0xffffffff) => {
        const nodes: any[] = [];
        const walk = (n: any) => {
          if (!n || !Array.isArray(n.childNodes)) return;
          for (const ch of n.childNodes) {
            const nt = ch?.nodeType;
            const match =
              whatToShow === 0xffffffff ||
              (whatToShow === 4 && nt === 3) ||
              (whatToShow === 1 && nt === 1);
            if (match) nodes.push(ch);
            walk(ch);
          }
        };
        walk(root);
        let cursor = 0;
        return { nextNode: () => (cursor < nodes.length ? nodes[cursor++] : null) };
      },
      getElementById: (id: string) => findFirst(subDocEl, `#${id}`),
      querySelector: (s: string) => findFirst(subDocEl, s),
      querySelectorAll: (s: string) => findAll(subDocEl, s),
      addEventListener: (type: string, fn: (ev: any) => void) => {
        let set = subDocListeners.get(type);
        if (!set) { set = new Set(); subDocListeners.set(type, set); }
        set.add(fn);
      },
      removeEventListener: (type: string, fn: (ev: any) => void) => { subDocListeners.get(type)?.delete(fn); },
      dispatchEvent: (ev: any) => {
        const type = typeof ev === 'string' ? ev : ev?.type;
        if (!type) return true;
        const payload = normalizeEventPayload(ev, subDoc);
        for (const fn of Array.from(subDocListeners.get(type) || [])) fn.call(subDoc, payload);
        return true;
      }
    };
    return subDoc;
  };

  const doc = createDocumentStub();
  activeDocRef = doc;
  return { doc, makeStub, matchesSimple, findAll, findFirst };
}
