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

