import { Flag } from '../types';

export interface DailyFlagRecord {
  date: string; // YYYY-MM-DD (UTC)
  flagId: string;
  pinned?: boolean;
  updatedAt: number;
}

const DAILY_FLAG_STORAGE_KEY = 'vexilla_daily_flag_v1';
const DAILY_FLAG_COLLAPSED_KEY = 'vexilla_daily_flag_collapsed_v1';

/** Returns today's UTC date string (YYYY-MM-DD) so all users share the same day boundary. */
export function getTodayDateKey(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** Deterministic FNV-1a 32-bit unsigned hash. */
export function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Deterministically picks a flag for `dateKey` across ALL flags regardless of
 * category. Sorting by `id` ensures consistent ordering across sessions.
 */
export function pickDeterministicDailyFlag(flags: Flag[], dateKey: string): Flag | null {
  if (flags.length === 0) return null;
  const ids = flags.map((f) => f.id).sort();
  const targetId = ids[hashString(`vexilla-daily:${dateKey}`) % ids.length];
  return flags.find((f) => f.id === targetId) || flags[0];
}

export function loadLocalDailyFlag(): DailyFlagRecord | null {
  try {
    const raw = localStorage.getItem(DAILY_FLAG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyFlagRecord>;
    if (
      typeof parsed?.date === 'string' &&
      typeof parsed?.flagId === 'string' &&
      parsed.date.trim() &&
      parsed.flagId.trim()
    ) {
      return {
        date: parsed.date.trim(),
        flagId: parsed.flagId.trim(),
        pinned: Boolean(parsed.pinned),
        updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : 0,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLocalDailyFlag(record: DailyFlagRecord): void {
  try {
    localStorage.setItem(DAILY_FLAG_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadDailyFlagCollapsed(): boolean {
  try {
    return localStorage.getItem(DAILY_FLAG_COLLAPSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveDailyFlagCollapsed(collapsed: boolean): void {
  try {
    localStorage.setItem(DAILY_FLAG_COLLAPSED_KEY, collapsed ? '1' : '0');
  } catch {
    // Ignore storage errors
  }
}
