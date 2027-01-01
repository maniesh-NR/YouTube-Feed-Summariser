  // YouTube transcript route A & route B
  async function fetchWithTimeout(url, opts = {}, timeoutMs = 8000) {
    const externalSignal = opts?.signal || null;
    if (externalSignal?.aborted) {
      throw createAbortError('Fetch aborted');
    }
    if (typeof AbortController === 'undefined') {
      return fetch(url, opts);
    }
    const ctrl = new AbortController();
    const onExternalAbort = () => {
      try {
        ctrl.abort(externalSignal.reason || createAbortError('Fetch aborted'));
      } catch (_) {
        ctrl.abort();
      }
    };
    if (externalSignal) {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      return await fetch(url, Object.assign({}, opts, { signal: ctrl.signal }));
    } catch (err) {
      if (externalSignal?.aborted) {
        throw isAbortError(err) ? err : createAbortError('Fetch aborted');
      }
      throw err;
    } finally {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  async function fetchTranscriptRouteA(videoId, signal = null) {
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    const watchRes = await fetchWithTimeout(`/watch?v=${encodeURIComponent(videoId)}`, {
      credentials: 'same-origin',
      signal
    });
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    const html = await watchRes.text();
    if (signal?.aborted) {
      throw createAbortError('Transcript fetch aborted');
    }
    cacheStoryboardAndHeatmapFromWatchHtml(videoId, html);
    const watchMeta = watchMetadataCache.get(videoId) || extractWatchMetadataFromHtml(html);

    const endpointMatch = /"getTranscriptEndpoint"\s*:\s*\{\s*"params"\s*:\s*"([^"]+)"/.exec(html);
    const keyMatch = /"INNERTUBE_API_KEY"\s*:\s*"([^"]+)"/.exec(html);
    const clientVerMatch = /"INNERTUBE_CONTEXT_CLIENT_VERSION"\s*:\s*"([^"]+)"/.exec(html);
    const pageVisitorData =
      watchMeta.visitorData || (typeof window !== 'undefined' && window.ytcfg?.get?.('VISITOR_DATA')) || '';

    if (endpointMatch && (keyMatch || watchMeta.innertubeApiKey)) {
      try {
        const params = endpointMatch[1];
        const key = keyMatch?.[1] || watchMeta.innertubeApiKey;
        const clientVersion = clientVerMatch ? clientVerMatch[1] : '2.20250101.00.00';
        const clientCtx = {
          clientName: 'WEB',
          clientVersion: clientVersion,
          hl: 'en'
        };
        if (pageVisitorData) clientCtx.visitorData = pageVisitorData;

        const postRes = await fetchWithTimeout(`/youtubei/v1/get_transcript?prettyPrint=false&key=${encodeURIComponent(key)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            context: { client: clientCtx },
            params: params
          }),
          signal
        });

        if (postRes.ok) {
          const data = await postRes.json();
          const segments = [];

          function walk(node) {
            if (!node || typeof node !== 'object') return;
            if (node.transcriptSegmentRenderer) {
              const seg = node.transcriptSegmentRenderer;
              const startMs = parseInt(seg.startMs, 10) || 0;
              let text = '';
              if (seg.snippet?.runs) {
                text = seg.snippet.runs.map((r) => r.text).join('');
              } else if (seg.snippet?.simpleText) {
                text = seg.snippet.simpleText;
              }
              if (text) {
                segments.push({ startMs, text: text.trim() });
              }
            } else if (node.transcriptCueRenderer) {
              const cue = node.transcriptCueRenderer;
              const startMs = parseInt(cue.startOffsetMs, 10) || 0;
              let text = '';
              if (cue.cue?.runs) {
                text = cue.cue.runs.map((r) => r.text).join('');
              } else if (cue.cue?.simpleText) {
                text = cue.cue.simpleText;
              }
              if (text) {
                segments.push({ startMs, text: text.trim() });
              }
            }
            for (const k of Object.keys(node)) {
              walk(node[k]);
            }
          }

          walk(data);
          if (segments.length > 0) return segments;
        }
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
        }
        // Fall through to zero-iframe captionTracks timedtext fallback
      }
    }

    async function fetchCaptionTracksSegments(tracks) {
      for (const track of (tracks || []).slice(0, 3)) {
        if (signal?.aborted) {
          throw createAbortError('Transcript fetch aborted');
        }
        const rawUrl = decodeBasicEntities(String(track.baseUrl || '').replace(/\\u0026/g, '&').replace(/\\\//g, '/'));
        if (!rawUrl) continue;
        const sep = rawUrl.includes('?') ? '&' : '?';
        try {
          const jsonUrl = rawUrl.includes('fmt=') ? rawUrl : `${rawUrl}${sep}fmt=json3`;
          const capRes = await fetchWithTimeout(jsonUrl, { credentials: 'same-origin', signal });
          if (capRes.ok) {
            const rawBody = await capRes.text();
            if (rawBody.trim().startsWith('{')) {
              const parsed = JSON.parse(rawBody);
              const jsonSegs = parseJson3TranscriptEvents(parsed);
              if (jsonSegs.length > 0) return jsonSegs;
            } else {
              const xmlSegs = parseXmlTranscriptEvents(rawBody);
              if (xmlSegs.length > 0) return xmlSegs;
            }
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }

        try {
          const xmlRes = await fetchWithTimeout(rawUrl, { credentials: 'same-origin', signal });
          if (xmlRes.ok) {
            const xmlText = await xmlRes.text();
            const xmlSegs = parseXmlTranscriptEvents(xmlText);
            if (xmlSegs.length > 0) return xmlSegs;
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }
      }
      return null;
    }

    // Fallback A2: Zero-iframe captionTracks timedtext JSON3 / XML extraction from watch HTML
    const htmlTracks = extractCaptionTracksFromHtml(html);
    const htmlTrackSegs = await fetchCaptionTracksSegments(htmlTracks);
    if (htmlTrackSegs && htmlTrackSegs.length > 0) return htmlTrackSegs;

    // Fallback A3: Zero-iframe InnerTube player captionTracks (ANDROID then IOS clients)
    const innertubeKey =
      keyMatch?.[1] || watchMeta.innertubeApiKey || (typeof window !== 'undefined' && window.ytcfg?.get?.('INNERTUBE_API_KEY')) || '';
    if (innertubeKey) {
      const playerClients = [
        {
          headers: {
            'Content-Type': 'application/json',
            'X-YouTube-Client-Name': '3',
            'X-YouTube-Client-Version': '20.10.38'
          },
          client: {
            clientName: 'ANDROID',
            clientVersion: '20.10.38',
            androidSdkVersion: 30,
            hl: 'en'
          }
        },
        {
          headers: {
            'Content-Type': 'application/json',
            'X-YouTube-Client-Name': '5',
            'X-YouTube-Client-Version': '20.10.4'
          },
          client: {
            clientName: 'IOS',
            clientVersion: '20.10.4',
            deviceModel: 'iPhone16,2',
            osName: 'iPhone',
            osVersion: '18.3.2.22D82',
            hl: 'en'
          }
        }
      ];

      for (const spec of playerClients) {
        if (signal?.aborted) {
          throw createAbortError('Transcript fetch aborted');
        }
        try {
          const clientPayload = Object.assign({}, spec.client);
          if (pageVisitorData) clientPayload.visitorData = pageVisitorData;
          const playerRes = await fetchWithTimeout(`/youtubei/v1/player?prettyPrint=false&key=${encodeURIComponent(innertubeKey)}`, {
            method: 'POST',
            headers: spec.headers,
            body: JSON.stringify({
              context: { client: clientPayload },
              videoId
            }),
            signal
          });
          if (!playerRes.ok) continue;
          const playerData = await playerRes.json();
          mergeWatchMetadata(videoId, extractWatchMetadataFromPlayerData(playerData));

          const rawTracks = playerData?.captions?.playerCaptionsTracklistRenderer?.captionTracks;
          if (Array.isArray(rawTracks) && rawTracks.length > 0) {
            const sortedTracks = rawTracks
              .filter((t) => t && typeof t.baseUrl === 'string' && t.baseUrl.length > 0)
              .map((t) => ({
                baseUrl: String(t.baseUrl),
                languageCode: String(t.languageCode || '').toLowerCase(),
                kind: String(t.kind || '').toLowerCase()
              }))
              .sort((a, b) => {
                const score = (tr) => {
                  const isEn = tr.languageCode === 'en' || tr.languageCode.startsWith('en-');
                  const isManual = tr.kind !== 'asr';
                  return (isEn ? 4 : 0) + (isManual ? 2 : 0);
                };
                return score(b) - score(a);
              });
            const playerSegs = await fetchCaptionTracksSegments(sortedTracks);
            if (playerSegs && playerSegs.length > 0) return playerSegs;
          }
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Transcript fetch aborted');
          }
        }
      }
    }

    throw new Error('Transcript endpoint markers not found in watch page');
  }

