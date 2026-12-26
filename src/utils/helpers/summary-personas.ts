// --- FEAT-03: Summary Persona & Output Format Presets ---
export type SummaryPersona = 'executive' | 'technical' | 'quiz' | 'chronological';

export interface SummaryPersonaPreset {
  id: SummaryPersona;
  label: string;
  shortLabel: string;
  description: string;
  systemDirective: string;
  promptAppendix: string;
}

export const SUMMARY_PERSONA_PRESETS: Record<SummaryPersona, SummaryPersonaPreset> = {
  executive: {
    id: 'executive',
    label: 'Executive Brief',
    shortLabel: 'Executive',
    description: 'High-signal thesis, core takeaways, and concise bottom-line verdict.',
    systemDirective:
      'Adopt an Executive Brief persona: lead with the bottom-line thesis, eliminate filler, and isolate the top 3-5 high-leverage insights.',
    promptAppendix: ''
  },
  technical: {
    id: 'technical',
    label: 'Deep Technical / Code',
    shortLabel: 'Technical',
    description: 'Architecture mechanics, APIs/commands, equations, benchmarks, and edge cases.',
    systemDirective:
      'Adopt a Principal Systems Engineer persona: preserve exact formulas, metrics, code/CLI patterns, architecture trade-offs, and quantitative bounds without oversimplification.',
    promptAppendix:
      '\nFormat emphasis (Deep Technical / Code): Include "## Technical architecture & mechanics" with concrete formulas, parameters, code or protocol specifics, and trade-offs.'
  },
  quiz: {
    id: 'quiz',
    label: 'Study Quiz & Flashcards',
    shortLabel: 'Study Quiz',
    description: 'Concept recap plus active-recall self-test questions with concise answers.',
    systemDirective:
      'Adopt an Interactive Tutor persona: explain core mental models clearly and finish with active-recall flashcards and conceptual check questions.',
    promptAppendix:
      '\nFormat emphasis (Study Quiz & Flashcards): Include a "## Study Flashcards & Self-Test" section with 4 focused Q&A pairs covering the hardest concepts in the video.'
  },
  chronological: {
    id: 'chronological',
    label: 'Chronological Timeline',
    shortLabel: 'Timeline',
    description: 'Strict time-indexed walkthrough with [MM:SS] markers for rapid chapter navigation.',
    systemDirective:
      'Adopt a Chronological Indexer persona: trace the video sequentially from opening premise to conclusion with explicit [MM:SS] markers on every topic shift.',
    promptAppendix:
      '\nFormat emphasis (Chronological Timeline): Structure the walkthrough strictly in chronological [MM:SS] order so every transition has an accurate clickable timestamp.'
  }
};

export function normalizeSummaryPersona(raw: unknown): SummaryPersona {
  if (raw === 'technical' || raw === 'quiz' || raw === 'chronological' || raw === 'executive') {
    return raw;
  }
  return 'executive';
}

export function resolveSummaryPersonaInstruction(
  persona: SummaryPersona | string,
  transcriptMode: 'fast' | 'deep' = 'fast'
): string {
  const safePersona = normalizeSummaryPersona(persona);
  const preset = SUMMARY_PERSONA_PRESETS[safePersona];
  const base =
    transcriptMode === 'deep'
      ? `You are an expert analytical researcher. Produce an exhaustive, deep, and highly detailed summary in English.\nProvide a thorough chronological walkthrough with precise timestamps [MM:SS] for every distinct topic change.\nDelve deeply into specific claims, quantitative figures, underlying mechanics, formulas, and arguments.\nInclude rich context, nuance, technical distinctions, and direct quotes where significant.\nEnsure comprehensive coverage so no important insight is omitted.`
      : `You are an expert executive summarizer. Produce an ultra-fast, high-signal, concise summary in English.\nPrioritize brevity, punchy takeaways, and rapid consumption (< 2 minutes reading time).\nFocus strictly on the core thesis and top 3-5 crucial insights.\nEliminate all filler, pleasantries, and tangential elaboration.\nDeliver maximum information density in the shortest reading time.`;
  if (safePersona === 'executive' && transcriptMode === 'fast') {
    return base;
  }
  return `${base}\n${preset.systemDirective}`;
}

export function resolveSummaryPersonaPromptSuffix(persona: SummaryPersona | string): string {
  const safePersona = normalizeSummaryPersona(persona);
  return SUMMARY_PERSONA_PRESETS[safePersona].promptAppendix;
}
