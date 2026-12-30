  // --- COMMAND PALETTE & KEYBOARD SHORTCUTS OVERLAY HELPERS ---
  const COMMAND_PALETTE_CATEGORY_LABELS = Object.freeze({
    navigation: 'Navigation',
    window: 'Active Window',
    playback: 'Audio & Playback',
    export: 'Export & Copy',
    templates: 'Prompt Templates',
    settings: 'Settings & Help'
  });

  const DEFAULT_KEYBOARD_SHORTCUTS = Object.freeze([
    Object.freeze({ id: 'open-palette', keys: ['Ctrl / ⌘', 'K'], action: 'Open Command Palette', scope: 'Global', platform: 'all' }),
    Object.freeze({ id: 'open-shortcuts', keys: ['?'], action: 'Show Keyboard Shortcuts', scope: 'Global', platform: 'all' }),
    Object.freeze({ id: 'toggle-chat', keys: ['Alt', 'Shift', 'C'], action: 'Toggle AI Chat Drawer', scope: 'Global', platform: 'simulator' }),
    Object.freeze({ id: 'escape-dismiss', keys: ['Esc'], action: 'Close top dialog, popover, search, or minimize window', scope: 'Overlays & Dialogs', platform: 'all' }),
    Object.freeze({ id: 'history-list-nav', keys: ['↑', '↓', 'Enter'], action: 'Navigate History list and reopen selected summary', scope: 'Overlays & Dialogs', platform: 'all' }),
    Object.freeze({ id: 'composer-send', keys: ['Enter'], action: 'Send follow-up question from composer', scope: 'Overlays & Dialogs', platform: 'all' }),
    Object.freeze({ id: 'tts-toggle', keys: ['Space'], action: 'Play / Pause summary TTS or podcast episode', scope: 'Window & TTS', platform: 'all' }),
    Object.freeze({ id: 'tts-step', keys: ['←', '→'], action: 'Rewind / Skip sentence or previous / next podcast turn', scope: 'Window & TTS', platform: 'all' }),
    Object.freeze({ id: 'tts-volume', keys: ['↑', '↓'], action: 'Increase / Decrease TTS volume by 10%', scope: 'Window & TTS', platform: 'all' }),
    Object.freeze({ id: 'tts-mute', keys: ['M'], action: 'Mute / Unmute TTS audio', scope: 'Window & TTS', platform: 'all' }),
    Object.freeze({ id: 'tts-speed', keys: ['S'], action: 'Cycle TTS playback speed', scope: 'Window & TTS', platform: 'all' }),
    Object.freeze({ id: 'tts-pitch', keys: ['P', 'Shift+P'], action: 'Adjust TTS voice pitch up / down', scope: 'Window & TTS', platform: 'all' }),
    Object.freeze({ id: 'podcast-turn-play', keys: ['Enter', 'Space'], action: 'Play focused podcast dialogue turn', scope: 'Podcast Studio', platform: 'all' }),
    Object.freeze({ id: 'podcast-search-esc', keys: ['Esc'], action: 'Clear podcast dialogue search filter', scope: 'Podcast Studio', platform: 'all' })
  ]);

  const DEFAULT_COMMAND_PALETTE_ITEMS = Object.freeze([
    Object.freeze({ id: 'open-history', title: 'Open History & Saved Summaries', description: 'Browse, search, and filter cached summaries', category: 'navigation', keywords: ['archive', 'recent', 'past', 'filter', 'tags'], platform: 'all' }),
    Object.freeze({ id: 'open-settings', title: 'Open Settings', description: 'Configure API keys, models, voices, and themes', category: 'settings', keywords: ['preferences', 'keys', 'theme', 'voice', 'options'], platform: 'all' }),
    Object.freeze({ id: 'open-quick-menu', title: 'Open Quick Menu', description: 'Toggle the quick launcher for summaries and controls', category: 'navigation', keywords: ['menu', 'launcher', 'toolbar'], platform: 'all' }),
    Object.freeze({ id: 'open-shortcuts', title: 'Keyboard Shortcuts', description: 'View all global, audio, and podcast shortcuts', category: 'settings', shortcut: '?', keywords: ['help', 'hotkeys', 'keys', 'cheatsheet'], platform: 'all' }),
    Object.freeze({ id: 'toggle-theme', title: 'Toggle Light / Dark Theme', description: 'Switch between light and dark surface appearance', category: 'settings', keywords: ['appearance', 'mode', 'night', 'day', 'color'], platform: 'all' }),
    Object.freeze({ id: 'toggle-readability', title: 'Toggle Readability Mode', description: 'Focus view with typography controls for the active summary', category: 'window', keywords: ['reader', 'focus', 'font', 'distraction'], platform: 'all' }),
    Object.freeze({ id: 'toggle-playback', title: 'Play / Pause Audio', description: 'Control summary TTS or podcast playback in the active window', category: 'playback', shortcut: 'Space', keywords: ['tts', 'listen', 'speak', 'podcast', 'stop'], platform: 'all' }),
    Object.freeze({ id: 'switch-summary', title: 'Switch to Summary View', description: 'Show the structured video summary in the active window', category: 'window', keywords: ['mode', 'brief', 'takeaways'], platform: 'all' }),
    Object.freeze({ id: 'switch-transcript', title: 'Switch to Transcript View', description: 'Show the searchable timestamped transcript', category: 'window', keywords: ['mode', 'captions', 'subtitles', 'search'], platform: 'all' }),
    Object.freeze({ id: 'switch-podcast', title: 'Switch to Podcast Studio', description: 'Open the interactive multi-host audio overview', category: 'window', keywords: ['mode', 'hosts', 'waveform', 'dialogue'], platform: 'all' }),
    Object.freeze({ id: 'export-markdown', title: 'Export Active Summary (.md)', description: 'Download Obsidian-ready Markdown for the active window', category: 'export', keywords: ['download', 'obsidian', 'notes', 'script'], platform: 'all' }),
    Object.freeze({ id: 'export-json', title: 'Export Active Summary (.json)', description: 'Download structured JSON data for the active window', category: 'export', keywords: ['download', 'backup', 'data'], platform: 'all' }),
    Object.freeze({ id: 'toggle-chat', title: 'Toggle AI Chat Drawer', description: 'Open or close the side-panel chat assistant', category: 'navigation', shortcut: 'Alt+Shift+C', keywords: ['drawer', 'chat', 'ask'], platform: 'simulator' }),
    Object.freeze({ id: 'copy-userscript', title: 'Copy Userscript Source', description: 'Copy the latest bundled .user.js to your clipboard', category: 'export', keywords: ['install', 'tampermonkey', 'violentmonkey'], platform: 'simulator' }),
    Object.freeze({ id: 'tab-simulator', title: 'Go to Simulator Tab', description: 'Inspect the interactive YouTube feed simulator', category: 'navigation', keywords: ['feed', 'home', 'cards'], platform: 'simulator' }),
    Object.freeze({ id: 'tab-code', title: 'Go to Userscript Source Tab', description: 'Browse the bundled userscript code', category: 'navigation', keywords: ['source', 'script', 'code'], platform: 'simulator' }),
    Object.freeze({ id: 'tab-tests', title: 'Go to Tests Tab', description: 'Review unit and acceptance test suites', category: 'navigation', keywords: ['qa', 'suite', 'checks'], platform: 'simulator' }),
    Object.freeze({ id: 'tab-docs', title: 'Go to Architecture Tab', description: 'Read system architecture and feature documentation', category: 'navigation', keywords: ['docs', 'overview', 'design'], platform: 'simulator' })
  ]);

  function filterCommandPaletteItems(items, rawQuery, options = {}) {
    const list = Array.isArray(items) ? items : [];
    const platform = options.platform || 'all';
    const category = options.category || 'all';
    const q = String(rawQuery || '').trim().toLowerCase();
    const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

    const eligible = list.filter((item) => {
      if (!item || !item.id || !item.title) return false;
      if (platform !== 'all' && item.platform && item.platform !== 'all' && item.platform !== platform) {
        return false;
      }
      if (category !== 'all' && item.category !== category) {
        return false;
      }
      return true;
    });

    if (tokens.length === 0) {
      return eligible.slice();
    }

    const scored = [];
    for (let i = 0; i < eligible.length; i++) {
      const item = eligible[i];
      const titleLower = item.title.toLowerCase();
      const descLower = String(item.description || '').toLowerCase();
      const catLower = String(item.category || '').toLowerCase();
      const shortcutLower = String(item.shortcut || '').toLowerCase();
      const keywordsLower = Array.isArray(item.keywords) ? item.keywords.join(' ').toLowerCase() : '';
      const haystack = `${titleLower} ${descLower} ${catLower} ${shortcutLower} ${keywordsLower}`;

      let matchesAll = true;
      let score = 0;
      for (const token of tokens) {
        if (!haystack.includes(token)) {
          matchesAll = false;
          break;
        }
        if (titleLower.startsWith(token)) score += 10;
        else if (titleLower.includes(token)) score += 6;
        else if (keywordsLower.includes(token)) score += 4;
        else if (shortcutLower.includes(token)) score += 3;
        else score += 1;
      }
      if (matchesAll) {
        scored.push({ item, score, index: i });
      }
    }

    scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
    return scored.map((s) => s.item);
  }

  function resolveCommandPaletteShortcut(ev) {
    if (!ev || ev.isComposing) return 'none';
    const key = String(ev.key || '');
    const code = String(ev.code || '');
    const lowerKey = key.toLowerCase();

    if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && (lowerKey === 'k' || code === 'KeyK')) {
      return 'toggle_palette';
    }

    if (
      !ev.ctrlKey &&
      !ev.metaKey &&
      !ev.altKey &&
      !ev.isEditable &&
      !ev.hasBlockingOverlay &&
      (key === '?' || (code === 'Slash' && ev.shiftKey))
    ) {
      return 'open_shortcuts';
    }

    return 'none';
  }

  function groupKeyboardShortcutsByScope(shortcuts, platform = 'all') {
    const list = Array.isArray(shortcuts) ? shortcuts : [];
    const order = ['Global', 'Window & TTS', 'Podcast Studio', 'Overlays & Dialogs'];
    const map = new Map();
    for (const sc of order) {
      map.set(sc, []);
    }
    for (const entry of list) {
      if (!entry) continue;
      if (platform !== 'all' && entry.platform && entry.platform !== 'all' && entry.platform !== platform) {
        continue;
      }
      const bucket = map.get(entry.scope);
      if (bucket) {
        bucket.push(entry);
      }
    }
    return order
      .map((scope) => ({ scope, items: map.get(scope) || [] }))
      .filter((group) => group.items.length > 0);
  }

  const COMMAND_PALETTE_MAX_RECENT = 5;
  const COMMAND_PALETTE_MAX_PINNED = 12;

  function dedupeCommandIds(raw, max, validSet) {
    if (!Array.isArray(raw)) return [];
    const seen = new Set();
    const out = [];
    for (const entry of raw) {
      if (typeof entry !== 'string') continue;
      const id = entry.trim();
      if (!id || seen.has(id)) continue;
      if (validSet && !validSet.has(id)) continue;
      seen.add(id);
      out.push(id);
      if (out.length >= max) break;
    }
    return out;
  }

  function normalizeCommandPalettePrefs(raw, validIds) {
    const obj = raw && typeof raw === 'object' ? raw : {};
    const validSet = Array.isArray(validIds) && validIds.length > 0 ? new Set(validIds) : null;
    return {
      pinnedIds: dedupeCommandIds(obj.pinnedIds, COMMAND_PALETTE_MAX_PINNED, validSet),
      recentIds: dedupeCommandIds(obj.recentIds, COMMAND_PALETTE_MAX_RECENT, validSet)
    };
  }

  function recordRecentCommandAction(prefs, commandId, maxRecent = COMMAND_PALETTE_MAX_RECENT) {
    const current = normalizeCommandPalettePrefs(prefs);
    const id = String(commandId || '').trim();
    if (!id) return current;
    const limit = Math.max(1, Math.floor(maxRecent || COMMAND_PALETTE_MAX_RECENT));
    return {
      pinnedIds: current.pinnedIds,
      recentIds: [id, ...current.recentIds.filter((x) => x !== id)].slice(0, limit)
    };
  }

  function togglePinnedCommandAction(prefs, commandId, maxPinned = COMMAND_PALETTE_MAX_PINNED) {
    const current = normalizeCommandPalettePrefs(prefs);
    const id = String(commandId || '').trim();
    if (!id) return current;
    if (current.pinnedIds.includes(id)) {
      return {
        pinnedIds: current.pinnedIds.filter((x) => x !== id),
        recentIds: current.recentIds
      };
    }
    const limit = Math.max(1, Math.floor(maxPinned || COMMAND_PALETTE_MAX_PINNED));
    return {
      pinnedIds: [id, ...current.pinnedIds].slice(0, limit),
      recentIds: current.recentIds
    };
  }

  function buildCommandPaletteSections(items, rawQuery, prefs, options = {}) {
    const filtered = filterCommandPaletteItems(items, rawQuery, options);
    const normalized = normalizeCommandPalettePrefs(prefs);
    const q = String(rawQuery || '').trim();

    if (q.length > 0) {
      const pinnedSet = new Set(normalized.pinnedIds);
      const boosted = filtered
        .map((item, index) => ({ item, pinnedRank: pinnedSet.has(item.id) ? 0 : 1, index }))
        .sort((a, b) => (a.pinnedRank !== b.pinnedRank ? a.pinnedRank - b.pinnedRank : a.index - b.index))
        .map((entry) => entry.item);
      return {
        sections: boosted.length > 0 ? [{ id: 'results', label: 'Matching Actions', items: boosted }] : [],
        flatItems: boosted
      };
    }

    const byId = new Map();
    for (const item of filtered) {
      byId.set(item.id, item);
    }

    const pinnedItems = [];
    const used = new Set();
    for (const id of normalized.pinnedIds) {
      const match = byId.get(id);
      if (match && !used.has(id)) {
        pinnedItems.push(match);
        used.add(id);
      }
    }

    const recentItems = [];
    for (const id of normalized.recentIds) {
      const match = byId.get(id);
      if (match && !used.has(id)) {
        recentItems.push(match);
        used.add(id);
      }
    }

    const restItems = filtered.filter((item) => !used.has(item.id));
    const sections = [];
    if (pinnedItems.length > 0) {
      sections.push({ id: 'pinned', label: 'Pinned Favorites', items: pinnedItems });
    }
    if (recentItems.length > 0) {
      sections.push({ id: 'recent', label: 'Recent Actions', items: recentItems });
    }
    if (restItems.length > 0) {
      sections.push({
        id: 'all',
        label: pinnedItems.length > 0 || recentItems.length > 0 ? 'All Actions' : 'Available Actions',
        items: restItems
      });
    }

    return {
      sections,
      flatItems: sections.flatMap((section) => section.items)
    };
  }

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


