import { sanitizeYouTubeVideoId } from './security-urls';

export interface StoryboardLevelConfig {
  levelIdx: number;
  w: number;
  h: number;
  count: number;
  cols: number;
  rows: number;
  intervalMs: number;
  name: string;
  sigh: string;
}

export interface StoryboardConfig {
  baseUrl: string;
  level: StoryboardLevelConfig;
}

export function parseStoryboardSpecString(specStr: string): StoryboardConfig | null {
  const raw = String(specStr || '').trim();
  if (!raw || !raw.includes('|')) return null;
  const unescaped = raw
    .replace(/\\u0026/g, '&')
    .replace(/\\\//g, '/');
  const parts = unescaped.split('|');
  const baseUrl = (parts[0] || '').trim();
  if (!baseUrl || !/^https?:\/\//i.test(baseUrl)) return null;

  const levels: StoryboardLevelConfig[] = [];
  for (let i = 1; i < parts.length; i++) {
    const fields = parts[i].split('#');
    if (fields.length < 7) continue;
    const w = parseInt(fields[0], 10);
    const h = parseInt(fields[1], 10);
    const count = parseInt(fields[2], 10);
    const cols = parseInt(fields[3], 10);
    const rows = parseInt(fields[4], 10);
    const intervalMs = parseInt(fields[5], 10);
    const name = fields[6] || '';
    const sigh = fields[7] || '';
    if (
      !Number.isFinite(w) || w <= 0 ||
      !Number.isFinite(h) || h <= 0 ||
      !Number.isFinite(cols) || cols <= 0 ||
      !Number.isFinite(rows) || rows <= 0 ||
      !Number.isFinite(intervalMs) || intervalMs <= 0
    ) {
      continue;
    }
    levels.push({
      levelIdx: i - 1,
      w,
      h,
      count: Number.isFinite(count) && count > 0 ? count : cols * rows,
      cols,
      rows,
      intervalMs,
      name,
      sigh
    });
  }
  if (!levels.length) return null;
  const best = levels[levels.length - 1];
  return { baseUrl, level: best };
}

export interface StoryboardFrameInfo {
  url: string;
  x: number;
  y: number;
  w: number;
  h: number;
  col: number;
  row: number;
  cols: number;
  rows: number;
  bgSize: string;
  bgPosX: string;
  bgPosY: string;
}

export function computeStoryboardFrameInfo(config: StoryboardConfig, seconds: number): StoryboardFrameInfo {
  const { baseUrl, level } = config;
  const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const rawIdx = Math.floor((safeSec * 1000) / Math.max(1, level.intervalMs));
  const maxIdx = level.count > 0 ? level.count - 1 : rawIdx;
  const idx = Math.max(0, Math.min(maxIdx, rawIdx));
  const cols = Math.max(1, level.cols || 1);
  const rows = Math.max(1, level.rows || 1);
  const perSheet = cols * rows;
  const sheetIdx = Math.floor(idx / perSheet);
  const inSheetIdx = idx % perSheet;
  const col = inSheetIdx % cols;
  const row = Math.floor(inSheetIdx / cols);

  const name = (level.name || 'M$M').replace('$M', String(sheetIdx));
  let url = baseUrl.replace('$L', String(level.levelIdx)).replace('$N', name);
  if (level.sigh && !/[?&]sigh=/.test(url)) {
    url += (url.includes('?') ? '&' : '?') + `sigh=${encodeURIComponent(level.sigh)}`;
  }

  const pctX = cols > 1 ? Math.round((col / (cols - 1)) * 10000) / 100 : 0;
  const pctY = rows > 1 ? Math.round((row / (rows - 1)) * 10000) / 100 : 0;

  return {
    url,
    x: col * level.w,
    y: row * level.h,
    w: level.w,
    h: level.h,
    col,
    row,
    cols,
    rows,
    bgSize: `${cols * 100}% ${rows * 100}%`,
    bgPosX: `${pctX}%`,
    bgPosY: `${pctY}%`
  };
}

export function getVideoThumbnailFallbackUrl(
  videoId: string,
  seconds = 0,
  durationSeconds = 0
): string {
  const validId = sanitizeYouTubeVideoId(videoId);
  if (!validId) return '';
  const cleanId = encodeURIComponent(validId);
  const safeSec = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  let slot = 2;
  if (durationSeconds > 0) {
    const ratio = safeSec / durationSeconds;
    slot = ratio < 0.34 ? 1 : ratio < 0.68 ? 2 : 3;
  } else if (safeSec > 0) {
    slot = (Math.floor(safeSec / 45) % 3) + 1;
  }
  return `https://i.ytimg.com/vi/${cleanId}/hq${slot}.jpg`;
}
