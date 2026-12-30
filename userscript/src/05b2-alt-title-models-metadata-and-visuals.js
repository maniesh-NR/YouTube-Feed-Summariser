  function buildAltTitleModelCandidates(options) {
    const opts = options || {};
    const isTitleTextModel = (m) => {
      const lower = String(m || '').trim().toLowerCase();
      if (!lower) return false;
      return !/(?:ask|transcribe|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm)/.test(lower);
    };

    const orderedBase = [];
    const pushUnique = (list, model) => {
      const clean = String(model || '').trim();
      if (clean && isTitleTextModel(clean) && !list.includes(clean)) {
        list.push(clean);
      }
    };

    const ladder = Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : [];
    const factPref = Array.isArray(opts.factPreferred) ? opts.factPreferred : [];
    const textModels = Array.isArray(opts.textModels) ? opts.textModels : [];

    for (const m of ladder) {
      if (!String(m).toLowerCase().includes('pro')) pushUnique(orderedBase, m);
    }
    for (const m of factPref) pushUnique(orderedBase, m);
    for (const m of ladder) pushUnique(orderedBase, m);
    for (const m of textModels) pushUnique(orderedBase, m);

    const avail = Array.isArray(opts.availableModels)
      ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
      : [];
    if (avail.length === 0) {
      return orderedBase;
    }

    const availSet = new Set(avail);
    const filtered = [];
    for (const m of orderedBase) {
      if (availSet.has(m)) {
        pushUnique(filtered, m);
      } else if (availSet.has(m + '-preview')) {
        pushUnique(filtered, m + '-preview');
      }
    }

    const discovered = avail
      .filter((m) => /^gemini-/i.test(m) && isTitleTextModel(m) && !filtered.includes(m))
      .sort((a, b) => {
        const rank = (name) => {
          const lower = name.toLowerCase();
          if (lower.includes('flash') && !lower.includes('lite')) return 0;
          if (lower.includes('flash')) return 1;
          if (lower.includes('pro')) return 2;
          return 3;
        };
        return rank(a) - rank(b);
      });
    for (const m of discovered) {
      pushUnique(filtered, m);
    }

    return filtered.length > 0 ? filtered : orderedBase;
  }

  function isMeaningfulDescriptionForTitle(desc) {
    const nonPromo = stripSponsorAndPromoFromText(desc);
    const cleaned = String(nonPromo || '')
      .replace(/https?:\/\/\S+/gi, ' ')
      .replace(/(^|\s)#[\w-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return cleaned.length >= 35;
  }

  function isWatchHtmlTaggedAiGenerated(html) {
    const src = String(html || '');
    if (!src) return false;
    if (/"containsSyntheticMedia"\s*:\s*true/i.test(src)) return true;
    if (/"isAiGenerated"\s*:\s*true/i.test(src)) return true;
    if (/AI:\s*Content was made with AI/i.test(src)) return true;
    if (/Altered or synthetic content/i.test(src)) return true;
    if (/Sound or visuals were significantly edited or digitally generated/i.test(src)) return true;
    return false;
  }

  function hasAiMadeBadgeInRoot(rootEl) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return false;
    const selector = [
      'badge-shape',
      'yt-metadata-badge-renderer',
      'yt-badge-supported-renderer',
      'ytd-badge-supported-renderer',
      'yt-badge-view-model',
      '.ytBadgeShapeHost',
      '.ytBadgeSupportedRendererHost',
      '.ytMetadataBadgeRendererHost',
      '.badge-shape-wiz',
      '[aria-label*="made with AI" i]',
      '[aria-label*="synthetic content" i]'
    ].join(', ');
    const nodes = rootEl.querySelectorAll(selector);
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      if (!el) continue;
      if (
        typeof el.closest === 'function' &&
        el.closest('#yt-ai-summary-host, [data-ytais-item], .yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-music-exempt-icon, .yt-win-title-switch-btn, .yt-win-title-regen-btn, .yt-ai-synthetic-thumb-label, .cbShowOriginal, .cbTitleButton')
      ) {
        continue;
      }
      const aria = String(el.getAttribute?.('aria-label') || '').trim();
      if (
        /^AI\s*:\s*Content was made with AI/i.test(aria) ||
        /\bContent was made with AI\b/i.test(aria) ||
        /\bAltered or synthetic content\b/i.test(aria) ||
        /\b(?:made|generated|created)\s+with\s+AI\b/i.test(aria)
      ) {
        return true;
      }
      const tag = String(el.tagName || '').toLowerCase();
      const isBadgeEl =
        tag === 'badge-shape' ||
        tag === 'yt-metadata-badge-renderer' ||
        el.classList?.contains?.('ytBadgeShapeHost') ||
        el.classList?.contains?.('ytMetadataBadgeRendererHost');
      if (isBadgeEl) {
        const badgeTxtEl = el.querySelector?.('.ytBadgeShapeText, .badge-shape-wiz__text, .badge-shape__text');
        const badgeTxt = String(badgeTxtEl ? badgeTxtEl.textContent : el.textContent || '')
          .replace(/\s+/g, ' ')
          .trim();
        if (/^AI$/i.test(badgeTxt)) {
          if (
            /\bAI\b/i.test(aria) ||
            tag === 'yt-metadata-badge-renderer' ||
            Boolean(
              el.closest?.(
                'yt-metadata-badge-renderer, ytd-badge-supported-renderer, yt-badge-supported-renderer, .ytMetadataBadgeRendererHost, .ytBadgeSupportedRendererHost, .ytBadgeSupportedRendererBadgeShape'
              )
            )
          ) {
            return true;
          }
        }
      }
    }
    return false;
  }

  function extractWatchMetadataFromPlayerData(playerData) {
    const vd = playerData?.videoDetails || {};
    const mf = playerData?.microformat?.playerMicroformatRenderer || {};
    const title = decodeBasicEntities(String(vd.title || mf.title?.simpleText || '').trim());
    const shortDescription = decodeBasicEntities(String(vd.shortDescription || mf.description?.simpleText || '').trim());
    const author = decodeBasicEntities(String(vd.author || mf.ownerChannelName || '').trim());
    const lengthSeconds = Math.max(0, Number(vd.lengthSeconds ?? mf.lengthSeconds) || 0);
    const keywords = Array.isArray(vd.keywords)
      ? vd.keywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 15)
      : [];
    const isAiGenerated = Boolean(
      vd.containsSyntheticMedia === true ||
        mf.containsSyntheticMedia === true ||
        vd.isAiGenerated === true ||
        mf.isAiGenerated === true
    );
    return { title, shortDescription, author, lengthSeconds, keywords, isAiGenerated };
  }

  function extractWatchMetadataFromHtml(html) {
    const src = String(html || '');
    const empty = {
      title: '',
      shortDescription: '',
      author: '',
      lengthSeconds: 0,
      keywords: [],
      visitorData: '',
      innertubeApiKey: '',
      clientVersion: '',
      isAiGenerated: false
    };
    if (!src) return empty;

    const visitorData = /"VISITOR_DATA"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
    const innertubeApiKey = /"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
    const clientVersion = /"INNERTUBE_CONTEXT_CLIENT_VERSION"\s*:\s*"([^"]+)"/.exec(src)?.[1] || '';
    let isAiGenerated = isWatchHtmlTaggedAiGenerated(src);

    let title = '';
    let shortDescription = '';
    let author = '';
    let lengthSeconds = 0;
    let keywords = [];

    const vdMarker = /"videoDetails"\s*:\s*\{/g;
    let vdMatch;
    while ((vdMatch = vdMarker.exec(src)) !== null) {
      const startBrace = vdMatch.index + vdMatch[0].length - 1;
      let depth = 0;
      let inString = false;
      let escaped = false;
      let endBrace = -1;
      for (let i = startBrace; i < src.length && i < startBrace + 150000; i++) {
        const ch = src[i];
        if (inString) {
          if (escaped) escaped = false;
          else if (ch === '\\') escaped = true;
          else if (ch === '"') inString = false;
          continue;
        }
        if (ch === '"') inString = true;
        else if (ch === '{') depth++;
        else if (ch === '}') {
          depth--;
          if (depth === 0) {
            endBrace = i;
            break;
          }
        }
      }
      if (endBrace !== -1) {
        try {
          const parsed = JSON.parse(src.slice(startBrace, endBrace + 1));
          if (parsed && typeof parsed === 'object') {
            title = decodeBasicEntities(String(parsed.title || '').trim());
            shortDescription = decodeBasicEntities(String(parsed.shortDescription || '').trim());
            author = decodeBasicEntities(String(parsed.author || '').trim());
            lengthSeconds = Math.max(0, Number(parsed.lengthSeconds) || 0);
            keywords = Array.isArray(parsed.keywords)
              ? parsed.keywords.map((k) => String(k || '').trim()).filter(Boolean).slice(0, 15)
              : [];
            if (parsed.containsSyntheticMedia === true || parsed.isAiGenerated === true) {
              isAiGenerated = true;
            }
            if (title || shortDescription || author) break;
          }
        } catch (_) {
          continue;
        }
      }
    }

    if (!shortDescription) {
      const metaDesc =
        /<meta[^>]+(?:name|property)=["'](?:og:description|description)["'][^>]+content=["']([^"']*)["']/i.exec(src)?.[1] ||
        /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:og:description|description)["']/i.exec(src)?.[1] ||
        '';
      shortDescription = decodeBasicEntities(metaDesc.trim());
    }

    if (!title) {
      const metaTitle =
        /<meta[^>]+(?:name|property)=["'](?:og:title|title)["'][^>]+content=["']([^"']*)["']/i.exec(src)?.[1] ||
        /<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["'](?:og:title|title)["']/i.exec(src)?.[1] ||
        '';
      title = decodeBasicEntities(metaTitle.trim());
    }

    return {
      title,
      shortDescription,
      author,
      lengthSeconds,
      keywords,
      visitorData,
      innertubeApiKey,
      clientVersion,
      isAiGenerated
    };
  }

  function extractGeminiNonThoughtText(parts) {
    if (!Array.isArray(parts)) return '';
    return parts
      .filter((p) => p && !p.thought && typeof p.text === 'string')
      .map((p) => p.text)
      .join('')
      .trim();
  }

  function buildFactCheckModelCandidates(options) {
    const opts = options || {};
    const isFactEligible = (m) => {
      const lower = String(m || '').trim().toLowerCase();
      if (!lower) return false;
      return !/(?:ask|transcribe|translate|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm|decision-)/.test(lower);
    };

    const orderedBase = [];
    const pushUnique = (list, model) => {
      const clean = String(model || '').trim();
      if (clean && isFactEligible(clean) && !list.includes(clean)) {
        list.push(clean);
      }
    };

    if (opts.explicitModel) pushUnique(orderedBase, opts.explicitModel);
    if (opts.factModel) pushUnique(orderedBase, opts.factModel);
    for (const m of Array.isArray(opts.factPreferred) ? opts.factPreferred : []) pushUnique(orderedBase, m);
    if (opts.primaryModel) pushUnique(orderedBase, opts.primaryModel);
    if (opts.defaultModel) pushUnique(orderedBase, opts.defaultModel);
    for (const m of Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : []) pushUnique(orderedBase, m);
    for (const m of Array.isArray(opts.textModels) ? opts.textModels : []) pushUnique(orderedBase, m);

    const avail = Array.isArray(opts.availableModels)
      ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
      : [];
    if (avail.length === 0) {
      return orderedBase;
    }

    const availSet = new Set(avail);
    const resolved = [];
    for (const m of orderedBase) {
      if (availSet.has(m)) {
        pushUnique(resolved, m);
      } else if (availSet.has(m + '-preview')) {
        pushUnique(resolved, m + '-preview');
      }
    }

    const discovered = avail
      .filter((m) => /^(?:gemini|gemma)-/i.test(m) && isFactEligible(m) && !resolved.includes(m))
      .sort((a, b) => {
        const rank = (name) => {
          const lower = name.toLowerCase();
          if (lower.includes('flash') && !lower.includes('lite')) return 0;
          if (lower.includes('flash')) return 1;
          if (lower.includes('pro')) return 2;
          return 3;
        };
        return rank(a) - rank(b);
      });
    for (const m of discovered) {
      pushUnique(resolved, m);
    }

    return resolved.length > 0 ? resolved : orderedBase;
  }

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
