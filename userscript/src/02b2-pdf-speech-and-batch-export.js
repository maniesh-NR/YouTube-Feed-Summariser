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

  function findFollowUpThreadMatches(turns, rawQuery = '') {
    const query = String(rawQuery || '').trim();
    if (!query || !Array.isArray(turns) || turns.length === 0) {
      return { query, totalMatches: 0, matches: [] };
    }
    const qLower = query.toLowerCase();
    const qLen = qLower.length;
    const matches = [];

    const scanField = (text, turnIndex, field) => {
      const lower = String(text || '').toLowerCase();
      let cursor = 0;
      while (cursor < lower.length) {
        const idx = lower.indexOf(qLower, cursor);
        if (idx === -1) break;
        matches.push({ turnIndex, field, globalIndex: matches.length });
        cursor = idx + qLen;
      }
    };

    for (let i = 0; i < turns.length; i++) {
      const raw = turns[i];
      if (!raw) continue;
      const norm = normalizeFollowUpTurn(raw);
      const active = norm.versions[norm.activeVersionIndex];
      scanField(active?.question || norm.q || '', i, 'question');
      scanField(active?.answer || norm.a || '', i, 'answer');
    }

    return { query, totalMatches: matches.length, matches };
  }

  function stepFollowUpMatchIndex(currentIndex, totalMatches, delta) {
    if (!Number.isFinite(totalMatches) || totalMatches <= 0) return -1;
    const total = Math.floor(totalMatches);
    const step = Number.isFinite(delta) ? Math.trunc(delta) : 0;
    const base =
      Number.isFinite(currentIndex) && currentIndex >= 0 && currentIndex < total
        ? Math.floor(currentIndex)
        : step < 0
        ? 0
        : -1;
    return (((base + step) % total) + total) % total;
  }

  function resolveFollowUpSearchSummary(activeIndex, totalMatches, rawQuery = '') {
    const query = String(rawQuery || '').trim();
    if (!query) return '';
    if (!Number.isFinite(totalMatches) || totalMatches <= 0) return 'No matches';
    const total = Math.floor(totalMatches);
    const clamped = Math.max(0, Math.min(total - 1, Math.floor(activeIndex)));
    return `${clamped + 1} of ${total}`;
  }

  function resolveBatchItemBody(item) {
    const mode = item?.mode === 'transcript' ? 'transcript' : 'summary';
    const raw =
      mode === 'transcript'
        ? item?.transcript ?? item?.text ?? item?.summary ?? ''
        : item?.summary ?? item?.text ?? item?.transcript ?? '';
    return formatMathSymbolsInText(String(raw || ''))
      .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, '')
      .trim();
  }

  function formatBatchSummaryExportMarkdown(items, options = {}) {
    const list = Array.isArray(items) ? items : [];
    const exportedAt = options.exportedAt || new Date().toISOString();
    const scopeLabel = options.scopeLabel || 'Saved Summaries';
    const filterQuery = typeof options.filterQuery === 'string' ? options.filterQuery.trim() : '';

    const lines = [
      '---',
      'batch_export: true',
      'generator: "YouTube Feed Summariser (Gemini)"',
      'version: "2.13.0"',
      `scope: ${JSON.stringify(scopeLabel)}`,
      `item_count: ${list.length}`,
      ...(filterQuery ? [`filter_query: ${JSON.stringify(filterQuery)}`] : []),
      `exported_at: ${JSON.stringify(exportedAt)}`,
      'tags:',
      '  - youtube-summary',
      '  - batch-export',
      '---',
      '',
      `# Batch Summary Export — ${scopeLabel} (${list.length})`,
      ''
    ];

    if (filterQuery) {
      lines.push(`> **Filter:** \`${filterQuery}\``, '');
    }

    if (list.length === 0) {
      lines.push('_No summaries matched this export._', '');
      lines.push('---', `*Exported by YouTube Feed Summariser (Gemini) on ${exportedAt}*`, '');
      return lines.join('\n');
    }

    lines.push('## Table of Contents', '');
    list.forEach((item, idx) => {
      const title = item.title || item.videoId || `Video ${idx + 1}`;
      const channel = item.channel || 'YouTube Creator';
      const mode = item.mode || 'summary';
      const model = item.model || 'gemini-3.8-flash';
      lines.push(`${idx + 1}. **${title}** — ${channel} · ${mode} · \`${model}\``);
    });
    lines.push('');

    list.forEach((item, idx) => {
      const videoId = item.videoId || `unknown_${idx + 1}`;
      const title = item.title || videoId;
      const channel = item.channel || 'YouTube Creator';
      const mode = item.mode || 'summary';
      const processingMode = item.processingMode || 'fast';
      const persona = item.persona || 'executive';
      const model = item.model || 'gemini-3.8-flash';
      const watchHref = safeWatchUrl(videoId) || '';
      const savedAt =
        typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)
          ? new Date(item.timestamp).toISOString()
          : '';

      lines.push('---', '');
      lines.push(`## ${idx + 1}. ${title}`, '');
      const metaParts = [
        `**Channel:** ${channel}`,
        watchHref ? `**Source:** [Watch on YouTube](${watchHref})` : '**Source:** YouTube',
        `**Mode:** ${mode}`,
        `**Processing:** ${processingMode}`,
        `**Persona:** ${persona}`,
        `**Model:** \`${model}\``
      ];
      if (item.duration) metaParts.push(`**Duration:** ${item.duration}`);
      if (savedAt) metaParts.push(`**Saved:** ${savedAt}`);
      lines.push(`> ${metaParts.join(' | ')}`, '');

      const cleanBody = linkifyTimestampsForObsidian(resolveBatchItemBody(item), videoId);
      if (cleanBody) {
        lines.push(cleanBody, '');
      }

      if (item.factCheck && item.factCheck.trim()) {
        lines.push('### Fact-Check & Verification', '');
        lines.push(linkifyTimestampsForObsidian(formatMathSymbolsInText(item.factCheck.trim()), videoId), '');
      }

      if (Array.isArray(item.followUpQuestions) && item.followUpQuestions.length > 0) {
        lines.push('### Follow-Up Q&A', '');
        item.followUpQuestions.forEach((turn, tIdx) => {
          lines.push(`#### Q${tIdx + 1}: ${formatMathSymbolsInText(turn.question)}`, '');
          if (turn.model) {
            lines.push(`*Model:* \`${turn.model}\``, '');
          }
          lines.push(linkifyTimestampsForObsidian(formatMathSymbolsInText(turn.answer), videoId), '');
          if (Array.isArray(turn.sources) && turn.sources.length > 0) {
            for (const s of turn.sources) {
              const label = (s.title || s.uri || 'Source').replace(/[\[\]]/g, '');
              const safeHref = safeExternalUrl(s.uri);
              lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
            }
            lines.push('');
          }
        });
      }

      if (Array.isArray(item.citations) && item.citations.length > 0) {
        lines.push('### Sources & Citations', '');
        for (const c of item.citations) {
          const label = (c.title || c.uri || 'Citation').replace(/[\[\]]/g, '');
          const safeHref = safeExternalUrl(c.uri);
          lines.push(safeHref ? `- [${label}](${safeHref})` : `- ${label}`);
        }
        lines.push('');
      }
    });

    lines.push('---', `*Exported by YouTube Feed Summariser (Gemini) on ${exportedAt}*`, '');
    return lines.join('\n');
  }

  function formatBatchSummaryExportJson(items, options = {}) {
    const list = Array.isArray(items) ? items : [];
    const exportedAt = options.exportedAt || new Date().toISOString();
    const scopeLabel = options.scopeLabel || 'Saved Summaries';
    const filterQuery = typeof options.filterQuery === 'string' ? options.filterQuery.trim() : '';

    const payload = {
      format: 'youtube-feed-summariser-batch',
      generator: 'YouTube Feed Summariser (Gemini)',
      version: '2.13.0',
      exportedAt,
      scope: scopeLabel,
      ...(filterQuery ? { filterQuery } : {}),
      count: list.length,
      items: list.map((item) => {
        const videoUrl = safeWatchUrl(item.videoId) || '';
        const cleanBody = resolveBatchItemBody(item);
        const safeCitations = Array.isArray(item.citations)
          ? item.citations
              .map((c) => {
                const safeUri = safeExternalUrl(c?.uri);
                return safeUri ? { uri: safeUri, title: c?.title || safeUri } : null;
              })
              .filter(Boolean)
          : [];
        const safeTurns = Array.isArray(item.followUpQuestions)
          ? item.followUpQuestions.map((t) => ({
              question: formatMathSymbolsInText(t.question || ''),
              answer: formatMathSymbolsInText(t.answer || ''),
              ...(t.model ? { model: t.model } : {}),
              sources: Array.isArray(t.sources)
                ? t.sources
                    .map((s) => {
                      const safeUri = safeExternalUrl(s?.uri);
                      return safeUri ? { uri: safeUri, title: s?.title || safeUri } : null;
                    })
                    .filter(Boolean)
                : []
            }))
          : [];

        return {
          videoId: item.videoId,
          videoUrl,
          title: item.title || item.videoId || 'Untitled Video',
          channel: item.channel || 'YouTube Creator',
          duration: item.duration || '',
          mode: item.mode || 'summary',
          source: item.source || 'video',
          processingMode: item.processingMode || 'fast',
          persona: item.persona || 'executive',
          model: item.model || 'gemini-3.8-flash',
          savedAt:
            typeof item.timestamp === 'number' && Number.isFinite(item.timestamp)
              ? new Date(item.timestamp).toISOString()
              : null,
          text: cleanBody,
          factCheck: item.factCheck || null,
          citations: safeCitations,
          followUpQuestions: safeTurns
        };
      })
    };

    return JSON.stringify(payload, null, 2);
  }

  function historyItemsToBatchInputs(items) {
    const list = Array.isArray(items) ? items : [];
    return list.map((item) => {
      const vid = item.videoId || item.id || '';
      const rawTurns =
        Array.isArray(item.turns) && item.turns.length > 0
          ? item.turns
          : typeof readFollowUpChatHistory === 'function' && vid
          ? readFollowUpChatHistory(vid)
          : [];
      const followUpQuestions = rawTurns.map((t) => {
        const activeVer = typeof getActiveFollowUpVersion === 'function' ? getActiveFollowUpVersion(t) : t;
        return {
          question: formatMathSymbolsInText(String(activeVer?.question || t?.q || '')),
          answer: formatMathSymbolsInText(String(activeVer?.answer || t?.a || '')),
          model: activeVer?.model || t?.model,
          sources: Array.isArray(t?.sources) ? t.sources : []
        };
      });
      const factText =
        typeof item.factCheck === 'string'
          ? item.factCheck
          : item.fact && typeof item.fact === 'object' && typeof item.fact.text === 'string'
          ? item.fact.text
          : null;
      return {
        videoId: vid,
        title: item.title || vid,
        channel: item.channel || 'YouTube Creator',
        duration: item.duration || '',
        mode: item.mode || 'summary',
        source: item.source || 'video',
        processingMode: item.processingMode || 'fast',
        persona: item.persona || 'executive',
        model: item.model || CONFIG.defaultModel,
        summary: item.summary || item.text || '',
        transcript: item.transcript || item.text || '',
        text: item.text || item.summary || '',
        factCheck: factText,
        citations: Array.isArray(item.citations)
          ? item.citations
          : [{ uri: safeWatchUrl(vid) || 'https://www.youtube.com/', title: `${item.title || vid} [YouTube]` }],
        followUpQuestions,
        timestamp: typeof item.ts === 'number' ? item.ts : item.timestamp
      };
    });
  }

  function triggerBlobTextDownload(content, filename, mimeType) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined' || typeof URL?.createObjectURL !== 'function') {
      return false;
    }
    const blob = new Blob([content], { type: mimeType });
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
    return true;
  }

  async function exportHistoryBatch(format, items, filterQuery = '', selectionMode = 'all_filtered') {
    const list = Array.isArray(items) ? items : [];
    if (list.length === 0) {
      return { ok: false, count: 0, format, mode: selectionMode };
    }
    const inputs = historyItemsToBatchInputs(list);
    const cleanFilter = String(filterQuery || '').trim();
    const scopeLabel =
      selectionMode === 'selected'
        ? `Selected History (${list.length})`
        : cleanFilter
        ? `Filtered History (${list.length})`
        : `Saved History (${list.length})`;
    const batchOpts = {
      filterQuery: cleanFilter || undefined,
      scopeLabel
    };

    if (format === 'json') {
      const jsonStr = formatBatchSummaryExportJson(inputs, batchOpts);
      const filename = `youtube-summaries-batch-${list.length}.json`;
      triggerBlobTextDownload(jsonStr, filename, 'application/json;charset=utf-8');
      announceLive(`Exported ${list.length} summaries as JSON`);
      return { ok: true, count: list.length, format, mode: selectionMode, filename, content: jsonStr };
    }

    const mdStr = formatBatchSummaryExportMarkdown(inputs, batchOpts);
    if (format === 'md') {
      const filename = `youtube-summaries-batch-${list.length}.md`;
      triggerBlobTextDownload(mdStr, filename, 'text/markdown;charset=utf-8');
      announceLive(`Exported ${list.length} summaries as Markdown`);
      return { ok: true, count: list.length, format, mode: selectionMode, filename, content: mdStr };
    }

    const copied = await copyTextSafely(mdStr);
    announceLive(
      copied
        ? `Copied ${list.length} summaries Markdown bundle to clipboard`
        : 'Clipboard write blocked; use Export (.md)'
    );
    return { ok: Boolean(copied), count: list.length, format: 'copy_md', mode: selectionMode, content: mdStr };
  }
