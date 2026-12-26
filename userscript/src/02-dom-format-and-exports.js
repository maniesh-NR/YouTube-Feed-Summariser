  // --- TRUSTED-TYPES COMPLIANT DOM HELPER ---
  function h(tag, attrs, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k.startsWith('on') && typeof v === 'function') {
          el.addEventListener(k.slice(2).toLowerCase(), v);
        } else if (k === 'style') {
          if (typeof v === 'object') {
            Object.assign(el.style, v);
          } else {
            el.style.cssText = String(v);
          }
        } else if (k === 'className') {
          el.className = v;
        } else if (k === 'checked' || k === 'disabled' || k === 'selected') {
          el[k] = Boolean(v);
        } else if (k === 'value') {
          el.value = v;
        } else {
          el.setAttribute(k, v);
        }
      }
    }
    const isDomNode = (val) => Boolean(val && ((typeof Node !== 'undefined' && val instanceof Node) || (typeof val === 'object' && val.nodeType)));
    for (const child of children) {
      if (child === null || child === undefined || child === false) continue;
      if (Array.isArray(child)) {
        for (const sub of child) {
          if (isDomNode(sub)) el.appendChild(sub);
          else if (sub !== null && sub !== undefined) el.appendChild(document.createTextNode(String(sub)));
        }
      } else if (isDomNode(child)) {
        el.appendChild(child);
      } else {
        el.appendChild(document.createTextNode(String(child)));
      }
    }
    return el;
  }

  function hSvg(tag, attrs, ...children) {
    const el = typeof document.createElementNS === 'function'
      ? document.createElementNS('http://www.w3.org/2000/svg', tag)
      : document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        el.setAttribute(k, v);
      }
    }
    for (const child of children) {
      if (child && ((typeof Node !== 'undefined' && child instanceof Node) || (typeof child === 'object' && child.nodeType))) {
        el.appendChild(child);
      }
    }
    return el;
  }

  function clearEl(el) {
    while (el.firstChild) {
      el.removeChild(el.firstChild);
    }
  }

  function fallbackExecCopy(text) {
    if (!document?.body || typeof document.execCommand !== 'function') return false;
    const prevActive = document.activeElement;
    const ta = h('textarea', {
      value: String(text || ''),
      readonly: '',
      'aria-hidden': 'true',
      style: {
        position: 'fixed',
        top: '-9999px',
        left: '-9999px',
        opacity: '0',
        pointerEvents: 'none'
      }
    });
    try {
      document.body.appendChild(ta);
      ta.focus({ preventScroll: true });
      ta.select();
      if (typeof ta.setSelectionRange === 'function') {
        ta.setSelectionRange(0, ta.value.length);
      }
      return Boolean(document.execCommand('copy'));
    } catch {
      return false;
    } finally {
      ta.remove();
      if (prevActive && typeof prevActive.focus === 'function') {
        try {
          prevActive.focus({ preventScroll: true });
        } catch {}
      }
    }
  }

  function copyTextSafely(text) {
    const str = String(text ?? '');
    if (typeof GM_setClipboard === 'function') {
      try {
        GM_setClipboard(str);
        return Promise.resolve(true);
      } catch {}
    }
    if (navigator.clipboard?.writeText) {
      return navigator.clipboard
        .writeText(str)
        .then(() => true)
        .catch(() => fallbackExecCopy(str));
    }
    return Promise.resolve(fallbackExecCopy(str));
  }

  // Common SVG Icons
  function iconSparkle(size = 20, fill = 'currentColor') {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: fill },
      hSvg('path', {
        d: 'M19 9l1.25-2.75L23 5l-2.75-1.25L19 1l-1.25 2.75L15 5l2.75 1.25L19 9zm-7.5.5L9 4 6.5 9.5 1 12l5.5 2.5L9 20l2.5-5.5L17 12l-5.5-2.5zM19 15l-1.25 2.75L15 19l2.75 1.25L19 23l1.25-2.75L23 19l-2.75-1.25L19 15z'
      })
    );
  }

  function iconBolt(size = 14, fill = 'currentColor') {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: fill },
      hSvg('path', { d: 'M11 21h-1l1-7H7.5c-.58 0-.57-.32-.38-.66.19-.34.05-.08.07-.12C8.48 10.94 10.42 7.54 13 3h1l-1 7h3.5c.49 0 .56.33.47.51l-.07.15C12.9 17.06 11 21 11 21z' })
    );
  }

  function iconMusic(size = 14, fill = 'currentColor') {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: fill },
      hSvg('path', { d: 'M12 3v10.55c-.59-.34-1.27-.55-2-.55-2.21 0-4 1.79-4 4s1.79 4 4 4 4-1.79 4-4V7h4V3h-6z' })
    );
  }

  function iconDocument(size = 14, fill = 'currentColor') {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: fill },
      hSvg('path', { d: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z' })
    );
  }

  function iconSkipSilence(size = 14, fill = 'currentColor') {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: fill },
      hSvg('path', {
        d: 'M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6zM21 6h2v12h-2z'
      })
    );
  }

  function iconClose(size = 18) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z' })
    );
  }

  function iconMinimize(size = 18) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M19 13H5v-2h14v2z' })
    );
  }

  function iconMaximize(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M3 3h8v2H5v6H3V3zm18 0h-8v2h6v6h2V3zM3 21h8v-2H5v-6H3v8zm18 0h-8v-2h6v-6h2v8z' })
    );
  }

  function iconCheck(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z' })
    );
  }

  function iconAlert(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z' })
    );
  }

  function iconGear(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z'
      })
    );
  }

  function iconRefresh(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M17.65 6.35C16.2 4.9 14.21 4 12 4c-4.42 0-7.99 3.58-7.99 8s3.57 8 7.99 8c3.73 0 6.84-2.55 7.73-6h-2.08c-.82 2.33-3.04 4-5.65 4-3.31 0-6-2.69-6-6s2.69-6 6-6c1.66 0 3.14.69 4.22 1.78L13 11h7V4l-2.35 2.35z'
      })
    );
  }

  function iconSync(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M12 4V1L8 5l4 4V6c3.31 0 6 2.69 6 6 0 1.01-.25 1.97-.7 2.8l1.46 1.46C19.54 15.03 20 13.57 20 12c0-4.42-3.58-8-8-8zm0 14c-3.31 0-6-2.69-6-6 0-1.01.25-1.97.7-2.8L5.24 7.74C4.46 8.97 4 10.43 4 12c0 4.42 3.58 8 8 8v3l4-4-4-4v3z'
      })
    );
  }

  function iconSpeaker(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z'
      })
    );
  }

  function iconMic(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M12 14c1.66 0 3-1.34 3-3V5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3z'
      }),
      hSvg('path', {
        d: 'M17 11c0 2.76-2.24 5-5 5s-5-2.24-5-5H5c0 3.53 2.61 6.43 6 6.92V21h2v-3.08c3.39-.49 6-3.39 6-6.92h-2z'
      })
    );
  }

  function iconPause(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M6 19h4V5H6v14zm8-14v14h4V5h-4z' })
    );
  }

  function iconPlay(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M8 5v14l11-7z' })
    );
  }

  function iconStop(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M6 6h12v12H6z' })
    );
  }

  function iconRewind(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M11 18V6l-8.5 6 8.5 6zm.5-6l8.5 6V6l-8.5 6z' })
    );
  }

  function iconSkip(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z' })
    );
  }

  function iconCopy(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M16 1H4c-1.1 0-2 .9-2 2v14h2V3h12V1zm3 4H8c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h11c1.1 0 2-.9 2-2V7c0-1.1-.9-2-2-2zm0 16H8V7h11v14z'
      })
    );
  }

  function iconExternal(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z'
      })
    );
  }

  function iconSearch(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M15.5 14h-.79l-.28-.27C15.41 12.59 16 11.11 16 9.5 16 5.91 13.09 3 9.5 3S3 5.91 3 9.5 5.91 16 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z'
      })
    );
  }

  function iconHistory(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z'
      })
    );
  }

  function iconBook(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M18 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 4h5v8l-2.5-1.5L6 12V4zm12 16H6V16h12v4zm0-6h-5V4h5v10z'
      })
    );
  }

  function iconExport(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M19 9h-4V3H9v6H5l7 7 7-7zM5 18v2h14v-2H5z'
      })
    );
  }

  function iconFileText(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M14 2H6c-1.1 0-2 .9-2 2v16c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z'
      })
    );
  }

  function iconPdf(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-8.5 7.5c0 .83-.67 1.5-1.5 1.5H9v2H7.5V7H10c.83 0 1.5.67 1.5 1.5v1zm5 2c0 .83-.67 1.5-1.5 1.5h-2.5V7H15c.83 0 1.5.67 1.5 1.5v3zm4-3H19v1h1.5V11H19v1.5h-1.5V7h3v1.5zM9 9.5h1v-1H9v1zm4.5 1.5h1v-3h-1v3zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6z'
      })
    );
  }

  function iconThumbsUp(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M1 21h4V9H1v12zm22-11c0-1.1-.9-2-2-2h-6.31l.95-4.57.03-.32c0-.41-.17-.79-.44-1.06L14.17 1 7.59 7.59C7.22 7.95 7 8.45 7 9v10c0 1.1.9 2 2 2h9c.83 0 1.54-.5 1.84-1.22l3.02-7.05c.09-.23.14-.47.14-.73v-2z'
      })
    );
  }

  function iconThumbsDown(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M15 3H6c-.83 0-1.54.5-1.84 1.22l-3.02 7.05c-.09.23-.14.47-.14.73v2c0 1.1.9 2 2 2h6.31l-.95 4.57-.03.32c0 .41.17.79.44 1.06L9.83 23l6.59-6.59c.36-.36.58-.86.58-1.41V5c0-1.1-.9-2-2-2zm4 0v12h4V3h-4z'
      })
    );
  }

  function iconMoreVert(size = 18) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M12 8c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm0 2c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2zm0 6c-1.1 0-2 .9-2 2s.9 2 2 2 2-.9 2-2-.9-2-2-2z'
      })
    );
  }

  function iconDragGrip(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M9 4a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM9 10.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM9 17a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zm6 0a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3z'
      })
    );
  }

  function iconShield(size = 13) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z'
      })
    );
  }

  function iconPencil(size = 13) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04c.39-.39.39-1.02 0-1.41l-2.34-2.34a.9959.9959 0 0 0-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z'
      })
    );
  }

  function iconChevronLeft(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z' })
    );
  }

  function iconChevronRight(size = 14) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', { d: 'M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z' })
    );
  }

  const SUPERSCRIPT_CHAR_MAP = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴',
    '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
    n: 'ⁿ', i: 'ⁱ'
  };

  const SUBSCRIPT_CHAR_MAP = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄',
    '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
    '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
    a: 'ₐ', e: 'ₑ', o: 'ₒ', x: 'ₓ', h: 'ₕ',
    k: 'ₖ', l: 'ₗ', m: 'ₘ', n: 'ₙ', p: 'ₚ',
    s: 'ₛ', t: 'ₜ'
  };

  const LATEX_COMMAND_REPLACEMENTS = [
    [/\\(?:text|mathrm|textbf|textit|mathbf|mathit|mathsf|mathtt|ce|units|operatorname)\{([^{}]*)\}/g, '$1'],
    [/\\frac\{([^{}]+)\}\{([^{}]+)\}/g, '$1/$2'],
    [/\\sqrt\{([^{}]+)\}/g, '√$1'],
    [/\\(?:approx|asymp)\b/g, '≈'],
    [/\\simeq\b/g, '≃'],
    [/\\cong\b/g, '≅'],
    [/\\equiv\b/g, '≡'],
    [/\\sim\b/g, '~'],
    [/\\pm\b/g, '±'],
    [/\\mp\b/g, '∓'],
    [/\\times\b/g, '×'],
    [/\\cdot\b/g, '·'],
    [/\\div\b/g, '÷'],
    [/\\(?:leq|le)\b/g, '≤'],
    [/\\(?:geq|ge)\b/g, '≥'],
    [/\\(?:neq|ne)\b/g, '≠'],
    [/\\ll\b/g, '≪'],
    [/\\gg\b/g, '≫'],
    [/\\(?:rightarrow|to)\b/g, '→'],
    [/\\(?:leftarrow|gets)\b/g, '←'],
    [/\\leftrightarrow\b/g, '↔'],
    [/\\(?:Rightarrow|implies)\b/g, '⇒'],
    [/\\(?:Leftrightarrow|iff)\b/g, '⇔'],
    [/\\infty\b/g, '∞'],
    [/\\partial\b/g, '∂'],
    [/\\nabla\b/g, '∇'],
    [/\\sum\b/g, '∑'],
    [/\\prod\b/g, '∏'],
    [/\\int\b/g, '∫'],
    [/\\propto\b/g, '∝'],
    [/\\in\b/g, '∈'],
    [/\\notin\b/g, '∉'],
    [/\\subseteq\b/g, '⊆'],
    [/\\subset\b/g, '⊂'],
    [/\\cup\b/g, '∪'],
    [/\\cap\b/g, '∩'],
    [/\\emptyset\b/g, '∅'],
    [/\\forall\b/g, '∀'],
    [/\\exists\b/g, '∃'],
    [/\\therefore\b/g, '∴'],
    [/\\because\b/g, '∵'],
    [/\\angle\b/g, '∠'],
    [/\\triangle\b/g, '△'],
    [/\\(?:degree|deg|circ)\b/g, '°'],
    [/\\alpha\b/g, 'α'],
    [/\\beta\b/g, 'β'],
    [/\\gamma\b/g, 'γ'],
    [/\\delta\b/g, 'δ'],
    [/\\(?:varepsilon|epsilon)\b/g, 'ε'],
    [/\\zeta\b/g, 'ζ'],
    [/\\eta\b/g, 'η'],
    [/\\(?:vartheta|theta)\b/g, 'θ'],
    [/\\iota\b/g, 'ι'],
    [/\\kappa\b/g, 'κ'],
    [/\\lambda\b/g, 'λ'],
    [/\\(?:mu|micro)\b/g, 'μ'],
    [/\\nu\b/g, 'ν'],
    [/\\xi\b/g, 'ξ'],
    [/\\pi\b/g, 'π'],
    [/\\rho\b/g, 'ρ'],
    [/\\sigma\b/g, 'σ'],
    [/\\tau\b/g, 'τ'],
    [/\\upsilon\b/g, 'υ'],
    [/\\(?:varphi|phi)\b/g, 'φ'],
    [/\\chi\b/g, 'χ'],
    [/\\psi\b/g, 'ψ'],
    [/\\omega\b/g, 'ω'],
    [/\\Gamma\b/g, 'Γ'],
    [/\\Delta\b/g, 'Δ'],
    [/\\Theta\b/g, 'Θ'],
    [/\\Lambda\b/g, 'Λ'],
    [/\\Xi\b/g, 'Ξ'],
    [/\\Pi\b/g, 'Π'],
    [/\\Sigma\b/g, 'Σ'],
    [/\\Phi\b/g, 'Φ'],
    [/\\Psi\b/g, 'Ψ'],
    [/\\Omega\b/g, 'Ω'],
    [/\\hbar\b/g, 'ℏ'],
    [/\\ell\b/g, 'ℓ'],
    [/\\AA\b/g, 'Å'],
    [/\\%/g, '%'],
    [/\\\$/g, '$'],
    [/\\&/g, '&'],
    [/\\(?:left|right)\b/g, ''],
    [/\\[,;:! ]/g, ' ']
  ];

  function mapUnicodeScript(raw, map, fallbackPrefix) {
    const chars = Array.from(raw);
    if (chars.length > 0 && chars.every((ch) => map[ch] !== undefined)) {
      return chars.map((ch) => map[ch]).join('');
    }
    return raw.length > 1 ? `${fallbackPrefix}(${raw})` : `${fallbackPrefix}${raw}`;
  }

  function convertLatexFragment(fragment) {
    let out = fragment.trim();
    out = out.replace(/\^\s*\{\s*\\(?:circ|degree|deg)\s*\}/g, '°');
    out = out.replace(/\^\s*\\(?:circ|degree|deg)\b/g, '°');
    for (let pass = 0; pass < 3; pass++) {
      const prev = out;
      for (const [re, rep] of LATEX_COMMAND_REPLACEMENTS) {
        out = out.replace(re, rep);
      }
      if (out === prev) break;
    }
    out = out.replace(/\^\{([^{}]+)\}/g, (_m, inner) => mapUnicodeScript(inner, SUPERSCRIPT_CHAR_MAP, '^'));
    out = out.replace(/\^([0-9+\-=ni])/g, (_m, ch) => SUPERSCRIPT_CHAR_MAP[ch] || `^${ch}`);
    out = out.replace(/_\{([^{}]+)\}/g, (_m, inner) => mapUnicodeScript(inner, SUBSCRIPT_CHAR_MAP, '_'));
    out = out.replace(/_([0-9+\-=aehklmnopstx])/g, (_m, ch) => SUBSCRIPT_CHAR_MAP[ch] || `_${ch}`);
    out = out.replace(/\{([^{}]*)\}/g, '$1');
    out = out.replace(/\s*°\s*/g, '°');
    out = out.replace(/\s{2,}/g, ' ').trim();
    return out;
  }

  function formatMathSymbolsInText(text) {
    if (!text) return '';
    let out = String(text);

    out = out.replace(/\$\$([\s\S]+?)\$\$/g, (_m, inner) => convertLatexFragment(inner));
    out = out.replace(/\\\[([\s\S]+?)\\\]/g, (_m, inner) => convertLatexFragment(inner));
    out = out.replace(/\\\(([^\n]+?)\\\)/g, (_m, inner) => convertLatexFragment(inner));

    out = out.replace(/\$([^$\n]+?)\$/g, (match, inner) => {
      if (!inner || /^\s|\s$/.test(inner)) return match;
      const hasMathSignal =
        /[\\^{}_=<>~±×÷≈≠≤≥°]/.test(inner) ||
        /^[A-Za-z](?:\d+|['’])?$/.test(inner);
      if (!hasMathSignal) return match;
      return convertLatexFragment(inner);
    });

    out = out.replace(/\^\s*\{\s*\\(?:circ|degree|deg)\s*\}/g, '°');
    out = out.replace(/\^\s*\\(?:circ|degree|deg)\b/g, '°');
    if (/\\(?:text|mathrm|textbf|textit|ce|approx|pm|times|div|leq|geq|neq|degree|circ|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|Delta|Sigma|Omega)\b/.test(out)) {
      for (const [re, rep] of LATEX_COMMAND_REPLACEMENTS) {
        out = out.replace(re, rep);
      }
      out = out.replace(/\s*°\s*/g, '°');
    }

    return out;
  }

  function stripInlineMarkdown(str) {
    if (!str) return '';
    return formatMathSymbolsInText(str)
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/\*([^*]+)\*/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/_([^_]+)_/g, '$1')
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .trim();
  }

  function parseCleanEditorialBlocks(text) {
    if (!text) return [];
    let clean = text.replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '');
    clean = clean.replace(/^[-*_]{3,}\s*$/gm, '');
    const lines = clean.split('\n');
    const blocks = [];

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      // Heading (## or ###)
      if (trimmed.startsWith('#')) {
        const level = (trimmed.match(/^#+/) || [''])[0].length;
        const title = stripInlineMarkdown(trimmed.slice(level));
        blocks.push({
          type: level <= 2 ? 'heading' : 'subheading',
          text: title
        });
        continue;
      }

      // Bullet point
      const bulletMatch = /^[-*•]\s+(.+)$/.exec(trimmed);
      if (bulletMatch) {
        blocks.push({
          type: 'bullet',
          text: stripInlineMarkdown(bulletMatch[1])
        });
        continue;
      }

      // Numbered list
      const numMatch = /^(\d+)\.\s+(.+)$/.exec(trimmed);
      if (numMatch) {
        blocks.push({
          type: 'numbered',
          number: numMatch[1],
          text: stripInlineMarkdown(numMatch[2])
        });
        continue;
      }

      // Transcript timestamp line: [01:15] text or [1:02:30] text
      const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
      if (tsMatch) {
        const tsStr = trimmed.slice(0, trimmed.indexOf(']') + 1);
        const rest = trimmed.slice(tsStr.length).trim();
        blocks.push({
          type: 'transcript_line',
          ts: tsStr,
          text: stripInlineMarkdown(rest)
        });
        continue;
      }

      // Regular paragraph
      blocks.push({
        type: 'p',
        text: stripInlineMarkdown(trimmed)
      });
    }
    return blocks;
  }

  function formatAsExportText(win) {
    const isTranscript = win.mode === 'transcript';
    const divider = '='.repeat(76);
    const subDivider = '-'.repeat(76);
    const nowStr = new Date().toLocaleString();

    let out = `${divider}\n`;
    out += `YOUTUBE FEED SUMMARISER - ${isTranscript ? 'TRANSCRIPT' : 'SUMMARY'} EXPORT\n`;
    out += `${divider}\n\n`;
    const safeExportUrl = safeWatchUrl(win.videoId) || '';
    out += `Title:       ${win.title}\n`;
    out += `Video ID:    ${win.videoId}\n`;
    out += `Video URL:   ${safeExportUrl}\n`;
    out += `Export Type: ${isTranscript ? 'Full Transcript' : 'Video Summary'}\n`;
    out += `Source:      ${win.source === 'text' ? 'Transcript' : 'Video'}\n`;
    out += `Model:       ${win.modelId || 'Default'}\n`;
    out += `Exported:    ${nowStr}\n\n`;
    out += `${subDivider}\nCONTENT\n${subDivider}\n\n`;

    const cleanContent = formatMathSymbolsInText(
      (win.text || '').replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '').trim()
    );
    out += cleanContent + '\n\n';

    if (win.fact && win.fact.text) {
      out += `${subDivider}\nFACT CHECK & VERIFICATION\n${subDivider}\n\n`;
      out += formatMathSymbolsInText(win.fact.text.trim()) + '\n\n';
      if (win.fact.sources && win.fact.sources.length) {
        out += 'Sources consulted:\n';
        for (const s of win.fact.sources) {
          out += `• ${s.title || s.uri} (${s.uri})\n`;
        }
        out += '\n';
      }
    }

    if (win.turns && win.turns.length) {
      out += `${subDivider}\nFOLLOW-UP QUESTIONS & ANSWERS\n${subDivider}\n\n`;
      for (const t of win.turns) {
        const active = getActiveFollowUpVersion(t);
        out += `Q: ${formatMathSymbolsInText(active.question)}\n\n`;
        out += `A: ${formatMathSymbolsInText(active.answer)}\n\n`;
      }
    }

    out += `${divider}\nGenerated with YouTube Feed Summariser (Gemini)\n${divider}\n`;
    return out;
  }

  function downloadAsTxt(win) {
    const content = formatAsExportText(win);
    const safeTitle = (win.title || win.videoId || 'summary')
      .replace(/[/\\?%*:|"<>]/g, '-')
      .slice(0, 60)
      .trim();
    const filename = `${safeTitle}-${win.mode || 'summary'}.txt`;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    let a = null;
    try {
      a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
    } finally {
      setTimeout(() => {
        try {
          if (a && a.parentNode) a.parentNode.removeChild(a);
        } catch (_) {}
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      }, 500);
    }
  }

  function formatAsExportJson(win) {
    const isTranscript = win.mode === 'transcript';
    const processingMode = win.opts?.transcriptMode || (isTranscript ? 'fast' : 'standard');
    let channelName = win.channel || win.author || '';
    if (!channelName && typeof document !== 'undefined') {
      try {
        const ch = document.querySelector('#owner #channel-name, ytd-channel-name #text, #upload-info #channel-name, .ytd-video-owner-renderer #text');
        channelName = ch?.textContent?.trim() || '';
      } catch (_) {}
    }
    if (!channelName) channelName = 'YouTube Creator';

    const mainTargetType = isTranscript ? 'transcript' : 'summary';
    const mainRating = getResponseRating(win.videoId, mainTargetType, 'main');
    const followUpRatings = {};
    (win.turns || []).forEach((_t, idx) => {
      const r = getResponseRating(win.videoId, 'followup', `turn_${idx}`);
      if (r) followUpRatings[`turn_${idx}`] = r;
    });

    const payload = {
      generator: 'YouTube Feed Summariser (Gemini)',
      version: '2.13.0',
      exportedAt: new Date().toISOString(),
      metadata: {
        videoId: win.videoId,
        videoTitle: win.title || win.videoId || 'Untitled Video',
        channel: channelName,
        videoUrl: safeWatchUrl(win.videoId) || '',
        mode: win.mode || 'summary',
        source: win.source || 'video',
        processingMode: processingMode,
        persona: typeof win.getSummaryPersona === 'function' ? win.getSummaryPersona() : normalizeSummaryPersona(win.opts?.persona),
        model: win.modelId || CONFIG.defaultModel,
        ttsSettings: {
          rate: typeof win.ttsRate === 'number' ? win.ttsRate : 1.0,
          volume: typeof win.ttsVolume === 'number' ? win.ttsVolume : 1.0,
          pitch: typeof win.ttsPitch === 'number' ? win.ttsPitch : 1.0,
          voice: win.ttsVoice || CONFIG.defaultTtsVoice
        }
      },
      content: {
        rawText: formatMathSymbolsInText(win.text || ''),
        formattedText: formatAsExportText(win),
        factCheck: win.fact?.text ? formatMathSymbolsInText(win.fact.text) : null,
        citations: win.sources || [],
        followUpQuestions: (win.turns || []).map((t) => {
          const active = getActiveFollowUpVersion(t);
          return {
            question: formatMathSymbolsInText(active.question),
            answer: formatMathSymbolsInText(active.answer),
            model: active.model,
            sources: t.sources || []
          };
        }),
        ratings: {
          main: mainRating,
          followUps: followUpRatings
        }
      }
    };

    return JSON.stringify(payload, null, 2);
  }

  function downloadAsJson(win) {
    const content = formatAsExportJson(win);
    const safeTitle = (win.title || win.videoId || 'summary')
      .replace(/[/\\?%*:|"<>]/g, '-')
      .slice(0, 60)
      .trim();
    const filename = `${safeTitle}-${win.mode || 'summary'}.json`;
    const blob = new Blob([content], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    let a = null;
    try {
      a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
    } finally {
      setTimeout(() => {
        try {
          if (a && a.parentNode) a.parentNode.removeChild(a);
        } catch (_) {}
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      }, 500);
    }
  }

  // --- FEAT-04: Chapter-Aware Long-Video Synthesis Chunking (>45 min) ---
  function parseVideoChaptersFromDescription(descriptionText, totalDurationSec = 0) {
    if (!descriptionText || typeof descriptionText !== 'string') return [];
    const rawList = [];
    const seenSec = new Set();
    const lines = descriptionText.split('\n');

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const m = /^(?:#{1,4}\s*)?(?:[-*•]\s*)?\[?((?:\d{1,2}:)?\d{1,2}:\d{2})\]?\s*(?:[-–—:|]\s*|\s+)(.+)$/.exec(trimmed);
      if (!m) continue;
      const rawTs = m[1];
      const startSec = parseTimestampToSeconds(rawTs);
      if (!Number.isFinite(startSec) || startSec < 0) continue;
      const cleanTitle = m[2]
        .replace(/^#{1,6}\s*/, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\*([^*]+)\*/g, '$1')
        .replace(/`([^`]+)`/g, '$1')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      if (!cleanTitle || cleanTitle.length > 140) continue;
      if (seenSec.has(startSec)) continue;
      seenSec.add(startSec);
      rawList.push({ startSec, title: cleanTitle });
    }

    rawList.sort((a, b) => a.startSec - b.startSec);
    return rawList.map((item, idx) => {
      const next = rawList[idx + 1];
      const endSec = next
        ? next.startSec
        : totalDurationSec > item.startSec
        ? Math.floor(totalDurationSec)
        : null;
      return {
        index: idx,
        title: item.title,
        startSec: item.startSec,
        endSec,
        tsStr: `[${formatSecondsToTimestamp(item.startSec)}]`
      };
    });
  }

  function extractSummaryChapters(summaryText, descriptionChapters = [], totalDurationSec = 0) {
    if (Array.isArray(descriptionChapters) && descriptionChapters.length >= 2) {
      return descriptionChapters.map((ch, idx) => Object.assign({}, ch, { index: idx }));
    }
    if (!summaryText || typeof summaryText !== 'string') return [];
    const headingLines = summaryText
      .split('\n')
      .filter((line) => /^\s*#{2,4}\s*\[?(?:(?:\d{1,2}:)?\d{1,2}:\d{2})\]?/.test(line));
    if (headingLines.length >= 2) {
      return parseVideoChaptersFromDescription(headingLines.join('\n'), totalDurationSec);
    }
    return Array.isArray(descriptionChapters) ? descriptionChapters.slice() : [];
  }

  function buildLongVideoTranscriptChunks(transcriptText, options = {}) {
    const thresholdSec = Math.max(60, Math.floor(options.thresholdSec ?? 2700));
    const maxChunkSec = Math.max(120, Math.floor(options.maxChunkSec ?? 1200));
    const text = String(transcriptText || '');
    const lines = text.split('\n').filter((l) => l.trim().length > 0);

    let maxLineSec = 0;
    const parsedLines = [];
    let lastSec = 0;

    for (const rawLine of lines) {
      const m = /^\[((?:\d{1,2}:)?\d{1,2}:\d{2})\]/.exec(rawLine.trim());
      if (m) {
        const sec = parseTimestampToSeconds(m[1]);
        if (Number.isFinite(sec) && sec >= 0) {
          lastSec = sec;
          if (sec > maxLineSec) maxLineSec = sec;
        }
      }
      parsedLines.push({ sec: lastSec, line: rawLine });
    }

    const totalDurationSec = Math.max(
      Math.floor(options.totalDurationSec || 0),
      maxLineSec
    );

    const providedChapters = Array.isArray(options.chapters)
      ? [...options.chapters].sort((a, b) => a.startSec - b.startSec).map((ch, idx, arr) => ({
          index: idx,
          title: ch.title,
          startSec: ch.startSec,
          endSec: arr[idx + 1]
            ? arr[idx + 1].startSec
            : totalDurationSec > ch.startSec
            ? totalDurationSec
            : ch.endSec,
          tsStr: ch.tsStr || `[${formatSecondsToTimestamp(ch.startSec)}]`
        }))
      : [];

    if (totalDurationSec <= thresholdSec) {
      const singleChapter = providedChapters.length > 0 ? providedChapters : [];
      return {
        isLongVideoChunked: false,
        totalDurationSec,
        thresholdSec,
        chapters: singleChapter,
        chunks: [
          {
            index: 0,
            title: providedChapters[0]?.title || 'Full Transcript',
            startSec: 0,
            endSec: totalDurationSec,
            tsStr: providedChapters[0]?.tsStr || '[00:00]',
            text,
            estimatedChars: text.length,
            lineCount: lines.length
          }
        ]
      };
    }

    let effectiveChapters = providedChapters;
    if (effectiveChapters.length < 2) {
      effectiveChapters = [];
      const windowCount = Math.max(2, Math.ceil((totalDurationSec + 1) / maxChunkSec));
      for (let i = 0; i < windowCount; i++) {
        const startSec = i * maxChunkSec;
        const endSec = Math.min(totalDurationSec, (i + 1) * maxChunkSec);
        if (startSec > totalDurationSec && i > 0) break;
        effectiveChapters.push({
          index: i,
          title: `Segment ${i + 1} (${formatSecondsToTimestamp(startSec)}–${formatSecondsToTimestamp(endSec)})`,
          startSec,
          endSec,
          tsStr: `[${formatSecondsToTimestamp(startSec)}]`
        });
      }
    }

    const buckets = effectiveChapters.map(() => []);
    for (const item of parsedLines) {
      let targetIdx = 0;
      for (let i = 0; i < effectiveChapters.length; i++) {
        if (item.sec >= effectiveChapters[i].startSec) {
          targetIdx = i;
        } else {
          break;
        }
      }
      buckets[targetIdx].push(item.line);
    }

    const chunks = [];
    for (let i = 0; i < effectiveChapters.length; i++) {
      const ch = effectiveChapters[i];
      const bucketLines = buckets[i];
      if (bucketLines.length === 0 && parsedLines.length > 0) continue;
      const chunkText = bucketLines.join('\n');
      chunks.push({
        index: chunks.length,
        title: ch.title,
        startSec: ch.startSec,
        endSec: ch.endSec ?? totalDurationSec,
        tsStr: ch.tsStr,
        text: chunkText,
        estimatedChars: chunkText.length,
        lineCount: bucketLines.length
      });
    }

    if (chunks.length === 0) {
      chunks.push({
        index: 0,
        title: effectiveChapters[0]?.title || 'Segment 1',
        startSec: 0,
        endSec: totalDurationSec,
        tsStr: '[00:00]',
        text,
        estimatedChars: text.length,
        lineCount: lines.length
      });
    }

    return {
      isLongVideoChunked: true,
      totalDurationSec,
      thresholdSec,
      chapters: effectiveChapters,
      chunks
    };
  }

  function buildChunkMapPrompt(videoTitle, chunk, totalChunks, persona = 'executive') {
    const safePersona = normalizeSummaryPersona(persona);
    const preset = SUMMARY_PERSONA_PRESETS[safePersona];
    return [
      `Analyze chapter ${chunk.index + 1} of ${totalChunks} for "${videoTitle}": "${chunk.title}" starting at ${chunk.tsStr}.`,
      `Persona focus: ${preset.label} — ${preset.description}`,
      `Extract the exact claims, arguments, equations, metrics, and concrete takeaways from this segment with accurate [MM:SS] or [H:MM:SS] timestamps.`,
      `Do not invent timestamps or omit technical specifics. Keep output under 350 words.`,
      `\nCHAPTER TRANSCRIPT (${chunk.tsStr}):\n${chunk.text}`
    ].join('\n');
  }

  function buildChunkReducePrompt(videoTitle, chunkSummaries, persona = 'executive', transcriptMode = 'fast', includeVisuals = true) {
    const safePersona = normalizeSummaryPersona(persona);
    const sectionsText = chunkSummaries
      .map((cs, idx) => `### Chapter ${idx + 1}: ${cs.tsStr} ${cs.title}\n${cs.summary}`)
      .join('\n\n');
    const suffix = resolveSummaryPersonaPromptSuffix(safePersona);
    const detailLabel = transcriptMode === 'deep' ? 'thorough, exhaustive synthesis' : 'crisp executive synthesis';

    return [
      `Synthesize these ${chunkSummaries.length} chapter analyses of the long video "${videoTitle}" into a single coherent ${detailLabel}.`,
      `Preserve exact chapter timestamps using "### [MM:SS] Chapter Title" headings under "## Detailed summary", plus "## TL;DR", "## Key takeaways", "## Notable details", and "## Worth your time?".`,
      includeVisuals
        ? `Visuals: include up to 4 marker lines placed directly after key paragraphs using "[[FRAME mm:ss | Short caption]]" for key video timestamps and "[[IMG generic search terms | Short caption]]" for technical diagrams.`
        : '',
      suffix ? suffix.trim() : '',
      `\nCHAPTER ANALYSES:\n${sectionsText}`
    ]
      .filter(Boolean)
      .join('\n');
  }

  function extractChaptersForVideo(videoId) {
    try {
      if (typeof window !== 'undefined' && window.__yt_mock_chapters?.[videoId]) {
        const mockVal = window.__yt_mock_chapters[videoId];
        if (typeof mockVal === 'string') return parseVideoChaptersFromDescription(mockVal);
        if (Array.isArray(mockVal)) return mockVal;
      }
      if (typeof window !== 'undefined' && window.__yt_mock_descriptions?.[videoId]) {
        return parseVideoChaptersFromDescription(window.__yt_mock_descriptions[videoId]);
      }
      if (typeof document !== 'undefined') {
        const descEl = document.querySelector('#description-inner, #structured-description, ytd-watch-metadata #description');
        if (descEl?.textContent) {
          const parsed = parseVideoChaptersFromDescription(descEl.textContent);
          if (parsed.length >= 2) return parsed;
        }
      }
    } catch (_) {}
    return [];
  }

  // --- FEAT-06: Offline Obsidian / Markdown Bundle Export ---
  function linkifyTimestampsForObsidian(text, videoId) {
    if (!text) return '';
    const baseUrl = safeWatchUrl(videoId);
    if (!baseUrl) return text;
    return text.replace(/\[((?:\d{1,2}:)?\d{1,2}:\d{2})\](?!\()/g, (_m, ts) => {
      const sec = parseTimestampToSeconds(ts);
      return `[${ts}](${baseUrl}&t=${sec}s)`;
    });
  }

  function formatSummaryExportMarkdown(data) {
    const videoId = data.videoId || 'unknown';
    const title = data.videoTitle || videoId || 'Untitled Video';
    const channel = data.channel || 'YouTube Creator';
    const videoUrl = safeWatchUrl(videoId) || '';
    const mode = data.mode || 'summary';
    const source = data.source || 'video';
    const processingMode = data.processingMode || 'fast';
    const persona = normalizeSummaryPersona(data.persona);
    const model = data.model || 'gemini-3.8-flash';
    const exportedAt = data.exportedAt || new Date().toISOString();

    const lines = [
      '---',
      `title: ${JSON.stringify(title)}`,
      `channel: ${JSON.stringify(channel)}`,
      `video_id: ${JSON.stringify(videoId)}`,
      `url: ${JSON.stringify(videoUrl)}`,
      ...(data.duration ? [`duration: ${JSON.stringify(data.duration)}`] : []),
      `mode: ${JSON.stringify(mode)}`,
      `source: ${JSON.stringify(source)}`,
      `processing_mode: ${JSON.stringify(processingMode)}`,
      `persona: ${JSON.stringify(persona)}`,
      `model: ${JSON.stringify(model)}`,
      `exported_at: ${JSON.stringify(exportedAt)}`,
      'tags:',
      '  - youtube-summary',
      `  - persona-${persona}`,
      `  - mode-${mode}`,
      '---',
      '',
      `# ${title}`,
      '',
      `> **Channel:** ${channel} | **Source:** ${videoUrl ? `[Watch on YouTube](${videoUrl})` : 'YouTube'} | **Persona:** ${SUMMARY_PERSONA_PRESETS[persona].label} | **Model:** \`${model}\``,
      ''
    ];

    const cleanBody = linkifyTimestampsForObsidian(
      formatMathSymbolsInText(String(data.text || ''))
        .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
        .trim(),
      videoId
    );

    const chapters =
      Array.isArray(data.chapters) && data.chapters.length > 0
        ? data.chapters
        : extractSummaryChapters(String(data.text || ''));

    if (chapters.length > 0) {
      lines.push('## Chapters', '');
      for (const ch of chapters) {
        const cleanTs = ch.tsStr.replace(/[\[\]]/g, '');
        lines.push(
          videoUrl
            ? `- [${cleanTs}](${videoUrl}&t=${ch.startSec}s) — ${formatMathSymbolsInText(ch.title)}`
            : `- ${cleanTs} — ${formatMathSymbolsInText(ch.title)}`
        );
      }
      lines.push('');
    }

    if (cleanBody) {
      lines.push(cleanBody, '');
    }

    if (data.factCheck && data.factCheck.trim()) {
      lines.push('## Fact-Check & Verification', '');
      lines.push(linkifyTimestampsForObsidian(formatMathSymbolsInText(data.factCheck.trim()), videoId), '');
    }

    if (data.citations && data.citations.length > 0) {
      lines.push('## Sources & Citations', '');
      for (const c of data.citations) {
        const label = (c.title || c.uri).replace(/[\[\]]/g, '');
        const safeHref = safeExternalUrl(c.uri);
        lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
      }
      lines.push('');
    }

    if (data.followUpQuestions && data.followUpQuestions.length > 0) {
      lines.push('## Follow-Up Q&A', '');
      data.followUpQuestions.forEach((turn, idx) => {
        lines.push(`### Q${idx + 1}: ${formatMathSymbolsInText(turn.question)}`, '');
        if (turn.model) {
          lines.push(`*Model:* \`${turn.model}\``, '');
        }
        lines.push(linkifyTimestampsForObsidian(formatMathSymbolsInText(turn.answer), videoId), '');
        if (turn.imageUri) {
          const preview = resolveImagePreviewState(turn.imageUri, { allowSafeSvgDiagram: true });
          if (preview.valid && preview.src) {
            lines.push(`![Generated Diagram](${preview.src})`, '');
          } else if (/^data:image\/svg\+xml;charset=utf-8,[A-Za-z0-9_.~%-]+$/i.test(String(turn.imageUri).trim())) {
            lines.push(`![Generated Diagram](${String(turn.imageUri).trim()})`, '');
          }
        }
        if (turn.sources && turn.sources.length > 0) {
          lines.push('**Grounded Sources:**');
          for (const s of turn.sources) {
            const label = (s.title || s.uri).replace(/[\[\]]/g, '');
            const safeHref = safeExternalUrl(s.uri);
            lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
          }
          lines.push('');
        }
      });
    }

    const mainRating = data.ratings?.main || null;
    const followUpEntries = Object.entries(data.ratings?.followUps || {});
    if (mainRating || followUpEntries.length > 0) {
      lines.push('## Quality Ratings & Notes', '');
      if (mainRating) {
        const badge = mainRating.rating === 'up' ? '👍 Helpful' : '👎 Needs improvement';
        lines.push(`- **Main ${mode}:** ${badge}${mainRating.note ? ` — "${formatMathSymbolsInText(mainRating.note)}"` : ''}`);
      }
      for (const [turnKey, r] of followUpEntries) {
        const badge = r.rating === 'up' ? '👍 Helpful' : '👎 Needs improvement';
        lines.push(`- **Follow-up (${turnKey}):** ${badge}${r.note ? ` — "${formatMathSymbolsInText(r.note)}"` : ''}`);
      }
      lines.push('');
    }

    lines.push('---', `*Exported by YouTube Feed Summariser (Gemini) on ${exportedAt}*`, '');
    return lines.join('\n');
  }

  function formatFollowUpThreadExportMarkdown(data) {
    const title = String(data?.title || data?.videoTitle || 'Follow-Up Chat Thread').trim() || 'Follow-Up Chat Thread';
    const roleLabel = String(data?.roleLabel || 'Assistant').trim();
    const exportedAt = String(data?.exportedAt || new Date().toISOString());
    const videoId = String(data?.videoId || '').trim();
    const videoUrl = videoId ? safeWatchUrl(videoId) || '' : '';
    const turns = Array.isArray(data?.turns) ? data.turns : [];

    const lines = [
      '---',
      `title: ${JSON.stringify(title)}`,
      `role: ${JSON.stringify(roleLabel)}`,
      ...(videoId ? [`video_id: ${JSON.stringify(videoId)}`] : []),
      ...(videoUrl ? [`url: ${JSON.stringify(videoUrl)}`] : []),
      `exported_at: ${JSON.stringify(exportedAt)}`,
      `message_count: ${turns.length}`,
      '---',
      '',
      `# ${title}`,
      '',
      `> **Role:** ${roleLabel}${videoUrl ? ` | **Video:** [Watch on YouTube](${videoUrl})` : ''}`,
      ''
    ];

    if (turns.length === 0) {
      lines.push('*No messages yet.*', '');
    } else {
      for (const turn of turns) {
        const isUser = turn?.role === 'user';
        const speaker = isUser ? 'User' : 'Gemini';
        const modelTag = !isUser && turn?.model
          ? ` (\`${turn.model}\`${turn?.fallbackFrom ? `, fallback from \`${turn.fallbackFrom}\`` : ''})`
          : '';
        const errTag = turn?.error ? ' [Error]' : '';
        lines.push(`## ${speaker}${modelTag}${errTag}`, '');
        const body = String(turn?.content ?? turn?.answer ?? '').trim();
        lines.push(body || '*(empty)*', '');
      }
    }

    lines.push('---', `*Exported by YouTube Feed Summariser (Gemini) on ${exportedAt}*`, '');
    return lines.join('\n');
  }

  function formatAsExportMarkdown(win) {
    const isTranscript = win.mode === 'transcript';
    const processingMode = win.opts?.transcriptMode || (isTranscript ? 'fast' : 'standard');
    let channelName = win.channel || win.author || '';
    if (!channelName && typeof document !== 'undefined') {
      try {
        const ch = document.querySelector('#owner #channel-name, ytd-channel-name #text, #upload-info #channel-name, .ytd-video-owner-renderer #text');
        channelName = ch?.textContent?.trim() || '';
      } catch (_) {}
    }
    if (!channelName) channelName = 'YouTube Creator';

    const mainTargetType = isTranscript ? 'transcript' : 'summary';
    const mainRating = getResponseRating(win.videoId, mainTargetType, 'main');
    const followUpRatings = {};
    (win.turns || []).forEach((_t, idx) => {
      const r = getResponseRating(win.videoId, 'followup', `turn_${idx}`);
      if (r) followUpRatings[`turn_${idx}`] = r;
    });

    const chapters = extractSummaryChapters(win.text || '', win.chapters || []);

    return formatSummaryExportMarkdown({
      videoId: win.videoId,
      videoTitle: win.title || win.videoId || 'Untitled Video',
      channel: channelName,
      mode: win.mode || 'summary',
      source: win.source || 'video',
      processingMode,
      persona: typeof win.getSummaryPersona === 'function' ? win.getSummaryPersona() : normalizeSummaryPersona(win.opts?.persona),
      model: win.modelId || CONFIG.defaultModel,
      text: win.text || '',
      chapters,
      factCheck: win.fact?.text || null,
      citations: win.sources || [],
      followUpQuestions: (win.turns || []).map((t) => {
        const active = getActiveFollowUpVersion(t);
        return {
          question: active.question,
          answer: active.answer,
          model: active.model,
          sources: t.sources || [],
          imageUri: t.imageUri
        };
      }),
      ratings: {
        main: mainRating,
        followUps: followUpRatings
      }
    });
  }

  function downloadAsMarkdown(win) {
    const content = formatAsExportMarkdown(win);
    const safeTitle = (win.title || win.videoId || 'summary')
      .replace(/[/\\?%*:|"<>]/g, '-')
      .slice(0, 60)
      .trim();
    const filename = `${safeTitle}-${win.mode || 'summary'}.md`;
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    let a = null;
    try {
      a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
    } finally {
      setTimeout(() => {
        try {
          if (a && a.parentNode) a.parentNode.removeChild(a);
        } catch (_) {}
        try {
          URL.revokeObjectURL(url);
        } catch (_) {}
      }, 500);
    }
  }

  async function copyMarkdownBundle(win) {
    const content = formatAsExportMarkdown(win);
    const copied = await copyTextSafely(content);
    if (copied) {
      if (win && typeof win.showTtsFeedback === 'function') {
        win.showTtsFeedback('📋 Copied Markdown bundle');
      } else if (typeof showGlobalToast === 'function') {
        showGlobalToast('Copied Markdown bundle to clipboard');
      }
      announceLive('Copied Obsidian Markdown bundle to clipboard');
    } else {
      if (win && typeof win.showTtsFeedback === 'function') {
        win.showTtsFeedback('Clipboard blocked; use Export (.md)');
      }
      announceLive('Clipboard write blocked');
    }
    return { ok: Boolean(copied), markdown: content };
  }

  function exportAsPdf(win) {
    const isTranscript = win?.mode === 'transcript';
    const printIframe = document.createElement('iframe');
    printIframe.style.position = 'fixed';
    printIframe.style.right = '0';
    printIframe.style.bottom = '0';
    printIframe.style.width = '0';
    printIframe.style.height = '0';
    printIframe.style.border = '0';
    printIframe.style.opacity = '0';
    printIframe.style.pointerEvents = 'none';
    document.body.appendChild(printIframe);

    let printTimer = null;
    let fallbackCleanupTimer = null;
    let cleanedUp = false;
    let contentWin = null;

    const cleanupPrintIframe = () => {
      if (cleanedUp) return;
      cleanedUp = true;
      if (printTimer !== null) {
        clearTimeout(printTimer);
        printTimer = null;
      }
      if (fallbackCleanupTimer !== null) {
        clearTimeout(fallbackCleanupTimer);
        fallbackCleanupTimer = null;
      }
      try {
        contentWin?.removeEventListener?.('afterprint', cleanupPrintIframe);
      } catch (_) {}
      try {
        printIframe.remove();
      } catch (_) {
        if (printIframe.parentNode) {
          printIframe.parentNode.removeChild(printIframe);
        }
      }
    };

    try {
      let doc = null;
      try {
        contentWin = printIframe.contentWindow || null;
        doc = printIframe.contentDocument || contentWin?.document || null;
      } catch (_) {
        doc = null;
      }
      if (!doc || !contentWin || typeof contentWin.print !== 'function') {
        cleanupPrintIframe();
        return;
      }

      let head = doc.head || doc.querySelector?.('head') || null;
      if (!head && doc.documentElement && typeof doc.createElement === 'function') {
        head = doc.createElement('head');
        doc.documentElement.appendChild(head);
      }
      let body = doc.body || doc.querySelector?.('body') || null;
      if (!body && doc.documentElement && typeof doc.createElement === 'function') {
        body = doc.createElement('body');
        doc.documentElement.appendChild(body);
      }
      if (!head || !body) {
        cleanupPrintIframe();
        return;
      }

      clearEl(head);
      clearEl(body);

      const safeTitle = String(win?.title || 'Export');
      const titleEl = doc.createElement('title');
      titleEl.textContent = safeTitle;
      head.appendChild(titleEl);
      try {
        doc.title = safeTitle;
      } catch (_) {}

      const style = doc.createElement('style');
      style.textContent = `
      @page { margin: 16mm 14mm; size: auto; }
      body {
        font-family: Georgia, Charter, Cambria, serif;
        font-size: 11pt;
        line-height: 1.6;
        color: #111;
        max-width: 800px;
        margin: 0 auto;
        padding: 10px;
      }
      .header { border-bottom: 2px solid #222; padding-bottom: 12px; margin-bottom: 20px; }
      .badge { display: inline-block; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; font-size: 8pt; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; background: #eee; padding: 2px 8px; border-radius: 4px; margin-bottom: 6px; }
      h1 { font-size: 18pt; margin: 0 0 6px 0; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; line-height: 1.25; }
      .meta { font-size: 9pt; color: #555; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin-bottom: 4px; }
      .meta a { color: #0056b3; text-decoration: none; }
      h2 { font-size: 13pt; margin-top: 22px; margin-bottom: 8px; border-bottom: 1px solid #ddd; padding-bottom: 4px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      h3 { font-size: 11.5pt; margin-top: 16px; margin-bottom: 6px; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
      p { margin: 0 0 10px 0; }
      ul, ol { margin: 0 0 12px 0; padding-left: 24px; }
      li { margin-bottom: 4px; }
      .timestamp { font-weight: 600; color: #0056b3; font-family: monospace; font-size: 9.5pt; }
      .fact-section { margin-top: 24px; padding: 12px; background: #f8f9fa; border-left: 3px solid #28a745; border-radius: 4px; }
      .qa-item { margin-top: 14px; padding-bottom: 10px; border-bottom: 1px dashed #ccc; }
      .q-text { font-weight: 600; margin-bottom: 4px; }
      .footer { margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px; font-size: 8pt; color: #888; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; text-align: center; }
    `;
      head.appendChild(style);

      const headerDiv = doc.createElement('div');
      headerDiv.className = 'header';
      const badge = doc.createElement('div');
      badge.className = 'badge';
      badge.textContent = isTranscript ? 'YouTube Transcript' : 'YouTube Video Summary';
      headerDiv.appendChild(badge);

      const h1 = doc.createElement('h1');
      h1.textContent = safeTitle;
      headerDiv.appendChild(h1);

      const meta = doc.createElement('div');
      meta.className = 'meta';
      meta.textContent = `Video ID: ${win?.videoId || ''} · Source: ${win?.source || ''} · Model: ${win?.modelId || 'Default'} · Exported: ${new Date().toLocaleDateString()}`;
      headerDiv.appendChild(meta);

      const safeVideoUrl =
        safeWatchUrl(win?.videoId) ||
        (win?.videoId ? `https://www.youtube.com/watch?v=${encodeURIComponent(String(win.videoId))}` : '');
      if (safeVideoUrl) {
        const link = doc.createElement('div');
        link.className = 'meta';
        const a = doc.createElement('a');
        a.href = safeVideoUrl;
        a.rel = 'noopener noreferrer';
        a.textContent = safeVideoUrl;
        link.appendChild(a);
        headerDiv.appendChild(link);
      }

      body.appendChild(headerDiv);

      const blocks = parseCleanEditorialBlocks(win?.text || '');
      let curList = null;

      for (const block of blocks) {
        if (block.type === 'heading') {
          if (curList) { body.appendChild(curList); curList = null; }
          const h2 = doc.createElement('h2');
          h2.textContent = block.text;
          body.appendChild(h2);
        } else if (block.type === 'subheading') {
          if (curList) { body.appendChild(curList); curList = null; }
          const h3 = doc.createElement('h3');
          h3.textContent = block.text;
          body.appendChild(h3);
        } else if (block.type === 'bullet') {
          if (!curList || curList.tagName !== 'UL') {
            if (curList) body.appendChild(curList);
            curList = doc.createElement('ul');
          }
          const li = doc.createElement('li');
          li.textContent = block.text;
          curList.appendChild(li);
        } else if (block.type === 'numbered') {
          if (!curList || curList.tagName !== 'OL') {
            if (curList) body.appendChild(curList);
            curList = doc.createElement('ol');
          }
          const li = doc.createElement('li');
          li.textContent = block.text;
          curList.appendChild(li);
        } else {
          if (curList) { body.appendChild(curList); curList = null; }
          const p = doc.createElement('p');
          p.textContent = block.text;
          body.appendChild(p);
        }
      }
      if (curList) body.appendChild(curList);

      if (win?.fact && win.fact.text) {
        const factBox = doc.createElement('div');
        factBox.className = 'fact-section';
        const factH = doc.createElement('h2');
        factH.textContent = 'Fact-Check & Verification';
        factBox.appendChild(factH);
        const factBlocks = parseCleanEditorialBlocks(win.fact.text);
        for (const fb of factBlocks) {
          const p = doc.createElement('p');
          p.textContent = fb.text;
          factBox.appendChild(p);
        }
        body.appendChild(factBox);
      }

      if (win?.turns && win.turns.length) {
        const qaH = doc.createElement('h2');
        qaH.textContent = 'Follow-up Questions & Answers';
        body.appendChild(qaH);
        for (const t of win.turns) {
          const qDiv = doc.createElement('div');
          qDiv.className = 'qa-item';
          const qP = doc.createElement('p');
          qP.className = 'q-text';
          qP.textContent = `Q: ${t.q}`;
          qDiv.appendChild(qP);
          const aP = doc.createElement('p');
          aP.textContent = `A: ${t.a}`;
          qDiv.appendChild(aP);
          body.appendChild(qDiv);
        }
      }

      const footer = doc.createElement('div');
      footer.className = 'footer';
      footer.textContent = 'Exported from YouTube Feed Summariser (Gemini)';
      body.appendChild(footer);

      try {
        contentWin.addEventListener?.('afterprint', cleanupPrintIframe, { once: true });
      } catch (_) {}
      try {
        contentWin.focus?.();
      } catch (_) {}

      printTimer = setTimeout(() => {
        printTimer = null;
        if (cleanedUp) return;
        let printSucceeded = false;
        try {
          const activeWin = printIframe.contentWindow || contentWin;
          activeWin.print();
          printSucceeded = true;
        } catch (e) {
          debugWarn('[YTAIS] Print error:', e);
          cleanupPrintIframe();
          return;
        }
        if (printSucceeded && !cleanedUp) {
          fallbackCleanupTimer = setTimeout(cleanupPrintIframe, 60000);
        }
      }, 250);
    } catch (err) {
      debugWarn('[YTAIS] PDF export error:', err);
      cleanupPrintIframe();
    }
  }

  function cleanTextForSpeech(text, opts = {}) {
    if (!text) return '';
    const skipSilence = opts && typeof opts.skipSilence === 'boolean' ? opts.skipSilence : true;
    let clean = text;

    if (skipSilence) {
      // 1. Filter out lines that are purely silence / pause / music / applause markers
      const silenceLineRegex = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(\[(?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\]|\((?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\)|\.{3,}|[-_—]{2,})\s*$/gim;
      clean = clean.replace(silenceLineRegex, '');

      // 2. Filter out standalone silence / pause markers without timestamps
      const standaloneSilenceRegex = /^\s*(\[(?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\]|\((?:silence|pause|music|applause|laughter|no audio|blank|sound|cheering)\)|\.{3,})\s*$/gim;
      clean = clean.replace(standaloneSilenceRegex, '');

      // 3. Remove inline silence / pause tokens
      clean = clean.replace(/\[(?:silence|pause|long pause|music|applause|laughter|no audio|blank)\]/gi, '');
      clean = clean.replace(/\((?:silence|pause|long pause|music|applause|laughter|no audio|blank)\)/gi, '');

      // 4. Collapse extended pause punctuation (e.g. ".....", "---")
      clean = clean.replace(/\.{3,}/g, '. ');
      clean = clean.replace(/[-_—]{2,}/g, ', ');

      // 5. Detect timestamp gaps > 3 seconds between consecutive timestamped transcript lines
      const lines = clean.split('\n');
      const processedLines = [];
      let prevTsSec = -1;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) continue;
        const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(line);
        if (tsMatch) {
          const hrs = tsMatch[1] ? parseInt(tsMatch[1], 10) : 0;
          const mins = parseInt(tsMatch[2], 10);
          const secs = parseInt(tsMatch[3], 10);
          const currentTsSec = hrs * 3600 + mins * 60 + secs;
          const rest = tsMatch[4].trim();

          // If line has no meaningful words (just filler/empty), skip it
          if (!rest || /^(?:\[.*?\]|\(.*?\)|[-_.\s]+)$/.test(rest)) {
            continue;
          }

          prevTsSec = currentTsSec;
          processedLines.push(line);
        } else {
          processedLines.push(line);
        }
      }
      clean = processedLines.join('\n');
    }

    // Strip visual markers
    clean = clean.replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]+\]\]/gi, '');
    // Strip HTML / script tags
    clean = clean.replace(/<[^>]+>/g, '');
    // Convert timestamps like [01:15] or [1:02:30] to spoken phrases
    clean = clean.replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, function (_match, h, m, s) {
      const hrs = h ? parseInt(h, 10) : 0;
      const mins = parseInt(m, 10);
      const secs = parseInt(s, 10);
      const parts = [];
      if (hrs > 0) parts.push(`${hrs} hour${hrs > 1 ? 's' : ''}`);
      if (mins > 0) parts.push(`${mins} minute${mins > 1 ? 's' : ''}`);
      if (secs > 0) parts.push(`${secs} second${secs > 1 ? 's' : ''}`);
      return parts.length ? `at ${parts.join(' ')}` : '';
    });
    // Format LaTeX / scientific symbols (e.g., $100^\circ\text{C}$ -> 100°C)
    clean = formatMathSymbolsInText(clean);
    // Strip markdown formatting symbols
    clean = clean.replace(/#{1,6}\s+/g, '');
    clean = clean.replace(/\*\*([^*]+)\*\*/g, '$1');
    clean = clean.replace(/\*([^*]+)\*/g, '$1');
    clean = clean.replace(/`([^`]+)`/g, '$1');
    clean = clean.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    clean = clean.replace(/https?:\/\/\S+/g, '');
    clean = clean.replace(/^[-*•]\s+/gm, '');
    return clean.replace(/\s+/g, ' ').trim();
  }

  function parseTranscriptCues(transcriptText, opts = { skipSilence: true }) {
    if (!transcriptText) return { cues: [], fullSpokenText: '' };
    const lines = transcriptText.split('\n');
    const cues = [];
    const spokenParts = [];
    let currentOffset = 0;

    for (let i = 0; i < lines.length; i++) {
      const rawLine = lines[i];
      const trimmed = rawLine.trim();
      if (!trimmed) continue;

      const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
      if (!tsMatch) continue;

      const tsStr = trimmed.slice(0, trimmed.indexOf(']') + 1);
      const restText = trimmed.slice(tsStr.length).trim();
      const parts = tsStr.slice(1, -1).split(':').map(Number);
      let sec = 0;
      if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
      else sec = parts[0] * 60 + parts[1];

      const spokenLine = cleanTextForSpeech(trimmed, opts);
      if (!spokenLine) continue;

      const charStart = currentOffset;
      const charEnd = currentOffset + spokenLine.length;
      currentOffset = charEnd + 1;
      spokenParts.push(spokenLine);

      cues.push({
        lineIndex: i,
        rawLine,
        tsStr,
        startSec: sec,
        text: restText,
        spokenText: spokenLine,
        charStart,
        charEnd
      });
    }

    const fullSpokenText = spokenParts.join(' ');
    return { cues, fullSpokenText };
  }

  function findActiveCueByCharIndex(cues, charIndex) {
    if (!cues || cues.length === 0) return null;
    if (charIndex <= 0) return cues[0];

    for (let i = 0; i < cues.length; i++) {
      const cue = cues[i];
      if (charIndex >= cue.charStart && charIndex <= cue.charEnd) {
        return cue;
      }
      if (i < cues.length - 1 && charIndex > cue.charEnd && charIndex < cues[i + 1].charStart) {
        return cue;
      }
    }

    if (charIndex > cues[cues.length - 1].charEnd) {
      return cues[cues.length - 1];
    }
    return cues[0];
  }

  function findActiveCueByTime(cues, currentTimeSec, totalDurationSec) {
    if (!cues || cues.length === 0) return null;
    if (totalDurationSec <= 0 || currentTimeSec <= 0) return cues[0];

    const progress = Math.min(1, Math.max(0, currentTimeSec / totalDurationSec));
    const totalChars = cues[cues.length - 1].charEnd;
    const targetChar = Math.round(progress * totalChars);

    return findActiveCueByCharIndex(cues, targetChar);
  }

  const MAX_FOLLOWUP_DRAFT_CHARS = 8000;

  function resolveFollowUpModelBudgetTokens(modelId = '') {
    const clean = String(modelId || '').replace(/^models\//, '').trim().toLowerCase();
    if (!clean) return 12000;
    if (clean.includes('ask')) return 8000;
    if (clean.includes('3.5-flash-lite') || clean.includes('3.1-flash-lite')) return 10000;
    if (clean.includes('3.8-flash') || clean.includes('3-flash') || clean.includes('3.8-live')) return 16000;
    if (clean.includes('gemma')) return 10000;
    return 12000;
  }

  function estimateFollowUpPromptTokens(text = '') {
    if (typeof text !== 'string') return 0;
    const trimmed = text.trim();
    if (!trimmed) return 0;
    const cjkMatches = trimmed.match(/[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/g);
    const cjkCount = cjkMatches ? cjkMatches.length : 0;
    const nonCjkLen = Math.max(0, trimmed.length - cjkCount);
    return Math.max(1, cjkCount + Math.ceil(nonCjkLen / 4));
  }

  function computeFollowUpUsageMetrics(opts = {}) {
    const modelId = String(opts?.modelId || '').trim() || 'gemini-3.8-flash';
    const draftRaw = typeof opts?.draftText === 'string' ? opts.draftText : '';
    const draftChars = draftRaw.length;
    const maxDraftChars = MAX_FOLLOWUP_DRAFT_CHARS;
    const draftPct = Math.min(100, Math.round((draftChars / maxDraftChars) * 100));
    const draftOverLimit = draftChars > maxDraftChars;
    const draftTokens = estimateFollowUpPromptTokens(draftRaw);

    const summaryCap = modelId.toLowerCase().includes('ask') ? 5000 : 8000;
    const summarySlice =
      typeof opts?.summaryText === 'string' ? opts.summaryText.trim().slice(0, summaryCap) : '';
    const contextTokens = estimateFollowUpPromptTokens(summarySlice);

    const historyLimit =
      typeof opts?.historyLimit === 'number' && opts.historyLimit > 0 ? Math.floor(opts.historyLimit) : 6;
    const rawTurns = Array.isArray(opts?.turns) ? opts.turns.slice(-historyLimit) : [];
    let historyTokens = 0;
    for (const t of rawTurns) {
      if (!t) continue;
      historyTokens += estimateFollowUpPromptTokens(String(t.q || ''));
      historyTokens += estimateFollowUpPromptTokens(String(t.a || ''));
    }

    const totalPromptTokens = draftTokens + contextTokens + historyTokens;
    const budgetTokens = resolveFollowUpModelBudgetTokens(modelId);
    const budgetPct = Math.min(100, Math.round((totalPromptTokens / budgetTokens) * 100));
    const level =
      draftOverLimit || budgetPct >= 90
        ? 'critical'
        : draftPct >= 80 || budgetPct >= 65
        ? 'elevated'
        : 'normal';
    const statusLabel = draftOverLimit
      ? 'Over limit'
      : level === 'critical'
      ? 'Near limit'
      : level === 'elevated'
      ? 'High'
      : 'Ready';

    return {
      modelId,
      draftChars,
      maxDraftChars,
      draftPct,
      draftOverLimit,
      draftTokens,
      contextTokens,
      historyTokens,
      totalPromptTokens,
      budgetTokens,
      budgetPct,
      level,
      statusLabel
    };
  }

