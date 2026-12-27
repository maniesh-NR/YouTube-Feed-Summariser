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

  // --- RETRY & FALLBACK POLICY ENGINE (§9) ---
  function getNextModelDown(currentModel, availableKeysModels = []) {
    const ladder = CONFIG.fallbackLadder;
    const isAsk = String(currentModel || '').toLowerCase().includes('ask');
    let startIdx = 0;
    if (!isAsk) {
      let idx = ladder.indexOf(currentModel);
      if (idx === -1) {
        // Find first non-pro
        idx = ladder.findIndex((m) => !m.includes('pro'));
        if (idx === -1) idx = 0;
      }
      startIdx = idx + 1;
    }
    for (let i = startIdx; i < ladder.length; i++) {
      const candidate = ladder[i];
      if (
        availableKeysModels.length === 0 ||
        availableKeysModels.includes(candidate) ||
        availableKeysModels.includes(candidate + '-preview')
      ) {
        return candidate;
      }
    }
    return null;
  }

  async function runPolicy(win, job, makeSpec, { retries = 0, fallback = false, startModel = '' } = {}) {
    const signal = job?.abortController?.signal || null;
    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Summary job cancelled');
    }

    const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
    if (!keyObj) {
      const err = new Error('No API key configured');
      err.code = 'NO_KEY';
      throw err;
    }

    const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Summary job cancelled');
    }
    let curModel = startModel || win.modelId || CONFIG.defaultModel;
    const triedModels = new Set();
    const notes = [];

    while (curModel && !job.cancelled && !signal?.aborted) {
      triedModels.add(curModel);
      let modelSucceeded = false;
      let lastErr = null;

      for (let attempt = 0; attempt <= retries && !job.cancelled && !signal?.aborted; attempt++) {
        if (attempt > 0) {
          win.phase = `Retrying (${attempt}/${retries})`;
          win.renderStatus();
          const delay = Math.min(60000, lastErr?.retryMs || 2500 * attempt);
          await delayWithAbort(delay, signal, 'Summary retry cancelled');
          if (job?.cancelled || signal?.aborted) {
            throw createAbortError('Summary job cancelled');
          }
        }

        try {
          win.phase = `Trying ${curModel}`;
          win.renderStatus();
          const spec = makeSpec(curModel, keyObj.key);
          const result = await callGeminiWithDrops(curModel, keyObj.key, spec.makeBody, {
            requireTools: spec.requireTools,
            requireFileData: spec.requireFileData,
            signal,
            onDrop: (item, reason) => {
              notes.push(`ℹ ${curModel} skipped: ${item}${reason ? ` (${reason})` : ''}`);
            }
          });
          modelSucceeded = true;
          return { res: result.res, model: curModel, notes };
        } catch (err) {
          if (job?.cancelled || signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Summary job cancelled');
          }
          lastErr = err;
          if (err.code === 'NO_KEY' || (err.message && err.message.toLowerCase().includes('api key'))) {
            throw err;
          }
          if (err.kind === 'VIDEO_LIMIT' && win.source === 'video' && win.opts?.txFallback) {
            err.notes = notes;
            throw err;
          }
          if (err.status === 404 || err.status === 403 || (err.retryMs && err.retryMs > 60000)) {
            break; // not retryable on this model
          }
        }
      }

      if (job?.cancelled || signal?.aborted) {
        throw createAbortError('Summary job cancelled');
      }

      if (lastErr) {
        const firstLine = (lastErr.message || 'unknown error').split('\n')[0];
        notes.push(`⚠ ${curModel} failed: ${firstLine}`);
      }

      if (fallback) {
        const next = getNextModelDown(curModel, available);
        if (next && !triedModels.has(next)) {
          curModel = next;
          continue;
        }
      }

      if (lastErr) {
        lastErr.notes = notes;
        throw lastErr;
      }
      break;
    }

    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Summary job cancelled');
    }

    throw new Error('All models exhausted');
  }

  // --- CORE PRODUCER FUNCTION (§7) ---
  async function produce(win, job) {
    const signal = job?.abortController?.signal || null;
    const isJobStale = () => Boolean(job?.cancelled || signal?.aborted || win.closed || win.currentJob !== job);
    if (isJobStale()) return;

    win.status = 'loading';
    win.busy = true;
    win.errMsg = '';
    win.errCode = '';
    win.notes = Array.isArray(win.notes) ? win.notes.slice() : [];
    win.owner = TAB_ID;
    win.jobId = job.id;
    win.hb = Date.now();
    win.commit(false);

    try {
      let askFallbackUsed = false;

      // Ask provider
      if (win.modelId.includes('Ask')) {
        win.source = 'video';
        win.phase = 'Running YouTube Ask…';
        win.renderStatus();
        try {
          const res = await runYouTubeAsk(win.videoId, win.buildSummaryPrompt(), {
            isSummary: true,
            signal,
            onPhase: (p) => {
              if (isJobStale()) return;
              win.phase = p;
              win.renderStatus();
            }
          });
          if (isJobStale()) return;

          win.text = res.text;
          if (res.note) win.notes.push(res.note);

          // Independent Visual Coordinator Pass:
          // Coordinate video frames/screenshots, search diagrams, and AI illustrations
          const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
          if ((win.opts.img || win.opts.gen) && keyObj?.key) {
            try {
              win.phase = 'Coordinating video frames & diagrams…';
              win.renderStatus();
              const coordRes = await coordinateVisualsForSummary(win, win.text, keyObj, job);
              if (isJobStale()) return;
              if (coordRes?.text) {
                win.text = coordRes.text;
                if (coordRes.note) win.notes.push(coordRes.note);
              }
            } catch (coordErr) {
              if (isJobStale() || isAbortError(coordErr)) return;
              debugWarn('[YTAIS] Visual coordination failed:', coordErr);
              win.notes.push(`ℹ Visual coordination skipped: ${coordErr.message || 'model unavailable'}`);
            }

            // If AI images are enabled and GEN markers were placed, generate illustrations
            if (win.opts.gen && /\[\[GEN\s+/i.test(win.text)) {
              try {
                if (isJobStale()) return;
                win.phase = 'Generating illustrations (Nano Banana)…';
                win.renderStatus();
                const aiRes = await generateAiImages(win, win.text, keyObj, { signal });
                if (isJobStale()) return;
                win.text = aiRes.summaryText;
                win.images = aiRes.images;
              } catch (imgErr) {
                if (isJobStale() || isAbortError(imgErr)) return;
                debugWarn('[YTAIS] Image generation failed:', imgErr);
                win.notes.push(`ℹ AI image generation skipped: ${imgErr?.message || 'image pipeline unavailable'}`);
              }
            }
          } else if ((win.opts.img || win.opts.gen) && !keyObj?.key) {
            win.notes.push('ℹ Visuals & diagrams for YouTube Ask are coordinated by an independent Gemini model. Add an API key (⚙ in toolbar) to enable video frames and illustrations.');
          }

          if (isJobStale()) return;
          if (win.opts.img && win.mode === 'summary') {
            win.text = ensureFallbackVisualMarkers(win.text, 3);
          }

          if (isJobStale()) return;
          win.onDone(job);
          return;
        } catch (askErr) {
          if (isJobStale() || isAbortError(askErr)) return;

          const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
          if (!keyObj || !keyObj.key) {
            throw askErr;
          }

          const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
          if (isJobStale()) return;
          const nextModel = getNextModelDown(win.modelId, available);
          if (!nextModel) {
            throw askErr;
          }

          const firstLine = (askErr.message || 'YouTube Ask failed').split('\n')[0];
          win.notes.push(`⚠ YouTube Ask failed (${firstLine}). Automatically proceeding with ${nextModel}.`);
          win.modelId = nextModel;
          askFallbackUsed = true;
          win.phase = `YouTube Ask failed — falling back to ${nextModel}…`;
          announceLive(`YouTube Ask failed, switched to ${nextModel}`);
          win.commit(false);
          win.renderAll();
          win.renderStatus();
        }
      }

      if (isJobStale()) return;

      // Transcript source & FEAT-04 Chapter-Aware Long-Video Chunking (>45 min)
      let transcriptText = '';
      let chunkPlan = null;
      const shouldTranslateTranscript =
        win.mode === 'transcript' &&
        (Boolean(win.translatedTranscript) ||
          getTranslatedTranscriptEnabled() ||
          win.modelId === 'gemini-3.5-live-translate-preview');

      if (win.source === 'text' || String(win.modelId || '').toLowerCase().startsWith('gemma-')) {
        try {
          win.phase = 'Fetching YouTube transcript…';
          win.renderStatus();
          transcriptText = await getTranscriptText(win.videoId, win.opts.retries, signal);
          if (isJobStale()) return;

          const descChapters = extractChaptersForVideo(win.videoId);
          chunkPlan = buildLongVideoTranscriptChunks(transcriptText, { chapters: descChapters });
          if (chunkPlan.chapters.length > 0) {
            win.chapters = chunkPlan.chapters;
          }

          if (win.mode === 'transcript' && win.source === 'text') {
            if (shouldTranslateTranscript) {
              const targetLang = win.translateTargetLang || getTranslateTargetLang() || 'Spanish';
              win.phase = `Translating transcript into ${targetLang}…`;
              win.renderStatus();
              const translatedOut = await translateTextWithGemini(transcriptText, targetLang, {
                keyObj: getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0],
                isTranscript: true,
                signal
              });
              if (isJobStale()) return;
              win.text = `## Translated Transcript (${targetLang})\n\n` + translatedOut.text;
              win.translatedLang = targetLang;
              win.notes.push(`Translated transcript into ${targetLang} (${translatedOut.model}).`);
            } else {
              // Transcribe + Transcript mode: Return straight from captions, NO AI CALL!
              win.text = `## Transcript (YouTube captions)\n\n` + transcriptText;
              win.notes.push("Taken straight from YouTube's captions… No AI was involved.");
            }
            if (isJobStale()) return;
            win.onDone(job);
            return;
          }
        } catch (txPreErr) {
          if (isJobStale() || isAbortError(txPreErr)) return;
          if (win.source === 'text') throw txPreErr;
        }
      }

      if (isJobStale()) return;

      // Coordinator negotiation (gemini-decision-1 -> automatic revert to ladder if unavailable)
      const primaryKeyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
      if (primaryKeyObj?.key && win.opts.fallback && isDecisionCoordinatorAvailable()) {
        const taskType = win.mode === 'transcript' ? 'transcribe' : 'summary';
        const coordPool =
          win.mode === 'transcript'
            ? [win.modelId, ...CONFIG.transcribeModels, ...CONFIG.fallbackLadder]
            : [win.modelId, ...CONFIG.fallbackLadder];
        const dedupedPool = coordPool.filter((m, idx, arr) => m && !m.includes('Ask') && arr.indexOf(m) === idx);
        const coordRes = await coordinateWithDecisionModel(
          taskType,
          dedupedPool,
          primaryKeyObj,
          {
            mode: win.mode,
            source: win.source,
            transcriptMode: win.getTranscriptMode()
          },
          { signal }
        );
        if (isJobStale()) return;
        if (coordRes.revertedToLadder) {
          const revertMsg = 'ℹ gemini-decision-1 unavailable for this session — using deterministic model ladder.';
          if (!win.notes.includes(revertMsg)) win.notes.push(revertMsg);
        }
      }

      // Gemini Pipeline (with Map-Reduce chapter chunking when >45 min transcript)
      let answerText = '';
      let usedModel = win.modelId;
      let combinedNotes = [];
      let groundingCandidate = null;

      if (win.source === 'text' && win.mode === 'summary' && chunkPlan?.isLongVideoChunked && chunkPlan.chunks.length > 1) {
        const persona = win.getSummaryPersona();
        const txMode = win.getTranscriptMode();
        const chunkSummaries = [];
        win.notes.push(`Long video detected (>45 min): chapter-aware synthesis across ${chunkPlan.chunks.length} segments.`);

        for (let ci = 0; ci < chunkPlan.chunks.length && !isJobStale(); ci++) {
          const ch = chunkPlan.chunks[ci];
          win.phase = `Summarizing chapter ${ci + 1}/${chunkPlan.chunks.length}: ${ch.title}…`;
          win.renderStatus();
          const mapRes = await runPolicy(
            win,
            job,
            (activeModel) => ({
              requireTools: false,
              makeBody: ({ dropThink }) => {
                const isGemma = String(activeModel || '').toLowerCase().startsWith('gemma-');
                const sysInstr = win.getSystemInstruction();
                const mapPrompt = buildChunkMapPrompt(win.title, ch, chunkPlan.chunks.length, persona);
                const body = {
                  contents: [{ role: 'user', parts: [{ text: isGemma && sysInstr ? `${sysInstr}\n\n${mapPrompt}` : mapPrompt }] }]
                };
                if (!isGemma && sysInstr) {
                  body.systemInstruction = { parts: [{ text: sysInstr }] };
                }
                if (!isGemma && !dropThink && win.opts.think) {
                  body.generationConfig = { thinkingConfig: { thinkingLevel: win.opts.think } };
                }
                return body;
              }
            }),
            {
              retries: 0,
              fallback: win.opts.fallback || askFallbackUsed,
              startModel: usedModel
            }
          );
          if (isJobStale()) return;
          if (mapRes.notes) combinedNotes.push(...mapRes.notes);
          usedModel = mapRes.model;
          const mapText = mapRes.res.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
          chunkSummaries.push({ title: ch.title, tsStr: ch.tsStr, summary: mapText.trim() });
        }

        if (isJobStale()) return;
        win.phase = 'Synthesizing final chapter-aware summary…';
        win.renderStatus();
        const reducePrompt = buildChunkReducePrompt(win.title, chunkSummaries, persona, txMode, win.opts.img);
        const reduceRes = await runPolicy(
          win,
          job,
          (activeModel) => ({
            requireTools: false,
            makeBody: ({ dropThink, dropTools }) => {
              const isGemma = String(activeModel || '').toLowerCase().startsWith('gemma-');
              const sysInstr = win.getSystemInstruction();
              const body = {
                contents: [{ role: 'user', parts: [{ text: isGemma && sysInstr ? `${sysInstr}\n\n${reducePrompt}` : reducePrompt }] }]
              };
              if (!isGemma && sysInstr) {
                body.systemInstruction = { parts: [{ text: sysInstr }] };
              }
              if (!isGemma && !dropThink && win.opts.think) {
                body.generationConfig = { thinkingConfig: { thinkingLevel: win.opts.think } };
              }
              if (!isGemma && !dropTools && win.opts.gsearch) {
                body.tools = [{ google_search: {} }];
              }
              return body;
            }
          }),
          {
            retries: 0,
            fallback: win.opts.fallback || askFallbackUsed,
            startModel: usedModel
          }
        );
        if (isJobStale()) return;
        groundingCandidate = reduceRes.res.candidates?.[0];
        answerText = groundingCandidate?.content?.parts?.map((p) => p.text || '').join('') || '';
        if (reduceRes.notes) combinedNotes.push(...reduceRes.notes);
        usedModel = reduceRes.model;
      } else {
        const makeSpec = (model, key) => {
          return {
            requireTools: false,
            requireFileData: win.source === 'video' && !transcriptText && Boolean(win.opts?.txFallback),
            makeBody: ({ dropMediaRes, dropThink, dropTools, dropFileData }) => {
              const isGemma = String(model || '').toLowerCase().startsWith('gemma-');
              const basePrompt =
                win.mode === 'transcript'
                  ? (shouldTranslateTranscript
                      ? buildTranslatedTranscriptPrompt(transcriptText || win.title, win.translateTargetLang || getTranslateTargetLang())
                      : win.buildTranscriptPrompt())
                  : win.buildSummaryPrompt();
              const sysInstr = win.mode !== 'transcript' ? win.getSystemInstruction() : '';
              const prompt = isGemma && sysInstr ? `${sysInstr}\n\n${basePrompt}` : basePrompt;
              const parts = [];

              if (win.source === 'video' && !dropFileData && !isGemma) {
                parts.push({ file_data: { file_uri: `https://www.youtube.com/watch?v=${win.videoId}` } });
                parts.push({ text: prompt });
              } else if (transcriptText) {
                parts.push({ text: prompt + '\n\nTRANSCRIPT:\n' + transcriptText });
              } else {
                parts.push({ text: prompt });
              }

              const body = { contents: [{ role: 'user', parts }] };
              if (win.mode !== 'transcript' && !isGemma && sysInstr) {
                body.systemInstruction = { parts: [{ text: sysInstr }] };
              }
              const genConfig = {};

              if (win.source === 'video' && !dropMediaRes && !dropFileData && !isGemma) {
                const res = win.opts.mres || (CONFIG.lowMediaResolution ? 'MEDIA_RESOLUTION_LOW' : '');
                if (res) genConfig.mediaResolution = res;
              }

              if (!dropThink && win.opts.think && !isGemma) {
                genConfig.thinkingConfig = { thinkingLevel: win.opts.think };
              }

              if (Object.keys(genConfig).length > 0) {
                body.generationConfig = genConfig;
              }

              if (!dropTools && win.mode !== 'transcript' && !isGemma) {
                const tools = [];
                if (win.opts.gsearch) tools.push({ google_search: {} });
                if (win.opts.gmaps) tools.push({ google_maps: {} });
                if (win.opts.code) tools.push({ code_execution: {} });
                if (tools.length > 0) body.tools = tools;
              }

              return body;
            }
          };
        };

        const effectiveStartModel =
          win.mode === 'transcript' && win.source === 'video'
            ? (CONFIG.transcribeModels.includes(win.modelId) ? win.modelId : getTranscribeModel())
            : win.modelId;

        let policyRes;
        try {
          policyRes = await runPolicy(win, job, makeSpec, {
            retries: win.mode === 'transcript' ? win.opts.retries : 0,
            fallback: win.opts.fallback || askFallbackUsed,
            startModel: effectiveStartModel
          });
        } catch (err) {
          if (isJobStale() || isAbortError(err)) return;
          // Video limit quota fallback
          if (
            win.source === 'video' &&
            win.opts.txFallback &&
            (err.code === 'QUOTA' || err.kind === 'VIDEO_LIMIT') &&
            /video|hour|youtube/i.test(err.message + ' ' + (err.violations || []).join(' '))
          ) {
            win.source = 'text';
            win.notes.push('The video-input limit was reached, so the transcript was used instead.');
            if (isJobStale()) return;
            return produce(win, job);
          }
          throw err;
        }

        if (isJobStale()) return;

        groundingCandidate = policyRes.res.candidates?.[0];
        answerText = groundingCandidate?.content?.parts?.map((p) => p.text || '').join('') || '';
        if (policyRes.notes) combinedNotes.push(...policyRes.notes);
        usedModel = policyRes.model;
      }

      if (isJobStale()) return;

      if (!answerText.trim()) {
        throw new Error('Returned no answer — video may be private, age-restricted, live, or too long');
      }

      win.text = answerText;
      if (combinedNotes.length > 0) win.notes.push(...combinedNotes);
      if (win.mode === 'transcript' && shouldTranslateTranscript && !win.text.startsWith('## Translated Transcript')) {
        const targetLang = win.translateTargetLang || getTranslateTargetLang() || 'Spanish';
        win.phase = `Translating transcript into ${targetLang}…`;
        win.renderStatus();
        try {
          const translatedTx = await translateTextWithGemini(win.text, targetLang, {
            keyObj: primaryKeyObj,
            isTranscript: true,
            signal
          });
          if (isJobStale()) return;
          win.text = translatedTx.text;
          win.translatedLang = targetLang;
          win.notes.push(`Translated transcript into ${targetLang} (${translatedTx.model}).`);
        } catch (txErr) {
          if (isJobStale() || isAbortError(txErr)) return;
          debugWarn('[YTAIS] Transcript translation skipped:', txErr);
          win.notes.push(`ℹ Transcript translation skipped: ${txErr?.message || 'translation failed'}`);
        }
      }
      win.modelId = usedModel;
      const candidate = groundingCandidate;

      // Dedupe web sources
      win.sources = [];
      if (candidate?.groundingMetadata?.groundingChunks) {
        for (const c of candidate.groundingMetadata.groundingChunks) {
          if (c.web?.uri) {
            win.sources.push({ uri: c.web.uri, title: c.web.title || c.web.uri });
          }
        }
      }

      // Handle Visual Coordinator & Fallback Markers when Images & Diagrams is enabled
      if (win.opts.img && win.mode === 'summary' && !/\[\[(?:FRAME|IMG|IMAGE|GEN)\s+[^\]]+\]\]/i.test(win.text)) {
        const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
        if (keyObj?.key) {
          try {
            win.phase = 'Adding video frames & diagrams…';
            win.renderStatus();
            const coordRes = await coordinateVisualsForSummary(win, win.text, keyObj, job);
            if (isJobStale()) return;
            if (coordRes?.text) {
              win.text = coordRes.text;
            }
          } catch (coordErr) {
            if (isJobStale() || isAbortError(coordErr)) return;
            debugWarn('[YTAIS] Visual coordinator skipped:', coordErr);
            win.notes.push(`ℹ Visual coordination skipped: ${coordErr?.message || 'model unavailable'}`);
          }
        }
        win.text = ensureFallbackVisualMarkers(win.text, 3);
      }

      // Handle AI Images (optional enhancement — must NEVER discard an already-generated summary)
      if (win.opts.gen && win.mode === 'summary') {
        if (isJobStale()) return;
        win.phase = 'Generating illustrations (Nano Banana)…';
        win.renderStatus();
        const keyObj = getStoredKeys().find((k) => k.id === win.keyId) || getStoredKeys()[0];
        try {
          const aiRes = await generateAiImages(win, win.text, keyObj, { signal });
          if (isJobStale()) return;
          win.text = aiRes.summaryText;
          win.images = aiRes.images;
        } catch (imgErr) {
          if (isJobStale() || isAbortError(imgErr)) return;
          debugWarn('[YTAIS] Optional AI image generation failed:', imgErr);
          win.notes.push(`ℹ AI image generation skipped: ${imgErr?.message || 'image pipeline unavailable'}`);
        }
      }

      if (isJobStale()) return;
      win.onDone(job);
    } catch (err) {
      if (isJobStale() || isAbortError(err)) return;
      win.status = 'error';
      win.busy = false;
      win.errMsg = err.message || 'Unknown error occurred';
      win.errCode = err.code || 'UNKNOWN';
      if (err.notes) win.notes.push(...err.notes);
      win.commit(false);
      win.renderAll();
    }
  }
