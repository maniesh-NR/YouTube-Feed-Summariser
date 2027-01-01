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
