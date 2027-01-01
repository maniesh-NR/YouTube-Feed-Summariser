  // --- CROSS-VIDEO HISTORY SEARCH & TAG FILTER HELPERS ---
  const HISTORY_FILTER_TAGS = [
    { id: 'starred', label: '★ Starred', shortLabel: 'Starred' },
    { id: 'has_qa', label: 'Has Q&A', shortLabel: 'Q&A' },
    { id: 'fact_checked', label: 'Fact-Checked', shortLabel: 'Fact-Checked' },
    { id: 'has_visuals', label: 'Visuals', shortLabel: 'Visuals' }
  ];

  const HISTORY_SORT_OPTIONS = [
    { id: 'newest', label: 'Sort: Newest', shortLabel: 'Newest' },
    { id: 'oldest', label: 'Sort: Oldest', shortLabel: 'Oldest' },
    { id: 'title_asc', label: 'Sort: Title A–Z', shortLabel: 'Title A–Z' },
    { id: 'most_qa', label: 'Sort: Most Q&A', shortLabel: 'Most Q&A' }
  ];

  const HISTORY_VALID_TAG_IDS = ['starred', 'has_qa', 'fact_checked', 'has_visuals'];
  const HISTORY_VISUAL_MARKER_RE = /\[\[(?:FRAME|IMG|GEN|IMAGE)\s+/i;

  function normalizeHistorySortOrder(rawSort) {
    const clean = String(rawSort || '').trim().toLowerCase();
    if (clean === 'oldest') return 'oldest';
    if (clean === 'title_asc' || clean === 'title') return 'title_asc';
    if (clean === 'most_qa' || clean === 'qa') return 'most_qa';
    return 'newest';
  }

  function normalizeHistoryModeValue(rawMode) {
    const clean = String(rawMode || '').trim().toLowerCase();
    if (clean === 'transcript') return 'transcript';
    if (clean === 'podcast') return 'podcast';
    return 'summary';
  }

  function normalizeHistoryFilterTags(rawTags) {
    if (!Array.isArray(rawTags)) return [];
    const out = [];
    for (const raw of rawTags) {
      const clean = String(raw || '').trim().toLowerCase();
      if (HISTORY_VALID_TAG_IDS.includes(clean) && !out.includes(clean)) {
        out.push(clean);
      }
    }
    return out;
  }

  function collectNormalizedHistoryTurns(item) {
    const rawTurns = Array.isArray(item?.turns) ? item.turns : [];
    const out = [];
    for (const raw of rawTurns) {
      if (!raw || typeof raw !== 'object') continue;
      const norm = normalizeFollowUpTurn(raw);
      const active = norm.versions[norm.activeVersionIndex];
      const q = String(active?.question || norm.q || '').trim();
      const a = String(active?.answer || norm.a || '').trim();
      const versionPieces = [];
      if (q) versionPieces.push(q);
      if (a) versionPieces.push(a);
      for (const v of norm.versions) {
        if (v?.question && v.question !== q) versionPieces.push(v.question);
        if (v?.answer && v.answer !== a) versionPieces.push(v.answer);
      }
      const starred = norm.starred === true || raw.starred === true;
      if (q || a || versionPieces.length > 0 || starred) {
        out.push({
          q,
          a,
          allVersionsText: versionPieces.join('\n'),
          starred
        });
      }
    }
    return out;
  }

  function extractHistoryItemTags(item) {
    if (!item || typeof item !== 'object') return [];
    const tagSet = new Set();

    if (Array.isArray(item.tags)) {
      for (const t of normalizeHistoryFilterTags(item.tags)) {
        tagSet.add(t);
      }
    }

    const turns = collectNormalizedHistoryTurns(item);
    if (turns.length > 0 || item.hasQa === true) {
      tagSet.add('has_qa');
    }
    if (turns.some((t) => t.starred) || item.hasStarred === true) {
      tagSet.add('starred');
    }

    const fact = item.fact && typeof item.fact === 'object' ? item.fact : null;
    const fc = item.factCheck && typeof item.factCheck === 'object' ? item.factCheck : null;
    if (
      item.hasFactCheck === true ||
      Boolean(fact?.text && String(fact.text).trim()) ||
      Boolean(fc?.summary && String(fc.summary).trim()) ||
      (Array.isArray(fc?.claims) && fc.claims.length > 0)
    ) {
      tagSet.add('fact_checked');
    }

    const bodyText = String(item.text ?? item.summary ?? '');
    const hasImagesMap = Boolean(
      item.images && typeof item.images === 'object' && Object.keys(item.images).length > 0
    );
    if (item.hasVisuals === true || hasImagesMap || HISTORY_VISUAL_MARKER_RE.test(bodyText)) {
      tagSet.add('has_visuals');
    }

    return HISTORY_VALID_TAG_IDS.filter((id) => tagSet.has(id));
  }

  function computeHistoryFacetCounts(items) {
    const list = Array.isArray(items) ? items : [];
    const counts = {
      total: list.length,
      modes: {
        all: list.length,
        summary: 0,
        transcript: 0,
        podcast: 0
      },
      tags: {
        starred: 0,
        has_qa: 0,
        fact_checked: 0,
        has_visuals: 0
      },
      personas: {}
    };

    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const mode = normalizeHistoryModeValue(item.mode);
      counts.modes[mode] = (counts.modes[mode] || 0) + 1;

      const personaKey = item.persona ? normalizeSummaryPersona(item.persona) : '';
      if (personaKey) {
        counts.personas[personaKey] = (counts.personas[personaKey] || 0) + 1;
      }

      const tags = extractHistoryItemTags(item);
      for (const tag of tags) {
        counts.tags[tag] = (counts.tags[tag] || 0) + 1;
      }
    }

    return counts;
  }

  function buildClippedHistoryMatchSnippet(rawText, token, prefix = '') {
    const clean = String(rawText || '').replace(/\s+/g, ' ').trim();
    if (!clean) return '';
    const idx = token ? clean.toLowerCase().indexOf(token) : 0;
    if (idx <= 24) {
      const clipped = clean.length > 96 ? `${clean.slice(0, 95).trimEnd()}…` : clean;
      return `${prefix}${clipped}`;
    }
    const start = Math.max(0, idx - 24);
    const end = Math.min(clean.length, start + 94);
    return `${prefix}${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`;
  }

  function hasActiveHistoryFilters(options) {
    if (!options || typeof options !== 'object') return false;
    if (String(options.query || '').trim().length > 0) return true;
    const mode = String(options.mode || 'all').trim().toLowerCase();
    if (mode && mode !== 'all') return true;
    const persona = String(options.persona || 'all').trim().toLowerCase();
    if (persona && persona !== 'all') return true;
    if (normalizeHistoryFilterTags(options.tags).length > 0) return true;
    if (options.sortBy && normalizeHistorySortOrder(options.sortBy) !== 'newest') return true;
    return false;
  }

  function filterHistoryItems(items, options) {
    const list = Array.isArray(items) ? items : [];
    const rawQuery = String(options?.query || '').trim().toLowerCase();
    const tokens = rawQuery ? rawQuery.split(/\s+/).filter(Boolean) : [];
    const modeFilter = String(options?.mode || 'all').trim().toLowerCase();
    const personaRaw = String(options?.persona || 'all').trim().toLowerCase();
    const personaFilter = personaRaw && personaRaw !== 'all' ? normalizeSummaryPersona(personaRaw) : 'all';
    const requiredTags = normalizeHistoryFilterTags(options?.tags);

    const out = [];

    for (let i = 0; i < list.length; i++) {
      const item = list[i];
      if (!item || typeof item !== 'object') continue;

      const itemMode = normalizeHistoryModeValue(item.mode);
      if (modeFilter && modeFilter !== 'all' && itemMode !== modeFilter) {
        continue;
      }

      const itemPersona = item.persona ? normalizeSummaryPersona(item.persona) : '';
      if (personaFilter !== 'all' && itemPersona !== personaFilter) {
        continue;
      }

      const tags = extractHistoryItemTags(item);
      if (requiredTags.length > 0 && !requiredTags.every((t) => tags.includes(t))) {
        continue;
      }

      if (tokens.length === 0) {
        out.push({
          item,
          tags,
          matchedIn: [],
          qaSnippet: '',
          matchScore: 0,
          _origIdx: i
        });
        continue;
      }

      const titleLower = String(item.title || '').toLowerCase();
      const channelLower = String(item.channel || '').toLowerCase();
      const contentLower = [item.text, item.summary, item.transcript]
        .filter((v) => typeof v === 'string' && v.trim())
        .join('\n')
        .toLowerCase();
      const notesText = Array.isArray(item.notes)
        ? item.notes
            .map((n) => (typeof n === 'string' ? n : String(n?.text || '')))
            .filter(Boolean)
            .join('\n')
        : '';
      const metaLower = [item.model, item.persona, item.mode, notesText]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      const turns = collectNormalizedHistoryTurns(item);
      const qaLower = turns.map((t) => t.allVersionsText).join('\n').toLowerCase();
      const tagTextLower = tags
        .map((id) => HISTORY_FILTER_TAGS.find((d) => d.id === id)?.label || id)
        .join(' ')
        .toLowerCase();

      let allTokensMatch = true;
      const matchedSources = new Set();
      let matchScore = 0;

      for (const token of tokens) {
        let tokenMatched = false;
        if (titleLower.includes(token)) {
          tokenMatched = true;
          matchedSources.add('title');
          matchScore += 60;
        }
        if (qaLower.includes(token)) {
          tokenMatched = true;
          matchedSources.add('qa');
          matchScore += 42;
        }
        if (channelLower.includes(token)) {
          tokenMatched = true;
          matchedSources.add('channel');
          matchScore += 30;
        }
        if (contentLower.includes(token)) {
          tokenMatched = true;
          matchedSources.add('content');
          matchScore += 22;
        }
        if (metaLower.includes(token) || tagTextLower.includes(token)) {
          tokenMatched = true;
          matchedSources.add('model');
          matchScore += 14;
        }
        if (!tokenMatched) {
          allTokensMatch = false;
          break;
        }
      }

      if (!allTokensMatch) {
        continue;
      }

      if (rawQuery.includes(' ')) {
        if (titleLower.includes(rawQuery)) matchScore += 35;
        else if (qaLower.includes(rawQuery)) matchScore += 25;
        else if (contentLower.includes(rawQuery)) matchScore += 15;
      }

      let qaSnippet = '';
      if (matchedSources.has('qa') && turns.length > 0) {
        const sortedTurns = turns.slice().sort((a, b) => Number(b.starred) - Number(a.starred));
        for (const turn of sortedTurns) {
          const qHit = tokens.find((tk) => turn.q.toLowerCase().includes(tk));
          if (qHit) {
            qaSnippet = buildClippedHistoryMatchSnippet(turn.q, qHit, turn.starred ? '★ Q: ' : 'Q: ');
            break;
          }
          const aHit = tokens.find((tk) => turn.allVersionsText.toLowerCase().includes(tk));
          if (aHit) {
            qaSnippet = buildClippedHistoryMatchSnippet(
              turn.a || turn.allVersionsText,
              aHit,
              turn.starred ? '★ A: ' : 'A: '
            );
            break;
          }
        }
      }

      out.push({
        item,
        tags,
        matchedIn: Array.from(matchedSources),
        qaSnippet,
        matchScore,
        _origIdx: i
      });
    }

    if (tokens.length > 0) {
      out.sort((a, b) => b.matchScore - a.matchScore || a._origIdx - b._origIdx);
    }

    return out.map(({ _origIdx, ...rest }) => rest);
  }
