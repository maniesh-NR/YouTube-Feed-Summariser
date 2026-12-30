    createDockTab() {
      const tab = h('div', {
        className: 'yt-dock-tab',
        'data-dock-video-id': this.videoId,
        onclick: () => this.maximize()
      });

      const iconBox = h('div', { className: 'yt-dock-status-icon' });
      const titleBox = h('div', { className: 'yt-dock-title' });
      const audioCtrls = h('div', { className: 'yt-dock-audio-controls', style: 'display:none;' });
      const audioBadge = h('span', { className: 'yt-dock-audio-badge' });
      const audioToggleBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-dock-btn yt-dock-audio-toggle-btn',
          title: 'Pause or resume audio',
          'aria-label': 'Pause or resume audio',
          onclick: (e) => {
            e.stopPropagation();
            if (this.podcastStatus === 'playing' || this.podcastStatus === 'paused') {
              this.togglePodcastPlayback();
            } else {
              this.toggleTts();
            }
          }
        },
        iconPause(12)
      );
      const audioStopBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-dock-btn yt-dock-audio-stop-btn',
          title: 'Stop audio',
          'aria-label': 'Stop audio',
          onclick: (e) => {
            e.stopPropagation();
            this.stopTts();
            this.stopPodcastPlayback();
          }
        },
        iconStop(12)
      );
      audioCtrls.appendChild(audioBadge);
      audioCtrls.appendChild(audioToggleBtn);
      audioCtrls.appendChild(audioStopBtn);

      const maxBtn = h(
        'button',
        {
          className: 'yt-dock-btn yt-dock-max-btn',
          title: 'Maximize window',
          onclick: (e) => {
            e.stopPropagation();
            this.maximize();
          }
        },
        iconMaximize()
      );
      const closeBtn = h(
        'button',
        {
          className: 'yt-dock-btn yt-dock-close-btn',
          title: 'Close window',
          onclick: (e) => {
            e.stopPropagation();
            this.close();
          }
        },
        iconClose()
      );

      tab.appendChild(iconBox);
      tab.appendChild(titleBox);
      tab.appendChild(audioCtrls);
      tab.appendChild(maxBtn);
      tab.appendChild(closeBtn);

      this.dockTab = tab;
      dockContainer.appendChild(tab);
      this.renderDockTab();
      updateDockHistoryTab();
      if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
    }

    renderDockTab() {
      if (!this.dockTab) return;
      const tab = this.dockTab;
      const isFs = isPageInFullscreen();
      const podActive = this.podcastStatus === 'playing' || this.podcastStatus === 'paused';
      const ttsActive = this.ttsState === 'playing' || this.ttsState === 'paused';
      const audioActive = podActive || ttsActive;
      const isPlayingNow = (podActive && this.podcastStatus === 'playing') || (ttsActive && this.ttsState === 'playing');
      const prefix = this.mode === 'transcript' ? 'Transcript · ' : this.mode === 'podcast' ? 'Podcast · ' : '';
      const dockSig = `${isFs ? 1 : 0}|${this.status}|${this.errMsg || ''}|${this.unread ? 1 : 0}|${this.isOpen && maximizedWindow === this ? 1 : 0}|${podActive ? 1 : 0}|${ttsActive ? 1 : 0}|${isPlayingNow ? 1 : 0}|${this.owner === TAB_ID ? 1 : 0}|${prefix}${this.title}`;
      if (this._lastDockTabSig === dockSig) return;
      this._lastDockTabSig = dockSig;

      tab.className = 'yt-dock-tab';
      tab.hidden = isFs;
      tab.style.display = isFs ? 'none' : '';

      if (this.status === 'error') tab.classList.add('error');
      else if (this.unread) tab.classList.add('unread');
      if (this.isOpen && maximizedWindow === this) tab.classList.add('active-focus');

      if (audioActive) {
        tab.classList.add(isPlayingNow ? 'audio-playing' : 'audio-paused');
      }

      const iconBox = tab.querySelector('.yt-dock-status-icon');
      const titleBox = tab.querySelector('.yt-dock-title');
      const audioCtrls = tab.querySelector('.yt-dock-audio-controls');
      const audioBadge = tab.querySelector('.yt-dock-audio-badge');
      const audioToggleBtn = tab.querySelector('.yt-dock-audio-toggle-btn');

      if (iconBox) {
        clearEl(iconBox);
        if (this.status === 'loading') {
          iconBox.appendChild(h('div', { className: 'yt-spinner' }));
        } else if (isPlayingNow) {
          iconBox.appendChild(iconSpeaker(14));
        } else if (this.status === 'done') {
          iconBox.appendChild(iconCheck());
        } else if (this.status === 'error') {
          iconBox.appendChild(iconAlert());
        } else {
          iconBox.appendChild(h('span', { className: 'yt-dock-bullet' }, '•'));
        }
      }

      let statusDesc = 'Idle';
      if (this.status === 'loading') {
        statusDesc = this.owner === TAB_ID ? 'Working…' : 'Working in another tab…';
      } else if (audioActive) {
        statusDesc = `${podActive ? 'Podcast' : 'TTS'} ${isPlayingNow ? 'playing' : 'paused'}`;
      } else if (this.status === 'done') {
        statusDesc = 'Done';
      } else if (this.status === 'error') {
        statusDesc = `Error: ${this.errMsg}`;
      }

      if (audioCtrls && audioBadge && audioToggleBtn) {
        audioCtrls.style.display = audioActive ? 'inline-flex' : 'none';
        if (audioActive) {
          const badgeTxt = podActive
            ? (isPlayingNow ? 'Podcast Playing' : 'Podcast Paused')
            : (isPlayingNow ? 'TTS Playing' : 'TTS Paused');
          if (audioBadge.textContent !== badgeTxt) audioBadge.textContent = badgeTxt;
          clearEl(audioToggleBtn);
          audioToggleBtn.appendChild(isPlayingNow ? iconPause(12) : iconPlay(12));
          audioToggleBtn.title = isPlayingNow ? 'Pause playback' : 'Resume playback';
          audioToggleBtn.setAttribute('aria-label', isPlayingNow ? 'Pause playback' : 'Resume playback');
        }
      }

      const fullDockTitle = prefix + this.title;
      if (titleBox && titleBox.textContent !== fullDockTitle) titleBox.textContent = fullDockTitle;
      tab.title = `${this.title} — ${statusDesc}`;
    }

    focus() {
      if (!this.isOpen || this.closed) return;
      topWindowZIndex += 1;
      this.zIndex = topWindowZIndex;
      maximizedWindow = this;
      if (topWindowZIndex > 900) {
        const sorted = getOpenWindows().sort((a, b) => (a.zIndex || 0) - (b.zIndex || 0));
        sorted.forEach((w, idx) => { w.zIndex = idx + 1; });
        topWindowZIndex = sorted.length + 1;
        this.zIndex = topWindowZIndex;
      }
      for (const win of activeWindows.values()) {
        const zVal = String(computeTieredOverlayZIndex('floating_window', win.zIndex || 1, 'userscript'));
        if (win.windowBox) {
          win.windowBox.classList.toggle('focused', win === this);
          win.windowBox.style.zIndex = zVal;
        }
        if (win.modalScrim) {
          win.modalScrim.style.zIndex = zVal;
        }
        win.renderDockTab();
      }
    }

    maximize() {
      if (this.closed) return;
      this.unread = false;
      this.isOpen = true;
      topWindowZIndex += 1;
      this.zIndex = topWindowZIndex;
      maximizedWindow = this;
      if (!this.modalScrim || !this.windowBox || !this.modalScrim.isConnected) {
        this.showModal();
      } else {
        this.focus();
      }
      this.commit(true);
      this.renderDockTab();
      announceLive(`Restored summary window: ${this.title}`);
    }

    closeWindowPopovers({ restoreFocus = false } = {}) {
      let focusTarget = null;
      if (this._overflowMenuTimer) {
        clearTimeout(this._overflowMenuTimer);
        this._overflowMenuTimer = null;
      }
      if (this._exportMenuTimer) {
        clearTimeout(this._exportMenuTimer);
        this._exportMenuTimer = null;
      }
      if (this._overflowCloseHandler) {
        try {
          document.removeEventListener('click', this._overflowCloseHandler, true);
        } catch (_) {}
        this._overflowCloseHandler = null;
      }
      if (this._exportCloseHandler) {
        try {
          document.removeEventListener('click', this._exportCloseHandler, true);
        } catch (_) {}
        this._exportCloseHandler = null;
      }
      if (this.winOverflowMenuEl) {
        if (restoreFocus && !focusTarget) focusTarget = this._overflowTriggerEl;
        try { this.winOverflowMenuEl.remove(); } catch (_) {}
        this.winOverflowMenuEl = null;
      }
      if (this.exportMenuEl) {
        if (restoreFocus && !focusTarget) focusTarget = this._exportTriggerEl;
        try { this.exportMenuEl.remove(); } catch (_) {}
        this.exportMenuEl = null;
      }
      this._overflowTriggerEl = null;
      this._exportTriggerEl = null;
      if (restoreFocus && focusTarget && focusTarget.isConnected && typeof focusTarget.focus === 'function') {
        try { focusTarget.focus(); } catch (_) {}
      }
    }

    cleanupWindowInteractions() {
      if (typeof this._detachWatchVideoPlaybackSync === 'function') {
        this._detachWatchVideoPlaybackSync();
      }
      if (this._sectionJumpHighlightTimer) {
        clearTimeout(this._sectionJumpHighlightTimer);
        this._sectionJumpHighlightTimer = null;
      }
      if (this._lastSectionJumpEl) {
        try { this._lastSectionJumpEl.classList.remove('yt-section-jump-target'); } catch (_) {}
        this._lastSectionJumpEl = null;
      }
      if (this._resizeObserver) {
        try { this._resizeObserver.disconnect(); } catch (_) {}
        this._resizeObserver = null;
      }
      if (Array.isArray(this._interactionCleanup) && this._interactionCleanup.length) {
        for (const fn of this._interactionCleanup) {
          try { fn(); } catch (_) {}
        }
        this._interactionCleanup = [];
      }
      this.closeWindowPopovers({ restoreFocus: false });
    }

    minimize(skipCommit = false) {
      if (shouldStopPlaybackOnMinimize(getContinueAudioOnMinimize(), skipCommit)) {
        this.stopTts();
        this.stopPodcastPlayback();
      } else if (this.waveformAnimId) {
        cancelAnimationFrame(this.waveformAnimId);
        this.waveformAnimId = null;
      }
      this.cleanupWindowInteractions();
      this.isOpen = false;
      if (this.modalScrim) {
        this.modalScrim.remove();
        this.modalScrim = null;
      }
      this.windowBox = null;
      this.ttsPlayBtn = null;
      this.ttsStopBtn = null;
      this.headerTtsProgressWrap = null;
      this.headerTtsProgressBarEl = null;
      this.headerTtsProgressFillEl = null;
      this.headerTtsProgressLabelEl = null;
      this.stopPlayer();

      if (maximizedWindow === this) {
        const remaining = getOpenWindows().sort((a, b) => (b.zIndex || 0) - (a.zIndex || 0));
        maximizedWindow = remaining[0] || null;
        if (maximizedWindow) {
          maximizedWindow.focus();
        }
      }
      if (!skipCommit && !this.closed) {
        this.commit(true);
        announceLive(`Minimized summary window: ${this.title}`);
      }
      this.renderDockTab();
      if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
    }

    close(fromSync = false) {
      this.closed = true;
      this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1;
      this.titleSwitching = false;
      this.cancelInFlightFollowUps('Window closed');
      this.cancelAllSecondaryAsyncWorkflows('Window closed', {
        includePodcast: true,
        keepPodcastAutoGenerate: false
      });
      this.stopLiveFollowUpSession();
      if (this.ytThemeObserver) {
        this.ytThemeObserver.disconnect();
        this.ytThemeObserver = null;
      }
      this.cleanupWindowInteractions();
      this.stopTts();
      this.stopPodcastPlayback();
      this.abortPendingPodcastAudioRequests();
      this.stopVoiceRecognition();
      this.stopPodcastVoiceRecognition();
      if (this.currentJob) {
        this.currentJob.abort();
      }
      this.minimize(true);
      if (this.dockTab) {
        this.dockTab.remove();
        this.dockTab = null;
      }
      activeWindows.delete(this.videoId);
      if (activeWindows.size === 0 && windowMonitorTimer) {
        clearInterval(windowMonitorTimer);
        windowMonitorTimer = null;
      }
      if (!fromSync) {
        safeGmDelete('win:' + this.videoId);
        safeGmSet('sync_ping', { id: this.videoId, tab: TAB_ID, t: Date.now(), n: Math.random() }, { retryWithEviction: false });
      }
      updateDockHistoryTab();
    }

    applyWindowBounds(nextBounds, persist = false) {
      const clamped = clampWindowBounds(nextBounds, {
        width: window.innerWidth || 1280,
        height: window.innerHeight || 800
      });
      this.bounds = clamped;
      if (this.windowBox) {
        this.windowBox.style.left = `${clamped.left}px`;
        this.windowBox.style.top = `${clamped.top}px`;
        this.windowBox.style.width = `${clamped.width}px`;
        this.windowBox.style.height = `${clamped.height}px`;
      }
      this.updateAdaptiveLayout(clamped.width, clamped.height);
      if (persist) {
        setLastWindowBounds(clamped);
        this.commit(true);
      }
      return clamped;
    }

    resizeWindow(width, height) {
      const cur = this.bounds || computeDefaultWindowBounds({ width: window.innerWidth || 1280, height: window.innerHeight || 800 });
      return this.applyWindowBounds({ ...cur, width, height }, true);
    }

    updateAdaptiveLayout(widthOverride, heightOverride) {
      if (!this.windowBox) return;
      const width = Math.round(widthOverride || this.windowBox.clientWidth || this.bounds?.width || 900);
      const height = Math.round(heightOverride || this.windowBox.clientHeight || this.bounds?.height || 680);
      const flags = getAdaptiveWindowFlags(width, height);
      this.sizeTier = flags.tier;
      this.windowBox.classList.toggle('yt-win-compact', flags.isCompact);
      this.windowBox.classList.toggle('yt-win-medium', flags.isMedium);
      this.windowBox.classList.toggle('yt-win-wide', flags.isWide);
      this.windowBox.classList.toggle('yt-win-short', flags.isShort);
      this.windowBox.classList.toggle('yt-tts-compact', flags.compactTtsBar);
      this.windowBox.classList.toggle('yt-tts-narrow', width < 430);
      this.windowBox.setAttribute('data-size-tier', flags.tier);
      this.windowBox.setAttribute('data-short', flags.isShort ? 'true' : 'false');
      this.windowBox.setAttribute('data-compact-tts', flags.compactTtsBar ? 'true' : 'false');

      const optRow = this.windowBox.querySelector('.yt-options-row');
      const compactToggle = this.windowBox.querySelector('.yt-compact-options-btn');
      if (optRow) {
        if (flags.collapseOptionsRow) {
          optRow.classList.toggle('yt-options-collapsed', !this.compactOptionsOpen);
        } else {
          optRow.classList.remove('yt-options-collapsed');
        }
      }
      if (compactToggle) {
        compactToggle.style.display = flags.collapseOptionsRow ? 'inline-flex' : 'none';
        compactToggle.textContent = this.compactOptionsOpen ? 'Options ▴' : 'Options ▾';
      }
    }

    setupWindowInteractions(headerEl, winBox) {
      const cleanupBase = attachFloatingWindowInteractions({
        box: winBox,
        headerEl,
        initialBounds: this.bounds,
        minWidth: 340,
        minHeight: 300,
        ignoreSelector: 'button, a, input, select, .yt-win-header-btns, .yt-win-overflow-menu',
        getBounds: () => this.bounds,
        onFocus: () => this.focus(),
        onApplyBounds: (b) => {
          if (!this.windowBox || !this.isOpen) return;
          this.applyWindowBounds(b, false);
        },
        onSaveBounds: (b) => {
          this.bounds = b;
          setLastWindowBounds(b);
          this.commit(true);
        }
      });
      this._interactionCleanup.push(cleanupBase);

      if (typeof ResizeObserver !== 'undefined') {
        this._resizeObserver = new ResizeObserver((entries) => {
          for (const entry of entries) {
            const cw = Math.round(entry.contentRect.width);
            const ch = Math.round(entry.contentRect.height);
            if (cw > 0 && ch > 0) {
              this.updateAdaptiveLayout(cw, ch);
            }
          }
        });
        this._resizeObserver.observe(winBox);
      }
    }
