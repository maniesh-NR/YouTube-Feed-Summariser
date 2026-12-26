export type PodcastSynthesisMode = 'gemini_tts' | 'webspeech';
export type VoiceInputEngine = 'browser' | 'gemini';

export function normalizePodcastSynthesisMode(val: unknown): PodcastSynthesisMode {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'webspeech' || s === 'browser') return 'webspeech';
  return 'gemini_tts';
}

export function normalizeVoiceInputEngine(val: unknown): VoiceInputEngine {
  const s = String(val || '').trim().toLowerCase();
  if (s === 'gemini' || s === 'transcribe') return 'gemini';
  return 'browser';
}

export interface SentencePlaybackValidation {
  valid: boolean;
  startIndex: number;
  remainingText: string;
}

export function validateSentencePlaybackInput(
  sentences: unknown,
  startIndex: unknown
): SentencePlaybackValidation {
  if (!Array.isArray(sentences) || sentences.length === 0) {
    return { valid: false, startIndex: 0, remainingText: '' };
  }
  if (typeof startIndex !== 'number' || !Number.isFinite(startIndex)) {
    return { valid: false, startIndex: 0, remainingText: '' };
  }
  const idx = Math.floor(startIndex);
  if (idx < 0 || idx >= sentences.length) {
    return { valid: false, startIndex: 0, remainingText: '' };
  }
  const remainingText = sentences
    .slice(idx)
    .map((s) => (typeof s === 'string' ? s.trim() : ''))
    .filter(Boolean)
    .join(' ')
    .trim();
  if (!remainingText) {
    return { valid: false, startIndex: idx, remainingText: '' };
  }
  return { valid: true, startIndex: idx, remainingText };
}

export function isTtsPlaybackSessionCurrent(options: {
  sessionId: number;
  activeSessionId: number;
  closed?: boolean;
  utterance?: unknown;
  activeUtterance?: unknown;
  audioEl?: unknown;
  activeAudioEl?: unknown;
}): boolean {
  if (!options || options.closed) return false;
  if (typeof options.sessionId !== 'number' || options.sessionId !== options.activeSessionId) {
    return false;
  }
  if (options.utterance !== undefined && options.utterance !== options.activeUtterance) {
    return false;
  }
  if (options.audioEl !== undefined && options.audioEl !== options.activeAudioEl) {
    return false;
  }
  return true;
}

export interface SpeechSynthesisErrorClassification {
  code: string;
  isCancellation: boolean;
  message: string;
}

export function classifySpeechSynthesisError(errOrEvent: unknown): SpeechSynthesisErrorClassification {
  const raw =
    typeof errOrEvent === 'string'
      ? errOrEvent
      : String((errOrEvent as any)?.error || (errOrEvent as any)?.message || '');
  const code = raw.trim().toLowerCase();
  if (code === 'canceled' || code === 'cancelled' || code === 'interrupted') {
    return { code: code === 'cancelled' ? 'canceled' : code, isCancellation: true, message: '' };
  }
  if (code === 'not-allowed') {
    return {
      code: 'not-allowed',
      isCancellation: false,
      message: 'Speech playback was blocked by browser autoplay policy. Click Listen to retry.'
    };
  }
  if (code === 'audio-busy' || code === 'audio-hardware') {
    return {
      code,
      isCancellation: false,
      message: 'Browser speech audio output is busy or unavailable.'
    };
  }
  if (code === 'synthesis-unavailable' || code === 'synthesis-failed') {
    return {
      code,
      isCancellation: false,
      message: 'Browser speech synthesis is unavailable right now.'
    };
  }
  if (code === 'language-unavailable' || code === 'voice-unavailable') {
    return {
      code,
      isCancellation: false,
      message: 'Selected browser speech voice or language is unavailable.'
    };
  }
  if (code === 'network') {
    return {
      code: 'network',
      isCancellation: false,
      message: 'Browser speech synthesis failed due to a network error.'
    };
  }
  return {
    code: code || 'unknown',
    isCancellation: false,
    message: 'Browser speech playback failed.'
  };
}

export type VoiceInputCapabilityReason =
  | 'browser_ready'
  | 'gemini_not_implemented'
  | 'speech_recognition_unsupported';

export interface VoiceInputCapability {
  available: boolean;
  engine: VoiceInputEngine;
  reason: VoiceInputCapabilityReason;
  message: string;
  buttonTitle: string;
}

export function resolveVoiceInputCapability(options: {
  engine?: VoiceInputEngine | string;
  hasSpeechRecognition?: boolean;
}): VoiceInputCapability {
  const engine = normalizeVoiceInputEngine(options?.engine);
  if (engine === 'gemini') {
    return {
      available: false,
      engine,
      reason: 'gemini_not_implemented',
      message:
        'Gemini audio transcription is not yet implemented. Switch Voice Question Input Engine to Browser Web Speech Recognition in Settings.',
      buttonTitle: 'Voice input unavailable — Gemini audio transcription is not yet implemented'
    };
  }
  if (!options?.hasSpeechRecognition) {
    return {
      available: false,
      engine,
      reason: 'speech_recognition_unsupported',
      message: 'Voice input is unavailable because this browser does not support Web Speech Recognition.',
      buttonTitle: 'Voice input unavailable — browser speech recognition is not supported'
    };
  }
  return {
    available: true,
    engine,
    reason: 'browser_ready',
    message: '',
    buttonTitle: 'Voice input (Browser Web Speech Recognition)'
  };
}

export interface VoiceRecognitionErrorClassification {
  code: 'permission_denied' | 'audio_capture' | 'no_speech' | 'network' | 'aborted' | 'error';
  isCancellation: boolean;
  message: string;
}

export function classifyVoiceRecognitionError(errOrCode: unknown): VoiceRecognitionErrorClassification {
  const raw =
    typeof errOrCode === 'string'
      ? errOrCode
      : String((errOrCode as any)?.error || (errOrCode as any)?.name || (errOrCode as any)?.message || '');
  const norm = raw.trim().toLowerCase();
  if (norm === 'not-allowed' || norm === 'service-not-allowed' || norm === 'notallowederror' || norm.includes('permission')) {
    return {
      code: 'permission_denied',
      isCancellation: false,
      message: 'Microphone permission was denied. Allow microphone access in browser settings and try again.'
    };
  }
  if (norm === 'audio-capture' || norm === 'notfounderror' || norm.includes('microphone')) {
    return {
      code: 'audio_capture',
      isCancellation: false,
      message: 'Microphone unavailable or audio capture failed.'
    };
  }
  if (norm === 'no-speech') {
    return {
      code: 'no_speech',
      isCancellation: false,
      message: 'No speech detected. Please speak closer to the microphone and try again.'
    };
  }
  if (norm === 'network') {
    return {
      code: 'network',
      isCancellation: false,
      message: 'Browser speech recognition failed due to a network error.'
    };
  }
  if (norm === 'aborted') {
    return {
      code: 'aborted',
      isCancellation: true,
      message: 'Voice recognition stopped.'
    };
  }
  return {
    code: 'error',
    isCancellation: false,
    message: 'Voice recognition failed. Please type your question or try again.'
  };
}

// --- NATURAL TTS WAV/PCM SYNTHESIS & VOICE DESIGN ---

export function parsePcmSampleRate(mimeType = ''): number {
  const m = /(?:^|;)\s*rate=(\d+)/i.exec(String(mimeType || ''));
  const parsed = m ? parseInt(m[1], 10) : 24000;
  return Number.isFinite(parsed) && parsed >= 8000 && parsed <= 192000 ? parsed : 24000;
}

function decodeBase64ToBytes(b64: string): Uint8Array {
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

function encodeBytesToBase64(bytes: Uint8Array): string {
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

export function ensurePlayableWavBase64(
  base64Data: string,
  mimeType = ''
): { base64: string; mimeType: string } {
  const cleanB64 = String(base64Data || '').replace(/\s+/g, '');
  const cleanMime = String(mimeType || '').trim().toLowerCase();
  if (!cleanB64) {
    return { base64: '', mimeType: cleanMime || 'audio/wav' };
  }

  // Compressed or already RIFF/WAV
  if (
    cleanB64.startsWith('UklGR') ||
    /(?:audio\/wav|audio\/x-wav|audio\/mp3|audio\/mpeg|audio\/ogg|audio\/webm|audio\/aac|audio\/flac)/.test(cleanMime)
  ) {
    return { base64: cleanB64, mimeType: cleanMime || 'audio/wav' };
  }

  // Headerless raw PCM (audio/L16;codec=pcm;rate=24000, audio/pcm, or empty mime) -> prepend 44-byte RIFF/WAVE header
  const pcmBytes = decodeBase64ToBytes(cleanB64);
  const sampleRate = parsePcmSampleRate(cleanMime);
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const wav = new Uint8Array(44 + pcmBytes.length);
  const view = new DataView(wav.buffer);

  // "RIFF"
  view.setUint8(0, 0x52); view.setUint8(1, 0x49); view.setUint8(2, 0x46); view.setUint8(3, 0x46);
  view.setUint32(4, 36 + pcmBytes.length, true);
  // "WAVE"
  view.setUint8(8, 0x57); view.setUint8(9, 0x41); view.setUint8(10, 0x56); view.setUint8(11, 0x45);
  // "fmt "
  view.setUint8(12, 0x66); view.setUint8(13, 0x6d); view.setUint8(14, 0x74); view.setUint8(15, 0x20);
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  // "data"
  view.setUint8(36, 0x64); view.setUint8(37, 0x61); view.setUint8(38, 0x74); view.setUint8(39, 0x61);
  view.setUint32(40, pcmBytes.length, true);
  wav.set(pcmBytes, 44);

  return {
    base64: encodeBytesToBase64(wav),
    mimeType: 'audio/wav'
  };
}

export function extractAudioPartFromGeminiResponse(
  res: any
): { data: string; mimeType: string } | null {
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

export function buildTtsRequestBody(
  modelId: string,
  text: string,
  opts: {
    voiceName?: string;
    stylePrompt?: string;
    includeSpeechMetadata?: boolean;
  } = {}
): Record<string, any> {
  const cleanModel = String(modelId || '').toLowerCase();
  const voiceName = String(opts.voiceName || 'Kore').trim() || 'Kore';
  const stylePrompt = String(opts.stylePrompt || '').trim();
  const includeMeta = opts.includeSpeechMetadata !== false && !cleanModel.startsWith('gemini-2.5-');

  const part: Record<string, any> = {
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

export function rankBrowserSpeechVoices<T extends { name?: string; lang?: string; localService?: boolean }>(
  voices: T[],
  preferredLang = 'en'
): T[] {
  const list = Array.isArray(voices) ? voices.slice() : [];
  const langPrefix = String(preferredLang || 'en').toLowerCase().split(/[-_]/)[0];

  const scoreVoice = (v: T): number => {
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

export interface CustomVoiceProfile {
  id: string;
  name: string;
  baseVoiceName: string;
  stylePrompt: string;
}

export function normalizeCustomVoiceProfiles(list: unknown): CustomVoiceProfile[] {
  if (!Array.isArray(list)) return [];
  const out: CustomVoiceProfile[] = [];
  const seen = new Set<string>();
  const validBases = ['Kore', 'Puck', 'Zephyr', 'Fenrir', 'Charon'];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, any>;
    const name = String(rec.name || '').trim().slice(0, 48);
    const stylePrompt = String(rec.stylePrompt || rec.prompt || '').trim().slice(0, 260);
    if (!name || !stylePrompt) continue;
    const rawBase = String(rec.baseVoiceName || 'Kore').trim();
    const baseVoiceName = validBases.includes(rawBase) ? rawBase : 'Kore';
    const rawId = String(rec.id || '').trim();
    const slug = rawId.startsWith('design:')
      ? rawId
      : 'design:' + name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    out.push({ id: slug, name, baseVoiceName, stylePrompt });
  }
  return out.slice(0, 20);
}
