
        // FEAT-04: Interactive Chapter Scrubber & Section Jump (when >= 2 chapters)
        const chapters = extractSummaryChapters(this.text || '', this.chapters || []);
        this._renderedChapters = chapters;
        if (this.text && chapters.length >= 2) {
          const curPlaybackSec =
            this.lastSeekSeconds !== null && this.lastSeekSeconds !== undefined
              ? this.lastSeekSeconds
              : this.ttsState !== 'idle' && this.currentSpeakingCue
              ? this.currentSpeakingCue.startSec
              : null;
          const scrubber = computeChapterScrubberSegments(
            chapters,
            this.totalDurationSec || 0,
            curPlaybackSec
          );
          const activeSeg = scrubber.activeIndex >= 0 ? scrubber.segments[scrubber.activeIndex] : null;
          const isChunked =
            this.chapters?.length >= 2 || (this.notes || []).some((n) => n.includes('>45 min'));

          const chapterBar = h('section', {
            className: 'yt-chapter-bar',
            'aria-label': 'Chapter scrubber and section jump'
          });

          const headerRow = h('div', { className: 'yt-chapter-header-row' });
          const metaLeft = h('div', { className: 'yt-chapter-meta-left' });
          metaLeft.appendChild(h('span', { className: 'yt-chapter-meta' }, `Chapters (${chapters.length})`));
          metaLeft.appendChild(
            h(
              'span',
              { className: 'yt-chapter-active-readout' },
              activeSeg ? ` · ${activeSeg.cleanTs} ${activeSeg.title}` : ''
            )
          );
          if (isChunked) {
            metaLeft.appendChild(h('span', { className: 'yt-chapter-chunk-tag' }, ' · Chapter-Aware'));
          }

          const navGroup = h('div', { className: 'yt-chapter-nav-group' });
          const stepChapter = (delta) => {
            const curSec =
              this.lastSeekSeconds !== null && this.lastSeekSeconds !== undefined
                ? this.lastSeekSeconds
                : null;
            const curIdx = resolveActiveChapterIndex(chapters, curSec);
            const nextIdx = stepChapterIndex(chapters, curIdx, delta);
            if (nextIdx >= 0 && chapters[nextIdx]) {
              this.jumpToChapter(chapters[nextIdx]);
            }
          };
          const prevBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-chapter-prev-btn',
              'data-chapter-prev': 'true',
              'aria-label': 'Jump to previous chapter',
              title: 'Jump to previous chapter',
              onclick: () => stepChapter(-1)
            },
            '‹ Prev'
          );
          const nextBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-chapter-next-btn',
              'data-chapter-next': 'true',
              'aria-label': 'Jump to next chapter',
              title: 'Jump to next chapter',
              onclick: () => stepChapter(1)
            },
            'Next ›'
          );
          navGroup.appendChild(prevBtn);
          navGroup.appendChild(nextBtn);
          headerRow.appendChild(metaLeft);
          headerRow.appendChild(navGroup);
          chapterBar.appendChild(headerRow);

          const trackEl = h('div', {
            className: 'yt-chapter-scrubber',
            role: 'group',
            'aria-label': 'Interactive chapter timeline'
          });
          scrubber.segments.forEach((seg) => {
            const ch = chapters[seg.index];
            const segBtn = h('button', {
              type: 'button',
              className: `yt-chapter-scrubber-seg${seg.isActive ? ' active' : seg.isPast ? ' past' : ''}`,
              'data-chapter-idx': String(seg.index),
              'data-chapter-sec': String(seg.startSec),
              'aria-pressed': seg.isActive ? 'true' : 'false',
              'aria-label': `Jump to chapter ${seg.index + 1}: ${seg.title} (${seg.cleanTs}, ${seg.durationLabel})`,
              title: `${seg.cleanTs} · ${seg.title} (${seg.durationLabel})`,
              style: `flex-grow:${Math.max(1, seg.durationSec)};flex-basis:0%;`,
              onclick: () => this.jumpToChapter(ch)
            });
            trackEl.appendChild(segBtn);
          });
          chapterBar.appendChild(trackEl);

          const listEl = h('div', {
            className: 'yt-chapter-list',
            role: 'group',
            'aria-label': 'Chapter section jump buttons'
          });
          scrubber.segments.forEach((seg) => {
            const ch = chapters[seg.index];
            const btn = h(
              'button',
              {
                type: 'button',
                className: `yt-chapter-btn${seg.isActive ? ' active' : ''}`,
                'data-chapter-idx': String(seg.index),
                'data-chapter-sec': String(ch.startSec),
                'data-chapter-ts': ch.tsStr,
                ...(seg.isActive ? { 'aria-current': 'location' } : {}),
                title: `Seek & jump to ${seg.cleanTs}: ${ch.title}`,
                onclick: () => this.jumpToChapter(ch),
                onkeydown: (e) => {
                  let targetIdx = null;
                  if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
                    targetIdx = stepChapterIndex(chapters, seg.index, 1);
                  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
                    targetIdx = stepChapterIndex(chapters, seg.index, -1);
                  } else if (e.key === 'Home') {
                    targetIdx = 0;
                  } else if (e.key === 'End') {
                    targetIdx = chapters.length - 1;
                  }
                  if (targetIdx !== null && targetIdx >= 0) {
                    e.preventDefault();
                    listEl.querySelector(`button[data-chapter-idx="${targetIdx}"]`)?.focus();
                  }
                }
              },
              h('span', { className: 'yt-chapter-ts' }, seg.cleanTs),
              h('span', { className: 'yt-chapter-title' }, ch.title)
            );
            listEl.appendChild(btn);
          });
          chapterBar.appendChild(listEl);
          this.bodyEl.appendChild(chapterBar);
        }

        // Translation Bar (summary or transcript)
        if (this.text && (this.mode === 'summary' || this.mode === 'transcript')) {
          const tBar = h('div', { className: 'yt-translate-bar' });
          const curTargetLang = this.translateTargetLang || getTranslateTargetLang();
          const isSameLangTranslating = Boolean(this.translating && this._translatingTargetLang === curTargetLang);
          const langSel = h(
            'select',
            {
              className: 'yt-select yt-translate-lang-select',
              'aria-label': 'Translation target language',
              onchange: (e) => {
                this.translateTargetLang = setTranslateTargetLang(e.target.value);
                if (this.translating) this.renderBody();
              }
            },
            ...TRANSLATE_TARGET_LANGUAGES.map((langName) =>
              h('option', { value: langName, selected: curTargetLang === langName }, langName)
            )
          );
          const tBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-sec-btn yt-translate-btn',
              disabled: isSameLangTranslating,
              onclick: () => this.translateCurrentContent(langSel.value)
            },
            isSameLangTranslating
              ? 'Translating…'
              : this.translating
              ? `Translate → ${curTargetLang}`
              : `Translate (${getTranslateModel().replace('gemini-', '')})`
          );
          tBar.appendChild(langSel);
          tBar.appendChild(tBtn);

          if (this.mode === 'transcript') {
            const txTransToggle = this.buildCheckbox('Translated Transcript', this.translatedTranscript, (val) => {
              this.translatedTranscript = setTranslatedTranscriptEnabled(val);
              if (val && !this.translatedText) {
                this.translateCurrentContent(langSel.value);
              } else if (!val) {
                this.translationActive = false;
                this.renderBody();
              }
            });
            tBar.appendChild(txTransToggle);
          }

          if (this.translatedText) {
            const viewSwitch = h('div', { className: 'yt-segmented-btn yt-translate-view-toggle' });
            viewSwitch.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: `yt-seg-btn yt-translate-orig-btn ${!this.translationActive ? 'active' : ''}`,
                  onclick: () => {
                    this.translationActive = false;
                    this.renderBody();
                  }
                },
                'Original'
              )
            );
            viewSwitch.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: `yt-seg-btn yt-translate-tx-btn ${this.translationActive ? 'active' : ''}`,
                  onclick: () => {
                    this.translationActive = true;
                    this.renderBody();
                  }
                },
                `Translated (${this.translatedLang || this.translateTargetLang})`
              )
            );
            tBar.appendChild(viewSwitch);
          }
          if (this.translateError) {
            tBar.appendChild(h('span', { className: 'yt-translate-error-msg' }, this.translateError));
          }
          this.bodyEl.appendChild(tBar);
        }

        // Render Markdown content / Transcript (using translated version when active)
        const activeDisplayText = (this.translationActive && this.translatedText) ? this.translatedText : this.text;
        if (activeDisplayText) {
          if (this.mode === 'transcript') {
            const searchBar = this.buildTranscriptSearch();
            this.bodyEl.appendChild(searchBar);
            if (typeof this.buildTranscriptProgressBar === 'function') {
              this.bodyEl.appendChild(this.buildTranscriptProgressBar());
            }
            const transcriptEl = this.buildTranscriptBody();
            this.bodyEl.appendChild(transcriptEl);
            this.syncTranscriptReadingProgress?.(transcriptEl);
          } else {
            const displaySummaryText = this.opts.img
              ? ensureFallbackVisualMarkers(activeDisplayText, 3)
              : activeDisplayText;
            const mdEl = renderMarkdownToDom(displaySummaryText, this, (sec) => this.seekPlayer(sec));
            this.bodyEl.appendChild(mdEl);
          }

          const mainTargetType = this.mode === 'transcript' ? 'transcript' : 'summary';
          const ratingBar = this.buildResponseRatingBar({
            targetType: mainTargetType,
            targetId: 'main',
            label: this.mode === 'transcript' ? 'Was this transcript accurate?' : 'Rate this summary'
          });
          this.bodyEl.appendChild(ratingBar);
        }

