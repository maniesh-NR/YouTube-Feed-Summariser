// --- Command Palette Prefs, Templates & Settings Search Helpers ---
import {
  BUILTIN_PROMPT_TEMPLATES,
  normalizeCustomPromptTemplates,
  resolveActivePromptTemplate,
  type SummaryPromptTemplate
} from '../prompt-templates';
import {
  filterCommandPaletteItems,
  type CommandPaletteFilterOptions,
  type CommandPaletteItem
} from './core-and-shortcuts';

export const COMMAND_PALETTE_MAX_RECENT = 5;
export const COMMAND_PALETTE_MAX_PINNED = 12;

export interface CommandPalettePrefs {
  pinnedIds: string[];
  recentIds: string[];
}

export interface CommandPaletteSection {
  id: 'pinned' | 'recent' | 'all' | 'results';
  label: string;
  items: CommandPaletteItem[];
}

function dedupeCommandIds(raw: unknown, max: number, validSet: Set<string> | null): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const entry of raw) {
    if (typeof entry !== 'string') continue;
    const id = entry.trim();
    if (!id || seen.has(id)) continue;
    if (validSet && !validSet.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= max) break;
  }
  return out;
}

export function normalizeCommandPalettePrefs(
  raw: unknown,
  validIds?: ReadonlyArray<string> | null
): CommandPalettePrefs {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const validSet = Array.isArray(validIds) && validIds.length > 0 ? new Set(validIds) : null;
  return {
    pinnedIds: dedupeCommandIds(obj.pinnedIds, COMMAND_PALETTE_MAX_PINNED, validSet),
    recentIds: dedupeCommandIds(obj.recentIds, COMMAND_PALETTE_MAX_RECENT, validSet)
  };
}

export function recordRecentCommandAction(
  prefs: CommandPalettePrefs | null | undefined,
  commandId: string,
  maxRecent: number = COMMAND_PALETTE_MAX_RECENT
): CommandPalettePrefs {
  const current = normalizeCommandPalettePrefs(prefs);
  const id = String(commandId || '').trim();
  if (!id) return current;
  const limit = Math.max(1, Math.floor(maxRecent || COMMAND_PALETTE_MAX_RECENT));
  return {
    pinnedIds: current.pinnedIds,
    recentIds: [id, ...current.recentIds.filter((x) => x !== id)].slice(0, limit)
  };
}

export function togglePinnedCommandAction(
  prefs: CommandPalettePrefs | null | undefined,
  commandId: string,
  maxPinned: number = COMMAND_PALETTE_MAX_PINNED
): CommandPalettePrefs {
  const current = normalizeCommandPalettePrefs(prefs);
  const id = String(commandId || '').trim();
  if (!id) return current;
  if (current.pinnedIds.includes(id)) {
    return {
      pinnedIds: current.pinnedIds.filter((x) => x !== id),
      recentIds: current.recentIds
    };
  }
  const limit = Math.max(1, Math.floor(maxPinned || COMMAND_PALETTE_MAX_PINNED));
  return {
    pinnedIds: [id, ...current.pinnedIds].slice(0, limit),
    recentIds: current.recentIds
  };
}

export function buildCommandPaletteSections(
  items: ReadonlyArray<CommandPaletteItem> | null | undefined,
  rawQuery?: string | null,
  prefs?: CommandPalettePrefs | null,
  options: CommandPaletteFilterOptions = {}
): { sections: CommandPaletteSection[]; flatItems: CommandPaletteItem[] } {
  const filtered = filterCommandPaletteItems(items, rawQuery, options);
  const normalized = normalizeCommandPalettePrefs(prefs);
  const q = String(rawQuery || '').trim();

  if (q.length > 0) {
    const pinnedSet = new Set(normalized.pinnedIds);
    const boosted = filtered
      .map((item, index) => ({ item, pinnedRank: pinnedSet.has(item.id) ? 0 : 1, index }))
      .sort((a, b) => (a.pinnedRank !== b.pinnedRank ? a.pinnedRank - b.pinnedRank : a.index - b.index))
      .map((entry) => entry.item);
    return {
      sections: boosted.length > 0 ? [{ id: 'results', label: 'Matching Actions', items: boosted }] : [],
      flatItems: boosted
    };
  }

  const byId = new Map<string, CommandPaletteItem>();
  for (const item of filtered) {
    byId.set(item.id, item);
  }

  const pinnedItems: CommandPaletteItem[] = [];
  const used = new Set<string>();
  for (const id of normalized.pinnedIds) {
    const match = byId.get(id);
    if (match && !used.has(id)) {
      pinnedItems.push(match);
      used.add(id);
    }
  }

  const recentItems: CommandPaletteItem[] = [];
  for (const id of normalized.recentIds) {
    const match = byId.get(id);
    if (match && !used.has(id)) {
      recentItems.push(match);
      used.add(id);
    }
  }

  const restItems = filtered.filter((item) => !used.has(item.id));
  const sections: CommandPaletteSection[] = [];
  if (pinnedItems.length > 0) {
    sections.push({ id: 'pinned', label: 'Pinned Favorites', items: pinnedItems });
  }
  if (recentItems.length > 0) {
    sections.push({ id: 'recent', label: 'Recent Actions', items: recentItems });
  }
  if (restItems.length > 0) {
    sections.push({
      id: 'all',
      label: pinnedItems.length > 0 || recentItems.length > 0 ? 'All Actions' : 'Available Actions',
      items: restItems
    });
  }

  return {
    sections,
    flatItems: sections.flatMap((section) => section.items)
  };
}

export const PROMPT_TEMPLATE_COMMAND_PREFIX = 'apply-template:';

export function buildPromptTemplateCommandItems(
  customTemplates?: ReadonlyArray<SummaryPromptTemplate> | null,
  activeTemplateId?: string | null
): CommandPaletteItem[] {
  const custom = normalizeCustomPromptTemplates(customTemplates as SummaryPromptTemplate[] | undefined);
  const active = resolveActivePromptTemplate(activeTemplateId || '', custom);
  const activeId = active ? active.id : '';

  const items: CommandPaletteItem[] = [
    {
      id: `${PROMPT_TEMPLATE_COMMAND_PREFIX}default`,
      title: 'Reset Prompt Template to Default',
      description: !activeId
        ? '(Active) Use standard summary instructions with no extra template'
        : 'Clear the active template and restore standard summary instructions',
      category: 'templates',
      keywords: ['template', 'prompt', 'preset', 'default', 'reset', 'clear', 'standard'],
      platform: 'all'
    }
  ];

  for (const tpl of BUILTIN_PROMPT_TEMPLATES) {
    const isActive = activeId === tpl.id;
    items.push({
      id: `${PROMPT_TEMPLATE_COMMAND_PREFIX}${tpl.id}`,
      title: `Use Template: ${tpl.label}`,
      description: `${isActive ? '(Active) ' : ''}${tpl.description || 'Apply built-in quick preset template'}`,
      category: 'templates',
      keywords: ['template', 'prompt', 'preset', 'quick', tpl.id, tpl.label.toLowerCase()],
      platform: 'all'
    });
  }

  for (const tpl of custom) {
    const isActive = activeId === tpl.id;
    items.push({
      id: `${PROMPT_TEMPLATE_COMMAND_PREFIX}${tpl.id}`,
      title: `Use Template: ${tpl.label}`,
      description: `${isActive ? '(Active) ' : ''}${tpl.description || 'Apply custom summary prompt template'}`,
      category: 'templates',
      keywords: ['template', 'prompt', 'custom', tpl.id, tpl.label.toLowerCase()],
      platform: 'all'
    });
  }

  return items;
}

export function parsePromptTemplateCommandId(commandId: string | null | undefined): {
  matched: boolean;
  templateId: string;
} {
  const raw = String(commandId || '').trim();
  if (!raw.startsWith(PROMPT_TEMPLATE_COMMAND_PREFIX)) {
    return { matched: false, templateId: '' };
  }
  const suffix = raw.slice(PROMPT_TEMPLATE_COMMAND_PREFIX.length).trim();
  if (!suffix || suffix === 'default') {
    return { matched: true, templateId: '' };
  }
  return { matched: true, templateId: suffix };
}

export function buildCommandPaletteItemsWithTemplates(
  baseItems: ReadonlyArray<CommandPaletteItem> | null | undefined,
  customTemplates?: ReadonlyArray<SummaryPromptTemplate> | null,
  activeTemplateId?: string | null
): CommandPaletteItem[] {
  const base = Array.isArray(baseItems) ? baseItems.slice() : [];
  return [...base, ...buildPromptTemplateCommandItems(customTemplates, activeTemplateId)];
}

export const SETTINGS_CATEGORY_SEARCH_KEYWORDS: Readonly<Record<string, string>> = Object.freeze({
  appearance: 'appearance theme dark light system accent color wheel pastel hex typography font formatting readability reader sepia sync youtube',
  summaries: 'summaries summary model source video text persona language output auto start prompt template preset custom instructions coordinator decision translate live follow-up',
  titles: 'titles video title generation alt alternative ai clickbait dearrow channel rules exempt force cache clear',
  podcast: 'podcast studio host hosts count voice synthesis mode rate speed audio background minimize',
  transcript_tts: 'transcript tts speech voice engine microphone transcribe translate target language neural browser rate pitch volume skip silence follow along live voice profile',
  history: 'history dock lower-right bottom tab visibility page scope home feed video closed summaries clear archive',
  keys: 'api keys gemini key rename delete custom models refresh reset all export import json backup settings transfer chats'
});

export function tokenizeSettingsSearch(rawQuery?: string | null): string[] {
  const q = String(rawQuery || '').trim().toLowerCase();
  return q ? q.split(/\s+/).filter(Boolean) : [];
}

export function matchesSettingsSearch(
  haystack: string | null | undefined,
  rawQuery?: string | null
): boolean {
  const tokens = tokenizeSettingsSearch(rawQuery);
  if (tokens.length === 0) return true;
  const normalized = String(haystack || '').toLowerCase();
  return tokens.every((tok) => normalized.includes(tok));
}

export interface SettingsSectionSearchResult {
  showSection: boolean;
  matchedRowCount: number;
  visibleRowIndices: number[];
  matchedByCategoryOnly: boolean;
}

export function evaluateSettingsSectionSearch(
  categoryText: string | null | undefined,
  rowTexts: ReadonlyArray<string>,
  rawQuery?: string | null
): SettingsSectionSearchResult {
  const tokens = tokenizeSettingsSearch(rawQuery);
  const rows = Array.isArray(rowTexts) ? rowTexts : [];
  if (tokens.length === 0) {
    return {
      showSection: true,
      matchedRowCount: rows.length,
      visibleRowIndices: rows.map((_, i) => i),
      matchedByCategoryOnly: false
    };
  }
  const matchedIndices: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    if (matchesSettingsSearch(rows[i], rawQuery)) {
      matchedIndices.push(i);
    }
  }
  if (matchedIndices.length > 0) {
    return {
      showSection: true,
      matchedRowCount: matchedIndices.length,
      visibleRowIndices: matchedIndices,
      matchedByCategoryOnly: false
    };
  }
  if (matchesSettingsSearch(categoryText, rawQuery)) {
    return {
      showSection: true,
      matchedRowCount: 0,
      visibleRowIndices: rows.map((_, i) => i),
      matchedByCategoryOnly: true
    };
  }
  return {
    showSection: false,
    matchedRowCount: 0,
    visibleRowIndices: [],
    matchedByCategoryOnly: false
  };
}

export function formatSettingsSearchSummary(opts: {
  isSearching: boolean;
  sectionCount: number;
  matchedRowCount: number;
}): string {
  const secs = Math.max(0, Math.floor(opts?.sectionCount || 0));
  const rows = Math.max(0, Math.floor(opts?.matchedRowCount || 0));
  if (!opts?.isSearching) {
    return `${secs} ${secs === 1 ? 'section' : 'sections'}`;
  }
  if (secs === 0) {
    return '0 matches';
  }
  if (rows > 0) {
    return `${rows} ${rows === 1 ? 'match' : 'matches'} · ${secs} ${secs === 1 ? 'section' : 'sections'}`;
  }
  return `${secs} ${secs === 1 ? 'section' : 'sections'}`;
}
