  function buildFollowUpModelCandidates(options) {
    const opts = options || {};
    const isTextEligible = (m) => {
      const lower = String(m || '').trim().toLowerCase();
      if (!lower) return false;
      return !/(?:transcribe|translate|tts|image|nano-banana|embed|aqa|imagen|veo|audio|live|robotics|computer-use|deep-research|learnlm|decision-)/.test(lower);
    };

    const ladder = Array.isArray(opts.fallbackLadder) ? opts.fallbackLadder : [];
    const selected = String(opts.selectedModel || '').trim();
    const isAskSelected = selected.toLowerCase().includes('ask');

    const ordered = [];
    const pushUnique = (model) => {
      const clean = String(model || '').trim();
      if (clean && !ordered.includes(clean)) {
        ordered.push(clean);
      }
    };

    if (selected && (isAskSelected || isTextEligible(selected))) {
      pushUnique(selected);
    }

    let startIdx = 0;
    if (selected && !isAskSelected) {
      const idx = ladder.indexOf(selected);
      startIdx = idx !== -1 ? idx + 1 : 0;
    }

    for (let i = startIdx; i < ladder.length; i++) {
      const candidate = String(ladder[i] || '').trim();
      if (candidate && isTextEligible(candidate)) {
        pushUnique(candidate);
      }
    }

    if (ordered.length <= 1 && ladder.length > 0) {
      for (let i = 0; i < ladder.length; i++) {
        const candidate = String(ladder[i] || '').trim();
        if (candidate && isTextEligible(candidate)) {
          pushUnique(candidate);
        }
      }
    }

    const avail = Array.isArray(opts.availableModels)
      ? opts.availableModels.map((m) => String(m || '').trim()).filter(Boolean)
      : [];
    if (avail.length === 0) {
      return ordered;
    }

    const availSet = new Set(avail);
    const filtered = [];
    for (const candidate of ordered) {
      if (candidate.toLowerCase().includes('ask')) {
        filtered.push(candidate);
        continue;
      }
      if (availSet.has(candidate)) {
        if (!filtered.includes(candidate)) filtered.push(candidate);
      } else if (availSet.has(candidate + '-preview')) {
        if (!filtered.includes(candidate + '-preview')) filtered.push(candidate + '-preview');
      } else if (candidate === selected && !filtered.includes(candidate)) {
        filtered.push(candidate);
      }
    }
    if (filtered.length <= 1 && ladder.length > 0) {
      for (const candidate of ladder) {
        if (!candidate || !isTextEligible(candidate)) continue;
        if (availSet.has(candidate) && !filtered.includes(candidate)) {
          filtered.push(candidate);
        } else if (availSet.has(candidate + '-preview') && !filtered.includes(candidate + '-preview')) {
          filtered.push(candidate + '-preview');
        }
      }
    }
    return filtered.length > 0 ? filtered : ordered;
  }

  const FREE_TEXT_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it'
  ];

  const FREE_FACT_CHECK_MODELS = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3-flash-preview',
    'gemini-flash-latest',
    'gemini-flash-lite-latest',
    'gemma-4-31b-it',
    'gemma-4-26b-a4b-it'
  ];

  const FREE_TRANSCRIBE_MODELS = [
    'gemini-3.5-transcribe',
    'gemini-3.5-transcribe-live',
    'gemini-3.5-live-translate-preview'
  ];

  const FREE_IMAGE_MODELS = ['gemini-3.1-flash-lite-image'];

  const IMAGE_MODEL_DISPLAY_NAMES = {
    'gemini-3.1-flash-lite-image': 'Nano Banana 2 Lite'
  };

  const FREE_TTS_MODELS = [
    'gemini-3.8-flash-tts',
    'gemini-3.8-flash-tts-preview',
    'gemini-2.5-flash-preview-tts',
    'gemini-2.5-pro-preview-tts'
  ];

  const FREE_TRANSLATE_MODELS = [
    'gemini-3.5-live-translate-preview',
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3-flash-preview'
  ];

  const FREE_LIVE_MODELS = [
    'gemini-3.8-live',
    'gemini-3.8-live-extended-thinking'
  ];

  const DECISION_COORDINATOR_MODEL = 'gemini-decision-1';

  const TRANSLATE_TARGET_LANGUAGES = [
    'English',
    'Spanish',
    'French',
    'German',
    'Japanese',
    'Korean',
    'Chinese (Simplified)',
    'Portuguese',
    'Hindi',
    'Arabic',
    'Italian',
    'Russian'
  ];

  function classifyGeminiApiError(statusOrErr, rawText = '') {
    const errObj = statusOrErr && typeof statusOrErr === 'object' ? statusOrErr : null;
    const status = typeof statusOrErr === 'number' ? statusOrErr : Number(errObj?.status || 0);
    const msg = String(errObj?.message || '');
    const violations = Array.isArray(errObj?.violations) ? errObj.violations.join(' ') : '';
    const combined = `${msg} ${String(errObj?.raw || '')} ${rawText} ${violations}`.toLowerCase();
    const retryMs = typeof errObj?.retryMs === 'number' ? errObj.retryMs : 0;

    if (status === 401 || /api key not valid|invalid api key|permission_denied.*api key|unauthenticated/.test(combined)) {
      return {
        kind: 'AUTH',
        shouldDropFileData: false,
        shouldDropTools: false,
        shouldCooldownModel: false,
        userFriendlyMessage: 'Invalid or missing Gemini API key. Check your API key in Settings.'
      };
    }

    if (
      /youtubevideoinput|8\s*hour|video\s*input\s*(limit|hour|quota)|file_data.*(?:unsupported|invalid|not supported)|gemma.*file_data/.test(combined)
    ) {
      return {
        kind: 'VIDEO_LIMIT',
        shouldDropFileData: true,
        shouldDropTools: false,
        shouldCooldownModel: false,
        userFriendlyMessage: 'Direct video stream limit or format unsupported on this model — retrying with transcript context.'
      };
    }

    if (
      /searchgrounding|grounding.*quota|google_search.*(?:unsupported|quota|not enabled)|google_maps.*unsupported|tool.*(?:unsupported|not supported|quota)/.test(combined)
    ) {
      return {
        kind: 'TOOL_LIMIT',
        shouldDropFileData: false,
        shouldDropTools: true,
        shouldCooldownModel: false,
        userFriendlyMessage: 'Search or grounding tool unavailable for this request — retrying directly.'
      };
    }

    if (
      status === 400 &&
      /developer instruction|systeminstruction|speechmetadata|thinking|resolution|multimodal|unsupported|invalid argument/.test(combined)
    ) {
      return {
        kind: 'UNSUPPORTED_FEATURE',
        shouldDropFileData: /file_data|multimodal|video|media/.test(combined),
        shouldDropTools: /tool|search|map|function|code/.test(combined),
        shouldCooldownModel: false,
        userFriendlyMessage: 'Model parameter adjusted automatically for compatibility.'
      };
    }

    if (
      status === 404 ||
      status === 503 ||
      /not found|overloaded|high demand|at capacity|model.*unavailable|does not support generatecontent/.test(combined)
    ) {
      const isBusy = status === 503 || /overloaded|high demand|at capacity/.test(combined);
      return {
        kind: 'MODEL_UNAVAILABLE',
        shouldDropFileData: false,
        shouldDropTools: false,
        shouldCooldownModel: true,
        userFriendlyMessage: isBusy
          ? 'This model is experiencing high demand — automatically switching to the next free model.'
          : 'This model is currently unavailable — switching to next free model.'
      };
    }

    if (status === 429) {
      const isDailyOrTierHard =
        /perday|daily.*quota|daily.*limit|billing|protier|plan.*exhausted|insufficient.*quota|resource has been exhausted.*day/.test(combined) ||
        retryMs > 120000;
      if (isDailyOrTierHard) {
        return {
          kind: 'QUOTA_EXHAUSTED',
          shouldDropFileData: false,
          shouldDropTools: false,
          shouldCooldownModel: true,
          userFriendlyMessage: 'Model quota limit reached — automatically trying next free model.'
        };
      }
      return {
        kind: 'RATE_LIMIT',
        shouldDropFileData: false,
        shouldDropTools: /tool|search|ground/.test(combined),
        shouldCooldownModel: true,
        userFriendlyMessage: 'Rate limit reached briefly on this model — try another free model or retry in a few seconds.'
      };
    }

    if (/timed out|network error|failed to fetch|offline/.test(combined)) {
      return {
        kind: 'NETWORK',
        shouldDropFileData: false,
        shouldDropTools: false,
        shouldCooldownModel: false,
        userFriendlyMessage: 'Temporary network error contacting Gemini — please retry or switch models.'
      };
    }

    return {
      kind: 'UNKNOWN',
      shouldDropFileData: false,
      shouldDropTools: false,
      shouldCooldownModel: false,
      userFriendlyMessage: msg || rawText || `Request failed (${status || 'error'}).`
    };
  }

  function parsePcmSampleRate(mimeType = '') {
    const m = /(?:^|;)\s*rate=(\d+)/i.exec(String(mimeType || ''));
    const parsed = m ? parseInt(m[1], 10) : 24000;
    return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 192000 ? parsed : 24000;
  }

  function decodeBase64ToBytes(b64) {
    const clean = String(b64 || '').replace(/\s+/g, '');
    if (typeof Buffer !== 'undefined') {
      return Uint8Array.from(Buffer.from(clean, 'base64'));
    }
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      out[i] = bin.charCodeAt(i);
    }
    return out;
  }

  function encodeBytesToBase64(bytes) {
    if (typeof Buffer !== 'undefined') {
      return Buffer.from(bytes).toString('base64');
    }
    let bin = '';
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
    }
    return btoa(bin);
  }

  function ensurePlayableWavBase64(base64Data, mimeType = '') {
    const cleanB64 = String(base64Data || '').replace(/\s+/g, '');
    const cleanMime = String(mimeType || '').trim().toLowerCase();
    if (!cleanB64) {
      return { base64: '', mimeType: cleanMime || 'audio/wav' };
    }
    if (
      cleanB64.startsWith('UklGR') ||
      /(?:audio\/wav|audio\/x-wav|audio\/mp3|audio\/mpeg|audio\/ogg|audio\/webm|audio\/aac|audio\/flac)/.test(cleanMime)
    ) {
      return { base64: cleanB64, mimeType: cleanMime || 'audio/wav' };
    }
    const pcmBytes = decodeBase64ToBytes(cleanB64);
    const sampleRate = parsePcmSampleRate(cleanMime);
    const numChannels = 1;
    const bitsPerSample = 16;
    const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
    const blockAlign = numChannels * (bitsPerSample / 8);
    const wav = new Uint8Array(44 + pcmBytes.length);
    const view = new DataView(wav.buffer);

    view.setUint8(0, 0x52); view.setUint8(1, 0x49); view.setUint8(2, 0x46); view.setUint8(3, 0x46);
    view.setUint32(4, 36 + pcmBytes.length, true);
    view.setUint8(8, 0x57); view.setUint8(9, 0x41); view.setUint8(10, 0x56); view.setUint8(11, 0x45);
    view.setUint8(12, 0x66); view.setUint8(13, 0x6d); view.setUint8(14, 0x74); view.setUint8(15, 0x20);
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, numChannels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, byteRate, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, bitsPerSample, true);
    view.setUint8(36, 0x64); view.setUint8(37, 0x61); view.setUint8(38, 0x74); view.setUint8(39, 0x61);
    view.setUint32(40, pcmBytes.length, true);
    wav.set(pcmBytes, 44);

    return {
      base64: encodeBytesToBase64(wav),
      mimeType: 'audio/wav'
    };
  }

  function extractAudioPartFromGeminiResponse(res) {
    const candidates = Array.isArray(res?.candidates) ? res.candidates : [];
    for (const cand of candidates) {
      const parts = Array.isArray(cand?.content?.parts) ? cand.content.parts : [];
      for (const part of parts) {
        const inline = part?.inlineData || part?.inline_data;
        if (inline?.data && typeof inline.data === 'string' && inline.data.trim()) {
          return {
            data: inline.data.trim(),
            mimeType: String(inline.mimeType || inline.mime_type || 'audio/wav').trim()
          };
        }
      }
    }
    return null;
  }

  function buildTtsRequestBody(modelId, text, opts = {}) {
    const cleanModel = String(modelId || '').toLowerCase();
    const voiceName = String(opts.voiceName || 'Kore').trim() || 'Kore';
    const stylePrompt = String(opts.stylePrompt || '').trim();
    const includeMeta = opts.includeSpeechMetadata !== false && !cleanModel.startsWith('gemini-2.5-');

    const part = {
      text: String(text || '').slice(0, 6000)
    };
    if (includeMeta) {
      part.speechMetadata = {
        style: stylePrompt || 'Natural, warm, articulate and engaging narrator'
      };
    } else if (stylePrompt) {
      part.text = `[Voice direction: ${stylePrompt}]\n\n${part.text}`;
    }

    return {
      contents: [{ role: 'user', parts: [part] }],
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: { voiceName }
          }
        }
      }
    };
  }

  function rankBrowserSpeechVoices(voices, preferredLang = 'en') {
    const list = Array.isArray(voices) ? voices.slice() : [];
    const langPrefix = String(preferredLang || 'en').toLowerCase().split(/[-_]/)[0];

    const scoreVoice = (v) => {
      const name = String(v?.name || '').toLowerCase();
      const lang = String(v?.lang || '').toLowerCase();
      let score = 0;
      if (/natural|online|neural|wavenet|studio|aria|jenny|guy|enhanced|premium/.test(name)) score += 50;
      if (/google/.test(name)) score += 35;
      if (v?.localService === false) score += 15;
      if (lang.startsWith(langPrefix)) score += 20;
      if (/microsoft\s+(?:david|zira|mark|hazel|george|susan|heera|ravi|sabina|hortense)|espeak|festival|desktop/.test(name)) {
        score -= 45;
      }
      return score;
    };

    return list.sort((a, b) => {
      const diff = scoreVoice(b) - scoreVoice(a);
      if (diff !== 0) return diff;
      return String(a?.name || '').localeCompare(String(b?.name || ''));
    });
  }

  function normalizeCustomVoiceProfiles(list) {
    if (!Array.isArray(list)) return [];
    const out = [];
    const seen = new Set();
    const validBases = ['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'];

    for (const item of list) {
      if (!item || typeof item !== 'object') continue;
      const name = String(item.name || '').trim().slice(0, 48);
      const stylePrompt = String(item.stylePrompt || item.prompt || '').trim().slice(0, 260);
      if (!name || !stylePrompt) continue;
      const rawBase = String(item.baseVoiceName || 'Kore').trim();
      const baseVoiceName = validBases.includes(rawBase) ? rawBase : 'Kore';
      const rawId = String(item.id || '').trim();
      const slug = rawId.startsWith('design:')
        ? rawId
        : 'design:' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      out.push({ id: slug, name, baseVoiceName, stylePrompt });
    }
    return out.slice(0, 20);
  }
