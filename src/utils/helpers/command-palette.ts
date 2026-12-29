// --- Command Palette & Keyboard Shortcuts Overlay Pure Helpers ---

export type CommandPaletteCategory = 'navigation' | 'window' | 'playback' | 'export' | 'settings';

export interface CommandPaletteItem {
  id: string;
  title: string;
  description: string;
  category: CommandPaletteCategory;
  shortcut?: string;
  keywords?: string[];
  platform?: 'all' | 'simulator' | 'userscript';
}

export interface KeyboardShortcutEntry {
  id: string;
  keys: string[];
  action: string;
  scope: 'Global' | 'Window & TTS' | 'Podcast Studio' | 'Overlays & Dialogs';
  platform?: 'all' | 'simulator' | 'userscript';
}

export const COMMAND_PALETTE_CATEGORY_LABELS: Readonly<Record<CommandPaletteCategory, string>> = Object.freeze({
  navigation: 'Navigation',
  window: 'Active Window',
  playback: 'Audio & Playback',
  export: 'Export & Copy',
  settings: 'Settings & Help'
});

export const DEFAULT_KEYBOARD_SHORTCUTS: ReadonlyArray<KeyboardShortcutEntry> = Object.freeze([
  Object.freeze({ id: 'open-palette', keys: ['Ctrl / ⌘', 'K'], action: 'Open Command Palette', scope: 'Global', platform: 'all' }),
  Object.freeze({ id: 'open-shortcuts', keys: ['?'], action: 'Show Keyboard Shortcuts', scope: 'Global', platform: 'all' }),
  Object.freeze({ id: 'toggle-chat', keys: ['Alt', 'Shift', 'C'], action: 'Toggle AI Chat Drawer', scope: 'Global', platform: 'simulator' }),
  Object.freeze({ id: 'escape-dismiss', keys: ['Esc'], action: 'Close top dialog, popover, search, or minimize window', scope: 'Overlays & Dialogs', platform: 'all' }),
  Object.freeze({ id: 'composer-send', keys: ['Enter'], action: 'Send follow-up question from composer', scope: 'Overlays & Dialogs', platform: 'all' }),
  Object.freeze({ id: 'tts-toggle', keys: ['Space'], action: 'Play / Pause summary TTS or podcast episode', scope: 'Window & TTS', platform: 'all' }),
  Object.freeze({ id: 'tts-step', keys: ['←', '→'], action: 'Rewind / Skip sentence or previous / next podcast turn', scope: 'Window & TTS', platform: 'all' }),
  Object.freeze({ id: 'tts-volume', keys: ['↑', '↓'], action: 'Increase / Decrease TTS volume by 10%', scope: 'Window & TTS', platform: 'all' }),
  Object.freeze({ id: 'tts-mute', keys: ['M'], action: 'Mute / Unmute TTS audio', scope: 'Window & TTS', platform: 'all' }),
  Object.freeze({ id: 'tts-speed', keys: ['S'], action: 'Cycle TTS playback speed', scope: 'Window & TTS', platform: 'all' }),
  Object.freeze({ id: 'tts-pitch', keys: ['P', 'Shift+P'], action: 'Adjust TTS voice pitch up / down', scope: 'Window & TTS', platform: 'all' }),
  Object.freeze({ id: 'podcast-turn-play', keys: ['Enter', 'Space'], action: 'Play focused podcast dialogue turn', scope: 'Podcast Studio', platform: 'all' }),
  Object.freeze({ id: 'podcast-search-esc', keys: ['Esc'], action: 'Clear podcast dialogue search filter', scope: 'Podcast Studio', platform: 'all' })
]);

export const DEFAULT_COMMAND_PALETTE_ITEMS: ReadonlyArray<CommandPaletteItem> = Object.freeze([
  Object.freeze({ id: 'open-history', title: 'Open History & Saved Summaries', description: 'Browse, search, and filter cached summaries', category: 'navigation', keywords: ['archive', 'recent', 'past', 'filter', 'tags'], platform: 'all' }),
  Object.freeze({ id: 'open-settings', title: 'Open Settings', description: 'Configure API keys, models, voices, and themes', category: 'settings', keywords: ['preferences', 'keys', 'theme', 'voice', 'options'], platform: 'all' }),
  Object.freeze({ id: 'open-quick-menu', title: 'Open Quick Menu', description: 'Toggle the quick launcher for summaries and controls', category: 'navigation', keywords: ['menu', 'launcher', 'toolbar'], platform: 'all' }),
  Object.freeze({ id: 'open-shortcuts', title: 'Keyboard Shortcuts', description: 'View all global, audio, and podcast shortcuts', category: 'settings', shortcut: '?', keywords: ['help', 'hotkeys', 'keys', 'cheatsheet'], platform: 'all' }),
  Object.freeze({ id: 'toggle-theme', title: 'Toggle Light / Dark Theme', description: 'Switch between light and dark surface appearance', category: 'settings', keywords: ['appearance', 'mode', 'night', 'day', 'color'], platform: 'all' }),
  Object.freeze({ id: 'toggle-readability', title: 'Toggle Readability Mode', description: 'Focus view with typography controls for the active summary', category: 'window', keywords: ['reader', 'focus', 'font', 'distraction'], platform: 'all' }),
  Object.freeze({ id: 'toggle-playback', title: 'Play / Pause Audio', description: 'Control summary TTS or podcast playback in the active window', category: 'playback', shortcut: 'Space', keywords: ['tts', 'listen', 'speak', 'podcast', 'stop'], platform: 'all' }),
  Object.freeze({ id: 'switch-summary', title: 'Switch to Summary View', description: 'Show the structured video summary in the active window', category: 'window', keywords: ['mode', 'brief', 'takeaways'], platform: 'all' }),
  Object.freeze({ id: 'switch-transcript', title: 'Switch to Transcript View', description: 'Show the searchable timestamped transcript', category: 'window', keywords: ['mode', 'captions', 'subtitles', 'search'], platform: 'all' }),
  Object.freeze({ id: 'switch-podcast', title: 'Switch to Podcast Studio', description: 'Open the interactive multi-host audio overview', category: 'window', keywords: ['mode', 'hosts', 'waveform', 'dialogue'], platform: 'all' }),
  Object.freeze({ id: 'export-markdown', title: 'Export Active Summary (.md)', description: 'Download Obsidian-ready Markdown for the active window', category: 'export', keywords: ['download', 'obsidian', 'notes', 'script'], platform: 'all' }),
  Object.freeze({ id: 'export-json', title: 'Export Active Summary (.json)', description: 'Download structured JSON data for the active window', category: 'export', keywords: ['download', 'backup', 'data'], platform: 'all' }),
  Object.freeze({ id: 'toggle-chat', title: 'Toggle AI Chat Drawer', description: 'Open or close the side-panel chat assistant', category: 'navigation', shortcut: 'Alt+Shift+C', keywords: ['drawer', 'chat', 'ask'], platform: 'simulator' }),
  Object.freeze({ id: 'copy-userscript', title: 'Copy Userscript Source', description: 'Copy the latest bundled .user.js to your clipboard', category: 'export', keywords: ['install', 'tampermonkey', 'violentmonkey'], platform: 'simulator' }),
  Object.freeze({ id: 'tab-simulator', title: 'Go to Simulator Tab', description: 'Inspect the interactive YouTube feed simulator', category: 'navigation', keywords: ['feed', 'home', 'cards'], platform: 'simulator' }),
  Object.freeze({ id: 'tab-code', title: 'Go to Userscript Source Tab', description: 'Browse the bundled userscript code', category: 'navigation', keywords: ['source', 'script', 'code'], platform: 'simulator' }),
  Object.freeze({ id: 'tab-tests', title: 'Go to Tests Tab', description: 'Review unit and acceptance test suites', category: 'navigation', keywords: ['qa', 'suite', 'checks'], platform: 'simulator' }),
  Object.freeze({ id: 'tab-docs', title: 'Go to Architecture Tab', description: 'Read system architecture and feature documentation', category: 'navigation', keywords: ['docs', 'overview', 'design'], platform: 'simulator' })
]);

export interface CommandPaletteFilterOptions {
  platform?: 'all' | 'simulator' | 'userscript';
  category?: CommandPaletteCategory | 'all';
}

export function filterCommandPaletteItems(
  items: ReadonlyArray<CommandPaletteItem> | null | undefined,
  rawQuery?: string | null,
  options: CommandPaletteFilterOptions = {}
): CommandPaletteItem[] {
  const list = Array.isArray(items) ? items : [];
  const platform = options.platform || 'all';
  const category = options.category || 'all';
  const q = String(rawQuery || '').trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  const eligible = list.filter((item) => {
    if (!item || !item.id || !item.title) return false;
    if (platform !== 'all' && item.platform && item.platform !== 'all' && item.platform !== platform) {
      return false;
    }
    if (category !== 'all' && item.category !== category) {
      return false;
    }
    return true;
  });

  if (tokens.length === 0) {
    return eligible.slice();
  }

  const scored: Array<{ item: CommandPaletteItem; score: number; index: number }> = [];
  for (let i = 0; i < eligible.length; i++) {
    const item = eligible[i];
    const titleLower = item.title.toLowerCase();
    const descLower = String(item.description || '').toLowerCase();
    const catLower = String(item.category || '').toLowerCase();
    const shortcutLower = String(item.shortcut || '').toLowerCase();
    const keywordsLower = Array.isArray(item.keywords) ? item.keywords.join(' ').toLowerCase() : '';
    const haystack = `${titleLower} ${descLower} ${catLower} ${shortcutLower} ${keywordsLower}`;

    let matchesAll = true;
    let score = 0;
    for (const token of tokens) {
      if (!haystack.includes(token)) {
        matchesAll = false;
        break;
      }
      if (titleLower.startsWith(token)) score += 10;
      else if (titleLower.includes(token)) score += 6;
      else if (keywordsLower.includes(token)) score += 4;
      else if (shortcutLower.includes(token)) score += 3;
      else score += 1;
    }
    if (matchesAll) {
      scored.push({ item, score, index: i });
    }
  }

  scored.sort((a, b) => (b.score !== a.score ? b.score - a.score : a.index - b.index));
  return scored.map((s) => s.item);
}

export interface CommandPaletteKeyEventLike {
  key?: string;
  code?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  shiftKey?: boolean;
  isComposing?: boolean;
  isEditable?: boolean;
  hasBlockingOverlay?: boolean;
}

export type CommandPaletteShortcutAction = 'toggle_palette' | 'open_shortcuts' | 'none';

export function resolveCommandPaletteShortcut(ev: CommandPaletteKeyEventLike | null | undefined): CommandPaletteShortcutAction {
  if (!ev || ev.isComposing) return 'none';
  const key = String(ev.key || '');
  const code = String(ev.code || '');
  const lowerKey = key.toLowerCase();

  // Ctrl+K / Cmd+K works even when non-blocking dialogs are open, unless Alt is held
  if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && (lowerKey === 'k' || code === 'KeyK')) {
    return 'toggle_palette';
  }

  // '?' opens shortcuts cheatsheet when not typing in an input or inside a blocking overlay
  if (
    !ev.ctrlKey &&
    !ev.metaKey &&
    !ev.altKey &&
    !ev.isEditable &&
    !ev.hasBlockingOverlay &&
    (key === '?' || (code === 'Slash' && ev.shiftKey))
  ) {
    return 'open_shortcuts';
  }

  return 'none';
}

export function groupKeyboardShortcutsByScope(
  shortcuts: ReadonlyArray<KeyboardShortcutEntry> | null | undefined,
  platform: 'all' | 'simulator' | 'userscript' = 'all'
): Array<{ scope: KeyboardShortcutEntry['scope']; items: KeyboardShortcutEntry[] }> {
  const list = Array.isArray(shortcuts) ? shortcuts : [];
  const order: KeyboardShortcutEntry['scope'][] = [
    'Global',
    'Window & TTS',
    'Podcast Studio',
    'Overlays & Dialogs'
  ];
  const map = new Map<KeyboardShortcutEntry['scope'], KeyboardShortcutEntry[]>();
  for (const sc of order) {
    map.set(sc, []);
  }
  for (const entry of list) {
    if (!entry) continue;
    if (platform !== 'all' && entry.platform && entry.platform !== 'all' && entry.platform !== platform) {
      continue;
    }
    const bucket = map.get(entry.scope);
    if (bucket) {
      bucket.push(entry);
    }
  }
  return order
    .map((scope) => ({ scope, items: map.get(scope) || [] }))
    .filter((group) => group.items.length > 0);
}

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

