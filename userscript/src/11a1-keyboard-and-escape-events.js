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
              String(deepActive?.value || '').length > 0 &&
              typeof deepActive?._ytaisClearSearch === 'function' &&
              (deepActive.classList?.contains('yt-settings-search-input') ||
                deepActive.classList?.contains('yt-history-search-input') ||
                deepActive.classList?.contains('yt-cmd-palette-input') ||
                deepActive.classList?.contains('yt-shortcuts-search-input') ||
                deepActive.classList?.contains('yt-podcast-search-input') ||
                deepActive.classList?.contains('yt-thread-search-input'))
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
