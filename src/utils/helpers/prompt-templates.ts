// --- Custom Summary Prompt Templates & Quick Presets ---
export interface SummaryPromptTemplate {
  id: string;
  label: string;
  description: string;
  instruction: string;
  builtIn: boolean;
  updatedAt: number;
}

export interface UpsertPromptTemplateDraft {
  id?: string;
  label: string;
  description?: string;
  instruction: string;
}

export interface UpsertPromptTemplateResult {
  templates: SummaryPromptTemplate[];
  template: SummaryPromptTemplate | null;
  error?: string;
}

export const MAX_CUSTOM_PROMPT_TEMPLATES = 24;
export const MAX_PROMPT_TEMPLATE_LABEL_CHARS = 48;
export const MAX_PROMPT_TEMPLATE_DESC_CHARS = 140;
export const MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS = 2000;

export const BUILTIN_PROMPT_TEMPLATES: readonly SummaryPromptTemplate[] = Object.freeze([
  Object.freeze({
    id: 'action-plan',
    label: 'Action Plan',
    description: 'Convert insights into a crisp step-by-step checklist and concrete next actions.',
    instruction:
      'Add a "## Action Plan & Checklist" section listing concrete, prioritized next steps using markdown checkboxes (- [ ]) with clear deliverables and risks to watch.',
    builtIn: true,
    updatedAt: 0
  }),
  Object.freeze({
    id: 'eli5',
    label: 'ELI5 Simple',
    description: 'Plain-language recap with intuitive analogies and zero unexplained jargon.',
    instruction:
      'Rewrite explanations for a smart beginner: define any unavoidable jargon inline, include 1-2 concrete everyday analogies, and keep sentences short and direct.',
    builtIn: true,
    updatedAt: 0
  }),
  Object.freeze({
    id: 'debate-critique',
    label: 'Critical Analysis',
    description: 'Separate verified evidence from assumptions, trade-offs, and counterarguments.',
    instruction:
      'Include a "## Evidence vs. Assumptions" section that separates well-supported claims from opinions, highlights key trade-offs, and notes the strongest counterargument or missing context.',
    builtIn: true,
    updatedAt: 0
  }),
  Object.freeze({
    id: 'code-cheatsheet',
    label: 'Code & CLI Sheet',
    description: 'Extract commands, APIs, flags, configs, and gotchas as a quick-reference sheet.',
    instruction:
      'Include a "## Quick-Reference Cheatsheet" section organizing exact commands, parameters, API signatures, or configuration snippets in compact code blocks with gotchas noted.',
    builtIn: true,
    updatedAt: 0
  })
]);

const RESERVED_TEMPLATE_IDS = new Set(['__proto__', 'constructor', 'prototype', 'none']);

export function normalizePromptTemplateId(raw: unknown): string {
  const cleaned = String(raw ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  if (!cleaned || RESERVED_TEMPLATE_IDS.has(cleaned)) return '';
  return cleaned;
}

export function normalizePromptTemplate(raw: unknown): SummaryPromptTemplate | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = normalizePromptTemplateId(obj.id);
  const label = String(obj.label ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PROMPT_TEMPLATE_LABEL_CHARS);
  const instruction = String(obj.instruction ?? '')
    .trim()
    .slice(0, MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS);
  if (!id || !label || !instruction) return null;
  const description = String(obj.description ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PROMPT_TEMPLATE_DESC_CHARS);
  const rawTs = Number(obj.updatedAt);
  const updatedAt = Number.isFinite(rawTs) && rawTs > 0 ? Math.floor(rawTs) : 0;
  return {
    id,
    label,
    description,
    instruction,
    builtIn: false,
    updatedAt
  };
}

export function normalizeCustomPromptTemplates(raw: unknown): SummaryPromptTemplate[] {
  if (!Array.isArray(raw)) return [];
  const builtInIds = new Set(BUILTIN_PROMPT_TEMPLATES.map((t) => t.id));
  const seen = new Set<string>();
  const out: SummaryPromptTemplate[] = [];
  for (const item of raw) {
    const norm = normalizePromptTemplate(item);
    if (!norm || builtInIds.has(norm.id) || seen.has(norm.id)) continue;
    seen.add(norm.id);
    out.push(norm);
    if (out.length >= MAX_CUSTOM_PROMPT_TEMPLATES) break;
  }
  return out;
}

export function getAllPromptTemplates(
  customTemplates?: readonly SummaryPromptTemplate[] | null
): SummaryPromptTemplate[] {
  const custom = normalizeCustomPromptTemplates(customTemplates);
  return [...BUILTIN_PROMPT_TEMPLATES.map((t) => ({ ...t })), ...custom];
}

export function upsertCustomPromptTemplate(
  currentList: readonly SummaryPromptTemplate[] | null | undefined,
  draft: UpsertPromptTemplateDraft,
  nowMs: number = Date.now()
): UpsertPromptTemplateResult {
  const base = normalizeCustomPromptTemplates(currentList);
  const label = String(draft?.label ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PROMPT_TEMPLATE_LABEL_CHARS);
  const instruction = String(draft?.instruction ?? '')
    .trim()
    .slice(0, MAX_PROMPT_TEMPLATE_INSTRUCTION_CHARS);
  const description = String(draft?.description ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PROMPT_TEMPLATE_DESC_CHARS);

  if (!label) {
    return { templates: base, template: null, error: 'Template name is required.' };
  }
  if (!instruction) {
    return { templates: base, template: null, error: 'Prompt instructions are required.' };
  }

  const builtInIds = new Set(BUILTIN_PROMPT_TEMPLATES.map((t) => t.id));
  const requestedId = normalizePromptTemplateId(draft?.id);
  const existingIdx = requestedId ? base.findIndex((t) => t.id === requestedId) : -1;

  if (existingIdx >= 0) {
    const updated: SummaryPromptTemplate = {
      id: base[existingIdx].id,
      label,
      description,
      instruction,
      builtIn: false,
      updatedAt: Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now()
    };
    const next = base.slice();
    next[existingIdx] = updated;
    return { templates: next, template: updated };
  }

  if (base.length >= MAX_CUSTOM_PROMPT_TEMPLATES) {
    return {
      templates: base,
      template: null,
      error: `Limit of ${MAX_CUSTOM_PROMPT_TEMPLATES} custom templates reached.`
    };
  }

  const existingIds = new Set(base.map((t) => t.id));
  let slug = normalizePromptTemplateId(draft?.id || label) || 'custom-template';
  if (builtInIds.has(slug) || existingIds.has(slug)) {
    let suffix = 2;
    while (builtInIds.has(`${slug}-${suffix}`) || existingIds.has(`${slug}-${suffix}`)) {
      suffix++;
    }
    slug = `${slug.slice(0, Math.max(1, 48 - String(suffix).length - 1))}-${suffix}`;
  }

  const created: SummaryPromptTemplate = {
    id: slug,
    label,
    description,
    instruction,
    builtIn: false,
    updatedAt: Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now()
  };
  return { templates: [created, ...base], template: created };
}

export function deleteCustomPromptTemplate(
  currentList: readonly SummaryPromptTemplate[] | null | undefined,
  templateId: unknown
): SummaryPromptTemplate[] {
  const id = normalizePromptTemplateId(templateId);
  if (!id) return normalizeCustomPromptTemplates(currentList);
  return normalizeCustomPromptTemplates(currentList).filter((t) => t.id !== id);
}

export function resolveActivePromptTemplate(
  templateId: unknown,
  customTemplates?: readonly SummaryPromptTemplate[] | null
): SummaryPromptTemplate | null {
  const id = normalizePromptTemplateId(templateId);
  if (!id) return null;
  const all = getAllPromptTemplates(customTemplates);
  return all.find((t) => t.id === id) || null;
}

export function resolvePromptTemplateSuffix(
  templateId: unknown,
  customTemplates?: readonly SummaryPromptTemplate[] | null
): string {
  const active = resolveActivePromptTemplate(templateId, customTemplates);
  if (!active) return '';
  return `\nCustom prompt template (${active.label}):\n${active.instruction}`;
}

export const PROMPT_TEMPLATES_BACKUP_SCHEMA = 'yt-ai-summariser-prompt-templates-v1';

export type PromptTemplatesImportMode = 'merge' | 'replace';

export interface PromptTemplatesBackupPayload {
  schema: string;
  version: string;
  exportedAt: string;
  count: number;
  templates: SummaryPromptTemplate[];
}

export interface PromptTemplatesImportResult {
  ok: boolean;
  mode: PromptTemplatesImportMode;
  templates: SummaryPromptTemplate[];
  importedCount: number;
  replacedCount: number;
  skippedCount: number;
  error?: string;
}

export function exportCustomPromptTemplatesBackup(
  customTemplates?: readonly SummaryPromptTemplate[] | null,
  nowMs: number = Date.now()
): PromptTemplatesBackupPayload {
  const normalized = normalizeCustomPromptTemplates(customTemplates);
  const safeTs = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();
  return {
    schema: PROMPT_TEMPLATES_BACKUP_SCHEMA,
    version: '2.13.0',
    exportedAt: new Date(safeTs).toISOString(),
    count: normalized.length,
    templates: normalized
  };
}

export function parseCustomPromptTemplatesImport(
  rawInput: unknown,
  existingTemplates?: readonly SummaryPromptTemplate[] | null,
  mode: PromptTemplatesImportMode = 'merge',
  nowMs: number = Date.now()
): PromptTemplatesImportResult {
  const safeMode: PromptTemplatesImportMode = mode === 'replace' ? 'replace' : 'merge';
  const base = normalizeCustomPromptTemplates(existingTemplates);
  const safeTs = Number.isFinite(nowMs) && nowMs > 0 ? Math.floor(nowMs) : Date.now();

  let parsed: unknown = rawInput;
  if (typeof rawInput === 'string') {
    const trimmed = rawInput.trim();
    if (!trimmed) {
      return {
        ok: false,
        mode: safeMode,
        templates: base,
        importedCount: 0,
        replacedCount: 0,
        skippedCount: 0,
        error: 'Paste JSON or choose a .json file to import.'
      };
    }
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return {
        ok: false,
        mode: safeMode,
        templates: base,
        importedCount: 0,
        replacedCount: 0,
        skippedCount: 0,
        error: 'Invalid JSON format.'
      };
    }
  }

  let rawList: unknown = null;
  if (Array.isArray(parsed)) {
    rawList = parsed;
  } else if (parsed && typeof parsed === 'object') {
    const obj = parsed as Record<string, unknown>;
    if (
      obj.schema !== undefined &&
      (typeof obj.schema !== 'string' || !obj.schema.startsWith('yt-ai-summariser-prompt-templates'))
    ) {
      return {
        ok: false,
        mode: safeMode,
        templates: base,
        importedCount: 0,
        replacedCount: 0,
        skippedCount: 0,
        error: 'Unrecognized prompt templates backup schema.'
      };
    }
    if (Array.isArray(obj.templates)) {
      rawList = obj.templates;
    }
  }

  if (!Array.isArray(rawList)) {
    return {
      ok: false,
      mode: safeMode,
      templates: base,
      importedCount: 0,
      replacedCount: 0,
      skippedCount: 0,
      error: 'JSON must be a prompt template backup object or array.'
    };
  }

  const builtInIds = new Set(BUILTIN_PROMPT_TEMPLATES.map((t) => t.id));
  const seen = new Set<string>();
  const incoming: SummaryPromptTemplate[] = [];
  let skippedCount = 0;

  for (const item of rawList) {
    const norm = normalizePromptTemplate(item);
    if (!norm || builtInIds.has(norm.id) || seen.has(norm.id)) {
      skippedCount++;
      continue;
    }
    seen.add(norm.id);
    incoming.push({
      ...norm,
      updatedAt: norm.updatedAt > 0 ? norm.updatedAt : safeTs
    });
  }

  if (incoming.length === 0) {
    return {
      ok: false,
      mode: safeMode,
      templates: base,
      importedCount: 0,
      replacedCount: 0,
      skippedCount,
      error: 'No valid custom prompt templates found to import.'
    };
  }

  if (safeMode === 'replace') {
    const next = incoming.slice(0, MAX_CUSTOM_PROMPT_TEMPLATES);
    const overflowSkipped = Math.max(0, incoming.length - next.length);
    return {
      ok: true,
      mode: 'replace',
      templates: next,
      importedCount: next.length,
      replacedCount: 0,
      skippedCount: skippedCount + overflowSkipped
    };
  }

  const next = base.slice();
  const idToIndex = new Map<string, number>();
  next.forEach((tpl, idx) => idToIndex.set(tpl.id, idx));

  const toPrepend: SummaryPromptTemplate[] = [];
  let replacedCount = 0;
  for (const tpl of incoming) {
    const existingIdx = idToIndex.get(tpl.id);
    if (existingIdx !== undefined) {
      next[existingIdx] = tpl;
      replacedCount++;
    } else {
      toPrepend.push(tpl);
    }
  }

  const remaining = Math.max(0, MAX_CUSTOM_PROMPT_TEMPLATES - next.length);
  const added = toPrepend.slice(0, remaining);
  const overflowSkipped = Math.max(0, toPrepend.length - added.length);

  return {
    ok: true,
    mode: 'merge',
    templates: [...added, ...next],
    importedCount: added.length,
    replacedCount,
    skippedCount: skippedCount + overflowSkipped
  };
}

