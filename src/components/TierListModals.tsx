import React, { useState, useRef, useEffect, useMemo } from 'react';
import { X, Plus, Trash2, AlertTriangle, Search, Check, Minus, FolderHeart, Sparkles, RotateCcw } from 'lucide-react';
import {
  TierList,
  TierRow,
  TIER_COLOR_PRESETS,
  DEFAULT_TIER_LABELS,
  DEFAULT_TIER_COLORS,
  createDefaultTiers,
  generateId,
} from '../hooks/useTierLists';
import { ALL_CATEGORIES, ALL_CONTINENTS, Category, Continent, Flag } from '../types';
import { Collection } from '../hooks/useCollections';
import { FlagImage } from './FlagImage';
import {
  getAdminTypeKey,
  getParentKey,
  getSubnationalCountry,
  getTopLevelLabel,
  isSubnationalFlag,
  NO_PARENT_VALUE,
} from '../lib/subnational';

/* -------------------------------------------------------------------------- */
/*                           Create Tier List Modal                           */
/* -------------------------------------------------------------------------- */

interface CreateTierListModalProps {
  allFlags: Flag[];
  collections: Collection[];
  onClose: () => void;
  onSubmit: (name: string, tiers: TierRow[], initialFlagIds: string[]) => void;
}

type StarterSource =
  | { type: 'empty' }
  | { type: 'category'; category: Category }
  | { type: 'continent'; continent: Continent }
  | { type: 'collection'; collectionId: string };

export function CreateTierListModal({
  allFlags,
  collections,
  onClose,
  onSubmit,
}: CreateTierListModalProps) {
  const [name, setName] = useState('');
  const [tiers, setTiers] = useState<TierRow[]>(() => createDefaultTiers(5));
  const [source, setSource] = useState<StarterSource>({ type: 'empty' });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const setTierCount = (nextCount: number) => {
    const clamped = Math.max(2, Math.min(10, nextCount));
    setTiers((prev) => {
      if (clamped === prev.length) return prev;
      if (clamped < prev.length) return prev.slice(0, clamped);
      const added: TierRow[] = [];
      for (let i = prev.length; i < clamped; i++) {
        added.push({
          id: generateId(),
          label: DEFAULT_TIER_LABELS[i] ?? `Tier ${i + 1}`,
          color: DEFAULT_TIER_COLORS[i % DEFAULT_TIER_COLORS.length],
          flagIds: [],
        });
      }
      return [...prev, ...added];
    });
  };

  const updateTierLabel = (id: string, label: string) => {
    setTiers((prev) => prev.map((t) => (t.id === id ? { ...t, label } : t)));
  };

  const cycleTierColor = (id: string) => {
    setTiers((prev) =>
      prev.map((t) => {
        if (t.id !== id) return t;
        const idx = TIER_COLOR_PRESETS.findIndex((c) => c.value === t.color);
        const next = TIER_COLOR_PRESETS[(idx + 1) % TIER_COLOR_PRESETS.length];
        return { ...t, color: next.value };
      })
    );
  };

  const starterFlagIds = useMemo(() => {
    if (source.type === 'empty') return [];
    if (source.type === 'category') {
      return allFlags.filter((f) => f.category === source.category).map((f) => f.id);
    }
    if (source.type === 'continent') {
      return allFlags
        .filter((f) => f.category === 'Sovereign States' && f.continent === source.continent)
        .map((f) => f.id);
    }
    if (source.type === 'collection') {
      const col = collections.find((c) => c.id === source.collectionId);
      if (!col) return [];
      const validIds = new Set(allFlags.map((f) => f.id));
      return col.flagIds.filter((id) => validIds.has(id));
    }
    return [];
  }, [source, allFlags, collections]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const cleanedTiers = tiers.map((t, idx) => ({
      ...t,
      label: t.label.trim() || DEFAULT_TIER_LABELS[idx] || `Tier ${idx + 1}`,
    }));
    onSubmit(name.trim(), cleanedTiers, starterFlagIds);
    onClose();
  };

  const sourceValue =
    source.type === 'empty'
      ? 'empty'
      : source.type === 'category'
      ? `cat:${source.category}`
      : source.type === 'continent'
      ? `cont:${source.continent}`
      : `col:${source.collectionId}`;

  const handleSourceChange = (val: string) => {
    if (val === 'empty') {
      setSource({ type: 'empty' });
    } else if (val.startsWith('cat:')) {
      setSource({ type: 'category', category: val.slice(4) as Category });
    } else if (val.startsWith('cont:')) {
      setSource({ type: 'continent', continent: val.slice(5) as Continent });
    } else if (val.startsWith('col:')) {
      setSource({ type: 'collection', collectionId: val.slice(4) });
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-[60] bg-zinc-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none p-4">
        <div className="bg-white dark:bg-zinc-900 w-full max-w-lg rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 pointer-events-auto overflow-hidden flex flex-col max-h-[90vh]">
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800">
            <h3 className="font-bold text-base text-zinc-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-500" />
              New Tier List
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="p-5 flex flex-col gap-5 overflow-y-auto">
            {/* Name */}
            <div>
              <label
                htmlFor="tierlist-name"
                className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Tier List Name
              </label>
              <input
                id="tierlist-name"
                ref={inputRef}
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Best European Flags"
                className="w-full bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {/* Tier Count & Editable Labels */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-semibold text-zinc-700 dark:text-zinc-300">
                  Tiers ({tiers.length})
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setTierCount(tiers.length - 1)}
                    disabled={tiers.length <= 2}
                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                    aria-label="Remove a tier"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-bold w-6 text-center text-zinc-700 dark:text-zinc-200">
                    {tiers.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setTierCount(tiers.length + 1)}
                    disabled={tiers.length >= 10}
                    className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 text-zinc-700 dark:text-zinc-300 transition-colors cursor-pointer"
                    aria-label="Add a tier"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {tiers.map((tier, idx) => (
                  <div
                    key={tier.id}
                    className="flex items-center gap-2 p-1.5 rounded-xl bg-zinc-50 dark:bg-zinc-800/70 border border-zinc-200 dark:border-zinc-700/70"
                  >
                    <button
                      type="button"
                      onClick={() => cycleTierColor(tier.id)}
                      className="w-7 h-7 rounded-lg shrink-0 border border-black/10 shadow-xs cursor-pointer transition-transform active:scale-95"
                      style={{ backgroundColor: tier.color }}
                      title="Click to cycle color"
                      aria-label={`Change color for tier ${idx + 1}`}
                    />
                    <input
                      type="text"
                      value={tier.label}
                      onChange={(e) => updateTierLabel(tier.id, e.target.value)}
                      placeholder={DEFAULT_TIER_LABELS[idx] ?? `Tier ${idx + 1}`}
                      maxLength={24}
                      className="flex-1 min-w-0 bg-transparent text-sm font-semibold text-zinc-900 dark:text-zinc-100 px-1 py-0.5 focus:outline-none focus:ring-1 focus:ring-indigo-500 rounded-md"
                    />
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-zinc-400 dark:text-zinc-500 mt-1.5">
                Tip: Click a color swatch to cycle colors. You can also edit tiers anytime later.
              </p>
            </div>

            {/* Starter Flag Set */}
            <div>
              <label
                htmlFor="tierlist-source"
                className="block text-sm font-semibold text-zinc-700 dark:text-zinc-300 mb-1.5"
              >
                Starting Flags (optional)
              </label>
              <select
                id="tierlist-source"
                value={sourceValue}
                onChange={(e) => handleSourceChange(e.target.value)}
                className="w-full bg-white dark:bg-zinc-950 border border-zinc-300 dark:border-zinc-700 rounded-xl px-3.5 py-2.5 text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="empty">Start empty (add flags manually)</option>
                <optgroup label="Sovereign States by Continent">
                  {ALL_CONTINENTS.map((cont) => (
                    <option key={cont} value={`cont:${cont}`}>
                      {cont} (Sovereign States)
                    </option>
                  ))}
                </optgroup>
                <optgroup label="By Category">
                  {ALL_CATEGORIES.map((cat) => (
                    <option key={cat} value={`cat:${cat}`}>
                      {cat}
                    </option>
                  ))}
                </optgroup>
                {collections.length > 0 && (
                  <optgroup label="From Your Collections">
                    {collections.map((col) => (
                      <option key={col.id} value={`col:${col.id}`}>
                        {col.name} ({col.flagIds.length} flags)
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
              {starterFlagIds.length > 0 && (
                <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1.5 font-medium">
                  Will start with {starterFlagIds.length} flag{starterFlagIds.length === 1 ? '' : 's'} in the unranked pool.
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-medium text-zinc-600 dark:text-zinc-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={!name.trim()}
                className="px-5 py-2 rounded-xl text-sm font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:hover:bg-indigo-600 text-white transition-colors shadow-xs cursor-pointer"
              >
                Create Tier List
              </button>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                           Delete Tier List Modal                           */
/* -------------------------------------------------------------------------- */

interface DeleteTierListModalProps {
  tierList: TierList;
  onClose: () => void;
  onConfirm: () => void;
}

export function DeleteTierListModal({
  tierList,
  onClose,
  onConfirm,
}: DeleteTierListModalProps) {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const totalFlags =
    tierList.unrankedFlagIds.length +
    tierList.tiers.reduce((sum, t) => sum + t.flagIds.length, 0);

  return (
    <>
      <div className="fixed inset-0 z-[60] bg-zinc-900/50 backdrop-blur-xs" onClick={onClose} />
      <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none px-4">
        <div className="bg-white dark:bg-zinc-900 w-full max-w-md rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 pointer-events-auto overflow-hidden flex flex-col">
          <div className="flex items-center justify-between px-5 py-4 border-b border-zinc-100 dark:border-zinc-800">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-100 dark:border-rose-900/60">
                <Trash2 className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-zinc-900 dark:text-white">Delete Tier List</h3>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 transition-colors cursor-pointer"
              aria-label="Close dialog"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 space-y-3">
            <p className="text-sm text-zinc-700 dark:text-zinc-300">
              Are you sure you want to delete{' '}
              <strong className="font-semibold text-zinc-900 dark:text-white">
                "{tierList.name}"
              </strong>
              ?
            </p>
            <div className="p-3 rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900/50 text-xs text-amber-800 dark:text-amber-300 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <span>
                This tier list has <strong>{tierList.tiers.length}</strong> tiers and{' '}
                <strong>{totalFlags}</strong> flag{totalFlags === 1 ? '' : 's'}. Deleting it removes
                the saved ranking, while all flags remain in the dictionary.
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-zinc-50 dark:bg-zinc-900/80 border-t border-zinc-100 dark:border-zinc-800">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={onConfirm}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-rose-600 hover:bg-rose-700 active:bg-rose-800 text-white shadow-xs hover:shadow transition-all cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Delete Tier List</span>
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/*                        Add Flags to Tier List Modal                        */
/* -------------------------------------------------------------------------- */

interface AddFlagsModalProps {
  allFlags: Flag[];
  collections: Collection[];
  existingFlagIds: Set<string>;
  onClose: () => void;
  onAddFlags: (flagIds: string[]) => void;
}

const INITIAL_DISPLAY_LIMIT = 200;

function getFlagCountryGroup(flag: Flag): string {
  if (isSubnationalFlag(flag)) return getSubnationalCountry(flag);
  return (flag.country || '').trim();
}

export function AddFlagsModal({
  allFlags,
  collections,
  existingFlagIds,
  onClose,
  onAddFlags,
}: AddFlagsModalProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('Sovereign States');
  const [continentFilter, setContinentFilter] = useState<string>('All');
  const [countryFilter, setCountryFilter] = useState<string>('All');
  const [parentRegionFilter, setParentRegionFilter] = useState<string>('All');
  const [adminTypeFilter, setAdminTypeFilter] = useState<string>('All');
  const [statusFilter, setStatusFilter] = useState<string>('All');
  const [showSelectedOnly, setShowSelectedOnly] = useState(false);
  const [displayLimit, setDisplayLimit] = useState(INITIAL_DISPLAY_LIMIT);

  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [anchorFlagId, setAnchorFlagId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    searchRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Reset display limit when filters change
  useEffect(() => {
    setDisplayLimit(INITIAL_DISPLAY_LIMIT);
  }, [search, categoryFilter, continentFilter, countryFilter, parentRegionFilter, adminTypeFilter, statusFilter, showSelectedOnly]);

  // Stage 1: Category / Collection + Continent scope (used to populate Country/Status options)
  const scopedFlags = useMemo(() => {
    const isCollection = categoryFilter.startsWith('col:');
    let collectionIdSet: Set<string> | null = null;
    if (isCollection) {
      const col = collections.find((c) => c.id === categoryFilter.slice(4));
      collectionIdSet = new Set(col?.flagIds ?? []);
    }

    return allFlags.filter((flag) => {
      if (collectionIdSet) {
        if (!collectionIdSet.has(flag.id)) return false;
      } else if (categoryFilter !== 'All' && flag.category !== categoryFilter) {
        return false;
      }
      if (continentFilter !== 'All' && flag.continent !== continentFilter) {
        return false;
      }
      return true;
    });
  }, [allFlags, collections, categoryFilter, continentFilter]);

  // Country options inside current category/continent scope
  const countryOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of scopedFlags) {
      const c = getFlagCountryGroup(f);
      if (c) counts.set(c, (counts.get(c) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [scopedFlags]);

  // Stage 2: Country-scoped flags (used to populate Parent Region & Admin Type options)
  const countryScopedFlags = useMemo(() => {
    if (countryFilter === 'All') return scopedFlags;
    return scopedFlags.filter((f) => getFlagCountryGroup(f) === countryFilter);
  }, [scopedFlags, countryFilter]);

  // Parent region options inside current country scope
  const parentRegionOptions = useMemo(() => {
    const counts = new Map<string, number>();
    let noneCount = 0;
    let hasAnyParent = false;
    for (const f of countryScopedFlags) {
      const p = getParentKey(f);
      if (p) {
        hasAnyParent = true;
        counts.set(p, (counts.get(p) || 0) + 1);
      } else if (isSubnationalFlag(f)) {
        noneCount++;
      }
    }
    if (!hasAnyParent) return { items: [] as [string, number][], noneCount: 0, noneLabel: 'Top-level' };
    const noneLabel = getTopLevelLabel(
      allFlags,
      countryFilter === 'All' ? [] : [countryFilter]
    );
    return {
      items: Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0])),
      noneCount,
      noneLabel,
    };
  }, [countryScopedFlags, allFlags, countryFilter]);

  // Admin type options inside current country scope
  const adminTypeOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of countryScopedFlags) {
      if (!isSubnationalFlag(f)) continue;
      const t = getAdminTypeKey(f);
      counts.set(t, (counts.get(t) || 0) + 1);
    }
    if (counts.size <= 1) return [] as [string, number][];
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [countryScopedFlags]);

  // Status options inside current country scope
  const statusOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const f of countryScopedFlags) {
      const s = (f.status || '').trim() || 'unspecified';
      counts.set(s, (counts.get(s) || 0) + 1);
    }
    if (counts.size <= 1) return [] as [string, number][];
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [countryScopedFlags]);

  // Final filtered flag list
  const filteredFlags = useMemo(() => {
    if (showSelectedOnly) {
      return allFlags.filter((f) => selectedIds.has(f.id));
    }

    const term = search.toLowerCase().trim();
    return countryScopedFlags.filter((flag) => {
      if (parentRegionFilter !== 'All') {
        const p = getParentKey(flag);
        if (parentRegionFilter === NO_PARENT_VALUE) {
          if (p) return false;
        } else if (p !== parentRegionFilter) {
          return false;
        }
      }

      if (adminTypeFilter !== 'All') {
        if (!isSubnationalFlag(flag)) return false;
        if (getAdminTypeKey(flag) !== adminTypeFilter) return false;
      }

      if (statusFilter !== 'All') {
        const s = (flag.status || '').trim() || 'unspecified';
        if (s !== statusFilter) return false;
      }

      if (!term) return true;
      return (
        flag.name.toLowerCase().includes(term) ||
        flag.code.toLowerCase().includes(term) ||
        (flag.country && flag.country.toLowerCase().includes(term)) ||
        (flag.parentRegion && flag.parentRegion.toLowerCase().includes(term)) ||
        (flag.continent && flag.continent.toLowerCase().includes(term)) ||
        (flag.aliases && flag.aliases.some((a) => a && a.toLowerCase().includes(term))) ||
        (flag.tags && flag.tags.some((t) => t && t.toLowerCase().includes(term)))
      );
    });
  }, [
    showSelectedOnly,
    allFlags,
    selectedIds,
    countryScopedFlags,
    parentRegionFilter,
    adminTypeFilter,
    statusFilter,
    search,
  ]);

  const selectableFiltered = useMemo(
    () => filteredFlags.filter((f) => !existingFlagIds.has(f.id)),
    [filteredFlags, existingFlagIds]
  );

  const visibleFlags = useMemo(
    () => filteredFlags.slice(0, displayLimit),
    [filteredFlags, displayLimit]
  );

  const hasSecondaryFilters =
    countryOptions.length > 0 ||
    parentRegionOptions.items.length > 0 ||
    adminTypeOptions.length > 0 ||
    statusOptions.length > 0;

  const hasActiveFilters =
    search.trim() !== '' ||
    continentFilter !== 'All' ||
    countryFilter !== 'All' ||
    parentRegionFilter !== 'All' ||
    adminTypeFilter !== 'All' ||
    statusFilter !== 'All' ||
    showSelectedOnly;

  const handleCategoryChange = (next: string) => {
    setCategoryFilter(next);
    setCountryFilter('All');
    setParentRegionFilter('All');
    setAdminTypeFilter('All');
    setStatusFilter('All');
    setShowSelectedOnly(false);
    setAnchorFlagId(null);
  };

  const handleContinentChange = (next: string) => {
    setContinentFilter(next);
    setCountryFilter('All');
    setParentRegionFilter('All');
    setAdminTypeFilter('All');
    setStatusFilter('All');
    setShowSelectedOnly(false);
    setAnchorFlagId(null);
  };

  const handleCountryChange = (next: string) => {
    setCountryFilter(next);
    setParentRegionFilter('All');
    setAdminTypeFilter('All');
    setStatusFilter('All');
    setShowSelectedOnly(false);
    setAnchorFlagId(null);
  };

  const handleResetFilters = () => {
    setSearch('');
    setContinentFilter('All');
    setCountryFilter('All');
    setParentRegionFilter('All');
    setAdminTypeFilter('All');
    setStatusFilter('All');
    setShowSelectedOnly(false);
    setAnchorFlagId(null);
  };

  // Finder/Explorer-style click selection:
  // - Plain click: select only this flag (or deselect if it was the sole selected flag)
  // - Ctrl/Cmd + click: toggle this flag individually while keeping other selections
  // - Shift + click: select contiguous range from anchor to clicked flag (additive if Ctrl/Cmd is also held)
  const handleFlagClick = (e: React.MouseEvent, id: string) => {
    if (existingFlagIds.has(id)) return;
    e.preventDefault();

    const isCtrl = e.ctrlKey || e.metaKey;
    const isShift = e.shiftKey;

    if (isShift && anchorFlagId) {
      const anchorIdx = visibleFlags.findIndex((f) => f.id === anchorFlagId);
      const targetIdx = visibleFlags.findIndex((f) => f.id === id);

      if (anchorIdx !== -1 && targetIdx !== -1) {
        const start = Math.min(anchorIdx, targetIdx);
        const end = Math.max(anchorIdx, targetIdx);
        const rangeIds = visibleFlags
          .slice(start, end + 1)
          .filter((f) => !existingFlagIds.has(f.id))
          .map((f) => f.id);

        setSelectedIds((prev) => {
          const next = isCtrl ? new Set(prev) : new Set<string>();
          for (const rid of rangeIds) next.add(rid);
          return next;
        });
        return;
      }
    }

    if (isCtrl) {
      setSelectedIds((prev) => {
        const next = new Set(prev);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        return next;
      });
      setAnchorFlagId(id);
      return;
    }

    // Plain click
    setSelectedIds((prev) => {
      if (prev.size === 1 && prev.has(id)) return new Set();
      return new Set([id]);
    });
    setAnchorFlagId(id);
  };

  const handleSelectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      for (const f of selectableFiltered) {
        next.add(f.id);
      }
      return next;
    });
  };

  const handleClearSelection = () => {
    setSelectedIds(new Set());
    setAnchorFlagId(null);
    if (showSelectedOnly) setShowSelectedOnly(false);
  };

  const handleConfirm = () => {
    if (selectedIds.size > 0) {
      onAddFlags(Array.from(selectedIds));
    }
    onClose();
  };

  return (
    <>
      <div className="fixed inset-0 z-[60] bg-zinc-900/50 backdrop-blur-sm" onClick={onClose} />
      <div className="fixed inset-0 z-[60] flex items-center justify-center pointer-events-none p-3 sm:p-6">
        <div className="bg-white dark:bg-zinc-900 w-full max-w-5xl h-[88vh] rounded-2xl shadow-2xl border border-zinc-200 dark:border-zinc-800 pointer-events-auto overflow-hidden flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between px-5 py-3.5 border-b border-zinc-200 dark:border-zinc-800 shrink-0">
            <div>
              <h3 className="font-bold text-base sm:text-lg text-zinc-900 dark:text-white">
                Add Flags to Tier List
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Selections persist when you switch filters, so you can combine multiple regions or countries.
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 transition-colors cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Primary Filters */}
          <div className="px-5 py-3 border-b border-zinc-100 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-900/60 flex flex-col gap-2.5 shrink-0">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400" />
                <input
                  ref={searchRef}
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    if (showSelectedOnly) setShowSelectedOnly(false);
                  }}
                  placeholder="Search flags by name, code, country, region, tag..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => handleCategoryChange(e.target.value)}
                className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <option value="All">All Categories</option>
                {ALL_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
                {collections.length > 0 && (
                  <optgroup label="Collections">
                    {collections.map((col) => (
                      <option key={col.id} value={`col:${col.id}`}>
                        📁 {col.name} ({col.flagIds.length})
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>

              <select
                value={continentFilter}
                onChange={(e) => handleContinentChange(e.target.value)}
                className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
              >
                <option value="All">All Continents</option>
                {ALL_CONTINENTS.map((cont) => (
                  <option key={cont} value={cont}>
                    {cont}
                  </option>
                ))}
              </select>
            </div>

            {/* Secondary dynamic filters (Country / Region / Admin Type / Status) */}
            {hasSecondaryFilters && (
              <div className="flex flex-wrap items-center gap-2">
                {countryOptions.length > 0 && (
                  <select
                    value={countryFilter}
                    onChange={(e) => handleCountryChange(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 max-w-[220px]"
                  >
                    <option value="All">All Countries ({countryOptions.length})</option>
                    {countryOptions.map(([country, count]) => (
                      <option key={country} value={country}>
                        {country} ({count})
                      </option>
                    ))}
                  </select>
                )}

                {parentRegionOptions.items.length > 0 && (
                  <select
                    value={parentRegionFilter}
                    onChange={(e) => {
                      setParentRegionFilter(e.target.value);
                      setShowSelectedOnly(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 max-w-[230px]"
                  >
                    <option value="All">All Regions</option>
                    {parentRegionOptions.noneCount > 0 && (
                      <option value={NO_PARENT_VALUE}>
                        {parentRegionOptions.noneLabel} ({parentRegionOptions.noneCount})
                      </option>
                    )}
                    {parentRegionOptions.items.map(([region, count]) => (
                      <option key={region} value={region}>
                        {region} ({count})
                      </option>
                    ))}
                  </select>
                )}

                {adminTypeOptions.length > 0 && (
                  <select
                    value={adminTypeFilter}
                    onChange={(e) => {
                      setAdminTypeFilter(e.target.value);
                      setShowSelectedOnly(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 capitalize"
                  >
                    <option value="All">All Types</option>
                    {adminTypeOptions.map(([type, count]) => (
                      <option key={type} value={type} className="capitalize">
                        {type} ({count})
                      </option>
                    ))}
                  </select>
                )}

                {statusOptions.length > 0 && (
                  <select
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value);
                      setShowSelectedOnly(false);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 capitalize"
                  >
                    <option value="All">All Statuses</option>
                    {statusOptions.map(([status, count]) => (
                      <option key={status} value={status} className="capitalize">
                        {status} ({count})
                      </option>
                    ))}
                  </select>
                )}

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-medium text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Reset filters
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Selection utility bar */}
          <div className="px-5 py-2 border-b border-zinc-100 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-zinc-500 dark:text-zinc-400">
              <span>
                Showing {visibleFlags.length} of {filteredFlags.length} flags
                {!showSelectedOnly &&
                  selectableFiltered.length > 0 &&
                  ` (${selectableFiltered.length} available)`}
              </span>
              <span className="hidden md:inline text-zinc-400 dark:text-zinc-500">
                Click: select · Ctrl/⌘+Click: toggle · Shift+Click: range
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => setShowSelectedOnly((v) => !v)}
                  className={`px-2 py-0.5 rounded-md font-semibold transition-colors cursor-pointer ${
                    showSelectedOnly
                      ? 'bg-indigo-600 text-white'
                      : 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 hover:bg-indigo-100 dark:hover:bg-indigo-900/50'
                  }`}
                >
                  {showSelectedOnly ? 'Back to filters' : `View selected (${selectedIds.size})`}
                </button>
              )}
              {!showSelectedOnly && selectableFiltered.length > 0 && (
                <button
                  type="button"
                  onClick={handleSelectAllFiltered}
                  className="text-indigo-600 dark:text-indigo-400 font-semibold hover:underline cursor-pointer"
                >
                  + Select all matching ({selectableFiltered.length})
                </button>
              )}
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={handleClearSelection}
                  className="text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-200 font-medium hover:underline cursor-pointer"
                >
                  Clear selection
                </button>
              )}
            </div>
          </div>

          {/* Flag Grid */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-5 select-none">
            {visibleFlags.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12">
                <FolderHeart className="w-8 h-8 text-zinc-300 dark:text-zinc-600 mb-2" />
                <p className="text-sm font-medium text-zinc-500 dark:text-zinc-400">
                  {showSelectedOnly ? 'No flags selected yet.' : 'No flags match your filters.'}
                </p>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 gap-2.5">
                  {visibleFlags.map((flag) => {
                    const alreadyAdded = existingFlagIds.has(flag.id);
                    const isSelected = selectedIds.has(flag.id);
                    const subtitle = flag.parentRegion || (flag.country && flag.country !== flag.name ? flag.country : '');
                    return (
                      <button
                        key={flag.id}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={(e) => handleFlagClick(e, flag.id)}
                        className={`relative rounded-xl overflow-hidden border text-left transition-all flex flex-col ${
                          alreadyAdded
                            ? 'opacity-45 border-zinc-200 dark:border-zinc-700 cursor-not-allowed'
                            : isSelected
                            ? 'border-indigo-500 ring-2 ring-indigo-500/40 bg-indigo-50/40 dark:bg-indigo-950/30 cursor-pointer'
                            : 'border-zinc-200 dark:border-zinc-700/70 hover:border-indigo-400 dark:hover:border-indigo-500 bg-white dark:bg-zinc-800 cursor-pointer'
                        }`}
                      >
                        <div className="aspect-[3/2] bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center p-1.5 w-full">
                          <FlagImage flag={flag} className="w-full h-full object-contain pointer-events-none" />
                        </div>
                        <div className="px-2 py-1.5 border-t border-zinc-100 dark:border-zinc-700/60 w-full">
                          <p className="text-[10px] font-bold text-zinc-800 dark:text-zinc-100 truncate">
                            {flag.name}
                          </p>
                          {subtitle && (
                            <p className="text-[9px] text-zinc-400 dark:text-zinc-500 truncate">
                              {subtitle}
                            </p>
                          )}
                        </div>
                        {isSelected && (
                          <div className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-indigo-600 text-white flex items-center justify-center shadow-sm">
                            <Check className="w-3 h-3 stroke-[3]" />
                          </div>
                        )}
                        {alreadyAdded && (
                          <div className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded-md bg-zinc-900/75 text-white text-[9px] font-bold">
                            Added
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
                {filteredFlags.length > displayLimit && (
                  <div className="flex justify-center mt-5">
                    <button
                      type="button"
                      onClick={() => setDisplayLimit((n) => n + 200)}
                      className="px-4 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors cursor-pointer"
                    >
                      Show more ({filteredFlags.length - displayLimit} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between px-5 py-3.5 bg-zinc-50 dark:bg-zinc-900/80 border-t border-zinc-200 dark:border-zinc-800 shrink-0">
            <span className="text-xs sm:text-sm font-medium text-zinc-600 dark:text-zinc-300">
              {selectedIds.size} flag{selectedIds.size === 1 ? '' : 's'} selected
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirm}
                disabled={selectedIds.size === 0}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white transition-colors cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                Add {selectedIds.size > 0 ? selectedIds.size : ''} Flag{selectedIds.size === 1 ? '' : 's'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
