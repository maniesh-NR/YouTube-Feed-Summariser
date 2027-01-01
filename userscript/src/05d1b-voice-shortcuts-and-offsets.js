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
