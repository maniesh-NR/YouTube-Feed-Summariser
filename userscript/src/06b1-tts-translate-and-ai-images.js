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

  // --- AI IMAGES GENERATION PIPELINE (§10) ---
  async function generateAiImages(win, summaryText, keyObj, options = {}) {
    const signal = options?.signal || null;
    if (signal?.aborted) throw createAbortError('Image generation cancelled');
    const key = keyObj?.key;
    if (!key) return { summaryText, images: {} };

    // Extract [[GEN prompt | caption]]
    const genRegex = /\[\[GEN\s+([^|\]]+)(?:\s*\|\s*([^\]]*))?\]\]/gi;
    const prompts = [];
    let match;
    while ((match = genRegex.exec(summaryText)) !== null && prompts.length < CONFIG.maxGenImages) {
      prompts.push({
        full: match[0],
        prompt: match[1].trim(),
        caption: match[2] ? match[2].trim() : match[1].trim()
      });
    }

    if (!prompts.length) return { summaryText, images: {} };

    // Determine free image model (Nano Banana 2 Lite)
    let chosenModel = win.opts.imgModel;
    if (!chosenModel || !CONFIG.imageModels.includes(chosenModel)) {
      chosenModel = CONFIG.imageModels[0] || 'gemini-3.1-flash-lite-image';
    }

    const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
    if (signal?.aborted) throw createAbortError('Image generation cancelled');
    const modelsToTry = [chosenModel];
    if (win.opts.fallback) {
      const idx = CONFIG.imageModels.indexOf(chosenModel);
      if (idx !== -1) {
        for (let i = idx + 1; i < CONFIG.imageModels.length; i++) {
          modelsToTry.push(CONFIG.imageModels[i]);
        }
      }
    }

    const validModels = modelsToTry.filter(
      (m) => available.length === 0 || available.includes(m) || available.includes(m + '-preview')
    );
    if (!validModels.length) validModels.push(chosenModel);

    const images = {};
    const placedImages = [];

    for (let i = 0; i < prompts.length; i++) {
      if (signal?.aborted) throw createAbortError('Image generation cancelled');
      const p = prompts[i];
      const imgKey = 'i' + (i + 1);
      const enhancedPrompt = `Create a clean, clear, accurate illustration. ${p.prompt}`;
      let imageData = null;
      let usedModel = '';

      for (const model of validModels) {
        if (signal?.aborted) throw createAbortError('Image generation cancelled');
        try {
          const body = {
            contents: [{ role: 'user', parts: [{ text: enhancedPrompt }] }],
            generationConfig: {
              responseModalities: win.opts.imgOut === 'image' ? ['IMAGE'] : ['TEXT', 'IMAGE']
            }
          };
          if (win.opts.imgAspect) {
            body.generationConfig.imageConfig = { aspectRatio: win.opts.imgAspect };
          }
          if (win.opts.imgSearch) {
            body.tools = [{ google_search: { searchTypes: { webSearch: {}, imageSearch: {} } } }];
          }

          const res = await callGeminiRaw(model, key, body, 60000, { signal });
          if (signal?.aborted) throw createAbortError('Image generation cancelled');
          const parts = res.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            if (part.inlineData || part.inline_data) {
              const inline = part.inlineData || part.inline_data;
              imageData = `data:${inline.mimeType || inline.mime_type || 'image/jpeg'};base64,${inline.data}`;
              usedModel = model;
              break;
            }
          }
          if (imageData) break;
        } catch (genErr) {
          if (signal?.aborted || isAbortError(genErr)) {
            throw isAbortError(genErr) ? genErr : createAbortError('Image generation cancelled');
          }
          // Fallback to Interactions API
          try {
            const intBody = {
              input: [{ type: 'text', text: enhancedPrompt }],
              response_format: { type: 'image', mime_type: 'image/jpeg' }
            };
            const intRes = await callInteractionsRaw(model, key, intBody, 60000, { signal });
            if (signal?.aborted) throw createAbortError('Image generation cancelled');
            if (intRes?.output) {
              for (const out of intRes.output) {
                if (out.type === 'image' && out.data) {
                  imageData = `data:${out.mime_type || 'image/jpeg'};base64,${out.data}`;
                  usedModel = model;
                  break;
                }
              }
            }
            if (imageData) break;
          } catch (intErr) {
            if (signal?.aborted || isAbortError(intErr)) {
              throw isAbortError(intErr) ? intErr : createAbortError('Image generation cancelled');
            }
          }
        }
      }

      if (imageData) {
        images[imgKey] = { url: imageData, model: usedModel, prompt: p.caption };
        placedImages.push({ index: i + 1, caption: p.caption, dataUrl: imageData });
      }
    }

    if (!placedImages.length) {
      // Strip [[GEN ...]] markers
      const cleaned = summaryText.replace(genRegex, '');
      return { summaryText: cleaned, images: {} };
    }

    if (signal?.aborted) throw createAbortError('Image generation cancelled');

    // Call Gemini to get placements
    let newSummary = summaryText;
    try {
      const placementPrompt = `You are placing AI-generated illustrations into a summary.
Summary:
"""
${summaryText.replace(genRegex, '')}
"""

Images created:
${placedImages.map((img) => `Image ${img.index}: ${img.caption}`).join('\n')}

Return JSON with exact placement instructions:
{"placements":[{"image":1,"after":"<25-80 verbatim characters from the summary where this image belongs>","caption":"..."}]}`;

      const placeRes = await callGeminiRaw(
        win.modelId || CONFIG.defaultModel,
        key,
        {
          contents: [{ role: 'user', parts: [{ text: placementPrompt }] }],
          generationConfig: { responseMimeType: 'application/json' }
        },
        30000,
        { signal }
      );
      if (signal?.aborted) throw createAbortError('Image generation cancelled');

      const placeJsonText = placeRes.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
      const parsed = JSON.parse(placeJsonText);
      let workSummary = summaryText.replace(genRegex, '');

      if (parsed.placements && Array.isArray(parsed.placements)) {
        for (const pl of parsed.placements) {
          const afterSnippet = (pl.after || '').trim();
          const marker = `\n\n[[IMAGE ${pl.image} | ${pl.caption || ''}]]\n\n`;
          if (afterSnippet && workSummary.includes(afterSnippet)) {
            const idx = workSummary.indexOf(afterSnippet) + afterSnippet.length;
            workSummary = workSummary.slice(0, idx) + marker + workSummary.slice(idx);
          } else {
            workSummary += marker;
          }
        }
        newSummary = workSummary;
      }
    } catch (placeErr) {
      if (signal?.aborted || isAbortError(placeErr)) {
        throw isAbortError(placeErr) ? placeErr : createAbortError('Image generation cancelled');
      }
      // Fallback: append at end
      let cleaned = summaryText.replace(genRegex, '');
      for (const img of placedImages) {
        cleaned += `\n\n[[IMAGE ${img.index} | ${img.caption}]]\n\n`;
      }
      newSummary = cleaned;
    }

    return { summaryText: newSummary, images };
  }
