  const PROMPT_TEMPLATE_COMMAND_PREFIX = 'apply-template:';

  function buildPromptTemplateCommandItems(customTemplates, activeTemplateId) {
    const custom = typeof normalizeCustomPromptTemplates === 'function'
      ? normalizeCustomPromptTemplates(customTemplates)
      : [];
    const active = typeof resolveActivePromptTemplate === 'function'
      ? resolveActivePromptTemplate(activeTemplateId || '', custom)
      : null;
    const activeId = active ? active.id : '';
    const builtIns = Array.isArray(BUILTIN_PROMPT_TEMPLATES) ? BUILTIN_PROMPT_TEMPLATES : [];

    const items = [
      {
        id: `${PROMPT_TEMPLATE_COMMAND_PREFIX}default`,
        title: 'Reset Prompt Template to Default',
        description: !activeId
          ? '(Active) Use standard summary instructions with no extra template'
          : 'Clear the active template and restore standard summary instructions',
        category: 'templates',
        keywords: ['template', 'prompt', 'preset', 'default', 'reset', 'clear', 'standard'],
        platform: 'all'
      }
    ];

    for (const tpl of builtIns) {
      const isActive = activeId === tpl.id;
      items.push({
        id: `${PROMPT_TEMPLATE_COMMAND_PREFIX}${tpl.id}`,
        title: `Use Template: ${tpl.label}`,
        description: `${isActive ? '(Active) ' : ''}${tpl.description || 'Apply built-in quick preset template'}`,
        category: 'templates',
        keywords: ['template', 'prompt', 'preset', 'quick', tpl.id, tpl.label.toLowerCase()],
        platform: 'all'
      });
    }

    for (const tpl of custom) {
      const isActive = activeId === tpl.id;
      items.push({
        id: `${PROMPT_TEMPLATE_COMMAND_PREFIX}${tpl.id}`,
        title: `Use Template: ${tpl.label}`,
        description: `${isActive ? '(Active) ' : ''}${tpl.description || 'Apply custom summary prompt template'}`,
        category: 'templates',
        keywords: ['template', 'prompt', 'custom', tpl.id, tpl.label.toLowerCase()],
        platform: 'all'
      });
    }

    return items;
  }

  function parsePromptTemplateCommandId(commandId) {
    const raw = String(commandId || '').trim();
    if (!raw.startsWith(PROMPT_TEMPLATE_COMMAND_PREFIX)) {
      return { matched: false, templateId: '' };
    }
    const suffix = raw.slice(PROMPT_TEMPLATE_COMMAND_PREFIX.length).trim();
    if (!suffix || suffix === 'default') {
      return { matched: true, templateId: '' };
    }
    return { matched: true, templateId: suffix };
  }

  function buildCommandPaletteItemsWithTemplates(baseItems, customTemplates, activeTemplateId) {
    const base = Array.isArray(baseItems) ? baseItems.slice() : [];
    return [...base, ...buildPromptTemplateCommandItems(customTemplates, activeTemplateId)];
  }

  const SETTINGS_CATEGORY_SEARCH_KEYWORDS = Object.freeze({
    appearance: 'appearance theme dark light system accent color wheel pastel hex typography font formatting readability reader sepia sync youtube',
    summaries: 'summaries summary model source video text persona language output auto start prompt template preset custom instructions coordinator decision translate live follow-up',
    titles: 'titles video title generation alt alternative ai clickbait dearrow channel rules exempt force cache clear',
    podcast: 'podcast studio host hosts count voice synthesis mode rate speed audio background minimize',
    transcript_tts: 'transcript tts speech voice engine microphone transcribe translate target language neural browser rate pitch volume skip silence follow along live voice profile',
    history: 'history dock lower-right bottom tab visibility page scope home feed video closed summaries clear archive',
    keys: 'api keys gemini key rename delete custom models refresh reset all export import json backup settings transfer chats'
  });

  function tokenizeSettingsSearch(rawQuery) {
    const q = String(rawQuery || '').trim().toLowerCase();
    return q ? q.split(/\s+/).filter(Boolean) : [];
  }

  function matchesSettingsSearch(haystack, rawQuery) {
    const tokens = tokenizeSettingsSearch(rawQuery);
    if (tokens.length === 0) return true;
    const normalized = String(haystack || '').toLowerCase();
    return tokens.every((tok) => normalized.includes(tok));
  }

  function evaluateSettingsSectionSearch(categoryText, rowTexts, rawQuery) {
    const tokens = tokenizeSettingsSearch(rawQuery);
    const rows = Array.isArray(rowTexts) ? rowTexts : [];
    if (tokens.length === 0) {
      return {
        showSection: true,
        matchedRowCount: rows.length,
        visibleRowIndices: rows.map((_, i) => i),
        matchedByCategoryOnly: false
      };
    }
    const matchedIndices = [];
    for (let i = 0; i < rows.length; i++) {
      if (matchesSettingsSearch(rows[i], rawQuery)) {
        matchedIndices.push(i);
      }
    }
    if (matchedIndices.length > 0) {
      return {
        showSection: true,
        matchedRowCount: matchedIndices.length,
        visibleRowIndices: matchedIndices,
        matchedByCategoryOnly: false
      };
    }
    if (matchesSettingsSearch(categoryText, rawQuery)) {
      return {
        showSection: true,
        matchedRowCount: 0,
        visibleRowIndices: rows.map((_, i) => i),
        matchedByCategoryOnly: true
      };
    }
    return {
      showSection: false,
      matchedRowCount: 0,
      visibleRowIndices: [],
      matchedByCategoryOnly: false
    };
  }

  function formatSettingsSearchSummary(opts) {
    const secs = Math.max(0, Math.floor(opts?.sectionCount || 0));
    const rows = Math.max(0, Math.floor(opts?.matchedRowCount || 0));
    if (!opts?.isSearching) {
      return `${secs} ${secs === 1 ? 'section' : 'sections'}`;
    }
    if (secs === 0) {
      return '0 matches';
    }
    if (rows > 0) {
      return `${rows} ${rows === 1 ? 'match' : 'matches'} · ${secs} ${secs === 1 ? 'section' : 'sections'}`;
    }
    return `${secs} ${secs === 1 ? 'section' : 'sections'}`;
  }

  function splitTextByHighlightTokens(text, rawQuery) {
    const source = String(text ?? '');
    if (!source) return [];
    const q = String(rawQuery || '').trim().toLowerCase();
    const tokens = Array.from(new Set(q ? q.split(/\s+/).filter(Boolean) : []));
    if (tokens.length === 0) return [{ text: source, match: false }];
    const lower = source.toLowerCase();
    const ranges = [];
    for (const tok of tokens) {
      let from = 0;
      while (from < lower.length) {
        const idx = lower.indexOf(tok, from);
        if (idx === -1) break;
        ranges.push([idx, idx + tok.length]);
        from = idx + tok.length;
      }
    }
    if (ranges.length === 0) return [{ text: source, match: false }];
    ranges.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : b[1] - a[1]));
    const merged = [];
    for (const r of ranges) {
      const prev = merged[merged.length - 1];
      if (prev && r[0] <= prev[1]) {
        if (r[1] > prev[1]) prev[1] = r[1];
      } else {
        merged.push([r[0], r[1]]);
      }
    }
    const out = [];
    let cursor = 0;
    for (const r of merged) {
      if (r[0] > cursor) out.push({ text: source.slice(cursor, r[0]), match: false });
      out.push({ text: source.slice(r[0], r[1]), match: true });
      cursor = r[1];
    }
    if (cursor < source.length) out.push({ text: source.slice(cursor), match: false });
    return out;
  }

  function formatShortcutCopyText(entry) {
    if (!entry) return '';
    const action = String(entry.action || '').trim();
    const keys = Array.isArray(entry.keys)
      ? entry.keys.map((k) => String(k || '').trim()).filter(Boolean)
      : [];
    const keysText = keys.join(' + ');
    if (action && keysText) return `${action} (${keysText})`;
    return action || keysText;
  }

  function formatAllShortcutGroupsCopyText(groups) {
    const list = Array.isArray(groups) ? groups : [];
    const blocks = [];
    for (const group of list) {
      if (!group || !Array.isArray(group.items) || group.items.length === 0) continue;
      const lines = group.items
        .map((entry) => formatShortcutCopyText(entry))
        .filter(Boolean)
        .map((line) => `- ${line}`);
      if (lines.length === 0) continue;
      const heading = String(group.scope || '').trim();
      blocks.push(heading ? `${heading}\n${lines.join('\n')}` : lines.join('\n'));
    }
    return blocks.join('\n\n');
  }
