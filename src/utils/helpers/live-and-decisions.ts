import {
  cleanDeArrowEmojis,
  cleanDeArrowUnformattedTitle,
  formatDeArrowTitle
} from './dearrow-format';
import {
  FREE_TEXT_MODELS,
  FREE_LIVE_MODELS,
  DECISION_COORDINATOR_MODEL
} from './model-catalog';
import { normalizeOutputLanguage } from './settings-export';

export function buildTranslatePrompt(
  text: string,
  targetLanguage: string,
  mode: 'summary' | 'transcript' = 'summary'
): string {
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

export function buildTranslatedTranscriptPrompt(
  transcriptText: string,
  targetLanguage: string
): string {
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

export function buildLiveTranslateSetupPayload(targetLanguage: string): Record<string, any> {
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

export function buildLiveFollowUpSetupPayload(
  modelIdOrOpts:
    | string
    | {
        model?: string;
        modelId?: string;
        title?: string;
        summaryContext?: string;
        systemInstruction?: string;
        voiceName?: string;
        thinkingLevel?: string;
      },
  opts: {
    title?: string;
    summaryContext?: string;
    systemInstruction?: string;
    voiceName?: string;
    thinkingLevel?: string;
  } = {}
): Record<string, any> {
  const resolvedOpts =
    typeof modelIdOrOpts === 'object' && modelIdOrOpts !== null && !Array.isArray(modelIdOrOpts)
      ? modelIdOrOpts
      : (opts || {});
  const rawModel =
    typeof modelIdOrOpts === 'object' && modelIdOrOpts !== null && !Array.isArray(modelIdOrOpts)
      ? (modelIdOrOpts.model || modelIdOrOpts.modelId || FREE_LIVE_MODELS[0])
      : modelIdOrOpts;
  const cleanModel = String(rawModel || FREE_LIVE_MODELS[0]).replace(/^models\//, '').trim() || FREE_LIVE_MODELS[0];
  const isExtendedThinking = cleanModel.includes('extended-thinking');
  const genConfig: Record<string, any> = {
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
  const extraParts: string[] = [];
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

export function buildDecisionRequestBody(
  task: 'summary' | 'translation' | 'tts' | 'followup' | 'factcheck',
  candidates: string[],
  criteria: Record<string, string | number | boolean> = {}
): Record<string, any> {
  const cleanCandidates = Array.from(
    new Set((Array.isArray(candidates) ? candidates : []).map((c) => String(c || '').trim()).filter(Boolean))
  );
  const sortedKeys = Object.keys(criteria || {})
    .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
    .filter(Boolean)
    .sort();
  const normalizedCriteria: Record<string, string> = {};
  for (const k of sortedKeys) {
    normalizedCriteria[k] = String((criteria as Record<string, any>)[k]);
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

export function parseDecisionChoice(res: any, candidates: string[]): string | null {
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

export type DeArrowComparisonVerdict = 'SAME_FORMATTED_COPY' | 'DISTINCT_DEARROW_TITLE';

export const DEARROW_COMPARISON_CHOICES: DeArrowComparisonVerdict[] = [
  'SAME_FORMATTED_COPY',
  'DISTINCT_DEARROW_TITLE'
];

export function normalizeTitleForComparison(title: string): string {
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

export function isDeArrowTitleSameAsOriginal(
  originalTitle: string,
  dearrowTitle: string
): boolean {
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

export function buildDeArrowComparisonDecisionBody(
  originalTitle: string,
  dearrowTitle: string,
  criteria: Record<string, string | number | boolean> = {}
): Record<string, any> {
  const rawOrig = String(originalTitle || '').replace(/\s+/g, ' ').trim();
  const rawDa = String(dearrowTitle || '').replace(/\s+/g, ' ').trim();
  const mergedCriteria: Record<string, string | number | boolean> = {
    ...(criteria || {}),
    dearrow_title: rawDa.slice(0, 220),
    normalized_match: String(isDeArrowTitleSameAsOriginal(rawOrig, rawDa)),
    original_title: rawOrig.slice(0, 220)
  };
  const sortedKeys = Object.keys(mergedCriteria)
    .map((k) => k.replace(/[^a-zA-Z0-9_.-]/g, '_'))
    .filter(Boolean)
    .sort();
  const normalizedCriteria: Record<string, string> = {};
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

export function parseDeArrowComparisonChoice(
  res: any,
  originalTitle = '',
  dearrowTitle = ''
): DeArrowComparisonVerdict {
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
    return normalized as DeArrowComparisonVerdict;
  }
  return isDeArrowTitleSameAsOriginal(originalTitle, dearrowTitle)
    ? 'SAME_FORMATTED_COPY'
    : 'DISTINCT_DEARROW_TITLE';
}
