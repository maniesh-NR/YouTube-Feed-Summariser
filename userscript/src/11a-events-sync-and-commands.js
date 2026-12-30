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
          if (
            inHost &&
            historyDialog &&
            !confirmDialog &&
            !imageLightbox &&
            !keyDialog &&
            !quickMenuDialog &&
            typeof historyDialog._ytaisHandleKeydown === 'function'
          ) {
            if (historyDialog._ytaisHandleKeydown(e)) {
              e.stopImmediatePropagation();
              return;
            }
          }
          if (inHost && e.key !== 'Escape') {
            e.stopImmediatePropagation();
          }

          // Escape key handler: canonical priority via resolveEscapeDismissTarget
          if (e.key === 'Escape') {
            const deepActive = getDeepActiveElement();
            if (
              !e.isComposing &&
              deepActive?.classList?.contains('yt-settings-search-input') &&
              String(deepActive.value || '').trim().length > 0 &&
              typeof deepActive._ytaisClearSearch === 'function'
            ) {
              e.preventDefault();
              e.stopImmediatePropagation();
              deepActive._ytaisClearSearch();
              return;
            }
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

    GM_addValueChangeListener('history_pinned_ids', () => {
      const histScrim = modalsContainer?.querySelector('.yt-history-dialog-scrim');
      if (histScrim && typeof histScrim._ytaisRefresh === 'function') {
        histScrim._ytaisRefresh();
      }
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

    GM_addValueChangeListener('custom_prompt_templates', () => {
      syncPromptTemplateSelectsInShadow();
    });

    GM_addValueChangeListener('active_prompt_template_id', () => {
      syncPromptTemplateSelectsInShadow();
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
