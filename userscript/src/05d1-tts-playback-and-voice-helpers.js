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

