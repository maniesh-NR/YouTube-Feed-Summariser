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

  function downloadStarredTurnsMarkdown(win) {
    const content = formatStarredFollowUpTurnsMarkdown(win.turns, win.title || win.videoId || '');
    const safeTitle = (win.title || win.videoId || 'video')
      .replace(/[/\\?%*:|"<>]/g, '-')
      .slice(0, 50)
      .trim();
    const filename = `${safeTitle}-starred-turns.md`;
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
    if (win && typeof win.showTtsFeedback === 'function') {
      win.showTtsFeedback(`Exported ${filename}`);
    }
  }

  function downloadStarredTurnsJson(win) {
    const payload = buildStarredFollowUpTurnsJson(win.turns, win.title || win.videoId || '');
    const content = JSON.stringify(payload, null, 2);
    const safeTitle =
      (win.title || win.videoId || 'video')
        .replace(/[/\\?%*:|"<>]/g, '-')
        .slice(0, 50)
        .trim() || 'video';
    const filename = `${safeTitle}-starred-turns.json`;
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
    if (win && typeof win.showTtsFeedback === 'function') {
      win.showTtsFeedback(`Exported ${filename}`);
    }
    return payload;
  }
