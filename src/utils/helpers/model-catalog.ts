// --- CANONICAL FREE MODEL LISTS (NO PAID MODELS) ---

export const FREE_TEXT_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it'
] as const;

export const FREE_FACT_CHECK_MODELS = [
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.1-flash-lite',
  'gemini-3-flash-preview',
  'gemini-flash-latest',
  'gemini-flash-lite-latest',
  'gemma-4-31b-it',
  'gemma-4-26b-a4b-it'
] as const;

export const FREE_TRANSCRIBE_MODELS = [
  'gemini-3.5-transcribe',
  'gemini-3.5-transcribe-live',
  'gemini-3.5-live-translate-preview'
] as const;

export const FREE_IMAGE_MODELS = ['gemini-3.1-flash-lite-image'] as const;

export const IMAGE_MODEL_DISPLAY_NAMES: Record<string, string> = {
  'gemini-3.1-flash-lite-image': 'Nano Banana 2 Lite'
};

export const FREE_TTS_MODELS = [
  'gemini-3.8-flash-tts',
  'gemini-3.8-flash-tts-preview',
  'gemini-2.5-flash-preview-tts',
  'gemini-2.5-pro-preview-tts'
] as const;

export const FREE_TRANSLATE_MODELS = [
  'gemini-3.5-live-translate-preview',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
  'gemini-3-flash-preview'
] as const;

export const FREE_LIVE_MODELS = [
  'gemini-3.8-live',
  'gemini-3.8-live-extended-thinking'
] as const;

export const DECISION_COORDINATOR_MODEL = 'gemini-decision-1';

export const TRANSLATE_TARGET_LANGUAGES = [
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
] as const;
