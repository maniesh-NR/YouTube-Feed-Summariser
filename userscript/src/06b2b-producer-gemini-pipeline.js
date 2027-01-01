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
