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
