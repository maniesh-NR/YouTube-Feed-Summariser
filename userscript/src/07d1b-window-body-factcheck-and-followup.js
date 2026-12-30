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
          const threadSearchInput = h('input', {
            type: 'text',
            className: 'yt-thread-search-input',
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
                this.threadSearchQuery = '';
                this.threadMatchIdx = 0;
                threadSearchInput.value = '';
                this.applyFollowUpThreadHighlights(thread);
              }
            }
          });
          const threadCountBadge = h('span', { className: 'yt-thread-search-count' }, '');
          const threadPrevBtn = h(
            'button',
            {
              type: 'button',
              className: 'yt-transcript-nav-btn yt-thread-search-prev-btn',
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
              title: 'Clear follow-up search',
              'aria-label': 'Clear follow-up search',
              style: this.threadSearchQuery ? 'display:flex;' : 'display:none;',
              onclick: () => {
                this.threadSearchQuery = '';
                this.threadMatchIdx = 0;
                threadSearchInput.value = '';
                this.applyFollowUpThreadHighlights(thread);
                threadSearchInput.focus();
              }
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

          const starredOnlyActive = Boolean(this.showStarredTurnsOnly) && starredCount > 0;
          this.turns.forEach((rawTurn, idx) => {
            const normTurn = normalizeFollowUpTurn(rawTurn);
            if (starredOnlyActive && !normTurn.starred) return;
            const activeVer = normTurn.versions[normTurn.activeVersionIndex];
            const isEditing = this.editingTurnIdx === idx;

            const userBubble = h('div', { className: 'yt-bubble yt-user-bubble', 'data-turn-idx': String(idx) });
            if (isEditing) {
              const editBox = h('div', { className: 'yt-turn-edit-box' });
              const editTa = h('textarea', {
                className: 'yt-turn-edit-input',
                rows: 2,
                'aria-label': 'Edit follow-up question',
                value: normTurn.q,
                onkeydown: (e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    this.regenerateFollowUpTurn(idx, editTa.value);
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.editingTurnIdx = -1;
                    this.renderBody({ restoreTurnEditBtnIdx: idx });
                  }
                }
              });
              const editActions = h(
                'div',
                { className: 'yt-turn-edit-actions' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-sec-btn yt-turn-edit-cancel-btn',
                    onclick: () => {
                      this.editingTurnIdx = -1;
                      this.renderBody({ restoreTurnEditBtnIdx: idx });
                    }
                  },
                  'Cancel'
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-primary-btn yt-turn-edit-save-btn',
                    onclick: () => this.regenerateFollowUpTurn(idx, editTa.value)
                  },
                  'Save & Regenerate'
                )
              );
              editBox.appendChild(editTa);
              editBox.appendChild(editActions);
              userBubble.appendChild(editBox);
            } else {
              const qRow = h('div', { className: 'yt-turn-user-row' });
              qRow.appendChild(h('span', { className: 'yt-turn-user-text' }, formatMathSymbolsInText(activeVer.question)));
              qRow.appendChild(
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-turn-edit-btn',
                    title: 'Edit question & regenerate answer with selected model',
                    'aria-label': 'Edit question',
                    disabled: this.busy,
                    onclick: () => {
                      this.editingTurnIdx = idx;
                      this.renderBody({ focusTurnEditInput: true });
                    }
                  },
                  iconPencil(12)
                )
              );
              qRow.appendChild(
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-turn-delete-btn',
                    title: 'Delete this follow-up message',
                    'aria-label': `Delete follow-up message ${idx + 1}`,
                    disabled: this.busy,
                    onclick: () => this.deleteFollowUpTurn(idx)
                  },
                  iconClose(12)
                )
              );
              userBubble.appendChild(qRow);
            }

            const ansBubble = h('div', { className: 'yt-bubble yt-ans-bubble', 'data-turn-idx': String(idx) });
            ansBubble.appendChild(renderMarkdownToDom(activeVer.answer, this, (sec) => this.seekPlayer(sec)));

            const ansFooter = h('div', { className: 'yt-turn-ans-footer' });
            if (normTurn.versions.length > 1) {
              const pager = h(
                'div',
                { className: 'yt-turn-ver-pager', role: 'group', 'aria-label': 'Response version history' },
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-turn-ver-btn yt-turn-ver-prev',
                    title: 'Previous generated answer',
                    'aria-label': 'Previous answer version',
                    disabled: this.busy || normTurn.activeVersionIndex <= 0,
                    onclick: () => this.stepTurnVersion(idx, -1)
                  },
                  iconChevronLeft(14)
                ),
                h(
                  'span',
                  { className: 'yt-turn-ver-label' },
                  `${normTurn.activeVersionIndex + 1} / ${normTurn.versions.length}`
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'yt-turn-ver-btn yt-turn-ver-next',
                    title: 'Next generated answer',
                    'aria-label': 'Next answer version',
                    disabled: this.busy || normTurn.activeVersionIndex >= normTurn.versions.length - 1,
                    onclick: () => this.stepTurnVersion(idx, 1)
                  },
                  iconChevronRight(14)
                )
              );
              ansFooter.appendChild(pager);
            }

            if (activeVer.model) {
              ansFooter.appendChild(
                h(
                  'span',
                  { className: 'yt-turn-model-pill' },
                  activeVer.fallbackFrom && activeVer.fallbackFrom !== activeVer.model
                    ? `${activeVer.model} (from ${activeVer.fallbackFrom})`
                    : activeVer.model
                )
              );
            }

            if (typeof activeVer.createdAt === 'number' && Number.isFinite(activeVer.createdAt) && activeVer.createdAt > 0) {
              const d = new Date(activeVer.createdAt);
              ansFooter.appendChild(
                h(
                  'time',
                  {
                    className: 'yt-turn-timestamp',
                    style: { fontSize: '10px', opacity: '0.75', marginLeft: '2px' },
                    title: d.toISOString().replace('T', ' ').slice(0, 19) + ' UTC'
                  },
                  d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
                )
              );
            }

            const copyAnsBtn = h(
              'button',
              {
                type: 'button',
                className: 'yt-turn-regen-btn yt-turn-copy-btn',
                title: 'Copy answer text',
                'aria-label': 'Copy follow-up answer',
                onclick: async () => {
                  await copyTextSafely(activeVer.answer || '');
                  copyAnsBtn.textContent = 'Copied';
                  setTimeout(() => {
                    copyAnsBtn.textContent = 'Copy';
                  }, 1600);
                }
              },
              'Copy'
            );
            ansFooter.appendChild(copyAnsBtn);

            const isErrorTurnAns = String(activeVer.answer || '').trim().startsWith('⚠');
            const isRegeneratingThisTurn = this.busy && this.regeneratingTurnIdx === idx;
            const regenBtnLabel = isRegeneratingThisTurn
              ? (isErrorTurnAns ? 'Retrying…' : 'Regenerating…')
              : (isErrorTurnAns ? 'Retry' : 'Regenerate');
            ansFooter.appendChild(
              h(
                'button',
                {
                  type: 'button',
                  className: 'yt-turn-regen-btn',
                  title: isErrorTurnAns
                    ? 'Retry failed answer in place using currently selected model'
                    : 'Regenerate answer in place using currently selected model',
                  'aria-label': regenBtnLabel,
                  disabled: this.busy,
                  onclick: () => this.regenerateFollowUpTurn(idx)
                },
                iconRefresh(12),
                h('span', {}, regenBtnLabel)
              )
            );
            const isPlayingThisTurn = this.speakingTurnIdx === idx;
            const ttsAnsBtn = h(
              'button',
              {
                type: 'button',
                className: `yt-turn-regen-btn yt-turn-tts-btn ${isPlayingThisTurn ? 'active' : ''}`,
                title: isPlayingThisTurn ? 'Stop reading answer aloud' : 'Read answer aloud (TTS)',
                'aria-label': isPlayingThisTurn ? 'Stop reading answer aloud' : 'Read answer aloud (TTS)',
                onclick: () => this.toggleTurnSpeech(idx, activeVer.answer || '')
              },
              isPlayingThisTurn ? iconStop(12) : iconSpeaker(12),
              h('span', {}, isPlayingThisTurn ? 'Stop' : 'Read')
            );
            ansFooter.appendChild(ttsAnsBtn);

            const branchBtn = h(
              'button',
              {
                type: 'button',
                className: 'yt-turn-regen-btn yt-turn-branch-btn',
                title: 'Branch conversation from this turn (preserves original thread)',
                'aria-label': `Branch conversation from turn ${idx + 1}`,
                disabled: this.busy,
                onclick: () => this.branchFollowUpFromTurn(idx)
              },
              iconBranch(12),
              h('span', {}, 'Branch')
            );
            ansFooter.appendChild(branchBtn);

            const isTurnStarred = Boolean(normTurn.starred);
            const starBtn = h(
              'button',
              {
                type: 'button',
                className: `yt-turn-regen-btn yt-turn-star-btn ${isTurnStarred ? 'active' : ''}`,
                title: isTurnStarred ? 'Remove bookmark from this turn' : 'Bookmark this follow-up turn',
                'aria-label': isTurnStarred
                  ? `Unstar follow-up turn ${idx + 1}`
                  : `Star follow-up turn ${idx + 1}`,
                'aria-pressed': isTurnStarred ? 'true' : 'false',
                onclick: () => this.toggleFollowUpTurnStar(idx)
              },
              iconStar(12, isTurnStarred),
              h('span', {}, isTurnStarred ? 'Starred' : 'Star')
            );
            ansFooter.appendChild(starBtn);

            ansBubble.appendChild(ansFooter);
            ansBubble.appendChild(
              this.buildResponseRatingBar({
                targetType: 'followup',
                targetId: `turn_${idx}`,
                label: 'Rate answer',
                compact: true
              })
            );
            thread.appendChild(userBubble);
            thread.appendChild(ansBubble);
          });
          this.applyFollowUpThreadHighlights(thread);
          this.bodyEl.appendChild(thread);
        } else if (this.status === 'done' && this.mode !== 'podcast') {
          const emptyImportFileInput = h('input', {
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
          const emptyImportRow = h(
            'div',
            { className: 'yt-thread-empty-import-row' },
            emptyImportFileInput,
            h(
              'button',
              {
                type: 'button',
                className: 'yt-sec-btn yt-thread-star-import-btn',
                title: 'Import and restore starred follow-up turns from JSON (.json)',
                'aria-label': 'Import starred follow-up turns from JSON',
                onclick: () => emptyImportFileInput.click()
              },
              iconImport(11),
              h('span', {}, 'Import ★ .json')
            )
          );
          this.bodyEl.appendChild(emptyImportRow);
        }

        // Scroll to bottom if busy with follow-up
        if (this.busy) {
          const busySpinner = h('div', { className: 'yt-followup-busy' }, 'Gemini is typing answer…');
          this.bodyEl.appendChild(busySpinner);
          setTimeout(() => {
            if (this.bodyEl) this.bodyEl.scrollTop = this.bodyEl.scrollHeight;
          }, 10);
        }
      } finally {
        if (prevEditState && this.editingTurnIdx === prevEditState.turnIdx) {
          const newEditEl = this.bodyEl.querySelector('.yt-turn-edit-input');
          if (newEditEl) {
            if (typeof prevEditState.value === 'string' && newEditEl.value !== prevEditState.value) {
              newEditEl.value = prevEditState.value;
            }
            if (prevEditState.wasFocused || options?.focusTurnEditInput) {
              try {
                newEditEl.focus();
                if (typeof prevEditState.selStart === 'number' && typeof prevEditState.selEnd === 'number' && typeof newEditEl.setSelectionRange === 'function') {
                  newEditEl.setSelectionRange(prevEditState.selStart, prevEditState.selEnd, prevEditState.selDir || 'none');
                }
              } catch (_) {}
            }
          }
        } else if (options?.focusTurnEditInput && this.editingTurnIdx >= 0) {
          const newEditEl = this.bodyEl.querySelector('.yt-turn-edit-input');
          if (newEditEl && typeof newEditEl.focus === 'function') {
            try { newEditEl.focus(); } catch (_) {}
          }
        } else if (typeof options?.restoreTurnEditBtnIdx === 'number' && options.restoreTurnEditBtnIdx >= 0) {
          const editBtn = this.bodyEl.querySelector(
            `.yt-user-bubble[data-turn-idx="${options.restoreTurnEditBtnIdx}"] .yt-turn-edit-btn`
          );
          if (editBtn && typeof editBtn.focus === 'function') {
            try { editBtn.focus(); } catch (_) {}
          }
        }

        if (prevSearchState) {
          const newSearchEl = this.bodyEl.querySelector('.yt-transcript-search-input');
          if (newSearchEl && prevSearchState.wasFocused) {
            try {
              newSearchEl.focus();
              if (typeof prevSearchState.selStart === 'number' && typeof prevSearchState.selEnd === 'number' && typeof newSearchEl.setSelectionRange === 'function') {
                newSearchEl.setSelectionRange(prevSearchState.selStart, prevSearchState.selEnd, prevSearchState.selDir || 'none');
              }
            } catch (_) {}
          }
        }

        if (prevThreadSearchState) {
          const newThreadSearchEl = this.bodyEl.querySelector('.yt-thread-search-input');
          if (newThreadSearchEl && prevThreadSearchState.wasFocused) {
            try {
              newThreadSearchEl.focus();
              if (typeof prevThreadSearchState.selStart === 'number' && typeof prevThreadSearchState.selEnd === 'number' && typeof newThreadSearchEl.setSelectionRange === 'function') {
                newThreadSearchEl.setSelectionRange(prevThreadSearchState.selStart, prevThreadSearchState.selEnd, prevThreadSearchState.selDir || 'none');
              }
            } catch (_) {}
          }
        }

        if (prevQaState) {
          const newQaEl = this.bodyEl.querySelector('.yt-podcast-qa-input');
          if (newQaEl) {
            if (typeof newQaEl.value === 'string' && newQaEl.value !== (this.podcastQaDraft || '')) {
              newQaEl.value = this.podcastQaDraft || '';
            }
            if (prevQaState.wasFocused) {
              try {
                newQaEl.focus();
                if (typeof prevQaState.selStart === 'number' && typeof prevQaState.selEnd === 'number' && typeof newQaEl.setSelectionRange === 'function') {
                  newQaEl.setSelectionRange(prevQaState.selStart, prevQaState.selEnd, prevQaState.selDir || 'none');
                }
              } catch (_) {}
            }
          }
        }

        if (prevRatingStates.size > 0) {
          for (const bar of this.bodyEl.querySelectorAll('.yt-rating-bar[data-target-type][data-target-id]')) {
            const key = `${bar.getAttribute('data-target-type')}:${bar.getAttribute('data-target-id')}`;
            const st = prevRatingStates.get(key);
            if (!st) continue;
            const noteWrap = bar.querySelector('.yt-rating-note-wrap');
            const noteInput = bar.querySelector('.yt-rating-note-input');
            if (noteWrap && st.wasVisible && noteWrap.style.display === 'none') {
              noteWrap.style.display = 'flex';
            }
            if (noteInput) {
              if (typeof st.value === 'string' && noteInput.value !== st.value) {
                noteInput.value = st.value;
              }
              if (st.wasFocused) {
                try {
                  noteInput.focus();
                  if (typeof st.selStart === 'number' && typeof st.selEnd === 'number' && typeof noteInput.setSelectionRange === 'function') {
                    noteInput.setSelectionRange(st.selStart, st.selEnd, st.selDir || 'none');
                  }
                } catch (_) {}
              }
            }
          }
        }

        const nextScrollTop = resolvePreserveBodyScrollTop({
          prevScrollTop,
          resetScroll: Boolean(options?.resetScroll),
          scrollToBottom: Boolean(options?.scrollToBottom || this.busy)
        });
        if (nextScrollTop !== null && this.bodyEl) {
          this.bodyEl.scrollTop = nextScrollTop;
        }
      }
    }
