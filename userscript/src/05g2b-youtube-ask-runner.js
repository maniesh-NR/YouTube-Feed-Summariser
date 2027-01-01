  async function runYouTubeAsk(videoId, prompt, { isSummary = true, signal = null, onPhase = null } = {}) {
    if (signal?.aborted) {
      throw createAbortError('Ask job was cancelled');
    }
    await askLimiter.acquire();
    const prevActive = document.activeElement;
    let iframe = null;
    let stopSilencer = null;

    try {
      if (signal?.aborted) {
        throw createAbortError('Ask job was cancelled');
      }
      if (onPhase && !signal?.aborted) onPhase('Connecting to YouTube Ask…');
      iframe = h('iframe', {
        src: `/watch?v=${encodeURIComponent(videoId)}`,
        title: 'YouTube Ask helper (hidden)',
        allow: "autoplay 'none'",
        style: 'position: fixed; left: -20000px; width: 1400px; height: 900px; opacity: 0; pointer-events: none;'
      });
      document.documentElement.appendChild(iframe);
      stopSilencer = attachIframeMediaSilencer(iframe);

      const res = await new Promise((resolve, reject) => {
        let settled = false;
        let interval = null;
        const finish = (cb) => {
          if (settled) return;
          settled = true;
          if (interval !== null) {
            clearInterval(interval);
            interval = null;
          }
          if (signal && abortHandler) {
            signal.removeEventListener('abort', abortHandler);
          }
          cb();
        };
        const abortHandler = () => {
          finish(() => reject(createAbortError('Ask job was cancelled')));
        };
        if (signal) {
          if (signal.aborted) {
            abortHandler();
            return;
          }
          signal.addEventListener('abort', abortHandler, { once: true });
        }

        const startTime = Date.now();
        let step = 'find_button';
        let askBtnClicked = false;
        let baselineItems = -1;
        let baselineTime = 0;
        let sentMethod = '';
        let questionSentTime = 0;
        let lastAnswerText = '';
        let lastChangeTime = 0;
        let formSubmitted = false;

        interval = setInterval(() => {
          if (settled) {
            if (interval !== null) {
              clearInterval(interval);
              interval = null;
            }
            return;
          }
          if (signal?.aborted) {
            abortHandler();
            return;
          }

          const doc = iframe.contentDocument || iframe.contentWindow?.document;
          if (!doc) return;

          silenceWatchDocumentMedia(iframe.contentWindow, doc);

          const elapsed = Date.now() - startTime;

          // STEP 1: Find visible Ask button (not the player fullscreen decoy) or detect if panel is already open
          if (step === 'find_button') {
            if (elapsed > CONFIG.askLoadMs) {
              const err = new Error(
                "YouTube's Ask button didn't appear in this video. Ask requires being signed in to a Google account with YouTube experiment access. Try selecting a Gemini model with an API key."
              );
              err.code = 'ASK';
              finish(() => reject(err));
              return;
            }

            const existingPanel = doc.querySelector(
              'ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]'
            );
            if (existingPanel && (existingPanel.offsetWidth > 0 || existingPanel.offsetHeight > 0 || existingPanel.getClientRects().length > 0)) {
              askBtnClicked = true;
              step = 'wait_panel';
              if (onPhase) onPhase('Ask panel detected, preparing…');
              return;
            }

            const targetBtn = findYouTubeAskTargetButton(doc);
            if (targetBtn && !askBtnClicked) {
              targetBtn.click();
              askBtnClicked = true;
              step = 'wait_panel';
              if (onPhase) onPhase('Opening Ask panel…');
            }
          }

          // STEP 2: Wait for panel and textarea
          else if (step === 'wait_panel') {
            const panel = doc.querySelector(
              'ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"], #chat-container'
            );
            const ta = doc.querySelector('textarea.chatInputViewModelChatInput, textarea[placeholder*="Ask"]');
            if (panel && ta) {
              step = 'wait_baseline';
              if (onPhase) onPhase('Waiting for Ask ready…');
            }
          }

          // STEP 3: Baseline items stability
          else if (step === 'wait_baseline') {
            const items = doc.querySelectorAll('you-chat-item-view-model, .chat-item');
            const count = items.length;
            if (baselineItems !== count) {
              baselineItems = count;
              baselineTime = Date.now();
            } else if (Date.now() - baselineTime >= 1200) {
              step = 'send_ladder';
              if (onPhase) onPhase('Sending question to Ask…');
            }
          }

          // STEP 4: Send Ladder
          else if (step === 'send_ladder') {
            const ta = doc.querySelector('textarea.chatInputViewModelChatInput, textarea[placeholder*="Ask"]');
            const form = doc.querySelector('.chatInputViewModelChatInputForm, form');
            const sendBtn = doc.querySelector('.chatInputViewModelChatInputForm button[aria-label="Send"], button[aria-label="Send"]');

            if (!ta) return;

            const promptLead = prompt.slice(0, 40);
            const currentItems = Array.from(doc.querySelectorAll('you-chat-item-view-model, .chat-item'));
            const questionItem = currentItems.find((it) => it.textContent.includes(promptLead));

            if (questionItem || (baselineItems >= 0 && currentItems.length > baselineItems + 1)) {
              step = 'wait_answer';
              questionSentTime = Date.now();
              lastChangeTime = Date.now();
              if (onPhase) onPhase('Ask is generating answer…');
              return;
            }

            if (!sentMethod) {
              sentMethod = 'typing';
              try {
                iframe.contentWindow?.focus();
                ta.focus();
                ta.select();
                const inserted = doc.execCommand('insertText', false, prompt);
                if (!inserted || ta.value !== prompt) {
                  const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
                  if (nativeSetter) nativeSetter.call(ta, prompt);
                  else ta.value = prompt;
                  ta.dispatchEvent(new Event('input', { bubbles: true }));
                }
              } catch (_) {}
            }

            const sendEnabled = sendBtn && !sendBtn.disabled && sendBtn.getAttribute('aria-disabled') !== 'true';

            if (sentMethod === 'typing' && sendEnabled) {
              sendBtn.click();
              sentMethod = 'clicked_send';
              return;
            }

            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendEventsMs && sentMethod === 'typing') {
              sentMethod = 'events';
              try {
                const nativeSetter = Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value')?.set;
                if (nativeSetter) nativeSetter.call(ta, prompt);
                else ta.value = prompt;
                ta.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: prompt }));
                ta.dispatchEvent(new Event('change', { bubbles: true }));
                ta.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, key: 'a' }));
              } catch (_) {}
            }

            if (sentMethod === 'events' && sendEnabled) {
              sendBtn.click();
              sentMethod = 'clicked_send_events';
              return;
            }

            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendEnterMs && sentMethod === 'events') {
              sentMethod = 'enter';
              ta.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13 }));
            }

            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendSubmitMs && sentMethod === 'enter' && !formSubmitted) {
              sentMethod = 'submit';
              formSubmitted = true;
              if (form) {
                form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
              }
            }

            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendForcedClickMs && sentMethod === 'submit') {
              sentMethod = 'forced_click';
              if (sendBtn) {
                sendBtn.disabled = false;
                sendBtn.removeAttribute('aria-disabled');
                sendBtn.click();
              }
            }

            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendChipsMs && isSummary && sentMethod === 'forced_click') {
              sentMethod = 'chips';
              const chips = Array.from(doc.querySelectorAll('button.ytwYouChatChipsDataChip, .chat-chip, yt-chip-cloud-chip-renderer button'));
              const sumChip = chips.find((c) => /summari[sz]e/i.test(c.textContent || ''));
              if (sumChip) {
                sumChip.click();
              }
            }

            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendTimeoutMs) {
              const diag = buildSafeAskSendTimeoutDiagnostic({
                tried: sentMethod,
                textareaChars: ta.value.length,
                sendDisabled: sendBtn?.disabled,
                sendAriaDisabled: sendBtn?.getAttribute('aria-disabled'),
                formFound: Boolean(form)
              });
              debugWarn('Ask: could not send the prompt', diag);
              const err = new Error(
                `Ask's Send button never became available (tried: ${sentMethod}). Try retrying or selecting a Gemini model in Settings.`
              );
              err.code = 'ASK';
              finish(() => reject(err));
              return;
            }
          }

          // STEP 5: Wait for answer
          else if (step === 'wait_answer') {
            if (Date.now() - questionSentTime > CONFIG.askAnswerMs) {
              finish(() => reject(new Error('Ask answer generation timed out')));
              return;
            }

            const { ansNode, isBusy } = findYouTubeAskAnswerNode(
              doc,
              prompt.slice(0, 40),
              baselineItems,
              questionSentTime
            );

            if (ansNode) {
              const currentText = ansNode.innerText || ansNode.textContent || '';
              if (currentText !== lastAnswerText) {
                lastAnswerText = currentText;
                lastChangeTime = Date.now();
              } else if (currentText.length > 30 && !isBusy && Date.now() - lastChangeTime >= CONFIG.askStableMs) {
                const markdown = domToMarkdown(ansNode);
                finish(() =>
                  resolve({
                    text: markdown.trim(),
                    note: isSummary && sentMethod === 'chips' ? 'ℹ Used YouTube Ask summary chip (sponsor filter not applied).' : null
                  })
                );
                return;
              }
            }
          }
        }, 100);
      });

      return res;
    } finally {
      if (stopSilencer) {
        try {
          stopSilencer();
        } catch (_) {}
        stopSilencer = null;
      }
      if (iframe && iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
      askLimiter.release();
      if (prevActive && typeof prevActive.focus === 'function') {
        try {
          prevActive.focus();
        } catch (_) {}
      }
    }
  }
