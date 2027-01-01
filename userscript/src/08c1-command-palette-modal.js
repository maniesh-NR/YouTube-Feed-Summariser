  // --- COMMAND PALETTE & KEYBOARD SHORTCUTS OVERLAY (Trusted-Types-Safe DOM) ---
  const COMMAND_PALETTE_PREFS_STORAGE_KEY = 'yt_command_palette_prefs';

  function getUserscriptCommandPaletteItems() {
    const custom = typeof getCustomPromptTemplates === 'function' ? getCustomPromptTemplates() : [];
    const activeId = typeof getActivePromptTemplateId === 'function' ? getActivePromptTemplateId() : '';
    if (typeof buildCommandPaletteItemsWithTemplates === 'function') {
      return buildCommandPaletteItemsWithTemplates(DEFAULT_COMMAND_PALETTE_ITEMS, custom, activeId);
    }
    return DEFAULT_COMMAND_PALETTE_ITEMS.slice();
  }

  function loadUserscriptCommandPalettePrefs() {
    const validIds = getUserscriptCommandPaletteItems().map((i) => i.id);
    try {
      const raw = typeof safeGmGet === 'function' ? safeGmGet(COMMAND_PALETTE_PREFS_STORAGE_KEY, null) : null;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return normalizeCommandPalettePrefs(parsed, validIds);
    } catch (_) {
      return { pinnedIds: [], recentIds: [] };
    }
  }

  function saveUserscriptCommandPalettePrefs(nextPrefs) {
    const validIds = getUserscriptCommandPaletteItems().map((i) => i.id);
    const normalized = normalizeCommandPalettePrefs(nextPrefs, validIds);
    try {
      if (typeof safeGmSet === 'function') {
        safeGmSet(COMMAND_PALETTE_PREFS_STORAGE_KEY, normalized);
      }
    } catch (_) {}
    return normalized;
  }

  function executeUserscriptCommandPaletteAction(commandId) {
    const win = maximizedWindow || null;
    switch (commandId) {
      case 'open-history':
        if (typeof openHistoryDialog === 'function') openHistoryDialog();
        return;
      case 'open-settings':
        if (typeof openSettingsDialog === 'function') openSettingsDialog();
        return;
      case 'open-quick-menu':
        if (typeof openQuickMenuWindow === 'function') openQuickMenuWindow();
        return;
      case 'open-shortcuts':
        openKeyboardShortcutsDialog();
        return;
      case 'toggle-theme': {
        const cur = typeof getAppThemeMode === 'function' ? getAppThemeMode() : 'dark';
        const isLight = cur === 'light' || (cur === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: light)')?.matches);
        const nextMode = isLight ? 'dark' : 'light';
        if (typeof setAppThemeMode === 'function') setAppThemeMode(nextMode);
        if (typeof announceLive === 'function') announceLive(`Theme switched to ${nextMode}`);
        return;
      }
      case 'toggle-readability':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        win.toggleReadability();
        return;
      case 'toggle-playback':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary or podcast window first');
          return;
        }
        if (win.mode === 'podcast' && typeof win.togglePodcastPlayback === 'function') {
          win.togglePodcastPlayback();
        } else if (typeof win.toggleTts === 'function') {
          win.toggleTts();
        }
        return;
      case 'switch-summary':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        if (win.mode !== 'summary') {
          if (typeof win.stopPodcastPlayback === 'function') win.stopPodcastPlayback();
          win.mode = 'summary';
          win.onModeOrSourceChanged();
        }
        return;
      case 'switch-transcript':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        if (win.mode !== 'transcript') {
          if (typeof win.stopPodcastPlayback === 'function') win.stopPodcastPlayback();
          win.mode = 'transcript';
          win.onModeOrSourceChanged();
        }
        return;
      case 'switch-podcast':
        if (!win) {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        if (typeof win.switchToPodcastMode === 'function') win.switchToPodcastMode();
        return;
      case 'export-markdown':
        if (!win || typeof win.exportAsMarkdown !== 'function') {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        win.exportAsMarkdown();
        return;
      case 'export-json':
        if (!win || typeof win.exportAsJson !== 'function') {
          if (typeof announceLive === 'function') announceLive('Open a summary window first');
          return;
        }
        win.exportAsJson();
        return;
      default: {
        if (typeof parsePromptTemplateCommandId === 'function') {
          const parsedTpl = parsePromptTemplateCommandId(commandId);
          if (parsedTpl.matched) {
            const nextId = typeof setActivePromptTemplateId === 'function'
              ? setActivePromptTemplateId(parsedTpl.templateId)
              : '';
            const activeTpl = typeof resolveActivePromptTemplate === 'function'
              ? resolveActivePromptTemplate(nextId, typeof getCustomPromptTemplates === 'function' ? getCustomPromptTemplates() : [])
              : null;
            if (typeof announceLive === 'function') {
              announceLive(
                activeTpl
                  ? `Prompt template switched to ${activeTpl.label}`
                  : 'Prompt template reset to Default'
              );
            }
          }
        }
        return;
      }
    }
  }

  function closeCommandPaletteDialog() {
    const existing = modalsContainer?.querySelector('.yt-cmd-palette-scrim');
    if (existing) {
      if (typeof existing._ytaisClose === 'function') {
        existing._ytaisClose();
      } else {
        existing.remove();
        if (typeof pruneDisconnectedOverlays === 'function') pruneDisconnectedOverlays();
      }
    }
  }

  function closeKeyboardShortcutsDialog() {
    const existing = modalsContainer?.querySelector('.yt-shortcuts-scrim');
    if (existing) {
      if (typeof existing._ytaisClose === 'function') {
        existing._ytaisClose();
      } else {
        existing.remove();
        if (typeof pruneDisconnectedOverlays === 'function') pruneDisconnectedOverlays();
      }
    }
  }
