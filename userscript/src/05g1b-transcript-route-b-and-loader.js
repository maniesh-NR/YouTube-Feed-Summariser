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
