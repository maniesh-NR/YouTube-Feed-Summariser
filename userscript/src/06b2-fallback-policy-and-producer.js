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

