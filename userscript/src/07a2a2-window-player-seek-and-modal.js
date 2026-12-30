    _detachWatchVideoPlaybackSync() {
      if (typeof this._videoSyncCleanup === 'function') {
        try { this._videoSyncCleanup(); } catch (_) {}
        this._videoSyncCleanup = null;
      }
    }

    syncTranscriptWithWatchTime(currentSec, options = {}) {
      if (this.closed || this.mode !== 'transcript') return null;
      const cues = Array.isArray(this.transcriptCues) ? this.transcriptCues : [];
      if (cues.length === 0) return null;
      const clampedSec = Math.max(0, Math.floor(Number(currentSec) || 0));
      const forceScroll = Boolean(options && options.forceScroll);
      if (!forceScroll && clampedSec === this._lastPlaybackSyncSec) return this.currentPlaybackCue;
      this._lastPlaybackSyncSec = clampedSec;
      const prevIdx =
        this.currentPlaybackCue && Array.isArray(cues)
          ? cues.indexOf(this.currentPlaybackCue)
          : -1;
      const resolved = resolveTranscriptPlaybackCue(cues, clampedSec, prevIdx);
      if (resolved.cue && (resolved.changed || forceScroll)) {
        this.highlightActiveTranscriptLine(resolved.cue, {
          kind: 'playback',
          forceScroll
        });
      }
      return resolved.cue;
    }

    attachWatchVideoPlaybackSync() {
      this._detachWatchVideoPlaybackSync();
      if (typeof document === 'undefined' || this.closed) return false;
      const videoEl = document.querySelector('video.html5-main-video, #movie_player video, video');
      if (!videoEl || typeof videoEl.addEventListener !== 'function') return false;
      const isWatchMatch =
        typeof window !== 'undefined' &&
        window.location?.pathname?.includes('/watch') &&
        window.location?.search?.includes(this.videoId);
      const dataVid = videoEl.dataset?.videoId;
      if (!isWatchMatch && dataVid && dataVid !== this.videoId) return false;

      const onTimeUpdate = () => {
        if (this.closed || !this.isOpen || this.mode !== 'transcript') return;
        this.syncTranscriptWithWatchTime(videoEl.currentTime || 0, { forceScroll: false });
      };
      const onSeeked = () => {
        if (this.closed || !this.isOpen || this.mode !== 'transcript') return;
        this.syncTranscriptWithWatchTime(videoEl.currentTime || 0, { forceScroll: true });
      };
      videoEl.addEventListener('timeupdate', onTimeUpdate);
      videoEl.addEventListener('seeked', onSeeked);
      this._videoSyncCleanup = () => {
        try { videoEl.removeEventListener('timeupdate', onTimeUpdate); } catch (_) {}
        try { videoEl.removeEventListener('seeked', onSeeked); } catch (_) {}
      };
      if (Number.isFinite(videoEl.currentTime) && (videoEl.currentTime > 0 || !videoEl.paused)) {
        this.syncTranscriptWithWatchTime(videoEl.currentTime || 0, { forceScroll: false });
      }
      return true;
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
        const resolved = resolveTranscriptPlaybackCue(this.transcriptCues, clampedSec);
        if (resolved.cue) {
          this.highlightActiveTranscriptLine(resolved.cue, { kind: 'playback', forceScroll: true });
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
      this.attachWatchVideoPlaybackSync();
      if (this.ttsState !== 'idle') {
        if (this.mode === 'transcript' && this.currentSpeakingCue) {
          this.highlightActiveTranscriptLine(this.currentSpeakingCue, { kind: 'tts' });
        }
        this.updateTtsUI();
      } else if (this.mode === 'transcript' && this.currentPlaybackCue) {
        this.highlightActiveTranscriptLine(this.currentPlaybackCue, { kind: 'playback', forceScroll: true });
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
