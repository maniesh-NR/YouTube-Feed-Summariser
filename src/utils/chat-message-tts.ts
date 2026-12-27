import { cleanTextForSpeech } from './helpers/transcript';

export interface ChatMessageTtsState {
  speakingMsgId: string | null;
  status: 'idle' | 'playing' | 'paused';
  rate?: number;
}

/**
 * Prepares raw user or assistant chat message content into clean, natural spoken phrases.
 * Handles code blocks, markdown tables, math formulas, links, and visual markers.
 */
export function prepareChatMessageForSpeech(
  rawContent: string,
  options?: { maxChars?: number }
): string {
  if (!rawContent || typeof rawContent !== 'string') return '';

  // 1. Convert code fences into natural spoken descriptions
  let prepped = rawContent.replace(/```([a-z0-9_-]*)\s*\n([\s\S]*?)```/gi, (_match, lang, code) => {
    const trimmedCode = String(code || '').trim();
    if (!trimmedCode) return '';
    const cleanLang = String(lang || '').trim() || 'code';
    if (trimmedCode.length <= 120 && !trimmedCode.includes('\n')) {
      return ` ${cleanLang} snippet: ${trimmedCode} `;
    }
    const lineCount = trimmedCode.split('\n').filter((l) => l.trim().length > 0).length;
    return ` ${cleanLang} block with ${lineCount} lines. `;
  });

  // 2. Table formatting: replace table delimiter rows and turn inner pipes into natural pauses
  prepped = prepped.replace(/\|[ \t]*[-:]+[-| :]*\|/g, '');
  prepped = prepped.replace(/^[ \t]*\||[ \t]*\|[ \t]*$/gm, '');
  prepped = prepped.replace(/[ \t]*\|[ \t]*/g, ', ');

  // 3. Strip blockquotes markers
  prepped = prepped.replace(/^>\s+/gm, '');

  // 4. Run through standard transcript/summary speech cleaner (strips HTML, math conversion, etc.)
  let spoken = cleanTextForSpeech(prepped, { skipSilence: false });

  // 5. Apply max character guard if specified
  if (options?.maxChars && Number.isFinite(options.maxChars) && options.maxChars > 0) {
    if (spoken.length > options.maxChars) {
      spoken = spoken.slice(0, options.maxChars).trim();
    }
  }

  return spoken;
}

/**
 * Checks whether a given message ID is currently playing via TTS.
 */
export function isMessageTtsActive(
  speakingMsgId: string | null | undefined,
  status: 'idle' | 'playing' | 'paused' | string | undefined,
  targetMsgId: string
): boolean {
  if (!speakingMsgId || !targetMsgId) return false;
  return speakingMsgId === targetMsgId && (status === 'playing' || status === 'paused');
}

/**
 * Returns accessible ARIA label for the per-message read-aloud button.
 */
export function resolveMessageTtsAriaLabel(
  isPlaying: boolean,
  role: 'user' | 'model' = 'model'
): string {
  if (isPlaying) {
    return role === 'user' ? 'Stop reading prompt aloud' : 'Stop reading reply aloud';
  }
  return role === 'user' ? 'Read prompt aloud (TTS)' : 'Read reply aloud (TTS)';
}

/**
 * Returns hover title for the per-message read-aloud button.
 */
export function resolveMessageTtsButtonTitle(
  isPlaying: boolean,
  role: 'user' | 'model' = 'model'
): string {
  if (isPlaying) {
    return 'Stop reading aloud';
  }
  return role === 'user' ? 'Read prompt aloud' : 'Read reply aloud';
}

/**
 * Safely creates a browser SpeechSynthesisUtterance with optional voice, rate, pitch, and volume.
 * Returns null if SpeechSynthesisUtterance is not supported in the current environment.
 */
export function createSpeechUtterance(
  cleanedText: string,
  options?: {
    voice?: any;
    rate?: number;
    pitch?: number;
    volume?: number;
  }
): any {
  if (typeof window === 'undefined' || typeof (window as any).SpeechSynthesisUtterance === 'undefined') {
    return null;
  }
  const text = String(cleanedText || '').trim();
  if (!text) return null;

  try {
    const utt = new (window as any).SpeechSynthesisUtterance(text);
    if (options?.voice) {
      try {
        utt.voice = options.voice;
      } catch (_) {}
    }
    if (typeof options?.rate === 'number' && Number.isFinite(options.rate) && options.rate > 0) {
      utt.rate = Math.max(0.5, Math.min(2.5, options.rate));
    }
    if (typeof options?.pitch === 'number' && Number.isFinite(options.pitch)) {
      utt.pitch = Math.max(0.5, Math.min(2.0, options.pitch));
    }
    if (typeof options?.volume === 'number' && Number.isFinite(options.volume)) {
      utt.volume = Math.max(0, Math.min(1.0, options.volume));
    }
    return utt;
  } catch (_) {
    return null;
  }
}
