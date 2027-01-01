  function parseStoryboardSpecString(specStr) {
    const raw = String(specStr || '').trim();
    if (!raw || !raw.includes('|')) return null;
    const unescaped = raw
      .replace(/\\u0026/g, '&')
      .replace(/\\\//g, '/');
    const parts = unescaped.split('|');
    const baseUrl = (parts[0] || '').trim();
    if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) return null;

    const levels = [];
    for (let i = 1; i < parts.length; i++) {
      const fields = parts[i].split('#');
      if (fields.length < 7) continue;
      const w = parseInt(fields[0], 10);
      const h = parseInt(fields[1], 10);
      const count = parseInt(fields[2], 10);
      const cols = parseInt(fields[3], 10);
      const rows = parseInt(fields[4], 10);
      const intervalMs = parseInt(fields[5], 10);
      const name = fields[6] || '';
      const sigh = fields[7] || '';
      if (
        !Number.isFinite(w) || w <= 0 ||
        !Number.isFinite(h) || h <= 0 ||
        !Number.isFinite(cols) || cols <= 0 ||
        !Number.isFinite(rows) || rows <= 0 ||
        !Number.isFinite(intervalMs) || intervalMs <= 0
      ) {
        continue;
      }
      levels.push({
        levelIdx: i - 1,
        w,
        h,
        count: Number.isFinite(count) && count > 0 ? count : cols * rows,
        cols,
        rows,
        intervalMs,
        name,
        sigh
      });
    }
    if (!levels.length) return null;
    const best = levels[levels.length - 1];
    return { baseUrl, level: best };
  }

  function computeStoryboardFrameInfo(config, seconds) {
    const { baseUrl, level } = config;
    const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    const rawIdx = Math.floor((safeSec * 1000) / Math.max(1, level.intervalMs));
    const maxIdx = level.count > 0 ? level.count - 1 : rawIdx;
    const idx = Math.max(0, Math.min(maxIdx, rawIdx));
    const cols = Math.max(1, level.cols || 1);
    const rows = Math.max(1, level.rows || 1);
    const perSheet = cols * rows;
    const sheetIdx = Math.floor(idx / perSheet);
    const inSheetIdx = idx % perSheet;
    const col = inSheetIdx % cols;
    const row = Math.floor(inSheetIdx / cols);

    const name = (level.name || 'M$M').replace('$M', String(sheetIdx));
    let url = baseUrl.replace('$L', String(level.levelIdx)).replace('$N', name);
    if (level.sigh && !/[?&]sigh=/.test(url)) {
      url += (url.includes('?') ? '&' : '?') + `sigh=${encodeURIComponent(level.sigh)}`;
    }

    const pctX = cols > 1 ? Math.round((col / (cols - 1)) * 10000) / 100 : 0;
    const pctY = rows > 1 ? Math.round((row / (rows - 1)) * 10000) / 100 : 0;

    return {
      url,
      x: col * level.w,
      y: row * level.h,
      w: level.w,
      h: level.h,
      col,
      row,
      cols,
      rows,
      bgSize: `${cols * 100}% ${rows * 100}%`,
      bgPosX: `${pctX}%`,
      bgPosY: `${pctY}%`
    };
  }

  function getVideoThumbnailFallbackUrl(videoId, seconds = 0, durationSeconds = 0) {
    const validId = sanitizeYouTubeVideoId(videoId);
    if (!validId) return '';
    const cleanId = encodeURIComponent(validId);
    const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
    let slot = 2;
    if (durationSeconds > 0) {
      const ratio = safeSec / durationSeconds;
      slot = ratio < 0.34 ? 1 : ratio < 0.68 ? 2 : 3;
    } else if (safeSec > 0) {
      slot = (Math.floor(safeSec / 45) % 3) + 1;
    }
    return `https://i.ytimg.com/vi/${cleanId}/hq${slot}.jpg`;
  }

  function parseVisualMarkerToken(rawToken) {
    const clean = String(rawToken || '').trim();
    if (!clean) return null;

    const frameMatch = /^\[\[FRAME\s+\[?((?:(\d{1,2}):)?(\d{1,2}):(\d{2}))\]?(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(clean);
    if (frameMatch) {
      const tsStr = frameMatch[1].trim();
      const caption = (frameMatch[5] || `Video frame at ${tsStr}`).trim();
      return {
        kind: 'frame',
        tsStr,
        seconds: parseTimestampToSeconds(tsStr),
        caption
      };
    }

    const imgMatch = /^\[\[IMG\s+([^|\]]+)(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(clean);
    if (imgMatch) {
      const terms = imgMatch[1].trim();
      const caption = (imgMatch[2] || terms).trim();
      return { kind: 'img', terms, caption };
    }

    const aiImageMatch = /^\[\[IMAGE\s+(\d+)(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(clean);
    if (aiImageMatch) {
      const index = parseInt(aiImageMatch[1], 10);
      const caption = (aiImageMatch[2] || `Illustration ${index}`).trim();
      return { kind: 'image', index, caption };
    }

    const genMatch = /^\[\[GEN\s+([^|\]]+)(?:\s*\|\s*([^\]]*))?\]\]$/i.exec(clean);
    if (genMatch) {
      const prompt = genMatch[1].trim();
      const caption = (genMatch[2] || prompt).trim();
      return { kind: 'gen', prompt, caption };
    }

    return null;
  }

  function parseVisualMarkerFromLine(rawLine) {
    const normalized = String(rawLine || '')
      .trim()
      .replace(/^(?:[-*•]\s+|\d+\.\s+)/, '')
      .replace(/^\*\*|\*\*$/g, '')
      .replace(/[.。]+$/, '')
      .trim();
    return parseVisualMarkerToken(normalized);
  }

  function tokenizeSummaryTextWithVisuals(text) {
    const src = String(text || '');
    if (!src.trim()) return [];
    const lines = src.split('\n');
    const segments = [];
    let mdBuffer = [];

    const flushMd = () => {
      const joined = mdBuffer.join('\n').trim();
      if (joined) segments.push({ kind: 'markdown', text: joined });
      mdBuffer = [];
    };

    const inlineRegex = /\[\[(?:FRAME|IMG|IMAGE|GEN)\s+[^\]]+\]\]/gi;

    for (const rawLine of lines) {
      const standalone = parseVisualMarkerFromLine(rawLine);
      if (standalone) {
        flushMd();
        segments.push(standalone);
        continue;
      }

      inlineRegex.lastIndex = 0;
      if (inlineRegex.test(rawLine)) {
        inlineRegex.lastIndex = 0;
        let cursor = 0;
        let leftover = '';
        let m;
        const foundTokens = [];
        while ((m = inlineRegex.exec(rawLine)) !== null) {
          leftover += rawLine.slice(cursor, m.index);
          const parsed = parseVisualMarkerToken(m[0]);
          if (parsed) foundTokens.push(parsed);
          else leftover += m[0];
          cursor = inlineRegex.lastIndex;
        }
        leftover += rawLine.slice(cursor);
        const cleanLeft = leftover.replace(/\s{2,}/g, ' ').trim();
        if (cleanLeft && !/^[-*•]$/.test(cleanLeft)) {
          mdBuffer.push(cleanLeft);
        }
        if (foundTokens.length > 0) {
          flushMd();
          for (const tok of foundTokens) segments.push(tok);
        }
        continue;
      }

      mdBuffer.push(rawLine);
    }

    flushMd();
    return segments;
  }

  function ensureFallbackVisualMarkers(summaryText, maxMarkers = 3) {
    const src = String(summaryText || '').trim();
    if (!src) return '';
    if (/\[\[(?:FRAME|IMG|IMAGE|GEN)\s+[^\]]+\]\]/i.test(src)) {
      return src;
    }

    const limit = Math.max(1, Math.min(6, maxMarkers || 3));
    const lines = src.split('\n');
    const tsPattern = /\[((?:(\d{1,2}):)?(\d{1,2}):(\d{2}))\]/;
    const candidateLines = [];
    const usedSeconds = new Set();

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line || line.startsWith('## Worth your time')) continue;
      const m = tsPattern.exec(line);
      if (!m) continue;
      const tsStr = m[1];
      const sec = parseTimestampToSeconds(tsStr);
      let tooClose = false;
      for (const s of usedSeconds) {
        if (Math.abs(s - sec) < 25) {
          tooClose = true;
          break;
        }
      }
      if (tooClose) continue;
      const captionRaw = line
        .replace(/^#{1,6}\s*/, '')
        .replace(/^[-*•]\s*/, '')
        .replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, '')
        .replace(/\*\*([^*]+)\*\*/g, '$1')
        .replace(/\s+/g, ' ')
        .trim();
      const caption = captionRaw.length > 90
        ? captionRaw.slice(0, 87).trim() + '...'
        : (captionRaw || `Key moment at ${tsStr}`);
      candidateLines.push({ lineIdx: i, tsStr, seconds: sec, caption });
      usedSeconds.add(sec);
      if (candidateLines.length >= limit) break;
    }

    if (candidateLines.length === 0) {
      return `${src}\n\n[[FRAME 00:15 | Key visual overview from video]]`;
    }

    const insertAfter = new Map();
    for (const c of candidateLines) {
      let targetIdx = c.lineIdx;
      if (lines[c.lineIdx].trim().startsWith('#')) {
        for (let j = c.lineIdx + 1; j < lines.length; j++) {
          const nxt = lines[j].trim();
          if (!nxt) break;
          if (nxt.startsWith('#')) break;
          targetIdx = j;
          break;
        }
      }
      insertAfter.set(targetIdx, `[[FRAME ${c.tsStr} | ${c.caption}]]`);
    }

    const out = [];
    for (let i = 0; i < lines.length; i++) {
      out.push(lines[i]);
      if (insertAfter.has(i)) {
        out.push(insertAfter.get(i));
      }
    }
    return out.join('\n');
  }

  function mergeWatchMetadata(videoId, nextMeta) {
    if (!videoId || !nextMeta || typeof nextMeta !== 'object') return;
    const prev = watchMetadataCache.get(videoId) || {};
    const isAiGenerated = Boolean(nextMeta.isAiGenerated || prev.isAiGenerated);
    watchMetadataCache.set(videoId, {
      title: nextMeta.title || prev.title || '',
      shortDescription: nextMeta.shortDescription || prev.shortDescription || '',
      author: nextMeta.author || prev.author || '',
      lengthSeconds: Math.max(0, Number(nextMeta.lengthSeconds || prev.lengthSeconds) || 0),
      keywords: (Array.isArray(nextMeta.keywords) && nextMeta.keywords.length > 0 ? nextMeta.keywords : prev.keywords) || [],
      visitorData: nextMeta.visitorData || prev.visitorData || '',
      innertubeApiKey: nextMeta.innertubeApiKey || prev.innertubeApiKey || '',
      clientVersion: nextMeta.clientVersion || prev.clientVersion || '',
      isAiGenerated
    });
    if (isAiGenerated) {
      setVideoAiMadeTag(videoId, true);
    }
  }
