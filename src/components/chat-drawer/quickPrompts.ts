export interface QuickPromptChip {
  id: string;
  label: string;
  prompt: string;
}

const VIDEO_CONTEXT_PROMPTS: QuickPromptChip[] = [
  {
    id: 'key-takeaways',
    label: 'Key takeaways',
    prompt: 'Give me the top 5 concise takeaways from this video summary.'
  },
  {
    id: 'critique-claims',
    label: 'Challenge claims',
    prompt: 'Which claims in this summary deserve closer skepticism or verification, and why?'
  },
  {
    id: 'action-steps',
    label: 'Action plan',
    prompt: 'Turn the main ideas from this video into a practical 3-step action checklist.'
  },
  {
    id: 'explain-simple',
    label: 'Explain simply',
    prompt: 'Explain the core concept of this video in plain English with one clear analogy.'
  }
];

const GENERAL_PROMPTS: QuickPromptChip[] = [
  {
    id: 'compare-concepts',
    label: 'Compare tradeoffs',
    prompt: 'Help me compare two technical approaches with a short pros-and-cons list.'
  },
  {
    id: 'summarize-notes',
    label: 'Tighten notes',
    prompt: 'Help me rewrite rough meeting or video notes into clean, scannable bullet points.'
  },
  {
    id: 'debug-code',
    label: 'Review a snippet',
    prompt: 'Wait for my code snippet, then review it for bugs, edge cases, and readability.'
  },
  {
    id: 'study-quiz',
    label: 'Quiz me',
    prompt: 'Give me 3 short active-recall questions on a topic I name next.'
  }
];

/**
 * Returns tailored quick-start prompt chips for the AI Chat Drawer empty state.
 */
export function getChatQuickPromptChips(hasActiveVideoContext: boolean): QuickPromptChip[] {
  return hasActiveVideoContext ? VIDEO_CONTEXT_PROMPTS : GENERAL_PROMPTS;
}
