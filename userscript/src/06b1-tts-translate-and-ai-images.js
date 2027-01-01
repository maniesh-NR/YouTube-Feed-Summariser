  // --- AI STUDIO NEURAL TTS PIPELINE ---
  const ttsAudioCache = createBoundedMap(30);

  function resolveAiVoiceSpec(voiceChoice, fallbackStyle = 'Natural, clear and engaging narrator') {
    const raw = String(voiceChoice || '').trim();
    if (raw.startsWith('design:')) {
      const id = raw.slice(7);
      const profiles = getCustomVoiceProfiles();
      const prof = profiles.find((p) => p.id === id) || profiles[0];
      if (prof) {
        const styleParts = [prof.style, prof.accent ? `Accent: ${prof.accent}.` : '', prof.emotion ? `Delivery/Emotion: ${prof.emotion}.` : '']
          .filter(Boolean)
          .join(' ')
          .trim();
        return {
          prebuiltVoice: prof.prebuiltVoice || 'Kore',
          stylePrompt: styleParts || fallbackStyle,
          profileId: prof.id,
          displayName: prof.name
        };
      }
    }
    const cleanPrebuilt = raw.startsWith('ai:') ? raw.slice(3) : raw || 'Kore';
    return {
      prebuiltVoice: cleanPrebuilt || 'Kore',
      stylePrompt: fallbackStyle,
      profileId: '',
      displayName: cleanPrebuilt || 'Kore'
    };
  }

  async function requestTtsFromModelLadder(cleanText, voiceSpec, keyObj, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
    const key = keyObj?.key;
    if (!key) throw new Error('No API key configured for AI Studio TTS');

    const preferredTts = getSelectedTtsModel();
    const baseCandidates = [preferredTts, ...(CONFIG.ttsModels || FREE_TTS_MODELS)].filter(
      (m, idx, arr) => m && arr.indexOf(m) === idx
    );
    const coord = await coordinateWithDecisionModel('tts', baseCandidates, keyObj, {
      voice: voiceSpec.prebuiltVoice,
      hasCustomStyle: Boolean(voiceSpec.profileId)
    }, { signal });
    if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
    const orderedModels = coord.orderedCandidates?.length ? coord.orderedCandidates : baseCandidates;

    let lastErr = null;
    for (const ttsModel of orderedModels) {
      if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
      let res = null;
      try {
        const bodyWithMeta = buildTtsRequestBody(ttsModel, cleanText, {
          voiceName: voiceSpec.prebuiltVoice,
          stylePrompt: voiceSpec.stylePrompt,
          includeSpeechMetadata: true
        });
        res = await callGeminiRaw(ttsModel, key, bodyWithMeta, 60000, { signal });
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) throw err;
        lastErr = err;
        // Preview/2.5 TTS models reject speechMetadata on parts -> retry same model without metadata
        if (err?.status === 400 || /speechmetadata|unknown name|invalid/i.test(String(err?.message || ''))) {
          try {
            const plainBody = buildTtsRequestBody(ttsModel, cleanText, {
              voiceName: voiceSpec.prebuiltVoice,
              stylePrompt: voiceSpec.stylePrompt,
              includeSpeechMetadata: false
            });
            res = await callGeminiRaw(ttsModel, key, plainBody, 60000, { signal });
          } catch (retryErr) {
            if (signal?.aborted || isAbortError(retryErr)) throw retryErr;
            lastErr = retryErr;
          }
        }
      }

      if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
      if (res) {
        const extracted = extractAudioPartFromGeminiResponse(res);
        const audioB64 = extracted?.data || extracted?.base64 || '';
        if (audioB64) {
          return ensurePlayableWavBase64(audioB64, extracted.mimeType || 'audio/wav');
        }
        lastErr = new Error(`Model ${ttsModel} returned no audio part`);
      }
    }

    throw lastErr || new Error('All AI Studio TTS models failed');
  }

  async function translateTextWithGemini(
    rawText,
    targetLang,
    { keyObj = null, isTranscript = false, explicitModel = '', signal = null } = {}
  ) {
    if (signal?.aborted) throw createAbortError('Translation cancelled');
    const cleanSource = String(rawText || '').trim();
    if (!cleanSource) throw new Error('Nothing to translate');
    const resolvedLang = String(targetLang || getTranslateTargetLang() || 'Spanish').trim() || 'Spanish';
    const keyItem = keyObj || getStoredKeys()[0];
    if (!keyItem?.key) throw new Error('No API key configured for translation');

    const preferredTranslate = explicitModel || getTranslateModel() || CONFIG.translateModel;
    const basePool = [
      preferredTranslate,
      ...(CONFIG.translateModels || FREE_TRANSLATE_MODELS),
      ...(CONFIG.textModels || FREE_TEXT_MODELS)
    ].filter((m, idx, arr) => m && !m.includes('Ask') && arr.indexOf(m) === idx);

    const coord = await coordinateWithDecisionModel(
      'translate',
      basePool,
      keyItem,
      {
        targetLang: resolvedLang,
        isTranscript: Boolean(isTranscript),
        sourceLength: cleanSource.length
      },
      { signal }
    );
    const orderedModels = coord.orderedCandidates?.length ? coord.orderedCandidates : basePool;

    const prompt = isTranscript
      ? buildTranslatedTranscriptPrompt(cleanSource, resolvedLang)
      : buildTranslatePrompt(cleanSource, resolvedLang);

    let lastErr = null;
    for (const model of orderedModels) {
      if (signal?.aborted) throw createAbortError('Translation cancelled');
      try {
        const res = await callGeminiRaw(
          model,
          keyItem.key,
          { contents: [{ role: 'user', parts: [{ text: prompt }] }] },
          90000,
          { signal }
        );
        const parts = res.candidates?.[0]?.content?.parts || [];
        const translatedOut = (extractGeminiNonThoughtText(parts) || parts.map((p) => p?.text || '').join('')).trim();
        if (translatedOut) {
          return { text: translatedOut, model, lang: resolvedLang };
        }
        lastErr = new Error(`Translation model ${model} returned empty text`);
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Translation cancelled');
        }
        lastErr = err;
        if (err?.shouldCooldownModel !== false && (err?.status === 404 || err?.status === 503 || err?.kind === 'QUOTA_EXHAUSTED')) {
          recordModelCooldown(model, err);
        }
      }
    }

    throw lastErr || new Error('Translation failed across free translate models');
  }

  async function generateAiSpeech(cleanText, voiceName, keyObj, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
    const key = keyObj?.key;
    if (!key) throw new Error('No API key configured for AI Studio TTS');

    const voiceSpec = resolveAiVoiceSpec(voiceName, 'Natural, clear and engaging narrator');
    const selectedTts = getSelectedTtsModel();
    const cacheKey = `${selectedTts}:${voiceSpec.profileId || voiceSpec.prebuiltVoice}:${cleanText.slice(0, 300)}`;
    if (ttsAudioCache.has(cacheKey)) {
      return ttsAudioCache.get(cacheKey);
    }

    const clippedText = String(cleanText || '').slice(0, 6000);
    const playable = await requestTtsFromModelLadder(clippedText, voiceSpec, keyObj, { signal });
    if (signal?.aborted) throw createAbortError('AI Studio TTS aborted');
    const dataUrl = `data:${playable.mimeType || 'audio/wav'};base64,${playable.base64}`;
    ttsAudioCache.set(cacheKey, dataUrl);
    return dataUrl;
  }

  const podcastTurnAudioInFlight = new Map();

  async function generatePodcastTurnAudio(turn, hosts, keyObj, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Podcast audio aborted');
    }
    const key = keyObj?.key;
    if (!key) throw new Error('No API key configured for Podcast Audio');
    const hostNames = Array.isArray(hosts) ? hosts.map((h) => h.name) : [];
    const noSelfNameText = sanitizeSpokenTurnText(turn?.text || '', hostNames);
    const cleanText = cleanTextForSpeech(noSelfNameText, { skipSilence: false });
    if (!cleanText) throw new Error('Empty podcast turn text');
    const hostMeta = Array.isArray(hosts) ? hosts.find((h) => h.name === turn?.speaker) : null;
    const rawVoice = turn?.voiceName || hostMeta?.voiceName || 'Kore';
    const voiceSpec = resolveAiVoiceSpec(rawVoice, hostMeta?.style || 'Engaging conversational podcast host');
    const cacheKey = `pod2:${getSelectedTtsModel()}:${voiceSpec.profileId || voiceSpec.prebuiltVoice}:${cleanText.slice(0, 260)}`;
    if (ttsAudioCache.has(cacheKey)) {
      return ttsAudioCache.get(cacheKey);
    }

    if (podcastTurnAudioInFlight.has(cacheKey)) {
      const existing = podcastTurnAudioInFlight.get(cacheKey);
      existing.waiters += 1;
      try {
        return await raceWithAbort(existing.promise, signal, 'Podcast audio aborted');
      } finally {
        existing.waiters = Math.max(0, existing.waiters - 1);
        if (signal?.aborted && existing.waiters === 0) {
          try { existing.controller?.abort?.(); } catch (_) {}
          if (podcastTurnAudioInFlight.get(cacheKey) === existing) {
            podcastTurnAudioInFlight.delete(cacheKey);
          }
        }
      }
    }

    const internalController = typeof AbortController === 'function' ? new AbortController() : null;
    const entry = {
      waiters: 1,
      controller: internalController,
      promise: null
    };

    // Single-speaker prebuiltVoiceConfig: pass ONLY the spoken line without any "Speaker: " prefix
    // so Gemini TTS never speaks the host's own name aloud at the start of the turn.
    const task = (async () => {
      try {
        if (internalController?.signal?.aborted) {
          throw createAbortError('Podcast audio aborted');
        }
        const playable = await requestTtsFromModelLadder(
          cleanText.slice(0, 4500),
          voiceSpec,
          keyObj,
          { signal: internalController?.signal || null }
        );
        if (internalController?.signal?.aborted) {
          throw createAbortError('Podcast audio aborted');
        }
        const dataUrl = `data:${playable.mimeType || 'audio/wav'};base64,${playable.base64}`;
        ttsAudioCache.set(cacheKey, dataUrl);
        return dataUrl;
      } finally {
        if (podcastTurnAudioInFlight.get(cacheKey) === entry) {
          podcastTurnAudioInFlight.delete(cacheKey);
        }
      }
    })();

    entry.promise = task;
    podcastTurnAudioInFlight.set(cacheKey, entry);
    task.catch(() => {});

    try {
      return await raceWithAbort(task, signal, 'Podcast audio aborted');
    } finally {
      entry.waiters = Math.max(0, entry.waiters - 1);
      if (signal?.aborted && entry.waiters === 0) {
        try { internalController?.abort?.(); } catch (_) {}
        if (podcastTurnAudioInFlight.get(cacheKey) === entry) {
          podcastTurnAudioInFlight.delete(cacheKey);
        }
      }
    }
  }
