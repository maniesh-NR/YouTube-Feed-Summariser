import test from 'node:test';
import assert from 'node:assert/strict';
import { loadUserscriptVm } from './integration-vm-harness.ts';

test('F-10D.1: fetchTranscriptRouteA covers A1 -> A2 (JSON3/XML) -> A3 (ANDROID -> IOS) + metadata merge + AbortSignal halt', async () => {
  // 1. A1 get_transcript succeeds -> does not call A2 timedtext or A3 player
  {
    const hits: string[] = [];
    const { u } = loadUserscriptVm({
      fetchImpl: async (url) => {
        hits.push(url);
        if (url.includes('/watch?v=A1_VID')) {
          return {
            ok: true,
            status: 200,
            text: async () => '<html>"getTranscriptEndpoint":{"params":"P_A1"},"INNERTUBE_API_KEY":"IT_KEY_1"</html>'
          };
        }
        if (url.includes('/youtubei/v1/get_transcript')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              actions: [{ updateEngagementPanelAction: { content: { transcriptSegmentRenderer: { startMs: '4500', snippet: { runs: [{ text: 'A1 segment' }] } } } } }]
            })
          };
        }
        return { ok: false, status: 404, text: async () => '' };
      }
    });
    const segs = await u.fetchTranscriptRouteA('A1_VID');
    assert.deepEqual(JSON.parse(JSON.stringify(segs)), [{ startMs: 4500, text: 'A1 segment' }]);
    assert.equal(hits.some((h) => h.includes('/youtubei/v1/player')), false, 'A1 short-circuits without hitting A3 player');
  }

  // 2. A1 fails (404) -> A2 captionTracks prefers manual English JSON3 & XML fallback without A3
  {
    const hits: string[] = [];
    const { u } = loadUserscriptVm({
      fetchImpl: async (url) => {
        hits.push(url);
        if (url.includes('/watch?v=A2_VID')) {
          return {
            ok: true,
            status: 200,
            text: async () =>
              '<script>"getTranscriptEndpoint":{"params":"P_FAIL"},"INNERTUBE_API_KEY":"IT_KEY_2","captionTracks":[{"baseUrl":"https://www.youtube.com/api/timedtext?v=A2_VID\\u0026lang=en","languageCode":"en"}]</script>'
          };
        }
        if (url.includes('/youtubei/v1/get_transcript')) {
          return { ok: false, status: 404, text: async () => 'missing' };
        }
        if (url.includes('fmt=json3')) {
          return { ok: false, status: 404, text: async () => '' };
        }
        if (url.includes('/api/timedtext?v=A2_VID')) {
          return {
            ok: true,
            status: 200,
            text: async () => '<transcript><text start="2.2" dur="1.5">XML &amp; caption fallback</text></transcript>'
          };
        }
        return { ok: false, status: 404, text: async () => '' };
      }
    });
    const segs = await u.fetchTranscriptRouteA('A2_VID');
    assert.deepEqual(JSON.parse(JSON.stringify(segs)), [{ startMs: 2200, text: 'XML & caption fallback' }]);
    assert.equal(hits.some((h) => h.includes('/youtubei/v1/player')), false, 'A2 short-circuits without hitting A3 player');
  }

  // 3. A3 ANDROID fails (500) -> falls back to IOS, picks manual English over ASR/French, updates watchMetadataCache
  {
    const playerClientsSeen: string[] = [];
    const timedtextHits: string[] = [];
    const { u } = loadUserscriptVm({
      fetchImpl: async (url, init) => {
        if (url.includes('/watch?v=A3_VID')) {
          return {
            ok: true,
            status: 200,
            text: async () => '<html><script>"INNERTUBE_API_KEY":"IT_KEY_3","VISITOR_DATA":"VIS_3"</script></html>'
          };
        }
        if (url.includes('/youtubei/v1/player')) {
          const payload = JSON.parse(String(init?.body || '{}'));
          const clientName = payload?.context?.client?.clientName;
          playerClientsSeen.push(clientName);
          if (clientName === 'ANDROID') {
            return { ok: false, status: 500, json: async () => ({}) };
          }
          return {
            ok: true,
            status: 200,
            json: async () => ({
              videoDetails: {
                videoId: 'A3_VID',
                title: 'IOS Merged Title',
                author: 'IOS Author',
                shortDescription: 'Detailed technical description enriched from IOS player payload for metadata cache.',
                lengthSeconds: '420'
              },
              captions: {
                playerCaptionsTracklistRenderer: {
                  captionTracks: [
                    { baseUrl: 'https://www.youtube.com/api/timedtext?v=A3_VID&lang=es', languageCode: 'es', kind: 'asr' },
                    { baseUrl: 'https://www.youtube.com/api/timedtext?v=A3_VID&lang=en&kind=asr', languageCode: 'en', kind: 'asr' },
                    { baseUrl: 'https://www.youtube.com/api/timedtext?v=A3_VID&lang=en', languageCode: 'en' }
                  ]
                }
              }
            })
          };
        }
        if (url.includes('/api/timedtext')) {
          timedtextHits.push(url);
          return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ events: [{ tStartMs: 9100, segs: [{ utf8: 'IOS EN manual' }] }] })
          };
        }
        return { ok: false, status: 404, text: async () => '' };
      }
    });
    const segs = await u.fetchTranscriptRouteA('A3_VID');
    assert.deepEqual(playerClientsSeen, ['ANDROID', 'IOS'], 'Falls back cleanly from ANDROID to IOS InnerTube client');
    assert.equal(timedtextHits.length, 1);
    assert.ok(timedtextHits[0].includes('lang=en') && !timedtextHits[0].includes('kind=asr'), 'Prioritizes manual English captionTrack');
    assert.deepEqual(JSON.parse(JSON.stringify(segs)), [{ startMs: 9100, text: 'IOS EN manual' }]);
    const cachedMeta = u.watchMetadataCache.get('A3_VID');
    assert.equal(cachedMeta?.title, 'IOS Merged Title', 'A3 merges player metadata into watchMetadataCache');
    assert.equal(cachedMeta?.author, 'IOS Author');
  }

  // 4. Mid-chain AbortSignal abort during ANDROID halts before IOS is requested
  {
    const ctrl = new AbortController();
    const playerClientsSeen: string[] = [];
    const { u } = loadUserscriptVm({
      fetchImpl: async (url, init) => {
        if (url.includes('/watch?v=A3_ABORT')) {
          return {
            ok: true,
            status: 200,
            text: async () => '<html><script>"INNERTUBE_API_KEY":"IT_ABORT"</script></html>'
          };
        }
        if (url.includes('/youtubei/v1/player')) {
          const clientName = JSON.parse(String(init?.body || '{}'))?.context?.client?.clientName;
          playerClientsSeen.push(clientName);
          ctrl.abort();
          const err: any = new Error('Aborted');
          err.name = 'AbortError';
          throw err;
        }
        return { ok: false, status: 404, text: async () => '' };
      }
    });
    await assert.rejects(
      () => u.fetchTranscriptRouteA('A3_ABORT', ctrl.signal),
      (err: any) => u.isAbortError(err)
    );
    assert.deepEqual(playerClientsSeen, ['ANDROID'], 'Aborting during ANDROID stops chain before IOS client call');
  }
});

test('F-10D.2: callGeminiWithDrops handles multi-stage degradation, non-drop QUOTA/auth errors, mid-drop abort, and late responses', async () => {
  // 1. Multi-stage progressive drops: file_data -> mediaResolution -> thinking -> tools -> success on attempt 5
  {
    const bodies: any[] = [];
    const drops: Array<[string, string | undefined]> = [];
    const responses = [
      { status: 400, responseText: JSON.stringify({ error: { message: 'Unsupported file_data part' } }) },
      { status: 400, responseText: JSON.stringify({ error: { message: 'Invalid mediaResolution parameter' } }) },
      { status: 400, responseText: JSON.stringify({ error: { message: 'thinkingLevel unsupported' } }) },
      { status: 429, responseText: JSON.stringify({ error: { message: 'SearchGroundingToolQuota exceeded' } }) },
      { status: 200, responseText: JSON.stringify({ candidates: [{ content: { parts: [{ text: 'Final clean answer' }] } }] }) }
    ];
    let idx = 0;
    const { u } = loadUserscriptVm({
      gmXhrImpl: (opts) => {
        bodies.push(JSON.parse(String(opts.data || '{}')));
        const next = responses[idx++];
        setTimeout(() => opts.onload?.(next), 5);
        return { abort: () => {} };
      }
    });

    const out = await u.callGeminiWithDrops(
      'gemini-3.8-flash',
      'AIzaDropTest',
      (flags: any) => ({ flags }),
      {
        onDrop: (kind: string, reason?: string) => drops.push([kind, reason])
      }
    );
    assert.equal(out.dropFileData, true);
    assert.equal(out.dropMediaRes, true);
    assert.equal(out.dropThink, true);
    assert.equal(out.dropTools, true);
    assert.equal(bodies.length, 5);
    assert.deepEqual(drops, [
      ['video_file_data', 'video_limit'],
      ['mediaResolution', undefined],
      ['thinking', undefined],
      ['tools', 'tool_quota']
    ]);
  }

  // 2. Non-drop 429 daily quota and 401 unauthorized reject immediately without dropping tools
  for (const errResp of [
    { status: 429, responseText: JSON.stringify({ error: { message: 'Daily quota exhausted for free tier' } }) },
    { status: 401, responseText: JSON.stringify({ error: { message: 'API key not valid' } }) }
  ]) {
    let attempts = 0;
    const { u } = loadUserscriptVm({
      gmXhrImpl: (opts) => {
        attempts += 1;
        setTimeout(() => opts.onload?.(errResp), 5);
        return { abort: () => {} };
      }
    });
    await assert.rejects(() =>
      u.callGeminiWithDrops('gemini-3.8-flash', 'AIzaKey', () => ({}))
    );
    assert.equal(attempts, 1, `Status ${errResp.status} fails on attempt 1 without dropping tools`);
  }

  // 3 & 4. Mid-drop AbortSignal abort halts further attempts and late onload after abort is ignored
  {
    const ctrl = new AbortController();
    let attempts = 0;
    let lateOnload: ((r: any) => void) | null = null;
    const { u } = loadUserscriptVm({
      gmXhrImpl: (opts) => {
        attempts += 1;
        if (attempts === 1) {
          setTimeout(() => opts.onload?.({ status: 400, responseText: JSON.stringify({ error: { message: 'Invalid mediaResolution' } }) }), 5);
        } else {
          lateOnload = opts.onload;
        }
        return { abort: () => {} };
      }
    });

    await assert.rejects(
      () =>
        u.callGeminiWithDrops('gemini-3.8-flash', 'AIzaKey', () => ({}), {
          signal: ctrl.signal,
          onDrop: () => {
            ctrl.abort();
          }
        }),
      (err: any) => u.isAbortError(err)
    );
    assert.equal(attempts, 1, 'Aborting inside onDrop prevents second Gemini request');

    // Also test abort while XHR 2 is in-flight -> late onload does not throw or resolve
    const ctrl2 = new AbortController();
    attempts = 0;
    const { u: u2 } = loadUserscriptVm({
      gmXhrImpl: (opts) => {
        attempts += 1;
        lateOnload = opts.onload;
        return { abort: () => {} };
      }
    });
    const p2 = u2.callGeminiWithDrops('gemini-3.8-flash', 'AIzaKey', () => ({}), { signal: ctrl2.signal });
    ctrl2.abort();
    await assert.rejects(() => p2, (err: any) => u2.isAbortError(err));
    assert.doesNotThrow(() => {
      lateOnload?.({ status: 200, responseText: JSON.stringify({ candidates: [] }) });
    });
  }
});

