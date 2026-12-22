  function decodeBasicEntities(input) {
    return String(input || '')
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_m, dec) => {
        const code = parseInt(dec, 10);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
      })
      .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => {
        const code = parseInt(hex, 16);
        return Number.isFinite(code) && code > 0 ? String.fromCodePoint(code) : '';
      });
  }

  function extractCaptionTracksFromHtml(html) {
    const src = String(html || '');
    if (!src) return [];
    const markerRe = /"captionTracks"\s*:\s*\[/g;
    let match;
    while ((match = markerRe.exec(src)) !== null) {
      const startBracket = match.index + match[0].length - 1;
      let depth = 0;
      let inString = false;
      let escaped = false;
      let endBracket = -1;
      for (let i = startBracket; i < src.length && i < startBracket + 250000; i++) {
        const ch = src[i];
        if (inString) {
          if (escaped) {
            escaped = false;
          } else if (ch === '\\') {
            escaped = true;
          } else if (ch === '"') {
            inString = false;
          }
          continue;
        }
        if (ch === '"') {
          inString = true;
        } else if (ch === '[') {
          depth++;
        } else if (ch === ']') {
          depth--;
          if (depth === 0) {
            endBracket = i;
            break;
          }
        }
      }
      if (endBracket === -1) continue;
      const rawArrayStr = src.slice(startBracket, endBracket + 1);
      try {
        const parsed = JSON.parse(rawArrayStr);
        if (!Array.isArray(parsed) || parsed.length === 0) continue;
        const tracks = parsed
          .filter((t) => t && typeof t.baseUrl === 'string' && t.baseUrl.length > 0)
          .map((t) => ({
            baseUrl: decodeBasicEntities(String(t.baseUrl).replace(/\\u0026/g, '&').replace(/\\\//g, '/')),
            languageCode: String(t.languageCode || '').toLowerCase(),
            kind: String(t.kind || '').toLowerCase()
          }));
        if (tracks.length > 0) {
          return tracks.sort((a, b) => {
            const score = (tr) => {
              const isEn = tr.languageCode === 'en' || tr.languageCode.startsWith('en-');
              const isManual = tr.kind !== 'asr';
              return (isEn ? 4 : 0) + (isManual ? 2 : 0);
            };
            return score(b) - score(a);
          });
        }
      } catch (_) {
        continue;
      }
    }
    return [];
  }

  function parseJson3TranscriptEvents(jsonData) {
    const events = Array.isArray(jsonData?.events) ? jsonData.events : [];
    const segs = [];
    for (const ev of events) {
      if (!ev || !Array.isArray(ev.segs)) continue;
      const text = ev.segs
        .map((s) => String(s?.utf8 || ''))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
      if (!text) continue;
      const startMs = Math.max(0, Math.round(Number(ev.tStartMs) || 0));
      segs.push({ startMs, text });
    }
    return segs;
  }

  function parseXmlTranscriptEvents(xmlText) {
    const xml = String(xmlText || '');
    if (!xml) return [];
    const segs = [];
    const tagRe = /<(?:text|p)\b([^>]*)>([\s\S]*?)<\/(?:text|p)>/gi;
    let m;
    while ((m = tagRe.exec(xml)) !== null) {
      const attrs = m[1] || '';
      const innerRaw = (m[2] || '').replace(/<[^>]+>/g, ' ');
      const text = decodeBasicEntities(innerRaw).replace(/\s+/g, ' ').trim();
      if (!text) continue;
      const startSecMatch = /\bstart="([\d.]+)"/i.exec(attrs);
      const startMsMatch = /\bt="(\d+)"/i.exec(attrs);
      const startMs = startMsMatch
        ? Math.max(0, parseInt(startMsMatch[1], 10) || 0)
        : Math.max(0, Math.round((parseFloat(startSecMatch?.[1] || '0') || 0) * 1000));
      segs.push({ startMs, text });
    }
    return segs;
  }

  const SPONSOR_OR_PROMO_REGEX =
    /\b(?:sponsored\s+by|this\s+video\s+is\s+(?:sponsored|brought\s+to\s+you)\s+by|brought\s+to\s+you\s+by|today'?s\s+sponsor|paid\s+(?:promotion|sponsorship|partnership|collab(?:oration)?)|includes?\s+paid\s+promotion|use\s+(?:code|promo\s+code|coupon)|discount\s+code|promo\s+code|\d+%\s*off\b|patreon\.com|join\s+(?:my|our)\s+patreon|support\s+(?:me|us)\s+on\s+patreon|channel\s+memberships?|check\s+out\s+(?:my|our)\s+merch|merch\s+(?:store|drop|link|shop)|teespring|spreadshirt|affiliate\s+links?|sign\s+up\s+(?:using|with)\s+(?:my|the)\s+link|link\s+in\s+(?:the\s+)?description\s+below|subscribe\s+and\s+hit\s+the\s+bell|NordVPN|Surfshark|Squarespace|Skillshare|Brilliant\.org|Audible|Honey|Raid\s+Shadow\s+Legends)\b/i;

  function isSponsorOrPromoLine(line) {
    const clean = String(line || '').replace(/\s+/g, ' ').trim();
    if (!clean) return false;
    return SPONSOR_OR_PROMO_REGEX.test(clean);
  }

  function stripSponsorAndPromoFromText(rawText) {
    const raw = String(rawText || '');
    if (!raw.trim()) return '';
    const keptLines = [];
    for (const rawLine of raw.split(/\r?\n/)) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (isSponsorOrPromoLine(trimmed)) continue;
      const sentences = trimmed
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter((s) => s && !isSponsorOrPromoLine(s));
      if (sentences.length > 0) {
        keptLines.push(sentences.join(' '));
      }
    }
    return keptLines.join('\n').trim();
  }

  function applyAiMadePrefix(titleText, _isAiGenerated) {
    const clean = String(titleText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const stripped = clean.replace(/^(?:\[AI\s*made\]\s*:?\s*)+/i, '').trim();
    if (!stripped) return '';
    return stripped.length > 150 ? stripped.slice(0, 147).trim() + '...' : stripped;
  }

  function sanitizeGeneratedAltTitle(rawTitle, fallbackTitle = '', options = {}) {
    let cleaned = String(rawTitle || '')
      .replace(/^(?:(?:Alternative\s+)?Title|Headline|Overview)\s*:\s*/i, '')
      .replace(/^["'“”#*`]+|["'“”#*`]+$/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    cleaned = cleaned.replace(/^["'“”#*`]+|["'“”#*`]+$/g, '').trim();
    const candidate = cleaned || String(fallbackTitle || '').replace(/\s+/g, ' ').trim();
    if (!candidate) return '';
    return applyAiMadePrefix(candidate, Boolean(options && options.isAiGenerated));
  }

  function sampleTranscriptForOverview(transcriptText, maxChars = 15000) {
    const normalized = String(transcriptText || '')
      .replace(/\r\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
    if (!normalized) return '';
    const cap = Math.max(800, Math.round(Number(maxChars) || 15000));
    if (normalized.length <= cap) return normalized;

    let lines = normalized
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length < 4) {
      lines = normalized
        .split(/(?<=[.!?])\s+/)
        .map((l) => l.trim())
        .filter(Boolean);
    }
    if (lines.length < 4) {
      return normalized.slice(0, cap).trim();
    }

    const labels = ['[OPENING]', '[EARLY-MID]', '[LATE-MID]', '[CONCLUSION]'];
    const anchorRatios = [0, 0.28, 0.62, 0.85];
    const perSectionBudget = Math.max(200, Math.floor((cap - 140) / labels.length));
    const usedLineIndices = new Set();
    const sections = [];

    for (let s = 0; s < labels.length; s++) {
      let idx = Math.floor(anchorRatios[s] * lines.length);
      if (s === labels.length - 1) {
        let startTail = lines.length - 1;
        let tailChars = Math.min(perSectionBudget, lines[startTail].length + 1);
        while (
          startTail > 0 &&
          !usedLineIndices.has(startTail - 1) &&
          tailChars + lines[startTail - 1].length + 1 <= perSectionBudget
        ) {
          startTail--;
          tailChars += lines[startTail].length + 1;
        }
        idx = startTail;
      }
      const collected = [];
      let chars = 0;
      while (idx < lines.length && chars + lines[idx].length + 1 <= perSectionBudget) {
        if (!usedLineIndices.has(idx)) {
          usedLineIndices.add(idx);
          collected.push(lines[idx]);
          chars += lines[idx].length + 1;
        }
        idx++;
      }
      if (collected.length === 0 && s === labels.length - 1 && !usedLineIndices.has(lines.length - 1)) {
        usedLineIndices.add(lines.length - 1);
        collected.push(lines[lines.length - 1].slice(0, Math.max(80, perSectionBudget - 4)).trim());
      }
      if (collected.length > 0) {
        sections.push(`${labels[s]}\n${collected.join('\n')}`);
      }
    }

    const joined = sections.join('\n\n').trim();
    return joined.length > cap ? joined.slice(0, cap).trim() : (joined || normalized.slice(0, cap).trim());
  }

  const DIALOGUE_OPENER_RE =
    /^(?:(?:hey|hi|hello|yo|what'?s\s+up)(?:\s+(?:everyone|everybody|guys|folks|there|y'?all|all))?|welcome\s+back(?:\s+to\s+[^.!?,:;]+)?|welcome\s+(?:everyone|everybody|guys|folks)(?:\s+to\s+[^.!?,:;]+)?|good\s+(?:morning|afternoon|evening)(?:\s+(?:everyone|guys))?|alright(?:\s+(?:guys|everyone|folks|so))?|okay\s+so|so\s+yeah|you\s+know\s+what|before\s+we\s+(?:begin|start|get\s+started|jump\s+in|dive\s+in)[^.!?]*|don'?t\s+forget\s+to\s+(?:like|subscribe|hit\s+the\s+bell)[^.!?]*|if\s+you\s+(?:enjoy(?:ed)?|like(?:d)?)\s+(?:this|the)\s+video[^.!?]*|let'?s\s+(?:jump|dive|get)\s+(?:right\s+|straight\s+)?in(?:to\s+it)?)[,!.\s—–-]*/i;

  const PURE_BANTER_LINE_RE =
    /^(?:(?:thanks?|thank\s+you)\s+(?:so\s+much\s+)?for\s+watching|see\s+(?:you|ya)\s+(?:all\s+)?(?:in\s+the\s+next|next\s+time)|let\s+me\s+know\s+what\s+you\s+(?:guys\s+)?think|leave\s+a\s+comment|subscribe\s+to|hit\s+that\s+(?:like|subscribe)|yeah\s+(?:totally|right|exactly|i\s+(?:know|think\s+so))|oh\s+(?:my\s+god|man|wow)|haha+|wait\s+(?:a\s+second|what|hold\s+on)|no\s+way\s+dude|bro\s+what)/i;

  function cleanTranscriptSentenceForTitle(rawLine) {
    let s = String(rawLine || '')
      .replace(/^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*/, '')
      .replace(/^>>+\s*/, '')
      .replace(/^(?:\[[A-Za-z0-9 _.-]{1,24}\]|[A-Z][A-Za-z0-9 ._-]{0,24})\s*:\s+/, '')
      .replace(/\[(?:music|applause|laughter|cheering|inaudible|silence)\]/gi, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    s = s.replace(/^["'“”]+|["'“”]+$/g, '').trim();
    for (let pass = 0; pass < 3; pass++) {
      const next = s.replace(DIALOGUE_OPENER_RE, '').trim();
      if (next === s) break;
      if (next.length < 15) return '';
      s = next;
    }
    if (PURE_BANTER_LINE_RE.test(s)) return '';
    if (s.length > 0 && /^[a-z]/.test(s)) {
      s = s.charAt(0).toUpperCase() + s.slice(1);
    }
    return s;
  }

  const TITLE_STOPWORDS = new Set([
    'the', 'and', 'for', 'that', 'this', 'with', 'from', 'they', 'have', 'been', 'were',
    'was', 'are', 'will', 'would', 'could', 'should', 'about', 'into', 'over', 'after',
    'before', 'between', 'under', 'above', 'just', 'like', 'really', 'actually', 'going',
    'gonna', 'wanna', 'what', 'when', 'where', 'which', 'while', 'here', 'there', 'their',
    'them', 'then', 'than', 'some', 'more', 'most', 'very', 'also', 'even', 'only', 'such',
    'your', 'you', 'guys', 'everyone', 'everybody', 'today', 'video', 'look', 'wait',
    'right', 'well', 'know', 'think', 'make', 'made', 'much', 'many', 'does', 'done'
  ]);

  function tokenizeTitleKeywords(text) {
    const matches = String(text || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [];
    const out = [];
    for (let i = 0; i < matches.length; i++) {
      const tok = matches[i];
      if (!TITLE_STOPWORDS.has(tok) && !/^\d+$/.test(tok)) {
        out.push(tok);
      }
    }
    return out;
  }

  function extractDescriptiveTitleFromTranscript(transcriptText, options) {
    const raw = String(transcriptText || '');
    if (!raw.trim()) return '';
    const maxCap = Math.max(60, Math.min(150, Math.round(Number(options && options.maxChars) || 145)));
    const variantIdx = Math.max(0, Math.floor(Number(options && options.variantIndex) || 0));

    const rawLines = raw.split(/\r?\n/);
    const hasStructuredSummary = rawLines.some((l) =>
      /^##\s*(?:tl;dr|key\s+takeaways|detailed\s+summary|overview)\b/i.test(l.trim())
    );
    if (hasStructuredSummary) {
      const tldrLines = [];
      const takeawayLines = [];
      const detailLines = [];
      let activeSection = '';
      for (const rawLine of rawLines) {
        const trimmed = rawLine.trim();
        if (!trimmed) continue;
        if (/^##\s+/i.test(trimmed)) {
          const heading = trimmed.replace(/^##\s+/, '').toLowerCase();
          if (heading.includes('tl;dr') || heading.includes('overview')) activeSection = 'tldr';
          else if (heading.includes('takeaway')) activeSection = 'takeaway';
          else if (heading.includes('detailed')) activeSection = 'detail';
          else activeSection = 'other';
          continue;
        }
        if (trimmed.startsWith('###') || /^\[\[(?:FRAME|IMG|GEN|IMAGE)\b/i.test(trimmed)) continue;
        const cleaned = trimmed
          .replace(/\[\[(?:FRAME|IMG|GEN|IMAGE)[^\]]*\]\]/gi, ' ')
          .replace(/\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]/g, ' ')
          .replace(/^[-*•]\s+/, '')
          .replace(/\*\*([^*]+)\*\*/g, '$1')
          .replace(/`([^`]+)`/g, '$1')
          .replace(/\s+/g, ' ')
          .trim();
        if (cleaned.length <= 15 || isSponsorOrPromoLine(cleaned)) continue;
        if (activeSection === 'tldr') tldrLines.push(cleaned);
        else if (activeSection === 'takeaway') takeawayLines.push(cleaned);
        else if (activeSection === 'detail') detailLines.push(cleaned);
      }
      const preferred = tldrLines.length > 0 ? tldrLines : takeawayLines;
      if (preferred.length > 0) {
        if (variantIdx > 0) {
          const allFacets = Array.from(new Set([...tldrLines, ...takeawayLines, ...detailLines]));
          if (allFacets.length > 1) {
            const facetStart = variantIdx % allFacets.length;
            const ordered = [allFacets[facetStart], ...allFacets.filter((_, i) => i !== facetStart)];
            const altPair = ordered.slice(0, 2).join('; ').replace(/\s+/g, ' ').trim();
            return altPair.length > maxCap ? altPair.slice(0, maxCap - 3).trim() + '...' : altPair;
          }
        }
        const combined = preferred.slice(0, 2).join('; ').replace(/\s+/g, ' ').trim();
        return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
      }
    }

    const windowedSource =
      raw.length > 16000 && !/\[(?:OPENING|EARLY-MID|LATE-MID|CONCLUSION)\]/.test(raw)
        ? sampleTranscriptForOverview(raw, 16000)
        : raw;
    const lines = windowedSource.split(/\r?\n/);

    const rawFiltered = [];
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed) continue;
      if (/^\[(?:OPENING|EARLY-MID|LATE-MID|CONCLUSION)\]$/i.test(trimmed)) continue;
      const noTs = trimmed.replace(/^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*/, '').trim();
      if (!noTs || noTs.length <= 15) continue;
      if (noTs.startsWith('##') || noTs.startsWith('[') || noTs.includes('...truncated...')) continue;
      if (isSponsorOrPromoLine(noTs)) continue;
      if (PURE_BANTER_LINE_RE.test(noTs)) continue;
      const cleaned = cleanTranscriptSentenceForTitle(trimmed);
      if (!cleaned || cleaned.length <= 15 || isSponsorOrPromoLine(cleaned) || PURE_BANTER_LINE_RE.test(cleaned)) {
        continue;
      }
      rawFiltered.push(cleaned);
    }
    if (!rawFiltered.length) return '';

    if (rawFiltered.length <= 3) {
      const seqLines =
        variantIdx > 0 && rawFiltered.length > 1
          ? [rawFiltered[variantIdx % rawFiltered.length], ...rawFiltered.filter((_, i) => i !== variantIdx % rawFiltered.length)]
          : rawFiltered;
      const combined = seqLines.join('; ').replace(/\s+/g, ' ').trim();
      return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
    }

    const nonDialogue = rawFiltered.filter((l) => !/\?\s*$/.test(l) || l.length >= 45);
    const pool = nonDialogue.length >= 3 ? nonDialogue : rawFiltered;

    const lineTokenSets = pool.map((line) => new Set(tokenizeTitleKeywords(line)));
    const termFreq = new Map();
    for (let i = 0; i < lineTokenSets.length; i++) {
      lineTokenSets[i].forEach((tok) => {
        termFreq.set(tok, (termFreq.get(tok) || 0) + 1);
      });
    }

    const scoreLine = (line, idx) => {
      let score = 0;
      if (line.length >= 35 && line.length <= 125) score += 4;
      else if (line.length > 125) score += 2;
      else score += 1;

      const tokens = Array.from(lineTokenSets[idx] || []);
      const ubiquitousCutoff = Math.max(4, Math.floor(pool.length * 0.35));
      let tfSum = 0;
      for (let t = 0; t < tokens.length; t++) {
        const freq = termFreq.get(tokens[t]) || 0;
        if (freq > ubiquitousCutoff) {
          tfSum += 0.1;
        } else if (freq >= 2) {
          tfSum += Math.min(freq, 4) * 1.6;
        } else {
          tfSum += 0.15;
        }
      }
      score += tfSum / Math.max(1, Math.sqrt(tokens.length + 1));

      if (/\d/.test(line)) score += 3;
      if (
        /\b(?:benchmarks?|architectures?|systems?|models?|protocols?|experiments?|analys[ei]s|methods?|results?|summary|conclusions?|efficiency|latency|batter(?:y|ies)|chips?|quantum|algorithms?|diffusion|simulations?|shaders?|solvers?|consensus|procedural|throughput|thermal|aerogel|silica|percent|%|°C|ms|GHz|FPS|GPU|WebGPU|Wh\/kg)\b/i.test(
          line
        )
      ) {
        score += 4;
      }
      if (
        /\b(?:overall|in\s+summary|in\s+conclusion|confirm(?:s|ed|ing)?|demonstrat(?:e|es|ed|ing)|outperform(?:s|ed|ing)?|synthesiz(?:e|es|ed|ing)|comput(?:e|es|ing)|achiev(?:e|es|ed|ing)|reduc(?:e|es|ed|ing)|combin(?:e|es|ed|ing)|compar(?:e|es|ed|ing))\b/i.test(
          line
        )
      ) {
        score += 3;
      }
      if (idx === 0 && pool.length >= 6) {
        score -= 1.5;
      }
      if (
        /\b(?:I'm|I was|you guys|gonna|wanna|kinda|literally|basically|honestly|yeah|haha|dude|bro|wow|look at|crazy|insane)\b/i.test(
          line
        )
      ) {
        score -= 5;
      }
      if (/[?!]$/.test(line)) score -= 3;
      return score;
    };

    const scores = pool.map((line, i) => scoreLine(line, i));
    const regionCount = 3;
    const candidatePool = [];

    let anchorIdx = 0;
    for (let i = 1; i < scores.length; i++) {
      if (scores[i] > scores[anchorIdx]) anchorIdx = i;
    }
    candidatePool.push(anchorIdx);

    for (let r = 0; r < regionCount; r++) {
      const start = Math.floor((r * pool.length) / regionCount);
      const end = Math.max(start + 1, Math.floor(((r + 1) * pool.length) / regionCount));
      let bestIdx = start;
      for (let i = start; i < end; i++) {
        if (scores[i] > scores[bestIdx]) bestIdx = i;
      }
      if (!candidatePool.includes(bestIdx)) candidatePool.push(bestIdx);
    }

    candidatePool.sort((a, b) => scores[b] - scores[a] || a - b);

    let orderedCandidates = candidatePool;
    if (variantIdx > 0 && pool.length > 1) {
      const fullRanked = pool
        .map((_, i) => i)
        .sort((a, b) => scores[b] - scores[a] || a - b);
      const merged = [...candidatePool];
      for (const idx of fullRanked) {
        if (!merged.includes(idx)) merged.push(idx);
      }
      const anchorOffset = variantIdx % merged.length;
      orderedCandidates = [merged[anchorOffset], ...merged.filter((_, i) => i !== anchorOffset)];
    }

    const jaccardSimilarity = (aIdx, bIdx) => {
      const aSet = lineTokenSets[aIdx];
      const bSet = lineTokenSets[bIdx];
      if (!aSet || !bSet || (aSet.size === 0 && bSet.size === 0)) return 0;
      let inter = 0;
      aSet.forEach((tok) => {
        if (bSet.has(tok)) inter++;
      });
      const union = aSet.size + bSet.size - inter;
      return union > 0 ? inter / union : 0;
    };

    const acceptedIndices = [];
    let packedLength = 0;
    for (const idx of orderedCandidates) {
      const candidate = pool[idx];
      const isRedundant = acceptedIndices.some(
        (prevIdx) =>
          pool[prevIdx].toLowerCase() === candidate.toLowerCase() || jaccardSimilarity(prevIdx, idx) >= 0.55
      );
      if (isRedundant) continue;
      const projectedLen = packedLength === 0 ? candidate.length : packedLength + 2 + candidate.length;
      if (acceptedIndices.length === 0 || projectedLen <= maxCap) {
        acceptedIndices.push(idx);
        packedLength = projectedLen;
        if (acceptedIndices.length >= 3) break;
      }
    }

    if (variantIdx === 0) {
      acceptedIndices.sort((a, b) => a - b);
    }

    let combined = '';
    for (const idx of acceptedIndices) {
      const clause = pool[idx];
      const next = combined ? `${combined}; ${clause}` : clause;
      if (next.length <= maxCap) {
        combined = next;
      } else if (!combined) {
        combined = clause.slice(0, maxCap - 3).trim() + '...';
        break;
      } else {
        break;
      }
    }
    return combined.length > maxCap ? combined.slice(0, maxCap - 3).trim() + '...' : combined;
  }

  function dedupeAdjacentTitleDuplicate(titleText) {
    const clean = String(titleText || '').replace(/\s+/g, ' ').trim();
    if (clean.length < 13) return clean;
    const isSubstantial = (s) => s.length >= 8 || (s.length >= 6 && /\s/.test(s));
    const midExact = Math.floor(clean.length / 2);
    if (clean.length % 2 === 0 && midExact >= 6) {
      const first = clean.slice(0, midExact).trim();
      const second = clean.slice(midExact).trim();
      if (isSubstantial(first) && first === second) return first;
    }
    const spaceMid = clean.indexOf(' ', Math.floor(clean.length / 2) - 2);
    if (spaceMid >= 6 && spaceMid <= Math.floor(clean.length / 2) + 2) {
      const first = clean.slice(0, spaceMid).trim();
      const second = clean.slice(spaceMid + 1).trim();
      if (isSubstantial(first) && first === second) return first;
    }
    return clean;
  }

  function shouldTriggerFeedCardMenuPoll(options) {
    if (!options || options.hitOwnControl || options.inGuideSidebar) return false;
    return Boolean(options.isMenuButton && options.hasVideoId);
  }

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
      if (Array.from(usedSeconds).some((s) => Math.abs(s - sec) < 25)) continue;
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
