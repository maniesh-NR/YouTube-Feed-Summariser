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

  function iconImport(size = 16) {
    return hSvg(
      'svg',
      { viewBox: '0 0 24 24', width: size, height: size, fill: 'currentColor' },
      hSvg('path', {
        d: 'M9 16h6v-6h4l-7-7-7 7h4v6zm-4 2h14v2H5v-2z'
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

  function iconBranch(size = 12) {
    return hSvg(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      },
      hSvg('line', { x1: '6', y1: '3', x2: '6', y2: '15' }),
      hSvg('circle', { cx: '18', cy: '6', r: '3' }),
      hSvg('circle', { cx: '6', cy: '18', r: '3' }),
      hSvg('path', { d: 'M18 9a9 9 0 0 1-9 9' })
    );
  }

  function iconStar(size = 12, filled = false) {
    return hSvg(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: filled ? 'currentColor' : 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      },
      hSvg('polygon', {
        points: '12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2'
      })
    );
  }

  function iconPin(size = 13, filled = false) {
    return hSvg(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: filled ? 'currentColor' : 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      },
      hSvg('path', { d: 'M12 17v5' }),
      hSvg('path', { d: 'M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z' })
    );
  }

  function iconTrash(size = 13) {
    return hSvg(
      'svg',
      {
        viewBox: '0 0 24 24',
        width: size,
        height: size,
        fill: 'none',
        stroke: 'currentColor',
        'stroke-width': '2',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round'
      },
      hSvg('polyline', { points: '3 6 5 6 21 6' }),
      hSvg('path', { d: 'M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' })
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
