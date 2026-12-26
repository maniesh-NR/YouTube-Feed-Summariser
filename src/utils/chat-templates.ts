export interface ChatPromptTemplate {
  id: string;
  command: string;
  title: string;
  prompt: string;
  isPreset?: boolean;
}

export const AI_CHAT_PROMPT_TEMPLATES_STORAGE_KEY = 'yt_summariser_ai_chat_templates_v1';

export const MAX_PROMPT_TEMPLATES = 24;
export const MAX_TEMPLATE_TITLE_CHARS = 48;
export const MAX_TEMPLATE_COMMAND_CHARS = 24;
export const MAX_TEMPLATE_BODY_CHARS = 1200;

export const PRESET_CHAT_PROMPT_TEMPLATES: ChatPromptTemplate[] = [
  {
    id: 'tpl_preset_tldr',
    command: 'tldr',
    title: 'Executive TL;DR',
    prompt: 'Give me a crisp 5-bullet TL;DR of the core ideas, key numbers, and main conclusion.',
    isPreset: true
  },
  {
    id: 'tpl_preset_quiz',
    command: 'quiz',
    title: 'Quiz Me (5 Questions)',
    prompt: 'Create 5 short quiz questions (with answers hidden below a divider) to test my understanding of this topic.',
    isPreset: true
  },
  {
    id: 'tpl_preset_factcheck',
    command: 'factcheck',
    title: 'Fact-Check Claims',
    prompt: 'List the strongest factual claims here, note which ones are well-supported vs. speculative, and flag what needs verification.',
    isPreset: true
  },
  {
    id: 'tpl_preset_critique',
    command: 'critique',
    title: 'Steelman & Critique',
    prompt: 'Present the strongest counter-arguments, blind spots, or alternative viewpoints to this perspective.',
    isPreset: true
  },
  {
    id: 'tpl_preset_actionitems',
    command: 'actionitems',
    title: 'Actionable Takeaways',
    prompt: 'Extract concrete, prioritized next steps or practical takeaways I can apply immediately.',
    isPreset: true
  }
];

export function normalizeSlashCommand(raw: string): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^\/+/, '')
    .toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9_-]+/g, '')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, MAX_TEMPLATE_COMMAND_CHARS);
  return cleaned;
}

export function normalizePromptTemplates(raw: unknown): ChatPromptTemplate[] {
  if (!Array.isArray(raw)) return [];
  const presetCommands = new Set(PRESET_CHAT_PROMPT_TEMPLATES.map((t) => t.command));
  const presetIds = new Set(PRESET_CHAT_PROMPT_TEMPLATES.map((t) => t.id));
  const seenCommands = new Set<string>();
  const seenIds = new Set<string>();
  const out: ChatPromptTemplate[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const command = normalizeSlashCommand(typeof obj.command === 'string' ? obj.command : '');
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, MAX_TEMPLATE_TITLE_CHARS) : '';
    const prompt = typeof obj.prompt === 'string' ? obj.prompt.trim().slice(0, MAX_TEMPLATE_BODY_CHARS) : '';
    if (!command || !title || !prompt) continue;
    if (presetCommands.has(command) || seenCommands.has(command)) continue;

    const rawId = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
    const id =
      rawId && !presetIds.has(rawId) && !seenIds.has(rawId)
        ? rawId
        : `tpl_custom_${out.length}_${command}`;
    if (presetIds.has(id) || seenIds.has(id)) continue;

    seenCommands.add(command);
    seenIds.add(id);
    out.push({ id, command, title, prompt, isPreset: false });
    if (out.length >= MAX_PROMPT_TEMPLATES) break;
  }

  return out;
}

export function getAllPromptTemplates(customTemplates: ChatPromptTemplate[]): ChatPromptTemplate[] {
  return [...PRESET_CHAT_PROMPT_TEMPLATES, ...customTemplates];
}

export function addCustomPromptTemplate(
  existing: ChatPromptTemplate[],
  input: { command: string; title: string; prompt: string },
  now = Date.now()
): { templates: ChatPromptTemplate[]; added: ChatPromptTemplate | null; error?: string } {
  const command = normalizeSlashCommand(input.command);
  const title = String(input.title || '').trim().slice(0, MAX_TEMPLATE_TITLE_CHARS);
  const prompt = String(input.prompt || '').trim().slice(0, MAX_TEMPLATE_BODY_CHARS);

  if (!command) {
    return {
      templates: existing,
      added: null,
      error: 'Enter a valid slash command (letters, numbers, - or _).'
    };
  }
  if (!title) {
    return { templates: existing, added: null, error: 'Template label is required.' };
  }
  if (!prompt) {
    return { templates: existing, added: null, error: 'Prompt text is required.' };
  }
  if (PRESET_CHAT_PROMPT_TEMPLATES.some((t) => t.command === command)) {
    return {
      templates: existing,
      added: null,
      error: `/${command} is already a built-in command.`
    };
  }
  if (existing.some((t) => t.command === command)) {
    return {
      templates: existing,
      added: null,
      error: `/${command} already exists.`
    };
  }
  if (existing.length >= MAX_PROMPT_TEMPLATES) {
    return {
      templates: existing,
      added: null,
      error: `Maximum of ${MAX_PROMPT_TEMPLATES} custom templates reached.`
    };
  }

  const added: ChatPromptTemplate = {
    id: `tpl_custom_${command}_${now.toString(36)}`,
    command,
    title,
    prompt,
    isPreset: false
  };
  return { templates: [...existing, added], added };
}

export function removeCustomPromptTemplate(
  existing: ChatPromptTemplate[],
  targetIdOrCommand: string
): { templates: ChatPromptTemplate[]; removed: boolean } {
  const needle = String(targetIdOrCommand || '').trim();
  const normCmd = normalizeSlashCommand(needle);
  const next = existing.filter(
    (t) => t.isPreset || (t.id !== needle && t.command !== normCmd)
  );
  return { templates: next, removed: next.length !== existing.length };
}

export function parseSlashCommandQuery(inputValue: string): {
  active: boolean;
  query: string;
  trailingArgs: string;
} {
  const raw = String(inputValue ?? '');
  if (!raw.startsWith('/')) {
    return { active: false, query: '', trailingArgs: '' };
  }
  // Active autocomplete only while typing the initial /command token (no spaces/newlines)
  const match = /^\/([a-zA-Z0-9_-]*)$/.exec(raw);
  if (!match) {
    return { active: false, query: '', trailingArgs: '' };
  }
  return { active: true, query: match[1].toLowerCase(), trailingArgs: '' };
}

export function matchSlashCommandTemplates(
  templates: ChatPromptTemplate[],
  inputValue: string
): ChatPromptTemplate[] {
  const parsed = parseSlashCommandQuery(inputValue);
  if (!parsed.active) return [];
  const q = parsed.query;
  if (!q) return templates;

  const prefixMatches: ChatPromptTemplate[] = [];
  const otherMatches: ChatPromptTemplate[] = [];

  for (const tpl of templates) {
    const cmdLower = tpl.command.toLowerCase();
    const titleLower = tpl.title.toLowerCase();
    if (cmdLower.startsWith(q)) {
      prefixMatches.push(tpl);
    } else if (cmdLower.includes(q) || titleLower.includes(q)) {
      otherMatches.push(tpl);
    }
  }

  return [...prefixMatches, ...otherMatches];
}

export function applyPromptTemplate(
  template: ChatPromptTemplate,
  trailingArgs?: string
): string {
  const args = String(trailingArgs || '').trim();
  if (!args) return template.prompt;
  if (template.prompt.includes('{{topic}}')) {
    return template.prompt.replaceAll('{{topic}}', args);
  }
  return `${template.prompt}\n\nFocus: ${args}`;
}
