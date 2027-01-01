  function buildReadabilitySectionCopyText(blocks, headingIndex) {
    if (!Array.isArray(blocks) || headingIndex < 0 || headingIndex >= blocks.length) return '';
    const heading = blocks[headingIndex];
    if (!heading || heading.type !== 'heading') return '';
    const chunks = [{ kind: 'block', text: `## ${String(heading.text || '').trim()}` }];
    for (let i = headingIndex + 1; i < blocks.length; i++) {
      const b = blocks[i];
      if (!b) continue;
      if (b.type === 'heading') break;
      const rawText = String(b.text || '').trim();
      if (b.type === 'subheading') {
        chunks.push({ kind: 'block', text: `### ${rawText}` });
      } else if (b.type === 'bullet') {
        chunks.push({ kind: 'list', text: `- ${rawText}` });
      } else if (b.type === 'numbered') {
        chunks.push({ kind: 'list', text: `${b.number || 1}. ${rawText}` });
      } else if (b.type === 'transcript_line' || b.type === 'tx') {
        const ts = String(b.ts || '').trim();
        chunks.push({ kind: 'list', text: ts ? `${ts} ${rawText}`.trim() : rawText });
      } else if (b.type === 'frame') {
        chunks.push({ kind: 'block', text: `[Frame ${String(b.ts || '00:00').trim()}] ${rawText}` });
      } else if (b.type === 'img' || b.type === 'image') {
        chunks.push({ kind: 'block', text: `[Visual] ${rawText}` });
      } else if (rawText) {
        chunks.push({ kind: 'block', text: rawText });
      }
    }
    let out = '';
    for (let i = 0; i < chunks.length; i++) {
      const cur = chunks[i];
      if (!cur.text) continue;
      out = i === 0 ? cur.text : out + (cur.kind === 'list' && chunks[i - 1].kind === 'list' ? '\n' : '\n\n') + cur.text;
    }
    return out.trim();
  }

  function extractReadabilitySections(blocks) {
    if (!Array.isArray(blocks) || blocks.length === 0) return [];
    const sections = [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (!b || b.type !== 'heading') continue;
      const label = String(b.text || '').trim();
      if (!label) continue;
      sections.push({ index: i, text: label, id: `yt-rd-sec-${i}` });
    }
    return sections;
  }

  function computeReadabilityScrollProgress(metrics) {
    const scrollHeight = Number(metrics?.scrollHeight) || 0;
    const clientHeight = Number(metrics?.clientHeight) || 0;
    const scrollTop = Math.max(0, Number(metrics?.scrollTop) || 0);
    if (scrollHeight <= 0 || clientHeight <= 0) return 0;
    const maxScroll = scrollHeight - clientHeight;
    if (maxScroll <= 1) return 100;
    return Math.max(0, Math.min(100, Math.round((scrollTop / maxScroll) * 100)));
  }

  function buildFilteredTranscriptCopyText(rawText, query = '', options = {}) {
    const activeText = formatMathSymbolsInText(String(rawText || ''));
    const filterOnly = Boolean(options?.filterOnly);
    const hidePromos = Boolean(options?.hidePromos);
    const q = String(query || '').trim();
    const qLower = q.toLowerCase();
    const kept = [];
    for (const rawLine of activeText.split('\n')) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      const isHeading = trimmed.startsWith('#');
      if (hidePromos && !isHeading && isSponsorOrPromoLine(trimmed)) continue;
      if (qLower && (filterOnly || !isHeading)) {
        const matched = typeof splitTextByHighlightTokens === 'function'
          ? splitTextByHighlightTokens(trimmed, q).some((seg) => seg.match)
          : trimmed.toLowerCase().includes(qLower);
        if (!matched) continue;
      } else if (!qLower && isHeading) {
        kept.push(trimmed);
        continue;
      }
      if (!qLower || !isHeading || filterOnly) {
        kept.push(trimmed);
      }
    }
    return { text: kept.join('\n'), lineCount: kept.length };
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
