  // --- YOUTUBE ASK SEMAPHORE & PROVIDER (§12) ---
  class AskSemaphore {
    constructor(max) {
      this.max = max;
      this.current = 0;
      this.queue = [];
    }

    acquire(signal = null) {
      if (signal?.aborted) {
        return Promise.reject(createAbortError('Semaphore acquire aborted'));
      }
      if (this.current < this.max) {
        this.current++;
        return Promise.resolve();
      }
      return new Promise((resolve, reject) => {
        const entry = {
          settled: false,
          cleanup: null,
          resolve: () => {
            if (entry.settled) return;
            entry.settled = true;
            entry.cleanup?.();
            resolve();
          },
          reject: (err) => {
            if (entry.settled) return;
            entry.settled = true;
            entry.cleanup?.();
            reject(err);
          }
        };
        if (signal && typeof signal.addEventListener === 'function') {
          const onAbort = () => {
            const idx = this.queue.indexOf(entry);
            if (idx !== -1) this.queue.splice(idx, 1);
            entry.reject(createAbortError('Semaphore acquire aborted'));
          };
          entry.cleanup = () => {
            try {
              signal.removeEventListener('abort', onAbort);
            } catch (_) {}
          };
          signal.addEventListener('abort', onAbort, { once: true });
          if (signal.aborted) {
            onAbort();
            return;
          }
        }
        this.queue.push(entry);
      });
    }

    release() {
      this.current = Math.max(0, this.current - 1);
      while (this.queue.length > 0 && this.current < this.max) {
        const next = this.queue.shift();
        if (!next || next.settled) continue;
        this.current++;
        next.resolve();
      }
    }
  }

  const askLimiter = new AskSemaphore(CONFIG.askConcurrency);

  function domToMarkdown(node) {
    if (!node) return '';
    if (node.nodeType === Node.TEXT_NODE) {
      return node.textContent.replace(/\s+/g, ' ');
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return '';

    const el = node;
    const tag = el.tagName.toLowerCase();
    if (
      [
        'button',
        'svg',
        'img',
        'style',
        'script',
        'noscript',
        'yt-icon',
        'yt-touch-feedback-shape'
      ].includes(tag) ||
      el.getAttribute('aria-hidden') === 'true' ||
      el.style.display === 'none'
    ) {
      return '';
    }

    const childrenMd = Array.from(el.childNodes)
      .map(domToMarkdown)
      .join('');

    if (tag === 'h1' || tag === 'h2') return `\n\n## ${childrenMd.trim()}\n\n`;
    if (tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') return `\n\n### ${childrenMd.trim()}\n\n`;
    if (tag === 'p') return `\n\n${childrenMd.trim()}\n\n`;
    if (tag === 'br') return '\n';
    if (tag === 'strong' || tag === 'b') return `**${childrenMd.trim()}**`;
    if (tag === 'em' || tag === 'i') return `*${childrenMd.trim()}*`;
    if (tag === 'code') return `\`${childrenMd.trim()}\``;
    if (tag === 'pre') return `\n\`\`\`\n${childrenMd.trim()}\n\`\`\`\n`;
    if (tag === 'li') return `\n- ${childrenMd.trim()}`;
    if (tag === 'a') {
      const href = el.getAttribute('href') || '';
      const text = childrenMd.trim();
      const tsMatch = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(text);
      if (tsMatch) return `[${text}]`;
      let finalHref = href;
      if (finalHref.includes('/redirect?q=')) {
        try {
          const u = new URL(finalHref, window.location.origin);
          finalHref = u.searchParams.get('q') || '';
        } catch (_) {
          finalHref = '';
        }
      }
      const safeHref = safeExternalUrl(finalHref, { allowRelativeWatchPath: true });
      return safeHref ? `[${text}](${safeHref})` : text;
    }
    if (tag === 'tr') {
      const cells = Array.from(el.children).map((c) => domToMarkdown(c).trim());
      return `\n- ${cells.join(' | ')}`;
    }
    return childrenMd;
  }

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

          // Mute and pause any video/audio playing in helper frame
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

            // Check if engagement panel is already open and visible in the page
            const existingPanel = doc.querySelector(
              'ytd-engagement-panel-section-list-renderer[target-id="PAyouchat"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]'
            );
            if (existingPanel && (existingPanel.offsetWidth > 0 || existingPanel.offsetHeight > 0 || existingPanel.getClientRects().length > 0)) {
              askBtnClicked = true;
              step = 'wait_panel';
              if (onPhase) onPhase('Ask panel detected, preparing…');
              return;
            }

            // Inspect element matchers from YouTube feeds and watch page:
            // 1. Below video in action bar (#top-level-buttons-computed .you-chat-entrypoint-button button)
            // 2. In video description section (yt-video-description-youchat-section-view-model .you-chat-entrypoint-button button)
            // 3. Flexible buttons container, aria-label="Ask" or aria-label="Ask questions"
            const selectors = [
              '#top-level-buttons-computed .you-chat-entrypoint-button button',
              '#flexible-item-buttons .you-chat-entrypoint-button button',
              'yt-video-description-youchat-section-view-model .you-chat-entrypoint-button button',
              'yt-video-description-youchat-section-view-model button',
              '.you-chat-entrypoint-button button',
              'button[aria-label="Ask" i]',
              'button[aria-label="Ask questions" i]',
              'button[aria-label*="Ask" i]',
              '[aria-label*="Ask" i] button'
            ];
            let targetBtn = null;
            for (const sel of selectors) {
              const buttons = Array.from(doc.querySelectorAll(sel));
              for (const b of buttons) {
                if (b.closest('.html5-video-player')) continue; // Skip hidden player decoy!
                if (b.offsetWidth > 0 || b.offsetHeight > 0 || b.getClientRects().length > 0) {
                  targetBtn = b;
                  break;
                }
              }
              if (targetBtn) break;
            }

            if (!targetBtn) {
              // check if one inside ytd-watch-metadata or description
              const fallbackBtns = Array.from(doc.querySelectorAll('.you-chat-entrypoint-button button, button[aria-label*="Ask" i]'));
              for (const b of fallbackBtns) {
                if (!b.closest('.html5-video-player')) {
                  targetBtn = b;
                  break;
                }
              }
            }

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

            // Check if question appeared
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

            // If sendEvents delay passed after typing and not sent, try input events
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

            // Try enter keydown
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendEnterMs && sentMethod === 'events') {
              sentMethod = 'enter';
              ta.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter', code: 'Enter', keyCode: 13 }));
            }

            // Try form submit event (NEVER requestSubmit!)
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendSubmitMs && sentMethod === 'enter' && !formSubmitted) {
              sentMethod = 'submit';
              formSubmitted = true;
              if (form) {
                form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
              }
            }

            // Try forced click
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendForcedClickMs && sentMethod === 'submit') {
              sentMethod = 'forced_click';
              if (sendBtn) {
                sendBtn.disabled = false;
                sendBtn.removeAttribute('aria-disabled');
                sendBtn.click();
              }
            }

            // For summary, try chips
            if (Date.now() - (baselineTime + 1200) > CONFIG.askSendChipsMs && isSummary && sentMethod === 'forced_click') {
              sentMethod = 'chips';
              const chips = Array.from(doc.querySelectorAll('button.ytwYouChatChipsDataChip, .chat-chip, yt-chip-cloud-chip-renderer button'));
              const sumChip = chips.find((c) => /summari[sz]e/i.test(c.textContent || ''));
              if (sumChip) {
                sumChip.click();
              }
            }

            // Timeout send ladder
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

            const items = Array.from(doc.querySelectorAll('you-chat-item-view-model, .chat-item'));
            const promptLead = prompt.slice(0, 40);
            let qIdx = items.findIndex((it) => it.textContent.includes(promptLead));
            if (qIdx === -1 && Date.now() - questionSentTime > 8000) {
              qIdx = baselineItems >= 0 ? baselineItems : 0;
            }

            const answerItems = qIdx >= 0 ? items.slice(qIdx + 1) : items;
            let ansNode = null;
            for (let i = answerItems.length - 1; i >= 0; i--) {
              const mdDiv = answerItems[i].querySelector('markdown-div, .markdown-content');
              if (mdDiv) {
                ansNode = mdDiv;
                break;
              }
            }

            if (!ansNode && answerItems.length > 0) {
              ansNode = answerItems[answerItems.length - 1];
            }

            const isBusy = doc.querySelector('yt-item-section-renderer[data-target-id="youchat_messages_section"][aria-busy="true"]');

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
