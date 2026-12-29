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

  function deleteFollowUpTurnAtIndex(turns, idx) {
    const normList = normalizeFollowUpTurnsList(turns);
    if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
      return normList;
    }
    return [...normList.slice(0, idx), ...normList.slice(idx + 1)];
  }

  function clearFollowUpTurns() {
    return [];
  }

  const MAX_FOLLOWUP_BRANCHES = 10;

  function cloneNormalizedFollowUpTurns(turns) {
    return turns.map((t) => ({
      q: t.q,
      a: t.a,
      model: t.model,
      activeVersionIndex: t.activeVersionIndex,
      versions: t.versions.map((v) => Object.assign({}, v)),
      ...(t.starred ? { starred: true } : {})
    }));
  }

  function branchFollowUpTurnsAtIndex(turns, idx) {
    const normList = normalizeFollowUpTurnsList(turns);
    if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
      return null;
    }
    return cloneNormalizedFollowUpTurns(normList.slice(0, idx + 1));
  }

  function buildFollowUpBranchLabel(turns, idx) {
    const normList = normalizeFollowUpTurnsList(turns);
    if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
      return 'Branch';
    }
    const q = String(normList[idx].q || '').replace(/\s+/g, ' ').trim();
    if (!q) return `Branch · Turn ${idx + 1}`;
    const clipped = q.length > 32 ? `${q.slice(0, 31).trimEnd()}…` : q;
    return `Branch · T${idx + 1}: ${clipped}`;
  }

  function normalizeFollowUpBranchesList(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = new Set();
    for (let i = 0; i < raw.length; i++) {
      const item = raw[i];
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const turns = normalizeFollowUpTurnsList(item.turns);
      if (turns.length === 0) continue;
      const rawId = typeof item.id === 'string' && item.id.trim() ? item.id.trim().slice(0, 64) : `br_${i + 1}`;
      if (seen.has(rawId)) continue;
      seen.add(rawId);
      const label =
        typeof item.label === 'string' && item.label.trim()
          ? item.label.trim().slice(0, 64)
          : `Branch (${turns.length})`;
      const createdAt =
        typeof item.createdAt === 'number' && Number.isFinite(item.createdAt) ? item.createdAt : 0;
      out.push({ id: rawId, label, createdAt, turns: cloneNormalizedFollowUpTurns(turns) });
    }
    return out.slice(-MAX_FOLLOWUP_BRANCHES);
  }

  function createFollowUpBranchSnapshot(existingBranches, turns, idx, options) {
    const sliced = branchFollowUpTurnsAtIndex(turns, idx);
    if (!sliced) return null;
    const createdAt =
      options && typeof options.createdAt === 'number' && Number.isFinite(options.createdAt)
        ? options.createdAt
        : Date.now();
    const id =
      options && typeof options.id === 'string' && options.id.trim()
        ? options.id.trim().slice(0, 64)
        : `br_${createdAt}_${idx + 1}`;
    const label =
      options && typeof options.label === 'string' && options.label.trim()
        ? options.label.trim().slice(0, 64)
        : buildFollowUpBranchLabel(turns, idx);
    const branch = { id, label, createdAt, turns: sliced };
    const prev = normalizeFollowUpBranchesList(existingBranches).filter((b) => b.id !== id);
    const branches = [...prev, branch].slice(-MAX_FOLLOWUP_BRANCHES);
    return { branch, branches };
  }

  function toggleFollowUpTurnStarAtIndex(turns, idx) {
    const normList = normalizeFollowUpTurnsList(turns);
    if (!Number.isInteger(idx) || idx < 0 || idx >= normList.length) {
      return { turns: cloneNormalizedFollowUpTurns(normList), starred: false, found: false };
    }
    const nextTurns = cloneNormalizedFollowUpTurns(normList);
    const nextStarred = !nextTurns[idx].starred;
    if (nextStarred) {
      nextTurns[idx].starred = true;
    } else {
      delete nextTurns[idx].starred;
    }
    return { turns: nextTurns, starred: nextStarred, found: true };
  }

  function getStarredFollowUpTurns(turns) {
    const normList = normalizeFollowUpTurnsList(turns);
    const out = [];
    for (let i = 0; i < normList.length; i++) {
      if (normList[i].starred === true) {
        out.push({ index: i, turn: normList[i] });
      }
    }
    return out;
  }

  function searchFollowUpBranches(branches, rawQuery) {
    const query = String(rawQuery || '').trim();
    if (!query) return { query, totalMatches: 0, hits: [] };
    const qLower = query.toLowerCase();
    const list = normalizeFollowUpBranchesList(branches);
    const hits = [];

    for (let bIdx = 0; bIdx < list.length; bIdx++) {
      const branch = list[bIdx];
      for (let tIdx = 0; tIdx < branch.turns.length; tIdx++) {
        const turn = branch.turns[tIdx];
        const fields = [
          { key: 'q', text: String(turn.q || '') },
          { key: 'a', text: String(turn.a || '') }
        ];
        for (const f of fields) {
          const clean = f.text.replace(/\s+/g, ' ').trim();
          const at = clean.toLowerCase().indexOf(qLower);
          if (at === -1) continue;
          const start = Math.max(0, at - 32);
          const end = Math.min(clean.length, at + qLower.length + 40);
          const snippet = `${start > 0 ? '…' : ''}${clean.slice(start, end).trim()}${end < clean.length ? '…' : ''}`;
          hits.push({
            branchId: branch.id,
            branchLabel: branch.label,
            turnIndex: tIdx,
            field: f.key,
            snippet
          });
        }
      }
    }

    return { query, totalMatches: hits.length, hits };
  }

  function formatStarredFollowUpTurnsMarkdown(turns, videoTitle = '', exportedAtIso = '') {
    const starred = getStarredFollowUpTurns(turns);
    const title = String(videoTitle || '').trim() || 'YouTube Video';
    let iso = '';
    if (typeof exportedAtIso === 'string' && exportedAtIso.trim()) {
      const parsed = Date.parse(exportedAtIso);
      iso = Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
    }
    if (!iso) iso = new Date().toISOString();
    const safeTitle = title.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
    const lines = [
      '---',
      'export_type: yt_summariser_starred_turns',
      'version: "2.13.0"',
      `video_title: "${safeTitle}"`,
      `starred_count: ${starred.length}`,
      `exported_at: "${iso}"`,
      '---',
      '',
      `# Starred Follow-Up Turns — ${title}`,
      '',
      `- **Starred turns**: ${starred.length}`,
      `- **Exported**: ${iso.replace('T', ' ').slice(0, 19)} UTC`
    ];
    if (starred.length === 0) {
      lines.push('', '_No starred follow-up turns._', '');
      return lines.join('\n');
    }
    for (let i = 0; i < starred.length; i++) {
      const entry = starred[i];
      lines.push(
        '',
        '---',
        '',
        `## ${i + 1}. Turn #${entry.index + 1}`,
        '',
        `**Question**: ${String(entry.turn.q || '').trim()}`,
        '',
        `**Model**: \`${entry.turn.model || 'Gemini'}\``,
        '',
        String(entry.turn.a || '').trim()
      );
    }
    lines.push('');
    return lines.join('\n');
  }

  function buildStarredFollowUpTurnsJson(turns, videoTitle = '', exportedAtIso = '') {
    const starred = getStarredFollowUpTurns(turns);
    const title = String(videoTitle || '').trim() || 'YouTube Video';
    let iso = '';
    if (typeof exportedAtIso === 'string' && exportedAtIso.trim()) {
      const parsed = Date.parse(exportedAtIso);
      iso = Number.isFinite(parsed) ? new Date(parsed).toISOString() : '';
    }
    if (!iso) iso = new Date().toISOString();
    return {
      export_type: 'yt_summariser_starred_turns',
      schema_version: 1,
      app_version: '2.13.0',
      video_title: title,
      exported_at: iso,
      starred_count: starred.length,
      turns: starred.map((entry) => ({
        index: entry.index,
        question: String(entry.turn.q || ''),
        answer: String(entry.turn.a || ''),
        model: String(entry.turn.model || 'Gemini')
      }))
    };
  }

  function mergeStarredFollowUpTurnsFromJson(existingTurns, rawJson) {
    const baseTurns = cloneNormalizedFollowUpTurns(normalizeFollowUpTurnsList(existingTurns));
    const text = typeof rawJson === 'string' ? rawJson.trim() : '';
    if (!text) {
      return {
        ok: false,
        turns: baseTurns,
        starredExistingCount: 0,
        restoredCount: 0,
        alreadyStarredCount: 0,
        error: 'Empty starred turns JSON.'
      };
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (_) {
      return {
        ok: false,
        turns: baseTurns,
        starredExistingCount: 0,
        restoredCount: 0,
        alreadyStarredCount: 0,
        error: 'Invalid JSON syntax.'
      };
    }
    if (!parsed || typeof parsed !== 'object' || parsed.export_type !== 'yt_summariser_starred_turns' || !Array.isArray(parsed.turns)) {
      return {
        ok: false,
        turns: baseTurns,
        starredExistingCount: 0,
        restoredCount: 0,
        alreadyStarredCount: 0,
        error: 'Unrecognized starred turns JSON schema.'
      };
    }

    let starredExistingCount = 0;
    let restoredCount = 0;
    let alreadyStarredCount = 0;

    for (let i = 0; i < parsed.turns.length; i++) {
      const raw = parsed.turns[i];
      if (!raw || typeof raw !== 'object') continue;
      const q = String(raw.question ?? raw.q ?? '').trim();
      const a = String(raw.answer ?? raw.a ?? '');
      const model = String(raw.model || 'Gemini').trim() || 'Gemini';
      if (!q && !a) continue;

      const existing = baseTurns.find((t) => String(t.q || '').trim() === q);
      if (existing) {
        if (existing.starred === true) {
          alreadyStarredCount++;
        } else {
          existing.starred = true;
          starredExistingCount++;
        }
        continue;
      }

      baseTurns.push(normalizeFollowUpTurn({ q, a, model, starred: true }));
      restoredCount++;
    }

    return {
      ok: true,
      turns: baseTurns,
      starredExistingCount,
      restoredCount,
      alreadyStarredCount
    };
  }

  function formatStarredFollowUpImportSummary(result) {
    if (!result || typeof result !== 'object' || !result.ok) {
      return result && typeof result.error === 'string' && result.error.trim()
        ? result.error.trim()
        : 'Could not import starred turns JSON.';
    }
    const added = Math.max(0, Number(result.restoredCount || 0) || 0);
    const promoted = Math.max(0, Number(result.starredExistingCount || 0) || 0);
    const already = Math.max(0, Number(result.alreadyStarredCount || 0) || 0);
    const parts = [];
    if (added > 0) parts.push(`${added} restored`);
    if (promoted > 0) parts.push(`${promoted} starred`);
    if (parts.length === 0) {
      return already > 0
        ? `All ${already} starred turn${already === 1 ? '' : 's'} already bookmarked`
        : 'No starred turns found in JSON';
    }
    return `Imported ★ turns: ${parts.join(', ')}${already > 0 ? ` (${already} already starred)` : ''}`;
  }

  function buildTranslatePrompt(text, targetLanguage, mode = 'summary') {
    const lang = normalizeOutputLanguage(targetLanguage);
    const clipped = String(text || '').slice(0, 60000);
    if (mode === 'transcript') {
      return buildTranslatedTranscriptPrompt(clipped, lang);
    }
    return `Translate the following YouTube video summary accurately into ${lang}.
Preserve all Markdown headings, bullet lists, [MM:SS] / [H:MM:SS] timestamps, URLs, and [[FRAME ...]] / [[IMG ...]] / [[GEN ...]] / [[IMAGE ...]] visual markers exactly as formatted.
Do not add commentary or omit sections.

TEXT TO TRANSLATE:
"""
${clipped}
"""`;
  }

  function buildTranslatedTranscriptPrompt(transcriptText, targetLanguage) {
    const lang = normalizeOutputLanguage(targetLanguage);
    const clipped = String(transcriptText || '').slice(0, 60000);
    return `Translate every spoken line in this YouTube transcript faithfully into ${lang}.
Preserve every [MM:SS] or [H:MM:SS] timestamp prefix and speaker label verbatim at the start of each line.
Keep natural meaning and tone; do not summarize or skip lines.

TRANSCRIPT TO TRANSLATE:
"""
${clipped}
"""`;
  }

  function buildLiveTranslateSetupPayload(targetLanguage) {
    const lang = normalizeOutputLanguage(targetLanguage);
    return {
      setup: {
        model: 'models/gemini-3.5-live-translate-preview',
        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Kore' }
            }
          }
        },
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [
            {
              text: `Translate all incoming speech accurately and naturally into ${lang}. Output only the translated speech.`
            }
          ]
        }
      }
    };
  }

  function buildLiveFollowUpSetupPayload(modelIdOrOpts, opts = {}) {
    const hasOptsObjArg = Boolean(modelIdOrOpts && typeof modelIdOrOpts === 'object' && !Array.isArray(modelIdOrOpts));
    const resolvedOpts = hasOptsObjArg ? modelIdOrOpts : (opts || {});
    const rawModel = hasOptsObjArg ? (modelIdOrOpts.model || modelIdOrOpts.modelId || FREE_LIVE_MODELS[0]) : modelIdOrOpts;
    const cleanModel = String(rawModel || FREE_LIVE_MODELS[0]).replace(/^models\//, '').trim() || FREE_LIVE_MODELS[0];
    const isExtendedThinking = cleanModel.includes('extended-thinking');
    const genConfig = {
      responseModalities: ['AUDIO'],
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: { voiceName: String(resolvedOpts.voiceName || 'Kore').trim() || 'Kore' }
        }
      }
    };
    if (isExtendedThinking) {
      genConfig.thinkingConfig = {
        thinkingLevel: String(resolvedOpts.thinkingLevel || 'medium').trim() || 'medium'
      };
    }
    const baseInstruction =
      String(resolvedOpts.systemInstruction || '').trim() ||
      'You are having a concise, factual real-time voice conversation about a YouTube video. Cite timestamps [MM:SS] when helpful and skip sponsor segments.';
    const extraParts = [];
    if (!String(resolvedOpts.systemInstruction || '').trim()) {
      if (resolvedOpts.title) extraParts.push(`Video title: ${String(resolvedOpts.title).slice(0, 200)}`);
      if (resolvedOpts.summaryContext) extraParts.push(`Summary context: ${String(resolvedOpts.summaryContext).slice(0, 4000)}`);
    }
    const fullInstruction = extraParts.length > 0 ? `${baseInstruction}\n\n${extraParts.join('\n')}` : baseInstruction;
    return {
      setup: {
        model: `models/${cleanModel}`,
        generationConfig: genConfig,
        outputAudioTranscription: {},
        inputAudioTranscription: {},
        systemInstruction: {
          parts: [
            {
              text: fullInstruction
            }
          ]
        }
      }
    };
  }

  function buildDecisionRequestBody(task, candidates, criteria = {}) {
    const cleanCandidates = Array.from(
      new Set((Array.isArray(candidates) ? candidates : []).map((c) => String(c || '').trim()).filter(Boolean))
    );
    const sortedKeys = Object.keys(criteria || {})
      .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
      .filter(Boolean)
      .sort();
    const normalizedCriteria = {};
    for (const k of sortedKeys) {
      normalizedCriteria[k] = String(criteria[k]);
    }

    return {
      model: DECISION_COORDINATOR_MODEL,
      questions: {
        route: {
          type: 'CHOICE',
          prompt: `Select the best available free Gemini model candidate for task "${task}" given runtime constraints.`,
          choices: cleanCandidates.length > 0 ? cleanCandidates : [...FREE_TEXT_MODELS],
          criteria: normalizedCriteria
        }
      }
    };
  }

  function parseDecisionChoice(res, candidates) {
    const validSet = new Set((Array.isArray(candidates) ? candidates : []).map((c) => String(c || '').trim()));
    const rawChoice =
      res?.answers?.route?.choice ??
      res?.answers?.route?.value ??
      res?.decisions?.[0]?.answer ??
      res?.choice ??
      res?.selected ??
      '';
    const picked = String(rawChoice || '').replace(/^models\//, '').trim();
    if (picked && (validSet.size === 0 || validSet.has(picked))) {
      return picked;
    }
    return candidates[0] || null;
  }

  const DEARROW_COMPARISON_CHOICES = ['SAME_FORMATTED_COPY', 'DISTINCT_DEARROW_TITLE'];

  function normalizeTitleForComparison(title) {
    const withoutEmoji = cleanDeArrowEmojis(String(title || ''));
    const withoutMarkers = cleanDeArrowUnformattedTitle(withoutEmoji);
    return withoutMarkers
      .replace(/[“”„‟]/g, '"')
      .replace(/[‘’‚‛]/g, "'")
      .replace(/['"`]/g, '')
      .replace(/[!?,.:;~—–\-_|/\\()[\]{}<>*#@$%^&+=]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .toLowerCase();
  }

  function isDeArrowTitleSameAsOriginal(originalTitle, dearrowTitle) {
    const rawOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
    const rawDa = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
    if (!rawOrig || !rawDa) return false;
    if (rawOrig.toLowerCase() === rawDa.toLowerCase()) return true;
    const normOrig = normalizeTitleForComparison(rawOrig);
    const normDa = normalizeTitleForComparison(rawDa);
    if (!normOrig || !normDa) return false;
    if (normOrig === normDa) return true;
    const autoFormattedOrig = normalizeTitleForComparison(
      formatDeArrowTitle(rawOrig, { formatMode: 'sentence', cleanEmojis: true })
    );
    if (autoFormattedOrig && autoFormattedOrig === normDa) return true;
    return false;
  }

  function buildDeArrowComparisonDecisionBody(originalTitle, dearrowTitle, criteria = {}) {
    const rawOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
    const rawDa = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
    const mergedCriteria = Object.assign({}, criteria || {}, {
      dearrow_title: rawDa.slice(0, 220),
      normalized_match: String(isDeArrowTitleSameAsOriginal(rawOrig, rawDa)),
      original_title: rawOrig.slice(0, 220)
    });
    const sortedKeys = Object.keys(mergedCriteria)
      .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
      .filter(Boolean)
      .sort();
    const normalizedCriteria = {};
    for (const k of sortedKeys) {
      normalizedCriteria[k] = String(mergedCriteria[k]);
    }

    return {
      model: DECISION_COORDINATOR_MODEL,
      questions: {
        dearrow_comparison: {
          type: 'CHOICE',
          prompt: `Compare Original YouTube title ("${rawOrig}") vs DeArrow title ("${rawDa}"). Choose SAME_FORMATTED_COPY if DeArrow only changed capitalization, punctuation, or emojis while keeping essentially the same wording; choose DISTINCT_DEARROW_TITLE if DeArrow provides genuinely distinct non-clickbait replacement wording.`,
          choices: [...DEARROW_COMPARISON_CHOICES],
          criteria: normalizedCriteria
        }
      }
    };
  }

  function parseDeArrowComparisonChoice(res, originalTitle = '', dearrowTitle = '') {
    const rawChoice =
      res?.answers?.dearrow_comparison?.choice ??
      res?.answers?.dearrow_comparison?.value ??
      res?.answers?.route?.choice ??
      res?.answers?.route?.value ??
      res?.decisions?.[0]?.answer ??
      res?.choice ??
      res?.selected ??
      '';
    const normalized = String(rawChoice || '').trim().toUpperCase();
    if (normalized === 'SAME_FORMATTED_COPY' || normalized === 'DISTINCT_DEARROW_TITLE') {
      return normalized;
    }
    return isDeArrowTitleSameAsOriginal(originalTitle, dearrowTitle)
      ? 'SAME_FORMATTED_COPY'
      : 'DISTINCT_DEARROW_TITLE';
  }
