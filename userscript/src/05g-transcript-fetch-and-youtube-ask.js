  // YouTube transcript route A & route B
  async function fetchWithTimeout(url, opts = {}, timeoutMs = 8000) {
    const externalSignal = opts?.signal || null;
    if (externalSignal?.aborted) {
      throw createAbortError('Fetch aborted');
    }
    if (typeof AbortController === 'undefined') {
      return fetch(url, opts);
    }
    const ctrl = new AbortController();
    const onExternalAbort = () => {
      try {
        ctrl.abort(externalSignal.reason || createAbortError('Fetch aborted'));
      } catch (_) {
        ctrl.abort();
      }
    };
    if (externalSignal) {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
    } catch (err) {
      if (externalSignal?.aborted) {
        throw isAbortError(err) ? err : createAbortError('Fetch aborted');
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  async function fetchTranscriptRouteA(videoId, signal = null) {
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    const watchRes = await fetchWithTimeout(`/watch?v=${encodeURIComponent(videoId)}`, {
      credentials: 'same-origin',
      signal
    });
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    const html = await watchRes.text();
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    cacheStoryboardAndHeatmapFromWatchHtml(videoId, html);
    const watchMeta = watchMetadataCache.get(videoId) || extractWatchMetadataFromHtml(html);

    const endpointMatch = /"getTranscriptEndpoint"\s*:\s*\{\s*"params"\s*:\s*"([^"]+)"/.exec(html);
    const keyMatch = /"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/.exec(html);
    const clientVerMatch = /"INNERTUBE_CONTEXT_CLIENT_VERSION"\s*:\s*"([^"]+)"/.exec(html);
    const pageVisitorData =
      watchMeta.visitorData || (typeof window !== 'undefined' && window.ytcfg?.get?.('VISITOR_DATA')) || '';

    if (endpointMatch && (keyMatch || watchMeta.innertubeApiKey)) {
      try {
        const params = endpointMatch[1];
        const key = keyMatch?.[1] || watchMeta.innertubeApiKey;
        const clientVersion = clientVerMatch ? clientVerMatch[1] : '2.20250101.00.00';
        const clientCtx = {
          clientName: 'WEB',
          clientVersion: clientVersion,
          hl: 'en'
        };
        if (pageVisitorData) clientCtx.visitorData = pageVisitorData;

        const postRes = await fetchWithTimeout(`/youtubei/v1/get_transcript?prettyPrint=false&key=${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            context: { client: clientCtx },
            params: params
          }),
          signal
        });

        if (postRes.ok) {
          const data = await postRes.json();
          const segments = [];

          function walk(node) {
            if (!node || typeof node !== 'object') return;
            if (node.transcriptSegmentRenderer) {
              const seg = node.transcriptSegmentRenderer;
              const startMs = parseInt(seg.startMs, 10) || 0;
              let text = '';
              if (seg.snippet?.runs) {
                text = seg.snippet.runs.map((r) => r.text).join('');
              } else if (seg.snippet?.simpleText) {
                text = seg.snippet.simpleText;
              }
              if (text) {
                segments.push({ startMs, text: text.trim() });
              }
            } else if (node.transcriptCueRenderer) {
              const cue = node.transcriptCueRenderer;
              const startMs = parseInt(cue.startOffsetMs, 10) || 0;
              let text = '';
              if (cue.cue?.runs) {
                text = cue.cue.runs.map((r) => r.text).join('');
              } else if (cue.cue?.simpleText) {
                text = cue.cue.simpleText;
              }
              if (text) {
                segments.push({ startMs, text: text.trim() });
              }
            }
            for (const k of Object.keys(node)) {
              walk(node[k]);
            }
          }

          walk(data);
          if (segments.length > 0) return segments;
        }
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
        }
        // Fall through to zero-iframe captionTracks timedtext fallback
      }
    }

    async function fetchCaptionTracksSegments(tracks) {
      for (const track of (tracks || []).slice(0, 3)) {
        if (signal?.aborted) {
          throw createAbortError('Transcript fetch aborted');
        }
        const rawUrl = decodeBasicEntities(String(track.baseUrl || '').replace(/\\u0026/g, '&').replace(/\\\//g, '/'));
        if (!rawUrl) continue;
        const sep = rawUrl.includes('?') ? '&' : '?';
        try {
          const jsonUrl = rawUrl.includes('fmt=') ? rawUrl : `${rawUrl}${sep}fmt=json3`;
          const capRes = await fetchWithTimeout(jsonUrl, { credentials: 'same-origin', signal });
          if (capRes.ok) {
            const rawBody = await capRes.text();
            if (rawBody.trim().startsWith('{')) {
              const parsed = JSON.parse(rawBody);
              const jsonSegs = parseJson3TranscriptEvents(parsed);
              if (jsonSegs.length > 0) return jsonSegs;
            } else {
              const xmlSegs = parseXmlTranscriptEvents(rawBody);
              if (xmlSegs.length > 0) return xmlSegs;
            }
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }

        try {
          const xmlRes = await fetchWithTimeout(rawUrl, { credentials: 'same-origin', signal });
          if (xmlRes.ok) {
            const xmlText = await xmlRes.text();
            const xmlSegs = parseXmlTranscriptEvents(xmlText);
            if (xmlSegs.length > 0) return xmlSegs;
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }
      }
      return null;
    }

    // Fallback A2: Zero-iframe captionTracks timedtext JSON3 / XML extraction from watch HTML
    const htmlTracks = extractCaptionTracksFromHtml(html);
    const htmlTrackSegs = await fetchCaptionTracksSegments(htmlTracks);
    if (htmlTrackSegs && htmlTrackSegs.length > 0) return htmlTrackSegs;

    // Fallback A3: Zero-iframe InnerTube player captionTracks (ANDROID then IOS clients)
    const innertubeKey =
      keyMatch?.[1] || watchMeta.innertubeApiKey || (typeof window !== 'undefined' && window.ytcfg?.get?.('INNERTUBE_API_KEY')) || '';
    if (innertubeKey) {
      const playerClients = [
        {
          headers: {
            'Content-Type': 'application/json',
            'X-YouTube-Client-Name': '3',
            'X-YouTube-Client-Version': '20.10.38'
          },
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            androidSdkVersion: 30,
            hl: 'en'
          }
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-YouTube-Client-Name': '5',
            'X-YouTube-Client-Version': '20.10.4'
          },
          client: {
            clientName: 'IOS',
            clientVersion: '20.10.4',
            deviceModel: 'iPhone16,2',
            osName: 'iPhone',
            osVersion: '18.3.2.22D82',
            hl: 'en'
          }
        }
      ];

      for (const spec of playerClients) {
        if (signal?.aborted) {
          throw createAbortError('Transcript fetch aborted');
        }
        try {
          const clientPayload = Object.assign({}, spec.client);
          if (pageVisitorData) clientPayload.visitorData = pageVisitorData;
          const playerRes = await fetchWithTimeout(`/youtubei/v1/player?prettyPrint=false&key=${encodeURIComponent(innertubeKey)}`, {
            method: 'POST',
            headers: spec.headers,
            body: JSON.stringify({
              context: { client: clientPayload },
              videoId
            }),
            signal
          });
          if (!playerRes.ok) continue;
          const playerData = await playerRes.json();
          mergeWatchMetadata(videoId, extractWatchMetadataFromPlayerData(playerData));

          const rawTracks = playerData?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
          if (Array.isArray(rawTracks) && rawTracks.length > 0) {
            const sortedTracks = rawTracks
              .filter((t) => t && typeof t.baseUrl === 'string' && t.baseUrl.length > 0)
              .map((t) => ({
                baseUrl: String(t.baseUrl),
                languageCode: String(t.languageCode || '').toLowerCase(),
                kind: String(t.kind || '').toLowerCase()
              }))
              .sort((a, b) => {
                const score = (tr) => {
                  const isEn = tr.languageCode === 'en' || tr.languageCode.startsWith('en-');
                  const isManual = tr.kind !== 'asr';
                  return (isEn ? 4 : 0) + (isManual ? 2 : 0);
                };
                return score(b) - score(a);
              });
            const playerSegs = await fetchCaptionTracksSegments(sortedTracks);
            if (playerSegs && playerSegs.length > 0) return playerSegs;
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }
      }
    }

    throw new Error('Transcript endpoint markers not found in watch page');
  }

  function muteAndPauseMediaEl(mediaEl) {
    if (!mediaEl) return;
    try {
      mediaEl.autoplay = false;
      mediaEl.defaultMuted = true;
      mediaEl.muted = true;
      mediaEl.volume = 0;
      if (typeof mediaEl.removeAttribute === 'function') {
        mediaEl.removeAttribute('autoplay');
      }
      if (!mediaEl.paused && typeof mediaEl.pause === 'function') {
        mediaEl.pause();
      }
    } catch (_) {}
  }

  function silenceWatchDocumentMedia(win, doc) {
    if (!doc) return;
    try {
      const proto = win?.HTMLMediaElement?.prototype;
      if (proto && !win.__ytaisPlayBlocked) {
        win.__ytaisPlayBlocked = true;
        proto.play = function () {
          muteAndPauseMediaEl(this);
          return Promise.resolve();
        };
      }
    } catch (_) {}

    try {
      if (!doc.__ytaisMediaListenersAttached && typeof doc.addEventListener === 'function') {
        doc.__ytaisMediaListenersAttached = true;
        const onMediaEvent = (ev) => {
          const t = ev?.target;
          if (t && (t.tagName === 'VIDEO' || t.tagName === 'AUDIO')) {
            muteAndPauseMediaEl(t);
          }
        };
        for (const evtName of ['play', 'playing', 'loadedmetadata', 'canplay', 'volumechange']) {
          doc.addEventListener(evtName, onMediaEvent, true);
        }
      }
    } catch (_) {}

    try {
      const mediaEls = doc.querySelectorAll('video, audio');
      for (const el of mediaEls) {
        muteAndPauseMediaEl(el);
      }
      const player = doc.getElementById('movie_player') || doc.querySelector('.html5-video-player');
      if (player) {
        if (typeof player.mute === 'function') player.mute();
        if (typeof player.pauseVideo === 'function') player.pauseVideo();
      }
    } catch (_) {}
  }

  function attachIframeMediaSilencer(iframe) {
    if (!iframe) return () => {};
    let stopped = false;
    const sweep = () => {
      if (stopped) return;
      try {
        const win = iframe.contentWindow;
        const doc = iframe.contentDocument || win?.document;
        if (doc) silenceWatchDocumentMedia(win, doc);
      } catch (_) {}
    };
    const onLoad = () => sweep();
    iframe.addEventListener('load', onLoad, true);
    const earlyInterval = setInterval(sweep, 25);
    sweep();
    return () => {
      stopped = true;
      clearInterval(earlyInterval);
      iframe.removeEventListener('load', onLoad, true);
    };
  }

  async function fetchTranscriptRouteB(videoId, signal = null, options = {}) {
    if (signal?.aborted) {
      throw createAbortError('Aborted');
    }
    const overallTimeoutMs = Math.max(50, Number(options?.overallTimeoutMs) || 15000);
    const pollIntervalMs = Math.max(10, Number(options?.pollIntervalMs) || 60);

    return new Promise((resolve, reject) => {
      const iframe = h('iframe', {
        src: `/watch?v=${encodeURIComponent(videoId)}`,
        title: 'Transcript helper',
        allow: "autoplay 'none'",
        style: 'position: fixed; left: -20000px; width: 1400px; height: 900px; opacity: 0; pointer-events: none;'
      });

      let timer = null;
      let overallTimer = null;
      let settled = false;
      let cleaned = false;
      let stopSilencer = null;

      function onAbort() {
        fail(createAbortError('Aborted'));
      }

      function cleanup() {
        if (cleaned) return;
        cleaned = true;
        if (signal && onAbort) {
          signal.removeEventListener('abort', onAbort);
        }
        if (overallTimer !== null) {
          clearTimeout(overallTimer);
          overallTimer = null;
        }
        if (timer !== null) {
          clearInterval(timer);
          timer = null;
        }
        if (stopSilencer) {
          try {
            stopSilencer();
          } catch (_) {}
          stopSilencer = null;
        }
        iframe.onload = null;
        iframe.onerror = null;
        if (iframe.parentNode) {
          iframe.parentNode.removeChild(iframe);
        }
      }

      function succeed(segs) {
        if (settled) return;
        settled = true;
        cleanup();
        resolve(segs);
      }

      function fail(err) {
        if (settled) return;
        settled = true;
        cleanup();
        reject(err);
      }

      if (signal) {
        if (signal.aborted) {
          onAbort();
          return;
        }
        signal.addEventListener('abort', onAbort, { once: true });
      }

      overallTimer = setTimeout(() => {
        fail(new Error('Transcript panel timed out (Route B)'));
      }, overallTimeoutMs);

      document.documentElement.appendChild(iframe);
      stopSilencer = attachIframeMediaSilencer(iframe);

      iframe.onload = () => {
        if (settled) return;
        try {
          const initDoc = iframe.contentDocument || iframe.contentWindow?.document;
          silenceWatchDocumentMedia(iframe.contentWindow, initDoc);
        } catch (_) {}
        let attempts = 0;
        let clicked = false;
        timer = setInterval(() => {
          if (settled) {
            cleanup();
            return;
          }
          if (signal?.aborted) {
            onAbort();
            return;
          }
          attempts++;
          if (attempts > 40) {
            fail(new Error('Transcript panel timed out (Route B)'));
            return;
          }
          try {
            const doc = iframe.contentDocument || iframe.contentWindow?.document;
            if (!doc) return;
            silenceWatchDocumentMedia(iframe.contentWindow, doc);

            if (!clicked) {
              const btn =
                doc.querySelector('ytd-video-description-transcript-section-renderer button[aria-label]') ||
                doc.querySelector('chip-view-model button[aria-label="Transcript"]');
              if (btn) {
                btn.click();
                clicked = true;
              } else if (attempts > 20) {
                fail(new Error('No transcript button on video page'));
                return;
              }
            }

            const panel = doc.querySelector(
              'ytd-engagement-panel-section-list-renderer[target-id="engagement-panel-searchable-transcript"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"], ytd-engagement-panel-section-list-renderer[target-id="PAmodern_transcript_view"][visibility="ENGAGEMENT_PANEL_VISIBILITY_EXPANDED"]'
            );
            if (panel) {
              const text = panel.innerText || '';
              const lines = text
                .split('\n')
                .map((l) => l.trim())
                .filter(Boolean);
              const segs = [];
              let currentTs = '';
              for (let i = 0; i < lines.length; i++) {
                const line = lines[i];
                const tsMatch = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})$/.exec(line);
                if (tsMatch) {
                  currentTs = line;
                } else if (currentTs) {
                  const parts = currentTs.split(':').map(Number);
                  let sec = 0;
                  if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
                  else sec = parts[0] * 60 + parts[1];
                  segs.push({ startMs: sec * 1000, text: line });
                  currentTs = '';
                } else {
                  // inline timestamp like "0:05 hello"
                  const inlineMatch = /^(?:(\d{1,2}):)?(\d{1,2}):(\d{2})\s+(.+)$/.exec(line);
                  if (inlineMatch) {
                    const tsStr = line.split(/\s+/)[0];
                    const parts = tsStr.split(':').map(Number);
                    let sec = 0;
                    if (parts.length === 3) sec = parts[0] * 3600 + parts[1] * 60 + parts[2];
                    else sec = parts[0] * 60 + parts[1];
                    segs.push({ startMs: sec * 1000, text: inlineMatch[4] });
                  }
                }
              }
              if (segs.length >= 2) {
                succeed(segs);
                return;
              }
            }
          } catch (e) {
            // ignore cross-origin or transient
          }
        }, pollIntervalMs);
      };

      iframe.onerror = () => {
        fail(new Error('Iframe load error in Route B'));
      };
    });
  }

  function formatTime(seconds) {
    const s = Math.floor(seconds);
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    const pad = (n) => String(n).padStart(2, '0');
    if (hrs > 0) {
      return `${hrs}:${pad(mins)}:${pad(secs)}`;
    }
    return `${pad(mins)}:${pad(secs)}`;
  }

  async function getTranscriptText(videoId, retries = 0, signal = null, options = {}) {
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch cancelled');
    }
    if (transcriptCache.has(videoId)) return transcriptCache.get(videoId);
    const { allowIframeFallback = true, routeBOptions = undefined } = options || {};

    let lastErr = null;
    for (let att = 0; att <= retries; att++) {
      if (signal?.aborted) {
        throw createAbortError('Transcript fetch cancelled');
      }
      try {
        const segs = await fetchTranscriptRouteA(videoId, signal);
        const lines = segs.map((s) => `[${formatTime(s.startMs / 1000)}] ${s.text}`);
        let full = lines.join('\n');
        if (full.length > CONFIG.maxTranscriptChars) {
          full = full.slice(0, CONFIG.maxTranscriptChars) + '\n[...truncated...]';
        }
        transcriptCache.set(videoId, full);
        return full;
      } catch (errA) {
        if (signal?.aborted || isAbortError(errA)) {
          throw isAbortError(errA) ? errA : createAbortError('Transcript fetch cancelled');
        }
        lastErr = errA;
        if (!allowIframeFallback) {
          break;
        } else {
          try {
            const segs = await fetchTranscriptRouteB(videoId, signal, routeBOptions);
            const lines = segs.map((s) => `[${formatTime(s.startMs / 1000)}] ${s.text}`);
            let full = lines.join('\n');
            if (full.length > CONFIG.maxTranscriptChars) {
              full = full.slice(0, CONFIG.maxTranscriptChars) + '\n[...truncated...]';
            }
            transcriptCache.set(videoId, full);
            return full;
          } catch (errB) {
            if (signal?.aborted || isAbortError(errB)) {
              throw isAbortError(errB) ? errB : createAbortError('Transcript fetch cancelled');
            }
            lastErr = errB;
          }
        }
      }
      if (att < retries) {
        await delayWithAbort(1500 * (att + 1), signal, 'Transcript retry cancelled');
      }
    }
    const err = new Error(
      `Couldn't get this video's transcript (it may have no captions, or be age-restricted/unavailable): ${lastErr?.message || 'failed'}`
    );
    err.code = 'TRANSCRIPT';
    throw err;
  }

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
