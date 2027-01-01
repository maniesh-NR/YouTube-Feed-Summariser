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
        isWatchHtmlTaggedAiGenerated(JSON.stringify(vd)) ||
        isWatchHtmlTaggedAiGenerated(JSON.stringify(mf))
    );
    return {
      title,
      shortDescription,
      author,
      lengthSeconds,
      keywords,
      isAiGenerated
    };
  }

  function extractInnertubeApiKey(html) {
    const src = String(html || '');
    if (!src) return '';
    const m = /"INNERTUBE_API_KEY"\s*:\s*"([a-zA-Z0-9_-]+)"/.exec(src) || /"innertubeApiKey"\s*:\s*"([a-zA-Z0-9_-]+)"/.exec(src);
    return m ? m[1] : '';
  }

  function extractInnertubeContext(html) {
    const src = String(html || '');
    if (!src) return null;
    const clientVer = (/"clientVersion"\s*:\s*"([^"]+)"/.exec(src) || [])[1] || '2.20250101.00.00';
    const clientName = (/"clientName"\s*:\s*"([^"]+)"/.exec(src) || [])[1] || 'WEB';
    const visitorData = (/"visitorData"\s*:\s*"([^"]+)"/.exec(src) || [])[1] || '';
    return {
      client: {
        hl: 'en',
        gl: 'US',
        clientName,
        clientVersion: clientVer,
        visitorData
      }
    };
  }

  function extractWatchPageBootstrapData(html) {
    const src = String(html || '');
    if (!src) return null;
    let initialPlayerResponse = null;
    const prMarker = 'ytInitialPlayerResponse = ';
    const prIdx = src.indexOf(prMarker);
    if (prIdx !== -1) {
      const start = prIdx + prMarker.length;
      let depth = 0;
      let end = -1;
      let inString = false;
      let escaped = false;
      for (let i = start; i < src.length && i < start + 500000; i++) {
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
            end = i;
            break;
          }
        }
      }
      if (end !== -1) {
        try {
          initialPlayerResponse = JSON.parse(src.slice(start, end + 1));
        } catch (_) {}
      }
    }
    const apiKey = extractInnertubeApiKey(src);
    const innertubeContext = extractInnertubeContext(src);
    const meta = extractWatchMetadataFromPlayerData(initialPlayerResponse);
    if (isWatchHtmlTaggedAiGenerated(src)) {
      meta.isAiGenerated = true;
    }
    return {
      initialPlayerResponse,
      apiKey,
      innertubeContext,
      metadata: meta
    };
  }

  function extractWatchMetadataFromInitialData(data) {
    if (!data || typeof data !== 'object') return {};
    const out = {};
    const vid =
      data.currentVideoEndpoint?.watchEndpoint?.videoId ||
      data.engagementPanels?.find?.((p) => p?.engagementPanelSectionListRenderer?.targetId === 'engagement-panel-structured-description')
        ?.engagementPanelSectionListRenderer?.content?.structuredDescriptionContentRenderer?.items?.[0]
        ?.videoDescriptionHeaderRenderer?.title?.runs?.[0]?.text;
    const title =
      data.overlay?.playerOverlayRenderer?.videoDetails?.playerOverlayVideoDetailsRenderer?.title?.simpleText ||
      data.videoDetails?.title;
    if (title) out.title = decodeBasicEntities(String(title).trim());
    return out;
  }

  function buildFactCheckModelCandidates(options) {
    const opts = options || {};
    const explicit = String(opts.explicitModel || '').trim();
    const factModel = String(opts.factModel || '').trim();
    const primary = String(opts.primaryModel || '').trim();
    const fallbackDefault = String(opts.defaultModel || 'gemini-3.8-flash').trim();

    const isFactEligible = (m) => {
      const lower = String(m || '').trim().toLowerCase();
      if (!lower) return false;
      return !/(?:ask|transcribe|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm)/.test(lower);
    };

    const orderedBase = [];
    const pushUnique = (list, model) => {
      const clean = String(model || '').trim();
      if (clean && isFactEligible(clean) && !list.includes(clean)) {
        list.push(clean);
      }
    };

    if (explicit) pushUnique(orderedBase, explicit);
    if (factModel) pushUnique(orderedBase, factModel);
    for (const m of Array.isArray(opts.factPreferred) ? opts.factPreferred : []) pushUnique(orderedBase, m);
    if (primary) pushUnique(orderedBase, primary);
    if (fallbackDefault) pushUnique(orderedBase, fallbackDefault);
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
