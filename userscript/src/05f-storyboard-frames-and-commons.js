  function extractStoryboardConfigFromHtml(html) {
    const match = /"playerStoryboardSpecRenderer"\s*:\s*\{[^}]*"spec"\s*:\s*"((?:[^"\\]|\\.)*)"/.exec(String(html || ''));
    if (!match) return null;
    let specStr = match[1];
    try {
      specStr = JSON.parse(`"${match[1]}"`);
    } catch (_) {}
    return parseStoryboardSpecString(specStr);
  }

  function cacheStoryboardAndHeatmapFromWatchHtml(videoId, html) {
    if (!videoId || !html) return;
    const watchMeta = extractWatchMetadataFromHtml(html);
    mergeWatchMetadata(videoId, watchMeta);
    if (!storyboardCache.has(videoId)) {
      const cfg = extractStoryboardConfigFromHtml(html);
      if (cfg) storyboardCache.set(videoId, cfg);
    }
    if (!heatmapCache.has(videoId)) {
      const markers = parseYouTubeHeatmapFromHtmlOrData(html);
      if (markers.length > 0) heatmapCache.set(videoId, markers);
    }
  }

  async function fetchVideoStoryboardAndHeatmap(videoId, options = {}) {
    if (!videoId) return { storyboardConfig: null, heatmapMarkers: [] };
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Storyboard fetch aborted');
    }

    let sbCfg = storyboardCache.get(videoId) || null;
    if (!sbCfg && typeof window !== 'undefined' && window.__yt_mock_storyboards?.[videoId]) {
      const mockSpec = window.__yt_mock_storyboards[videoId];
      sbCfg = typeof mockSpec === 'string' ? parseStoryboardSpecString(mockSpec) : mockSpec;
      if (sbCfg) storyboardCache.set(videoId, sbCfg);
    }

    let markers = heatmapCache.get(videoId) || null;
    if (!markers && typeof window !== 'undefined' && window.__yt_mock_heatmaps?.[videoId]) {
      const parsedMock = parseYouTubeHeatmapFromHtmlOrData(window.__yt_mock_heatmaps[videoId]);
      if (parsedMock.length > 0) {
        markers = parsedMock;
        heatmapCache.set(videoId, parsedMock);
      }
    }

    if (typeof window !== 'undefined' && window.location?.search?.includes(videoId)) {
      if (!sbCfg) {
        const inlineSpec = window.ytInitialPlayerResponse?.storyboards?.playerStoryboardSpecRenderer?.spec ||
          window.ytInitialPlayerResponse?.playerStoryboardSpecRenderer?.spec;
        if (typeof inlineSpec === 'string' && inlineSpec.includes('|')) {
          sbCfg = parseStoryboardSpecString(inlineSpec);
          if (sbCfg) storyboardCache.set(videoId, sbCfg);
        }
      }
      if (!markers) {
        const inlineMarkers = parseYouTubeHeatmapFromHtmlOrData(window.ytInitialData || window.ytInitialPlayerResponse);
        if (inlineMarkers.length > 0) {
          markers = inlineMarkers;
          heatmapCache.set(videoId, inlineMarkers);
        }
      }
    }

    if (sbCfg && markers) {
      return { storyboardConfig: sbCfg, heatmapMarkers: markers };
    }

    try {
      const res = await fetchWithTimeout(`/watch?v=${encodeURIComponent(videoId)}`, {
        credentials: 'same-origin',
        signal
      });
      const html = await res.text();
      cacheStoryboardAndHeatmapFromWatchHtml(videoId, html);
      return {
        storyboardConfig: storyboardCache.get(videoId) || sbCfg || null,
        heatmapMarkers: heatmapCache.get(videoId) || markers || []
      };
    } catch (e) {
      if (isAbortError(e) || signal?.aborted) {
        throw isAbortError(e) ? e : createAbortError('Storyboard fetch aborted');
      }
      debugWarn('[YTAIS] fetchVideoStoryboardAndHeatmap failed:', e);
      return { storyboardConfig: sbCfg || null, heatmapMarkers: markers || [] };
    }
  }

  async function fetchStoryboardSpec(videoId) {
    if (storyboardCache.has(videoId)) return storyboardCache.get(videoId);
    const res = await fetchVideoStoryboardAndHeatmap(videoId);
    return res.storyboardConfig || null;
  }

  async function fetchVideoHeatmapMarkers(videoId) {
    if (!videoId) return [];
    if (heatmapCache.has(videoId)) return heatmapCache.get(videoId);
    const res = await fetchVideoStoryboardAndHeatmap(videoId);
    return res.heatmapMarkers || [];
  }

  function parseCardDurationSeconds(cardEl) {
    if (!cardEl) return 0;
    const durEl = getCardDurationBadgeElement(getCardThumbnailContainer(cardEl), cardEl);
    const raw = String(durEl?.textContent || '').trim();
    if (!raw) return 0;
    const match = /(\d{1,2}:)?(\d{1,2}):(\d{2})/.exec(raw);
    if (!match) return 0;
    const hrs = match[1] ? parseInt(match[1].replace(':', ''), 10) : 0;
    const mins = parseInt(match[2], 10);
    const secs = parseInt(match[3], 10);
    if (!Number.isFinite(mins) || !Number.isFinite(secs)) return 0;
    return hrs * 3600 + mins * 60 + secs;
  }

  const frameSelectionGenSeq = new Map();

  function invalidateFrameSelectionCacheForVideo(videoId) {
    if (!videoId || typeof frameSelectionCache === 'undefined' || !frameSelectionCache) return;
    frameSelectionCache.delete(videoId);
    const prefix = `${videoId}:v`;
    if (typeof frameSelectionCache.keys === 'function') {
      for (const k of Array.from(frameSelectionCache.keys())) {
        if (typeof k === 'string' && k.startsWith(prefix)) {
          frameSelectionCache.delete(k);
        }
      }
    }
  }

  async function selectBestThumbnailFrame(videoId, origTitle = '', aiTitle = '', options = {}) {
    if (!videoId) return null;
    const signal = options?.signal || null;
    if (signal?.aborted) {
      throw createAbortError('Frame selection aborted');
    }
    const bypassCache = Boolean(options?.bypassCache);
    const variantIndex = Math.max(0, Math.floor(Number(options?.variantIndex) || 0));
    const cacheKey = variantIndex > 0 ? `${videoId}:v${variantIndex}` : videoId;

    if (!bypassCache && frameSelectionCache.has(cacheKey)) {
      const cachedFrame = frameSelectionCache.get(cacheKey);
      if (cachedFrame?.usedCoordinator || !isDecisionCoordinatorAvailable()) {
        return cachedFrame;
      }
      frameSelectionCache.delete(cacheKey);
    }
    const existingInflight = frameSelectionInflight.get(cacheKey);
    if (!bypassCache && existingInflight && existingInflight.epoch === decisionCoordinatorEpoch) {
      existingInflight.waiters += 1;
      try {
        return await raceWithAbort(existingInflight.promise, signal, 'Frame selection aborted');
      } finally {
        existingInflight.waiters = Math.max(0, existingInflight.waiters - 1);
        if (signal?.aborted && existingInflight.waiters === 0) {
          try {
            existingInflight.controller?.abort?.();
          } catch (_) {}
        }
      }
    }

    const requestEpoch = decisionCoordinatorEpoch;
    const videoSeq = (frameSelectionGenSeq.get(videoId) || 0) + 1;
    frameSelectionGenSeq.set(videoId, videoSeq);
    const internalController = typeof AbortController === 'function' ? new AbortController() : null;
    const entry = {
      seq: videoSeq,
      epoch: requestEpoch,
      waiters: 1,
      controller: internalController,
      promise: null
    };

    const pending = (async () => {
      try {
        const fetchedAssets =
          options.storyboardConfig && options.heatmapMarkers
            ? { storyboardConfig: options.storyboardConfig, heatmapMarkers: options.heatmapMarkers }
            : await fetchVideoStoryboardAndHeatmap(videoId, { signal: internalController?.signal || null });

        if (internalController?.signal?.aborted) {
          throw createAbortError('Frame selection aborted');
        }

        const storyboardConfig = options.storyboardConfig || fetchedAssets.storyboardConfig || null;
        const heatmapMarkers = Array.isArray(options.heatmapMarkers)
          ? options.heatmapMarkers
          : (fetchedAssets.heatmapMarkers || []);

        const watchMeta = watchMetadataCache.get(videoId) || null;
        const transcript =
          options.transcript ||
          transcriptCache.get(videoId) ||
          (typeof window !== 'undefined' && window.__yt_mock_transcripts?.[videoId]) ||
          '';
        const summary = options.summary || getCachedSummaryTextForAltTitle(videoId) || '';

        let durationSeconds = Math.max(
          0,
          Number(options.durationSeconds) ||
            Number(watchMeta?.lengthSeconds) ||
            parseCardDurationSeconds(options.cardEl) ||
            0
        );
        if (durationSeconds <= 0 && heatmapMarkers.length > 0) {
          const lastHm = heatmapMarkers[heatmapMarkers.length - 1];
          durationSeconds = Math.max(0, Math.round(((lastHm.startMs || 0) + (lastHm.durationMs || 0)) / 1000));
        }
        if (durationSeconds <= 0 && transcript) {
          const parsedTx = parseTranscriptCues(transcript, { skipSilence: false });
          const cues = parsedTx?.cues || [];
          if (cues.length > 0) {
            durationSeconds = Math.max(30, cues[cues.length - 1].startSec + 15);
          }
        }
        if (durationSeconds <= 0) durationSeconds = 180;

        const chapters = watchMeta?.shortDescription
          ? parseVideoChaptersFromDescription(watchMeta.shortDescription, durationSeconds)
          : [];

        const candidates = extractCandidateVideoFrames({
          transcript,
          summary,
          chapters,
          durationSeconds,
          maxCandidates: 6
        });

        const heatmapPeak = findMostReplayedHeatmapTimestamp(heatmapMarkers, durationSeconds);
        let decisionResult = null;
        let coordinatorSucceeded = false;
        let coordinatorTransientFailed = false;
        let coordinatorPermanentFailed = false;
        let coordinatorFailReason = '';
        const activeKey = pickBestActiveKey();

        if (isDecisionCoordinatorAvailable() && activeKey?.key && candidates.length > 0) {
          try {
            const body = buildBestFrameDecisionBody({
              videoTitle: origTitle || watchMeta?.title || '',
              aiTitle,
              candidates,
              heatmapPeak,
              durationSeconds,
              hasStoryboard: Boolean(storyboardConfig),
              extraCriteria: variantIndex > 0 ? { variant_index: variantIndex } : {}
            });
            decisionResult = await callDecisionsRaw(activeKey.key, body, 8000, {
              signal: internalController?.signal || null
            });
            if (!decisionResult || typeof decisionResult !== 'object' || Array.isArray(decisionResult)) {
              throw createInvalidDecisionResponseError('Invalid thumbnail frame decision response payload');
            }
            const rawFrameChoice =
              decisionResult?.answers?.thumbnail_frame?.choice ??
              decisionResult?.answers?.thumbnail_frame?.value ??
              decisionResult?.answers?.route?.choice ??
              decisionResult?.answers?.route?.value ??
              decisionResult?.decisions?.[0]?.answer ??
              decisionResult?.choice ??
              decisionResult?.selected ??
              '';
            const cleanedFrameChoice =
              typeof rawFrameChoice === 'string' || typeof rawFrameChoice === 'number'
                ? String(rawFrameChoice).trim()
                : '';
            const isExplicitNoBest = cleanedFrameChoice.toUpperCase() === NO_BEST_FRAME_CHOICE;
            const parsedFrameChoice = cleanedFrameChoice
              ? parseBestFrameDecisionChoice(decisionResult, candidates)
              : null;
            if (!cleanedFrameChoice || (!isExplicitNoBest && !parsedFrameChoice?.candidate)) {
              throw createInvalidDecisionResponseError(
                cleanedFrameChoice
                  ? `Decisions API returned invalid thumbnail_frame choice "${cleanedFrameChoice}"`
                  : 'Decisions API response missing thumbnail_frame answer choice'
              );
            }
            coordinatorSucceeded = true;
            markDecisionCoordinatorSuccess();
          } catch (err) {
            if (isAbortError(err) || internalController?.signal?.aborted) {
              throw isAbortError(err) ? err : createAbortError('Frame selection aborted');
            }
            const failure = handleDecisionCoordinatorFailure(err);
            coordinatorFailReason = failure.reason;
            if (failure.permanent) {
              coordinatorPermanentFailed = true;
            } else {
              coordinatorTransientFailed = true;
            }
            debugWarn(
              failure.permanent
                ? '[YTAIS] gemini-decision-1 frame selection unavailable for session, falling back to most replayed heatmap peak:'
                : '[YTAIS] gemini-decision-1 frame selection transient error, using fallback without poisoning cache:',
              failure.reason
            );
            decisionResult = null;
          }
        }

        const resolved = resolveRepresentativeVideoFrame({
          videoId,
          videoTitle: origTitle || watchMeta?.title || '',
          aiTitle,
          decisionResult,
          candidates,
          heatmapMarkers,
          durationSeconds,
          storyboardConfig
        });

        const resultWithMeta = Object.assign(
          {},
          resolved,
          {
            usedCoordinator: coordinatorSucceeded,
            revertedToLadder:
              coordinatorTransientFailed ||
              coordinatorPermanentFailed ||
              (!coordinatorSucceeded && decisionCoordinatorSessionUnavailable)
          },
          coordinatorFailReason ? { revertedReason: coordinatorFailReason } : {}
        );

        const isLatestVideoSeq = (frameSelectionGenSeq.get(videoId) || 0) === videoSeq;
        const isCurrentEpoch = requestEpoch === decisionCoordinatorEpoch;
        const shouldCacheResult =
          isLatestVideoSeq &&
          isCurrentEpoch &&
          !coordinatorTransientFailed &&
          (coordinatorSucceeded || !isDecisionCoordinatorAvailable() || !activeKey?.key || candidates.length === 0);

        if (shouldCacheResult) {
          frameSelectionCache.set(cacheKey, resultWithMeta);
          frameSelectionCache.set(videoId, resultWithMeta);
        }
        return resultWithMeta;
      } finally {
        if (frameSelectionInflight.get(cacheKey) === entry) {
          frameSelectionInflight.delete(cacheKey);
        }
      }
    })();

    entry.promise = pending;
    frameSelectionInflight.set(cacheKey, entry);
    try {
      return await raceWithAbort(pending, signal, 'Frame selection aborted');
    } finally {
      entry.waiters = Math.max(0, entry.waiters - 1);
      if (signal?.aborted && entry.waiters === 0) {
        try {
          internalController?.abort?.();
        } catch (_) {}
      }
    }
  }

  function getFrameUrlAndOffset(config, seconds) {
    return computeStoryboardFrameInfo(config, seconds);
  }

  function buildCommonsSchematicSvg(captionText) {
    const title = String(captionText || 'Diagram & Concept Overview').slice(0, 42);
    return hSvg(
      'svg',
      { viewBox: '0 0 420 150', className: 'yt-commons-fallback-svg' },
      hSvg('rect', { x: 0, y: 0, width: 420, height: 150, rx: 8, fill: 'rgba(62,166,255,0.08)' }),
      hSvg('rect', { x: 24, y: 42, width: 102, height: 52, rx: 8, fill: 'rgba(62,166,255,0.16)', stroke: 'rgba(62,166,255,0.55)', 'stroke-width': 1.5 }),
      hSvg('line', { x1: 126, y1: 68, x2: 158, y2: 68, stroke: 'rgba(62,166,255,0.75)', 'stroke-width': 2 }),
      hSvg('rect', { x: 158, y: 34, width: 108, height: 68, rx: 10, fill: 'rgba(129,199,132,0.16)', stroke: 'rgba(129,199,132,0.65)', 'stroke-width': 1.5 }),
      hSvg('line', { x1: 266, y1: 68, x2: 296, y2: 68, stroke: 'rgba(129,199,132,0.75)', 'stroke-width': 2 }),
      hSvg('rect', { x: 296, y: 42, width: 100, height: 52, rx: 8, fill: 'rgba(186,104,200,0.16)', stroke: 'rgba(186,104,200,0.6)', 'stroke-width': 1.5 }),
      hSvg('text', { x: 75, y: 72, 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 11, 'font-weight': 600 }, 'INPUT'),
      hSvg('text', { x: 212, y: 72, 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 11, 'font-weight': 700 }, 'CORE MODEL'),
      hSvg('text', { x: 346, y: 72, 'text-anchor': 'middle', fill: 'currentColor', 'font-size': 11, 'font-weight': 600 }, 'OUTPUT'),
      hSvg('text', { x: 18, y: 128, fill: 'currentColor', opacity: '0.78', 'font-size': 11 }, title)
    );
  }

  function queryCommonsApi(searchQuery) {
    return new Promise((resolve) => {
      const url = `https://commons.wikimedia.org/w/api.php?action=query&origin=*&format=json&generator=search&gsrnamespace=6&gsrlimit=6&gsrsearch=${encodeURIComponent(
        searchQuery
      )}&prop=imageinfo&iiprop=url|extmetadata|size&iiurlwidth=720`;
      GM_xmlhttpRequest({
        method: 'GET',
        url,
        timeout: 10000,
        onload: (res) => {
          try {
            const data = JSON.parse(res.responseText);
            if (!data?.query?.pages) return resolve(null);
            const pages = Object.values(data.query.pages);
            for (const p of pages) {
              const info = p.imageinfo?.[0];
              const thumbUrl = safeExternalUrl(info?.thumburl || info?.url);
              if (thumbUrl && (info.width >= 200 || info.thumbwidth >= 200 || /\.svg(?:[?#]|$)/i.test(thumbUrl))) {
                const meta = info.extmetadata || {};
                const license = meta.LicenseShortName?.value || 'CC';
                const artist = (meta.Artist?.value || '').replace(/<[^>]+>/g, '').trim() || 'Wikimedia Commons';
                const fallbackWikiUrl = p.title
                  ? `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`
                  : '';
                const fileUrl =
                  safeExternalUrl(info.descriptionurl || p.fullurl || fallbackWikiUrl) ||
                  buildCommonsSearchUrl(searchQuery);
                return resolve({
                  thumbUrl,
                  fileUrl,
                  artist,
                  license
                });
              }
            }
            resolve(null);
          } catch (_) {
            resolve(null);
          }
        },
        ontimeout: () => resolve(null),
        onerror: () => resolve(null)
      });
    });
  }

  async function searchCommons(terms) {
    const cleanTerms = String(terms || '').trim();
    if (!cleanTerms) return null;
    const primary = await queryCommonsApi(`${cleanTerms} filetype:bitmap|drawing`);
    if (primary) return primary;
    const stripped = cleanTerms.split(/\s+/).slice(0, 4).join(' ');
    return queryCommonsApi(stripped);
  }

