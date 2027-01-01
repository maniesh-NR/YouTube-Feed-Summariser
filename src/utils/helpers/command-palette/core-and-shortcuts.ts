// --- Command Palette & Keyboard Shortcuts Overlay Pure Helpers (Core & Shortcuts) ---
export type CommandPaletteCategory = 'navigation' | 'window' | 'playback' | 'export' | 'templates' | 'settings';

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

export interface KeyboardShortcutGroupLike {
  scope: string;
  items: ReadonlyArray<{ action: string; keys: ReadonlyArray<string>; id?: string; scope?: string; platform?: string }>;
}

export const COMMAND_PALETTE_CATEGORY_LABELS: Readonly<Record<CommandPaletteCategory, string>> = Object.freeze({
  navigation: 'Navigation',
  window: 'Active Window',
  playback: 'Audio & Playback',
  export: 'Export & Copy',
  templates: 'Prompt Templates',
  settings: 'Settings & Help'
});

export const DEFAULT_KEYBOARD_SHORTCUTS: ReadonlyArray<KeyboardShortcutEntry> = Object.freeze([
  Object.freeze({ id: 'open-palette', keys: ['Ctrl / ⌘', 'K'], action: 'Open Command Palette', scope: 'Global', platform: 'all' }),
  Object.freeze({ id: 'open-shortcuts', keys: ['?'], action: 'Show Keyboard Shortcuts', scope: 'Global', platform: 'all' }),
  Object.freeze({ id: 'toggle-chat', keys: ['Alt', 'Shift', 'C'], action: 'Toggle AI Chat Drawer', scope: 'Global', platform: 'simulator' }),
  Object.freeze({ id: 'escape-dismiss', keys: ['Esc'], action: 'Close top dialog, popover, search, or minimize window', scope: 'Overlays & Dialogs', platform: 'all' }),
  Object.freeze({ id: 'history-list-nav', keys: ['↑', '↓', 'Enter'], action: 'Navigate History list and reopen selected summary', scope: 'Overlays & Dialogs', platform: 'all' }),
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

  if ((ev.ctrlKey || ev.metaKey) && !ev.altKey && !ev.shiftKey && (lowerKey === 'k' || code === 'KeyK')) {
    return 'toggle_palette';
  }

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

export function filterKeyboardShortcutGroups<T extends KeyboardShortcutGroupLike>(
  groups: ReadonlyArray<T> | null | undefined,
  rawQuery?: string | null
): Array<{ scope: T['scope']; items: Array<T['items'][number]> }> {
  const list = Array.isArray(groups) ? groups : [];
  const q = String(rawQuery || '').trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];
  if (tokens.length === 0) {
    return list
      .filter((g) => g && Array.isArray(g.items) && g.items.length > 0)
      .map((g) => ({ scope: g.scope, items: g.items.slice() }));
  }
  const out: Array<{ scope: T['scope']; items: Array<T['items'][number]> }> = [];
  for (const group of list) {
    if (!group || !Array.isArray(group.items)) continue;
    const scopeLower = String(group.scope || '').toLowerCase();
    const matched = group.items.filter((entry: T['items'][number]) => {
      if (!entry) return false;
      const keysText = Array.isArray(entry.keys) ? entry.keys.join(' ').toLowerCase() : '';
      const haystack = `${scopeLower} ${String(entry.action || '').toLowerCase()} ${keysText}`;
      return tokens.every((tok) => haystack.includes(tok));
    });
    if (matched.length > 0) {
      out.push({ scope: group.scope, items: matched });
    }
  }
  return out;
}

export interface ShortcutHighlightSegment {
  text: string;
  match: boolean;
}

export function splitTextByHighlightTokens(
  text: string | null | undefined,
  rawQuery?: string | null
): ShortcutHighlightSegment[] {
  const source = String(text ?? '');
  if (!source) return [];
  const q = String(rawQuery || '').trim().toLowerCase();
  const tokens = Array.from(new Set(q ? q.split(/\s+/).filter(Boolean) : []));
  if (tokens.length === 0) return [{ text: source, match: false }];

  const lower = source.toLowerCase();
  const ranges: Array<[number, number]> = [];
  for (const tok of tokens) {
    let from = 0;
    while (from < lower.length) {
      const idx = lower.indexOf(tok, from);
      if (idx === -1) break;
      ranges.push([idx, idx + tok.length]);
      from = idx + tok.length;
    }
  }
  if (ranges.length === 0) return [{ text: source, match: false }];
  ranges.sort((a, b) => (a[0] !== b[0] ? a[0] - b[0] : b[1] - a[1]));

  const merged: Array<[number, number]> = [];
  for (const [start, end] of ranges) {
    const prev = merged[merged.length - 1];
    if (prev && start <= prev[1]) {
      if (end > prev[1]) prev[1] = end;
    } else {
      merged.push([start, end]);
    }
  }

  const out: ShortcutHighlightSegment[] = [];
  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) out.push({ text: source.slice(cursor, start), match: false });
    out.push({ text: source.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < source.length) out.push({ text: source.slice(cursor), match: false });
  return out;
}

export function formatShortcutCopyText(
  entry: { action?: string | null; keys?: ReadonlyArray<string> | null } | null | undefined
): string {
  if (!entry) return '';
  const action = String(entry.action || '').trim();
  const keys = Array.isArray(entry.keys)
    ? entry.keys.map((k) => String(k || '').trim()).filter(Boolean)
    : [];
  const keysText = keys.join(' + ');
  if (action && keysText) return `${action} (${keysText})`;
  return action || keysText;
}

export function formatAllShortcutGroupsCopyText(
  groups: ReadonlyArray<KeyboardShortcutGroupLike> | null | undefined
): string {
  const list = Array.isArray(groups) ? groups : [];
  const blocks: string[] = [];
  for (const group of list) {
    if (!group || !Array.isArray(group.items) || group.items.length === 0) continue;
    const lines = group.items
      .map((entry: { action?: string | null; keys?: ReadonlyArray<string> | null } | null | undefined) =>
        formatShortcutCopyText(entry)
      )
      .filter(Boolean)
      .map((line: string) => `- ${line}`);
    if (lines.length === 0) continue;
    const heading = String(group.scope || '').trim();
    blocks.push(heading ? `${heading}\n${lines.join('\n')}` : lines.join('\n'));
  }
  return blocks.join('\n\n');
}
