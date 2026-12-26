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

    buildReadabilityView() {
      const wrap = h('div', {
        className: `yt-readability-container yt-readability-theme-${this.readabilityTheme} theme-${this.readabilityTheme}`
      });
      this.readabilityContainer = wrap;

      // Calculate words and read time
      const words = (this.text || '').trim().split(/\s+/).filter(Boolean).length;
      const readMin = Math.max(1, Math.ceil(words / 220));

      // 1. Reader Controls Bar
      const bar = h('div', { className: 'yt-readability-bar' });

      const exitBtn = h(
        'button',
        {
          className: 'yt-readability-btn yt-readability-exit-btn',
          title: 'Exit Readability Mode',
          onclick: () => this.toggleReadability(false)
        },
        iconClose(14),
        h('span', {}, 'Exit Reader')
      );

      // Theme Selector: System, Light, Sepia, Dark
      const themeGroup = h('div', {
        className: 'yt-readability-theme-group',
        title: `Reading Theme: ${this.readabilityTheme}`
      });

      // Theme Synchronization Toggle with YouTube
      const currentYtTheme = detectYouTubeTheme();
      const syncBtn = h(
        'button',
        {
          className: `yt-readability-btn yt-readability-sync-theme-btn ${this.syncYouTubeTheme ? 'active' : ''}`,
          title: this.syncYouTubeTheme
            ? `YouTube Theme Sync: ON (Detected: ${currentYtTheme.toUpperCase()} mode — auto-matching YouTube)`
            : 'YouTube Theme Sync: OFF (Click to automatically synchronize Reader view with YouTube\'s Dark/Light mode)',
          onclick: () => this.setSyncYouTubeTheme(!this.syncYouTubeTheme)
        },
        iconSync(13),
        h('span', { className: 'yt-sync-label' }, this.syncYouTubeTheme ? `Sync YouTube (${currentYtTheme})` : 'Sync YouTube')
      );

      const themes = [
        { id: 'system', label: 'System', title: 'System default (follows OS dark/light mode)' },
        { id: 'light', label: 'Light', title: 'Comfortable clean light reading mode' },
        { id: 'sepia', label: 'Sepia', title: 'Warm parchment sepia reading mode' },
        { id: 'dark', label: 'Dark', title: 'High-contrast dark mode' }
      ];

      for (const t of themes) {
        const btn = h(
          'button',
          {
            className: `yt-readability-theme-btn ${this.readabilityTheme === t.id ? 'active' : ''}`,
            title: t.title,
            'data-theme': t.id,
            onclick: () => this.setReadabilityTheme(t.id)
          },
          t.label
        );
        themeGroup.appendChild(btn);
      }

      const themeSelect = h(
        'select',
        {
          className: 'yt-select yt-readability-theme-select',
          title: 'Select reading theme',
          onchange: (e) => this.setReadabilityTheme(e.target.value)
        },
        h('option', { value: 'system', selected: this.readabilityTheme === 'system' }, 'System'),
        h('option', { value: 'light', selected: this.readabilityTheme === 'light' }, 'Light'),
        h('option', { value: 'sepia', selected: this.readabilityTheme === 'sepia' }, 'Sepia'),
        h('option', { value: 'dark', selected: this.readabilityTheme === 'dark' }, 'Dark')
      );

      const fontToggleBtn = h(
        'button',
        {
          className: 'yt-readability-btn yt-readability-font-btn',
          title: `Switch font family (currently ${this.readabilityFont})`,
          onclick: () => {
            this.readabilityFont = this.readabilityFont === 'serif' ? 'sans' : 'serif';
            this.renderBody();
          }
        },
        h('span', {}, this.readabilityFont === 'serif' ? 'Serif font' : 'Sans font')
      );

      const sizeGroup = h('div', { className: 'yt-readability-size-group' });
      const decBtn = h(
        'button',
        {
          className: 'yt-readability-size-btn yt-readability-size-dec',
          title: 'Decrease font size',
          onclick: () => {
            this.readabilitySize = Math.max(13, this.readabilitySize - 1);
            this.renderBody();
          }
        },
        'A-'
      );
      const sizeLabel = h('span', { className: 'yt-readability-size-label' }, `${this.readabilitySize}px`);
      const incBtn = h(
        'button',
        {
          className: 'yt-readability-size-btn yt-readability-size-inc',
          title: 'Increase font size',
          onclick: () => {
            this.readabilitySize = Math.min(26, this.readabilitySize + 1);
            this.renderBody();
          }
        },
        'A+'
      );
      sizeGroup.appendChild(decBtn);
      sizeGroup.appendChild(sizeLabel);
      sizeGroup.appendChild(incBtn);

      const statsBadge = h(
        'div',
        { className: 'yt-readability-stats', title: `${words.toLocaleString()} words` },
        `${words.toLocaleString()} words · ~${readMin} min read`
      );

      const exportQuickBtn = h(
        'button',
        {
          className: 'yt-readability-btn yt-readability-export-btn',
          title: 'Export text or PDF',
          onclick: (e) => {
            e.stopPropagation();
            this.openExportMenu(exportQuickBtn);
          }
        },
        iconExport(14),
        h('span', {}, 'Export')
      );

      const exportJsonBtn = h(
        'button',
        {
          className: 'yt-readability-btn yt-readability-export-json-btn',
          title: 'Export transcript summary as JSON (.json) with metadata',
          onclick: (e) => {
            e.stopPropagation();
            this.exportAsJson();
          }
        },
        iconFileText(14),
        h('span', {}, 'JSON')
      );

      const exportMdBtn = h(
        'button',
        {
          className: 'yt-readability-btn yt-readability-export-md-btn',
          title: 'Export self-contained Obsidian/Markdown archive (.md)',
          onclick: (e) => {
            e.stopPropagation();
            this.exportAsMarkdown();
          }
        },
        iconFileText(14),
        h('span', {}, '.md')
      );

      bar.appendChild(exitBtn);
      bar.appendChild(h('div', { className: 'yt-readability-divider' }));
      bar.appendChild(syncBtn);
      bar.appendChild(themeGroup);
      bar.appendChild(themeSelect);
      bar.appendChild(h('div', { className: 'yt-readability-divider' }));
      bar.appendChild(fontToggleBtn);
      bar.appendChild(sizeGroup);
      bar.appendChild(h('div', { className: 'yt-spacer' }));
      bar.appendChild(statsBadge);
      bar.appendChild(exportQuickBtn);
      bar.appendChild(exportMdBtn);
      bar.appendChild(exportJsonBtn);
      wrap.appendChild(bar);

      // 2. Reading Content (Centered typography layout)
      const content = h('div', {
        className: `yt-readability-content font-${this.readabilityFont}`,
        style: {
          fontSize: `${this.readabilitySize}px`,
          fontFamily:
            this.readabilityFont === 'serif'
              ? 'Charter, Georgia, "Times New Roman", Cambria, serif'
              : '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
        }
      });

      // Editorial Title & Meta
      const editorialHeader = h('div', { className: 'yt-readability-header' });
      const docTypeBadge = h(
        'div',
        { className: 'yt-readability-type-badge' },
        this.mode === 'transcript' ? 'YouTube Transcript' : 'Video Summary'
      );
      const editorialTitle = h('h1', { className: 'yt-readability-title' }, this.title);
      const personaInfo = SUMMARY_PERSONA_PRESETS[this.getSummaryPersona()];
      const personaMeta = this.mode === 'summary' && personaInfo ? ` · Persona: ${personaInfo.label}` : '';
      const editorialMeta = h(
        'div',
        { className: 'yt-readability-meta' },
        `Model: ${this.modelId || 'Default'} · Source: ${this.source === 'text' ? 'Transcript' : 'Video'}${personaMeta} · Video ID: ${this.videoId}`
      );
      editorialHeader.appendChild(docTypeBadge);
      editorialHeader.appendChild(editorialTitle);
      editorialHeader.appendChild(editorialMeta);
      content.appendChild(editorialHeader);

      // Clean Editorial Blocks + Visual Cards (when Images & diagrams enabled)
      const renderEditorialTextSegment = (textSegment) => {
        const blocks = parseCleanEditorialBlocks(textSegment);
        let curList = null;

        for (const b of blocks) {
          if (b.type === 'heading') {
            if (curList) { content.appendChild(curList); curList = null; }
            const h2 = h('h2', { className: 'yt-readability-h2' }, b.text);
            content.appendChild(h2);
          } else if (b.type === 'subheading') {
            if (curList) { content.appendChild(curList); curList = null; }
            const h3 = h('h3', { className: 'yt-readability-h3' });
            const tsMatch = /^\[(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\]\s*(.*)$/.exec(b.text);
            if (tsMatch) {
              const tsStr = b.text.slice(0, b.text.indexOf(']') + 1);
              const rest = b.text.slice(tsStr.length).trim();
              const parts = tsStr.slice(1, -1).split(':').map(Number);
              let sec = 0;
              if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
              else sec = parts[0] * 60 + parts[1];

              const link = h(
                'a',
                {
                  className: 'yt-readability-ts',
                  title: `Play video at ${tsStr}`,
                  onclick: (e) => {
                    e.preventDefault();
                    this.seekPlayer(sec);
                  }
                },
                tsStr
              );
              h3.appendChild(link);
              h3.appendChild(document.createTextNode(' ' + rest));
            } else {
              h3.textContent = b.text;
            }
            content.appendChild(h3);
          } else if (b.type === 'bullet') {
            if (!curList || curList.tagName !== 'UL') {
              if (curList) content.appendChild(curList);
              curList = h('ul', { className: 'yt-readability-ul' });
            }
            const li = h('li', { className: 'yt-readability-li' }, b.text);
            curList.appendChild(li);
          } else if (b.type === 'numbered') {
            if (!curList || curList.tagName !== 'OL') {
              if (curList) content.appendChild(curList);
              curList = h('ol', { className: 'yt-readability-ol' });
            }
            const li = h('li', { className: 'yt-readability-li' }, b.text);
            curList.appendChild(li);
          } else if (b.type === 'transcript_line') {
            if (curList) { content.appendChild(curList); curList = null; }
            const lineEl = h('div', { className: 'yt-readability-tx-line' });
            const parts = b.ts.slice(1, -1).split(':').map(Number);
            let sec = 0;
            if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
            else sec = parts[0] * 60 + parts[1];

            const tsLink = h(
              'a',
              {
                className: 'yt-readability-ts',
                title: `Play at ${b.ts}`,
                onclick: (e) => {
                  e.preventDefault();
                  this.seekPlayer(sec);
                }
              },
              b.ts
            );
            lineEl.appendChild(tsLink);
            lineEl.appendChild(document.createTextNode(' ' + b.text));
            content.appendChild(lineEl);
          } else {
            if (curList) { content.appendChild(curList); curList = null; }
            const p = h('p', { className: 'yt-readability-p' }, b.text);
            content.appendChild(p);
          }
        }
        if (curList) content.appendChild(curList);
      };

      const sourceForReader = this.mode === 'summary' && this.opts.img
        ? ensureFallbackVisualMarkers(this.text || '', 3)
        : (this.text || '');
      const readerSegments = this.mode === 'summary' && this.opts.img
        ? tokenizeSummaryTextWithVisuals(sourceForReader)
        : [{ kind: 'markdown', text: sourceForReader }];

      for (const seg of readerSegments) {
        if (seg.kind === 'markdown') {
          renderEditorialTextSegment(seg.text);
        } else if (seg.kind === 'frame') {
          const card = h('div', { className: 'yt-visual-card yt-frame-card yt-readability-visual-card' });
          const previewBox = h('div', {
            className: 'yt-frame-preview',
            title: `Play at ${seg.tsStr}`,
            onclick: () => this.seekPlayer(seg.seconds)
          });
          const fallbackUrl = getVideoThumbnailFallbackUrl(this.videoId, seg.seconds);
          if (fallbackUrl) {
            const img = h('img', {
              src: fallbackUrl,
              alt: seg.caption,
              className: 'yt-frame-fallback-img',
              loading: 'lazy'
            });
            previewBox.appendChild(img);
            fetchStoryboardSpec(this.videoId).then((cfg) => {
              if (!cfg) return;
              const info = getFrameUrlAndOffset(cfg, seg.seconds);
              const safeStoryboardUrl = safeExternalUrl(info?.url);
              if (!safeStoryboardUrl) return;
              const probe = new Image();
              probe.onload = () => {
                previewBox.style.backgroundImage = `url("${safeStoryboardUrl}")`;
                previewBox.style.backgroundSize = info.bgSize;
                previewBox.style.backgroundPosition = `${info.bgPosX} ${info.bgPosY}`;
                previewBox.style.backgroundRepeat = 'no-repeat';
                img.style.opacity = '0';
              };
              probe.src = safeStoryboardUrl;
            });
          }
          previewBox.appendChild(h('div', { className: 'yt-frame-badge' }, `▶ ${seg.tsStr}`));
          card.appendChild(previewBox);
          card.appendChild(h('div', { className: 'yt-visual-caption' }, seg.caption));
          content.appendChild(card);
        } else if (seg.kind === 'img') {
          const card = h('div', { className: 'yt-visual-card yt-commons-card yt-readability-visual-card' });
          const wrap = h('div', { className: 'yt-commons-fallback' });
          wrap.appendChild(buildCommonsSchematicSvg(seg.caption));
          card.appendChild(wrap);
          card.appendChild(h('div', { className: 'yt-visual-caption' }, seg.caption));
          content.appendChild(card);
          searchCommons(seg.terms).then((res) => {
            const asset = resolveCommonsVisualAsset(res, seg.terms);
            if (!asset.ok || !asset.thumbUrl) return;
            clearEl(wrap);
            wrap.className = 'yt-commons-img-wrap';
            wrap.appendChild(
              h('img', {
                src: asset.thumbUrl,
                alt: seg.caption,
                className: 'yt-commons-img',
                loading: 'lazy',
                referrerPolicy: 'no-referrer',
                onerror: () => {
                  clearEl(wrap);
                  wrap.className = 'yt-commons-fallback';
                  wrap.appendChild(buildCommonsSchematicSvg(seg.caption));
                }
              })
            );
          });
        } else if (seg.kind === 'image' && this.images && this.images['i' + seg.index]) {
          const imgData = this.images['i' + seg.index];
          const preview = resolveImagePreviewState(imgData.url, { caption: seg.caption });
          const card = h('div', { className: 'yt-visual-card yt-ai-image-card yt-readability-visual-card' });
          if (preview.valid && preview.src) {
            const img = h('img', {
              src: preview.src,
              alt: seg.caption,
              className: 'yt-ai-img',
              referrerPolicy: 'no-referrer',
              onerror: () => {
                clearEl(card);
                card.appendChild(
                  h('div', { className: 'yt-ai-image-fallback' }, 'Generated image preview could not be loaded.')
                );
                card.appendChild(h('div', { className: 'yt-visual-caption' }, seg.caption));
              },
              onclick: () => openImageLightbox({ src: preview.src, caption: seg.caption, triggerEl: img })
            });
            card.appendChild(img);
          } else {
            card.appendChild(
              h(
                'div',
                { className: 'yt-ai-image-fallback', 'data-ytais-image-fallback': preview.reason || 'unsafe-url' },
                'Generated image preview unavailable (invalid or blocked image source).'
              )
            );
          }
          card.appendChild(h('div', { className: 'yt-visual-caption' }, seg.caption));
          content.appendChild(card);
        }
      }

      if (this.fact && this.fact.text) {
        const factSec = h('div', { className: 'yt-readability-fact-box' });
        factSec.appendChild(h('h2', { className: 'yt-readability-h2' }, 'Fact-Check & Verification'));
        factSec.appendChild(renderMarkdownToDom(this.fact.text, this, (sec) => this.seekPlayer(sec)));
        if (this.fact.sources && this.fact.sources.length > 0) {
          const srcList = h('div', { className: 'yt-sources-consulted' });
          srcList.appendChild(h('div', { className: 'yt-sources-title' }, 'Sources consulted:'));
          for (const s of this.fact.sources) {
            const safeSourceUri = safeExternalUrl(s?.uri);
            srcList.appendChild(
              h(
                'div',
                { className: 'yt-source-item' },
                safeSourceUri
                  ? h('a', { href: safeSourceUri, target: '_blank', rel: 'noopener noreferrer', className: 'yt-ext-link' }, s.title || safeSourceUri)
                  : h('span', { className: 'yt-ext-link yt-ext-link-disabled' }, s?.title || 'External source unavailable')
              )
            );
          }
          factSec.appendChild(srcList);
        }
        content.appendChild(factSec);
      }

      if (this.turns && this.turns.length) {
        const qaSec = h('div', { className: 'yt-readability-qa-section' });
        qaSec.appendChild(h('h2', { className: 'yt-readability-h2' }, 'Follow-Up Questions'));
        for (const t of this.turns) {
          const item = h('div', { className: 'yt-readability-qa-item' });
          item.appendChild(h('p', { className: 'yt-readability-q' }, `Q: ${stripInlineMarkdown(t.q)}`));
          item.appendChild(h('p', { className: 'yt-readability-a' }, `A: ${stripInlineMarkdown(t.a)}`));
          qaSec.appendChild(item);
        }
        content.appendChild(qaSec);
      }

      content.appendChild(
        this.buildResponseRatingBar({
          targetType: this.mode === 'transcript' ? 'transcript' : 'summary',
          targetId: 'main',
          label: this.mode === 'transcript' ? 'Was this transcript accurate?' : 'Rate this summary'
        })
      );

      wrap.appendChild(content);
      return wrap;
    }

    openExportMenu(anchorEl) {
      if (this.exportMenuEl) {
        this.closeWindowPopovers({ restoreFocus: false });
        return;
      }
      this.closeWindowPopovers({ restoreFocus: false });
      anchorEl = anchorEl || this.windowBox?.querySelector('.yt-win-export-btn') || this.windowBox || document.body;
      this._exportTriggerEl = anchorEl || null;

      const popover = h('div', {
        className: 'yt-export-popover',
        onclick: (e) => e.stopPropagation()
      });

      const header = h('div', { className: 'yt-export-header' }, 'Export Content');
      popover.appendChild(header);

      const itemTxt = h(
        'button',
        {
          className: 'yt-export-item yt-export-txt-btn',
          title: 'Download formatted plain text file (.txt)',
          onclick: () => {
            this.closeWindowPopovers({ restoreFocus: false });
            this.exportAsTxt();
          }
        },
        iconFileText(16),
        h(
          'div',
          { className: 'yt-export-item-text' },
          h('div', { className: 'yt-export-item-title' }, 'Export as Formatted Text (.txt)'),
          h('div', { className: 'yt-export-item-sub' }, 'Plain text with full metadata header and timestamps')
        )
      );

      const itemPdf = h(
        'button',
        {
          className: 'yt-export-item yt-export-pdf-btn',
          title: 'Export formatted document as PDF (.pdf)',
          onclick: () => {
            this.closeWindowPopovers({ restoreFocus: false });
            this.exportAsPdf();
          }
        },
        iconPdf(16),
        h(
          'div',
          { className: 'yt-export-item-text' },
          h('div', { className: 'yt-export-item-title' }, 'Export as PDF Document (.pdf)'),
          h('div', { className: 'yt-export-item-sub' }, 'Clean editorial layout ready for Save to PDF')
        )
      );

      const itemCopy = h(
        'button',
        {
          className: 'yt-export-item yt-export-copy-btn',
          title: 'Copy clean text to clipboard',
          onclick: () => {
            const cleanText = formatAsExportText(this);
            copyTextSafely(cleanText);
            this.closeWindowPopovers({ restoreFocus: false });
          }
        },
        iconCopy(16),
        h(
          'div',
          { className: 'yt-export-item-text' },
          h('div', { className: 'yt-export-item-title' }, 'Copy Clean Text to Clipboard'),
          h('div', { className: 'yt-export-item-sub' }, 'Formatted text with metadata')
        )
      );

      const itemJson = h(
        'button',
        {
          className: 'yt-export-item yt-export-json-btn',
          title: 'Export transcript summary data as JSON (.json) with metadata',
          onclick: () => {
            this.closeWindowPopovers({ restoreFocus: false });
            this.exportAsJson();
          }
        },
        iconFileText(16),
        h(
          'div',
          { className: 'yt-export-item-text' },
          h('div', { className: 'yt-export-item-title' }, 'Export as JSON (.json)'),
          h('div', { className: 'yt-export-item-sub' }, 'Structured transcript summary with title, channel, and processing mode metadata')
        )
      );

      const itemMd = h(
        'button',
        {
          className: 'yt-export-item yt-export-md-btn',
          title: 'Export self-contained Obsidian / Markdown archive (.md)',
          onclick: () => {
            this.closeWindowPopovers({ restoreFocus: false });
            this.exportAsMarkdown();
          }
        },
        iconFileText(16),
        h(
          'div',
          { className: 'yt-export-item-text' },
          h('div', { className: 'yt-export-item-title' }, 'Export as Markdown / Obsidian (.md)'),
          h('div', { className: 'yt-export-item-sub' }, 'YAML frontmatter, Unicode math, timestamps, Q&A & ratings')
        )
      );

      const itemCopyMd = h(
        'button',
        {
          className: 'yt-export-item yt-export-copy-md-btn',
          title: 'Copy entire Obsidian / Markdown bundle directly to clipboard',
          onclick: () => {
            this.closeWindowPopovers({ restoreFocus: false });
            void this.copyAsMarkdown();
          }
        },
        iconCopy(16),
        h(
          'div',
          { className: 'yt-export-item-text' },
          h('div', { className: 'yt-export-item-title' }, 'Copy Markdown Bundle to Clipboard'),
          h('div', { className: 'yt-export-item-sub' }, 'One-click YAML frontmatter, timestamps, Q&A & ratings')
        )
      );

      popover.appendChild(itemTxt);
      popover.appendChild(itemMd);
      popover.appendChild(itemCopyMd);
      popover.appendChild(itemPdf);
      popover.appendChild(itemJson);
      popover.appendChild(itemCopy);

      const rect = anchorEl.getBoundingClientRect();
      const parentRect = (this.windowBox || document.body).getBoundingClientRect();
      popover.style.top = `${rect.bottom - parentRect.top + 6}px`;
      popover.style.right = `${parentRect.right - rect.right}px`;

      const closeHandler = (e) => {
        if (!popover.contains(e.target) && e.target !== anchorEl) {
          this.closeWindowPopovers({ restoreFocus: false });
        }
      };
      this._exportCloseHandler = closeHandler;
      this._exportMenuTimer = setTimeout(() => {
        this._exportMenuTimer = null;
        if (this.exportMenuEl === popover) {
          document.addEventListener('click', closeHandler, true);
        }
      }, 50);

      (this.windowBox || modalsContainer).appendChild(popover);
      this.exportMenuEl = popover;
    }

    exportAsTxt() {
      downloadAsTxt(this);
    }

    exportAsMarkdown() {
      downloadAsMarkdown(this);
    }

    copyAsMarkdown() {
      return copyMarkdownBundle(this);
    }

    exportAsPdf() {
      exportAsPdf(this);
    }

    exportAsJson() {
      downloadAsJson(this);
    }

    renderAll(options = {}) {
      const hasMountedDom = Boolean(
        this.modalScrim && this.windowBox && this.modalScrim.isConnected && this.windowBox.isConnected
      );
      const action = resolveRenderAllAction({
        closed: Boolean(this.closed),
        isOpen: Boolean(this.isOpen),
        isMaximized: maximizedWindow === this,
        hasMountedDom,
        forceRebuild: Boolean(options?.forceRebuild)
      });
      if (action === 'skip_closed') return;
      this.renderDockTab();
      if (action === 'dock_only') return;
      if (action === 'mount_modal') {
        this.showModal();
        return;
      }
      this.updateHeaderIncremental();
      this.updateToolbarIncremental();
      this.updateComposerIncremental();
      this.renderBody(options);
      if (this.ttsState !== 'idle') {
        if (this.mode === 'transcript' && this.currentSpeakingCue) {
          this.highlightActiveTranscriptLine(this.currentSpeakingCue);
        }
        this.updateTtsUI();
      }
    }
  }
