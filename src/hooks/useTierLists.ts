import { useState, useEffect, useCallback } from 'react';

export interface TierRow {
  id: string;
  label: string;
  color: string;
  flagIds: string[];
}

export interface TierList {
  id: string;
  name: string;
  tiers: TierRow[];
  unrankedFlagIds: string[];
  createdAt: number;
  updatedAt: number;
}

export const TIER_COLOR_PRESETS = [
  { name: 'Red', value: '#ef4444' },
  { name: 'Orange', value: '#f97316' },
  { name: 'Amber', value: '#f59e0b' },
  { name: 'Yellow', value: '#eab308' },
  { name: 'Lime', value: '#84cc16' },
  { name: 'Emerald', value: '#10b981' },
  { name: 'Cyan', value: '#06b6d4' },
  { name: 'Blue', value: '#3b82f6' },
  { name: 'Indigo', value: '#6366f1' },
  { name: 'Purple', value: '#a855f7' },
  { name: 'Pink', value: '#ec4899' },
  { name: 'Slate', value: '#64748b' },
] as const;

export const DEFAULT_TIER_LABELS = ['S', 'A', 'B', 'C', 'D', 'F', 'G', 'H', 'I', 'J'];

export const DEFAULT_TIER_COLORS = [
  '#ef4444', // S - Red
  '#f97316', // A - Orange
  '#f59e0b', // B - Amber
  '#eab308', // C - Yellow
  '#84cc16', // D - Lime
  '#10b981', // F - Emerald
  '#06b6d4', // G - Cyan
  '#3b82f6', // H - Blue
  '#6366f1', // I - Indigo
  '#a855f7', // J - Purple
];

export function generateId(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : Math.random().toString(36).substring(2, 11);
}

export function createDefaultTiers(count: number): TierRow[] {
  const clamped = Math.max(1, Math.min(10, Math.round(count)));
  return Array.from({ length: clamped }, (_, i) => ({
    id: generateId(),
    label: DEFAULT_TIER_LABELS[i] ?? `Tier ${i + 1}`,
    color: DEFAULT_TIER_COLORS[i % DEFAULT_TIER_COLORS.length],
    flagIds: [],
  }));
}

const STORAGE_KEY = 'vexilla_tier_lists';
const TIER_LISTS_CHANGE_EVENT = 'vexilla_tier_lists_changed';

function sanitizeTierLists(lists: TierList[]): TierList[] {
  const seenListIds = new Set<string>();
  const sanitized: TierList[] = [];

  for (const list of lists) {
    if (!list || !list.id || seenListIds.has(list.id)) continue;
    seenListIds.add(list.id);

    const seenFlags = new Set<string>();
    const seenTierIds = new Set<string>();
    const tiers: TierRow[] = [];

    if (Array.isArray(list.tiers)) {
      for (const t of list.tiers) {
        if (!t || typeof t !== 'object') continue;
        const tid = t.id && !seenTierIds.has(t.id) ? t.id : generateId();
        seenTierIds.add(tid);
        const flagIds: string[] = [];
        if (Array.isArray(t.flagIds)) {
          for (const fid of t.flagIds) {
            if (typeof fid === 'string' && !seenFlags.has(fid)) {
              seenFlags.add(fid);
              flagIds.push(fid);
            }
          }
        }
        tiers.push({
          id: tid,
          label: typeof t.label === 'string' ? t.label : 'Tier',
          color: typeof t.color === 'string' && t.color ? t.color : '#64748b',
          flagIds,
        });
      }
    }

    const unrankedFlagIds: string[] = [];
    if (Array.isArray(list.unrankedFlagIds)) {
      for (const fid of list.unrankedFlagIds) {
        if (typeof fid === 'string' && !seenFlags.has(fid)) {
          seenFlags.add(fid);
          unrankedFlagIds.push(fid);
        }
      }
    }

    sanitized.push({
      id: list.id,
      name: typeof list.name === 'string' && list.name.trim() ? list.name.trim() : 'Untitled Tier List',
      tiers: tiers.length > 0 ? tiers : createDefaultTiers(5),
      unrankedFlagIds,
      createdAt: typeof list.createdAt === 'number' ? list.createdAt : Date.now(),
      updatedAt: typeof list.updatedAt === 'number' ? list.updatedAt : Date.now(),
    });
  }

  return sanitized;
}

function getStoredTierLists(): TierList[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? sanitizeTierLists(parsed) : [];
  } catch (e) {
    console.error('Failed to load tier lists', e);
    return [];
  }
}

export function useTierLists() {
  const [tierLists, setTierLists] = useState<TierList[]>(() => getStoredTierLists());

  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) {
        setTierLists(getStoredTierLists());
      }
    };

    const handleCustomEvent = (e: Event) => {
      const customEvent = e as CustomEvent<TierList[]>;
      if (customEvent.detail && Array.isArray(customEvent.detail)) {
        setTierLists(customEvent.detail);
      } else {
        setTierLists(getStoredTierLists());
      }
    };

    window.addEventListener('storage', handleStorage);
    window.addEventListener(TIER_LISTS_CHANGE_EVENT, handleCustomEvent);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(TIER_LISTS_CHANGE_EVENT, handleCustomEvent);
    };
  }, []);

  const saveTierLists = useCallback((updaterOrList: TierList[] | ((prev: TierList[]) => TierList[])) => {
    setTierLists((prev) => {
      const rawNext = typeof updaterOrList === 'function' ? updaterOrList(prev) : updaterOrList;
      const next = sanitizeTierLists(rawNext);
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
        window.dispatchEvent(new CustomEvent(TIER_LISTS_CHANGE_EVENT, { detail: next }));
      } catch (e) {
        console.error('Failed to save tier lists', e);
      }
      return next;
    });
  }, []);

  const createTierList = useCallback(
    (name: string, tiers: TierRow[], initialFlagIds: string[] = []): TierList => {
      const now = Date.now();
      const newList: TierList = {
        id: generateId(),
        name: name.trim() || 'Untitled Tier List',
        tiers: tiers.map((t) => ({ ...t, id: t.id || generateId(), flagIds: [] })),
        unrankedFlagIds: Array.from(new Set(initialFlagIds)),
        createdAt: now,
        updatedAt: now,
      };
      saveTierLists((prev) => [newList, ...prev]);
      return newList;
    },
    [saveTierLists]
  );

  const updateTierListName = useCallback(
    (id: string, name: string) => {
      const trimmed = name.trim();
      if (!trimmed) return;
      saveTierLists((prev) =>
        prev.map((l) => (l.id === id ? { ...l, name: trimmed, updatedAt: Date.now() } : l))
      );
    },
    [saveTierLists]
  );

  const updateTierList = useCallback(
    (id: string, updater: (list: TierList) => TierList) => {
      saveTierLists((prev) =>
        prev.map((l) => {
          if (l.id !== id) return l;
          return { ...updater(l), updatedAt: Date.now() };
        })
      );
    },
    [saveTierLists]
  );

  const deleteTierList = useCallback(
    (id: string) => {
      saveTierLists((prev) => prev.filter((l) => l.id !== id));
    },
    [saveTierLists]
  );

  return {
    tierLists,
    createTierList,
    updateTierListName,
    updateTierList,
    deleteTierList,
  };
}
