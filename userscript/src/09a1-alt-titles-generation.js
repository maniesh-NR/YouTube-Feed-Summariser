  // --- ALTERNATIVE TITLES FOR FEED THUMBNAILS (§16) ---
  function isMusicVideo(cardEl, title = '', channel = '') {
    const t = (title || '').toLowerCase();
    const ch = (channel || '').toLowerCase();

    // Check common music cues and patterns in titles
    const musicPatterns = [
      /official\s*(music\s*)?video/i,
      /official\s*audio/i,
      /official\s*lyric\s*video/i,
      /\(lyric\s*video\)/i,
      /\[official\s*video\]/i,
      /\[mv\]|\(mv\)/i,
      /\[music\s*video\]/i,
      /\b(ft\.|feat\.)\b/i,
      /\bvevo\b/i,
      /\b(remix|acoustic\s*version|live\s*performance)\b/i,
      /\b(full\s*album|soundtrack|ost)\b/i
    ];
    if (musicPatterns.some((p) => p.test(t))) return true;

    // Check channel naming and artist branding
    if (ch.endsWith('- topic') || ch.includes('vevo') || ch.endsWith('records') || ch.endsWith('music')) {
      return true;
    }

    // Check badges or metadata within the YouTube card
    if (cardEl) {
      if (cardEl.closest && cardEl.closest('ytd-rich-shelf-renderer[is-music], ytd-music-carousel-shelf-renderer')) {
        return true;
      }
      const badge = cardEl.querySelector && cardEl.querySelector(
        'ytd-badge-supported-renderer, .badge-style-type-simple, [aria-label*="Official Artist" i], [aria-label*="Music" i]'
      );
      if (badge) {
        const badgeText = (badge.getAttribute('aria-label') || badge.textContent || '').toLowerCase();
        if (badgeText.includes('official artist') || badgeText.includes('music')) return true;
      }
    }
    return false;
  }

  const altTitleInFlight = new Map();
  const altTitleGenSeq = new Map();
  const modelCooldowns = new Map();

  function computeDecorrelatedJitterDelay(prevDelayMs, baseMs = 2000, maxMs = 60000, retryAfterMs = 0) {
    const safeBase = Math.max(250, baseMs);
    const safePrev = Math.max(safeBase, prevDelayMs || safeBase);
    const safeMax = Math.max(safeBase, maxMs);
    const upper = Math.min(safeMax, safePrev * 3);
    const jittered = Math.round(safeBase + Math.random() * Math.max(0, upper - safeBase));
    if (retryAfterMs > 0) {
      return Math.min(safeMax, Math.max(jittered, Math.round(retryAfterMs)));
    }
    return jittered;
  }

  function isModelInCooldown(model) {
    const entry = modelCooldowns.get(model);
    if (!entry) return false;
    if (Date.now() >= entry.until) {
      modelCooldowns.delete(model);
      return false;
    }
    return true;
  }

  function recordModelCooldown(model, err) {
    const prev = modelCooldowns.get(model);
    const delayMs = computeDecorrelatedJitterDelay(prev?.delayMs || 2000, 2000, 60000, err?.retryMs || 0);
    modelCooldowns.set(model, { until: Date.now() + delayMs, delayMs, lastError: err?.message || String(err?.status || '') });
    return delayMs;
  }

  const altTitleLimiter = new AskSemaphore(2);

  function getOrderedKeysForAltTitles() {
    const stored = getStoredKeys();
    const lastId = getLastKeyId();
    if (!lastId) return stored;
    const primary = stored.filter((k) => k && k.id === lastId);
    const rest = stored.filter((k) => k && k.id !== lastId);
    return [...primary, ...rest];
  }

  function getCachedSummaryTextForAltTitle(videoId) {
    if (!videoId) return '';
    const personas = [];
    const activePersona = getDefaultSummaryPersona();
    if (activePersona) personas.push(activePersona);
    if (!personas.includes('executive')) personas.push('executive');
    for (const p of personas) {
      for (const src of ['video', 'text']) {
        const cached = readCache(videoId, 'summary', src, true, p);
        if (cached && typeof cached.text === 'string' && cached.text.trim().length >= 25) {
          return cached.text.trim();
        }
      }
    }
    return '';
  }

  async function generateAlternativeTitle(videoId, originalTitle = '', options = {}) {
    if (!videoId) return null;
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Alternative title generation aborted');
    }
    const cardHint = options && options.cardEl ? options.cardEl : null;
    const bypassCache = Boolean(options && options.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(options && options.variantIndex) || 0));
    if (options && options.isAiGenerated === true) {
      setVideoAiMadeTag(videoId, true, { skipRetroSync: true });
    }
    let isAiGenerated = Boolean(options?.isAiGenerated || isVideoTaggedAiGenerated(videoId, cardHint));

    if (!bypassCache) {
      const cached = getCachedAltTitle(videoId);
      if (cached) {
        return isAiGenerated ? applyAiMadePrefix(cached, true) : cached;
      }
      const existingEntry = altTitleInFlight.get(videoId);
      if (existingEntry && existingEntry.promise) {
        existingEntry.waiters += 1;
        try {
          return await raceWithAbort(
            existingEntry.promise,
            signal,
            'Alternative title generation aborted'
          );
        } finally {
          existingEntry.waiters = Math.max(0, existingEntry.waiters - 1);
          if (signal?.aborted && existingEntry.waiters === 0) {
            try {
              existingEntry.controller?.abort?.();
            } catch (_) {}
            if (altTitleInFlight.get(videoId) === existingEntry) {
              altTitleInFlight.delete(videoId);
            }
          }
        }
      }
    }

    const genSeq = (altTitleGenSeq.get(videoId) || 0) + 1;
    altTitleGenSeq.set(videoId, genSeq);

    const preTx =
      transcriptCache.get(videoId) ||
      (typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId]) ||
      '';
    if (preTx && !transcriptCache.has(videoId)) {
      transcriptCache.set(videoId, preTx);
    }
    const preOrderedKeys = getOrderedKeysForAltTitles().filter((k) => k && k.key);
    const preCachedSummary = getCachedSummaryTextForAltTitle(videoId);
    const hasPreLocalSource = Boolean((preTx && preTx.trim().length >= 15) || preCachedSummary);

    // Pure offline extraction needs zero network calls — never stall behind network semaphore slots
    if (preOrderedKeys.length === 0 && hasPreLocalSource) {
      altTitleFailureReasons.delete(videoId);
      const sourceText = preCachedSummary || preTx;
      const rawExtracted = extractDescriptiveTitleFromTranscript(sourceText, { variantIndex });
      let offlineTitle = sanitizeGeneratedAltTitle(rawExtracted, '', { isAiGenerated });
      const cleanOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
      if (offlineTitle && offlineTitle.length >= 5 && (!cleanOrig || offlineTitle.toLowerCase() !== cleanOrig.toLowerCase())) {
        setCachedAltTitle(videoId, offlineTitle);
        return offlineTitle;
      }
      altTitleFailureReasons.set(
        videoId,
        offlineTitle && cleanOrig && offlineTitle.toLowerCase() === cleanOrig.toLowerCase() ? 'same_as_original' : 'no_key'
      );
      return null;
    }

    const internalController = typeof AbortController === 'function' ? new AbortController() : null;
    const entry = {
      seq: genSeq,
      waiters: 1,
      controller: internalController,
      promise: null
    };

    const task = (async () => {
      let acquiredLimiterSlot = false;
      try {
        await altTitleLimiter.acquire(internalController?.signal || null);
        acquiredLimiterSlot = true;
        if (internalController?.signal?.aborted) {
          throw createAbortError('Alternative title generation aborted');
        }
        if ((altTitleGenSeq.get(videoId) || 0) !== genSeq) {
          return null;
        }
        altTitleFailureReasons.delete(videoId);
        let tx = transcriptCache.get(videoId) || '';
        if (!tx && typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId]) {
          tx = window.__yt_mock_transcripts[videoId];
          transcriptCache.set(videoId, tx);
        }

        const orderedKeys = getOrderedKeysForAltTitles().filter((k) => k && k.key);
        const primaryKeyObj = orderedKeys[0] || null;
        let cachedSummaryText = getCachedSummaryTextForAltTitle(videoId);

        if ((!tx || tx.trim().length < 15) && !cachedSummaryText) {
          try {
            // Never spawn hidden /watch iframes for background feed cards (prevents multi-video autoplay audio)
            tx =
              (await getTranscriptText(videoId, 0, internalController?.signal || null, {
                allowIframeFallback: false
              })) || '';
          } catch (txErr) {
            if (isAbortError(txErr) || internalController?.signal?.aborted) {
              throw isAbortError(txErr) ? txErr : createAbortError('Alternative title generation aborted');
            }
            tx = '';
          }
        }

        if ((altTitleGenSeq.get(videoId) || 0) !== genSeq) {
          return null;
        }

        isAiGenerated = Boolean(isAiGenerated || isVideoTaggedAiGenerated(videoId, cardHint));
        const hasTranscript = Boolean(tx && tx.trim().length >= 15);
        if (!cachedSummaryText) {
          cachedSummaryText = getCachedSummaryTextForAltTitle(videoId);
        }
        const watchMeta = watchMetadataCache.get(videoId) || null;
        if (watchMeta?.isAiGenerated) isAiGenerated = true;
        const hasDescription = Boolean(watchMeta && isMeaningfulDescriptionForTitle(watchMeta.shortDescription));
        const hasUsableOfflineText = Boolean(
          (hasTranscript && extractDescriptiveTitleFromTranscript(tx)) ||
          (cachedSummaryText && extractDescriptiveTitleFromTranscript(cachedSummaryText))
        );

        let reqParts = null;
        let useVideoFileData = false;
        const metaHeaderLines = [
          watchMeta?.author ? `Channel: "${watchMeta.author}"` : '',
          watchMeta?.keywords?.length ? `Topics: ${watchMeta.keywords.slice(0, 8).join(', ')}` : ''
        ]
          .filter(Boolean)
          .join('\n');

        if (hasTranscript && (primaryKeyObj?.key || hasUsableOfflineText)) {
          const cleanTx = stripSponsorAndPromoFromText(tx) || tx;
          const sampledOverviewTx = sampleTranscriptForOverview(cleanTx, 16000);
          const cleanDesc = hasDescription ? (stripSponsorAndPromoFromText(watchMeta.shortDescription) || watchMeta.shortDescription) : '';
          const descSnippet = hasDescription ? `\nVIDEO DESCRIPTION:\n"""\n${cleanDesc.slice(0, 1500)}\n"""` : '';
          const summarySnippet = cachedSummaryText
            ? `\nOVERALL VIDEO SUMMARY CONTEXT:\n"""\n${(stripSponsorAndPromoFromText(cachedSummaryText) || cachedSummaryText).slice(0, 2500)}\n"""`
            : '';
          reqParts = [
            {
              text: `You are a factual, concise descriptive video title generator. Given this YouTube video transcript sampled across the full video${cachedSummaryText ? ', summary context,' : ''}${hasDescription ? ' and description' : ''}, write ONE overarching alternative title summarizing the OVERALL content and main takeaway of the entire video:
1. Synthesize the overarching subject, argument, and conclusion across the full video (Beginning through Conclusion) as a cohesive third-person headline.
2. NEVER copy, quote, or stitch verbatim spoken dialogue excerpts, casual banter, greetings, anecdotes, or first-person chatter from the transcript.
3. Eliminate all clickbait, hyperbole, sensationalism, and curiosity gaps.
4. EXCLUDE all sponsors, paid promotions/collaborations, merch plugs, Patreon/channel memberships, affiliate links, and promo/discount codes.
5. Output ONLY the plain title text (strictly 150 characters or fewer) with no markdown, quotes, labels, or surrounding brackets.

Original Title: "${originalTitle || watchMeta?.title || ''}"
${metaHeaderLines ? metaHeaderLines + '\n' : ''}${summarySnippet ? summarySnippet + '\n' : ''}TRANSCRIPT OVERVIEW SAMPLES:
"""
${sampledOverviewTx}
"""${descSnippet}`
            }
          ];
        } else if (cachedSummaryText) {
          const cleanSum = stripSponsorAndPromoFromText(cachedSummaryText) || cachedSummaryText;
          reqParts = [
            {
              text: `You are a factual, concise descriptive video title generator. Given this full video summary, write ONE overarching plain title (<= 150 chars, zero clickbait, no markdown or quotes) synthesizing the overall topic and key takeaway of the entire video. Never quote dialogue or include sponsors, paid collaborations, merch, Patreon, or self-promotion.

Original Title: "${originalTitle || watchMeta?.title || ''}"
SUMMARY:
"""
${cleanSum.slice(0, 6000)}
"""`
            }
          ];
        } else if (hasDescription && primaryKeyObj?.key) {
          const cleanDesc = stripSponsorAndPromoFromText(watchMeta.shortDescription) || watchMeta.shortDescription;
          reqParts = [
            {
              text: `You are a factual, concise descriptive video title generator. Given this YouTube video title and description, write ONE overarching alternative title summarizing the overall video content:
1. Eliminate all clickbait, hyperbole, sensationalism, and curiosity gaps.
2. Summarize the overall subject matter and key takeaway cohesively (never copy casual dialogue quotes).
3. EXCLUDE all sponsors, paid promotions/collaborations, merch plugs, Patreon/channel memberships, affiliate links, and promo/discount codes.
4. Output ONLY the plain title text (strictly 150 characters or fewer) with no markdown, quotes, or brackets.

Original Title: "${originalTitle || watchMeta?.title || ''}"
${metaHeaderLines ? metaHeaderLines + '\n' : ''}DESCRIPTION:
"""
${cleanDesc.slice(0, 4000)}
"""`
            }
          ];
        } else if (primaryKeyObj?.key) {
          useVideoFileData = true;
          reqParts = [
            { file_data: { file_uri: `https://www.youtube.com/watch?v=${videoId}` } },
            {
              text: `You are a factual, concise descriptive video title generator. Inspect this entire YouTube video and write ONE overarching factual alternative title that:
1. Eliminates all clickbait, hyperbole, sensationalism, and curiosity gaps.
2. Summarizes the overall topic and conclusion across the full video (never copy a random dialogue quote).
3. EXCLUDES all sponsors, paid promotions/collaborations, merch plugs, Patreon/channel memberships, affiliate links, and promo/discount codes.
4. Outputs ONLY the plain title text (strictly 150 characters or fewer) with no markdown, quotes, or brackets.

Original Title: "${originalTitle || watchMeta?.title || ''}"${metaHeaderLines ? '\n' + metaHeaderLines : ''}`
            }
          ];
        } else {
          if ((altTitleGenSeq.get(videoId) || 0) === genSeq) {
            altTitleFailureReasons.set(videoId, orderedKeys.length === 0 ? 'no_key' : 'no_captions');
          }
          return null;
        }

        let generated = '';
        let generatedFromContent = false;
        let sawApiError = false;

        for (const keyObj of orderedKeys) {
          if (internalController?.signal?.aborted) {
            throw createAbortError('Alternative title generation aborted');
          }
          if ((altTitleGenSeq.get(videoId) || 0) !== genSeq) {
            return null;
          }
          const availableModels = await checkModelsForKey(keyObj, false, {
            signal: internalController?.signal || null
          });
          const candidateModels = buildAltTitleModelCandidates({
            factPreferred: CONFIG.factPreferred,
            fallbackLadder: CONFIG.fallbackLadder,
            textModels: CONFIG.textModels,
            availableModels
          });

          let keyRejected = false;
          for (const candidateModel of candidateModels) {
            if (internalController?.signal?.aborted) {
              throw createAbortError('Alternative title generation aborted');
            }
            if ((altTitleGenSeq.get(videoId) || 0) !== genSeq) {
              return null;
            }
            if (isModelInCooldown(candidateModel)) continue;

            let dropThinkConfig = false;
            let dropMediaRes = false;
            for (let compatTry = 0; compatTry < 3; compatTry++) {
              const genConfig = {
                temperature: variantIndex > 0 ? 0.55 : 0.2,
                maxOutputTokens: dropThinkConfig ? 1024 : 512
              };
              if (!dropThinkConfig) {
                genConfig.thinkingConfig = { thinkingBudget: 0 };
              }
              if (useVideoFileData && !dropMediaRes) {
                genConfig.mediaResolution = 'MEDIA_RESOLUTION_LOW';
              }
              const effectiveReqParts =
                variantIndex > 0
                  ? [
                      ...reqParts,
                      {
                        text: `\nRegeneration pass #${variantIndex + 1}: compose a fresh, distinct factual headline highlighting the core topic from a clean angle.`
                      }
                    ]
                  : reqParts;
              const body = {
                contents: [{ role: 'user', parts: effectiveReqParts }],
                generationConfig: genConfig
              };

              try {
                const data = await callGeminiRaw(
                  candidateModel,
                  keyObj.key,
                  body,
                  useVideoFileData ? 25000 : 15000,
                  { signal: internalController?.signal || null }
                );
                const parts = data.candidates?.[0]?.content?.parts || [];
                const candidate = extractGeminiNonThoughtText(parts);
                generated = candidate.replace(/^["'“”`]+|["'“”`]+$/g, '').trim();
                generatedFromContent = Boolean(generated && generated.length >= 5);
                if (generatedFromContent) break;
                if (!dropThinkConfig && parts.some((p) => p && p.thought)) {
                  dropThinkConfig = true;
                  continue;
                }
                break;
              } catch (apiErr) {
                if (isAbortError(apiErr) || internalController?.signal?.aborted) {
                  throw isAbortError(apiErr) ? apiErr : createAbortError('Alternative title generation aborted');
                }
                const errMsg = String(apiErr?.message || '');
                const combinedErr = (errMsg + ' ' + String(apiErr?.raw || '')).toLowerCase();
                if (apiErr?.code === 'NO_KEY' || apiErr?.status === 401 || /api key not valid/i.test(errMsg)) {
                  keyRejected = true;
                  break;
                }
                if (apiErr?.status === 400 && !dropThinkConfig && (combinedErr.includes('think') || combinedErr.includes('budget'))) {
                  dropThinkConfig = true;
                  continue;
                }
                if (apiErr?.status === 400 && !dropMediaRes && (combinedErr.includes('resolution') || combinedErr.includes('media'))) {
                  dropMediaRes = true;
                  continue;
                }
                sawApiError = true;
                if (apiErr?.status === 429 || apiErr?.status === 503 || apiErr?.status === 404) {
                  recordModelCooldown(candidateModel, apiErr);
                }
                debugWarn(`[YTAIS] Alt-title on ${candidateModel} failed, trying next model on ladder:`, errMsg || apiErr);
                break;
              }
            }

            if (generatedFromContent || keyRejected) break;
          }

          if (generatedFromContent) break;
        }

        if ((altTitleGenSeq.get(videoId) || 0) !== genSeq) {
          return null;
        }

        const usedOfflineNoKeyFallback = !primaryKeyObj?.key;
        if (!generatedFromContent && (hasTranscript || cachedSummaryText)) {
          const extracted = extractDescriptiveTitleFromTranscript(cachedSummaryText || tx, { variantIndex });
          if (extracted) {
            generated = extracted;
            generatedFromContent = true;
          }
        }

        isAiGenerated = Boolean(isAiGenerated || isVideoTaggedAiGenerated(videoId, cardHint));
        generated = sanitizeGeneratedAltTitle(generated, '', { isAiGenerated });

        if ((altTitleGenSeq.get(videoId) || 0) !== genSeq) {
          return null;
        }

        const cleanOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
        if (generatedFromContent && generated && generated.length >= 5 && (!cleanOrig || generated.toLowerCase() !== cleanOrig.toLowerCase())) {
          if (usedOfflineNoKeyFallback || primaryKeyObj?.key) {
            setCachedAltTitle(videoId, generated);
          }
          altTitleFailureReasons.delete(videoId);
          return generated;
        }

        if (generatedFromContent && cleanOrig && generated.toLowerCase() === cleanOrig.toLowerCase()) {
          altTitleFailureReasons.set(videoId, 'same_as_original');
        } else if (sawApiError) {
          altTitleFailureReasons.set(videoId, 'api_error');
        } else {
          altTitleFailureReasons.set(videoId, primaryKeyObj?.key ? 'no_captions' : 'no_key');
        }
      } catch (err) {
        if (isAbortError(err) || internalController?.signal?.aborted) {
          throw isAbortError(err) ? err : createAbortError('Alternative title generation aborted');
        }
        if ((altTitleGenSeq.get(videoId) || 0) === genSeq) {
          altTitleFailureReasons.set(videoId, 'api_error');
        }
        debugWarn('[YTAIS] Failed to generate alternative title for', videoId, err);
      } finally {
        if (acquiredLimiterSlot) {
          altTitleLimiter.release();
        }
        if (altTitleInFlight.get(videoId) === entry) {
          altTitleInFlight.delete(videoId);
        }
      }
      return null;
    })();

    entry.promise = task;
    altTitleInFlight.set(videoId, entry);
    try {
      return await raceWithAbort(task, signal, 'Alternative title generation aborted');
    } finally {
      entry.waiters = Math.max(0, entry.waiters - 1);
      if (signal?.aborted && entry.waiters === 0) {
        try {
          entry.controller?.abort?.();
        } catch (_) {}
        if (altTitleInFlight.get(videoId) === entry) {
          altTitleInFlight.delete(videoId);
        }
      }
    }
  }
