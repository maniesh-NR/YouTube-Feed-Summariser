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
