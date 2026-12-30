  // --- FACT-CHECK PASS (§10) ---
  async function runFactCheckPass(win, summaryText, { keyObj, modelId = '', signal = null } = {}) {
    if (signal?.aborted) throw createAbortError('Fact check cancelled');
    const key = keyObj?.key;
    if (!key) throw new Error('No API key provided for fact check');

    const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
    if (signal?.aborted) throw createAbortError('Fact check cancelled');
    const requestedPrimary = String(
      modelId || win.opts.factModel || (CONFIG.factPreferred && CONFIG.factPreferred[0]) || win.modelId || CONFIG.defaultModel
    ).trim();
    const candidateModels = buildFactCheckModelCandidates({
      explicitModel: modelId,
      factModel: win.opts.factModel,
      primaryModel: win.modelId,
      defaultModel: CONFIG.defaultModel,
      factPreferred: CONFIG.factPreferred,
      fallbackLadder: CONFIG.fallbackLadder,
      textModels: CONFIG.textModels,
      availableModels: available
    });

    const orderedCandidates = await (async () => {
      if (modelId || win.opts.factModel || !win.opts.fallback) return candidateModels;
      const coord = await coordinateWithDecisionModel(
        'fact_check',
        candidateModels,
        keyObj,
        {
          hasGrounding: Boolean(win.opts.fc || win.opts.src),
          summaryLength: String(summaryText || '').length
        },
        { signal }
      );
      return coord.orderedCandidates && coord.orderedCandidates.length ? coord.orderedCandidates : candidateModels;
    })();

    const clippedSummary = String(summaryText || '').slice(0, 30000);
    const includeClaims = Boolean(win.opts.fc || !win.opts.src);
    const includeSources = Boolean(win.opts.src || win.opts.fc);
    const prompt = `You are checking a summary of a YouTube video titled "${win.title}".
Use Google Search when available to verify key objective claims. Sections:
${includeClaims ? '## Fact-check\n(claims with [MM:SS], verdicts ✅ Supported / ⚠️ Partly true / ❌ Contradicted / ❓ Unverifiable, 1–2 sentences evidence; skip opinions)\n' : ''}
${includeSources ? '## Further reading\n(3–8 authoritative links as Markdown links)\n' : ''}
Do not repeat the summary.

SUMMARY TO CHECK:
"""
${clippedSummary}
"""`;

    const buildBody = (withSearch, modelName) => {
      const b = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }]
      };
      if (withSearch && !String(modelName || '').toLowerCase().startsWith('gemma-')) {
        b.tools = [{ google_search: {} }];
      }
      return b;
    };

    let res = null;
    let targetModel = orderedCandidates[0] || CONFIG.defaultModel;
    let firstErr = null;
    let lastErr = null;
    let usedSearch = true;
    const hasNonCooldownCandidate = orderedCandidates.some((m) => !isModelInCooldown(m));

    for (const model of orderedCandidates) {
      if (signal?.aborted) throw createAbortError('Fact check cancelled');
      if (hasNonCooldownCandidate && isModelInCooldown(model)) {
        if (!firstErr) firstErr = new Error(`Model ${model} in cooldown`);
        continue;
      }
      try {
        res = await callGeminiRaw(model, key, buildBody(true, model), 120000, { signal });
        targetModel = model;
        break;
      } catch (err) {
        if (signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Fact check cancelled');
        }
        if (!firstErr) firstErr = err;
        lastErr = err;
        if (err?.shouldCooldownModel !== false && (err?.status === 404 || err?.status === 503 || err?.kind === 'QUOTA_EXHAUSTED')) {
          recordModelCooldown(model, err);
        }
        debugWarn(`[YTAIS] Fact check on ${model} failed, trying next:`, err.message || err);
      }
    }

    // Fallback without google_search grounding tool if search tool is unavailable on key tier
    if (!res && orderedCandidates.length > 0) {
      usedSearch = false;
      for (const model of orderedCandidates.slice(0, 4)) {
        if (signal?.aborted) throw createAbortError('Fact check cancelled');
        try {
          res = await callGeminiRaw(model, key, buildBody(false, model), 90000, { signal });
          targetModel = model;
          break;
        } catch (err) {
          if (signal?.aborted || isAbortError(err)) {
            throw isAbortError(err) ? err : createAbortError('Fact check cancelled');
          }
          if (!firstErr) firstErr = err;
          lastErr = err;
          if (err?.shouldCooldownModel !== false && (err?.status === 404 || err?.status === 503 || err?.kind === 'QUOTA_EXHAUSTED')) {
            recordModelCooldown(model, err);
          }
        }
      }
    }

    if (!res) {
      throw lastErr || new Error('Fact check failed across available models');
    }

    const candidate = res.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const text = extractGeminiNonThoughtText(parts) || parts.map((p) => p?.text || '').join('').trim();
    if (!text) {
      throw new Error('Model returned empty fact-check response');
    }

    const sources = [];
    if (candidate?.groundingMetadata?.groundingChunks) {
      for (const c of candidate.groundingMetadata.groundingChunks) {
        if (c.web?.uri) {
          sources.push({ uri: c.web.uri, title: c.web.title || c.web.uri });
        }
      }
    }

    // Dedupe sources
    const seen = new Set();
    const uniqueSources = [];
    for (const s of sources) {
      if (!seen.has(s.uri)) {
        seen.add(s.uri);
        uniqueSources.push(s);
      }
    }

    const steppedDownFrom =
      requestedPrimary &&
      requestedPrimary !== targetModel &&
      !requestedPrimary.toLowerCase().includes('ask') &&
      (targetModel !== requestedPrimary + '-preview')
        ? requestedPrimary
        : '';

    return {
      text,
      sources: uniqueSources,
      model: targetModel,
      fallbackFrom: steppedDownFrom || undefined,
      searchGrounded: usedSearch,
      ts: Date.now()
    };
  }

  // --- INDEPENDENT VISUAL COORDINATOR PASS ---
  // Coordinates video frame screenshots, Wikimedia Commons diagrams, and AI illustration prompts
  // to illustrate summaries (both YouTube Ask and Gemini summaries without visual markers).
  async function coordinateVisualsForSummary(win, summaryText, keyObj, job) {
    const signal = job?.abortController?.signal || null;
    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Visual coordination cancelled');
    }
    if (!summaryText || !keyObj?.key) return { text: summaryText };
    const key = keyObj.key;

    const available = (await checkModelsForKey(keyObj, false, { signal })) || [];
    if (job?.cancelled || signal?.aborted) {
      throw createAbortError('Visual coordination cancelled');
    }
    const candidateModels = buildFactCheckModelCandidates({
      primaryModel: win.modelId,
      defaultModel: CONFIG.defaultModel,
      fallbackLadder: CONFIG.fallbackLadder,
      textModels: CONFIG.textModels,
      availableModels: available
    });

    const prompt = `You are an expert visual coordinator enriching a YouTube video summary titled "${win.title}".
Analyze the summary and identify up to 5 key moments and concepts that strongly benefit from visual accompaniment:

1. VIDEO FRAMES / SCREENSHOTS:
For moments where the video itself demonstrated a diagram, graph, chart, slide, software demo, physical hardware, or map, insert:
[[FRAME MM:SS | Descriptive caption of what is shown in the video]]
Use timestamps matching the video's timeline discussed in that paragraph (e.g. [[FRAME 02:45 | Architecture diagram of the system]]).

2. SEARCH IMAGES & DIAGRAMS (from Wikimedia Commons / web search):
For core concepts, scientific principles, circuit topologies, or entities where an authoritative reference diagram or photo exists, insert:
[[IMG generic search query | Descriptive caption]]
Use clear, generic English search terms (e.g. [[IMG solar cell layer structure | Perovskite silicon tandem cell layers]]).

${win.opts.gen ? `3. AI GENERATED ILLUSTRATIONS (Nano Banana):
For abstract concepts or complex mechanisms needing a clean custom diagram, insert:
[[GEN clean flat educational diagram of ... | Descriptive caption]] (max 2)` : ''}

SUMMARY TO ENRICH:
"""
${summaryText.slice(0, 30000)}
"""

INSTRUCTIONS:
- Insert the visual markers on their own separate lines directly AFTER the paragraph they illustrate.
- Preserve all existing headings, text, and bullet points verbatim. Do not delete or summarize the text.
- Do NOT place more than 5 total visual markers.
- Return the full summary with the markers inserted.`;

    const body = {
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        temperature: 0.2
      }
    };

    let res = null;
    let modelToUse = candidateModels[0] || CONFIG.defaultModel;
    let lastErr = null;
    for (const model of candidateModels.slice(0, 4)) {
      if (job?.cancelled || signal?.aborted) {
        throw createAbortError('Visual coordination cancelled');
      }
      try {
        res = await callGeminiRaw(model, key, body, 120000, { signal });
        modelToUse = model;
        break;
      } catch (err) {
        if (job?.cancelled || signal?.aborted || isAbortError(err)) {
          throw isAbortError(err) ? err : createAbortError('Visual coordination cancelled');
        }
        lastErr = err;
      }
    }
    if (!res) {
      throw lastErr || new Error('Visual coordinator failed across available models');
    }

    const candidate = res.candidates?.[0];
    const parts = candidate?.content?.parts || [];
    const enrichedText = extractGeminiNonThoughtText(parts) || parts.map((p) => p?.text || '').join('');

    if (
      enrichedText.trim() &&
      (enrichedText.includes('[[FRAME') ||
        enrichedText.includes('[[IMG') ||
        enrichedText.includes('[[GEN') ||
        enrichedText.includes('[[IMAGE'))
    ) {
      return {
        text: enrichedText.trim(),
        note: `ℹ Visuals & diagrams coordinated by ${modelToUse}`
      };
    }

    return { text: ensureFallbackVisualMarkers(summaryText, 3) };
  }
