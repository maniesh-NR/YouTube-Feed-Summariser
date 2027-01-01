        // Fact-check box (always rendered cleanly below summary across all states)
        if (this.mode === 'summary' && this.text) {
          const fcEnabled = Boolean(this.opts.fc || this.opts.src);
          if (this.factStatus === 'loading') {
            const factBox = h('div', { className: 'yt-fact-box yt-fact-loading' });
            factBox.appendChild(h('div', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            factBox.appendChild(
              h('div', { className: 'yt-fact-status-line' }, 'Verifying claims and gathering grounding sources…')
            );
            this.bodyEl.appendChild(factBox);
          } else if (this.fact) {
            const factBox = h('div', { className: 'yt-fact-box' });
            const headerRow = h('div', { className: 'yt-fact-header-row' });
            headerRow.appendChild(h('span', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            if (this.fact.model) {
              headerRow.appendChild(
                h(
                  'span',
                  { className: 'yt-fact-model-badge' },
                  this.fact.searchGrounded === false ? `${this.fact.model}` : `${this.fact.model} · Google Search`
                )
              );
            }
            factBox.appendChild(headerRow);
            const factMd = renderMarkdownToDom(this.fact.text, this, (sec) => this.seekPlayer(sec));
            factBox.appendChild(factMd);

            if (this.fact.sources && this.fact.sources.length > 0) {
              const srcList = h('div', { className: 'yt-sources-consulted' });
              srcList.appendChild(h('div', { className: 'yt-sources-title' }, 'Sources consulted (Google Search):'));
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
              factBox.appendChild(srcList);
            }

            const recheckBar = h('div', { className: 'yt-fact-recheck-bar' });
            const recheckBtn = h(
              'button',
              { className: 'yt-sec-btn', onclick: () => this.runFactCheck() },
              'Re-run Fact Check'
            );
            recheckBar.appendChild(recheckBtn);
            factBox.appendChild(recheckBar);
            this.bodyEl.appendChild(factBox);
          } else if (this.factStatus === 'error') {
            const factBox = h('div', { className: 'yt-fact-box yt-fact-error' });
            factBox.appendChild(h('div', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            factBox.appendChild(
              h('div', { className: 'yt-fact-error-msg' }, this.factError || 'Fact-check could not be completed.')
            );
            const actionBar = h('div', { className: 'yt-fact-recheck-bar' });
            if (/API key/i.test(this.factError || '')) {
              actionBar.appendChild(
                h(
                  'button',
                  { className: 'yt-sec-btn', onclick: () => openKeyManagerDialog(() => this.runFactCheck()) },
                  'Add / manage API keys'
                )
              );
            }
            actionBar.appendChild(
              h(
                'button',
                { className: 'yt-sec-btn yt-fact-retry-btn', onclick: () => this.runFactCheck() },
                'Retry Fact-Check'
              )
            );
            factBox.appendChild(actionBar);
            this.bodyEl.appendChild(factBox);
          } else if (!fcEnabled) {
            const factBox = h('div', { className: 'yt-fact-box yt-fact-off' });
            factBox.appendChild(h('div', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            factBox.appendChild(
              h('div', { className: 'yt-fact-status-line' }, 'Fact-checking is currently disabled for this window.')
            );
            const actionBar = h('div', { className: 'yt-fact-recheck-bar' });
            actionBar.appendChild(
              h(
                'button',
                {
                  className: 'yt-sec-btn yt-fact-enable-btn',
                  onclick: () => {
                    this.opts.fc = true;
                    this.opts.src = true;
                    this.saveOpts();
                    this.renderAll();
                    this.runFactCheck();
                  }
                },
                'Enable & Run Fact-Check'
              )
            );
            factBox.appendChild(actionBar);
            this.bodyEl.appendChild(factBox);
          } else {
            const factBox = h('div', { className: 'yt-fact-box yt-fact-pending' });
            factBox.appendChild(h('div', { className: 'yt-fact-header' }, 'Fact-check & Verification'));
            factBox.appendChild(
              h('div', { className: 'yt-fact-status-line' }, 'Ready to verify claims in this summary.')
            );
            const actionBar = h('div', { className: 'yt-fact-recheck-bar' });
            actionBar.appendChild(
              h(
                'button',
                { className: 'yt-sec-btn yt-fact-run-btn', onclick: () => this.runFactCheck() },
                'Run Fact-Check'
              )
            );
            factBox.appendChild(actionBar);
            this.bodyEl.appendChild(factBox);
          }
        }

        // Follow-up conversation bubbles (with Question Editing, Regeneration, < 1 / N > Answer History, In-Thread Search, Single Delete & Clear All)
        if (this.turns && this.turns.length > 0) {
          const thread = h('div', { className: 'yt-thread-wrap' });
          const threadHeader = h('div', { className: 'yt-thread-header' });
          threadHeader.appendChild(
            h('span', { className: 'yt-thread-header-title' }, `Follow-up Conversation (${this.turns.length})`)
          );

          const threadActions = h('div', { className: 'yt-thread-header-actions' });
          const threadSearchBar = h('div', { className: 'yt-thread-search-bar' });
          const clearThreadSearch = () => {
            this.threadSearchQuery = '';
            this.threadMatchIdx = 0;
            threadSearchInput.value = '';
            this.applyFollowUpThreadHighlights(thread);
            if (typeof threadSearchInput.focus === 'function') {
              try { threadSearchInput.focus(); } catch (_) {}
            }
          };
          const threadSearchInput = h('input', {
            type: 'text',
            className: 'yt-thread-search-input',
            'data-testid': 'followup-search-input',
            'aria-label': 'Search follow-up conversation',
            placeholder: 'Find in Q&A…',
            value: this.threadSearchQuery || '',
            oninput: (e) => {
              this.threadSearchQuery = e.target.value;
              this.threadMatchIdx = 0;
              this.applyFollowUpThreadHighlights(thread);
            },
            onkeydown: (e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                this.jumpThreadMatch(e.shiftKey ? -1 : 1);
              } else if (e.key === 'Escape' && (this.threadSearchQuery || '').trim()) {
                e.preventDefault();
                e.stopPropagation();
                clearThreadSearch();
              }
            }
          });
          threadSearchInput._ytaisClearSearch = clearThreadSearch;
          const threadCountBadge = h('span', {
            className: 'yt-thread-search-count',
            'data-testid': 'followup-search-count',
            'aria-live': 'polite',
            style: this.threadSearchQuery ? 'display:inline-flex;' : 'display:none;'
          }, '');
          const threadPrevBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-nav-btn yt-thread-search-prev-btn',
              'data-testid': 'followup-search-prev-btn',
              title: 'Previous match (Shift+Enter)',
              'aria-label': 'Previous follow-up match',
              disabled: true,
              onclick: () => this.jumpThreadMatch(-1)
            },
            '▲'
          );
          const threadNextBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-nav-btn yt-thread-search-next-btn',
              'data-testid': 'followup-search-next-btn',
              title: 'Next match (Enter)',
              'aria-label': 'Next follow-up match',
              disabled: true,
              onclick: () => this.jumpThreadMatch(1)
            },
            '▼'
          );
          const threadClearBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-clear-btn yt-thread-search-clear-btn',
              'data-testid': 'followup-search-clear-btn',
              'aria-keyshortcuts': 'Escape',
              title: 'Clear search (Esc)',
              'aria-label': 'Clear follow-up search',
              style: this.threadSearchQuery ? 'display:flex;' : 'display:none;',
              onclick: clearThreadSearch
            },
            iconClose(12)
          );
          this.threadSearchCountEl = threadCountBadge;
          this.threadSearchPrevBtn = threadPrevBtn;
          this.threadSearchNextBtn = threadNextBtn;
          this.threadSearchClearBtn = threadClearBtn;

          threadSearchBar.appendChild(iconSearch(12));
          threadSearchBar.appendChild(threadSearchInput);
          threadSearchBar.appendChild(threadClearBtn);
          threadSearchBar.appendChild(threadCountBadge);
          threadSearchBar.appendChild(threadPrevBtn);
          threadSearchBar.appendChild(threadNextBtn);
          threadActions.appendChild(threadSearchBar);

          const starredCount = getStarredFollowUpTurns(this.turns).length;
          if (starredCount > 0) {
            threadActions.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: `yt-sec-btn yt-thread-star-filter-btn ${this.showStarredTurnsOnly ? 'active' : ''}`,
                  title: this.showStarredTurnsOnly ? 'Show all follow-up turns' : 'Show only starred follow-up turns',
                  'aria-pressed': this.showStarredTurnsOnly ? 'true' : 'false',
                  onclick: () => {
                    this.showStarredTurnsOnly = !this.showStarredTurnsOnly;
                    this.renderBody();
                  }
                },
                iconStar(11, Boolean(this.showStarredTurnsOnly)),
                h('span', {}, `Starred (${starredCount})`)
              )
            );
            threadActions.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: 'yt-sec-btn yt-thread-star-export-btn',
                  title: 'Export starred follow-up turns as Markdown (.md)',
                  'aria-label': 'Export starred follow-up turns as Markdown',
                  onclick: () => downloadStarredTurnsMarkdown(this)
                },
                iconExport(11),
                h('span', {}, 'Export ★ .md')
              )
            );
            threadActions.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: 'yt-sec-btn yt-thread-star-export-json-btn',
                  title: 'Export starred follow-up turns as portable JSON (.json)',
                  'aria-label': 'Export starred follow-up turns as JSON',
                  onclick: () => downloadStarredTurnsJson(this)
                },
                iconExport(11),
                h('span', {}, 'Export ★ .json')
              )
            );
          }

          const starImportFileInput = h('input', {
            type: 'file',
            accept: 'application/json,.json',
            className: 'yt-thread-star-import-file',
            'aria-label': 'Import starred follow-up turns JSON file',
            style: 'display:none;',
            onchange: async (e) => {
              const file = e.target && e.target.files ? e.target.files[0] : null;
              e.target.value = '';
              if (!file) return;
              try {
                const rawJson = await file.text();
                this.importStarredFollowUpTurnsJson(rawJson);
              } catch (_) {
                if (typeof this.showTtsFeedback === 'function') {
                  this.showTtsFeedback('Could not read selected starred turns JSON file.');
                }
              }
            }
          });
          threadActions.appendChild(starImportFileInput);
          threadActions.appendChild(
            h(
              'button',
              {
                type: 'button',
                className: 'yt-sec-btn yt-thread-star-import-btn',
                title: 'Import and merge starred follow-up turns from JSON (.json)',
                'aria-label': 'Import starred follow-up turns from JSON',
                onclick: () => starImportFileInput.click()
              },
              iconImport(11),
              h('span', {}, 'Import ★')
            )
          );

          threadActions.appendChild(
            h(
              'button',
              {
                type: 'button',
                className: 'yt-sec-btn yt-clear-chat-btn',
                title: 'Delete entire follow-up chat history for this video',
                'aria-label': 'Clear chat history',
                onclick: () => this.clearFollowUpHistory()
              },
              'Clear Chat History'
            )
          );
          threadHeader.appendChild(threadActions);
          thread.appendChild(threadHeader);

          const savedBranches = this.ensureFollowUpBranchesLoaded ? this.ensureFollowUpBranchesLoaded() : [];
          if (savedBranches.length > 0) {
            const branchBar = h('div', {
              className: 'yt-branch-bar',
              role: 'navigation',
              'aria-label': 'Saved follow-up branches'
            });
            savedBranches.forEach((br) => {
              const isActive = this.activeFollowUpBranchId === br.id;
              const chip = h('div', { className: `yt-branch-chip ${isActive ? 'active' : ''}` });
              const switchBtn = h(
                'button',
                {
                  type: 'button',
                  className: 'yt-branch-switch-btn',
                  disabled: this.busy,
                  title: `${br.label} (${br.turns.length} turn${br.turns.length === 1 ? '' : 's'})`,
                  'aria-pressed': isActive ? 'true' : 'false',
                  onclick: () => this.switchFollowUpBranch(br.id)
                },
                iconBranch(11),
                h('span', {}, br.label)
              );
              const delBtn = h(
                'button',
                {
                  type: 'button',
                  className: 'yt-branch-del-btn',
                  title: `Remove branch "${br.label}"`,
                  'aria-label': `Remove branch ${br.label}`,
                  onclick: (e) => {
                    e.stopPropagation();
                    this.deleteFollowUpBranch(br.id);
                  }
                },
                iconClose(10)
              );
              chip.appendChild(switchBtn);
              chip.appendChild(delBtn);
              branchBar.appendChild(chip);
            });
            thread.appendChild(branchBar);
          }
