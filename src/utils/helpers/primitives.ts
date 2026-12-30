export function formatSecondsToTimestamp(seconds: number): string {
  const s = Math.floor(seconds);
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = s % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function parseTimestampToSeconds(tsStr: string): number {
  const parts = tsStr.trim().split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return 0;
}

export function parseJumpTimecodeInput(raw: string): number | null {
  const cleaned = String(raw || '').replace(/[\[\]]/g, '').trim();
  if (!cleaned) return null;
  if (/^\d+s?$/i.test(cleaned)) {
    const secs = Number(cleaned.replace(/s$/i, ''));
    return Number.isFinite(secs) && secs >= 0 ? secs : null;
  }
  const parts = cleaned.split(':');
  if (parts.length !== 2 && parts.length !== 3) return null;
  if (parts.some((p) => !/^\d{1,2}$/.test(p))) return null;
  const nums = parts.map(Number);
  if (parts.length === 2) {
    const [m, s] = nums;
    if (s >= 60) return null;
    return m * 60 + s;
  }
  const [h, m, s] = nums;
  if (m >= 60 || s >= 60) return null;
  return h * 3600 + m * 60 + s;
}

/**
 * Validates and clamps voice pitch within [0.5, 2.0], defaulting to 1.0.
 */
export function clampPitch(val: unknown): number {
  const num = typeof val === 'number' ? val : parseFloat(String(val));
  if (isNaN(num) || !isFinite(num)) return 1.0;
  const clamped = Math.max(0.5, Math.min(2.0, num));
  return Math.round(clamped * 100) / 100;
}
