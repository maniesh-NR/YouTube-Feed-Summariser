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
