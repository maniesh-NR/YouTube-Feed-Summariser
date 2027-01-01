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

  function findYouTubeAskTargetButton(doc) {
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
    for (const sel of selectors) {
      const buttons = Array.from(doc.querySelectorAll(sel));
      for (const b of buttons) {
        if (b.closest('.html5-video-player')) continue;
        if (b.offsetWidth > 0 || b.offsetHeight > 0 || b.getClientRects().length > 0) {
          return b;
        }
      }
    }
    const fallbackBtns = Array.from(doc.querySelectorAll('.you-chat-entrypoint-button button, button[aria-label*="Ask" i]'));
    for (const b of fallbackBtns) {
      if (!b.closest('.html5-video-player')) {
        return b;
      }
    }
    return null;
  }

  function findYouTubeAskAnswerNode(doc, promptLead, baselineItems, questionSentTime) {
    const items = Array.from(doc.querySelectorAll('you-chat-item-view-model, .chat-item'));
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
    return { ansNode, isBusy };
  }
