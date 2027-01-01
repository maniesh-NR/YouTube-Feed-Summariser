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

