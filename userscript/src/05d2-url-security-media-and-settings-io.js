  // --- H-01: External URL Validation, Watch ID Sanitization & Safe Image Preview Helpers ---

  function sanitizeYouTubeVideoId(rawId) {
    if (typeof rawId !== 'string') return null;
    const trimmed = rawId.trim();
    if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return null;
    if (!/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) return null;
    return trimmed;
  }

  function safeWatchUrl(rawId, options = {}) {
    const validId = sanitizeYouTubeVideoId(rawId);
    if (!validId) return null;
    const base = `https://www.youtube.com/watch?v=${encodeURIComponent(validId)}`;
    if (typeof options?.tSec === 'number' && Number.isFinite(options.tSec) && options.tSec > 0) {
      return `${base}&t=${Math.floor(options.tSec)}s`;
    }
    return base;
  }

  function safeExternalUrl(rawUrl, options = {}) {
    if (typeof rawUrl !== 'string') return null;
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    if (/[\u0000-\u001F\u007F]/.test(trimmed)) return null;
    if (trimmed.startsWith('//') || trimmed.startsWith('\\')) return null;

    if (options?.allowRelativeWatchPath === true && trimmed.startsWith('/watch?')) {
      try {
        const rel = new URL(trimmed, 'https://www.youtube.com');
        if (rel.pathname !== '/watch') return null;
        const vid = rel.searchParams.get('v');
        if (vid !== null && !sanitizeYouTubeVideoId(vid)) return null;
        return `/watch${rel.search}${rel.hash}`;
      } catch (_) {
        return null;
      }
    }

    if (!/^https?:\/\//i.test(trimmed)) return null;

    if (!options?.allowEmbeddedCredentials) {
      const afterScheme = trimmed.replace(/^https?:\/\//i, '');
      const authority = afterScheme.split(/[/?#\\]/)[0] || '';
      if (!authority || authority.includes('@')) return null;
    }

    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
      if (!options?.allowEmbeddedCredentials && (parsed.username || parsed.password)) return null;
      if (!parsed.hostname) return null;
      return parsed.href;
    } catch (_) {
      return null;
    }
  }

  function isSafeHttpUrl(rawUrl, options = {}) {
    return safeExternalUrl(rawUrl, options) !== null;
  }

  function isSafeLocalSchematicDataUri(rawUrl) {
    if (typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
    if (!/^data:image\/svg\+xml;charset=utf-8,/i.test(trimmed)) return false;
    const payloadRaw = trimmed.slice('data:image/svg+xml;charset=utf-8,'.length);
    if (!payloadRaw) return false;
    try {
      const decoded = decodeURIComponent(payloadRaw).trim();
      if (!decoded.startsWith('<svg') || !decoded.endsWith('</svg>')) return false;
      if (/<\s*(?:script|foreignObject|iframe|object|embed)\b/i.test(decoded)) return false;
      if (/\bon[a-z]+\s*=/i.test(decoded)) return false;
      if (/(?:javascript:|vbscript:|data:text\/html)/i.test(decoded)) return false;
      if (/\b(?:xlink:)?href\s*=/i.test(decoded)) return false;
      return true;
    } catch (_) {
      return false;
    }
  }

  function isSafeGeneratedImageUrl(rawUrl, options = {}) {
    if (typeof rawUrl !== 'string') return false;
    const trimmed = rawUrl.trim();
    if (!trimmed || /[\u0000-\u001F\u007F]/.test(trimmed)) return false;
    if (/^data:/i.test(trimmed)) {
      if (/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/i.test(trimmed)) {
        return true;
      }
      if (options?.allowSafeSvgDiagram === true && isSafeLocalSchematicDataUri(trimmed)) {
        return true;
      }
      return false;
    }
    return safeExternalUrl(trimmed) !== null;
  }

  function buildCommonsSearchUrl(terms) {
    const clean = typeof terms === 'string' && terms.trim() ? terms.trim() : 'diagram';
    return `https://commons.wikimedia.org/w/index.php?search=${encodeURIComponent(clean)}&title=Special:MediaSearch&type=image`;
  }

  function resolveCommonsVisualAsset(rawAsset, terms) {
    const searchPageUrl = buildCommonsSearchUrl(terms);
    const safeThumb = safeExternalUrl(rawAsset?.thumbUrl);
    if (!safeThumb) {
      return {
        ok: false,
        useFallback: true,
        thumbUrl: null,
        fileUrl: searchPageUrl,
        searchPageUrl,
        artist: '',
        license: ''
      };
    }
    const safeFile = safeExternalUrl(rawAsset?.fileUrl) || searchPageUrl;
    const artist =
      typeof rawAsset?.artist === 'string' && rawAsset.artist.trim()
        ? rawAsset.artist.trim()
        : 'Wikimedia Commons';
    const license =
      typeof rawAsset?.license === 'string' && rawAsset.license.trim()
        ? rawAsset.license.trim()
        : 'CC';
    return {
      ok: true,
      useFallback: false,
      thumbUrl: safeThumb,
      fileUrl: safeFile,
      searchPageUrl,
      artist,
      license
    };
  }

  function resolveImagePreviewState(rawUrl, options = {}) {
    const caption =
      typeof options?.caption === 'string' && options.caption.trim()
        ? options.caption.trim()
        : 'Generated illustration';
    if (typeof rawUrl !== 'string' || !rawUrl.trim()) {
      return {
        valid: false,
        src: null,
        canOpenLightbox: false,
        isDataUri: false,
        reason: 'empty',
        caption
      };
    }
    const trimmed = rawUrl.trim();
    if (!isSafeGeneratedImageUrl(trimmed, { allowSafeSvgDiagram: Boolean(options?.allowSafeSvgDiagram) })) {
      return {
        valid: false,
        src: null,
        canOpenLightbox: false,
        isDataUri: false,
        reason: 'unsafe-url',
        caption
      };
    }
    return {
      valid: true,
      src: trimmed,
      canOpenLightbox: true,
      isDataUri: /^data:/i.test(trimmed),
      reason: 'ok',
      caption
    };
  }

  function openSafeExternalWindow(winObj, rawUrl, options = {}) {
    const safeUrl = safeExternalUrl(rawUrl, options);
    if (!safeUrl) {
      return { opened: false, url: null, popup: null, reason: 'invalid-url' };
    }
    if (!winObj || typeof winObj.open !== 'function') {
      return { opened: false, url: safeUrl, popup: null, reason: 'no-opener' };
    }
    const popup = winObj.open(safeUrl, '_blank', 'noopener,noreferrer');
    if (popup && typeof popup === 'object') {
      try {
        popup.opener = null;
      } catch (_) {}
    }
    return { opened: true, url: safeUrl, popup: popup || null, reason: 'ok' };
  }

  function collectWindowMediaSnapshots() {
    if (typeof activeWindows === 'undefined' || !activeWindows) return [];
    const list = [];
    for (const win of activeWindows.values()) {
      if (!win) continue;
      list.push({
        id: String(win.videoId || ''),
        hasActiveTts: Boolean(win.ttsState !== 'idle' || win.ttsAudioEl || win.ttsUtterance || win._ttsAbortCtrl),
        hasActivePodcast: hasActiveWindowPodcastMedia({
          podcastStatus: win.podcastStatus,
          podcastAudioEl: win.podcastAudioEl,
          podcastUtterance: win.podcastUtterance,
          podcastFallbackTimer: win.podcastFallbackTimer,
          _podcastPlaybackAbortCtrl: win._podcastPlaybackAbortCtrl,
          audioWaitersCount: win._podcastAudioWaiters ? win._podcastAudioWaiters.size : 0,
          podcastAudioPrefetch: win.podcastAudioPrefetch
        })
      });
    }
    return list;
  }

  function enforceExclusiveWindowMediaStart(exceptWin, kind = 'tts', options = {}) {
    if (typeof activeWindows === 'undefined' || !activeWindows) return;
    const starterId = exceptWin ? String(exceptWin.videoId || '') : '';
    const plan = resolveExclusiveMediaStopTargets({
      starterId,
      kind,
      windows: collectWindowMediaSnapshots()
    });
    const stopOpts = { skipGlobalSpeechCancel: Boolean(options?.skipGlobalSpeechCancel) };

    if (exceptWin) {
      if (kind === 'tts' && plan.stopSelfPodcast) {
        try {
          exceptWin.stopPodcastPlayback(stopOpts);
        } catch (_) {}
      }
      if (kind === 'podcast' && plan.stopSelfTts) {
        try {
          exceptWin.stopTts(stopOpts);
        } catch (_) {}
      }
    }

    for (const id of plan.stopOtherTtsIds) {
      const win = activeWindows.get(id);
      if (win && win !== exceptWin) {
        try {
          win.stopTts({ skipGlobalSpeechCancel: true });
        } catch (_) {}
      }
    }
    for (const id of plan.stopOtherPodcastIds) {
      const win = activeWindows.get(id);
      if (win && win !== exceptWin) {
        try {
          win.stopPodcastPlayback({ skipGlobalSpeechCancel: true });
        } catch (_) {}
      }
    }
  }

  function stopOtherWindowsTts(exceptWin) {
    if (typeof activeWindows === 'undefined' || !activeWindows) return;
    for (const win of activeWindows.values()) {
      if (!win || win === exceptWin) continue;
      if (win.ttsState !== 'idle' || win.ttsAudioEl || win.ttsUtterance || win._ttsAbortCtrl) {
        try {
          win.stopTts({ skipGlobalSpeechCancel: true });
        } catch (_) {}
      }
    }
  }

  function stopOtherWindowsPodcasts(exceptWin) {
    if (typeof activeWindows === 'undefined' || !activeWindows) return;
    for (const win of activeWindows.values()) {
      if (!win || win === exceptWin) continue;
      if (
        hasActiveWindowPodcastMedia({
          podcastStatus: win.podcastStatus,
          podcastAudioEl: win.podcastAudioEl,
          podcastUtterance: win.podcastUtterance,
          podcastFallbackTimer: win.podcastFallbackTimer,
          _podcastPlaybackAbortCtrl: win._podcastPlaybackAbortCtrl,
          audioWaitersCount: win._podcastAudioWaiters ? win._podcastAudioWaiters.size : 0,
          podcastAudioPrefetch: win.podcastAudioPrefetch
        })
      ) {
        try {
          win.stopPodcastPlayback({ skipGlobalSpeechCancel: true });
        } catch (_) {}
      }
    }
  }

