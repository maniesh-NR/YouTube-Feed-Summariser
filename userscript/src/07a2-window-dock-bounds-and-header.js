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

    seekPlayer(seconds) {
      const clampedSec = Math.max(0, Math.floor(Number(seconds) || 0));
      this.lastSeekSeconds = clampedSec;
      const tsLabel = formatSecondsToTimestamp(clampedSec);

      // Seek active watch page video element when inspecting the same video
      try {
        const isWatchMatch =
          typeof window !== 'undefined' &&
          window.location?.pathname?.includes('/watch') &&
          window.location?.search?.includes(this.videoId);
        const videoEl = document.querySelector('video.html5-main-video, #movie_player video, video');
        if (videoEl && (isWatchMatch || videoEl.dataset?.videoId === this.videoId)) {
          videoEl.currentTime = clampedSec;
        }
      } catch (_) {}

      if (this.transcriptCues && this.transcriptCues.length > 0) {
        const cueIdx = findTranscriptCueIndexForSeconds(this.transcriptCues, clampedSec);
        if (cueIdx >= 0 && this.transcriptCues[cueIdx]) {
          this.highlightActiveTranscriptLine(this.transcriptCues[cueIdx]);
        }
      }

      if (this.playerSlot) {
        this.playerSlot.style.display = 'block';
        clearEl(this.playerSlot);

        const seekBadge = h(
          'div',
          {
            className: 'yt-player-seek-badge',
            'data-seek-sec': String(clampedSec)
          },
          `Jumped to ${tsLabel}`
        );

        const closePlayer = h(
          'button',
          {
            className: 'yt-player-close-btn',
            title: 'Close player',
            onclick: () => this.stopPlayer()
          },
          iconClose(16)
        );

        const iframe = h('iframe', {
          src: `https://www.youtube.com/embed/${encodeURIComponent(this.videoId)}?start=${clampedSec}&autoplay=1&rel=0`,
          className: 'yt-player-iframe',
          referrerpolicy: 'strict-origin-when-cross-origin',
          allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share',
          allowfullscreen: true
        });

        this.playerIframe = iframe;
        this.playerSlot.appendChild(seekBadge);
        this.playerSlot.appendChild(closePlayer);
        this.playerSlot.appendChild(iframe);
      }

      if (this.bodyEl) {
        const chBtns = Array.from(this.bodyEl.querySelectorAll('.yt-chapter-btn'));
        const chSegs = Array.from(this.bodyEl.querySelectorAll('.yt-chapter-scrubber-seg'));
        let activeIdx = -1;
        const chapterList = Array.isArray(this._renderedChapters) ? this._renderedChapters : [];
        if (chapterList.length > 0) {
          activeIdx = resolveActiveChapterIndex(chapterList, clampedSec);
        } else {
          chBtns.forEach((btn, idx) => {
            const chSec = Number(btn.getAttribute('data-chapter-sec') || '0');
            if (chSec <= clampedSec) activeIdx = idx;
          });
        }
        chBtns.forEach((btn, idx) => {
          const isAct = idx === activeIdx;
          btn.classList.toggle('active', isAct);
          if (isAct) btn.setAttribute('aria-current', 'location');
          else btn.removeAttribute('aria-current');
        });
        chSegs.forEach((seg, idx) => {
          const isAct = idx === activeIdx;
          const isPast = activeIdx > idx;
          seg.classList.toggle('active', isAct);
          seg.classList.toggle('past', isPast);
          seg.setAttribute('aria-pressed', isAct ? 'true' : 'false');
        });
        const readoutEl = this.bodyEl.querySelector('.yt-chapter-active-readout');
        if (readoutEl) {
          const activeCh = activeIdx >= 0 ? chapterList[activeIdx] : null;
          if (activeCh) {
            const cleanTs = String(activeCh.tsStr || '').replace(/[\[\]]/g, '') || formatSecondsToTimestamp(activeCh.startSec);
            readoutEl.textContent = ` · ${cleanTs} ${activeCh.title}`;
          } else {
            readoutEl.textContent = '';
          }
        }
      }

      this.showTtsFeedback(`⏱ Jumped to ${tsLabel}`);
      announceLive(`Jumped to ${tsLabel}`);
    }

    jumpToChapter(chapter) {
      if (!chapter) return;
      const startSec = Math.max(0, Math.floor(Number(chapter.startSec) || 0));
      this.seekPlayer(startSec);
      if (!this.bodyEl || !this.bodyEl.isConnected) return;

      const reducedMotion =
        typeof window !== 'undefined' &&
        Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

      let target = null;
      if (this.mode === 'transcript') {
        if (Array.isArray(this.transcriptCues) && this.transcriptCues.length > 0) {
          const cueIdx = findTranscriptCueIndexForSeconds(this.transcriptCues, startSec);
          if (cueIdx >= 0 && this.transcriptCues[cueIdx]?.lineEl) {
            target = this.transcriptCues[cueIdx].lineEl;
          }
        }
        if (!target) {
          target = this.bodyEl.querySelector(`.yt-transcript-line[data-start-sec="${startSec}"]`);
        }
      } else {
        target =
          this.bodyEl.querySelector(`.yt-markdown-body [data-chapter-sec="${startSec}"]`) ||
          this.bodyEl.querySelector(`.yt-markdown-body .yt-ts-link[data-seek-sec="${startSec}"]`);

        if (!target) {
          const allLinks = Array.from(this.bodyEl.querySelectorAll('.yt-markdown-body .yt-ts-link[data-seek-sec]'));
          let bestDiff = Infinity;
          for (const link of allLinks) {
            const s = Number(link.getAttribute('data-seek-sec'));
            if (!Number.isFinite(s)) continue;
            const diff = Math.abs(s - startSec);
            if (diff <= 5 && diff < bestDiff) {
              bestDiff = diff;
              target = link;
            }
          }
        }

        if (!target) {
          const wantLabel = normalizeChapterJumpLabel(chapter.title || '');
          if (wantLabel) {
            const headings = Array.from(
              this.bodyEl.querySelectorAll('.yt-markdown-body h3, .yt-markdown-body h4, .yt-markdown-body p')
            );
            target =
              headings.find((el) => normalizeChapterJumpLabel(el.textContent || '').includes(wantLabel)) || null;
          }
        }
      }

      if (target && typeof target.scrollIntoView === 'function') {
        if (this._sectionJumpHighlightTimer) {
          clearTimeout(this._sectionJumpHighlightTimer);
          this._sectionJumpHighlightTimer = null;
        }
        if (this._lastSectionJumpEl) {
          this._lastSectionJumpEl.classList.remove('yt-section-jump-target');
          this._lastSectionJumpEl = null;
        }
        try {
          target.scrollIntoView({
            behavior: reducedMotion ? 'auto' : 'smooth',
            block: 'center'
          });
        } catch (_) {
          target.scrollIntoView();
        }
        target.classList.add('yt-section-jump-target');
        this._lastSectionJumpEl = target;
        this._sectionJumpHighlightTimer = setTimeout(() => {
          target.classList.remove('yt-section-jump-target');
          if (this._lastSectionJumpEl === target) this._lastSectionJumpEl = null;
          this._sectionJumpHighlightTimer = null;
        }, 1400);
      }
    }

    stopPlayer() {
      if (this.playerSlot) {
        clearEl(this.playerSlot);
        this.playerSlot.style.display = 'none';
      }
      this.playerIframe = null;
    }

    showModal() {
      if (this.closed) return;
      this.cleanupWindowInteractions();
      if (this.modalScrim) this.modalScrim.remove();

      this.isOpen = true;
      const clamped = clampWindowBounds(
        this.bounds || computeDefaultWindowBounds({ width: window.innerWidth || 1280, height: window.innerHeight || 800 }),
        { width: window.innerWidth || 1280, height: window.innerHeight || 800 }
      );
      this.bounds = clamped;

      const scrim = h('div', {
        className: 'yt-modal-scrim yt-floating-scrim',
        style: `z-index: ${computeTieredOverlayZIndex('floating_window', this.zIndex || 1, 'userscript')};`
      });

      const winBox = h('div', {
        className: `yt-window-box yt-floating-window ${maximizedWindow === this ? 'focused' : ''} ${this.readabilityMode ? 'yt-readability-active yt-theme-' + this.readabilityTheme : ''}`,
        'data-video-id': this.videoId,
        style: `left:${clamped.left}px;top:${clamped.top}px;width:${clamped.width}px;height:${clamped.height}px;`,
        onwheel: (e) => e.stopPropagation()
      });
      this.windowBox = winBox;
      this.el = winBox;

      // 1. Header
      const header = this.buildHeader();
      this.headerEl = header;
      winBox.appendChild(header);

      // 2. Toolbar
      const toolbar = this.buildToolbar();
      this.toolbarEl = toolbar;
      winBox.appendChild(toolbar);

      // 3. Advanced panel
      const advPanel = this.buildAdvancedPanel();
      this.advPanelEl = advPanel;
      winBox.appendChild(advPanel);

      // 4. In-window player slot
      const playerSlot = h('div', { className: 'yt-player-slot', style: 'display:none;' });
      this.playerSlot = playerSlot;
      winBox.appendChild(playerSlot);

      // 5. Body
      const body = h('div', { className: 'yt-window-body' });
      this.bodyEl = body;
      winBox.appendChild(body);

      // 6. Composer pinned below body
      const composer = this.buildComposer();
      this.composerWrapEl = composer;
      winBox.appendChild(composer);

      this.setupWindowInteractions(header, winBox);
      scrim.appendChild(winBox);
      modalsContainer.appendChild(scrim);
      this.modalScrim = scrim;

      this.updateAdaptiveLayout(clamped.width, clamped.height);
      this.focus();
      this._lastBodyRenderSig = '';
      this.renderBody();
      if (this.ttsState !== 'idle') {
        if (this.mode === 'transcript' && this.currentSpeakingCue) {
          this.highlightActiveTranscriptLine(this.currentSpeakingCue);
        }
        this.updateTtsUI();
      }
    }

    openHeaderOverflowMenu(anchorEl) {
      if (this.winOverflowMenuEl) {
        this.closeWindowPopovers({ restoreFocus: false });
        return;
      }
      this.closeWindowPopovers({ restoreFocus: false });
      this._overflowTriggerEl = anchorEl || null;

      const menu = h('div', {
        className: 'yt-win-overflow-menu',
        onclick: (e) => e.stopPropagation()
      });

      const addItem = (iconNode, label, onClick) => {
        const item = h(
          'button',
          {
            className: 'yt-export-item',
            onclick: () => {
              this.closeWindowPopovers({ restoreFocus: false });
              onClick();
            }
          },
          iconNode,
          h('span', { className: 'yt-export-item-title' }, label)
        );
        menu.appendChild(item);
      };

      addItem(iconGear(15), 'Settings & Appearance', () => openSettingsDialog(() => this.renderAll()));
      addItem(iconExport(15), 'Export (.txt / .pdf / .json / .md)', () => this.openExportMenu(anchorEl));
      addItem(iconHistory(15), 'Previous summaries (History)', () => openHistoryDialog());
      addItem(iconCopy(15), 'Copy video URL', () => {
        const videoUrl = safeWatchUrl(this.videoId);
        if (videoUrl) copyTextSafely(videoUrl);
      });
      addItem(iconExternal(15), 'Open video in new tab', () => {
        openSafeExternalWindow(window, safeWatchUrl(this.videoId));
      });

      const rect = anchorEl.getBoundingClientRect();
      const parentRect = (this.windowBox || document.body).getBoundingClientRect();
      menu.style.top = `${rect.bottom - parentRect.top + 6}px`;
      menu.style.right = `${Math.max(8, parentRect.right - rect.right)}px`;

      const closeHandler = (e) => {
        if (!menu.contains(e.target) && e.target !== anchorEl) {
          this.closeWindowPopovers({ restoreFocus: false });
        }
      };
      this._overflowCloseHandler = closeHandler;
      this._overflowMenuTimer = setTimeout(() => {
        this._overflowMenuTimer = null;
        if (this.winOverflowMenuEl === menu) {
          document.addEventListener('click', closeHandler, true);
        }
      }, 30);

      (this.windowBox || modalsContainer).appendChild(menu);
      this.winOverflowMenuEl = menu;
    }

    syncHeaderTitleDom() {
      if (this.title && this.title !== this._lastHeaderDisplayTitle) {
        if (this.titleDisplayMode === 'ai' && this.aiTitle && this.title !== this.aiTitle) {
          this.aiTitle = this.title;
        } else if (this.title !== this.aiTitle) {
          this.originalTitle = this.title;
        }
      }
      const rawAi = this.aiTitle || getCachedAltTitle(this.videoId) || '';
      const resolvedAi = rawAi ? applyAiMadePrefix(rawAi, false) : rawAi;
      if (resolvedAi && resolvedAi !== this.aiTitle) this.aiTitle = resolvedAi;
      const state = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: resolvedAi,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });
      this._lastHeaderDisplayTitle = state.displayTitle;
      this.title = state.displayTitle;
      const linkEl = this.windowBox?.querySelector('.yt-win-title-link, .yt-win-title');
      if (linkEl) {
        linkEl.textContent = state.displayTitle;
        linkEl.title = safeWatchUrl(this.videoId)
          ? `${state.displayTitle} (Open video in new tab)`
          : state.displayTitle;
      }
      const switchBtn = this.windowBox?.querySelector('.yt-win-title-switch-btn');
      if (switchBtn) {
        clearEl(switchBtn);
        switchBtn.appendChild(iconSync(13));
        const label = this.titleSwitching ? '…' : state.mode === 'ai' ? 'Orig' : 'AI';
        switchBtn.appendChild(h('span', {}, label));
        switchBtn.classList.toggle('active-ai', state.mode === 'ai');
        switchBtn.disabled = Boolean(this.titleSwitching);
        switchBtn.title = state.mode === 'ai'
          ? `Showing AI descriptive title — click to switch to original: "${this.originalTitle}"`
          : state.hasAiTitle
            ? `Showing original title — click to switch to AI title: "${this.aiTitle}"`
            : 'Showing original title — click to generate and switch to AI descriptive title';
      }
      const regenBtn = this.windowBox?.querySelector('.yt-win-title-regen-btn');
      if (regenBtn) {
        regenBtn.disabled = Boolean(this.titleSwitching);
        regenBtn.classList.toggle('loading', Boolean(this.titleSwitching));
      }
      this.renderDockTab();
    }

    async regenerateHeaderTitle() {
      if (this.closed || !this.videoId) return null;
      const targetVideoId = this.videoId;
      const opSeq = (this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1);
      const isHeaderOpCurrent = () =>
        Boolean(!this.closed && this.videoId === targetVideoId && this._headerTitleOpSeq === opSeq);

      deleteCachedAltTitle(targetVideoId);
      invalidateFrameSelectionCacheForVideo(targetVideoId);
      this._regenTitleSeq = (this._regenTitleSeq || 0) + 1;
      this.aiTitle = '';
      this.titleSwitching = true;
      this.syncHeaderTitleDom();
      try {
        const gen = await generateAlternativeTitle(targetVideoId, this.originalTitle, {
          bypassCache: true,
          variantIndex: this._regenTitleSeq
        });
        if (!isHeaderOpCurrent()) return null;
        if (gen) {
          this.aiTitle = gen;
          this.titleDisplayMode = 'ai';
          this.commit(true);
          if (typeof document !== 'undefined') {
            document.querySelectorAll(`[data-ytais-video-id="${targetVideoId}"]`).forEach((card) => {
              if (card.dataset?.ytaisVideoId !== targetVideoId) return;
              card._aiTitle = gen;
              const titleEl = typeof getCardTitleElement === 'function' ? getCardTitleElement(card) : null;
              if (titleEl && card._currentTitleMode === 'ai' && typeof setCardTitleText === 'function') {
                setCardTitleText(card, titleEl, gen);
              }
            });
          }
          announceLive('Regenerated AI video title');
          return gen;
        } else {
          showGlobalToast('AI title unavailable — summarize video or add an API key first');
        }
      } catch (err) {
        if (!isHeaderOpCurrent()) return null;
        if (!isAbortError(err)) {
          showGlobalToast('Could not regenerate AI title right now');
        }
      } finally {
        if (this._headerTitleOpSeq === opSeq) {
          this.titleSwitching = false;
          if (!this.closed) this.syncHeaderTitleDom();
        }
      }
      return null;
    }

    async toggleHeaderTitleMode() {
      if (this.closed || !this.videoId) return;
      const targetVideoId = this.videoId;
      const cachedAi = this.aiTitle || getCachedAltTitle(targetVideoId) || '';
      if (cachedAi && !this.aiTitle) this.aiTitle = cachedAi;

      const cur = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: this.aiTitle,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });

      if (cur.mode === 'ai') {
        this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1;
        this.titleSwitching = false;
        this.titleDisplayMode = 'original';
        this.syncHeaderTitleDom();
        this.commit(true);
        return;
      }

      if (this.aiTitle) {
        this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1;
        this.titleSwitching = false;
        this.titleDisplayMode = 'ai';
        this.syncHeaderTitleDom();
        this.commit(true);
        return;
      }

      const opSeq = (this._headerTitleOpSeq = (this._headerTitleOpSeq || 0) + 1);
      const isHeaderOpCurrent = () =>
        Boolean(!this.closed && this.videoId === targetVideoId && this._headerTitleOpSeq === opSeq);

      this.titleSwitching = true;
      this.syncHeaderTitleDom();
      try {
        const gen = await generateAlternativeTitle(targetVideoId, this.originalTitle);
        if (!isHeaderOpCurrent()) return;
        if (gen) {
          this.aiTitle = gen;
          this.titleDisplayMode = 'ai';
          this.commit(true);
        } else {
          showGlobalToast('AI title unavailable — summarize video or add an API key first');
        }
      } catch (err) {
        if (!isHeaderOpCurrent()) return;
        if (!isAbortError(err)) {
          showGlobalToast('Could not generate AI title right now');
        }
      } finally {
        if (this._headerTitleOpSeq === opSeq) {
          this.titleSwitching = false;
          if (!this.closed) this.syncHeaderTitleDom();
        }
      }
    }

    buildHeader() {
      const header = h('div', { className: 'yt-win-header', title: 'Drag header to move window' });
      const titleCol = h('div', { className: 'yt-win-title-col' });
      const titleRow = h('div', { className: 'yt-win-title-row' });
      if (this.title && this.title !== this._lastHeaderDisplayTitle) {
        if (this.titleDisplayMode === 'ai' && this.aiTitle && this.title !== this.aiTitle) {
          this.aiTitle = this.title;
        } else if (this.title !== this.aiTitle) {
          this.originalTitle = this.title;
        }
      }
      const rawAi = this.aiTitle || getCachedAltTitle(this.videoId) || '';
      const resolvedAi = rawAi ? applyAiMadePrefix(rawAi, false) : rawAi;
      if (resolvedAi && resolvedAi !== this.aiTitle) this.aiTitle = resolvedAi;
      const titleState = resolveSummaryWindowDisplayTitle({
        mode: this.titleDisplayMode,
        aiTitle: resolvedAi,
        originalTitle: this.originalTitle,
        fallbackTitle: this.title
      });
      this._lastHeaderDisplayTitle = titleState.displayTitle;
      this.title = titleState.displayTitle;
      const safeTitleWatchUrl = safeWatchUrl(this.videoId);
      const titleEl = safeTitleWatchUrl
        ? h(
            'a',
            {
              className: 'yt-win-title yt-win-title-link',
              href: safeTitleWatchUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
              title: `${titleState.displayTitle} (Open video in new tab)`
            },
            titleState.displayTitle
          )
        : h(
            'span',
            {
              className: 'yt-win-title',
              title: titleState.displayTitle
            },
            titleState.displayTitle
          );
      const titleSwitchBtn = h(
        'button',
        {
          type: 'button',
          className: `yt-win-title-switch-btn ${titleState.mode === 'ai' ? 'active-ai' : ''}`,
          'aria-label': titleState.mode === 'ai' ? 'Switch to original video title' : 'Switch to AI-generated title',
          title:
            titleState.mode === 'ai'
              ? `Showing AI title — click for original: "${this.originalTitle}"`
              : titleState.hasAiTitle
                ? `Showing original title — click for AI: "${this.aiTitle}"`
                : 'Generate & switch to AI descriptive title',
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.toggleHeaderTitleMode();
          }
        },
        iconSync(13),
        h('span', {}, this.titleSwitching ? '…' : titleState.mode === 'ai' ? 'Orig' : 'AI')
      );
      const titleRegenBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-win-title-regen-btn',
          'aria-label': 'Regenerate AI video title',
          title: 'Regenerate AI video title',
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            this.regenerateHeaderTitle();
          }
        },
        iconRefresh(13)
      );
      const statusLine = h('div', { className: 'yt-win-status-line' });
      this.statusLineEl = statusLine;
      const headerTtsProgressFill = h('div', { className: 'yt-header-tts-progress-fill', style: 'width:0%;' });
      const headerTtsProgressBar = h(
        'div',
        {
          className: 'yt-header-tts-progress-track',
          role: 'progressbar',
          'aria-label': 'Translated transcript TTS progress',
          'aria-valuemin': '0',
          'aria-valuemax': '0',
          'aria-valuenow': '0'
        },
        headerTtsProgressFill
      );
      const headerTtsProgressLabel = h('span', { className: 'yt-header-tts-progress-label' }, '0/0');
      const headerTtsProgressWrap = h(
        'div',
        {
          className: 'yt-header-tts-progress',
          style: 'display:none;',
          'data-testid': 'header-translated-tts-progress'
        },
        headerTtsProgressBar,
        headerTtsProgressLabel
      );
      this.headerTtsProgressWrap = headerTtsProgressWrap;
      this.headerTtsProgressBarEl = headerTtsProgressBar;
      this.headerTtsProgressFillEl = headerTtsProgressFill;
      this.headerTtsProgressLabelEl = headerTtsProgressLabel;
      titleRow.appendChild(titleEl);
      titleRow.appendChild(titleSwitchBtn);
      titleRow.appendChild(titleRegenBtn);
      titleCol.appendChild(titleRow);
      titleCol.appendChild(statusLine);
      titleCol.appendChild(headerTtsProgressWrap);

      const btnGroup = h('div', { className: 'yt-win-header-btns' });

      const readabilityBtn = h(
        'button',
        {
          className: `yt-win-btn yt-win-readability-btn ${this.readabilityMode ? 'active' : ''}`,
          title: this.readabilityMode
            ? 'Exit Readability Mode (Return to standard interactive view)'
            : 'Readability Mode (Clean, centered distraction-free reader)',
          onclick: () => this.toggleReadability()
        },
        iconBook(18)
      );
      this.headerReadabilityBtn = readabilityBtn;

      const settingsBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-settings-btn',
          title: 'Settings, Theme & Typography Formatting',
          'aria-label': 'Settings',
          onclick: (e) => {
            e.stopPropagation();
            openSettingsDialog(() => this.renderAll());
          }
        },
        iconGear(18)
      );

      const exportBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-export-btn yt-win-secondary-btn',
          title: 'Export summary / transcript (.txt, .pdf, or .json)',
          onclick: (e) => {
            e.stopPropagation();
            this.openExportMenu(exportBtn);
          }
        },
        iconExport(18)
      );

      const historyBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-history-btn yt-win-secondary-btn',
          title: 'Browse previous summaries (History)',
          onclick: () => openHistoryDialog()
        },
        iconHistory(18)
      );

      const copyUrlBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-copy-btn yt-win-secondary-btn',
          title: 'Copy video URL',
          onclick: () => {
            const videoUrl = safeWatchUrl(this.videoId);
            if (!videoUrl) return;
            copyTextSafely(videoUrl);
            copyUrlBtn.classList.add('copied');
            clearEl(copyUrlBtn);
            copyUrlBtn.appendChild(iconCheck(18));
            copyUrlBtn.title = 'Copied video URL!';
            setTimeout(() => {
              copyUrlBtn.classList.remove('copied');
              clearEl(copyUrlBtn);
              copyUrlBtn.appendChild(iconCopy(18));
              copyUrlBtn.title = 'Copy video URL';
            }, 1800);
          }
        },
        iconCopy(18)
      );

      const openUrlBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-open-btn yt-win-secondary-btn',
          title: 'Open video in new tab',
          onclick: () => {
            openSafeExternalWindow(window, safeWatchUrl(this.videoId));
          }
        },
        iconExternal(18)
      );

      const overflowBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-overflow-btn',
          title: 'More actions',
          'aria-label': 'More window actions',
          onclick: (e) => {
            e.stopPropagation();
            this.openHeaderOverflowMenu(overflowBtn);
          }
        },
        iconMoreVert(18)
      );

      const minBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-min-btn',
          title: 'Minimize (Esc)',
          onclick: () => this.minimize()
        },
        iconMinimize(20)
      );
      const closeBtn = h(
        'button',
        {
          className: 'yt-win-btn yt-win-close-btn',
          title: 'Close window',
          onclick: () => this.close()
        },
        iconClose(20)
      );

      btnGroup.appendChild(readabilityBtn);
      btnGroup.appendChild(settingsBtn);
      btnGroup.appendChild(exportBtn);
      btnGroup.appendChild(historyBtn);
      btnGroup.appendChild(copyUrlBtn);
      btnGroup.appendChild(openUrlBtn);
      btnGroup.appendChild(overflowBtn);
      btnGroup.appendChild(minBtn);
      btnGroup.appendChild(closeBtn);

      const dragGrip = h(
        'button',
        {
          className: 'yt-win-drag-grip',
          type: 'button',
          tabindex: '0',
          'aria-label': 'Move summary window with arrow keys',
          title: 'Drag or press Arrow keys (Shift for larger steps) to move window'
        },
        iconDragGrip(16)
      );

      header.appendChild(dragGrip);
      header.appendChild(titleCol);
      header.appendChild(btnGroup);
      this.renderStatus();
      return header;
    }

    renderStatus() {
      if (!this.statusLineEl) return;

      let text = 'Idle';
      if (this.status === 'loading') {
        text = this.owner === TAB_ID ? (this.phase || 'Working…') : 'Working in another tab…';
      } else if (this.status === 'done') {
        text = this.cacheDate ? `Cached from ${new Date(this.cacheDate).toLocaleDateString()}` : 'Completed';
      } else if (this.status === 'error') {
        text = `Error: ${this.errMsg}`;
      }
      if (this.statusLineEl.textContent !== text) {
        this.statusLineEl.textContent = text;
      }
      this.updateHeaderTranslatedTtsProgress();
      this.renderDockTab();
    }

    updateHeaderTranslatedTtsProgress() {
      if (!this.headerTtsProgressWrap || !this.headerTtsProgressBarEl || !this.headerTtsProgressFillEl || !this.headerTtsProgressLabelEl) {
        return;
      }
      const prog = computeTranslatedTranscriptTtsProgress({
        mode: this.mode,
        translationActive: this.translationActive,
        translatedText: this.translatedText,
        ttsStatus: this.ttsState,
        activeLineIndex: typeof this.currentSpeakingCue?.lineIndex === 'number' ? this.currentSpeakingCue.lineIndex : null,
        activeTimestamp: this.currentSpeakingCue?.tsStr || null,
        cues: this.mode === 'transcript' && this.translationActive && Array.isArray(this.transcriptCues) && this.transcriptCues.length > 0 ? this.transcriptCues : null,
        targetLanguage: this.translatedLang || this.translateTargetLang,
        skipSilence: this.skipSilence !== false
      });
      if (!prog.visible) {
        this.headerTtsProgressWrap.style.display = 'none';
        return;
      }
      this.headerTtsProgressWrap.style.display = 'flex';
      this.headerTtsProgressWrap.setAttribute('data-tts-status', String(this.ttsState || 'idle'));
      this.headerTtsProgressWrap.setAttribute('data-current-segment', String(prog.currentSegment));
      this.headerTtsProgressWrap.setAttribute('data-total-segments', String(prog.totalSegments));
      this.headerTtsProgressWrap.setAttribute('data-progress-percent', String(prog.percent));
      this.headerTtsProgressWrap.classList.toggle('playing', prog.isPlaying);
      this.headerTtsProgressWrap.classList.toggle('paused', prog.isPaused);
      this.headerTtsProgressBarEl.setAttribute('aria-label', prog.ariaLabel);
      this.headerTtsProgressBarEl.setAttribute('aria-valuemax', String(prog.totalSegments));
      this.headerTtsProgressBarEl.setAttribute('aria-valuenow', String(prog.currentSegment));
      this.headerTtsProgressBarEl.setAttribute(
        'aria-valuetext',
        `${prog.currentSegment} of ${prog.totalSegments} segments (${prog.percent}%)`
      );
      this.headerTtsProgressFillEl.style.width = `${prog.percent}%`;
      this.headerTtsProgressLabelEl.textContent = `${prog.summaryText} · ${prog.percent}%`;
    }
