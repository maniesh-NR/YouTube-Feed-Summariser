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

  function getCardVideoId(card) {
    if (!card) return null;
    const links = card.querySelectorAll(
      'a#video-title-link, a#video-title, a[href*="/watch?v="], a[href*="/shorts/"], a[href*="/live/"], a#thumbnail, a.yt-lockup-metadata-view-model__title, a.ytLockupMetadataViewModelTitle, a.yt-lockup-metadata-view-model-wiz__title, a.ytLockupViewModelContentImage'
    );
    for (const link of links) {
      const href = link.getAttribute('href') || '';
      const watchMatch = /[?&]v=([a-zA-Z0-9_-]{8,32})/.exec(href);
      if (watchMatch) return watchMatch[1];
      const shortsMatch = /\/shorts\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
      if (shortsMatch) return shortsMatch[1];
      const liveMatch = /\/live\/([a-zA-Z0-9_-]{8,32})(?:[?&#/]|$)/.exec(href);
      if (liveMatch) return liveMatch[1];
    }
    const directAttrId =
      card.getAttribute?.('video-id') ||
      card.getAttribute?.('data-video-id') ||
      card.getAttribute?.('videoid') ||
      card.querySelector?.('[videoid]')?.getAttribute?.('videoid') ||
      '';
    if (/^[a-zA-Z0-9_-]{8,32}$/.test(directAttrId)) {
      return directAttrId;
    }
    return null;
  }

  function isNestedFeedCard(card) {
    if (!card || !card.tagName || !card.parentElement) return false;
    const tag = card.tagName.toLowerCase();
    if (tag !== 'yt-lockup-view-model') return false;
    const parentCard = card.parentElement.closest(
      'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer'
    );
    if (!parentCard) return false;
    const myId = getCardVideoId(card);
    const parentId = getCardVideoId(parentCard);
    return !myId || !parentId || myId === parentId;
  }

  function getCanonicalFeedCard(el) {
    if (!el || typeof el.closest !== 'function') return null;
    const matched = el.closest(FEED_CARD_SELECTOR);
    if (!matched) return null;
    if (matched.tagName?.toLowerCase() === 'yt-lockup-view-model' && matched.parentElement) {
      const parentCard = matched.parentElement.closest(
        'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer'
      );
      if (parentCard) {
        const innerId = getCardVideoId(matched);
        const outerId = getCardVideoId(parentCard);
        if (!innerId || !outerId || innerId === outerId) {
          return parentCard;
        }
      }
    }
    return matched;
  }

  function isElementHiddenForTitle(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.hasAttribute?.('hidden') || el.getAttribute?.('aria-hidden') === 'true') return true;
    const inlineDisp = String(el.style?.display || '').trim().toLowerCase();
    if (inlineDisp === 'none') return true;
    const inlineVis = String(el.style?.visibility || '').trim().toLowerCase();
    if (inlineVis === 'hidden') return true;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && el.isConnected) {
      try {
        const cs = window.getComputedStyle(el);
        if (cs && (cs.display === 'none' || cs.visibility === 'hidden')) return true;
      } catch (_) {}
    }
    return false;
  }

  function getCardTitleElement(card) {
    if (!card) return null;
    const customNodes = card.querySelectorAll('.cbCustomTitle');
    for (let i = 0; i < customNodes.length; i++) {
      const c = customNodes[i];
      if (!c || c.closest?.('.cbThumbnailButtonContainer')) continue;
      if (!isElementHiddenForTitle(c)) {
        const txt = getVisibleElementText(c);
        if (txt) return c;
      }
    }

    const selectorOrder = [
      '#video-title',
      '#movie-title',
      '.ytLockupMetadataViewModelTitle .ytAttributedStringHost',
      '.ytLockupMetadataViewModelTitle .yt-core-attributed-string',
      '.ytLockupMetadataViewModelTitle',
      '.yt-lockup-metadata-view-model-wiz__title .yt-core-attributed-string',
      '.yt-lockup-metadata-view-model__title a',
      '.yt-lockup-metadata-view-model__title .yt-core-attributed-string',
      '.yt-lockup-metadata-view-model__title',
      'a#video-title-link',
      '.cbTitle24',
      'h3 a',
      'h3'
    ];
    let firstMatch = null;
    for (let s = 0; s < selectorOrder.length; s++) {
      const nodes = card.querySelectorAll(selectorOrder[s]);
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (!node || node.classList?.contains('cbCustomTitle')) continue;
        if (!firstMatch) firstMatch = node;
        if (!isElementHiddenForTitle(node)) {
          return node;
        }
      }
    }
    return firstMatch;
  }

  function isDeArrowControlElement(node) {
    if (!node || node.nodeType !== 1) return false;
    if (typeof node.closest === 'function' && node.closest('.cbThumbnailButtonContainer')) return false;
    const cl = node.classList;
    if (!cl) return false;
    if (cl.contains('cbCustomTitle')) return false;
    if (cl.contains('cbThumbnailButtonContainer') || cl.contains('cbThumbnailButton')) return false;
    return (
      cl.contains('cbShowOriginal') ||
      cl.contains('cbShowOriginalImage') ||
      cl.contains('cbTitleButtonContainer') ||
      cl.contains('cbTitleButton') ||
      cl.contains('dearrow-title-container') ||
      cl.contains('dearrow-title-button') ||
      cl.contains('cbButton') ||
      String(node.className || '').includes('cbTitleButton')
    );
  }

  function isTitleControlElement(node) {
    if (!node || node.nodeType !== 1) return false;
    const cl = node.classList;
    if (
      cl &&
      (cl.contains('yt-alt-title-btn') ||
        cl.contains('yt-regen-title-btn') ||
        cl.contains('yt-channel-rule-btn') ||
        cl.contains('yt-channel-rule-menu') ||
        cl.contains('yt-music-exempt-icon') ||
        cl.contains('yt-dearrow-original-sibling'))
    ) {
      return true;
    }
    return isDeArrowControlElement(node);
  }

  function getTitleTextTarget(titleEl) {
    if (!titleEl) return null;
    const ctrlClosest =
      '.yt-alt-title-btn, .yt-regen-title-btn, .yt-dearrow-original-sibling, .cbShowOriginal, .cbTitleButtonContainer, .cbTitleButton, .dearrow-title-container';
    if (titleEl.classList?.contains('cbCustomTitle')) {
      const innerCustom = titleEl.querySelector('yt-formatted-string, yt-attributed-string, .yt-core-attributed-string, .ytAttributedStringHost');
      if (innerCustom && !innerCustom.closest(ctrlClosest)) {
        return innerCustom;
      }
      return titleEl;
    }
    const nested = titleEl.querySelector(
      'yt-formatted-string:not(.cbCustomTitle), yt-attributed-string:not(.cbCustomTitle), .ytAttributedStringHost:not(.cbCustomTitle), .yt-core-attributed-string:not(.cbCustomTitle), span#video-title:not(.cbCustomTitle)'
    );
    if (nested && !nested.closest(ctrlClosest) && !isElementHiddenForTitle(nested)) {
      const deeper = nested.querySelector('yt-attributed-string, .yt-core-attributed-string, .ytAttributedStringHost');
      if (deeper && !deeper.closest(ctrlClosest) && !isElementHiddenForTitle(deeper)) {
        return deeper;
      }
      if (
        nested.tagName?.toLowerCase() === 'yt-formatted-string' &&
        nested.children?.length === 1 &&
        nested.children[0].tagName?.toLowerCase() === 'span'
      ) {
        const hasLooseNonEmptyText = Array.from(nested.childNodes || []).some(
          (n) => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0
        );
        if (!hasLooseNonEmptyText) {
          return nested.children[0];
        }
      }
      return nested;
    }
    if (
      titleEl.tagName?.toLowerCase() === 'yt-formatted-string' &&
      titleEl.children?.length === 1 &&
      titleEl.children[0].tagName?.toLowerCase() === 'span'
    ) {
      const hasLooseNonEmptyText = Array.from(titleEl.childNodes || []).some(
        (n) => n.nodeType === 3 && n.textContent && n.textContent.trim().length > 0
      );
      if (!hasLooseNonEmptyText) {
        return titleEl.children[0];
      }
    }
    if (titleEl.tagName?.toLowerCase() === 'a') return titleEl;
    const a = titleEl.querySelector('a');
    if (a && !isElementHiddenForTitle(a)) {
      const innerInA = a.querySelector('yt-formatted-string, yt-attributed-string, .yt-core-attributed-string, .ytAttributedStringHost');
      if (innerInA && !innerInA.closest(ctrlClosest) && !isElementHiddenForTitle(innerInA)) return innerInA;
      return a;
    }
    return titleEl;
  }

  function getVisibleElementText(el) {
    if (!el) return '';
    let out = '';
    const walk = (node) => {
      if (!node) return;
      if (node.nodeType === 3) {
        out += node.textContent || '';
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName?.toLowerCase() || '';
      const inlineDisp = String(node.style?.display || '').trim().toLowerCase();
      const inlineVis = String(node.style?.visibility || '').trim().toLowerCase();
      if (
        tag === 'template' ||
        tag === 'style' ||
        tag === 'script' ||
        tag === 'tp-yt-paper-tooltip' ||
        node.hasAttribute?.('hidden') ||
        node.getAttribute?.('aria-hidden') === 'true' ||
        inlineDisp === 'none' ||
        inlineVis === 'hidden'
      ) {
        return;
      }
      if (isTitleControlElement(node)) {
        return;
      }
      const children = node.childNodes;
      if (children && children.length > 0) {
        for (let i = 0; i < children.length; i++) walk(children[i]);
      }
    };
    walk(el);
    return out.replace(/\s+/g, ' ').trim();
  }

  function getElementRawCleanText(el) {
    if (!el) return '';
    let out = '';
    const walk = (node) => {
      if (!node) return;
      if (node.nodeType === 3) {
        out += node.textContent || '';
        return;
      }
      if (node.nodeType !== 1) return;
      const tag = node.tagName?.toLowerCase() || '';
      if (tag === 'template' || tag === 'style' || tag === 'script' || tag === 'tp-yt-paper-tooltip') return;
      if (isTitleControlElement(node)) return;
      const children = node.childNodes;
      if (children && children.length > 0) {
        for (let i = 0; i < children.length; i++) walk(children[i]);
      }
    };
    walk(el);
    return dedupeAdjacentTitleDuplicate(out.replace(/\s+/g, ' ').trim());
  }

  function getTitleCleanText(titleEl) {
    const target = getTitleTextTarget(titleEl);
    const raw = getVisibleElementText(target) || getVisibleElementText(titleEl) || (target?.textContent || titleEl?.textContent || '').trim();
    return dedupeAdjacentTitleDuplicate(raw);
  }

  function getCardChannelName(card) {
    if (!card) return '';
    const chEl = card.querySelector(
      '#channel-name, .ytd-channel-name, [id="text"][title], .yt-lockup-metadata-view-model__sub-title, #metadata #text'
    );
    const direct = chEl ? (chEl.getAttribute('title') || chEl.textContent || '').trim() : '';
    if (direct) return direct;

    const modernLinks = card.querySelectorAll(
      'yt-content-metadata-view-model a, .yt-content-metadata-view-model__metadata-row a, .ytContentMetadataViewModelMetadataRow a'
    );
    for (const a of modernLinks) {
      const txt = (a.getAttribute('title') || a.textContent || '').trim();
      if (txt && !/^[\d.,]+\s*[KMB]?\s*(?:views?|watching)$/i.test(txt)) {
        return txt;
      }
    }
    const modernRows = card.querySelectorAll(
      'yt-content-metadata-view-model .yt-content-metadata-view-model__metadata-text, yt-content-metadata-view-model .yt-core-attributed-string, yt-content-metadata-view-model .ytAttributedStringHost'
    );
    for (const node of modernRows) {
      const txt = (node.textContent || '').trim();
      if (
        txt &&
        txt.length >= 2 &&
        txt.length <= 80 &&
        !/^\d[\d.,]*\s*[KMB]?\s*(?:views?|watching)/i.test(txt) &&
        !/^\d+\s+(?:second|minute|hour|day|week|month|year)s?\s+ago$/i.test(txt) &&
        !/^(?:Streamed|Premiered)\s+/i.test(txt) &&
        !/^\d{1,2}:\d{2}(?::\d{2})?$/.test(txt)
      ) {
        return txt;
      }
    }
    return '';
  }

  function getCardButtonMountAnchor(titleEl, card) {
    if (!titleEl) return null;
    const wrappingAnchor = typeof titleEl.closest === 'function' ? titleEl.closest('a') : null;
    if (wrappingAnchor && wrappingAnchor !== card && wrappingAnchor.parentElement) {
      return wrappingAnchor;
    }
    return titleEl;
  }

  function findFirstNonThumbnailDeArrowEl(rootEl) {
    if (!rootEl || typeof rootEl.querySelectorAll !== 'function') return null;
    const matches = rootEl.querySelectorAll(
      '.cbTitleButtonContainer, .dearrow-title-container, .cbShowOriginal, [class*="cbTitleButton"], [data-dearrow-title], .dearrow-title-button, .cbButton:not(.cbThumbnailButton)'
    );
    for (let i = 0; i < matches.length; i++) {
      const candidate = matches[i];
      if (!candidate || candidate.classList?.contains('cbThumbnailButton') || candidate.classList?.contains('cbThumbnailButtonContainer')) {
        continue;
      }
      if (typeof candidate.closest === 'function' && candidate.closest('.cbThumbnailButtonContainer')) {
        continue;
      }
      return candidate;
    }
    return null;
  }

  function getDeArrowTitleContainer(card, titleEl) {
    if (!card) return null;
    const mountAnchor = getCardButtonMountAnchor(titleEl, card) || titleEl;
    return (
      findFirstNonThumbnailDeArrowEl(card) ||
      (titleEl ? findFirstNonThumbnailDeArrowEl(titleEl) : null) ||
      (titleEl && titleEl.parentElement ? findFirstNonThumbnailDeArrowEl(titleEl.parentElement) : null) ||
      (mountAnchor && mountAnchor.parentElement ? findFirstNonThumbnailDeArrowEl(mountAnchor.parentElement) : null)
    );
  }

  function getDeArrowDomElements(scopeEl, isWatchScope = false) {
    const empty = {
      cbCustomTitleEl: null,
      cbCustomTitleText: '',
      cbCustomTitleHidden: false,
      originalTitleEl: null,
      originalTitleText: '',
      originalTitleHidden: false,
      titleButtonContainer: null,
      showOriginalBtn: null,
      showOriginalImg: null,
      explicitDeArrowTitleAttr: '',
      hasExplicitDeArrowAttr: false,
      hasCbCustomTitle: false
    };
    if (!scopeEl || typeof scopeEl.querySelectorAll !== 'function') return empty;

    const nonThumb = (el) => Boolean(el && !el.closest?.('.cbThumbnailButtonContainer') && !el.classList?.contains('cbThumbnailButton') && !el.classList?.contains('cbThumbnailButtonContainer'));

    const customCandidates = Array.from(scopeEl.querySelectorAll('.cbCustomTitle')).filter(nonThumb);
    let cbCustomTitleEl = null;
    for (const c of customCandidates) {
      const hidden = isElementHiddenForTitle(c);
      const txt = getElementRawCleanText(c);
      if (!hidden && txt) {
        cbCustomTitleEl = c;
        break;
      }
    }
    if (!cbCustomTitleEl) {
      cbCustomTitleEl = customCandidates.find((c) => getElementRawCleanText(c).length > 0) || customCandidates[0] || null;
    }

    const cbCustomTitleHidden = cbCustomTitleEl ? isElementHiddenForTitle(cbCustomTitleEl) : false;
    const cbCustomTitleText = cbCustomTitleEl ? getElementRawCleanText(cbCustomTitleEl) : '';

    // Find original title sibling or primary title node (never selecting .cbCustomTitle)
    let originalTitleEl = null;
    const searchParent = cbCustomTitleEl?.parentElement || scopeEl;
    const origSelectors = isWatchScope
      ? ['yt-formatted-string', '.yt-core-attributed-string', '.ytAttributedStringHost', 'h1', '#title']
      : [
          '.yt-dearrow-original-sibling',
          '#video-title',
          '#movie-title',
          'yt-formatted-string',
          '.ytAttributedStringHost',
          '.yt-core-attributed-string',
          '.ytLockupMetadataViewModelTitle',
          '.yt-lockup-metadata-view-model__title',
          '.yt-lockup-metadata-view-model-wiz__title',
          'a#video-title-link',
          '.cbTitle24',
          'h3 a',
          'h3'
        ];
    for (const sel of origSelectors) {
      const found = Array.from(searchParent.querySelectorAll(sel));
      for (const el of found) {
        if (!el || el === cbCustomTitleEl || el.closest?.('.cbCustomTitle') || !nonThumb(el) || isTitleControlElement(el) && !el.classList?.contains('yt-dearrow-original-sibling')) {
          continue;
        }
        if (cbCustomTitleEl && isElementHiddenForTitle(el)) {
          originalTitleEl = el;
          break;
        }
        if (!originalTitleEl) originalTitleEl = el;
      }
      if (originalTitleEl && (!cbCustomTitleEl || isElementHiddenForTitle(originalTitleEl))) break;
    }
    if (!originalTitleEl && searchParent !== scopeEl) {
      for (const sel of origSelectors) {
        const found = Array.from(scopeEl.querySelectorAll(sel));
        for (const el of found) {
          if (!el || el === cbCustomTitleEl || el.closest?.('.cbCustomTitle') || !nonThumb(el)) continue;
          if (isTitleControlElement(el) && !el.classList?.contains('yt-dearrow-original-sibling')) continue;
          originalTitleEl = el;
          break;
        }
        if (originalTitleEl) break;
      }
    }

    const originalTitleHidden = originalTitleEl ? isElementHiddenForTitle(originalTitleEl) : false;
    const originalTitleText = originalTitleEl ? getElementRawCleanText(originalTitleEl) : '';

    const titleButtonContainer =
      Array.from(scopeEl.querySelectorAll('.cbTitleButtonContainer, .dearrow-title-container')).find(nonThumb) || null;
    const showOriginalBtn =
      Array.from(
        scopeEl.querySelectorAll('.cbShowOriginal, .dearrow-title-button, .cbButton:not(.cbThumbnailButton):not(.yt-alt-title-btn):not(.yt-regen-title-btn)')
      ).find(nonThumb) || null;
    const showOriginalImg =
      (showOriginalBtn && showOriginalBtn.querySelector('.cbShowOriginalImage')) ||
      Array.from(scopeEl.querySelectorAll('.cbShowOriginalImage')).find(nonThumb) ||
      null;

    const attrNode = Array.from(scopeEl.querySelectorAll('[data-dearrow-title], [data-dearrow], .dearrow-title')).find(nonThumb) || null;
    const explicitDeArrowTitleAttr = String(
      scopeEl.getAttribute?.('data-dearrow-title') ||
        attrNode?.getAttribute?.('data-dearrow-title') ||
        ''
    ).trim();
    const hasExplicitDeArrowAttr = Boolean(
      scopeEl.hasAttribute?.('data-dearrow') ||
        scopeEl.hasAttribute?.('data-dearrow-title') ||
        attrNode
    );

    return {
      cbCustomTitleEl,
      cbCustomTitleText,
      cbCustomTitleHidden,
      originalTitleEl,
      originalTitleText,
      originalTitleHidden,
      titleButtonContainer,
      showOriginalBtn,
      showOriginalImg,
      explicitDeArrowTitleAttr,
      hasExplicitDeArrowAttr,
      hasCbCustomTitle: Boolean(cbCustomTitleEl)
    };
  }

  function inspectScopeDeArrowDom(scopeEl, titleEl, isWatchScope = false) {
    const domInfo = getDeArrowDomElements(scopeEl, isWatchScope);
    const parentInfo =
      !domInfo.showOriginalBtn && titleEl?.parentElement && titleEl.parentElement !== scopeEl
        ? getDeArrowDomElements(titleEl.parentElement, isWatchScope)
        : null;
    const showBtn = domInfo.showOriginalBtn || parentInfo?.showOriginalBtn || null;
    const showImg = domInfo.showOriginalImg || parentInfo?.showOriginalImg || null;
    const container = domInfo.titleButtonContainer || parentInfo?.titleButtonContainer || null;

    const fallbackTitleTxt = titleEl ? getElementRawCleanText(titleEl) : '';
    const rawAttrTitle =
      titleEl?.getAttribute?.('title') ||
      titleEl?.closest?.('h3[title]')?.getAttribute?.('title') ||
      '';

    const snapshot = {
      hasCbCustomTitle: domInfo.hasCbCustomTitle,
      cbCustomTitleText: domInfo.cbCustomTitleText,
      cbCustomTitleHidden: domInfo.cbCustomTitleHidden,
      originalTitleText:
        domInfo.originalTitleText ||
        (domInfo.hasCbCustomTitle ? dedupeAdjacentTitleDuplicate(rawAttrTitle) : fallbackTitleTxt),
      originalTitleHidden: domInfo.originalTitleHidden,
      hasTitleButtonContainer: Boolean(container),
      hasShowOriginalButton: Boolean(showBtn),
      hasOriginalShownClass: Boolean(
        showImg?.classList?.contains('cbOriginalShown') ||
          showBtn?.classList?.contains('cbOriginalShown')
      ),
      hasAutoFormatClass: Boolean(showImg?.classList?.contains('cbAutoFormat')),
      hasCasualClass: Boolean(showImg?.classList?.contains('cbCasual')),
      showOriginalTitleAttr: showBtn?.getAttribute?.('title') || '',
      explicitDeArrowTitleAttr:
        domInfo.explicitDeArrowTitleAttr || titleEl?.getAttribute?.('data-dearrow-title') || '',
      hasExplicitDeArrowAttr: Boolean(
        domInfo.hasExplicitDeArrowAttr ||
          titleEl?.hasAttribute?.('data-dearrow') ||
          titleEl?.hasAttribute?.('data-dearrow-title') ||
          titleEl?.classList?.contains('dearrow-title')
      ),
      ytaisDearrowDataset: scopeEl?.dataset?.ytaisDearrow === 'true'
    };

    const classification = classifyDeArrowDomState(snapshot);
    return Object.assign({}, classification, { domInfo });
  }

  function inspectCardDeArrowDom(card, titleEl) {
    return inspectScopeDeArrowDom(card, titleEl, false);
  }

  function isDeArrowPresent(card, titleEl) {
    if (!card) return false;
    return inspectCardDeArrowDom(card, titleEl || getCardTitleElement(card)).hasDeArrowTitle;
  }

  function syncDeArrowState(card) {
    if (!card || card._ytaisMutatingTitle || card.dataset.ytaisMusicExempt === 'true') return;
    const titleEl = getCardTitleElement(card);
    if (!titleEl) return;
    const mountAnchor = getCardButtonMountAnchor(titleEl, card) || titleEl;
    const btnParent = mountAnchor.parentElement;
    if (!btnParent) return;

    if (!card.dataset.ytaisChannelName) {
      const lateChannel = getCardChannelName(card);
      if (lateChannel) {
        card.dataset.ytaisChannelName = lateChannel;
        const switchBtn = card.querySelector('.yt-alt-title-btn');
        const regenBtn = card.querySelector('.yt-regen-title-btn');
        const insertAnchor = regenBtn || switchBtn;
        if (insertAnchor && !card.querySelector('.yt-channel-rule-btn')) {
          const decision = resolveAutoTitleDecision({
            altTitlesEnabled: getAltTitlesEnabled(),
            altTitleMode: getAltTitleMode(),
            isMusic: false,
            hasDeArrowTitle: card.dataset.ytaisDearrow === 'true',
            channelName: lateChannel,
            channelRules: getChannelTitleRules(),
            manualOverride: null
          });
          card.dataset.ytaisChannelRule = decision.rule;
          const ruleBtn = h('button', {
            type: 'button',
            className: 'yt-channel-rule-btn default',
            'data-video-id': card.dataset.ytaisVideoId || '',
            'data-channel': lateChannel,
            onmousedown: (e) => e.stopPropagation(),
            onpointerdown: (e) => e.stopPropagation(),
            onclick: (e) => {
              e.preventDefault();
              e.stopPropagation();
              if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
              openChannelRuleMenu(card, ruleBtn, lateChannel);
            }
          });
          updateChannelRuleButtonUI(ruleBtn, decision.rule, lateChannel);
          insertAnchor.insertAdjacentElement('afterend', ruleBtn);
        }
      }
    }

    const dearrowContainer = getDeArrowTitleContainer(card, titleEl);
    const classification = inspectCardDeArrowDom(card, titleEl);
    const dearrowNowPresent = classification.hasDeArrowTitle;

    if (dearrowNowPresent) {
      const wasDeArrow = card.dataset.ytaisDearrow === 'true';
      card.dataset.ytaisDearrow = 'true';

      const domInfo = classification.domInfo;
      // Preserve true original title on hidden original element if late DeArrow cloned an AI-replaced title
      if (
        domInfo?.cbCustomTitleEl &&
        domInfo?.originalTitleEl &&
        domInfo.originalTitleEl !== domInfo.cbCustomTitleEl &&
        isElementHiddenForTitle(domInfo.originalTitleEl) &&
        card._originalTitle &&
        card._aiTitle &&
        getElementRawCleanText(domInfo.originalTitleEl) === card._aiTitle
      ) {
        card._ytaisMutatingTitle = true;
        card._ytaisSelfMutatedTs = Date.now();
        try {
          setCardTitleText(card, domInfo.originalTitleEl, card._originalTitle);
        } finally {
          card._ytaisMutatingTitle = false;
          card._ytaisSelfMutatedTs = Date.now();
        }
      }

      const detectedDa = classification.detectedDeArrowTitle;
      const currentTitleText = getTitleCleanText(titleEl);
      if (detectedDa && detectedDa !== 'true' && detectedDa !== card._aiTitle) {
        if (!card._dearrowTitle || detectedDa !== card._originalTitle) {
          card._dearrowTitle = detectedDa;
        }
      } else if (currentTitleText && currentTitleText !== card._aiTitle) {
        if (!card._dearrowTitle || currentTitleText !== card._originalTitle) {
          card._dearrowTitle = currentTitleText;
        }
      }

      if (
        dearrowContainer &&
        !dearrowContainer.classList?.contains('cbCustomTitle') &&
        dearrowContainer.style?.display === 'none'
      ) {
        dearrowContainer.style.display = '';
      }

      const syncRawAttr =
        titleEl?.getAttribute?.('title') || titleEl?.closest?.('h3[title]')?.getAttribute?.('title') || '';
      const canCompareSync = hasComparableDeArrowOriginal(card, classification, syncRawAttr);
      card._hasComparableDearrowPair = canCompareSync;
      const cachedComp = canCompareSync
        ? getCachedDeArrowComparison(card._originalTitle, card._dearrowTitle)
        : null;
      const syncSame = canCompareSync
        ? cachedComp
          ? cachedComp.sameAsOriginal
          : typeof card._dearrowSameAsOriginal === 'boolean'
            ? card._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(card._originalTitle, card._dearrowTitle)
        : false;
      card._dearrowSameAsOriginal = syncSame;
      card.dataset.ytaisDearrowSameAsOrig = syncSame ? 'true' : 'false';
      if (canCompareSync) {
        scheduleDeArrowDecisionCheckForCard(card);
      }

      const switchBtn = card.querySelector('.yt-alt-title-btn');
      const regenBtn = card.querySelector('.yt-regen-title-btn');
      if (switchBtn) {
        if (dearrowContainer && dearrowContainer.parentElement === btnParent) {
          if (switchBtn.nextSibling === dearrowContainer || switchBtn.parentElement === dearrowContainer) {
            if (dearrowContainer.nextSibling) {
              btnParent.insertBefore(switchBtn, dearrowContainer.nextSibling);
            } else {
              btnParent.appendChild(switchBtn);
            }
            if (regenBtn && regenBtn.parentElement === btnParent) {
              switchBtn.insertAdjacentElement('afterend', regenBtn);
            }
          }
        }

        if (classification.reason === 'custom_title_toggled_original' && classification.isShowingOriginalOverlay && card._currentTitleMode !== 'ai') {
          card._currentTitleMode = 'original';
          updateSwitchButtonUI(switchBtn, 'original', true);
        } else if (syncSame) {
          updateSwitchButtonUI(switchBtn, card._currentTitleMode || 'dearrow', true);
          if (
            !card._userManualOriginal &&
            card._currentTitleMode !== 'ai' &&
            !card._ytaisAutoFetchStarted &&
            getAltTitleMode() === 'on'
          ) {
            const lateDecision = resolveAutoTitleDecision({
              altTitlesEnabled: true,
              altTitleMode: 'on',
              isMusic: false,
              hasDeArrowTitle: true,
              dearrowSameAsOriginal: true,
              channelName: card.dataset.ytaisChannelName || getCardChannelName(card),
              channelRules: getChannelTitleRules(),
              manualOverride: null
            });
            if (lateDecision.shouldAutoFetchAi) {
              card._ytaisAutoFetchStarted = true;
              Promise.resolve(applyAiTitleToCard(card, false)).catch((err) =>
                logAsyncUiError('applyAiTitleToCard(syncDeArrow)', err)
              );
            }
          }
        } else if (
          (!wasDeArrow && card._currentTitleMode === 'original') ||
          (!card._userChoseAi && currentTitleText && currentTitleText !== card._aiTitle && card._currentTitleMode === 'ai')
        ) {
          card._currentTitleMode = 'dearrow';
          restoreOriginalThumbnailOnCard(card);
          updateSwitchButtonUI(switchBtn, 'dearrow', true);
        } else {
          updateSwitchButtonUI(switchBtn, card._currentTitleMode || 'dearrow', true);
        }
      }
    } else {
      const target = getTitleTextTarget(titleEl) || titleEl;
      const rawVisible = getVisibleElementText(target);
      const deduped = dedupeAdjacentTitleDuplicate(rawVisible);
      if (rawVisible && deduped && deduped !== rawVisible) {
        setCardTitleText(card, titleEl, deduped);
      }
    }

    const cardVideoId = card.dataset.ytaisVideoId || getCardVideoId(card);
    const hasCardAiBadge = hasAiMadeBadgeInRoot(card);
    if (cardVideoId && hasCardAiBadge) {
      setVideoAiMadeTag(cardVideoId, true);
    } else if (cardVideoId) {
      syncCardAiSyntheticThumbLabel(card, isVideoTaggedAiGenerated(cardVideoId, card));
    }
  }

  function getCardThumbnailContainer(card) {
    if (!card || typeof card.querySelector !== 'function') return null;
    return (
      card.querySelector('ytd-thumbnail #thumbnail') ||
      card.querySelector('ytd-thumbnail') ||
      card.querySelector('yt-thumbnail-view-model a') ||
      card.querySelector('yt-thumbnail-view-model') ||
      card.querySelector('a.ytLockupViewModelContentImage') ||
      card.querySelector('.yt-lockup-view-model__content-image') ||
      card.querySelector('a#thumbnail') ||
      card.querySelector('#thumbnail') ||
      card.querySelector('.thumb') ||
      null
    );
  }

  function renderFrameOverlayInContainer(mountTarget, videoId, frameResult) {
    if (!mountTarget || !frameResult || typeof document === 'undefined') return null;
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && mountTarget.isConnected) {
      try {
        const pos = window.getComputedStyle(mountTarget).position;
        if (!pos || pos === 'static') {
          mountTarget.style.position = 'relative';
        }
      } catch (_) {}
    }

    let overlayEl = mountTarget.querySelector(':scope > .yt-ai-frame-thumb-overlay');
    if (!overlayEl) {
      overlayEl = h('div', { className: 'yt-ai-frame-thumb-overlay' });
      mountTarget.appendChild(overlayEl);
    } else {
      clearEl(overlayEl);
    }

    overlayEl.setAttribute('data-video-id', videoId || '');
    overlayEl.setAttribute('data-frame-seconds', String(frameResult.seconds));
    overlayEl.setAttribute('data-frame-ts', frameResult.tsStr || '');
    overlayEl.setAttribute('data-frame-source', frameResult.source || '');
    overlayEl.setAttribute('title', frameResult.reason || '');

    if (frameResult.storyboardFrame && frameResult.storyboardFrame.url) {
      const sb = frameResult.storyboardFrame;
      overlayEl.setAttribute('data-frame-type', 'storyboard');
      overlayEl.style.backgroundImage = `url("${sb.url}")`;
      overlayEl.style.backgroundRepeat = 'no-repeat';
      overlayEl.style.backgroundSize = `${sb.cols * 100}% ${sb.rows * 100}%`;
      const posX = sb.cols > 1 ? (sb.col / (sb.cols - 1)) * 100 : 0;
      const posY = sb.rows > 1 ? (sb.row / (sb.rows - 1)) * 100 : 0;
      overlayEl.style.backgroundPosition = `${posX}% ${posY}%`;
    } else if (frameResult.fallbackUrl) {
      overlayEl.setAttribute('data-frame-type', 'fallback_img');
      overlayEl.style.backgroundImage = '';
      const img = h('img', {
        className: 'yt-ai-frame-thumb-img',
        src: frameResult.fallbackUrl,
        alt: frameResult.label || `Video frame at ${frameResult.tsStr || ''}`,
        loading: 'lazy'
      });
      overlayEl.appendChild(img);
    }

    let badgeEl = mountTarget.querySelector(':scope > .yt-ai-frame-thumb-badge');
    if (!badgeEl) {
      badgeEl = h('div', { className: 'yt-ai-frame-thumb-badge' });
      mountTarget.appendChild(badgeEl);
    }
    const isMostReplayed = frameResult.source === 'most_replayed';
    badgeEl.classList.toggle('is-most-replayed', isMostReplayed);
    badgeEl.setAttribute('data-frame-source', frameResult.source || '');
    badgeEl.setAttribute('data-frame-ts', frameResult.tsStr || '');
    badgeEl.setAttribute('title', frameResult.reason || '');
    badgeEl.textContent = isMostReplayed
      ? `Most replayed · ${frameResult.tsStr}`
      : `Frame · ${frameResult.tsStr}`;

    return overlayEl;
  }

  function applyAiThumbnailToCard(card, frameResult) {
    if (!card || !frameResult) return null;
    const videoId = card.dataset.ytaisVideoId || getCardVideoId(card) || '';
    const thumbContainer = getCardThumbnailContainer(card);
    card._aiFrameSelection = frameResult;
    card.dataset.ytaisThumbMode = 'video_frame';
    card.dataset.ytaisThumbSource = frameResult.source || 'decision_model';
    card.dataset.ytaisThumbTs = frameResult.tsStr || '';
    if (!thumbContainer) return null;
    card._ytaisSelfMutatedTs = Date.now();
    return renderFrameOverlayInContainer(thumbContainer, videoId, frameResult);
  }

  function restoreOriginalThumbnailOnCard(card) {
    if (!card) return;
    card._ytaisSelfMutatedTs = Date.now();
    card
      .querySelectorAll('.yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')
      .forEach((n) => n.remove());
    delete card.dataset.ytaisThumbMode;
    delete card.dataset.ytaisThumbSource;
    delete card.dataset.ytaisThumbTs;
  }

  async function applyPairedAiThumbnailForCard(card, videoId, origTitle, aiTitle, regenOptions = null) {
    if (!card || !videoId) return null;
    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    const thumbSeq = (card._ytaisThumbOpSeq = (card._ytaisThumbOpSeq || 0) + 1);
    if (!bypassCache && card._aiFrameSelection && card.dataset.ytaisVideoId === videoId) {
      if (card._currentTitleMode === 'ai' && card.isConnected) {
        applyAiThumbnailToCard(card, card._aiFrameSelection);
      }
      return card._aiFrameSelection;
    }
    const frameResult = await selectBestThumbnailFrame(videoId, origTitle, aiTitle, {
      cardEl: card,
      bypassCache,
      variantIndex,
      signal: regenOptions?.signal || null
    });
    if (
      !card.isConnected ||
      card.dataset.ytaisVideoId !== videoId ||
      card._currentTitleMode !== 'ai' ||
      card._ytaisThumbOpSeq !== thumbSeq
    ) {
      return frameResult;
    }
    if (frameResult) {
      applyAiThumbnailToCard(card, frameResult);
    }
    return frameResult;
  }

  function getCardDurationBadgeElement(thumbContainer, card) {
    const roots = [thumbContainer, card].filter(Boolean);
    const selectors = [
      'ytd-thumbnail-overlay-time-status-renderer #text',
      'ytd-thumbnail-overlay-time-status-renderer',
      'badge-shape.yt-badge-shape--thumbnail-default',
      '.yt-badge-shape--thumbnail-default',
      '.ytThumbnailOverlayTimeStatusRendererHost',
      '[class*="TimeStatus"]',
      '.yt-card-duration-label'
    ];
    for (const root of roots) {
      for (const sel of selectors) {
        const match = root.querySelector(sel);
        if (match && !match.classList?.contains('yt-ai-synthetic-thumb-label')) {
          return match;
        }
      }
    }
    return null;
  }

  function syncCardAiSyntheticThumbLabel(card, isAiTagged) {
    if (!card || typeof document === 'undefined') return null;
    if (!isAiTagged) {
      card.querySelectorAll('.yt-ai-synthetic-thumb-label').forEach((n) => n.remove());
      delete card.dataset.ytaisAiMade;
      return null;
    }

    card.dataset.ytaisAiMade = 'true';
    const thumbContainer = getCardThumbnailContainer(card);
    const mountTarget = thumbContainer || card;
    if (!mountTarget) return null;

    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && mountTarget.isConnected) {
      try {
        const pos = window.getComputedStyle(mountTarget).position;
        if (!pos || pos === 'static') {
          mountTarget.style.position = 'relative';
        }
      } catch (_) {}
    }

    let labelEl = card.querySelector('.yt-ai-synthetic-thumb-label');
    if (labelEl && labelEl.parentElement !== mountTarget) {
      labelEl.remove();
      labelEl = null;
    }
    if (!labelEl) {
      labelEl = h(
        'div',
        {
          className: 'yt-ai-synthetic-thumb-label',
          title: 'Ai: content was made with Ai',
          'data-tooltip': 'Ai: content was made with Ai',
          'aria-label': 'Ai: content was made with Ai',
          tabIndex: 0
        },
        'ⓘ AI: synthetic media'
      );
      card._ytaisSelfMutatedTs = Date.now();
      mountTarget.appendChild(labelEl);
    } else {
      if (labelEl.textContent !== 'ⓘ AI: synthetic media') labelEl.textContent = 'ⓘ AI: synthetic media';
      if (labelEl.getAttribute('title') !== 'Ai: content was made with Ai') {
        labelEl.setAttribute('title', 'Ai: content was made with Ai');
      }
      if (labelEl.getAttribute('data-tooltip') !== 'Ai: content was made with Ai') {
        labelEl.setAttribute('data-tooltip', 'Ai: content was made with Ai');
      }
      if (labelEl.getAttribute('aria-label') !== 'Ai: content was made with Ai') {
        labelEl.setAttribute('aria-label', 'Ai: content was made with Ai');
      }
    }

    const durEl = getCardDurationBadgeElement(thumbContainer, card);
    if (durEl && typeof window !== 'undefined' && typeof window.getComputedStyle === 'function' && durEl.isConnected) {
      try {
        const durCs = window.getComputedStyle(durEl);
        if (durCs.fontFamily) labelEl.style.fontFamily = durCs.fontFamily;
        if (durCs.fontSize && parseFloat(durCs.fontSize) > 0) labelEl.style.fontSize = durCs.fontSize;
        if (durCs.fontWeight) labelEl.style.fontWeight = durCs.fontWeight;
        let bg = durCs.backgroundColor;
        let bgProbe = durEl.parentElement;
        while ((!bg || bg === 'rgba(0, 0, 0, 0)' || bg === 'transparent') && bgProbe && bgProbe !== mountTarget) {
          const candidateBg = window.getComputedStyle(bgProbe).backgroundColor;
          if (candidateBg && candidateBg !== 'rgba(0, 0, 0, 0)' && candidateBg !== 'transparent') {
            bg = candidateBg;
            break;
          }
          bgProbe = bgProbe.parentElement;
        }
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
          labelEl.style.backgroundColor = bg;
        }
      } catch (_) {}
    }

    const hasDeArrowThumb = Boolean(
      thumbContainer && thumbContainer.querySelector?.('.cbThumbnailButtonContainer')
    );
    labelEl.style.top = hasDeArrowThumb ? '34px' : '8px';
    labelEl.style.right = '8px';
    return labelEl;
  }

  function resetRecycledFeedCardState(card) {
    if (!card) return;
    card._ytaisTitleOpSeq = (card._ytaisTitleOpSeq || 0) + 1;
    card._ytaisThumbOpSeq = (card._ytaisThumbOpSeq || 0) + 1;
    const oldTitleEl = getCardTitleElement(card);
    if (oldTitleEl?.title && oldTitleEl.title.startsWith('[AI Summary Title]')) {
      oldTitleEl.removeAttribute('title');
    }
    delete card._originalTitle;
    delete card._aiTitle;
    delete card._aiFrameSelection;
    delete card._dearrowTitle;
    delete card._dearrowSameAsOriginal;
    delete card._hasComparableDearrowPair;
    delete card._ytaisDearrowCheckKey;
    delete card._currentTitleMode;
    delete card._userManualOriginal;
    delete card._userChoseAi;
    delete card._regenTitleSeq;
    delete card._ytaisAutoFetchStarted;
    delete card.dataset.ytaisDearrow;
    delete card.dataset.ytaisDearrowSameAsOrig;
    delete card.dataset.ytaisAiMade;
    delete card.dataset.ytaisMusicExempt;
    delete card.dataset.ytaisChannelRule;
    delete card.dataset.ytaisChannelName;
    delete card.dataset.ytaisProcessed;
    delete card.dataset.ytaisVideoId;
    delete card.dataset.ytaisThumbMode;
    delete card.dataset.ytaisThumbSource;
    delete card.dataset.ytaisThumbTs;
    card
      .querySelectorAll('.yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-channel-rule-menu, .yt-music-exempt-icon, .yt-ai-synthetic-thumb-label, .yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')
      .forEach((n) => n.remove());
  }

  function updateChannelRuleButtonUI(ruleBtn, rule, channelName) {
    if (!ruleBtn) return;
    const safeChannel = channelName || 'this channel';
    const nextTitle =
      rule === 'exempt'
        ? `Channel rule: Exempt "${safeChannel}" (keeps original / DeArrow titles)`
        : rule === 'force_ai'
          ? `Channel rule: Always AI titles for "${safeChannel}"`
          : `Channel auto-title rule for "${safeChannel}" (Default)`;
    if (ruleBtn.dataset?.ytaisRule === rule && ruleBtn.title === nextTitle && ruleBtn.firstChild) {
      return;
    }
    if (ruleBtn.dataset) ruleBtn.dataset.ytaisRule = rule;
    ruleBtn.className = `yt-channel-rule-btn ${rule === 'exempt' ? 'exempt' : rule === 'force_ai' ? 'force-ai' : 'default'}`;
    ruleBtn.title = nextTitle;
    ruleBtn.setAttribute('aria-label', nextTitle);
    clearEl(ruleBtn);
    ruleBtn.appendChild(iconShield(12));
    if (rule === 'exempt') {
      ruleBtn.appendChild(h('span', { className: 'yt-channel-rule-badge' }, 'Exempt'));
    } else if (rule === 'force_ai') {
      ruleBtn.appendChild(h('span', { className: 'yt-channel-rule-badge' }, 'Always AI'));
    }
  }

  function openChannelRuleMenu(card, anchorBtn, channelName) {
    document.querySelectorAll('.yt-channel-rule-menu').forEach((m) => m.remove());
    if (!card || !anchorBtn || !channelName) return;

    const rules = getChannelTitleRules();
    const key = normalizeChannelRuleKey(channelName);
    const currentRule = (key && rules[key]) || 'default';

    const menu = h('div', {
      className: 'yt-channel-rule-menu',
      'data-channel': channelName,
      onmousedown: (e) => e.stopPropagation(),
      onclick: (e) => e.stopPropagation()
    });

    const items = [
      { id: 'default', label: 'Default (Auto AI / Yield DeArrow)' },
      { id: 'exempt', label: `Exempt "${channelName.slice(0, 22)}"` },
      { id: 'force_ai', label: `Always AI for "${channelName.slice(0, 22)}"` }
    ];

    for (const item of items) {
      const btn = h(
        'button',
        {
          type: 'button',
          className: `yt-channel-rule-option ${currentRule === item.id ? 'active' : ''}`,
          'data-rule': item.id,
          onclick: (e) => {
            e.preventDefault();
            e.stopPropagation();
            setChannelTitleRule(channelName, item.id);
            menu.remove();
            announceLive(`Channel rule for ${channelName} set to ${item.id}`);
          }
        },
        item.label
      );
      menu.appendChild(btn);
    }

    anchorBtn.insertAdjacentElement('afterend', menu);
    const closeMenu = (ev) => {
      if (!menu.contains(ev.target) && ev.target !== anchorBtn && !anchorBtn.contains(ev.target)) {
        menu.remove();
        document.removeEventListener('click', closeMenu, true);
      }
    };
    setTimeout(() => document.addEventListener('click', closeMenu, true), 20);
  }

  function processFeedCard(card, scanContext = null) {
    if (!card || isNestedFeedCard(card)) return;
    ensureFeedStylesInjected();
    const videoId = getCardVideoId(card);
    if (!videoId) return;
    if (processedFeedCards.has(card) && card.dataset.ytaisVideoId === videoId) return;
    if (processedFeedCards.has(card) && card.dataset.ytaisVideoId !== videoId) {
      resetRecycledFeedCardState(card);
    }

    const titleEl = getCardTitleElement(card);
    if (!titleEl) return;

    const classification = inspectCardDeArrowDom(card, titleEl);
    const rawAttrTitle = titleEl.getAttribute('title') || titleEl.closest?.('h3[title]')?.getAttribute?.('title') || '';
    const cleanVisible = getTitleCleanText(titleEl);
    const originalTitle = dedupeAdjacentTitleDuplicate(
      classification.detectedOriginalTitle || rawAttrTitle || cleanVisible
    );
    if (!originalTitle) return;

    const mountAnchor = getCardButtonMountAnchor(titleEl, card) || titleEl;
    const btnParent = mountAnchor.parentElement;
    if (!btnParent) return;

    processedFeedCards.add(card);
    card.dataset.ytaisProcessed = 'true';
    card.dataset.ytaisVideoId = videoId;

    const channelName = getCardChannelName(card);
    if (channelName) card.dataset.ytaisChannelName = channelName;
    const cardIsAiTagged = isVideoTaggedAiGenerated(videoId, card);
    syncCardAiSyntheticThumbLabel(card, cardIsAiTagged);
    card._originalTitle = originalTitle;

    const isMusic = isMusicVideo(card, originalTitle, channelName);
    if (isMusic) {
      card.dataset.ytaisMusicExempt = 'true';
      card._currentTitleMode = 'original';
      if (!card.querySelector('.yt-music-exempt-icon')) {
        const musicBadge = h(
          'button',
          {
            type: 'button',
            className: 'yt-music-exempt-icon',
            'data-video-id': videoId,
            'aria-label': 'Music video — click to generate AI summary title',
            title: 'Music video (exempt from title replacement) — Click to manually generate AI summary title',
            onmousedown: (e) => e.stopPropagation(),
            onpointerdown: (e) => e.stopPropagation(),
            onclick: async (e) => {
              e.preventDefault();
              e.stopPropagation();
              if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
              try {
                await toggleCardTitle(card, true);
              } catch (err) {
                logAsyncUiError('toggleCardTitle(music)', err);
              }
            }
          },
          iconMusic(14)
        );
        if (mountAnchor.nextSibling) {
          btnParent.insertBefore(musicBadge, mountAnchor.nextSibling);
        } else {
          btnParent.appendChild(musicBadge);
        }
      }
      return;
    }

    const dearrowContainer = getDeArrowTitleContainer(card, titleEl);
    const deArrowActive = classification.hasDeArrowTitle;
    let dearrowSameAsOriginal = false;
    let canCompareCard = false;
    if (deArrowActive) {
      card._dearrowTitle = classification.detectedDeArrowTitle || cleanVisible || originalTitle;
      if (classification.detectedOriginalTitle) {
        card._originalTitle = classification.detectedOriginalTitle;
      } else if (rawAttrTitle && cleanVisible && rawAttrTitle !== cleanVisible) {
        card._originalTitle = dedupeAdjacentTitleDuplicate(rawAttrTitle);
      }
      card.dataset.ytaisDearrow = 'true';
      canCompareCard = hasComparableDeArrowOriginal(card, classification, rawAttrTitle);
      card._hasComparableDearrowPair = canCompareCard;
      if (canCompareCard) {
        const cachedComp = getCachedDeArrowComparison(card._originalTitle, card._dearrowTitle);
        dearrowSameAsOriginal = cachedComp
          ? cachedComp.sameAsOriginal
          : isDeArrowTitleSameAsOriginal(card._originalTitle, card._dearrowTitle);
      } else {
        dearrowSameAsOriginal = false;
      }
      card._dearrowSameAsOriginal = dearrowSameAsOriginal;
      card.dataset.ytaisDearrowSameAsOrig = dearrowSameAsOriginal ? 'true' : 'false';
    }

    const altTitleMode =
      scanContext && scanContext.altTitleMode
        ? scanContext.altTitleMode
        : getAltTitleMode();
    const altEnabled =
      scanContext && typeof scanContext.altTitlesEnabled === 'boolean'
        ? scanContext.altTitlesEnabled
        : altTitleMode === 'on';
    const channelRules =
      scanContext && scanContext.channelRules ? scanContext.channelRules : getChannelTitleRules();

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: altEnabled,
      altTitleMode,
      isMusic,
      hasDeArrowTitle: deArrowActive,
      dearrowSameAsOriginal,
      channelName,
      channelRules,
      manualOverride: null
    });
    const initialDisplayMode = deArrowActive && !classification.isShowingOriginalOverlay ? 'dearrow' : 'original';
    card._currentTitleMode = initialDisplayMode;
    card.dataset.ytaisChannelRule = decision.rule;
    if (deArrowActive && canCompareCard && card._dearrowTitle && card._originalTitle) {
      scheduleDeArrowDecisionCheckForCard(card, scanContext);
    }

    let switchBtn = card.querySelector('.yt-alt-title-btn');
    if (!switchBtn) {
      switchBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-alt-title-btn',
          'data-video-id': videoId,
          'aria-label': 'Toggle alternative title',
          onmousedown: (e) => e.stopPropagation(),
          onpointerdown: (e) => e.stopPropagation(),
          onclick: async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            try {
              await toggleCardTitle(card);
            } catch (err) {
              logAsyncUiError('toggleCardTitle', err);
            }
          }
        }
      );
      updateSwitchButtonUI(switchBtn, initialDisplayMode, deArrowActive);

      if (dearrowContainer && dearrowContainer.parentElement === btnParent) {
        if (dearrowContainer.nextSibling) {
          btnParent.insertBefore(switchBtn, dearrowContainer.nextSibling);
        } else {
          btnParent.appendChild(switchBtn);
        }
      } else if (mountAnchor.nextSibling) {
        if (mountAnchor.nextSibling === dearrowContainer && dearrowContainer?.nextSibling) {
          btnParent.insertBefore(switchBtn, dearrowContainer.nextSibling);
        } else if (mountAnchor.nextSibling === dearrowContainer) {
          btnParent.appendChild(switchBtn);
        } else {
          btnParent.insertBefore(switchBtn, mountAnchor.nextSibling);
        }
      } else {
        btnParent.appendChild(switchBtn);
      }
    }

    let regenBtn = card.querySelector('.yt-regen-title-btn');
    if (!regenBtn) {
      regenBtn = h(
        'button',
        {
          type: 'button',
          className: 'yt-regen-title-btn',
          'data-video-id': videoId,
          'aria-label': 'Regenerate AI video title',
          title: 'Regenerate AI video title',
          onmousedown: (e) => e.stopPropagation(),
          onpointerdown: (e) => e.stopPropagation(),
          onclick: async (e) => {
            e.preventDefault();
            e.stopPropagation();
            if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
            try {
              await regenerateCardTitle(card);
            } catch (err) {
              logAsyncUiError('regenerateCardTitle', err);
            }
          }
        },
        iconRefresh(12)
      );
      switchBtn.insertAdjacentElement('afterend', regenBtn);
    }

    if (channelName && !card.querySelector('.yt-channel-rule-btn')) {
      const ruleBtn = h('button', {
        type: 'button',
        className: 'yt-channel-rule-btn default',
        'data-video-id': videoId,
        'data-channel': channelName,
        onmousedown: (e) => e.stopPropagation(),
        onpointerdown: (e) => e.stopPropagation(),
        onclick: (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
          openChannelRuleMenu(card, ruleBtn, channelName);
        }
      });
      updateChannelRuleButtonUI(ruleBtn, decision.rule, channelName);
      (regenBtn || switchBtn).insertAdjacentElement('afterend', ruleBtn);
    }

    if (decision.shouldAutoFetchAi) {
      const hasCached = Boolean(card._aiTitle || getCachedAltTitle(videoId));
      const hasTxOrMock = Boolean(
        transcriptCache.has(videoId) || (typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId])
      );
      const isExplicit = !scanContext || !scanContext.fromBackgroundScan;
      const fetchGate = shouldDeferBackgroundAltTitleFetch({
        isExplicitCall: isExplicit,
        hasCachedAltTitle: hasCached,
        hasTranscriptInMemoryOrMock: hasTxOrMock,
        pageLoadSettled,
        isIntersectingViewport: scanContext?.isIntersectingViewport
      });

      if (fetchGate.action === 'fetch_now') {
        card._ytaisAutoFetchStarted = true;
        Promise.resolve(applyAiTitleToCard(card, false, scanContext)).catch((err) =>
          logAsyncUiError('applyAiTitleToCard(processFeedCard)', err)
        );
      } else if (fetchGate.action === 'defer_until_load') {
        deferredLoadCards.add(card);
        schedulePageLoadSettle();
      } else if (fetchGate.action === 'observe_visibility') {
        observeCardVisibility(card);
      }
    }
  }

  function updateSwitchButtonUI(switchBtn, mode, isDeArrow) {
    if (!switchBtn) return;
    const nextTitle =
      mode === 'ai'
        ? (isDeArrow
            ? 'Showing AI summary title & video frame (Click to switch to DeArrow title & thumbnail)'
            : 'Showing AI summary title & video frame (Click to switch to original title & thumbnail)')
        : mode === 'dearrow'
          ? 'Showing DeArrow title & thumbnail (Click to switch to AI summary title & video frame)'
          : 'Showing original title & thumbnail (Click to switch to AI summary title & video frame)';
    if (switchBtn.dataset?.ytaisBtnMode === mode && switchBtn.title === nextTitle && switchBtn.firstChild) {
      return;
    }
    if (switchBtn.dataset) switchBtn.dataset.ytaisBtnMode = mode;
    clearEl(switchBtn);
    if (mode === 'ai') {
      switchBtn.appendChild(iconSparkle(13));
      switchBtn.className = 'yt-alt-title-btn active';
    } else if (mode === 'dearrow') {
      switchBtn.appendChild(iconBolt(13));
      switchBtn.className = 'yt-alt-title-btn dearrow';
    } else {
      switchBtn.appendChild(iconDocument(13));
      switchBtn.className = 'yt-alt-title-btn original';
    }
    switchBtn.title = nextTitle;
  }

  function setCardTitleText(card, titleEl, newText) {
    if (!titleEl) return;
    const cleanText = dedupeAdjacentTitleDuplicate(newText);
    if (card) {
      card._ytaisMutatingTitle = true;
      card._ytaisSelfMutatedTs = Date.now();
    }
    try {
      const target = getTitleTextTarget(titleEl) || titleEl;
      if (target) {
        const nodeHasControl = (node) =>
          Boolean(
            node &&
              node.nodeType === 1 &&
              (isTitleControlElement(node) ||
                node.querySelector?.(
                  '.cbShowOriginal, .cbTitleButtonContainer, .cbTitleButton, .dearrow-title-container, .yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-music-exempt-icon, .yt-dearrow-original-sibling'
                ))
          );

        const fmtParent = target.parentElement;
        if (fmtParent && fmtParent.tagName?.toLowerCase() === 'yt-formatted-string') {
          for (const child of Array.from(fmtParent.childNodes || [])) {
            if (child === target) continue;
            if (child.nodeType === 3) {
              child.textContent = '';
            } else if (child.nodeType === 1 && !nodeHasControl(child)) {
              child.textContent = '';
            }
          }
        }

        const preservedControls = Array.from(target.childNodes || []).filter(nodeHasControl);
        if (target.childNodes?.length === 1 && target.firstChild?.nodeType === 3) {
          target.firstChild.nodeValue = cleanText;
        } else if (preservedControls.length > 0) {
          let updatedPrimaryText = false;
          for (const child of Array.from(target.childNodes || [])) {
            if (nodeHasControl(child)) continue;
            if (child.nodeType === 3) {
              if (!updatedPrimaryText) {
                child.nodeValue = cleanText;
                updatedPrimaryText = true;
              } else {
                child.nodeValue = '';
              }
            } else if (child.nodeType === 1) {
              child.textContent = '';
            }
          }
          if (!updatedPrimaryText) {
            const textNode = document.createTextNode(cleanText);
            target.insertBefore(textNode, preservedControls[0] || target.firstChild || null);
          }
        } else {
          target.textContent = cleanText;
        }
      }
    } finally {
      if (card) {
        card._ytaisMutatingTitle = false;
        card._ytaisSelfMutatedTs = Date.now();
      }
    }
  }

  function revertCardToNonAiTitle(card, allowMusicManual = false) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return;
    card._ytaisTitleOpSeq = (card._ytaisTitleOpSeq || 0) + 1;
    card._ytaisThumbOpSeq = (card._ytaisThumbOpSeq || 0) + 1;
    const titleEl = getCardTitleElement(card);
    const switchBtn = card.querySelector('.yt-alt-title-btn');
    const regenBtn = card.querySelector('.yt-regen-title-btn');
    const musicIcon = card.querySelector('.yt-music-exempt-icon');
    if (switchBtn) switchBtn.classList.remove('loading');
    if (regenBtn) regenBtn.classList.remove('loading');
    if (musicIcon) musicIcon.classList.remove('loading');
    if (!titleEl) {
      restoreOriginalThumbnailOnCard(card);
      return;
    }
    const domInfo = getDeArrowDomElements(card, false);
    const classification = inspectCardDeArrowDom(card, titleEl);
    const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || classification.hasDeArrowTitle);
    if (isDeArrow) {
      card.dataset.ytaisDearrow = 'true';
      const dearrowEl = getDeArrowTitleContainer(card, titleEl);
      if (dearrowEl && !dearrowEl.classList?.contains('cbCustomTitle') && dearrowEl.style?.display === 'none') {
        dearrowEl.style.display = '';
      }
      if (classification.detectedDeArrowTitle && classification.detectedDeArrowTitle !== card._aiTitle) {
        card._dearrowTitle = classification.detectedDeArrowTitle;
      }
    }
    const revertTitle = dedupeAdjacentTitleDuplicate(
      isDeArrow ? (card._dearrowTitle || card._originalTitle) : card._originalTitle
    );

    let writeEl = titleEl;
    if (isDeArrow && domInfo.cbCustomTitleEl) {
      card._ytaisMutatingTitle = true;
      card._ytaisSelfMutatedTs = Date.now();
      try {
        if (domInfo.cbCustomTitleEl.style?.display === 'none') {
          domInfo.cbCustomTitleEl.style.display = '';
        }
        if (domInfo.originalTitleEl && domInfo.originalTitleEl !== domInfo.cbCustomTitleEl) {
          domInfo.originalTitleEl.style.display = 'none';
        }
        if (domInfo.showOriginalImg) {
          domInfo.showOriginalImg.classList.remove('cbOriginalShown');
        }
        if (domInfo.showOriginalBtn && domInfo.showOriginalBtn.title?.includes('Show Formatted')) {
          domInfo.showOriginalBtn.title = 'Show Original Details';
        }
      } finally {
        card._ytaisMutatingTitle = false;
        card._ytaisSelfMutatedTs = Date.now();
      }
      writeEl = domInfo.cbCustomTitleEl;
    }

    const currentDisplayed = getTitleCleanText(writeEl);
    if (revertTitle && currentDisplayed !== revertTitle) {
      setCardTitleText(card, writeEl, revertTitle);
    }
    if (revertTitle && (!writeEl.title || writeEl.title.startsWith('[AI Summary Title]'))) {
      writeEl.title = revertTitle;
    }
    card._userChoseAi = false;
    card._currentTitleMode = isDeArrow ? 'dearrow' : 'original';
    restoreOriginalThumbnailOnCard(card);
    if (switchBtn) {
      updateSwitchButtonUI(switchBtn, card._currentTitleMode, isDeArrow);
    }
    if (musicIcon) {
      musicIcon.classList.remove('active');
      musicIcon.title = 'Music video (exempt from title replacement) — Click to manually generate AI summary title';
    }
  }

  async function applyAiTitleToCard(
    card,
    forceManual = false,
    scanContext = null,
    allowMusicManual = false,
    regenOptions = null
  ) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return null;
    const videoId = card.dataset.ytaisVideoId;
    if (!videoId) return null;

    const targetVideoId = videoId;
    const opSeq = (card._ytaisTitleOpSeq = (card._ytaisTitleOpSeq || 0) + 1);
    const isCardOpCurrent = () =>
      Boolean(
        card &&
          card.isConnected &&
          card.dataset?.ytaisVideoId === targetVideoId &&
          card._ytaisTitleOpSeq === opSeq
      );

    const titleEl = getCardTitleElement(card);
    if (!titleEl) return null;

    const channelName = card.dataset.ytaisChannelName || getCardChannelName(card);
    const cardClassification = inspectCardDeArrowDom(card, titleEl);
    const isDeArrowCheck = Boolean(card.dataset.ytaisDearrow === 'true' || cardClassification.hasDeArrowTitle);
    const rawCardAttr =
      titleEl?.getAttribute?.('title') || titleEl?.closest?.('h3[title]')?.getAttribute?.('title') || '';
    const canCompareCard = isDeArrowCheck && hasComparableDeArrowOriginal(card, cardClassification, rawCardAttr);
    const cardSameAsOrig = Boolean(
      canCompareCard &&
        (typeof card._dearrowSameAsOriginal === 'boolean'
          ? card._dearrowSameAsOriginal
          : isDeArrowTitleSameAsOriginal(card._originalTitle || '', card._dearrowTitle || ''))
    );
    const initAltMode =
      scanContext && scanContext.altTitleMode
        ? scanContext.altTitleMode
        : getAltTitleMode();
    const initAltEnabled =
      scanContext && typeof scanContext.altTitlesEnabled === 'boolean'
        ? scanContext.altTitlesEnabled
        : initAltMode === 'on';
    const initRules =
      scanContext && scanContext.channelRules ? scanContext.channelRules : getChannelTitleRules();

    const decision = resolveAutoTitleDecision({
      altTitlesEnabled: initAltEnabled,
      altTitleMode: initAltMode,
      isMusic: false,
      hasDeArrowTitle: isDeArrowCheck,
      dearrowSameAsOriginal: cardSameAsOrig,
      channelName,
      channelRules: initRules,
      manualOverride: forceManual ? 'ai' : null
    });

    if (!forceManual) {
      if (!decision.shouldAutoFetchAi) {
        if (isDeArrowCheck) syncDeArrowState(card);
        return null;
      }
      if (card._userManualOriginal) return null;
    }

    const bypassCache = Boolean(regenOptions && regenOptions.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(regenOptions && regenOptions.variantIndex) || 0));
    let aiTitle = bypassCache ? null : (card._aiTitle || getCachedAltTitle(videoId));
    const isAiTagged = isVideoTaggedAiGenerated(videoId, card);
    if (aiTitle && isAiTagged) {
      aiTitle = applyAiMadePrefix(aiTitle, true);
    }
    if (!aiTitle) {
      if (
        !forceManual &&
        altTitleFailureReasons.get(videoId) === 'no_key' &&
        getStoredKeys().filter((k) => k && k.key).length === 0 &&
        !transcriptCache.has(videoId) &&
        !(typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId]) &&
        !getCachedSummaryTextForAltTitle(videoId)
      ) {
        return null;
      }
      const switchBtn = card.querySelector('.yt-alt-title-btn');
      const regenBtn = card.querySelector('.yt-regen-title-btn');
      const musicIcon = card.querySelector('.yt-music-exempt-icon');
      if (switchBtn) switchBtn.classList.add('loading');
      if (regenBtn) regenBtn.classList.add('loading');
      if (musicIcon) musicIcon.classList.add('loading');
      try {
        aiTitle = await generateAlternativeTitle(videoId, card._originalTitle || getTitleCleanText(titleEl), {
          cardEl: card,
          isAiGenerated: isAiTagged,
          bypassCache,
          variantIndex,
          signal: regenOptions?.signal || null
        });
      } finally {
        if (card._ytaisTitleOpSeq === opSeq) {
          if (switchBtn) switchBtn.classList.remove('loading');
          if (regenBtn) regenBtn.classList.remove('loading');
          if (musicIcon) musicIcon.classList.remove('loading');
        }
      }
    }

    if (!isCardOpCurrent()) return null;

    if (!forceManual) {
      const postClass = inspectCardDeArrowDom(card, titleEl);
      const postDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || postClass.hasDeArrowTitle);
      const canComparePostCard = postDeArrow && hasComparableDeArrowOriginal(card, postClass, rawCardAttr);
      const postSameAsOrig = Boolean(
        canComparePostCard &&
          (typeof card._dearrowSameAsOriginal === 'boolean'
            ? card._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(card._originalTitle || '', card._dearrowTitle || ''))
      );
      const postDecision = resolveAutoTitleDecision({
        altTitlesEnabled: getAltTitlesEnabled(),
        altTitleMode: getAltTitleMode(),
        isMusic: false,
        hasDeArrowTitle: postDeArrow,
        dearrowSameAsOriginal: postSameAsOrig,
        channelName,
        channelRules: getChannelTitleRules(),
        manualOverride: null
      });
      if (!postDecision.shouldAutoFetchAi) {
        if (postDeArrow && isCardOpCurrent()) syncDeArrowState(card);
        return null;
      }
      if (card._userManualOriginal) return null;
    }

    if (!isCardOpCurrent()) return null;

    if (aiTitle) {
      const finalIsAi = isVideoTaggedAiGenerated(videoId, card);
      if (finalIsAi) {
        aiTitle = applyAiMadePrefix(aiTitle, true);
      }
      const domInfo = getDeArrowDomElements(card, false);
      const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || isDeArrowPresent(card, titleEl));
      card._aiTitle = aiTitle;
      card._currentTitleMode = 'ai';
      if (forceManual) card._userChoseAi = true;

      let writeEl = titleEl;
      if (isDeArrow && domInfo.cbCustomTitleEl) {
        card._ytaisMutatingTitle = true;
        card._ytaisSelfMutatedTs = Date.now();
        try {
          if (domInfo.cbCustomTitleEl.style?.display === 'none') {
            domInfo.cbCustomTitleEl.style.display = '';
          }
          if (domInfo.originalTitleEl && domInfo.originalTitleEl !== domInfo.cbCustomTitleEl) {
            domInfo.originalTitleEl.style.display = 'none';
          }
        } finally {
          card._ytaisMutatingTitle = false;
          card._ytaisSelfMutatedTs = Date.now();
        }
        writeEl = domInfo.cbCustomTitleEl;
      }

      setCardTitleText(card, writeEl, aiTitle);
      const baseTitle = isDeArrow ? (card._dearrowTitle || card._originalTitle || '') : (card._originalTitle || '');
      writeEl.title = `[AI Summary Title] ${aiTitle} (${isDeArrow ? 'DeArrow' : 'Original'}: ${baseTitle})`;

      const switchBtn = card.querySelector('.yt-alt-title-btn');
      if (switchBtn) {
        updateSwitchButtonUI(switchBtn, 'ai', isDeArrow);
      }
      const musicIcon = card.querySelector('.yt-music-exempt-icon');
      if (musicIcon) {
        musicIcon.classList.add('active');
        musicIcon.title = 'Music video (exempt from title replacement) — Showing AI summary title (Click to revert)';
      }

      Promise.resolve(
        applyPairedAiThumbnailForCard(
          card,
          videoId,
          card._originalTitle || baseTitle,
          aiTitle,
          regenOptions
        )
      ).catch((err) => logAsyncUiError('applyPairedAiThumbnailForCard', err));
      return aiTitle;
    } else {
      const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || isDeArrowPresent(card, titleEl));
      const fallbackMode = isDeArrow ? 'dearrow' : 'original';
      card._currentTitleMode = fallbackMode;
      restoreOriginalThumbnailOnCard(card);
      const switchBtn = card.querySelector('.yt-alt-title-btn');
      if (switchBtn) {
        updateSwitchButtonUI(switchBtn, fallbackMode, isDeArrow);
      }
      if (forceManual) {
        const failReason = altTitleFailureReasons.get(videoId) || (getStoredKeys().length === 0 ? 'no_key' : 'no_captions');
        const msg =
          failReason === 'no_key'
            ? 'Cannot generate AI title: no Gemini API key configured and video has no accessible captions.'
            : failReason === 'api_error'
              ? 'Could not generate AI title: Gemini API request failed for this video.'
              : failReason === 'same_as_original'
                ? 'Original title already matches the factual summary title.'
                : 'Could not generate AI title: no captions or video metadata available.';
        showGlobalToast(msg, 3600);
        announceLive(msg);
      }
      return null;
    }
  }

  async function toggleCardTitle(card, allowMusicManual = false) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return;
    const titleEl = getCardTitleElement(card);
    if (!titleEl) return;

    const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || isDeArrowPresent(card, titleEl));
    const currentMode = card._currentTitleMode || (isDeArrow ? 'dearrow' : 'original');

    if (currentMode === 'ai') {
      card._userManualOriginal = true;
      revertCardToNonAiTitle(card, allowMusicManual);
    } else {
      card._userManualOriginal = false;
      await applyAiTitleToCard(card, true, null, allowMusicManual);
    }
  }

  async function regenerateCardTitle(card, allowMusicManual = false) {
    if (!card || (card.dataset.ytaisMusicExempt === 'true' && !allowMusicManual)) return null;
    const videoId = card.dataset.ytaisVideoId || getCardVideoId(card);
    if (!videoId) return null;
    deleteCachedAltTitle(videoId);
    delete card._aiTitle;
    delete card._aiFrameSelection;
    invalidateFrameSelectionCacheForVideo(videoId);
    card._regenTitleSeq = (card._regenTitleSeq || 0) + 1;
    card._userManualOriginal = false;
    const appliedTitle = await applyAiTitleToCard(card, true, null, allowMusicManual, {
      bypassCache: true,
      variantIndex: card._regenTitleSeq
    });
    if (
      appliedTitle &&
      card.isConnected &&
      card.dataset.ytaisVideoId === videoId &&
      card._aiTitle === appliedTitle
    ) {
      const openWin = activeWindows.get(videoId);
      if (openWin && !openWin.closed && openWin.videoId === videoId) {
        openWin.aiTitle = appliedTitle;
        openWin.titleDisplayMode = 'ai';
        openWin.syncHeaderTitleDom();
        openWin.commit(true);
      }
      announceLive('Regenerated AI video title');
    }
    return appliedTitle || null;
  }

  function refreshAllFeedCardTitles() {
    const mode = getAltTitleMode();
    const enabled = mode === 'on';
    const channelRules = getChannelTitleRules();
    const scanContext = { altTitlesEnabled: enabled, altTitleMode: mode, channelRules, fromBackgroundScan: false };
    const cards = document.querySelectorAll('[data-ytais-processed="true"]');
    for (const card of cards) {
      if (card.dataset.ytaisMusicExempt === 'true') continue;
      const titleEl = getCardTitleElement(card);
      const channelName = card.dataset.ytaisChannelName || getCardChannelName(card);
      const cardClass = inspectCardDeArrowDom(card, titleEl);
      const isDeArrow = Boolean(card.dataset.ytaisDearrow === 'true' || cardClass.hasDeArrowTitle);
      const cardRawAttr =
        titleEl?.getAttribute?.('title') || titleEl?.closest?.('h3[title]')?.getAttribute?.('title') || '';
      const canCompareRefresh = isDeArrow && hasComparableDeArrowOriginal(card, cardClass, cardRawAttr);
      const cardSameAsOrig = Boolean(
        canCompareRefresh &&
          (typeof card._dearrowSameAsOriginal === 'boolean'
            ? card._dearrowSameAsOriginal
            : isDeArrowTitleSameAsOriginal(card._originalTitle || '', card._dearrowTitle || ''))
      );
      const decision = resolveAutoTitleDecision({
        altTitlesEnabled: enabled,
        altTitleMode: mode,
        isMusic: false,
        hasDeArrowTitle: isDeArrow,
        dearrowSameAsOriginal: cardSameAsOrig,
        channelName,
        channelRules,
        manualOverride: null
      });
      card.dataset.ytaisChannelRule = decision.rule;
      const ruleBtn = card.querySelector('.yt-channel-rule-btn');
      if (ruleBtn) updateChannelRuleButtonUI(ruleBtn, decision.rule, channelName);

      card._userManualOriginal = false;
      if (decision.shouldAutoFetchAi) {
        if (card._currentTitleMode !== 'ai') {
          Promise.resolve(applyAiTitleToCard(card, false, scanContext)).catch((err) =>
            logAsyncUiError('applyAiTitleToCard(refreshAll)', err)
          );
        }
      } else {
        if (card._currentTitleMode === 'ai') {
          revertCardToNonAiTitle(card);
        }
      }
    }
    if (typeof document !== 'undefined') {
      const watchTitleScope = getWatchPageTitleScope();
      if (watchTitleScope) {
        const watchClass = inspectScopeDeArrowDom(watchTitleScope, watchTitleScope, true);
        const hasDeArrowWatch = Boolean(watchTitleScope.dataset?.ytaisDearrow === 'true' || watchClass.hasDeArrowTitle);
        const canCompareRefreshWatch = hasDeArrowWatch && hasComparableDeArrowOriginal(watchTitleScope, watchClass, '');
        const watchSameAsOrig = Boolean(
          canCompareRefreshWatch &&
            (typeof watchTitleScope._dearrowSameAsOriginal === 'boolean'
              ? watchTitleScope._dearrowSameAsOriginal
              : isDeArrowTitleSameAsOriginal(watchTitleScope._originalTitle || '', watchTitleScope._dearrowTitle || ''))
        );
        const wDecision = resolveAutoTitleDecision({
          altTitlesEnabled: enabled,
          altTitleMode: mode,
          isMusic: false,
          hasDeArrowTitle: hasDeArrowWatch,
          dearrowSameAsOriginal: watchSameAsOrig,
          channelName: '',
          channelRules,
          manualOverride: null
        });
        watchTitleScope._userManualOriginal = false;
        if (wDecision.shouldAutoFetchAi) {
          if (watchTitleScope._currentTitleMode !== 'ai') {
            Promise.resolve(applyAiTitleToWatchPage(watchTitleScope, false)).catch((err) =>
              logAsyncUiError('applyAiTitleToWatchPage(refreshAll)', err)
            );
          }
        } else if (watchTitleScope._currentTitleMode === 'ai') {
          revertWatchPageToNonAiTitle(watchTitleScope);
        }
      }
    }
  }

  const FEED_CARD_SELECTOR =
    'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytd-reel-item-renderer';
  const FEED_RELEVANT_NODE_SELECTOR =
    'ytd-rich-item-renderer, ytd-video-renderer, ytd-grid-video-renderer, ytd-compact-video-renderer, yt-lockup-view-model, ytd-reel-item-renderer, ytd-watch-metadata, .cbCustomTitle, .cbTitleButtonContainer, .cbShowOriginal, .dearrow-title-container, [data-dearrow-title]';
  const FEED_NOISE_CLOSEST_SELECTOR =
    '#movie_player, ytd-player, .ytp-chrome-bottom, .ytp-time-display, yt-live-chat-app, #chat-container, .ytp-tooltip, .ytp-caption-window-container';
  const FEED_TITLE_DEARROW_CLOSEST_SELECTOR =
    '#video-title, #video-title-link, .yt-lockup-metadata-view-model__title, .ytLockupMetadataViewModelTitle, .yt-lockup-metadata-view-model-wiz__title, ytd-watch-metadata #title, #movie-title, .cbCustomTitle, .cbTitleButtonContainer, .cbShowOriginal, .cbShowOriginalImage, .dearrow-title-container, [data-dearrow-title]';

  let feedScanCount = 0;
  let pageLoadSettled = false;
  let pageLoadSettleScheduled = false;
  const deferredLoadCards = new Set();
  const observedVisibilityCards = new WeakSet();
  const observedTargetToCard = new WeakMap();
  let cardVisibilityObserver = null;

  function isCardNearViewport(card, marginPx = 250) {
    if (!card || !card.isConnected || typeof card.getBoundingClientRect !== 'function') return false;
    let rect = card.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) {
      const inner =
        getCardTitleElement(card) ||
        card.querySelector('a#thumbnail, yt-thumbnail-view-model, #content, .yt-lockup-view-model, #video-title, h3');
      if (inner && typeof inner.getBoundingClientRect === 'function') {
        rect = inner.getBoundingClientRect();
      }
    }
    if (rect.width === 0 && rect.height === 0) return false;
    const vh = typeof window !== 'undefined' && window.innerHeight ? window.innerHeight : 800;
    return rect.bottom >= -marginPx && rect.top <= vh + marginPx;
  }

  function scheduleIdleWork(fn, timeoutMs = 250) {
    if (typeof requestIdleCallback === 'function') {
      requestIdleCallback(fn, { timeout: timeoutMs });
    } else {
      setTimeout(fn, 0);
    }
  }

  function pickVisibleObserveTarget(card) {
    if (!card || typeof card.getBoundingClientRect !== 'function') return card;
    const candidates = [
      card,
      card.querySelector('a#thumbnail'),
      card.querySelector('yt-thumbnail-view-model'),
      card.querySelector('.yt-lockup-view-model'),
      card.querySelector('#content'),
      getCardTitleElement(card)
    ];
    for (const el of candidates) {
      if (!el || typeof el.getBoundingClientRect !== 'function') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 || r.height > 0) return el;
    }
    return getCardTitleElement(card) || card;
  }

  function flushDeferredLoadCards() {
    if (deferredLoadCards.size === 0) return;
    const altTitleMode = getAltTitleMode();
    const altEnabled = altTitleMode === 'on';
    const channelRules = getChannelTitleRules();
    const batch = Array.from(deferredLoadCards);
    deferredLoadCards.clear();
    for (const card of batch) {
      if (!card || !card.isConnected) continue;
      if (!altEnabled) continue;
      const inView = isCardNearViewport(card, 250);
      const scanCtx = {
        altTitlesEnabled: altEnabled,
        altTitleMode,
        channelRules,
        fromBackgroundScan: true,
        isIntersectingViewport: inView
      };
      if (inView) {
        card._ytaisAutoFetchStarted = true;
        Promise.resolve(applyAiTitleToCard(card, false, scanCtx)).catch((err) =>
          logAsyncUiError('applyAiTitleToCard(flushDeferred)', err)
        );
      } else {
        observeCardVisibility(card, scanCtx);
      }
    }
  }

  function runVisibleUnfetchedCardSweep() {
    if (!pageLoadSettled) return;
    const altTitleMode = getAltTitleMode();
    const altEnabled = altTitleMode === 'on';
    if (!altEnabled) return;
    const channelRules = getChannelTitleRules();
    const cards = document.querySelectorAll(FEED_CARD_SELECTOR);
    for (let i = 0; i < cards.length; i++) {
      const c = getCanonicalFeedCard(cards[i]) || cards[i];
      if (!c || !c.isConnected || isNestedFeedCard(c)) continue;
      if (!processedFeedCards.has(c)) {
        if (isCardNearViewport(c, 250)) {
          processFeedCard(c, {
            altTitlesEnabled: altEnabled,
            altTitleMode,
            channelRules,
            fromBackgroundScan: true,
            isIntersectingViewport: true
          });
        }
        continue;
      }
      if (c.dataset.ytaisMusicExempt === 'true' || c._ytaisAutoFetchStarted || c._userManualOriginal) continue;
      if (c._currentTitleMode === 'ai' || c._aiTitle) continue;
      if (!isCardNearViewport(c, 250)) continue;
      c._ytaisAutoFetchStarted = true;
      Promise.resolve(
        applyAiTitleToCard(c, false, {
          altTitlesEnabled: altEnabled,
          altTitleMode,
          channelRules,
          fromBackgroundScan: true,
          isIntersectingViewport: true
        })
      ).catch((err) => logAsyncUiError('applyAiTitleToCard(visibleSweep)', err));
    }
  }

  function markPageLoadSettled() {
    if (pageLoadSettled) return;
    pageLoadSettled = true;
    flushDeferredLoadCards();
    setTimeout(() => runVisibleUnfetchedCardSweep(), 450);
  }

  function schedulePageLoadSettle() {
    if (pageLoadSettled || pageLoadSettleScheduled) return;
    pageLoadSettleScheduled = true;
    const triggerSettle = () => {
      scheduleIdleWork(() => markPageLoadSettled(), 300);
    };
    if (typeof document === 'undefined' || document.readyState === 'complete') {
      triggerSettle();
    } else if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      window.addEventListener('load', triggerSettle, { once: true });
      setTimeout(() => markPageLoadSettled(), 1200);
    } else {
      markPageLoadSettled();
    }
  }

  function ensureCardVisibilityObserver() {
    if (cardVisibilityObserver || typeof IntersectionObserver === 'undefined') return cardVisibilityObserver;
    cardVisibilityObserver = new IntersectionObserver(
      (entries) => {
        let scanCtx = null;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const observedEl = entry.target;
          const card = observedTargetToCard.get(observedEl) || observedEl;
          cardVisibilityObserver.unobserve(observedEl);
          if (!card || !card.isConnected || card.dataset.ytaisMusicExempt === 'true') continue;
          if (!scanCtx) {
            const altMode = getAltTitleMode();
            scanCtx = {
              altTitlesEnabled: altMode === 'on',
              altTitleMode: altMode,
              channelRules: getChannelTitleRules(),
              fromBackgroundScan: true,
              isIntersectingViewport: true
            };
          }
          if (scanCtx.altTitlesEnabled) {
            card._ytaisAutoFetchStarted = true;
            Promise.resolve(applyAiTitleToCard(card, false, scanCtx)).catch((err) =>
              logAsyncUiError('applyAiTitleToCard(intersectionObserver)', err)
            );
          }
        }
      },
      { root: null, rootMargin: '250px 0px', threshold: 0 }
    );
    return cardVisibilityObserver;
  }

  function observeCardVisibility(card, scanCtx = null) {
    if (!card || !card.isConnected) return;
    if (!pageLoadSettled) {
      deferredLoadCards.add(card);
      schedulePageLoadSettle();
      return;
    }
    const obs = ensureCardVisibilityObserver();
    if (!obs) {
      const altMode = getAltTitleMode();
      const ctx = scanCtx || {
        altTitlesEnabled: altMode === 'on',
        altTitleMode: altMode,
        channelRules: getChannelTitleRules(),
        fromBackgroundScan: true,
        isIntersectingViewport: true
      };
      if (ctx.altTitlesEnabled) {
        card._ytaisAutoFetchStarted = true;
        Promise.resolve(applyAiTitleToCard(card, false, ctx)).catch((err) =>
          logAsyncUiError('applyAiTitleToCard(noIntersectionObserver)', err)
        );
      }
      return;
    }
    if (!observedVisibilityCards.has(card)) {
      observedVisibilityCards.add(card);
      const observeTarget = pickVisibleObserveTarget(card);
      observedTargetToCard.set(observeTarget, card);
      obs.observe(observeTarget);
    }
  }

  function isFeedMutationRelevant(mutation) {
    if (!mutation) return false;
    const rawTarget = mutation.target;
    const targetEl = rawTarget?.nodeType === 3 ? rawTarget.parentElement : rawTarget;

    if (targetEl && typeof targetEl.closest === 'function') {
      if (targetEl.id === 'yt-ai-summary-host' || targetEl.closest('#yt-ai-summary-host, .yt-alt-title-btn, .yt-regen-title-btn, .yt-channel-rule-btn, .yt-channel-rule-menu, .yt-music-exempt-icon, .yt-topbar-launcher-btn, .yt-ai-synthetic-thumb-label, .yt-ai-frame-thumb-overlay, .yt-ai-frame-thumb-badge')) {
        return false;
      }
      const ownerCard = targetEl.closest(FEED_CARD_SELECTOR);
      if (ownerCard && ownerCard._ytaisSelfMutatedTs && Date.now() - ownerCard._ytaisSelfMutatedTs < 80) {
        return false;
      }
      const watchScope = targetEl.closest?.('ytd-watch-metadata #title');
      if (watchScope && watchScope._ytaisSelfMutatedTs && Date.now() - watchScope._ytaisSelfMutatedTs < 80) {
        return false;
      }
    }

    const inNoise = Boolean(targetEl?.closest?.(FEED_NOISE_CLOSEST_SELECTOR));
    const inTitleOrDeArrow = Boolean(targetEl?.closest?.(FEED_TITLE_DEARROW_CLOSEST_SELECTOR));

    if (mutation.type === 'attributes') {
      return isRelevantMutationSignal({
        type: 'attributes',
        attributeName: mutation.attributeName,
        inNoiseSubtree: inNoise,
        inTitleOrDeArrowSubtree: inTitleOrDeArrow
      });
    }

    if (!targetEl || typeof targetEl.closest !== 'function') return true;
    const ownerCard = targetEl.closest(FEED_CARD_SELECTOR);

    if (mutation.type === 'characterData') {
      return isRelevantMutationSignal({
        type: 'characterData',
        inNoiseSubtree: inNoise,
        inTitleOrDeArrowSubtree: inTitleOrDeArrow
      });
    }

    if (mutation.type === 'childList') {
      const addedNodes = mutation.addedNodes;
      const removedNodes = mutation.removedNodes;
      let hasTouched = false;
      let allOurs = true;

      if (addedNodes && addedNodes.length > 0) {
        hasTouched = true;
        for (let i = 0; i < addedNodes.length; i++) {
          const n = addedNodes[i];
          const cl = n?.nodeType === 1 ? n.classList : null;
          if (!cl || !(cl.contains('yt-alt-title-btn') || cl.contains('yt-regen-title-btn') || cl.contains('yt-channel-rule-btn') || cl.contains('yt-channel-rule-menu') || cl.contains('yt-music-exempt-icon') || cl.contains('yt-topbar-launcher-btn') || cl.contains('yt-ai-synthetic-thumb-label') || cl.contains('yt-ai-frame-thumb-overlay') || cl.contains('yt-ai-frame-thumb-badge'))) {
            allOurs = false;
            break;
          }
        }
      }
      if (allOurs && removedNodes && removedNodes.length > 0) {
        hasTouched = true;
        for (let i = 0; i < removedNodes.length; i++) {
          const n = removedNodes[i];
          const cl = n?.nodeType === 1 ? n.classList : null;
          if (!cl || !(cl.contains('yt-alt-title-btn') || cl.contains('yt-regen-title-btn') || cl.contains('yt-channel-rule-btn') || cl.contains('yt-channel-rule-menu') || cl.contains('yt-music-exempt-icon') || cl.contains('yt-topbar-launcher-btn') || cl.contains('yt-ai-synthetic-thumb-label') || cl.contains('yt-ai-frame-thumb-overlay') || cl.contains('yt-ai-frame-thumb-badge'))) {
            allOurs = false;
            break;
          }
        }
      }
      if (hasTouched && allOurs) {
        return false;
      }

      const inWatchMeta = Boolean(targetEl.closest('ytd-watch-metadata'));
      if (inWatchMeta && targetEl.closest('ytd-badge-supported-renderer, yt-badge-supported-renderer, yt-metadata-badge-renderer, badge-shape')) {
        return true;
      }

      if (addedNodes && addedNodes.length > 0) {
        for (let i = 0; i < addedNodes.length; i++) {
          const n = addedNodes[i];
          if (n?.nodeType === 1) {
            if (
              n.matches?.('ytd-watch-metadata') ||
              n.querySelector?.('ytd-watch-metadata') ||
              (inWatchMeta && (n.matches?.('ytd-badge-supported-renderer, yt-badge-supported-renderer, yt-metadata-badge-renderer, badge-shape') || hasAiMadeBadgeInRoot(n))) ||
              hasAiMadeBadgeInRoot(n)
            ) {
              return true;
            }
            if (n.matches?.(FEED_RELEVANT_NODE_SELECTOR) || n.querySelector?.(FEED_RELEVANT_NODE_SELECTOR)) {
              return true;
            }
          }
        }
      }
      if (inNoise && !inTitleOrDeArrow) return false;
      return Boolean(ownerCard || inTitleOrDeArrow || (inWatchMeta && Boolean(targetEl.closest('#title'))));
    }

    return false;
  }

  function observeFeedCards() {
    ensureFeedStylesInjected();
    schedulePageLoadSettle();

    if (typeof document !== 'undefined' && typeof window !== 'undefined' && !window.__ytaisDeArrowClickHooked) {
      window.__ytaisDeArrowClickHooked = true;
      document.addEventListener(
        'click',
        (ev) => {
          const cbBtn = ev.target?.closest?.('.cbShowOriginal, .cbTitleButton, .cbButton:not(.cbThumbnailButton)');
          if (!cbBtn || cbBtn.closest?.('.cbThumbnailButtonContainer')) return;
          const card = getCanonicalFeedCard(cbBtn);
          if (card) {
            if (card._currentTitleMode === 'ai') {
              ev.preventDefault();
              ev.stopPropagation();
              if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
              card.dataset.ytaisDearrow = 'true';
              card._userManualOriginal = true;
              card._userChoseAi = false;
              revertCardToNonAiTitle(card);
              announceLive('Switched to DeArrow title');
            }
            return;
          }
          const watchMetaEl = cbBtn.closest?.('ytd-watch-metadata');
          const watchTitleScope = watchMetaEl ? (watchMetaEl.querySelector('#title') || getWatchPageTitleScope()) : null;
          if (watchTitleScope && watchTitleScope._currentTitleMode === 'ai') {
            ev.preventDefault();
            ev.stopPropagation();
            if (typeof ev.stopImmediatePropagation === 'function') ev.stopImmediatePropagation();
            watchTitleScope.dataset.ytaisDearrow = 'true';
            watchTitleScope._userManualOriginal = true;
            watchTitleScope._userChoseAi = false;
            revertWatchPageToNonAiTitle(watchTitleScope);
            announceLive('Switched to DeArrow title');
          }
        },
        true
      );
    }

    const pendingCards = new Set();
    const pendingSyncCards = new Set();
    let chunkScheduled = false;

    function processBatchChunk() {
      chunkScheduled = false;
      if (pendingCards.size === 0 && pendingSyncCards.size === 0) return;

      const curAltMode = getAltTitleMode();
      const scanContext = {
        altTitlesEnabled: curAltMode === 'on',
        altTitleMode: curAltMode,
        channelRules: getChannelTitleRules(),
        fromBackgroundScan: true,
        isIntersectingViewport: false
      };

      const startTs = typeof performance !== 'undefined' ? performance.now() : Date.now();
      let processedInSlice = 0;

      if (pendingCards.size > 0) {
        const iterator = pendingCards.values();
        let next = iterator.next();
        while (!next.done) {
          const c = next.value;
          pendingCards.delete(c);
          if (c && c.isConnected && !isNestedFeedCard(c)) {
            const liveVideoId = getCardVideoId(c);
            const cardScanCtx = {
              altTitlesEnabled: scanContext.altTitlesEnabled,
              altTitleMode: scanContext.altTitleMode,
              channelRules: scanContext.channelRules,
              fromBackgroundScan: true,
              isIntersectingViewport: pageLoadSettled ? isCardNearViewport(c, 250) : false
            };
            if (!processedFeedCards.has(c) || (liveVideoId && c.dataset.ytaisVideoId !== liveVideoId)) {
              processFeedCard(c, cardScanCtx);
            } else {
              syncDeArrowState(c);
            }
          }
          processedInSlice++;
          const elapsed = (typeof performance !== 'undefined' ? performance.now() : Date.now()) - startTs;
          if (processedInSlice >= 12 && elapsed > 10 && pendingCards.size > 0) {
            chunkScheduled = true;
            scheduleIdleWork(processBatchChunk, 120);
            return;
          }
          next = iterator.next();
        }
      }

      if (pendingSyncCards.size > 0) {
        for (const sc of Array.from(pendingSyncCards)) {
          pendingSyncCards.delete(sc);
          if (sc && sc.isConnected && !isNestedFeedCard(sc)) {
            syncDeArrowState(sc);
          }
        }
      }
    }

    function enqueueAllVisibleAndExistingCards() {
      feedScanCount++;
      const cards = document.querySelectorAll(FEED_CARD_SELECTOR);
      for (let i = 0; i < cards.length; i++) {
        const canonical = getCanonicalFeedCard(cards[i]) || cards[i];
        if (!isNestedFeedCard(canonical)) pendingCards.add(canonical);
      }
      if (pendingCards.size <= 12) {
        processBatchChunk();
      } else if (!chunkScheduled) {
        chunkScheduled = true;
        scheduleIdleWork(processBatchChunk, 120);
      }
    }

    let watchMetaDirty = false;
    function collectFromMutation(m) {
      if (m.type === 'attributes') {
        const t = m.target;
        if (t?.closest?.('ytd-watch-metadata')) watchMetaDirty = true;
        const card = getCanonicalFeedCard(t);
        if (card) pendingSyncCards.add(card);
        return;
      }
      const rawTarget = m.target;
      const targetEl = rawTarget?.nodeType === 3 ? rawTarget.parentElement : rawTarget;
      if (targetEl?.closest?.('ytd-watch-metadata')) {
        watchMetaDirty = true;
      }
      const ownerCard = getCanonicalFeedCard(targetEl);
      if (ownerCard) {
        if (!processedFeedCards.has(ownerCard)) pendingCards.add(ownerCard);
        else pendingSyncCards.add(ownerCard);
      }
      if (m.type === 'childList' && m.addedNodes && m.addedNodes.length > 0) {
        for (let i = 0; i < m.addedNodes.length; i++) {
          const n = m.addedNodes[i];
          if (n?.nodeType !== 1) continue;
          if (
            n.matches?.('ytd-watch-metadata') ||
            n.querySelector?.('ytd-watch-metadata') ||
            hasAiMadeBadgeInRoot(n)
          ) {
            watchMetaDirty = true;
          }
          if (n.matches?.(FEED_CARD_SELECTOR)) {
            const canonical = getCanonicalFeedCard(n) || n;
            if (!isNestedFeedCard(canonical)) pendingCards.add(canonical);
          } else {
            const nestedCards = n.querySelectorAll?.(FEED_CARD_SELECTOR);
            if (nestedCards && nestedCards.length > 0) {
              for (let j = 0; j < nestedCards.length; j++) {
                const canonical = getCanonicalFeedCard(nestedCards[j]) || nestedCards[j];
                if (!isNestedFeedCard(canonical)) pendingCards.add(canonical);
              }
            }
          }
        }
      }
    }

    enqueueAllVisibleAndExistingCards();

    let debounceTimer = null;
    const observer = new MutationObserver((mutations) => {
      if (!Array.isArray(mutations)) return;
      let anyRelevant = false;
      for (let i = 0; i < mutations.length; i++) {
        const m = mutations[i];
        if (isFeedMutationRelevant(m)) {
          anyRelevant = true;
          collectFromMutation(m);
        }
      }
      if (!anyRelevant) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (watchMetaDirty) {
          watchMetaDirty = false;
          if (typeof syncWatchPageAiMadeBadge === 'function') syncWatchPageAiMadeBadge();
          if (typeof syncWatchPageTitle === 'function') syncWatchPageTitle();
        }
        feedScanCount++;
        if (pendingCards.size === 0 && pendingSyncCards.size === 0) {
          const cards = document.querySelectorAll(FEED_CARD_SELECTOR);
          for (let i = 0; i < cards.length; i++) {
            const c = cards[i];
            if (!processedFeedCards.has(c)) pendingCards.add(c);
          }
        }
        processBatchChunk();
      }, 180);
    });

    const rootTarget = document.body || document.documentElement;
    if (rootTarget) {
      observer.observe(rootTarget, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ['data-dearrow', 'data-dearrow-title', 'style', 'class']
      });
    }

    if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
      const onSpaNavigate = () => {
        if (typeof attachFullscreenDomObservers === 'function') attachFullscreenDomObservers();
        if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
        if (typeof updateDockHistoryTab === 'function') updateDockHistoryTab();
        if (typeof syncWatchPageAiMadeBadge === 'function') syncWatchPageAiMadeBadge();
        if (typeof syncWatchPageTitle === 'function') syncWatchPageTitle();
        setTimeout(() => {
          if (typeof attachFullscreenDomObservers === 'function') attachFullscreenDomObservers();
          if (typeof syncFullscreenDockVisibility === 'function') syncFullscreenDockVisibility();
          if (typeof updateDockHistoryTab === 'function') updateDockHistoryTab();
          if (typeof syncWatchPageAiMadeBadge === 'function') syncWatchPageAiMadeBadge();
          if (typeof syncWatchPageTitle === 'function') syncWatchPageTitle();
          enqueueAllVisibleAndExistingCards();
          runVisibleUnfetchedCardSweep();
        }, 180);
      };
      let scrollSweepTimer = null;
      const onScrollSweep = () => {
        if (scrollSweepTimer) return;
        scrollSweepTimer = setTimeout(() => {
          scrollSweepTimer = null;
          runVisibleUnfetchedCardSweep();
        }, 220);
      };
      window.addEventListener('yt-navigate-finish', onSpaNavigate);
      window.addEventListener('yt-page-data-updated', onSpaNavigate);
      window.addEventListener('popstate', onSpaNavigate);
      window.addEventListener('scroll', onScrollSweep, { passive: true });
    }
    syncWatchPageAiMadeBadge();
    syncWatchPageTitle();
  }

  const FEED_CSS = `
    .yt-alt-title-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      padding: 0;
      margin-left: 5px;
      margin-right: 2px;
      vertical-align: middle;
      flex-shrink: 0;
      position: relative;
      z-index: 10;
      pointer-events: auto;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 4px;
      color: #aaa;
      cursor: pointer;
      transition: all 0.15s ease;
      user-select: none;
      text-decoration: none;
      box-sizing: border-box;
      line-height: normal;
    }
    .yt-alt-title-btn:hover {
      background: rgba(255, 255, 255, 0.2);
      border-color: rgba(255, 255, 255, 0.35);
      color: #fff;
      transform: translateY(-1px);
    }
    .yt-alt-title-btn.active {
      background: linear-gradient(135deg, var(--yt-accent-tint, rgba(62, 166, 255, 0.25)), rgba(168, 85, 247, 0.25));
      border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.6));
      color: var(--md-sys-color-primary, #3ea6ff);
    }
    .yt-alt-title-btn.dearrow {
      background: rgba(99, 102, 241, 0.2);
      border-color: rgba(99, 102, 241, 0.5);
      color: #818cf8;
    }
    .yt-alt-title-btn.original {
      background: rgba(255, 255, 255, 0.06);
      border-color: rgba(255, 255, 255, 0.16);
      color: #888;
    }
    @keyframes yt-alt-pulse {
      0%, 100% { opacity: 0.45; transform: scale(0.95); }
      50% { opacity: 1; transform: scale(1.05); }
    }
    .yt-regen-title-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      padding: 0;
      margin-left: 3px;
      margin-right: 2px;
      vertical-align: middle;
      flex-shrink: 0;
      position: relative;
      z-index: 10;
      pointer-events: auto;
      background: rgba(255, 255, 255, 0.08);
      border: 1px solid rgba(255, 255, 255, 0.16);
      border-radius: 4px;
      color: #aaa;
      cursor: pointer;
      transition: all 0.15s ease;
      user-select: none;
      text-decoration: none;
      box-sizing: border-box;
      line-height: normal;
    }
    .yt-regen-title-btn:hover {
      background: rgba(255, 255, 255, 0.2);
      border-color: rgba(255, 255, 255, 0.35);
      color: #fff;
      transform: translateY(-1px);
    }
    .yt-regen-title-btn.loading {
      opacity: 0.8;
      pointer-events: none;
      animation: yt-alt-pulse 1s ease-in-out infinite;
    }
    .yt-regen-title-btn.loading svg {
      animation: ytSpin 0.8s linear infinite;
    }
    .yt-alt-title-btn.loading {
      opacity: 0.8;
      pointer-events: none;
      animation: yt-alt-pulse 1s ease-in-out infinite;
    }
    h3:has(> .yt-alt-title-btn),
    h3:has(> .yt-regen-title-btn),
    .yt-lockup-metadata-view-model__heading-reset:has(> .yt-alt-title-btn),
    .yt-lockup-metadata-view-model__heading-reset:has(> .yt-regen-title-btn) {
      overflow: visible !important;
      max-height: none !important;
      -webkit-line-clamp: unset !important;
    }
    .yt-music-exempt-icon {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 20px;
      height: 20px;
      padding: 0;
      margin-left: 5px;
      vertical-align: middle;
      flex-shrink: 0;
      position: relative;
      z-index: 10;
      color: #f472b6;
      background: rgba(244, 114, 182, 0.12);
      border: 1px solid rgba(244, 114, 182, 0.35);
      border-radius: 4px;
      cursor: pointer;
      opacity: 0.9;
      transition: all 0.15s ease;
    }
    .yt-music-exempt-icon:hover {
      opacity: 1;
      background: rgba(244, 114, 182, 0.24);
      transform: translateY(-1px);
    }
    .yt-music-exempt-icon.active {
      background: linear-gradient(135deg, var(--yt-accent-tint, rgba(62, 166, 255, 0.25)), rgba(244, 114, 182, 0.3));
      border-color: var(--yt-accent-border, rgba(62, 166, 255, 0.7));
      color: var(--md-sys-color-primary, #3ea6ff);
    }
    .yt-music-exempt-icon.loading {
      opacity: 0.75;
      pointer-events: none;
      animation: yt-alt-pulse 1s ease-in-out infinite;
    }
    .yt-topbar-launcher-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      margin-left: 8px;
      border-radius: 999px;
      border: 1px solid var(--yt-accent-border, rgba(163, 201, 255, 0.35));
      background: #1d2026;
      color: var(--md-sys-color-primary, #a3c9ff);
      cursor: pointer;
      vertical-align: middle;
      transition: transform 0.15s ease, background 0.15s ease, border-color 0.15s ease;
      box-shadow: 0 2px 8px rgba(0,0,0,0.25);
    }
    .yt-topbar-launcher-btn.yt-ui-light {
      background: #f3f3fa;
      color: var(--md-sys-color-primary, #2d628c);
      border-color: var(--yt-accent-border, #c3c6cf);
      box-shadow: 0 2px 8px rgba(25,28,32,0.12);
    }
    .yt-topbar-launcher-btn:hover {
      transform: scale(1.06);
      background: var(--yt-accent-tint-strong, #282a31);
    }
    .yt-topbar-launcher-btn.yt-ui-light:hover {
      background: var(--yt-accent-tint-strong, #d5e4f7);
    }
    .yt-topbar-launcher-fixed {
      position: fixed;
      top: 10px;
      left: 12px;
      z-index: 2147481999;
      margin-left: 0;
    }

    /* DeArrow Interoperability & Zero Clash Rules */
    .cbTitleButtonContainer,
    .dearrow-title-container,
    button.cbShowOriginal.cbButton,
    .cbShowOriginal {
      display: inline-flex !important;
      align-items: center !important;
      justify-content: center !important;
      vertical-align: middle !important;
      flex-shrink: 0 !important;
      position: relative !important;
      z-index: 2 !important;
      visibility: visible !important;
      opacity: 1 !important;
    }
    .cbCustomTitle {
      visibility: visible !important;
      opacity: 1 !important;
    }
    .cbTitleButtonContainer + .yt-alt-title-btn,
    .dearrow-title-container + .yt-alt-title-btn,
    .cbShowOriginal + .yt-alt-title-btn,
    [data-dearrow] + .yt-alt-title-btn {
      margin-left: 4px !important;
    }
    .yt-alt-title-btn + .cbTitleButtonContainer,
    .yt-alt-title-btn + .dearrow-title-container,
    .yt-regen-title-btn + .cbTitleButtonContainer,
    .yt-regen-title-btn + .dearrow-title-container {
      margin-left: 4px !important;
    }
    ytd-watch-metadata #title h1 {
      display: inline-flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
    }
    .cbThumbnailButtonContainer {
      pointer-events: auto !important;
      z-index: 3 !important;
    }
    .yt-ai-frame-thumb-overlay {
      position: absolute;
      inset: 0;
      z-index: 1;
      border-radius: inherit;
      overflow: hidden;
      background-color: #0b0f17;
      pointer-events: none;
    }
    .yt-ai-frame-thumb-img {
      width: 100%;
      height: 100%;
      object-fit: cover;
      display: block;
    }
    .yt-ai-frame-thumb-badge {
      position: absolute;
      top: 8px;
      left: 8px;
      z-index: 4;
      max-width: calc(100% - 156px);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      padding: 2px 6px;
      border-radius: 4px;
      background: rgba(15, 23, 42, 0.84);
      border: 1px solid rgba(56, 189, 248, 0.42);
      color: #e0f2fe;
      font-family: "Roboto", "Arial", sans-serif;
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      line-height: 1.2;
      pointer-events: auto;
      user-select: none;
      box-sizing: border-box;
    }
    .yt-ai-frame-thumb-badge.is-most-replayed {
      background: rgba(24, 18, 8, 0.86);
      border-color: rgba(251, 191, 36, 0.55);
      color: #fef3c7;
    }
    .yt-ai-synthetic-thumb-label {
      position: absolute;
      top: 8px;
      right: 8px;
      z-index: 25;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 6px;
      border-radius: 4px;
      background-color: rgba(0, 0, 0, 0.8);
      color: #ffffff;
      font-family: "Roboto", "Arial", sans-serif;
      font-size: 12px;
      font-weight: 500;
      line-height: 1.2;
      letter-spacing: 0.3px;
      pointer-events: auto;
      cursor: help;
      user-select: none;
      white-space: nowrap;
      box-sizing: border-box;
    }
    .yt-ai-synthetic-thumb-label:hover::after,
    .yt-ai-synthetic-thumb-label:focus-visible::after {
      content: attr(data-tooltip);
      position: absolute;
      top: calc(100% + 6px);
      right: 0;
      z-index: 40;
      padding: 5px 8px;
      border-radius: 6px;
      background: rgba(15, 15, 15, 0.94);
      color: #ffffff;
      border: 1px solid rgba(255, 255, 255, 0.16);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.45);
      font-family: "Roboto", "Arial", sans-serif;
      font-size: 11px;
      font-weight: 500;
      line-height: 1.3;
      white-space: nowrap;
      pointer-events: none;
    }
    .yt-channel-rule-btn {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 20px;
      padding: 0 5px;
      margin-left: 3px;
      vertical-align: middle;
      background: rgba(255, 255, 255, 0.06);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 4px;
      color: #aaa;
      font-size: 10px;
      font-weight: 600;
      cursor: pointer;
      position: relative;
      z-index: 2;
      flex-shrink: 0;
    }
    .yt-channel-rule-btn:hover {
      background: rgba(255, 255, 255, 0.16);
      color: #fff;
    }
    .yt-channel-rule-btn.exempt {
      background: rgba(245, 158, 11, 0.16);
      border-color: rgba(245, 158, 11, 0.45);
      color: #fbbf24;
    }
    .yt-channel-rule-btn.force-ai {
      background: rgba(16, 185, 129, 0.16);
      border-color: rgba(16, 185, 129, 0.45);
      color: #34d399;
    }
    .yt-channel-rule-menu {
      position: absolute;
      z-index: 9999;
      margin-top: 4px;
      min-width: 210px;
      background: #1f1f1f;
      border: 1px solid rgba(255, 255, 255, 0.18);
      border-radius: 8px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.55);
      padding: 4px;
      display: flex;
      flex-direction: column;
      gap: 2px;
    }
    .yt-channel-rule-option {
      text-align: left;
      background: transparent;
      border: none;
      border-radius: 6px;
      padding: 6px 8px;
      font-size: 11px;
      color: #e5e5e5;
      cursor: pointer;
    }
    .yt-channel-rule-option:hover {
      background: rgba(255, 255, 255, 0.1);
    }
    .yt-channel-rule-option.active {
      background: var(--yt-accent-tint, rgba(62, 166, 255, 0.2));
      color: var(--md-sys-color-primary, #3ea6ff);
      font-weight: 600;
    }
  `;
  let feedStylesInjected = false;
  function ensureFeedStylesInjected() {
    if (feedStylesInjected) return;
    if (typeof GM_addStyle === 'function') {
      try {
        GM_addStyle(FEED_CSS);
        feedStylesInjected = true;
      } catch (_) {}
    }
  }
