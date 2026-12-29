  // --- KEYBOARD & GLOBAL EVENTS (§2) ---
  function setupKeyboardListeners() {
    window.addEventListener(
      'keydown',
      (e) => {
        if (!e.isTrusted && !window.__yt_test_allow_untrusted_events) return;
        const path = e.composedPath();
        const host = document.getElementById('yt-ai-summary-host');
        const inHost = host && path.includes(host);

        const openOverlays = getConnectedOverlayStackEntries();
        const confirmDialog = modalsContainer?.querySelector('.yt-confirm-dialog-scrim');
        const imageLightbox = modalsContainer?.querySelector('.yt-image-lightbox-scrim');
        const keyDialog = modalsContainer?.querySelector('.yt-key-dialog-scrim');
        const historyDialog = modalsContainer?.querySelector('.yt-history-dialog-scrim');
        const quickMenuDialog = modalsContainer?.querySelector('.yt-quick-menu-scrim');
        const hasActiveModal = Boolean(
          openOverlays.length > 0 || confirmDialog || imageLightbox || keyDialog || historyDialog || quickMenuDialog || maximizedWindow
        );

        // Global Command Palette (Ctrl/Cmd+K) and Keyboard Shortcuts (?) triggers
        if (typeof resolveCommandPaletteShortcut === 'function') {
          const deepTarget = (typeof getDeepActiveElement === 'function' ? getDeepActiveElement() : null) || e.target;
          const tTag = String(deepTarget?.tagName || '').toUpperCase();
          const isTargetEditable = Boolean(
            tTag === 'INPUT' || tTag === 'TEXTAREA' || tTag === 'SELECT' || deepTarget?.isContentEditable
          );
          const hasBlockingOverlay = Boolean(
            confirmDialog || imageLightbox || keyDialog || historyDialog || quickMenuDialog ||
            modalsContainer?.querySelector('.yt-cmd-palette-scrim') ||
            modalsContainer?.querySelector('.yt-shortcuts-scrim')
          );
          const cmdAction = resolveCommandPaletteShortcut({
            key: e.key,
            code: e.code,
            ctrlKey: Boolean(e.ctrlKey),
            metaKey: Boolean(e.metaKey),
            altKey: Boolean(e.altKey),
            shiftKey: Boolean(e.shiftKey),
            isComposing: Boolean(e.isComposing),
            isEditable: isTargetEditable,
            hasBlockingOverlay
          });
          if (cmdAction === 'toggle_palette' && typeof toggleCommandPaletteDialog === 'function') {
            e.preventDefault();
            e.stopImmediatePropagation();
            toggleCommandPaletteDialog();
            return;
          }
          if (cmdAction === 'open_shortcuts' && typeof openKeyboardShortcutsDialog === 'function') {
            e.preventDefault();
            e.stopImmediatePropagation();
            openKeyboardShortcutsDialog();
            return;
          }
        }

        if (inHost || hasActiveModal) {
          if (inHost && e.key !== 'Escape') {
            e.stopImmediatePropagation();
          }

          // Escape key handler: canonical priority via resolveEscapeDismissTarget
          if (e.key === 'Escape') {
            const deepActive = getDeepActiveElement();
            const openPopoverKind = maximizedWindow?.exportMenuEl
              ? 'export'
              : maximizedWindow?.winOverflowMenuEl
              ? 'overflow'
              : null;
            const inInlineTurnEdit = Boolean(
              maximizedWindow &&
              maximizedWindow.editingTurnIdx >= 0 &&
              (deepActive?.classList?.contains('yt-turn-edit-input') || Boolean(maximizedWindow.bodyEl?.querySelector('.yt-turn-edit-input')))
            );
            const inTranscriptSearch = Boolean(
              maximizedWindow &&
              deepActive?.classList?.contains('yt-transcript-search-input') &&
              Boolean(maximizedWindow.transcriptSearchQuery)
            );
            const inRatingNote = Boolean(
              maximizedWindow && deepActive?.classList?.contains('yt-rating-note-input')
            );
            const dismissCmd = resolveEscapeDismissTarget({
              defaultPrevented: Boolean(e.defaultPrevented),
              isComposing: Boolean(e.isComposing),
              activeTagName: deepActive?.tagName || '',
              openOverlays,
              openPopoverKind,
              inInlineTurnEdit,
              inTranscriptSearch,
              hasTranscriptSearchQuery: Boolean(maximizedWindow?.transcriptSearchQuery),
              inRatingNote,
              hasOpenRatingNote: false,
              inReadabilityMode: Boolean(maximizedWindow?.readabilityMode),
              hasActiveWindow: Boolean(maximizedWindow)
            });

            if (dismissCmd.action !== 'ignore') {
              e.preventDefault();
              e.stopImmediatePropagation();
              if (dismissCmd.action === 'close_overlay') {
                const targetEntry = activeOverlayStack.find((it) => it.id === dismissCmd.overlayId) || null;
                if (dismissCmd.overlayId === 'confirm_dialog' || targetEntry?.tier === 'confirm_dialog') {
                  closeActiveConfirmDialog(false);
                } else if (dismissCmd.overlayId === 'lightbox' || targetEntry?.tier === 'lightbox') {
                  closeImageLightbox();
                } else if (targetEntry && typeof targetEntry.closeFn === 'function') {
                  targetEntry.closeFn();
                } else if (targetEntry?.scrimEl && typeof targetEntry.scrimEl._ytaisClose === 'function') {
                  targetEntry.scrimEl._ytaisClose();
                } else if (targetEntry?.scrimEl) {
                  targetEntry.scrimEl.remove();
                  pruneDisconnectedOverlays();
                }
              } else if (dismissCmd.action === 'close_popover' && maximizedWindow) {
                maximizedWindow.closeWindowPopovers({ restoreFocus: true });
              } else if (dismissCmd.action === 'cancel_turn_edit' && maximizedWindow) {
                const prevIdx = maximizedWindow.editingTurnIdx;
                maximizedWindow.editingTurnIdx = -1;
                maximizedWindow.renderBody({ restoreTurnEditBtnIdx: prevIdx });
              } else if (dismissCmd.action === 'clear_transcript_search' && maximizedWindow) {
                maximizedWindow.transcriptSearchQuery = '';
                const sIn = maximizedWindow.bodyEl?.querySelector('.yt-transcript-search-input');
                if (sIn) sIn.value = '';
                maximizedWindow.clearBtnVisible();
                maximizedWindow.refreshTranscriptBody();
                sIn?.focus?.();
              } else if (dismissCmd.action === 'close_rating_note' && maximizedWindow) {
                const bar = deepActive?.closest?.('.yt-rating-bar');
                const noteWrap = bar?.querySelector('.yt-rating-note-wrap');
                if (noteWrap) noteWrap.style.display = 'none';
                const focusBack = bar?.querySelector('.yt-rating-down-btn, .yt-rating-up-btn');
                focusBack?.focus?.();
              } else if (dismissCmd.action === 'exit_readability' && maximizedWindow) {
                maximizedWindow.toggleReadability();
              } else if (dismissCmd.action === 'minimize_window' && maximizedWindow) {
                maximizedWindow.minimize();
              }
              return;
            }
            if (inHost) {
              e.stopImmediatePropagation();
            }
          }

          // Enter in follow-up textarea sends
          if (inHost && e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
            const active = shadowRoot?.activeElement;
            if (active && active.classList.contains('yt-composer-textarea')) {
              e.preventDefault();
              e.stopImmediatePropagation();
              if (maximizedWindow) {
                maximizedWindow.sendFollowUp();
              }
              return;
            }
          }

          // Global Media Keyboard Shortcuts for Active Summary Window (isolated by window mode)
          if (maximizedWindow && !confirmDialog) {
            const activeEl = shadowRoot?.activeElement || document.activeElement;
            const isEditable = activeEl && (
              activeEl.tagName === 'INPUT' ||
              activeEl.tagName === 'TEXTAREA' ||
              activeEl.tagName === 'SELECT' ||
              Boolean(activeEl.isContentEditable) ||
              activeEl.getAttribute?.('contenteditable') === 'true'
            );
            const isWindowHandleFocused = Boolean(
              activeEl?.classList?.contains('yt-resize-handle') ||
              activeEl?.classList?.contains('yt-win-drag-grip')
            );
            const cmd = resolveWindowKeyboardShortcut({
              mode: maximizedWindow.mode,
              key: e.key,
              code: e.code,
              isEditable: Boolean(isEditable),
              isWindowHandleFocused,
              hasOpenDialog: Boolean(openOverlays.length > 0 || confirmDialog || imageLightbox || keyDialog || historyDialog || quickMenuDialog),
              ctrlKey: Boolean(e.ctrlKey),
              metaKey: Boolean(e.metaKey),
              altKey: Boolean(e.altKey),
              hasPodcastEpisode: Boolean(maximizedWindow.podcastEpisode?.turns?.length)
            });

            if (cmd.target === 'podcast') {
              e.preventDefault();
              e.stopPropagation();
              e.stopImmediatePropagation();
              if (cmd.action === 'toggle') {
                maximizedWindow.togglePodcastPlayback();
              } else if (cmd.action === 'step_turn') {
                maximizedWindow.stepPodcastTurn(cmd.delta || 0);
              }
              return;
            }

            if (cmd.target === 'tts') {
              e.preventDefault();
              e.stopPropagation();
              e.stopImmediatePropagation();
              if (cmd.action === 'toggle') {
                maximizedWindow.toggleTts();
              } else if (cmd.action === 'rewind') {
                maximizedWindow.rewindTts(cmd.seconds || 5);
              } else if (cmd.action === 'skip') {
                maximizedWindow.skipTts(cmd.seconds || 5);
              } else if (cmd.action === 'volume_up') {
                const newVol = Math.min(1.0, Math.round((maximizedWindow.ttsVolume + 0.1) * 10) / 10);
                maximizedWindow.setTtsVolume(newVol);
                maximizedWindow.showTtsFeedback(`🔊 Volume: ${Math.round(newVol * 100)}%`);
              } else if (cmd.action === 'volume_down') {
                const newVol = Math.max(0.0, Math.round((maximizedWindow.ttsVolume - 0.1) * 10) / 10);
                maximizedWindow.setTtsVolume(newVol);
                maximizedWindow.showTtsFeedback(`🔉 Volume: ${Math.round(newVol * 100)}%`);
              } else if (cmd.action === 'rate_step') {
                maximizedWindow.stepTtsRate(cmd.delta || 0);
              } else if (cmd.action === 'pitch_step') {
                const nextPitch = clampPitch(Math.round(((maximizedWindow.ttsPitch || 1.0) + (cmd.delta || 0)) * 100) / 100);
                maximizedWindow.setTtsPitch(nextPitch);
                maximizedWindow.showTtsFeedback(`🎵 Pitch: ${nextPitch.toFixed(2)}x`);
              } else if (cmd.action === 'mute') {
                maximizedWindow.toggleTtsMute();
              }
              return;
            }
          }
        }
      },
      true
    );

    window.addEventListener(
      'keyup',
      (e) => {
        if (!e.isTrusted) return;
        const host = document.getElementById('yt-ai-summary-host');
        if (host && e.composedPath().includes(host)) {
          e.stopImmediatePropagation();
        }
      },
      true
    );

    window.addEventListener(
      'keypress',
      (e) => {
        if (!e.isTrusted) return;
        const host = document.getElementById('yt-ai-summary-host');
        if (host && e.composedPath().includes(host)) {
          e.stopImmediatePropagation();
        }
      },
      true
    );
  }

  // --- CROSS-TAB SYNC & DOM RESTORATION (§4) ---
  function syncFromStorage(videoId) {
    if (!videoId) return;
    const meta = GM_getValue('win:' + videoId, null);
    if (!meta) {
      if (activeWindows.has(videoId)) {
        const win = activeWindows.get(videoId);
        win.close(true);
      }
      return;
    }

    if (activeWindows.has(videoId)) {
      const win = activeWindows.get(videoId);
      if (win.closed) return;
      win.status = meta.status;
      win.busy = meta.busy;
      win.owner = meta.owner;
      win.hb = meta.hb;
      win.jobId = meta.jobId;
      win.errMsg = meta.errMsg;
      win.errCode = meta.errCode;
      win.modelId = meta.modelId;
      win.keyId = meta.keyId;
      win.opts = meta.opts;
      win.notes = meta.notes || [];

      // Check if remote job done, reload cache
      if (meta.status === 'done') {
        const cached = readCache(videoId, win.mode, win.source, true, win.getSummaryPersona());
        if (cached) win.loadFromCache(cached);
      }

      if (meta.status === 'done' && (maximizedWindow !== win || document.hidden)) {
        win.unread = true;
      } else {
        win.unread = Boolean(meta.unread);
      }

      win.renderAll();
    } else {
      const win = new SummaryWindow(videoId, meta.title, Object.assign({}, meta, { isOpen: false }));
      const cached = readCache(videoId, win.mode, win.source, true, win.getSummaryPersona());
      if (cached) win.loadFromCache(cached);
      win.renderDockTab();
    }
  }

  function resyncAllWindows() {
    const all = GM_listValues();
    const winKeys = all.filter((k) => k.startsWith('win:'));
    const ids = winKeys.map((k) => k.slice(4));

    for (const id of ids) {
      syncFromStorage(id);
    }
    for (const [id, win] of activeWindows) {
      if (!ids.includes(id)) {
        win.close(true);
      }
    }
  }

  function setupCrossTabSync() {
    GM_addValueChangeListener('sync_ping', (k, oldV, newV, remote) => {
      if (!newV || newV.tab === TAB_ID) return;
      if (newV.id === '*') {
        resyncAllWindows();
      } else {
        syncFromStorage(newV.id);
      }
    });

    GM_addValueChangeListener('keys', () => {
      if (maximizedWindow) maximizedWindow.renderAll();
    });

    GM_addValueChangeListener('history_tab_visibility', () => {
      updateDockHistoryTab();
    });

    GM_addValueChangeListener('show_history_bottom_tab', () => {
      updateDockHistoryTab();
    });

    GM_addValueChangeListener('history_page_scope', () => {
      updateDockHistoryTab();
    });

    GM_addValueChangeListener('response_ratings', () => {
      for (const win of getOpenWindows()) {
        win.renderBody();
      }
    });

    GM_addValueChangeListener('alt_titles_enabled', (_k, _oldV, newV) => {
      const enabled = getAltTitleMode() === 'on';
      if (shadowRoot) {
        const altCheckboxes = shadowRoot.querySelectorAll('.yt-alt-titles-setting-checkbox');
        for (const cb of altCheckboxes) {
          cb.checked = enabled;
        }
      }
      if (typeof refreshAllFeedCardTitles === 'function') {
        refreshAllFeedCardTitles();
      }
    });

    GM_addValueChangeListener('alt_title_mode', (_k, _oldV, newV) => {
      const norm = normalizeAltTitleMode(newV);
      if (shadowRoot) {
        shadowRoot.querySelectorAll('.yt-alt-titles-setting-checkbox').forEach((cb) => {
          cb.checked = norm === 'on';
        });
        shadowRoot.querySelectorAll('.yt-alt-title-mode-btn').forEach((btn) => {
          const isAct = btn.getAttribute('data-alt-title-mode') === norm;
          btn.classList.toggle('active', isAct);
          btn.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        });
      }
      if (typeof refreshAllFeedCardTitles === 'function') {
        refreshAllFeedCardTitles();
      }
    });

    GM_addValueChangeListener('channel_title_rules', () => {
      if (typeof refreshAllFeedCardTitles === 'function') {
        refreshAllFeedCardTitles();
      }
    });

    GM_addValueChangeListener('summary_persona', (_k, _oldV, newV) => {
      const normalized = normalizeSummaryPersona(newV);
      if (shadowRoot) {
        shadowRoot.querySelectorAll('.yt-persona-select').forEach((sel) => {
          sel.value = normalized;
        });
      }
    });

    GM_addValueChangeListener('output_language', (k, _oldV, newV) => {
      CONFIG.outputLanguage = normalizeOutputLanguage(newV);
    });

    GM_addValueChangeListener('app_theme_mode', () => {
      applyShadowAppTheme();
    });

    GM_addValueChangeListener('ui_accent_color', (_k, _oldV, newV) => {
      applyShadowAppTheme();
      syncSettingsAccentDom(normalizeAccentColorHex(newV));
    });

    GM_addValueChangeListener('continue_audio_on_minimize', (_k, _oldV, newV) => {
      const enabled = normalizeContinueAudioOnMinimize(newV);
      if (shadowRoot) {
        shadowRoot.querySelectorAll('.yt-continue-audio-minimize-checkbox').forEach((cb) => {
          cb.checked = enabled;
        });
      }
    });

    GM_addValueChangeListener('ui_formatting_prefs', () => {
      applyShadowAppTheme();
    });

    GM_addValueChangeListener('gen_formatting_prefs', () => {
      applyShadowAppTheme();
      for (const win of getOpenWindows()) {
        win.renderBody();
      }
    });

    GM_addValueChangeListener('cache_index', (_k, _oldV, _newV, remote) => {
      if (!remote) return;
      if (typeof updateDockHistoryTab === 'function') {
        updateDockHistoryTab();
      }
    });

    GM_addValueChangeListener('pod_index', (_k, _oldV, newV, remote) => {
      if (!remote) return;
      const nextIdx = normalizeIndexMap(newV);
      for (const win of getOpenWindows()) {
        if (!win.closed && win.podcastEpisode && !win.podcastGenerating && !win.podcastInteracting && !(win.videoId in nextIdx)) {
          const reRead = readPodcastEpisode(win.videoId);
          if (!reRead && win.podcastStatus === 'idle') {
            win.podcastEpisode = null;
            if (win.mode === 'podcast') win.renderBody();
          }
        }
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) {
        resyncAllWindows();
      }
    });

    window.addEventListener('pagehide', () => {
      for (const [, win] of activeWindows) {
        if (win.owner === TAB_ID && (win.status === 'loading' || win.busy)) {
          win.status = 'error';
          win.errCode = 'INTERRUPTED';
          win.errMsg = 'Interrupted (tab closed)';
          win.commit(false);
        }
      }
    });

    // Start heartbeat/stale check loop only while windows exist to avoid idle wakeups
  }

  let windowMonitorTimer = null;
  function ensureWindowMonitorLoop() {
    if (windowMonitorTimer || activeWindows.size === 0) return;
    windowMonitorTimer = setInterval(() => {
      if (activeWindows.size === 0) {
        clearInterval(windowMonitorTimer);
        windowMonitorTimer = null;
        return;
      }
      const now = Date.now();
      for (const [, win] of activeWindows) {
        if (win.owner === TAB_ID && (win.status === 'loading' || win.busy)) {
          if (now - (win._lastHbWriteTs || 0) >= CONFIG.heartbeatMs) {
            win.hb = now;
            win._lastHbWriteTs = now;
            win.commit(true); // quiet commit
          }
        } else if (win.owner !== TAB_ID && (win.status === 'loading' || win.busy)) {
          if (now - (win.hb || 0) > CONFIG.staleMs) {
            win.status = 'error';
            win.busy = false;
            win.errCode = 'INTERRUPTED';
            win.errMsg = 'Operation was interrupted (tab closed or froze)';
            win.commit(false);
            win.renderAll();
          }
        }
      }
    }, 1000);
  }

  function registerMenuCommands() {
    GM_registerMenuCommand('Open Settings & Appearance', () => {
      openSettingsDialog();
    });

    GM_registerMenuCommand('Manage Gemini API keys', () => {
      openKeyManagerDialog();
    });

    GM_registerMenuCommand('Re-check available Gemini models', async () => {
      const keys = getStoredKeys();
      if (!keys.length) {
        openKeyManagerDialog();
        return;
      }
      showGlobalToast('Refreshing Gemini model availability...');
      for (const k of keys) {
        await checkModelsForKey(k, true);
      }
      if (maximizedWindow) maximizedWindow.renderAll();
      showGlobalToast('Gemini model availability updated.');
      announceLive('Gemini model availability updated.');
    });

    GM_registerMenuCommand('Clear cached summaries (keeps open windows)', () => {
      const clearRes = clearAllCache();
      const preservedNotes = [];
      if (clearRes.preservedOpenCount > 0) preservedNotes.push(`${clearRes.preservedOpenCount} open window(s)`);
      if (clearRes.preservedProtectedPodCount > 0) preservedNotes.push(`${clearRes.preservedProtectedPodCount} Q&A podcast(s)`);
      const msg = preservedNotes.length > 0
        ? `Cached summaries cleared (kept ${preservedNotes.join(' and ')}).`
        : 'Cached summaries cleared.';
      showGlobalToast(msg);
      announceLive(msg);
    });

    GM_registerMenuCommand('Close all summary windows', () => {
      for (const win of Array.from(activeWindows.values())) {
        win.close();
      }
    });

    GM_registerMenuCommand('Browse previous summaries (History)', () => {
      openHistoryDialog();
    });

    GM_registerMenuCommand(
      `History dock tab visibility (currently: ${getHistoryTabVisibility()})`,
      () => {
        const order = ['always', 'with_tabs', 'never'];
        const cur = getHistoryTabVisibility();
        const next = order[(order.indexOf(cur) + 1) % order.length];
        setHistoryTabVisibility(next);
        showGlobalToast(`History dock tab visibility set to: ${next}`);
        announceLive(`History dock tab visibility set to ${next}`);
      }
    );

    GM_registerMenuCommand(
      `Toggle Alternative AI Titles for Thumbnails (currently ${getAltTitlesEnabled() ? 'ON' : 'OFF'})`,
      () => {
        const nextVal = !getAltTitlesEnabled();
        setAltTitlesEnabled(nextVal);
        showGlobalToast(`Alternative AI Titles: ${nextVal ? 'ON' : 'OFF'}`);
        announceLive(`Alternative AI Titles turned ${nextVal ? 'on' : 'off'}`);
      }
    );

    GM_registerMenuCommand(
      `Cycle Material You UI Theme (currently: ${getAppThemeMode()})`,
      () => {
        const order = ['system', 'light', 'dark'];
        const cur = getAppThemeMode();
        const next = order[(order.indexOf(cur) + 1) % order.length];
        setAppThemeMode(next);
        showGlobalToast(`UI Theme set to: ${next}`);
        announceLive(`UI Theme set to ${next}`);
      }
    );
  }

  let lastMigrationResult = { status: 'not_run', currentVersion: 0, targetVersion: STORAGE_SCHEMA_VERSION };

  function getStorageMigrationState() {
    const raw = safeGmGet('ytais_storage_schema', null);
    return {
      schema: raw,
      lastResult: Object.assign({}, lastMigrationResult)
    };
  }

  function runStorageMigrationIfNeeded(options = {}) {
    const rawSchema = safeGmGet('ytais_storage_schema', null);
    const evalRes = evaluateStorageMigrationState(rawSchema, STORAGE_SCHEMA_VERSION);
    if (evalRes.action === 'defer_future') {
      lastMigrationResult = {
        status: 'future_version_deferred',
        currentVersion: evalRes.currentVersion,
        targetVersion: evalRes.targetVersion,
        skippedFutureVersion: true,
        deferredAt: Date.now()
      };
      return Object.assign({}, lastMigrationResult);
    }
    if (evalRes.action === 'noop_current' && !options.force) {
      lastMigrationResult = {
        status: 'noop_current',
        currentVersion: STORAGE_SCHEMA_VERSION,
        targetVersion: STORAGE_SCHEMA_VERSION,
        skippedFutureVersion: false
      };
      return Object.assign({}, lastMigrationResult);
    }

    const now = Date.now();
    const startedAt = normalizeTimestampValue(rawSchema?.startedAt, now);
    safeGmSet('ytais_storage_schema', {
      version: evalRes.currentVersion,
      status: 'in_progress',
      stage: evalRes.action === 'recover_interrupted' ? 'recovering' : 'migrating',
      startedAt,
      targetVersion: STORAGE_SCHEMA_VERSION,
      migratedNamespaces: [],
      skippedFutureVersion: false,
      lastError: ''
    }, { retryWithEviction: false });

    try {
      const allKeys = Array.isArray(options.allStorageKeys) ? options.allStorageKeys : safeGmList();

      // 1. Reconcile summary/transcript cache_index & cache_meta
      const cacheRec = reconcileCacheIndex({ allStorageKeys: allKeys });

      // 2. Reconcile podcast pod_index & pod_meta conservatively without rewriting user turns
      const podRec = reconcilePodcastIndex({ allStorageKeys: allKeys });

      // 3. Reconcile ai_made_index (bounded at MAX_AI_MADE_CACHE = 500)
      const prevAiIdx = normalizeIndexMap(safeGmGet('ai_made_index', {}));
      const nextAiIdx = {};
      for (const [vid, ts] of Object.entries(prevAiIdx)) {
        if (safeGmGet('ai_made:' + vid, null) === true) {
          nextAiIdx[vid] = ts > 0 ? ts : now;
        }
      }
      for (const k of allKeys) {
        if (!k.startsWith('ai_made:')) continue;
        const vid = k.slice(8);
        if (vid && !(vid in nextAiIdx) && safeGmGet(k, null) === true) {
          nextAiIdx[vid] = now;
        }
      }
      const aiEv = planBoundedEviction({ index: nextAiIdx, maxEntries: MAX_AI_MADE_CACHE });
      for (const oldId of aiEv.evicted) {
        aiMadeMemoryCache.delete(oldId);
        safeGmDelete('ai_made:' + oldId);
      }
      safeGmSet('ai_made_index', aiEv.kept, { retryWithEviction: false });

      // 4. Prune models_cache
      modelsCache = normalizeAndPruneModelsCache();

      // 5. Reconcile chat_index cleanly without dropping Class A chat:* payloads
      const prevChatIdx = getChatIndex();
      const nextChatIdx = {};
      for (const [vid, ts] of Object.entries(prevChatIdx)) {
        const rawChat = safeGmGet('chat:' + vid, null);
        if (Array.isArray(rawChat) && rawChat.length > 0) {
          nextChatIdx[vid] = ts > 0 ? ts : now;
        }
      }
      for (const k of allKeys) {
        if (!k.startsWith('chat:')) continue;
        const vid = k.slice(5);
        if (vid && !(vid in nextChatIdx)) {
          const rawChat = safeGmGet(k, null);
          if (Array.isArray(rawChat) && rawChat.length > 0) {
            nextChatIdx[vid] = now;
          }
        }
      }
      safeGmSet('chat_index', nextChatIdx, { retryWithEviction: false });

      // 6. Clean stale orphaned non-busy win:<id> entries (> 7 days idle)
      let staleWindowsCleaned = 0;
      for (const k of allKeys) {
        if (!k.startsWith('win:')) continue;
        const vid = k.slice(4);
        if (!vid || activeWindows.has(vid)) continue;
        const meta = safeGmGet(k, null);
        if (!isActiveWindowRecordForProtection(meta, now, STALE_WINDOW_TTL_MS)) {
          safeGmDelete(k);
          staleWindowsCleaned++;
        }
      }

      const migratedNamespaces = ['cache_index', 'cache_meta', 'pod_index', 'pod_meta', 'ai_made_index', 'models_cache', 'chat_index'];
      const repairedCount =
        (cacheRec.adopted?.length || 0) +
        (cacheRec.pruned?.length || 0) +
        (cacheRec.evicted?.length || 0) +
        (podRec.evicted?.length || 0) +
        (aiEv.evicted?.length || 0) +
        staleWindowsCleaned;

      const finalSchema = {
        version: STORAGE_SCHEMA_VERSION,
        status: 'complete',
        startedAt,
        completedAt: Date.now(),
        migratedNamespaces,
        repairedCount,
        staleWindowsCleaned,
        recoveredFromInterruption: evalRes.action === 'recover_interrupted',
        skippedFutureVersion: false,
        lastError: ''
      };
      safeGmSet('ytais_storage_schema', finalSchema, { retryWithEviction: false });
      lastMigrationResult = Object.assign({}, finalSchema);
      return Object.assign({}, lastMigrationResult);
    } catch (err) {
      const safeErr = redactSensitiveLogText(err?.message || err || 'Migration failed');
      safeGmSet('ytais_storage_schema', {
        version: evalRes.currentVersion,
        status: 'in_progress',
        startedAt,
        migratedNamespaces: [],
        skippedFutureVersion: false,
        lastError: safeErr
      }, { retryWithEviction: false });
      debugWarn('[YTAIS] Storage migration failed safely:', safeErr);
      lastMigrationResult = {
        status: 'failed',
        currentVersion: evalRes.currentVersion,
        targetVersion: STORAGE_SCHEMA_VERSION,
        lastError: safeErr
      };
      return Object.assign({}, lastMigrationResult);
    }
  }

  // --- INITIALIZATION ---
  setupKeyboardListeners();
  setupCrossTabSync();
  registerMenuCommands();

  function onDomReady() {
    ensureFeedStylesInjected();
    ensureHostAndShadow();
    setupFullscreenListeners();
    ensureTopbarLauncher();
    initMenuIntegration();
    observeFeedCards();

    const initialKeys = safeGmList();
    runStorageMigrationIfNeeded({ allStorageKeys: initialKeys });

    // Restore existing active windows from storage (skip cache_index touch writes during page load)
    const nowInit = Date.now();
    const winKeys = initialKeys.filter((k) => k.startsWith('win:'));
    if (winKeys.length > 0) {
      const metas = [];
      for (const k of winKeys) {
        const meta = safeGmGet(k, null);
        if (meta && isActiveWindowRecordForProtection(meta, nowInit, STALE_WINDOW_TTL_MS)) {
          metas.push(meta);
        }
      }
      metas.sort((a, b) => (a.created || 0) - (b.created || 0));

      for (const meta of metas) {
        if (meta.videoId && !activeWindows.has(meta.videoId)) {
          const win = new SummaryWindow(meta.videoId, meta.title, Object.assign({}, meta, { isOpen: false }));
          const cached = readCache(meta.videoId, win.mode, win.source, true, win.getSummaryPersona());
          if (cached) win.loadFromCache(cached);
          win.renderDockTab();
        }
      }
    }

    // Defer background model availability check until page load settles & browser is idle
    const runDeferredModelCheck = () => {
      scheduleIdleWork(() => {
        const keys = getStoredKeys();
        for (const k of keys) {
          checkModelsForKey(k, false);
        }
      }, 2000);
    };
    if (document.readyState === 'complete') {
      setTimeout(runDeferredModelCheck, 600);
    } else {
      window.addEventListener('load', () => setTimeout(runDeferredModelCheck, 600), { once: true });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  } else {
    onDomReady();
  }

  window.addEventListener('pagehide', () => {
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  });

  // Expose internal test harness strictly when bound via isolated test harness capability.
  if (hasGenuineHarnessBinding) {
    window.__yt_summariser_test = {
      openForVideo,
      activeWindows,
      getActiveWindows: () => activeWindows,
    getOpenWindows,
    getTopZIndex: () => topWindowZIndex,
    CONFIG,
    SummaryWindow,
    readCache,
    writeCache,
    extractVideoIdFromCacheKey,
    cleanTextForSpeech,
    formatMathSymbolsInText,
    parseTranscriptCues,
    findActiveCueByCharIndex,
    findActiveCueByTime,
    findTranscriptCueIndexForSeconds,
    formatSecondsToTimestamp,
    openHistoryDialog,
    getAllCachedSummaries,
    deleteCachedVideo,
    updateDockHistoryTab,
    isPageInFullscreen,
    syncFullscreenDockVisibility,
    attachFullscreenDomObservers,
    getHistoryTabVisibility,
    setHistoryTabVisibility,
    shouldShowHistoryTab,
    getResponseRating,
    setResponseRating,
    getResponseRatings,
    clampWindowBounds,
    computeDefaultWindowBounds,
    classifyWindowSizeTier,
    getAdaptiveWindowFlags,
    formatAsExportText,
    downloadAsTxt,
    formatSummaryExportMarkdown,
    formatAsExportMarkdown,
    downloadAsMarkdown,
    parseVideoChaptersFromDescription,
    extractSummaryChapters,
    buildLongVideoTranscriptChunks,
    buildChunkMapPrompt,
    buildChunkReducePrompt,
    exportAsPdf,
    formatAsExportJson,
    downloadAsJson,
    parseCleanEditorialBlocks,
    stripInlineMarkdown,
    getLastTtsRate,
    setLastTtsRate,
    clampPitch,
    createBoundedMap,
    computeWaveformAmplitudes,
    getLastTtsPitch,
    setLastTtsPitch,
    getLastReadabilityTheme,
    setLastReadabilityTheme,
    detectYouTubeTheme,
    getLastSyncYouTubeTheme,
    setLastSyncYouTubeTheme,
    getAltTitlesEnabled,
    setAltTitlesEnabled,
    normalizeChannelRuleKey,
    normalizeChannelTitleRules,
    getChannelTitleRules,
    setChannelTitleRule,
    resolveAutoTitleDecision,
    SUMMARY_PERSONA_PRESETS,
    normalizeSummaryPersona,
    getDefaultSummaryPersona,
    setDefaultSummaryPersona,
    resolveSummaryPersonaInstruction,
    resolveSummaryPersonaPromptSuffix,
    isMusicVideo,
    generateAlternativeTitle,
    getTranscriptText,
    fetchTranscriptRouteB,
    silenceWatchDocumentMedia,
    getDeArrowTitleContainer,
    getDeArrowDomElements,
    inspectCardDeArrowDom,
    inspectScopeDeArrowDom,
    isDeArrowPresent,
    syncDeArrowState,
    syncWatchPageTitle,
    toggleWatchPageTitle,
    regenerateWatchPageTitle,
    cleanDeArrowEmojis,
    cleanDeArrowUnformattedTitle,
    cleanDeArrowPunctuation,
    formatDeArrowTitle,
    classifyDeArrowDomState,
    isRelevantMutationSignal,
    processFeedCard,
    toggleCardTitle,
    regenerateCardTitle,
    getCachedAltTitle,
    setCachedAltTitle,
    deleteCachedAltTitle,
    getDraftFollowUp,
    setDraftFollowUp,
    clearDraftFollowUp,
    refreshAllFeedCardTitles,
    revertCardToNonAiTitle,
    observeFeedCards,
    getCardVideoId,
    getCardTitleElement,
    getAltTitleIndex,
    touchCacheIndex,
    isFeedMutationRelevant,
    getFeedScanCount: () => feedScanCount,
    resetFeedScanCount: () => {
      feedScanCount = 0;
    },
    getModelCooldowns: () => Object.fromEntries(modelCooldowns.entries()),
    clearModelCooldowns: () => modelCooldowns.clear(),
    computeDecorrelatedJitterDelay,
    applyKeyboardWindowAdjustment,
    showGlobalToast,
    announceLive,
    getMaximizedWindow: () => maximizedWindow,
    normalizePodcastHostCount,
    buildDefaultPodcastHosts,
    buildPodcastScriptPrompt,
    buildPodcastInteractionPrompt,
    parsePodcastScriptResponse,
    buildDeterministicPodcastEpisode,
    buildDeterministicPodcastInteractionResponse,
    splicePodcastInteractionTurns,
    buildGeminiMultiSpeakerTtsBody,
    readPodcastEpisode,
    writePodcastEpisode,
    countUniqueCachedVideoIds,
    shouldDeferBackgroundAltTitleFetch,
    isPageLoadSettled: () => pageLoadSettled,
    decodeBasicEntities,
    extractCaptionTracksFromHtml,
    parseJson3TranscriptEvents,
    parseXmlTranscriptEvents,
    extractDescriptiveTitleFromTranscript,
    dedupeAdjacentTitleDuplicate,
    shouldTriggerFeedCardMenuPoll,
    buildAltTitleModelCandidates,
    isMeaningfulDescriptionForTitle,
    extractWatchMetadataFromPlayerData,
    extractWatchMetadataFromHtml,
    extractGeminiNonThoughtText,
    getCardChannelName,
    normalizeAppThemeMode,
    resolveEffectiveAppTheme,
    getAppThemeMode,
    setAppThemeMode,
    getEffectiveAppTheme,
    applyShadowAppTheme,
    openKeyManagerDialog,
    openSettingsDialog,
    openQuickMenuWindow,
    ensureTopbarLauncher,
    SPONSOR_OR_PROMO_REGEX,
    isSponsorOrPromoLine,
    stripSponsorAndPromoFromText,
    DEFAULT_UI_FORMATTING_PREFS,
    DEFAULT_GENERATED_TEXT_PREFS,
    normalizeUiFormattingPrefs,
    normalizeGeneratedTextPrefs,
    resolveFormattingCssVars,
    getUiFormattingPrefs,
    setUiFormattingPrefs,
    getGeneratedTextPrefs,
    setGeneratedTextPrefs,
    resetFormattingPrefs,
    buildFollowUpModelCandidates,
    MAX_FOLLOWUP_DRAFT_CHARS,
    resolveFollowUpModelBudgetTokens,
    estimateFollowUpPromptTokens,
    computeFollowUpUsageMetrics,
    findFollowUpThreadMatches,
    stepFollowUpMatchIndex,
    resolveFollowUpSearchSummary,
    normalizeAltTitleMode,
    getAltTitleMode,
    setAltTitleMode,
    normalizeHistoryPageScope,
    extractYouTubePathAndSearch,
    isYouTubeVideoPage,
    isYouTubeHomeFeedPage,
    getShowHistoryBottomTab,
    setShowHistoryBottomTab,
    getHistoryPageScope,
    setHistoryPageScope,
    getLastSettingsBounds,
    setLastSettingsBounds,
    getOutputLanguage,
    setOutputLanguage,
    getAutoStart,
    setAutoStart,
    getLastModel,
    setLastModel,
    getLastSource,
    setLastSource,
    getGlobalOpts,
    saveGlobalOpts,
    getCustomModels,
    addCustomModel,
    removeCustomModel,
    getDefaultPodcastHostCount,
    setDefaultPodcastHostCount,
    getPodcastDefaultRate,
    setPodcastDefaultRate,
    normalizePodcastSynthesisMode,
    getPodcastSynthesisMode,
    setPodcastSynthesisMode,
    getDefaultPodcastHostsConfig,
    setDefaultPodcastHostsConfig,
    normalizeVoiceInputEngine,
    validateSentencePlaybackInput,
    isTtsPlaybackSessionCurrent,
    classifySpeechSynthesisError,
    resolveVoiceInputCapability,
    classifyVoiceRecognitionError,
    resolveExclusiveMediaStopTargets,
    splitTextIntoTtsSentences,
    computeSteppedTtsSentenceIndex,
    recalculateTtsProgressOnRateChange,
    resolveVoiceResultLifecycle,
    resolveTtsSpeechErrorDisplay,
    isPodcastPrefetchEntryInFlight,
    hasInFlightPodcastPrefetch,
    hasActiveWindowPodcastMedia,
    shouldPausePodcastForVoiceInput,
    resolveWindowKeyboardShortcut,
    resolveActiveTtsSourceText,
    computeTtsSentenceOffsets,
    findSentenceIndexForCharOffset,
    computeTranslatedTranscriptTtsProgress,
    stopOtherWindowsTts,
    stopOtherWindowsPodcasts,
    enforceExclusiveWindowMediaStart,
    podcastTurnAudioInFlight,
    getVoiceInputEngine,
    setVoiceInputEngine,
    getFollowAlongLock,
    setFollowAlongLock,
    clearAltTitlesCache,
    resetAllSettings,
    getLastTtsVolume,
    setLastTtsVolume,
    buildFactCheckModelCandidates,
    parseStoryboardSpecString,
    computeStoryboardFrameInfo,
    getVideoThumbnailFallbackUrl,
    parseVisualMarkerToken,
    parseVisualMarkerFromLine,
    tokenizeSummaryTextWithVisuals,
    ensureFallbackVisualMarkers,
    sanitizeSpokenTurnText,
    splitSummaryIntoPodcastSections,
    buildPodcastScriptPartPrompt,
    buildPodcastContinuationPrompt,
    buildDeterministicPodcastEpisodePart,
    appendPodcastEpisodeTurns,
    resolveSummaryWindowDisplayTitle,
    normalizeAutoFactCheckSetting,
    normalizeFollowUpTurn,
    normalizeFollowUpTurnsList,
    getActiveFollowUpVersion,
    appendFollowUpTurnVersion,
    stepFollowUpTurnVersion,
    PASTEL_ACCENT_PRESETS,
    ACCENT_CSS_VAR_KEYS,
    normalizeContinueAudioOnMinimize,
    shouldStopPlaybackOnMinimize,
    getContinueAudioOnMinimize,
    setContinueAudioOnMinimize,
    normalizeAccentColorHex,
    colorWheelPointToHex,
    hexToColorWheelPoint,
    resolveMaterialAccentPalette,
    resolveAccentCssVars,
    getUiAccentColor,
    setUiAccentColor,
    applyAiMadePrefix,
    sanitizeGeneratedAltTitle,
    sampleTranscriptForOverview,
    isWatchHtmlTaggedAiGenerated,
    hasAiMadeBadgeInRoot,
    isVideoTaggedAiGenerated,
    setVideoAiMadeTag,
    syncWatchPageAiMadeBadge,
    getCardThumbnailContainer,
    syncCardAiSyntheticThumbLabel,
    FREE_TEXT_MODELS,
    FREE_FACT_CHECK_MODELS,
    FREE_TRANSCRIBE_MODELS,
    FREE_IMAGE_MODELS,
    IMAGE_MODEL_DISPLAY_NAMES,
    FREE_TTS_MODELS,
    FREE_TRANSLATE_MODELS,
    FREE_LIVE_MODELS,
    DECISION_COORDINATOR_MODEL,
    TRANSLATE_TARGET_LANGUAGES,
    classifyGeminiApiError,
    parsePcmSampleRate,
    ensurePlayableWavBase64,
    extractAudioPartFromGeminiResponse,
    buildTtsRequestBody,
    rankBrowserSpeechVoices,
    normalizeCustomVoiceProfiles,
    deleteFollowUpTurnAtIndex,
    clearFollowUpTurns,
    MAX_FOLLOWUP_BRANCHES,
    branchFollowUpTurnsAtIndex,
    buildFollowUpBranchLabel,
    normalizeFollowUpBranchesList,
    createFollowUpBranchSnapshot,
    toggleFollowUpTurnStarAtIndex,
    getStarredFollowUpTurns,
    searchFollowUpBranches,
    formatStarredFollowUpTurnsMarkdown,
    buildStarredFollowUpTurnsJson,
    mergeStarredFollowUpTurnsFromJson,
    formatStarredFollowUpImportSummary,
    readFollowUpBranches,
    saveFollowUpBranches,
    buildTranslatePrompt,
    buildTranslatedTranscriptPrompt,
    buildLiveTranslateSetupPayload,
    buildLiveFollowUpSetupPayload,
    buildDecisionRequestBody,
    parseDecisionChoice,
    readFollowUpChatHistory,
    saveFollowUpChatHistory,
    getTranscribeModel,
    setTranscribeModel,
    getTranslatedTranscriptEnabled,
    setTranslatedTranscriptEnabled,
    getTranslateTargetLang,
    setTranslateTargetLang,
    getTranslateModel,
    setTranslateModel,
    getSelectedTtsModel,
    setSelectedTtsModel,
    getCustomVoiceProfiles,
    setCustomVoiceProfiles,
    getLiveFollowUpModel,
    setLiveFollowUpModel,
    getDecisionCoordinatorEnabled,
    setDecisionCoordinatorEnabled,
    isDecisionCoordinatorAvailable,
    classifyDecisionCoordinatorError,
    invalidateFallbackDecisionCaches,
    resetDecisionCoordinatorSession,
    getDecisionCoordinatorSessionStatus,
    coordinateWithDecisionModel,
    translateTextWithGemini,
    generateAiSpeech,
    generatePodcastTurnAudio,
    SETTINGS_EXPORT_FORMAT,
    SETTINGS_EXPORT_VERSION,
    normalizeExportedApiKeys,
    buildSettingsExportPayload,
    parseSettingsImportPayload,
    mergeImportedApiKeys,
    buildUserscriptSettingsSnapshot,
    exportUserscriptSettings,
    importUserscriptSettings,
    FOLLOWUP_BACKUP_FORMAT,
    FOLLOWUP_BACKUP_VERSION,
    buildFollowUpHistoryBackupPayload,
    parseFollowUpHistoryBackupJson,
    exportAllFollowUpChatHistoryBackup,
    importFollowUpChatHistoryBackup,
    DEARROW_COMPARISON_CHOICES,
    normalizeTitleForComparison,
    isDeArrowTitleSameAsOriginal,
    buildDeArrowComparisonDecisionBody,
    parseDeArrowComparisonChoice,
    compareDeArrowWithDecisionModel,
    dearrowDecisionCache,
    dearrowDecisionInflight,
    NO_BEST_FRAME_CHOICE,
    parseYouTubeHeatmapFromHtmlOrData,
    findMostReplayedHeatmapTimestamp,
    extractCandidateVideoFrames,
    buildBestFrameDecisionBody,
    parseBestFrameDecisionChoice,
    resolveRepresentativeVideoFrame,
    fetchVideoStoryboardAndHeatmap,
    fetchVideoHeatmapMarkers,
    invalidateFrameSelectionCacheForVideo,
    selectBestThumbnailFrame,
    applyAiThumbnailToCard,
    restoreOriginalThumbnailOnCard,
    applyPairedAiThumbnailForCard,
    applyAiThumbnailToWatchPage,
    restoreOriginalThumbnailOnWatchPage,
    applyPairedAiThumbnailForWatchPage,
    watchMetadataCache,
    heatmapCache,
    frameSelectionCache,
    frameSelectionInflight,
    altTitleInFlight,
    altTitleFailureReasons,
    AskSemaphore,
    askLimiter,
    altTitleLimiter,
    produce,
    runPolicy,
    generateAiImages,
    generateAlternativeTitle,
    setCachedAltTitle,
    getCachedAltTitle,
    deleteCachedAltTitle,
    callGeminiRaw,
    callGeminiWithDrops,
    callDecisionsRaw,
    callInteractionsRaw,
    checkModelsForKey,
    fetchWithTimeout,
    fetchTranscriptRouteA,
    fetchTranscriptRouteB,
    getTranscriptText,
    delayWithAbort,
    runYouTubeAsk,
    coordinateVisualsForSummary,
    SummaryWindow,
    applyAiTitleToWatchPage,
    revertWatchPageToNonAiTitle,
    regenerateWatchPageTitle,
    syncWatchPageTitle,
    applyAiTitleToCard,
    revertCardToNonAiTitle,
    regenerateCardTitle,
    resetRecycledFeedCardState,
    exportAsPdf,
    copyMarkdownBundle,
    downloadStarredTurnsMarkdown,
    downloadStarredTurnsJson,
    activeWindows,
    isAbortError,
    createAbortError,
    sanitizeYouTubeVideoId,
    safeWatchUrl,
    safeExternalUrl,
    isSafeHttpUrl,
    isSafeLocalSchematicDataUri,
    isSafeGeneratedImageUrl,
    buildCommonsSearchUrl,
    resolveCommonsVisualAsset,
    resolveImagePreviewState,
    openSafeExternalWindow,
    openImageLightbox,
    closeImageLightbox,
    showShadowConfirmDialog,
    closeActiveConfirmDialog,
    renderMarkdownToDom,
    domToMarkdown,
      TEST_BOOTSTRAP_CONFIG_ALLOWLIST,
      resolveTestBootstrapConfig,
      redactSensitiveLogText,
      sanitizeLogArg,
      buildSafeAskSendTimeoutDiagnostic,
      createPodcastEpisodeId,
      isAsyncContextMatch,
      shouldSuppressAsyncWorkflowError,
      canPodcastInteractionPlayOnCompletion,
      DIALOG_Z_INDEX_TIERS,
      computeTieredOverlayZIndex,
      getOverlayTierPriority,
      resolveOverlayAriaAttrs,
      sortOverlayStackByPriority,
      getTopmostConnectedOverlay,
      resolveEscapeDismissTarget,
      resolveFocusTrapStep,
      resolveRenderAllAction,
      resolvePreserveBodyScrollTop,
      getConnectedOverlayStackEntries,
      isDebugLoggingEnabled,
      debugWarn,
      STORAGE_SCHEMA_VERSION,
      CACHE_MAX_BYTES,
      MAX_CACHE_ENTRY_BYTES,
      MAX_PODCAST_CACHE,
      PODCAST_MAX_BYTES,
      MAX_PODCAST_ENTRY_BYTES,
      MAX_AI_MADE_CACHE,
      MAX_MODELS_CACHE_KEYS,
      STALE_WINDOW_TTL_MS,
      MODELS_CACHE_PRUNE_TTL_MS,
      MANAGED_SUMMARY_CACHE_PREFIXES,
      classifyStorageNamespace,
      estimateSerializedBytes,
      normalizeTimestampValue,
      normalizeIndexMap,
      hasPodcastUserInteractions,
      classifyPodcastRetention,
      normalizeLegacyPodcastEpisode,
      isActiveWindowRecordForProtection,
      compactOversizedCacheEntry,
      planBoundedEviction,
      extractVideoIdFromManagedCacheKey,
      isValidManagedCachePayload,
      reconcileCacheIndexSnapshot,
      planCacheClear,
      pruneModelsCacheMap,
      evaluateStorageMigrationState,
      clearAllCache,
      reconcileCacheIndex,
      reconcilePodcastIndex,
      getCacheIndex,
      getCacheMeta,
      getCacheInvalidationEpoch,
      getVideoInvalidatedEpoch,
      captureCacheAsyncToken,
      isCacheWriteSuppressed,
      getPodcastIndex,
      getPodMeta,
      getAiMadeIndex,
      getChatIndex,
      getCachedSummariesCount,
      runStorageMigrationIfNeeded,
      getStorageMigrationState,
      isStorageQuotaError,
      safeGmGet,
      safeGmSet,
      safeGmDelete,
      saveStoredKeys,
      saveGlobalOpts,
      setLastModel,
      setChannelTitleRule,
      HISTORY_FILTER_TAGS,
      normalizeHistoryModeValue,
      normalizeHistoryFilterTags,
      extractHistoryItemTags,
      computeHistoryFacetCounts,
      hasActiveHistoryFilters,
      filterHistoryItems,
      resolveActiveChapterIndex,
      stepChapterIndex,
      computeChapterScrubberSegments,
      normalizeChapterJumpLabel,
      normalizePodcastWaveformPreset,
      getPodcastWaveformPreset,
      setPodcastWaveformPreset,
      computeMultiSpeakerWaveformAmplitudes,
      renderMultiSpeakerWaveformPresetCanvas,
      PODCAST_WAVEFORM_PRESETS,
      PODCAST_WAVEFORM_PRESET_LIST,
      PODCAST_HOST_ROLE_PRESETS,
      PODCAST_VOICE_PITCH_PRESETS,
      nearestPodcastVoicePitchPreset,
      filterPodcastEpisodeTurns,
      buildPodcastExportFilename,
      formatPodcastEpisodeMarkdown,
      formatPodcastEpisodeJson,
      COMMAND_PALETTE_CATEGORY_LABELS,
      COMMAND_PALETTE_MAX_RECENT,
      COMMAND_PALETTE_MAX_PINNED,
      DEFAULT_KEYBOARD_SHORTCUTS,
      DEFAULT_COMMAND_PALETTE_ITEMS,
      filterCommandPaletteItems,
      resolveCommandPaletteShortcut,
      groupKeyboardShortcutsByScope,
      normalizeCommandPalettePrefs,
      recordRecentCommandAction,
      togglePinnedCommandAction,
      buildCommandPaletteSections,
      openCommandPaletteDialog,
      openKeyboardShortcutsDialog,
      hasGenuineHarnessBinding: () => hasGenuineHarnessBinding,
      appliedTestConfig: Object.freeze({
        appliedKeys: Object.freeze([...appliedTestBootstrap.appliedKeys]),
        rejectedKeys: Object.freeze([...appliedTestBootstrap.rejectedKeys]),
        overrides: Object.freeze({ ...appliedTestBootstrap.overrides })
      })
    };
  }
})();
