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
