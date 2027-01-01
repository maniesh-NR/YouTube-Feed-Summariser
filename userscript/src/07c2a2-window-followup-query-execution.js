    async executeFollowUpQuery(qText, historyTurnsOverride = null, { signal = null } = {}) {
      if (signal?.aborted) throw createAbortError('Follow-up query aborted');
      let answerText = '';
      let answerSources = [];
      let modelFellBack = false;
      this.lastFollowUpError = null;
      const selectedFollowModel =
        this.followUpMode === 'live'
          ? (this.liveFollowUpModel || getLiveFollowUpModel() || FREE_LIVE_MODELS[0])
          : ((this.composerModelSelect && this.composerModelSelect.value) ||
              this.followUpModel ||
              this.modelId ||
              CONFIG.defaultModel);
      if (this.followUpMode !== 'live') {
        this.followUpModel = selectedFollowModel;
      }
      let resolvedModel = selectedFollowModel;
      let fellBackFrom = '';

      const historyTurns = Array.isArray(historyTurnsOverride)
        ? historyTurnsOverride
        : normalizeFollowUpTurnsList(this.turns);

      const runGeminiFollowUp = async (modelToTry) => {
        if (signal?.aborted) throw createAbortError('Follow-up query aborted');
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        if (!keyObj) throw new Error('No API key configured for follow-up');

        const activeSummaryContent = (this.translationActive && this.translatedText ? this.translatedText : this.text || '').slice(0, 8000);
        const liveInstruction = FREE_LIVE_MODELS.includes(modelToTry)
          ? (modelToTry === 'gemini-3.8-live-extended-thinking'
              ? 'Use deep step-by-step conversational reasoning in real time.'
              : 'Respond in a natural, conversational real-time dialogue tone.')
          : '';
        const followPrompt = `You are answering a user follow-up question about the YouTube video "${this.title}".
${liveInstruction ? liveInstruction + '\n' : ''}Answer accurately using the video and Google Search if available. Cite timestamps [MM:SS] when relevant.
EXCLUDE entirely: sponsor segments and self-promotion unless the user asks specifically.

${this.mode === 'transcript' ? 'TRANSCRIPT YOU WROTE:' : 'SUMMARY YOU WROTE:'}
"""
${activeSummaryContent}
"""

RECENT CONVERSATION:
${historyTurns.slice(-CONFIG.historyTurns).map((t) => `User: ${t.q}\nAssistant: ${t.a}`).join('\n\n')}

FOLLOW-UP QUESTION:
${qText}`;

        const endpointModel = FREE_LIVE_MODELS.includes(modelToTry) ? modelToTry : modelToTry;
        const result = await callGeminiWithDrops(
          endpointModel,
          keyObj.key,
          ({ dropTools, dropFileData }) => {
            const isGemma = String(endpointModel || '').toLowerCase().startsWith('gemma-');
            const isLiveText = FREE_LIVE_MODELS.includes(endpointModel);
            const parts = [];
            if (this.source === 'video' && !dropFileData && !isGemma && !isLiveText) {
              parts.push({ file_data: { file_uri: `https://www.youtube.com/watch?v=${this.videoId}` } });
            }
            parts.push({ text: followPrompt });

            const body = { contents: [{ role: 'user', parts }] };
            if (!dropTools && !isGemma && !isLiveText) {
              const tools = [];
              if (this.opts.gsearch) tools.push({ google_search: {} });
              if (this.opts.gmaps) tools.push({ google_maps: {} });
              if (tools.length > 0) body.tools = tools;
            }
            return body;
          },
          {
            signal,
            onDrop: (item, reason) => {
              this.notes.push(`ℹ Follow-up on ${modelToTry} skipped ${item}${reason ? ` (${reason})` : ''} cleanly.`);
            }
          }
        );

        const res = result.res;
        const cand = res.candidates?.[0];
        const candParts = cand?.content?.parts || [];
        const textOut = (extractGeminiNonThoughtText(candParts) || candParts.map((p) => p.text || '').join('')).trim();
        const sourcesOut = [];
        if (cand?.groundingMetadata?.groundingChunks) {
          for (const c of cand.groundingMetadata.groundingChunks) {
            if (c.web?.uri) sourcesOut.push({ uri: c.web.uri, title: c.web.title || c.web.uri });
            if (c.maps?.uri) sourcesOut.push({ uri: c.maps.uri, title: c.maps.title || c.maps.uri });
          }
        }
        return { textOut, sourcesOut };
      };

      if (selectedFollowModel.includes('Ask')) {
        const askFollowPrompt = `Earlier you wrote this summary of this video:
"""
${this.text.slice(0, 5000)}
"""
${historyTurns.slice(-3).map((t) => `Q: ${t.q}\nA: ${t.a}`).join('\n')}

Now answer this follow-up question about the video, accurately and concisely: ${qText}`;

        try {
          const res = await runYouTubeAsk(this.videoId, askFollowPrompt, { isSummary: false, signal });
          answerText = res.text;
        } catch (askErr) {
          if (signal?.aborted || isAbortError(askErr)) {
            throw isAbortError(askErr) ? askErr : createAbortError('Follow-up query aborted');
          }
          const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
          if (!keyObj || !keyObj.key) throw askErr;

          const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
          const rawCandidates = buildFollowUpModelCandidates({
            selectedModel: getNextModelDown(selectedFollowModel, available),
            fallbackLadder: CONFIG.fallbackLadder,
            availableModels: available
          });
          const coord = await coordinateWithDecisionModel(
            'followup',
            rawCandidates,
            keyObj,
            {
              fromAskFallback: true,
              turnsCount: historyTurns.length
            },
            { signal }
          );
          const candidates = coord.orderedCandidates?.length ? coord.orderedCandidates : rawCandidates;
          let lastErr = askErr;
          let succeeded = false;

          for (const curModel of candidates) {
            if (signal?.aborted) throw createAbortError('Follow-up query aborted');
            try {
              const gemRes = await runGeminiFollowUp(curModel);
              answerText = gemRes.textOut;
              answerSources = gemRes.sourcesOut;
              const firstLine = (askErr.message || 'YouTube Ask failed').split('\n')[0];
              this.notes.push(`⚠ YouTube Ask failed during follow-up (${firstLine}). Automatically answered with ${curModel}.`);
              if (this.modelId === selectedFollowModel) {
                this.modelId = curModel;
              }
              this.followUpModel = curModel;
              if (this.composerModelSelect) this.composerModelSelect.value = curModel;
              resolvedModel = curModel;
              fellBackFrom = selectedFollowModel;
              modelFellBack = true;
              succeeded = true;
              break;
            } catch (gemErr) {
              if (signal?.aborted || isAbortError(gemErr)) {
                throw isAbortError(gemErr) ? gemErr : createAbortError('Follow-up query aborted');
              }
              lastErr = gemErr;
              if (gemErr?.shouldCooldownModel !== false && (gemErr?.status === 404 || gemErr?.status === 503 || gemErr?.kind === 'QUOTA_EXHAUSTED')) {
                recordModelCooldown(curModel, gemErr);
              }
            }
          }

          if (!succeeded) throw lastErr;
        }
      } else {
        const keyObj = getStoredKeys().find((k) => k.id === this.keyId) || getStoredKeys()[0];
        const available = keyObj?.key ? (await checkModelsForKey(keyObj, false, { signal })) || [] : [];
        let baseCandidates = buildFollowUpModelCandidates({
          selectedModel: selectedFollowModel,
          fallbackLadder: CONFIG.fallbackLadder,
          availableModels: available
        });
        if (!baseCandidates.includes(selectedFollowModel)) {
          baseCandidates = [selectedFollowModel, ...baseCandidates];
        }
        // Keep user-chosen model first, ask gemini-decision-1 to rank backup ladder
        const backupCoord = baseCandidates.length > 1
          ? await coordinateWithDecisionModel(
              'followup',
              baseCandidates.slice(1),
              keyObj,
              {
                selectedModel: selectedFollowModel,
                turnsCount: historyTurns.length
              },
              { signal }
            )
          : { orderedCandidates: [] };
        const candidates = [selectedFollowModel, ...(backupCoord.orderedCandidates?.length ? backupCoord.orderedCandidates : baseCandidates.slice(1))];

        let firstErr = null;
        let lastErr = null;
        let succeeded = false;

        for (const candidateModel of candidates) {
          if (signal?.aborted) throw createAbortError('Follow-up query aborted');
          if (isModelInCooldown(candidateModel) && candidates.some((m) => m !== candidateModel && !isModelInCooldown(m))) {
            if (!firstErr) firstErr = new Error(`Model ${candidateModel} in cooldown`);
            continue;
          }
          try {
            const gemRes = await runGeminiFollowUp(candidateModel);
            answerText = gemRes.textOut;
            answerSources = gemRes.sourcesOut;
            resolvedModel = candidateModel;
            if (candidateModel !== selectedFollowModel) {
              const firstLine = (firstErr?.friendlyMessage || firstErr?.message || 'Model unavailable').split('\n')[0];
              this.notes.push(`⚠ Follow-up model ${selectedFollowModel} unavailable (${firstLine}). Automatically answered with ${candidateModel}.`);
              if (this.modelId === selectedFollowModel) {
                this.modelId = candidateModel;
              }
              this.followUpModel = candidateModel;
              if (this.composerModelSelect) this.composerModelSelect.value = candidateModel;
              fellBackFrom = selectedFollowModel;
              modelFellBack = true;
            }
            succeeded = true;
            break;
          } catch (gemErr) {
            if (signal?.aborted || isAbortError(gemErr)) {
              throw isAbortError(gemErr) ? gemErr : createAbortError('Follow-up query aborted');
            }
            if (!firstErr) firstErr = gemErr;
            lastErr = gemErr;
            if (gemErr?.code === 'NO_KEY' || gemErr?.status === 401 || /api key not valid/i.test(String(gemErr?.message || ''))) {
              throw gemErr;
            }
            // Only cool down for real quota exhaustion / missing / overloaded models — NEVER for rate/tool/video drops!
            if (gemErr?.shouldCooldownModel !== false && (gemErr?.status === 404 || gemErr?.status === 503 || gemErr?.kind === 'QUOTA_EXHAUSTED')) {
              recordModelCooldown(candidateModel, gemErr);
            }
          }
        }

        if (!succeeded) {
          const finalErr = lastErr || new Error('All follow-up models failed');
          this.lastFollowUpError = {
            message: finalErr.friendlyMessage || finalErr.message,
            kind: finalErr.kind || 'UNKNOWN',
            failedModel: selectedFollowModel
          };
          throw finalErr;
        }
      }

      return { answerText, answerSources, modelFellBack, resolvedModel, fellBackFrom };
    }

