    onModeOrSourceChanged() {
      this.stopTts();
      this.stopPodcastPlayback();
      this.stopVoiceRecognition();
      this.stopPodcastVoiceRecognition();
      this.cancelFactCheck('Mode or source changed');
      this.cancelTranslation('Mode or source changed', { clearResult: true });
      if (this.mode !== 'podcast' && typeof this.cancelPodcastInteraction === 'function') {
        this.cancelPodcastInteraction('Mode switched away from podcast');
      }
      if (this.mode === 'podcast') {
        this.podcastSummaryText = this.getResolvedSummaryForPodcast();
        if (!this.podcastEpisode) {
          this.podcastEpisode = readPodcastEpisode(this.videoId);
          if (this.podcastEpisode?.hosts?.length >= 2) {
            this.podcastHostCount = normalizePodcastHostCount(
              this.podcastEpisode.hostCount || this.podcastEpisode.hosts.length,
              2,
              CONFIG.podcastMaxHosts || 6
            );
            this.podcastHosts = buildDefaultPodcastHosts(this.podcastHostCount, this.podcastEpisode.hosts);
          }
        }
        this.status = this.podcastEpisode || this.podcastSummaryText ? 'done' : 'idle';
        this.commit(true);
        this.renderAll();
        return;
      }

      this.stopPodcastPlayback();
      this.stopPodcastVoiceRecognition();
      const persistedChat = readFollowUpChatHistory(this.videoId);
      const cached = readCache(this.videoId, this.mode, this.source, false, this.getSummaryPersona());
      if (cached) {
        this.loadFromCache(cached);
      } else {
        this.text = '';
        this.sources = [];
        this.turns = persistedChat;
        this.images = {};
        this.fact = null;
        this.factStatus = 'idle';
        this.factError = '';
        this.status = 'idle';
      }
      this.commit(true);
      this.renderAll();
    }

    loadFromCache(entry) {
      this.cancelFactCheck('Loaded cached entry');
      this.cancelTranslation('Loaded cached entry', { clearResult: true });
      this.text = entry.text || '';
      this.sources = entry.sources || [];
      this.notes = entry.notes || [];
      const persistedChat = readFollowUpChatHistory(this.videoId);
      const entryTurns = normalizeFollowUpTurnsList(entry.turns || []);
      this.turns = persistedChat.length >= entryTurns.length ? persistedChat : entryTurns;
      this.editingTurnIdx = -1;
      this.lastFollowUpError = null;
      this.images = entry.images || {};
      this.fact = entry.fact || null;
      this.factStatus = this.fact ? 'done' : 'idle';
      this.factError = '';
      this.chapters = Array.isArray(entry.chapters) ? entry.chapters : [];
      this.modelId = entry.model || this.modelId;
      this.cacheDate = entry.ts || null;
      this.status = 'done';
      this.busy = false;
      this.unread = false;
    }

    toggleReadability(forceVal = null) {
      this.readabilityMode = forceVal !== null ? Boolean(forceVal) : !this.readabilityMode;
      if (this.readabilityMode && this.syncYouTubeTheme) {
        this.readabilityTheme = detectYouTubeTheme();
        this.setupYouTubeThemeObserver();
      } else if (!this.readabilityMode && this.ytThemeObserver) {
        this.ytThemeObserver.disconnect();
        this.ytThemeObserver = null;
      }
      if (this.windowBox) {
        this.windowBox.classList.toggle('yt-readability-active', this.readabilityMode);
        this.windowBox.classList.remove('yt-theme-system', 'yt-theme-light', 'yt-theme-sepia', 'yt-theme-dark');
        if (this.readabilityMode) {
          this.windowBox.classList.add(`yt-theme-${this.readabilityTheme}`);
        }
        const headerReadBtn = this.windowBox.querySelector('.yt-win-readability-btn');
        if (headerReadBtn) {
          headerReadBtn.classList.toggle('active', this.readabilityMode);
          headerReadBtn.title = this.readabilityMode
            ? 'Exit Readability Mode (Return to standard interactive view)'
            : 'Readability Mode (Clean, centered distraction-free reader)';
        }
      }
      this.renderBody();
    }

    setReadabilityTheme(theme, userInitiated = true) {
      const valid = ['system', 'light', 'sepia', 'dark'];
      this.readabilityTheme = valid.includes(theme) ? theme : 'system';
      if (userInitiated) {
        this.syncYouTubeTheme = false;
      }
      setLastReadabilityTheme(this.readabilityTheme);
      this.commit(true);
      if (this.windowBox) {
        this.windowBox.classList.remove('yt-theme-system', 'yt-theme-light', 'yt-theme-sepia', 'yt-theme-dark');
        this.windowBox.classList.add(`yt-theme-${this.readabilityTheme}`);
      }
      this.renderBody();
    }

    setSyncYouTubeTheme(enable) {
      this.syncYouTubeTheme = Boolean(enable);
      setLastSyncYouTubeTheme(this.syncYouTubeTheme);
      if (this.syncYouTubeTheme) {
        this.readabilityTheme = detectYouTubeTheme();
        setLastReadabilityTheme(this.readabilityTheme);
        this.setupYouTubeThemeObserver();
      }
      this.commit(true);
      if (this.windowBox) {
        this.windowBox.classList.remove('yt-theme-system', 'yt-theme-light', 'yt-theme-sepia', 'yt-theme-dark');
        this.windowBox.classList.add(`yt-theme-${this.readabilityTheme}`);
      }
      this.renderBody();
    }

    setupYouTubeThemeObserver() {
      if (this.ytThemeObserver) return;
      if (typeof MutationObserver === 'undefined') return;

      const handleThemeMutation = () => {
        if (!this.syncYouTubeTheme || !this.readabilityMode) return;
        const detected = detectYouTubeTheme();
        if (this.readabilityTheme !== detected) {
          this.readabilityTheme = detected;
          setLastReadabilityTheme(this.readabilityTheme);
          if (this.windowBox) {
            this.windowBox.classList.remove('yt-theme-system', 'yt-theme-light', 'yt-theme-sepia', 'yt-theme-dark');
            this.windowBox.classList.add(`yt-theme-${this.readabilityTheme}`);
          }
          this.renderBody();
        }
      };

      this.ytThemeObserver = new MutationObserver(() => {
        handleThemeMutation();
      });

      if (document.documentElement) {
        this.ytThemeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ['dark', 'theme', 'class', 'style']
        });
      }
      const ytdApp = document.querySelector('ytd-app');
      if (ytdApp) {
        this.ytThemeObserver.observe(ytdApp, {
          attributes: true,
          attributeFilter: ['dark', 'theme']
        });
      }
    }

