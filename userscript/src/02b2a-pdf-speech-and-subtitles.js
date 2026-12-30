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

  function formatSrtTimestamp(seconds) {
    const safeMs = Math.max(0, Math.round((Number.isFinite(seconds) ? seconds : 0) * 1000));
    const hrs = Math.floor(safeMs / 3600000);
    const mins = Math.floor((safeMs % 3600000) / 60000);
    const secs = Math.floor((safeMs % 60000) / 1000);
    const ms = safeMs % 1000;
    return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
  }

  function formatVttTimestamp(seconds) {
    return formatSrtTimestamp(seconds).replace(',', '.');
  }

  function parseSubtitleCuesFromTranscript(transcriptText, options = {}) {
    const raw = String(transcriptText || '');
    if (!raw.trim()) return [];
    const defaultDur = Math.max(1, Number(options.defaultCueDurationSec) || 5);
    const lines = raw.split('\n');
    const parsed = [];

    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(trimmed);
      if (!tsMatch) continue;
      const tsStr = trimmed.slice(1, trimmed.indexOf(']'));
      const text = trimmed.slice(trimmed.indexOf(']') + 1).trim();
      if (!text) continue;
      const parts = tsStr.split(':').map(Number);
      const startSec = parts.length === 3 ? parts[0] * 3600 + parts[1] * 60 + parts[2] : parts[0] * 60 + parts[1];
      parsed.push({ startSec, text });
    }

    return parsed.map((cue, idx) => {
      const next = parsed[idx + 1];
      const endSec = next && next.startSec > cue.startSec ? next.startSec : cue.startSec + defaultDur;
      return {
        index: idx + 1,
        startSec: cue.startSec,
        endSec,
        text: cue.text
      };
    });
  }

  function formatTranscriptAsSrt(transcriptText, options = {}) {
    const cues = parseSubtitleCuesFromTranscript(transcriptText, options);
    if (cues.length === 0) return '';
    return cues
      .map(
        (cue) =>
          `${cue.index}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(cue.endSec)}\n${cue.text}`
      )
      .join('\n\n');
  }

  function formatTranscriptAsVtt(transcriptText, options = {}) {
    const cues = parseSubtitleCuesFromTranscript(transcriptText, options);
    if (cues.length === 0) return '';
    const body = cues
      .map((cue) => `${formatVttTimestamp(cue.startSec)} --> ${formatVttTimestamp(cue.endSec)}\n${cue.text}`)
      .join('\n\n');
    return `WEBVTT\n\n${body}`;
  }

  function computeTranscriptStats(transcriptText, wordsPerMinute = 200) {
    const wpm = Number.isFinite(wordsPerMinute) && wordsPerMinute > 0 ? wordsPerMinute : 200;
    const raw = String(transcriptText || '');
    if (!raw.trim()) {
      return { wordCount: 0, readingMinutes: 0, label: '0 words' };
    }
    const bodyLines = [];
    for (const rawLine of raw.split(/\r?\n/)) {
      const t = rawLine.trim();
      if (!t || t.startsWith('#')) continue;
      const stripped = t.replace(/^\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]\s*/, '').trim();
      if (stripped) bodyLines.push(stripped);
    }
    const joined = bodyLines.join(' ').trim();
    const wordCount = joined ? joined.split(/\s+/).filter(Boolean).length : 0;
    if (wordCount === 0) {
      return { wordCount: 0, readingMinutes: 0, label: '0 words' };
    }
    const readingMinutes = Math.max(1, Math.round(wordCount / wpm));
    const formattedWords = wordCount.toLocaleString('en-US');
    const wordNoun = wordCount === 1 ? 'word' : 'words';
    const timePart = wordCount < wpm ? '<1 min read' : `${readingMinutes} min read`;
    return {
      wordCount,
      readingMinutes,
      label: `${formattedWords} ${wordNoun} · ${timePart}`
    };
  }
