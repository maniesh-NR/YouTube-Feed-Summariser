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

  function resolveActiveChapterIndex(chapters, currentSec) {
    if (!Array.isArray(chapters) || chapters.length === 0) return -1;
    if (currentSec === null || currentSec === undefined) return -1;
    const numSec = Number(currentSec);
    if (!Number.isFinite(numSec) || numSec < 0) return -1;
    const sec = Math.floor(numSec);
    if (sec < chapters[0].startSec) return -1;

    let activeIdx = -1;
    for (let i = 0; i < chapters.length; i++) {
      const ch = chapters[i];
      if (sec >= ch.startSec) {
        activeIdx = i;
        if (ch.endSec !== null && ch.endSec !== undefined && sec < ch.endSec) {
          return i;
        }
      } else {
        break;
      }
    }
    return activeIdx;
  }

  function stepChapterIndex(chapters, currentIdx, delta) {
    if (!Array.isArray(chapters) || chapters.length === 0) return -1;
    const total = chapters.length;
    const step = Number.isFinite(Number(delta)) ? Math.trunc(Number(delta)) : 0;
    const hasValidCurrent =
      currentIdx !== null &&
      currentIdx !== undefined &&
      Number.isFinite(Number(currentIdx)) &&
      Math.trunc(Number(currentIdx)) >= 0 &&
      Math.trunc(Number(currentIdx)) < total;

    if (step === 0) {
      return hasValidCurrent ? Math.trunc(Number(currentIdx)) : 0;
    }
    if (!hasValidCurrent) {
      return step > 0 ? 0 : total - 1;
    }
    const base = Math.trunc(Number(currentIdx));
    return (((base + step) % total) + total) % total;
  }

  function computeChapterScrubberSegments(chapters, totalDurationSec = 0, currentSec = null) {
    if (!Array.isArray(chapters) || chapters.length === 0) {
      return {
        totalDurationSec: 0,
        activeIndex: -1,
        progressPct: 0,
        segments: []
      };
    }

    const lastCh = chapters[chapters.length - 1];
    const fallbackEnd =
      lastCh.endSec !== null &&
      lastCh.endSec !== undefined &&
      Number.isFinite(lastCh.endSec) &&
      lastCh.endSec > lastCh.startSec
        ? lastCh.endSec
        : lastCh.startSec + 60;
    const effectiveTotal = Math.max(
      1,
      Math.floor(Math.max(Number(totalDurationSec) || 0, fallbackEnd))
    );

    const activeIndex = resolveActiveChapterIndex(chapters, currentSec);
    const numCur = currentSec !== null && currentSec !== undefined ? Number(currentSec) : NaN;
    const progressPct =
      Number.isFinite(numCur) && numCur >= 0
        ? Math.round((Math.min(effectiveTotal, Math.max(0, numCur)) / effectiveTotal) * 1000) / 10
        : 0;

    const segments = chapters.map((ch, idx) => {
      const nextStart = idx + 1 < chapters.length ? chapters[idx + 1].startSec : effectiveTotal;
      const segStart = Math.max(0, Math.min(effectiveTotal, Math.floor(ch.startSec)));
      const rawEnd =
        ch.endSec !== null && ch.endSec !== undefined && Number.isFinite(ch.endSec)
          ? Math.min(effectiveTotal, Math.floor(ch.endSec))
          : nextStart;
      const segEnd = Math.max(segStart + 1, Math.min(effectiveTotal, rawEnd));
      const durationSec = Math.max(0, segEnd - segStart);
      const tsStr = ch.tsStr || `[${formatSecondsToTimestamp(segStart)}]`;
      const cleanTs = tsStr.replace(/[\[\]]/g, '');
      return {
        index: idx,
        title: ch.title,
        tsStr,
        cleanTs,
        startSec: segStart,
        endSec: segEnd,
        durationSec,
        durationLabel: formatSecondsToTimestamp(durationSec),
        startPct: Math.round((segStart / effectiveTotal) * 1000) / 10,
        widthPct: Math.round(((segEnd - segStart) / effectiveTotal) * 1000) / 10,
        isActive: activeIndex === idx,
        isPast: activeIndex > idx
      };
    });

    return {
      totalDurationSec: effectiveTotal,
      activeIndex,
      progressPct,
      segments
    };
  }

  function normalizeChapterJumpLabel(raw) {
    return String(raw || '')
      .toLowerCase()
      .replace(/\[(?:\d{1,2}:)?\d{1,2}:\d{2}\]/g, ' ')
      .replace(/[^a-z0-9\u00c0-\u024f]+/g, ' ')
      .trim();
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
