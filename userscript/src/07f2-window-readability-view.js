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

      const progressPctBadge = h(
        'span',
        {
          className: 'yt-readability-progress-pct',
          'data-testid': 'readability-progress-pct',
          title: 'Reading scroll progress'
        },
        '0% read'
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
      bar.appendChild(progressPctBadge);
      bar.appendChild(exportQuickBtn);
      bar.appendChild(exportMdBtn);
      bar.appendChild(exportJsonBtn);
      wrap.appendChild(bar);

      const progressFill = h('div', {
        className: 'yt-readability-progress-fill',
        'data-testid': 'readability-progress-bar',
        style: 'width:0%;'
      });
      const progressTrack = h('div', { className: 'yt-readability-progress-track' }, progressFill);
      wrap.appendChild(progressTrack);

      const updateProgress = () => {
        const scroller = this.bodyEl && this.bodyEl.scrollHeight > (this.bodyEl.clientHeight || 0) ? this.bodyEl : wrap;
        const pct = computeReadabilityScrollProgress({
          scrollTop: scroller.scrollTop || 0,
          scrollHeight: scroller.scrollHeight || 0,
          clientHeight: scroller.clientHeight || 0
        });
        progressFill.style.width = `${pct}%`;
        progressPctBadge.textContent = `${pct}% read`;
      };
      this._updateReadabilityScrollProgress = updateProgress;
      wrap.addEventListener?.('scroll', updateProgress, { passive: true });
      if (this.bodyEl && !this.bodyEl._ytReadabilityScrollBound) {
        this.bodyEl._ytReadabilityScrollBound = true;
        this.bodyEl.addEventListener?.('scroll', () => this._updateReadabilityScrollProgress?.(), { passive: true });
      }
      requestAnimationFrame?.(updateProgress);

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

      this.renderReadabilityContent(content);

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
