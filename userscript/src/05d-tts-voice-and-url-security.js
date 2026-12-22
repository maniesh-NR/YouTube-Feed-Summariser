  function normalizeVoiceInputEngine(val) {
    const s = String(val || '').trim().toLowerCase();
    if (s === 'gemini' || s === 'transcribe') return 'gemini';
    return 'browser';
  }

  function validateSentencePlaybackInput(sentences, startIndex) {
    if (!Array.isArray(sentences) || sentences.length === 0) {
      return { valid: false, startIndex: 0, remainingText: '' };
    }
    if (typeof startIndex !== 'number' || !Number.isFinite(startIndex)) {
      return { valid: false, startIndex: 0, remainingText: '' };
    }
    const idx = Math.floor(startIndex);
    if (idx < 0 || idx >= sentences.length) {
      return { valid: false, startIndex: 0, remainingText: '' };
    }
    const remainingText = sentences
      .slice(idx)
      .map((s) => (typeof s === 'string' ? s.trim() : ''))
      .filter(Boolean)
      .join(' ')
      .trim();
    if (!remainingText) {
      return { valid: false, startIndex: idx, remainingText: '' };
    }
    return { valid: true, startIndex: idx, remainingText };
  }

  function isTtsPlaybackSessionCurrent(options) {
    if (!options || options.closed) return false;
    if (typeof options.sessionId !== 'number' || options.sessionId !== options.activeSessionId) {
      return false;
    }
    if (options.utterance !== undefined && options.utterance !== options.activeUtterance) {
      return false;
    }
    if (options.audioEl !== undefined && options.audioEl !== options.activeAudioEl) {
      return false;
    }
    return true;
  }

  function classifySpeechSynthesisError(errOrEvent) {
    const raw =
      typeof errOrEvent === 'string'
        ? errOrEvent
        : String(errOrEvent?.error || errOrEvent?.message || '');
    const code = raw.trim().toLowerCase();
    if (code === 'canceled' || code === 'cancelled' || code === 'interrupted') {
      return { code: code === 'cancelled' ? 'canceled' : code, isCancellation: true, message: '' };
    }
    if (code === 'not-allowed') {
      return {
        code: 'not-allowed',
        isCancellation: false,
        message: 'Speech playback was blocked by browser autoplay policy. Click Listen to retry.'
      };
    }
    if (code === 'audio-busy' || code === 'audio-hardware') {
      return {
        code,
        isCancellation: false,
        message: 'Browser speech audio output is busy or unavailable.'
      };
    }
    if (code === 'synthesis-unavailable' || code === 'synthesis-failed') {
      return {
        code,
        isCancellation: false,
        message: 'Browser speech synthesis is unavailable right now.'
      };
    }
    if (code === 'language-unavailable' || code === 'voice-unavailable') {
      return {
        code,
        isCancellation: false,
        message: 'Selected browser speech voice or language is unavailable.'
      };
    }
    if (code === 'network') {
      return {
        code: 'network',
        isCancellation: false,
        message: 'Browser speech synthesis failed due to a network error.'
      };
    }
    return {
      code: code || 'unknown',
      isCancellation: false,
      message: 'Browser speech playback failed.'
    };
  }

  function resolveVoiceInputCapability(options = {}) {
    const engine = normalizeVoiceInputEngine(options?.engine);
    if (engine === 'gemini') {
      return {
        available: false,
        engine,
        reason: 'gemini_not_implemented',
        message:
          'Gemini audio transcription is not yet implemented. Switch Voice Question Input Engine to Browser Web Speech Recognition in Settings.',
        buttonTitle: 'Voice input unavailable — Gemini audio transcription is not yet implemented'
      };
    }
    if (!options?.hasSpeechRecognition) {
      return {
        available: false,
        engine,
        reason: 'speech_recognition_unsupported',
        message: 'Voice input is unavailable because this browser does not support Web Speech Recognition.',
        buttonTitle: 'Voice input unavailable — browser speech recognition is not supported'
      };
    }
    return {
      available: true,
      engine,
      reason: 'browser_ready',
      message: '',
      buttonTitle: 'Voice input (Browser Web Speech Recognition)'
    };
  }

  function classifyVoiceRecognitionError(errOrCode) {
    const raw =
      typeof errOrCode === 'string'
        ? errOrCode
        : String(errOrCode?.error || errOrCode?.name || errOrCode?.message || '');
    const norm = raw.trim().toLowerCase();
    if (norm === 'not-allowed' || norm === 'service-not-allowed' || norm === 'notallowederror' || norm.includes('permission')) {
      return {
        code: 'permission_denied',
        isCancellation: false,
        message: 'Microphone permission was denied. Allow microphone access in browser settings and try again.'
      };
    }
    if (norm === 'audio-capture' || norm === 'notfounderror' || norm.includes('microphone')) {
      return {
        code: 'audio_capture',
        isCancellation: false,
        message: 'Microphone unavailable or audio capture failed.'
      };
    }
    if (norm === 'no-speech') {
      return {
        code: 'no_speech',
        isCancellation: false,
        message: 'No speech detected. Please speak closer to the microphone and try again.'
      };
    }
    if (norm === 'network') {
      return {
        code: 'network',
        isCancellation: false,
        message: 'Browser speech recognition failed due to a network error.'
      };
    }
    if (norm === 'aborted') {
      return {
        code: 'aborted',
        isCancellation: true,
        message: 'Voice recognition stopped.'
      };
    }
    return {
      code: 'error',
      isCancellation: false,
      message: 'Voice recognition failed. Please type your question or try again.'
    };
  }

  function getSpeechRecognitionConstructor() {
    if (typeof window === 'undefined') return null;
    return window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  function resolveExclusiveMediaStopTargets(options) {
    const starterId = String(options?.starterId || '');
    const kind = options?.kind === 'podcast' ? 'podcast' : 'tts';
    const windows = Array.isArray(options?.windows) ? options.windows : [];
    let selfSnapshot = null;
    const stopOtherTtsIds = [];
    const stopOtherPodcastIds = [];
    const seenOtherTts = new Set();
    const seenOtherPodcast = new Set();

    for (const w of windows) {
      if (!w || !w.id) continue;
      const wid = String(w.id);
      if (wid === starterId) {
        selfSnapshot = w;
        continue;
      }
      if (w.hasActiveTts && !seenOtherTts.has(wid)) {
        seenOtherTts.add(wid);
        stopOtherTtsIds.push(wid);
      }
      if (w.hasActivePodcast && !seenOtherPodcast.has(wid)) {
        seenOtherPodcast.add(wid);
        stopOtherPodcastIds.push(wid);
      }
    }

    const stopSelfTts = kind === 'podcast' && (selfSnapshot ? Boolean(selfSnapshot.hasActiveTts) : true);
    const stopSelfPodcast = kind === 'tts' && (selfSnapshot ? Boolean(selfSnapshot.hasActivePodcast) : true);

    return {
      stopSelfTts,
      stopSelfPodcast,
      stopOtherTtsIds,
      stopOtherPodcastIds
    };
  }

  function splitTextIntoTtsSentences(text) {
    const clean = String(text || '').trim();
    if (!clean) return [];
    const matches = clean.match(/[^.!?\n]+[.!?\n]*/g);
    if (!matches || matches.length === 0) return [clean];
    const sentences = matches.map((s) => s.trim()).filter(Boolean);
    return sentences.length > 0 ? sentences : [clean];
  }

  function computeSteppedTtsSentenceIndex(options) {
    const count =
      typeof options?.sentenceCount === 'number' && Number.isFinite(options.sentenceCount)
        ? Math.floor(options.sentenceCount)
        : 0;
    if (count <= 0) {
      return { valid: false, targetIndex: 0 };
    }
    const cur =
      typeof options?.currentIndex === 'number' && Number.isFinite(options.currentIndex)
        ? Math.floor(options.currentIndex)
        : 0;
    const delta =
      typeof options?.delta === 'number' && Number.isFinite(options.delta)
        ? Math.trunc(options.delta)
        : 0;
    const boundedCur = Math.max(0, Math.min(count - 1, cur));
    const targetIndex = Math.max(0, Math.min(count - 1, boundedCur + delta));
    return { valid: true, targetIndex };
  }

  function recalculateTtsProgressOnRateChange(options) {
    const clampRate = (v) => {
      const n = typeof v === 'number' ? v : parseFloat(String(v ?? ''));
      if (!Number.isFinite(n)) return 1.0;
      return Math.max(0.5, Math.min(2.0, n));
    };
    const previousRate = clampRate(options?.previousRate);
    const nextRate = clampRate(options?.nextRate);
    const totalChars =
      typeof options?.totalChars === 'number' && Number.isFinite(options.totalChars) && options.totalChars > 0
        ? options.totalChars
        : 1;
    const baseElapsed =
      typeof options?.elapsedBeforePauseMs === 'number' &&
      Number.isFinite(options.elapsedBeforePauseMs) &&
      options.elapsedBeforePauseMs > 0
        ? options.elapsedBeforePauseMs
        : 0;
    const nowMs =
      typeof options?.nowMs === 'number' && Number.isFinite(options.nowMs) ? options.nowMs : Date.now();
    const isPlaying = Boolean(options?.isPlaying);
    const segStart =
      typeof options?.segmentStartedAt === 'number' &&
      Number.isFinite(options.segmentStartedAt) &&
      options.segmentStartedAt > 0
        ? options.segmentStartedAt
        : 0;

    const prevEstMs = Math.max(1000, (totalChars / 14) * (1000 / previousRate));
    const activeElapsed = isPlaying && segStart > 0 ? Math.max(0, nowMs - segStart) : 0;
    const progressFraction = Math.min(1, Math.max(0, (baseElapsed + activeElapsed) / prevEstMs));
    const nextEstMs = Math.max(1000, (totalChars / 14) * (1000 / nextRate));

    return {
      previousRate,
      nextRate,
      progressFraction,
      estMs: nextEstMs,
      elapsedBeforePauseMs: progressFraction * nextEstMs,
      segmentStartedAt: isPlaying ? nowMs : 0
    };
  }

  function resolveVoiceResultLifecycle(options = {}) {
    const transcript = String(options?.transcript || '').trim();
    return {
      transcript,
      hasTranscript: transcript.length > 0,
      shouldFinalizeListening: options?.continuous !== true
    };
  }

  function resolveTtsSpeechErrorDisplay(options = {}) {
    const cls = classifySpeechSynthesisError(options?.errorOrEvent);
    const isCurrent = Boolean(options?.isCurrentSession);
    const shouldSurface = isCurrent && !cls.isCancellation && Boolean(cls.message);
    return {
      shouldSurface,
      code: cls.code,
      isCancellation: cls.isCancellation,
      message: cls.message,
      toastMessage: shouldSurface ? `⚠ ${cls.message}` : ''
    };
  }

  function isPodcastPrefetchEntryInFlight(entry) {
    if (!entry || typeof entry !== 'object') return false;
    if (typeof entry.waiters === 'number' && entry.waiters > 0) return true;
    if (typeof entry.inFlight === 'boolean') return entry.inFlight;
    if (entry.settled === true) return false;
    return Boolean(entry.controller);
  }

  function hasInFlightPodcastPrefetch(prefetch) {
    if (!prefetch) return false;
    const values =
      typeof prefetch.values === 'function'
        ? Array.from(prefetch.values())
        : Array.isArray(prefetch)
          ? prefetch
          : [];
    return values.some((entry) => isPodcastPrefetchEntryInFlight(entry));
  }

  function hasActiveWindowPodcastMedia(state) {
    if (!state || typeof state !== 'object') return false;
    const status = String(state.podcastStatus || 'idle');
    if (status !== 'idle') return true;
    if (
      state.podcastAudioEl ||
      state.podcastUtterance ||
      state.podcastFallbackTimer ||
      state._podcastPlaybackAbortCtrl
    ) {
      return true;
    }
    if (typeof state.audioWaitersCount === 'number' && state.audioWaitersCount > 0) {
      return true;
    }
    return hasInFlightPodcastPrefetch(state.podcastAudioPrefetch);
  }

  function shouldPausePodcastForVoiceInput(podcastStatus) {
    return podcastStatus === 'playing';
  }

  function resolveWindowKeyboardShortcut(options = {}) {
    if (
      options?.hasOpenDialog ||
      options?.isEditable ||
      options?.isWindowHandleFocused ||
      options?.ctrlKey ||
      options?.metaKey ||
      options?.altKey
    ) {
      return { target: 'none', preventDefault: false };
    }

    const mode = String(options?.mode || 'summary').toLowerCase();
    const key = String(options?.key || '');
    const code = String(options?.code || '');
    const lowerKey = key.toLowerCase();

    if (mode === 'podcast') {
      if (!options?.hasPodcastEpisode) {
        return { target: 'none', preventDefault: false };
      }
      if (code === 'Space' || key === ' ' || lowerKey === 'k') {
        return { target: 'podcast', action: 'toggle', preventDefault: true };
      }
      if (key === 'ArrowLeft' || lowerKey === 'j') {
        return { target: 'podcast', action: 'step_turn', delta: -1, preventDefault: true };
      }
      if (key === 'ArrowRight' || lowerKey === 'l') {
        return { target: 'podcast', action: 'step_turn', delta: 1, preventDefault: true };
      }
      return { target: 'none', preventDefault: false };
    }

    if (code === 'Space' || key === ' ' || lowerKey === 'k') {
      return { target: 'tts', action: 'toggle', preventDefault: true };
    }
    if (key === 'ArrowLeft' || lowerKey === 'j') {
      return { target: 'tts', action: 'rewind', seconds: lowerKey === 'j' ? 10 : 5, preventDefault: true };
    }
    if (key === 'ArrowRight' || lowerKey === 'l') {
      return { target: 'tts', action: 'skip', seconds: lowerKey === 'l' ? 10 : 5, preventDefault: true };
    }
    if (key === 'ArrowUp') {
      return { target: 'tts', action: 'volume_up', delta: 0.1, preventDefault: true };
    }
    if (key === 'ArrowDown') {
      return { target: 'tts', action: 'volume_down', delta: -0.1, preventDefault: true };
    }
    if (key === '[' || key === ']') {
      return { target: 'tts', action: 'rate_step', delta: key === ']' ? 1 : -1, preventDefault: true };
    }
    if (key === '{' || key === '}') {
      return { target: 'tts', action: 'pitch_step', delta: key === '}' ? 0.05 : -0.05, preventDefault: true };
    }
    if (lowerKey === 'm') {
      return { target: 'tts', action: 'mute', preventDefault: true };
    }
    return { target: 'none', preventDefault: false };
  }

  function resolveActiveTtsSourceText(options = {}) {
    const translated = typeof options?.translatedText === 'string' ? options.translatedText : '';
    const original = typeof options?.text === 'string' ? options.text : '';
    return options?.translationActive && translated ? translated : original;
  }

  function computeTtsSentenceOffsets(fullBase, sentences) {
    const base = String(fullBase || '');
    const list = Array.isArray(sentences) ? sentences : [];
    const offsets = [];
    let cursor = 0;
    for (const item of list) {
      const s = String(item || '');
      const idx = s ? base.indexOf(s, cursor) : -1;
      if (idx >= 0) {
        offsets.push(idx);
        cursor = idx + s.length;
      } else {
        offsets.push(cursor);
        cursor += s.length;
      }
    }
    return offsets;
  }

  function findSentenceIndexForCharOffset(offsets, absChar) {
    const list = Array.isArray(offsets) ? offsets : [];
    if (list.length === 0) return 0;
    const target = typeof absChar === 'number' && Number.isFinite(absChar) ? absChar : 0;
    let found = 0;
    for (let i = 0; i < list.length; i++) {
      const off = typeof list[i] === 'number' && Number.isFinite(list[i]) ? list[i] : 0;
      if (off <= target) found = i;
      else break;
    }
    return found;
  }

  function computeTranslatedTranscriptTtsProgress(options = {}) {
    const opts = options || {};
    const mode = String(opts.mode || '').toLowerCase();
    const translationActive = Boolean(opts.translationActive);
    const translatedStr = typeof opts.translatedText === 'string' ? opts.translatedText : '';
    const targetLanguage = typeof opts.targetLanguage === 'string' ? opts.targetLanguage.trim() : '';
    const rawStatus = String(opts.ttsStatus || 'idle').toLowerCase();
    const isPlaying = rawStatus === 'playing';
    const isPaused = rawStatus === 'paused';
    const isLoading = rawStatus === 'loading';

    const empty = {
      visible: false,
      isPlaying,
      isPaused,
      isLoading,
      currentSegment: 0,
      totalSegments: 0,
      percent: 0,
      activeTimestamp: '',
      targetLanguage,
      ariaLabel: 'Translated transcript TTS progress',
      summaryText: ''
    };

    if (mode !== 'transcript' || !translationActive) {
      return empty;
    }

    let cues = Array.isArray(opts.cues) && opts.cues.length > 0 ? opts.cues : [];
    if (cues.length === 0 && translatedStr.trim()) {
      const parsed = parseTranscriptCues(translatedStr, {
        skipSilence: opts.skipSilence !== false
      });
      cues = parsed.cues;
    }

    const totalSegments = cues.length;
    if (totalSegments === 0) {
      return empty;
    }

    let currentSegment = 0;
    let activeTimestamp = typeof opts.activeTimestamp === 'string' ? opts.activeTimestamp.trim() : '';

    if (isPlaying || isPaused) {
      let matchedIdx = -1;
      if (typeof opts.activeLineIndex === 'number' && Number.isFinite(opts.activeLineIndex)) {
        matchedIdx = cues.findIndex((c) => c.lineIndex === opts.activeLineIndex);
      }
      if (matchedIdx < 0 && activeTimestamp) {
        matchedIdx = cues.findIndex((c) => c.tsStr === activeTimestamp);
      }
      if (matchedIdx >= 0) {
        currentSegment = matchedIdx + 1;
        if (!activeTimestamp && cues[matchedIdx].tsStr) {
          activeTimestamp = cues[matchedIdx].tsStr;
        }
      } else {
        currentSegment = 1;
        if (!activeTimestamp && cues[0]?.tsStr) {
          activeTimestamp = cues[0].tsStr;
        }
      }
    } else if (isLoading) {
      currentSegment = 0;
      activeTimestamp = cues[0]?.tsStr || activeTimestamp;
    }

    const percent =
      totalSegments > 0 && currentSegment > 0
        ? Math.max(0, Math.min(100, Math.round((currentSegment / totalSegments) * 100)))
        : 0;

    const langPrefix = targetLanguage ? `${targetLanguage} · ` : '';
    const tsSuffix = activeTimestamp && (isPlaying || isPaused) ? ` · ${activeTimestamp}` : '';
    const stateLabel = isLoading
      ? 'Preparing TTS'
      : isPaused
      ? 'Paused TTS'
      : isPlaying
      ? 'Playing TTS'
      : 'Translated TTS';
    const summaryText = isLoading
      ? `${langPrefix}Generating ${totalSegments} segs`
      : `${langPrefix}${currentSegment}/${totalSegments}${tsSuffix}`;
    const ariaLabel = `${stateLabel}${targetLanguage ? ` (${targetLanguage})` : ''}: segment ${currentSegment} of ${totalSegments} (${percent}%)`;

    return {
      visible: true,
      isPlaying,
      isPaused,
      isLoading,
      currentSegment,
      totalSegments,
      percent,
      activeTimestamp,
      targetLanguage,
      ariaLabel,
      summaryText
    };
  }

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

  function getVoiceInputEngine() {
    return normalizeVoiceInputEngine(GM_getValue('voice_input_engine', 'browser'));
  }

  function setVoiceInputEngine(engine) {
    const norm = normalizeVoiceInputEngine(engine);
    safeGmSet('voice_input_engine', norm, { retryWithEviction: false });
    if (typeof activeWindows !== 'undefined' && activeWindows) {
      for (const win of activeWindows.values()) {
        if (!win || win.closed) continue;
        if (norm === 'gemini') {
          try { win.stopVoiceRecognition?.(); } catch (_) {}
          try { win.stopPodcastVoiceRecognition?.(); } catch (_) {}
        }
        try { win.syncVoiceInputControls?.(); } catch (_) {}
      }
    }
    return norm;
  }

  function getFollowAlongLock() {
    return GM_getValue('yt_follow_along', true) !== false;
  }

  function setFollowAlongLock(val) {
    const enabled = Boolean(val);
    safeGmSet('yt_follow_along', enabled, { retryWithEviction: false });
    for (const win of getOpenWindows()) {
      win.followAlong = enabled;
      if (win.transcriptFollowBtn) {
        win.transcriptFollowBtn.classList.toggle('active', enabled);
        win.transcriptFollowBtn.setAttribute('aria-pressed', enabled ? 'true' : 'false');
      }
    }
    return enabled;
  }

  function getContinueAudioOnMinimize() {
    return normalizeContinueAudioOnMinimize(GM_getValue('continue_audio_on_minimize', true));
  }

  function setContinueAudioOnMinimize(val) {
    const enabled = normalizeContinueAudioOnMinimize(val);
    safeGmSet('continue_audio_on_minimize', enabled, { retryWithEviction: false });
    if (!enabled && typeof activeWindows !== 'undefined' && activeWindows) {
      for (const win of activeWindows.values()) {
        if (win && !win.closed && !win.isOpen) {
          if (win.ttsState && win.ttsState !== 'idle') win.stopTts();
          if (win.podcastStatus && win.podcastStatus !== 'idle') win.stopPodcastPlayback();
        }
      }
    }
    if (shadowRoot) {
      shadowRoot.querySelectorAll('.yt-continue-audio-minimize-checkbox').forEach((cb) => {
        cb.checked = enabled;
      });
    }
    return enabled;
  }

  function clearAltTitlesCache() {
    const all = safeGmList();
    let cleared = 0;
    for (const k of all) {
      if (k.startsWith('alt_title:')) {
        if (safeGmDelete(k)) cleared++;
      }
    }
    safeGmSet('alt_title_index', {}, { retryWithEviction: false });
    altTitlesMemoryCache.clear();
    aiMadeMemoryCache.clear();
    for (const card of document.querySelectorAll('[data-ytais-processed="true"]')) {
      delete card._aiTitle;
    }
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    return cleared;
  }

  function resetAllSettings() {
    saveGlobalOpts({ ...DEFAULT_OPTS });
    setAutoStart(false);
    setLastModel(CONFIG.defaultModel);
    setLastSource('video');
    setAppThemeMode('dark');
    setUiAccentColor('');
    resetFormattingPrefs();
    setLastReadabilityTheme(CONFIG.defaultReadabilityTheme || 'system');
    setLastSyncYouTubeTheme(true);
    setAltTitleMode('on');
    safeGmSet('channel_title_rules', {}, { retryWithEviction: false });
    setDefaultSummaryPersona('executive');
    setDefaultPodcastHostCount(CONFIG.podcastDefaultHostCount || 2);
    setPodcastDefaultRate(1.0);
    setPodcastSynthesisMode('gemini_tts');
    setContinueAudioOnMinimize(true);
    safeGmDelete('podcast_default_hosts');
    setVoiceInputEngine('browser');
    setTranscribeModel(CONFIG.transcribeModel);
    setTranslatedTranscriptEnabled(false);
    setTranslateTargetLang('Spanish');
    setTranslateModel(CONFIG.translateModel);
    setSelectedTtsModel(CONFIG.ttsModel);
    safeGmDelete('custom_voice_profiles');
    setLiveFollowUpModel(CONFIG.liveModel);
    setDecisionCoordinatorEnabled(true);
    resetDecisionCoordinatorSession();
    setFollowAlongLock(true);
    setLastTtsVoice(CONFIG.defaultTtsVoice || 'ai:Kore');
    setLastTtsRate(1.0);
    setLastTtsPitch(CONFIG.defaultTtsPitch || 1.0);
    setLastTtsVolume(1.0);
    setShowHistoryBottomTab(true);
    setHistoryPageScope('all_pages');
    setHistoryTabVisibility('always');
    setOutputLanguage('English');
    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    updateDockHistoryTab();
  }

  function buildUserscriptSettingsSnapshot() {
    const opts = getGlobalOpts();
    return {
      appThemeMode: getAppThemeMode(),
      uiAccentColor: getUiAccentColor(),
      uiFormatting: getUiFormattingPrefs(),
      genFormatting: getGeneratedTextPrefs(),
      defaultReadabilityTheme: getLastReadabilityTheme(),
      syncYouTubeTheme: getLastSyncYouTubeTheme(),
      defaultSummaryModel: getLastModel(),
      defaultSummarySource: getLastSource(),
      summaryPersona: getDefaultSummaryPersona(),
      outputLanguage: getOutputLanguage(),
      autoStartSummary: getAutoStart(),
      decisionCoordinatorEnabled: getDecisionCoordinatorEnabled(),
      translateModel: getTranslateModel(),
      translateTargetLang: getTranslateTargetLang(),
      liveFollowUpModel: getLiveFollowUpModel(),
      summaryDefaults: {
        transcriptMode: opts.transcriptMode === 'deep' ? 'deep' : 'fast',
        fc: opts.fc !== false,
        autoFactCheck: opts.autoFactCheck !== false,
        src: opts.src !== false,
        img: opts.img !== false,
        gen: Boolean(opts.gen),
        gsearch: Boolean(opts.gsearch),
        gmaps: Boolean(opts.gmaps),
        code: Boolean(opts.code),
        fallback: opts.fallback !== false,
        txFallback: opts.txFallback !== false,
        think: opts.think || '',
        mres: opts.mres || '',
        retries: typeof opts.retries === 'number' ? opts.retries : 2,
        factModel: opts.factModel || '',
        imgModel: opts.imgModel || FREE_IMAGE_MODELS[0],
        imgAspect: opts.imgAspect || ''
      },
      altTitleMode: getAltTitleMode(),
      channelTitleRules: getChannelTitleRules(),
      defaultPodcastHostCount: getDefaultPodcastHostCount(),
      defaultPodcastHosts: getDefaultPodcastHostsConfig(),
      podcastSynthesisMode: getPodcastSynthesisMode(),
      defaultPodcastRate: getPodcastDefaultRate(),
      continueAudioOnMinimize: getContinueAudioOnMinimize(),
      followAlong: getFollowAlongLock(),
      defaultSkipSilence: opts.skipSilence !== false,
      voiceInputEngine: getVoiceInputEngine(),
      transcribeModel: getTranscribeModel(),
      translatedTranscriptEnabled: getTranslatedTranscriptEnabled(),
      selectedTtsModel: getSelectedTtsModel(),
      defaultTtsVoice: getLastTtsVoice(),
      defaultTtsRate: getLastTtsRate(),
      defaultTtsPitch: getLastTtsPitch(),
      defaultTtsVolume: getLastTtsVolume(),
      customVoiceProfiles: getCustomVoiceProfiles(),
      showHistoryBottomTab: getShowHistoryBottomTab(),
      historyPageScope: getHistoryPageScope(),
      historyTabVisibility: getHistoryTabVisibility(),
      customModels: getCustomModels(),
      apiKeys: getStoredKeys(),
      lastKeyId: getLastKeyId()
    };
  }

  function exportUserscriptSettings(options = {}) {
    const includeApiKeys = Boolean(options.includeApiKeys);
    return buildSettingsExportPayload(buildUserscriptSettingsSnapshot(), {
      includeApiKeys,
      appVersion: '2.12.0'
    });
  }

  function importUserscriptSettings(rawInput) {
    const parsed = parseSettingsImportPayload(rawInput);
    if (!parsed.ok) {
      return { ok: false, error: parsed.error };
    }
    const s = parsed.settings;

    if (s.customModels !== undefined) {
      safeGmSet('customModels', s.customModels, { retryWithEviction: false });
    }
    if (s.appThemeMode !== undefined) setAppThemeMode(s.appThemeMode);
    if (s.uiAccentColor !== undefined) setUiAccentColor(s.uiAccentColor);
    if (s.uiFormatting !== undefined) setUiFormattingPrefs(s.uiFormatting);
    if (s.genFormatting !== undefined) setGeneratedTextPrefs(s.genFormatting);
    if (s.defaultReadabilityTheme !== undefined) setLastReadabilityTheme(s.defaultReadabilityTheme);
    if (s.syncYouTubeTheme !== undefined) setLastSyncYouTubeTheme(s.syncYouTubeTheme);

    if (s.defaultSummaryModel !== undefined) setLastModel(s.defaultSummaryModel);
    if (s.defaultSummarySource !== undefined) setLastSource(s.defaultSummarySource);
    if (s.summaryPersona !== undefined) setDefaultSummaryPersona(s.summaryPersona);
    if (s.outputLanguage !== undefined) setOutputLanguage(s.outputLanguage);
    if (s.autoStartSummary !== undefined) setAutoStart(s.autoStartSummary);
    if (s.decisionCoordinatorEnabled !== undefined) {
      setDecisionCoordinatorEnabled(s.decisionCoordinatorEnabled);
      if (s.decisionCoordinatorEnabled) resetDecisionCoordinatorSession();
    }
    if (s.translateModel !== undefined) setTranslateModel(s.translateModel);
    if (s.translateTargetLang !== undefined) setTranslateTargetLang(s.translateTargetLang);
    if (s.liveFollowUpModel !== undefined) setLiveFollowUpModel(s.liveFollowUpModel);

    if (s.summaryDefaults !== undefined || s.defaultSkipSilence !== undefined) {
      const nextOpts = Object.assign({}, getGlobalOpts(), s.summaryDefaults || {});
      if (s.defaultSkipSilence !== undefined) {
        nextOpts.skipSilence = s.defaultSkipSilence;
      }
      saveGlobalOpts(nextOpts);
    }

    if (s.altTitleMode !== undefined) setAltTitleMode(s.altTitleMode);
    if (s.channelTitleRules !== undefined) {
      safeGmSet('channel_title_rules', s.channelTitleRules, { retryWithEviction: false });
    }

    if (s.defaultPodcastHostCount !== undefined) {
      setDefaultPodcastHostCount(s.defaultPodcastHostCount);
    }
    if (s.defaultPodcastHosts !== undefined) {
      setDefaultPodcastHostsConfig(s.defaultPodcastHosts);
    }
    if (s.podcastSynthesisMode !== undefined) setPodcastSynthesisMode(s.podcastSynthesisMode);
    if (s.defaultPodcastRate !== undefined) setPodcastDefaultRate(s.defaultPodcastRate);
    if (s.continueAudioOnMinimize !== undefined) setContinueAudioOnMinimize(s.continueAudioOnMinimize);

    if (s.followAlong !== undefined) setFollowAlongLock(s.followAlong);
    if (s.voiceInputEngine !== undefined) setVoiceInputEngine(s.voiceInputEngine);
    if (s.transcribeModel !== undefined) setTranscribeModel(s.transcribeModel);
    if (s.translatedTranscriptEnabled !== undefined) {
      setTranslatedTranscriptEnabled(s.translatedTranscriptEnabled);
    }
    if (s.selectedTtsModel !== undefined) setSelectedTtsModel(s.selectedTtsModel);
    if (s.defaultTtsVoice !== undefined) setLastTtsVoice(s.defaultTtsVoice);
    if (s.defaultTtsRate !== undefined) setLastTtsRate(s.defaultTtsRate);
    if (s.defaultTtsPitch !== undefined) setLastTtsPitch(s.defaultTtsPitch);
    if (s.defaultTtsVolume !== undefined) setLastTtsVolume(s.defaultTtsVolume);
    if (s.customVoiceProfiles !== undefined) setCustomVoiceProfiles(s.customVoiceProfiles);

    if (s.showHistoryBottomTab !== undefined) setShowHistoryBottomTab(s.showHistoryBottomTab);
    if (s.historyPageScope !== undefined) setHistoryPageScope(s.historyPageScope);
    if (s.historyTabVisibility !== undefined) setHistoryTabVisibility(s.historyTabVisibility);

    let importedKeysCount = 0;
    if (parsed.hasApiKeys) {
      const mergedKeys = mergeImportedApiKeys(getStoredKeys(), parsed.apiKeys);
      saveStoredKeys(mergedKeys);
      if (parsed.lastKeyId && mergedKeys.some((k) => k.id === parsed.lastKeyId)) {
        setLastKeyId(parsed.lastKeyId);
      }
      importedKeysCount = parsed.apiKeys.length;
    }

    if (typeof refreshAllFeedCardTitles === 'function') {
      refreshAllFeedCardTitles();
    }
    updateDockHistoryTab();
    if (typeof applyShadowAppTheme === 'function') {
      applyShadowAppTheme();
    }

    return {
      ok: true,
      importedCount: parsed.appliedKeys.length,
      importedKeysCount
    };
  }
