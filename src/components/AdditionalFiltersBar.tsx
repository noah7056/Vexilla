import { useState, useMemo } from 'react';
import { Filter, Settings, Search, X, XCircle, Check, CheckCircle2, Sparkles, AlertCircle, HelpCircle, Trophy, ChevronDown, ChevronRight, Pencil } from 'lucide-react';
import { useFlags } from '../contexts/FlagsContext';
import { useAdmin } from '../contexts/AdminContext';
import {
  Continent,
  FlagStatus,
  AdminType,
  MasteryFilter,
  MasteryLevel,
  FlagProgress,
  Flag,
  ALL_CONTINENTS,
  ALL_STATUSES,
  ALL_ADMIN_TYPES,
  ALL_MASTERY_LEVELS,
  getFlagMasteryLevel
} from '../types';
import {
  AdminTypeFilter,
  NO_PARENT_VALUE,
  ParentTreeNode,
  getAdminTypeCounts,
  getAdminTypeKey,
  getParentKey,
  getParentOptionsDetailed,
  getParentTree,
  getPhantomPlacement,
  getSubnationalCountry,
  getTopLevelLabel,
  isSubnationalFlag,
  matchesParentsHierarchical,
} from '../lib/subnational';

interface AdditionalFiltersBarProps {
  flagsPool?: Flag[];

  selectedContinents?: (Continent | 'All')[];
  onToggleContinent?: (cont: Continent) => void;
  onSelectAllContinents?: () => void;
  
  selectedStatuses?: (FlagStatus | 'unspecified' | 'All')[];
  onToggleStatus?: (status: FlagStatus | 'unspecified') => void;
  onSelectAllStatuses?: () => void;

  selectedTags?: string[];
  onToggleTag?: (tag: string) => void;
  onClearTags?: () => void;

  selectedMastery?: (MasteryLevel | 'all')[];
  onToggleMastery?: (mastery: MasteryLevel) => void;
  onSelectAllMastery?: () => void;

  // Subnational facets (subdivision type + parent region). Shown only when
  // subnationalActive is true; Parent is enabled once scopeCountries is non-empty.
  subnationalActive?: boolean;
  scopeCountries?: string[];
  selectedAdminTypes?: AdminTypeFilter[];
  onToggleAdminType?: (t: AdminType | 'unspecified') => void;
  onSelectAllAdminTypes?: () => void;
  selectedParents?: string[];
  onToggleParent?: (p: string) => void;
  onClearParents?: () => void;

  // Backward compatibility
  masteryFilter?: MasteryFilter;
  onSelectMastery?: (mastery: MasteryFilter) => void;

  progress?: Record<string, FlagProgress>;

  selectedSubOptions?: Record<string, string[]>;
  onRemoveSubOption?: (category: string, option: string) => void;
  onClearAllSubmenuFilters?: () => void;

  title?: string;
}

const EMPTY_SCOPE: string[] = [];

export function AdditionalFiltersBar({
  flagsPool: initialFlagsPool,
  selectedContinents,
  onToggleContinent,
  onSelectAllContinents,
  selectedStatuses,
  onToggleStatus,
  onSelectAllStatuses,
  selectedTags,
  onToggleTag,
  onClearTags,
  selectedMastery,
  onToggleMastery,
  onSelectAllMastery,
  subnationalActive,
  scopeCountries,
  selectedAdminTypes,
  onToggleAdminType,
  onSelectAllAdminTypes,
  selectedParents,
  onToggleParent,
  onClearParents,
  masteryFilter,
  onSelectMastery,
  progress,
  selectedSubOptions,
  onRemoveSubOption,
  onClearAllSubmenuFilters,
  title = 'Additional Filters',
}: AdditionalFiltersBarProps) {
  const { flags: FLAGS, parentLinks, renameSubdivision } = useFlags();
  const { isAdmin } = useAdmin();
  const flagsPool = initialFlagsPool || FLAGS;
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const [tagSearch, setTagSearch] = useState('');
  const [parentSearch, setParentSearch] = useState('');
  // Expanded root nodes in the nested parent tree, keyed `country|||name`.
  const [expandedParents, setExpandedParents] = useState<Set<string>>(new Set());
  // Node (`country|||name`) whose inline edit panel is currently open.
  const [editFor, setEditFor] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editParent, setEditParent] = useState('');
  const [editError, setEditError] = useState<string | null>(null);

  // Collect all unique tags from FLAGS
  const allAvailableTags = useMemo(() => {
    const tagSet = new Set<string>();
    FLAGS.forEach((f) => {
      if (f.tags) {
        f.tags.forEach((t) => {
          if (t && t.trim()) tagSet.add(t.trim());
        });
      }
    });
    return Array.from(tagSet).sort();
  }, [FLAGS]);

  const filteredTags = useMemo(() => {
    if (!tagSearch.trim()) return allAvailableTags;
    return allAvailableTags.filter((t) => t.toLowerCase().includes(tagSearch.trim().toLowerCase()));
  }, [allAvailableTags, tagSearch]);

  // Derive active mastery levels
  const activeMasteryLevels = useMemo((): MasteryLevel[] => {
    if (selectedMastery !== undefined) {
      const active = selectedMastery.filter((m): m is MasteryLevel => m !== 'all');
      return active.length === 4 ? [] : active;
    }
    if (masteryFilter && masteryFilter !== 'all') {
      return [masteryFilter as MasteryLevel];
    }
    return [];
  }, [selectedMastery, masteryFilter]);

  const handleToggleMastery = (level: MasteryLevel) => {
    if (onToggleMastery) {
      onToggleMastery(level);
    } else if (onSelectMastery) {
      if (masteryFilter === level) {
        onSelectMastery('all');
      } else {
        onSelectMastery(level);
      }
    }
  };

  const handleSelectAllMastery = () => {
    if (onSelectAllMastery) {
      onSelectAllMastery();
    } else if (onSelectMastery) {
      onSelectMastery('all');
    }
  };

  // Dynamic counts for each mastery level in the current flagsPool
  const masteryStats = useMemo(() => {
    let mastered = 0;
    let learning = 0;
    let needsPractice = 0;
    let unattempted = 0;

    flagsPool.forEach((flag) => {
      const level = getFlagMasteryLevel(flag.id, progress);
      if (level === 'mastered') mastered++;
      else if (level === 'learning') learning++;
      else if (level === 'needs-practice') needsPractice++;
      else unattempted++;
    });

    return { mastered, learning, needsPractice, unattempted, total: flagsPool.length };
  }, [flagsPool, progress]);

  const showContinents = Boolean(selectedContinents && onToggleContinent && onSelectAllContinents);
  const showStatuses = Boolean(selectedStatuses && onToggleStatus && onSelectAllStatuses);
  const showTags = Boolean(selectedTags && onToggleTag && onClearTags);
  const showMastery = Boolean(progress !== undefined && (onToggleMastery || onSelectMastery));
  const showTypes = Boolean(subnationalActive && selectedAdminTypes && onToggleAdminType && onSelectAllAdminTypes);
  const showParents = Boolean(subnationalActive && selectedParents && onToggleParent && onClearParents);
  const parentScope = scopeCountries ?? EMPTY_SCOPE;
  const parentEnabled = parentScope.length > 0;
  const parentMenuOpen = openSubmenu === '__parents__';

  const hasActiveTypes = Boolean(
    showTypes && selectedAdminTypes && !selectedAdminTypes.includes('All') && selectedAdminTypes.length > 0
  );
  const hasActiveParents = Boolean(showParents && selectedParents && selectedParents.length > 0);

  const typeCounts = useMemo(
    () => (showTypes ? getAdminTypeCounts(flagsPool, parentScope) : new Map()),
    [showTypes, flagsPool, parentScope]
  );
  const parentData = useMemo(
    () =>
      showParents && parentEnabled && parentMenuOpen
        ? getParentOptionsDetailed(flagsPool, parentScope, parentLinks)
        : { opts: [], noneCount: 0, noneByCountry: new Map<string, number>() },
    [showParents, parentEnabled, parentMenuOpen, flagsPool, parentScope, parentLinks]
  );
  // Nested region → sub-region tree (states → counties, regions → provinces,
  // …). Only built while the Parent region dropdown is open so toggling
  // categories/countries stays instant.
  const parentTree = useMemo(
    () => (showParents && parentEnabled && parentMenuOpen ? getParentTree(flagsPool, parentScope, parentLinks) : []),
    [showParents, parentEnabled, parentMenuOpen, flagsPool, parentScope, parentLinks]
  );
  // Real-flag counts per `country|||name`: moving a real region edits every
  // same-named flag, so duplicated names (e.g. Harris County in TX and GA)
  // can't be moved from here — the flag editor handles those.
  const realNameCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!showParents || !parentEnabled || !parentMenuOpen) return m;
    flagsPool.forEach((f) => {
      if (!isSubnationalFlag(f)) return;
      const nm = (f.name || '').trim();
      if (!nm) return;
      const k = `${getSubnationalCountry(f)}|||${nm}`;
      m.set(k, (m.get(k) || 0) + 1);
    });
    return m;
  }, [showParents, parentEnabled, parentMenuOpen, flagsPool]);
  const topLevelLabel = useMemo(
    () => (showParents && (parentMenuOpen || hasActiveParents) ? getTopLevelLabel(flagsPool, parentScope) : ''),
    [showParents, parentMenuOpen, hasActiveParents, flagsPool, parentScope]
  );
  const selectedParentCounts = useMemo(() => {
    const m = new Map<string, number>();
    if (!hasActiveParents || !selectedParents) return m;
    selectedParents.forEach((p) => {
      const count =
        p === NO_PARENT_VALUE
          ? flagsPool.filter((f) => !getParentKey(f)).length
          : flagsPool.filter((f) => matchesParentsHierarchical(f, [p], FLAGS, parentLinks)).length;
      m.set(p, count);
    });
    return m;
  }, [hasActiveParents, selectedParents, flagsPool, FLAGS, parentLinks]);
  const parentSearching = parentSearch.trim().length > 0;
  const parentGroups = useMemo(() => {
    const q = parentSearch.trim().toLowerCase();
    const groups = new Map<string, typeof parentData.opts>();
    parentData.opts.forEach((o) => {
      if (q && !o.parent.toLowerCase().includes(q) && !o.country.toLowerCase().includes(q)) return;
      const arr = groups.get(o.country) || [];
      arr.push(o);
      groups.set(o.country, arr);
    });
    return Array.from(groups.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [parentData, parentSearch]);

  const hasSubOptions = Boolean(selectedSubOptions && Object.entries(selectedSubOptions).some(([_, opts]) => opts && opts.length > 0));
  const hasActiveContinents = Boolean(selectedContinents && !selectedContinents.includes('All') && selectedContinents.length > 0);
  const hasActiveStatuses = Boolean(selectedStatuses && !selectedStatuses.includes('All') && selectedStatuses.length > 0);
  const hasActiveTags = Boolean(selectedTags && selectedTags.length > 0);
  const hasActiveMastery = activeMasteryLevels.length > 0;

  const showSelectedFiltersSection = hasSubOptions || hasActiveContinents || hasActiveStatuses || hasActiveTags || hasActiveMastery || hasActiveTypes || hasActiveParents;

  // Clear all submenu filters helper
  const handleClearAllSubmenuFilters = () => {
    if (onClearAllSubmenuFilters) {
      onClearAllSubmenuFilters();
      return;
    }
    if (onSelectAllContinents) onSelectAllContinents();
    if (onSelectAllStatuses) onSelectAllStatuses();
    if (onSelectAllAdminTypes) onSelectAllAdminTypes();
    if (onClearParents) onClearParents();
    if (onClearTags) onClearTags();
    handleSelectAllMastery();
    if (selectedSubOptions && onRemoveSubOption) {
      Object.entries(selectedSubOptions).forEach(([cat, opts]) => {
        opts.forEach((opt) => onRemoveSubOption(cat, opt));
      });
    }
  };

  if (!showContinents && !showStatuses && !showTags && !showMastery && !showSelectedFiltersSection) {
    return null;
  }

  // Calculate dynamic flag counts for filter buttons
  const activeContinentsList = (selectedContinents || []).filter((c): c is Continent => c !== 'All');
  const continentsFlagCount = hasActiveContinents
    ? flagsPool.filter((f) => f.continent && activeContinentsList.includes(f.continent)).length
    : 0;

  const activeStatusesList = (selectedStatuses || []).filter((s): s is FlagStatus | 'unspecified' => s !== 'All');
  const statusesFlagCount = hasActiveStatuses
    ? flagsPool.filter(
        (f) =>
          (Boolean(f.status) && activeStatusesList.includes(f.status as any)) ||
          (!f.status && activeStatusesList.includes('unspecified'))
      ).length
    : 0;

  const activeTypeCount = hasActiveTypes && selectedAdminTypes
    ? (selectedAdminTypes as string[]).reduce((n, t) => n + (typeCounts.get(t as AdminType | 'unspecified') || 0), 0)
    : 0;

  const tagsFlagCount = hasActiveTags && selectedTags
    ? flagsPool.filter((f) =>
        f.tags && selectedTags.some((t) => f.tags!.some((ft) => ft.toLowerCase().includes(t.toLowerCase())))
      ).length
    : 0;

  const masteryFlagCount = hasActiveMastery
    ? flagsPool.filter((f) => activeMasteryLevels.includes(getFlagMasteryLevel(f.id, progress))).length
    : 0;

  return (
    <div className="space-y-3 pt-2 border-t border-zinc-100 dark:border-zinc-700/60">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 dark:text-zinc-400 flex items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-indigo-500 dark:text-indigo-400" />
          {title}
        </span>
      </div>

      <div className="flex flex-wrap gap-2 relative z-20">
        {/* Continents Filter */}
        {showContinents && onToggleContinent && onSelectAllContinents && (() => {
          const isDropdownOpen = openSubmenu === '__continents__';

          const handleContinentMainClick = () => {
            if (hasActiveContinents) {
              onSelectAllContinents();
            } else {
              setOpenSubmenu(isDropdownOpen ? null : '__continents__');
            }
          };

          return (
            <div className={`relative inline-flex items-center ${isDropdownOpen ? 'z-30' : ''}`}>
              <div
                className={`flex border transition-all rounded-xl ${
                  hasActiveContinents
                    ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <button
                  type="button"
                  onClick={handleContinentMainClick}
                  title={hasActiveContinents ? 'Click to deselect all continents' : 'Configure continents filter'}
                  className={`px-3 py-1.5 rounded-l-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    hasActiveContinents ? 'hover:bg-black/10 dark:hover:bg-black/20' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>Continents</span>
                  {hasActiveContinents && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-700 text-indigo-100 font-bold">
                      {continentsFlagCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenSubmenu(isDropdownOpen ? null : '__continents__');
                  }}
                  title="Open continents menu"
                  className={`px-2 py-1.5 rounded-r-xl border-l flex items-center justify-center transition-colors cursor-pointer ${
                    hasActiveContinents
                      ? 'border-indigo-500/50 hover:bg-black/10 dark:hover:bg-black/20 text-white'
                      : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Continents Dropdown */}
              {isDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-[40]" onClick={() => setOpenSubmenu(null)} />
                  <div className="absolute top-[calc(100%+4px)] left-0 min-w-[280px] max-w-[360px] bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl z-[50] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2.5 border-b border-zinc-100 dark:border-zinc-700/60 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Filter by Continent
                      </span>
                    </div>

                    <div className="p-2.5 flex flex-wrap gap-1.5 max-h-64 overflow-y-auto">
                      {ALL_CONTINENTS.map((cont) => {
                        const isSelected = selectedContinents && !selectedContinents.includes('All') && selectedContinents.includes(cont);
                        const countInPool = flagsPool.filter((f) => f.continent === cont).length;
                        return (
                          <button
                            key={cont}
                            type="button"
                            onClick={() => onToggleContinent(cont)}
                            className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 cursor-pointer ${
                              isSelected
                                ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                                : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                            <span>{cont}</span>
                            <span className={`text-[10px] px-1 py-0.2 rounded-full font-bold ${isSelected ? 'bg-indigo-700 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
                              {countInPool}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="p-2 border-t border-zinc-100 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setOpenSubmenu(null)}
                        className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {/* Statuses Filter */}
        {showStatuses && onToggleStatus && onSelectAllStatuses && (() => {
          const isDropdownOpen = openSubmenu === '__statuses__';
          const statusOptions = [...ALL_STATUSES, 'unspecified' as const];

          const handleStatusMainClick = () => {
            if (hasActiveStatuses) {
              onSelectAllStatuses();
            } else {
              setOpenSubmenu(isDropdownOpen ? null : '__statuses__');
            }
          };

          return (
            <div className={`relative inline-flex items-center ${isDropdownOpen ? 'z-30' : ''}`}>
              <div
                className={`flex border transition-all rounded-xl ${
                  hasActiveStatuses
                    ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <button
                  type="button"
                  onClick={handleStatusMainClick}
                  title={hasActiveStatuses ? 'Click to deselect all statuses' : 'Configure status filter'}
                  className={`px-3 py-1.5 rounded-l-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    hasActiveStatuses ? 'hover:bg-black/10 dark:hover:bg-black/20' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>Status</span>
                  {hasActiveStatuses && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-700 text-indigo-100 font-bold">
                      {statusesFlagCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenSubmenu(isDropdownOpen ? null : '__statuses__');
                  }}
                  title="Open status menu"
                  className={`px-2 py-1.5 rounded-r-xl border-l flex items-center justify-center transition-colors cursor-pointer ${
                    hasActiveStatuses
                      ? 'border-indigo-500/50 hover:bg-black/10 dark:hover:bg-black/20 text-white'
                      : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Status Dropdown */}
              {isDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-[40]" onClick={() => setOpenSubmenu(null)} />
                  <div className="absolute top-[calc(100%+4px)] left-0 min-w-[280px] max-w-[360px] bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl z-[50] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2.5 border-b border-zinc-100 dark:border-zinc-700/60 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Filter by Status
                      </span>
                    </div>

                    <div className="p-2.5 flex flex-wrap gap-1.5 max-h-64 overflow-y-auto">
                      {statusOptions.map((st) => {
                        const isSelected = selectedStatuses && !selectedStatuses.includes('All') && selectedStatuses.includes(st);
                        const countInPool = flagsPool.filter((f) => (st === 'unspecified' ? !f.status : f.status === st)).length;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => onToggleStatus(st)}
                            className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 capitalize cursor-pointer ${
                              isSelected
                                ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                                : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                            <span>{st}</span>
                            <span className={`text-[10px] px-1 py-0.2 rounded-full font-bold ${isSelected ? 'bg-indigo-700 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
                              {countInPool}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="p-2 border-t border-zinc-100 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setOpenSubmenu(null)}
                        className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {/* Subdivision Type Filter */}
        {showTypes && onToggleAdminType && onSelectAllAdminTypes && selectedAdminTypes && (() => {
          const isDropdownOpen = openSubmenu === '__types__';
          const typeOptions = [...ALL_ADMIN_TYPES, 'unspecified' as const];

          const handleTypeMainClick = () => {
            if (hasActiveTypes) {
              onSelectAllAdminTypes();
            } else {
              setOpenSubmenu(isDropdownOpen ? null : '__types__');
            }
          };

          return (
            <div className={`relative inline-flex items-center ${isDropdownOpen ? 'z-30' : ''}`}>
              <div
                className={`flex border transition-all rounded-xl ${
                  hasActiveTypes
                    ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <button
                  type="button"
                  onClick={handleTypeMainClick}
                  title={hasActiveTypes ? 'Click to deselect all types' : 'Configure subdivision type filter'}
                  className={`px-3 py-1.5 rounded-l-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    hasActiveTypes ? 'hover:bg-black/10 dark:hover:bg-black/20' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>Type</span>
                  {hasActiveTypes && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-700 text-indigo-100 font-bold">
                      {activeTypeCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenSubmenu(isDropdownOpen ? null : '__types__');
                  }}
                  title="Open subdivision type menu"
                  className={`px-2 py-1.5 rounded-r-xl border-l flex items-center justify-center transition-colors cursor-pointer ${
                    hasActiveTypes
                      ? 'border-indigo-500/50 hover:bg-black/10 dark:hover:bg-black/20 text-white'
                      : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Type Dropdown */}
              {isDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-[40]" onClick={() => setOpenSubmenu(null)} />
                  <div className="absolute top-[calc(100%+4px)] left-0 min-w-[280px] max-w-[360px] bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl z-[50] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2.5 border-b border-zinc-100 dark:border-zinc-700/60">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Filter by subdivision type
                      </span>
                    </div>

                    <div className="p-2.5 flex flex-wrap gap-1.5 max-h-64 overflow-y-auto">
                      {typeOptions.map((t) => {
                        const isSelected = !selectedAdminTypes.includes('All') && selectedAdminTypes.includes(t);
                        const countInPool = typeCounts.get(t) || 0;
                        return (
                          <button
                            key={t}
                            type="button"
                            onClick={() => onToggleAdminType(t)}
                            className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 capitalize cursor-pointer ${
                              isSelected
                                ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                                : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600'
                            }`}
                          >
                            {isSelected && <Check className="w-3 h-3" />}
                            <span>{t}</span>
                            <span className={`text-[10px] px-1 py-0.2 rounded-full font-bold ${isSelected ? 'bg-indigo-700 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
                              {countInPool}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="p-2 border-t border-zinc-100 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setOpenSubmenu(null)}
                        className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {/* Parent Region Filter */}
        {showParents && onToggleParent && onClearParents && selectedParents && (() => {
          const isDropdownOpen = openSubmenu === '__parents__';

          const handleParentMainClick = () => {
            if (hasActiveParents) {
              onClearParents();
              return;
            }
            if (!parentEnabled) return;
            setOpenSubmenu(isDropdownOpen ? null : '__parents__');
          };

          const toggleExpanded = (key: string) => {
            setExpandedParents((prev) => {
              const next = new Set(prev);
              if (next.has(key)) next.delete(key);
              else next.add(key);
              return next;
            });
          };

          const renderParentChip = (country: string, name: string, count: number, phantom = false) => {
            const isSelected = (selectedParents as string[]).includes(name);
            return (
              <button
                key={`${country}|||${name}`}
                type="button"
                onClick={() => (onToggleParent as (p: string) => void)(name)}
                title={phantom ? `${name} — ghost subdivision (no flag yet); its children are grouped here` : name}
                className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 cursor-pointer max-w-full ${
                  isSelected
                    ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                    : phantom
                      ? 'border-dashed border-zinc-300 dark:border-zinc-600 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                      : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600'
                }`}
              >
                {isSelected && <Check className="w-3 h-3 flex-shrink-0" />}
                <span className="truncate">{name}</span>
                {phantom && (
                  <span
                    className={`text-[9px] px-1.5 py-0.2 rounded-full font-semibold uppercase tracking-wide flex-shrink-0 ${
                      isSelected
                        ? 'bg-indigo-500/70 text-indigo-50'
                        : 'bg-zinc-200/80 dark:bg-zinc-700/80 text-zinc-500 dark:text-zinc-400'
                    }`}
                  >
                    ghost
                  </span>
                )}
                <span className={`text-[10px] px-1 py-0.2 rounded-full font-bold flex-shrink-0 ${isSelected ? 'bg-indigo-700 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
                  {count}
                </span>
              </button>
            );
          };

          const closeEditor = () => {
            setEditFor(null);
            setEditError(null);
          };

          const openEditor = (country: string, name: string, currentParent: string) => {
            const key = `${country}|||${name}`;
            if (editFor === key) {
              closeEditor();
              return;
            }
            setEditFor(key);
            setEditName(name);
            setEditParent(currentParent || '');
            setEditError(null);
          };

          const saveEdit = (
            country: string,
            oldName: string,
            phantom: boolean,
            currentParent: string,
            nameDup: boolean,
            blockedParents: Set<string>
          ) => {
            const trimmed = editName.trim();
            if (!trimmed) {
              setEditError('Name cannot be empty.');
              return;
            }
            const rawParent = editParent.trim();
            const existingParentOpt = rawParent
              ? parentData.opts.find(
                  (o) =>
                    o.country === country &&
                    o.parent.toLowerCase() === rawParent.toLowerCase()
                )
              : undefined;
            const resolvedParent = existingParentOpt ? existingParentOpt.parent : rawParent;
            const parentLower = resolvedParent.toLowerCase();
            if (
              resolvedParent &&
              (parentLower === trimmed.toLowerCase() ||
                parentLower === oldName.toLowerCase() ||
                blockedParents.has(parentLower))
            ) {
              setEditError('Cannot place a subdivision inside itself or one of its children.');
              return;
            }
            const nameChanged = !nameDup && trimmed !== oldName;
            const parentChanged = resolvedParent !== (currentParent || '');
            if (!nameChanged && !parentChanged) {
              closeEditor();
              return;
            }
            const res = renameSubdivision(country, oldName, nameChanged ? trimmed : oldName, {
              renameFlag: !phantom,
              newParent: parentChanged ? (resolvedParent || null) : undefined,
            });
            if (!res.success) {
              setEditError(res.error || 'Could not save changes.');
              return;
            }
            if (nameChanged && selectedParents.includes(oldName)) {
              onToggleParent(oldName);
              if (!selectedParents.includes(trimmed)) {
                onToggleParent(trimmed);
              }
            }
            setExpandedParents((prev) => {
              const next = new Set(prev);
              const oldKey = `${country}|||${oldName}`;
              const newKey = `${country}|||${nameChanged ? trimmed : oldName}`;
              if (nameChanged && next.has(oldKey)) {
                next.delete(oldKey);
                next.add(newKey);
              }
              if (parentChanged && resolvedParent) {
                next.add(`${country}|||${resolvedParent}`);
              }
              return next;
            });
            closeEditor();
          };

          const renderEditPanel = (
            country: string,
            name: string,
            phantom: boolean,
            directCount: number,
            currentParent: string,
            targets: string[],
            nameDup: boolean,
            blockedParents: Set<string>
          ) => {
            const trimmed = editName.trim();
            const rawParent = editParent.trim();
            const existingParentOpt = rawParent
              ? parentData.opts.find(
                  (o) =>
                    o.country === country &&
                    o.parent.toLowerCase() === rawParent.toLowerCase()
                )
              : undefined;
            const resolvedParent = existingParentOpt ? existingParentOpt.parent : rawParent;
            const parentCycle =
              resolvedParent.length > 0 &&
              (resolvedParent.toLowerCase() === trimmed.toLowerCase() ||
                resolvedParent.toLowerCase() === name.toLowerCase() ||
                blockedParents.has(resolvedParent.toLowerCase()));
            const isRenaming = !nameDup && trimmed.length > 0 && trimmed !== name;
            const isMoving = resolvedParent !== (currentParent || '');
            const canSave = !nameDup
              ? trimmed.length > 0 && !parentCycle && (isRenaming || isMoving)
              : false;
            const matchesExisting =
              isRenaming &&
              parentData.opts.some(
                (o) =>
                  o.country === country &&
                  o.parent.toLowerCase() === trimmed.toLowerCase() &&
                  o.parent !== name
              );
            const creatingGhostParent =
              resolvedParent.length > 0 && !parentCycle && !existingParentOpt;
            const targetingGhostParent =
              resolvedParent.length > 0 &&
              !parentCycle &&
              Boolean(existingParentOpt?.phantom) &&
              isMoving;
            const datalistId = `vexilla-parent-targets-${country.replace(/[^a-zA-Z0-9_-]/g, '_')}-${name.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
            return (
              <div
                onClick={(e) => e.stopPropagation()}
                className="ml-1 flex flex-col gap-2 rounded-xl border border-indigo-200 dark:border-indigo-500/40 bg-indigo-50/40 dark:bg-zinc-900 p-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-zinc-800 dark:text-zinc-100">
                      {phantom ? 'Edit ghost subdivision' : 'Edit subdivision'}
                    </div>
                    <div className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-snug mt-0.5">
                      {nameDup
                        ? `Multiple flags share "${name}" in ${country}. Edit them individually in the flag editor.`
                        : phantom
                          ? `No flag has this name yet. Renaming updates ${directCount} child ${directCount === 1 ? 'flag' : 'flags'} pointing to it.`
                          : `Updates this flag${directCount > 0 ? ` and ${directCount} child ${directCount === 1 ? 'flag' : 'flags'}` : ''}.`}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={closeEditor}
                    title="Cancel"
                    className="p-0.5 rounded-md text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 hover:bg-zinc-200/60 dark:hover:bg-zinc-800 cursor-pointer flex-shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {!nameDup && (
                  <>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                        Name
                      </span>
                      <input
                        type="text"
                        autoFocus
                        value={editName}
                        onChange={(e) => {
                          setEditName(e.target.value);
                          if (editError) setEditError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (canSave) saveEdit(country, name, phantom, currentParent, nameDup, blockedParents);
                          } else if (e.key === 'Escape') {
                            e.preventDefault();
                            closeEditor();
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500/40 text-zinc-900 dark:text-zinc-100"
                      />
                    </label>

                    {matchesExisting && (
                      <div className="text-[10px] text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-lg px-2 py-1">
                        Matches an existing subdivision — child flags will be merged under &ldquo;{trimmed}&rdquo;.
                      </div>
                    )}

                    <label className="flex flex-col gap-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
                          {phantom ? 'Placed under' : 'Parent region'}
                        </span>
                        {editParent.trim().length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditParent('');
                              if (editError) setEditError(null);
                            }}
                            className="text-[10px] font-medium text-indigo-600 dark:text-indigo-400 hover:underline cursor-pointer"
                          >
                            Set top level
                          </button>
                        )}
                      </div>
                      <div className="relative">
                        <input
                          type="text"
                          list={datalistId}
                          value={editParent}
                          placeholder="Top level (pick or type a new name)"
                          onChange={(e) => {
                            setEditParent(e.target.value);
                            if (editError) setEditError(null);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              if (canSave) saveEdit(country, name, phantom, currentParent, nameDup, blockedParents);
                            } else if (e.key === 'Escape') {
                              e.preventDefault();
                              closeEditor();
                            }
                          }}
                          className="w-full px-2.5 py-1.5 pr-7 text-xs bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500/40 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
                        />
                        {editParent.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditParent('');
                              if (editError) setEditError(null);
                            }}
                            title="Clear (top level)"
                            className="p-0.5 rounded text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 absolute right-1.5 top-1/2 -translate-y-1/2 cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        )}
                        <datalist id={datalistId}>
                          {targets.map((t) => (
                            <option key={t} value={t} />
                          ))}
                        </datalist>
                      </div>
                    </label>

                    {parentCycle && (
                      <div className="text-[10px] text-red-600 dark:text-red-400 font-medium">
                        Cannot place a subdivision inside itself or one of its children.
                      </div>
                    )}

                    {creatingGhostParent && (
                      <div className="text-[10px] text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-500/10 border border-indigo-200 dark:border-indigo-500/30 rounded-lg px-2 py-1">
                        Creates a new <span className="font-semibold">ghost</span> subdivision &ldquo;{resolvedParent}&rdquo; and places &ldquo;{trimmed || name}&rdquo; under it.
                      </div>
                    )}

                    {targetingGhostParent && (
                      <div className="text-[10px] text-zinc-600 dark:text-zinc-300 bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-lg px-2 py-1">
                        Existing <span className="font-semibold">ghost</span> subdivision — &ldquo;{trimmed || name}&rdquo; will be placed under &ldquo;{resolvedParent}&rdquo;.
                      </div>
                    )}

                    {editError && (
                      <div className="text-[10px] text-red-600 dark:text-red-400 font-medium">
                        {editError}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={closeEditor}
                        className="px-2.5 py-1 rounded-lg text-[11px] font-medium text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={!canSave}
                        onClick={() => saveEdit(country, name, phantom, currentParent, nameDup, blockedParents)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors ${
                          canSave
                            ? 'bg-indigo-600 text-white hover:bg-indigo-700 cursor-pointer shadow-xs'
                            : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-400 cursor-not-allowed'
                        }`}
                      >
                        Save
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          };

          const renderTreeNode = (
            node: ParentTreeNode,
            placeTargets: string[],
            treeParent: string,
            _isRoot: boolean
          ) => {
            const key = `${node.country}|||${node.name}`;
            const isExpanded = expandedParents.has(key);
            const hasKids = node.children.length > 0;
            const placement = node.phantom
              ? getPhantomPlacement(node.country, node.name, parentLinks)
              : '';
            const nameDup = !node.phantom && (realNameCounts.get(key) || 0) > 1;
            const isEditing = editFor === key;
            // Targets: all subdivisions in the country (real + ghost), minus
            // self and own subtree (cycle guard).
            const descNames = new Set<string>();
            const descNamesLower = new Set<string>();
            const collectDesc = (n: ParentTreeNode): void => {
              n.children.forEach((c) => {
                descNames.add(c.name);
                descNamesLower.add(c.name.toLowerCase());
                collectDesc(c);
              });
            };
            collectDesc(node);
            const targets = placeTargets.filter(
              (t) => t !== node.name && !descNames.has(t)
            );
            const current = node.phantom ? placement : treeParent;
            return (
              <div key={key} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1">
                  <div className="flex-1 min-w-0">
                    {renderParentChip(node.country, node.name, node.totalCount, node.phantom)}
                  </div>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => openEditor(node.country, node.name, current)}
                      title={
                        nameDup
                          ? `"${node.name}" exists more than once in ${node.country} — edit via the flag editor`
                          : node.phantom
                            ? `Edit ghost subdivision "${node.name}" (rename or place under a parent)`
                            : `Edit "${node.name}" (rename or move)`
                      }
                      className={`p-1.5 rounded-lg border transition-colors flex-shrink-0 cursor-pointer ${
                        isEditing
                          ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400'
                          : nameDup
                            ? 'border-transparent text-zinc-300 dark:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            : 'border-transparent text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-zinc-200 dark:hover:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                      }`}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                  )}
                  {hasKids && (
                    <button
                      type="button"
                      onClick={() => toggleExpanded(key)}
                      title={isExpanded ? `Collapse ${node.name}` : `Expand ${node.name} (${node.children.length})`}
                      className="p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer flex-shrink-0"
                    >
                      {isExpanded ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                    </button>
                  )}
                </div>
                {isAdmin &&
                  isEditing &&
                  renderEditPanel(
                    node.country,
                    node.name,
                    node.phantom,
                    node.directCount,
                    current,
                    targets,
                    nameDup,
                    descNamesLower
                  )}
                {hasKids && isExpanded && (
                  <div className="ml-3 pl-2.5 border-l-2 border-zinc-100 dark:border-zinc-700/60 flex flex-col gap-1.5">
                    {node.children.map((child) => renderTreeNode(child, placeTargets, node.name, false))}
                  </div>
                )}
              </div>
            );
          };

          // All subdivisions in a country (real flags, including mid-level ones
          // without children yet, plus existing ghost subdivisions).
          const collectPlaceTargets = (country: string): string[] => {
            const out = new Set<string>();
            parentData.opts.forEach((o) => {
              if (o.country === country && o.parent) out.add(o.parent);
            });
            return Array.from(out).sort((a, b) => a.localeCompare(b));
          };

          return (
            <div className={`relative inline-flex items-center ${isDropdownOpen ? 'z-30' : ''}`}>
              <div
                className={`flex border transition-all rounded-xl ${
                  hasActiveParents
                    ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                } ${!parentEnabled && !hasActiveParents ? 'opacity-60' : ''}`}
              >
                <button
                  type="button"
                  disabled={!parentEnabled && !hasActiveParents}
                  onClick={handleParentMainClick}
                  title={!parentEnabled && !hasActiveParents ? 'Select a country first' : hasActiveParents ? 'Click to deselect all parents' : 'Configure parent region filter'}
                  className={`px-3 py-1.5 rounded-l-xl text-xs font-medium flex items-center gap-1.5 transition-colors ${
                    !parentEnabled && !hasActiveParents
                      ? 'cursor-not-allowed'
                      : hasActiveParents
                        ? 'cursor-pointer hover:bg-black/10 dark:hover:bg-black/20'
                        : 'cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>Parent region</span>
                  {hasActiveParents && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-700 text-indigo-100 font-bold">
                      {selectedParents.length}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  disabled={!parentEnabled}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenSubmenu(isDropdownOpen ? null : '__parents__');
                  }}
                  title={!parentEnabled ? 'Select a country first' : 'Open parent region menu'}
                  className={`px-2 py-1.5 rounded-r-xl border-l flex items-center justify-center transition-colors ${
                    !parentEnabled
                      ? 'cursor-not-allowed'
                      : 'cursor-pointer'
                  } ${
                    hasActiveParents
                      ? 'border-indigo-500/50 hover:bg-black/10 dark:hover:bg-black/20 text-white'
                      : parentEnabled
                        ? 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-400'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Parent Dropdown */}
              {isDropdownOpen && parentEnabled && (
                <>
                  <div className="fixed inset-0 z-[40]" onClick={() => setOpenSubmenu(null)} />
                  <div className="absolute top-[calc(100%+4px)] left-0 min-w-[320px] max-w-[420px] bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl z-[50] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2.5 border-b border-zinc-100 dark:border-zinc-700/60">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Filter by parent region
                      </span>
                      {isAdmin && (
                        <p className="text-[10px] text-zinc-500 dark:text-zinc-400 mt-0.5 leading-snug">
                          Click the pencil icon to rename or move a subdivision. Dashed items are <span className="font-semibold">ghost</span> subdivisions (no flag yet).
                        </p>
                      )}
                      <div className="relative mt-1.5">
                        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search parents..."
                          value={parentSearch}
                          onChange={(e) => setParentSearch(e.target.value)}
                          className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500/40 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
                        />
                      </div>
                    </div>

                    <div className="p-2.5 flex flex-col gap-3 max-h-72 overflow-y-auto">
                      {parentData.noneCount > 0 && (
                        <button
                          type="button"
                          onClick={() => onToggleParent(NO_PARENT_VALUE)}
                          className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 cursor-pointer self-start ${
                            selectedParents.includes(NO_PARENT_VALUE)
                              ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                              : 'border-dashed border-zinc-300 dark:border-zinc-600 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-400'
                          }`}
                        >
                          {selectedParents.includes(NO_PARENT_VALUE) && <Check className="w-3 h-3" />}
                          <span>{topLevelLabel} ({parentData.noneCount})</span>
                        </button>
                      )}
                      {parentGroups.length === 0 && parentData.noneCount === 0 && (
                        <div className="py-4 text-center text-xs text-zinc-400">
                          No subdivisions in the selected countries yet.
                        </div>
                      )}
                      {parentSearching ? (
                        parentGroups.map(([country, opts]) => {
                          const placeTargets = collectPlaceTargets(country);
                          return (
                            <div key={country} className="flex flex-col gap-1.5">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 border-b border-zinc-100 dark:border-zinc-700/60 pb-1">
                                {country}
                              </div>
                              <div className="flex flex-col gap-1.5">
                                {opts.map((o) => {
                                  const key = `${o.country}|||${o.parent}`;
                                  const isEditing = editFor === key;
                                  const nameDup = !o.phantom && (realNameCounts.get(key) || 0) > 1;
                                  const current = o.phantom
                                    ? getPhantomPlacement(o.country, o.parent, parentLinks)
                                    : (() => {
                                        const real = FLAGS.find(
                                          (f) =>
                                            isSubnationalFlag(f) &&
                                            getSubnationalCountry(f) === o.country &&
                                            (f.name || '').trim() === o.parent
                                        );
                                        return real ? getParentKey(real) : '';
                                      })();
                                  const targets = placeTargets.filter((t) => t !== o.parent);
                                  const blockedParents = new Set<string>();
                                  const findNode = (nodes: ParentTreeNode[]): ParentTreeNode | undefined => {
                                    for (const n of nodes) {
                                      if (n.country === o.country && n.name === o.parent) return n;
                                      const found = findNode(n.children);
                                      if (found) return found;
                                    }
                                    return undefined;
                                  };
                                  const countryGroup = parentTree.find((g) => g.country === country);
                                  const matchingNode = countryGroup ? findNode(countryGroup.roots) : undefined;
                                  if (matchingNode) {
                                    const collectDescLower = (n: ParentTreeNode): void => {
                                      n.children.forEach((c) => {
                                        blockedParents.add(c.name.toLowerCase());
                                        collectDescLower(c);
                                      });
                                    };
                                    collectDescLower(matchingNode);
                                  }
                                  return (
                                    <div key={key} className="flex flex-col gap-1.5">
                                      <div className="flex items-center gap-1">
                                        <div className="flex-1 min-w-0">
                                          {renderParentChip(o.country, o.parent, o.count, o.phantom)}
                                        </div>
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => openEditor(o.country, o.parent, current)}
                                            title={
                                              nameDup
                                                ? `"${o.parent}" exists more than once in ${o.country} — edit via the flag editor`
                                                : o.phantom
                                                  ? `Edit ghost subdivision "${o.parent}" (rename or place under a parent)`
                                                  : `Edit "${o.parent}" (rename or move)`
                                            }
                                            className={`p-1.5 rounded-lg border transition-colors flex-shrink-0 cursor-pointer ${
                                              isEditing
                                                ? 'border-indigo-500 bg-indigo-50 dark:bg-indigo-500/20 text-indigo-600 dark:text-indigo-400'
                                                : nameDup
                                                  ? 'border-transparent text-zinc-300 dark:text-zinc-600 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                                  : 'border-transparent text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:border-zinc-200 dark:hover:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                                            }`}
                                          >
                                            <Pencil className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                      {isAdmin &&
                                        isEditing &&
                                        renderEditPanel(
                                          o.country,
                                          o.parent,
                                          o.phantom,
                                          o.count,
                                          current,
                                          targets,
                                          nameDup,
                                          blockedParents
                                        )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })
                      ) : (
                        parentTree.map((group) => {
                          const placeTargets = collectPlaceTargets(group.country);
                          return (
                            <div key={group.country} className="flex flex-col gap-1.5">
                              <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400 border-b border-zinc-100 dark:border-zinc-700/60 pb-1">
                                {group.country}
                              </div>
                              <div className="flex flex-col gap-1.5">
                                {group.roots.map((node) => renderTreeNode(node, placeTargets, '', true))}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>

                    <div className="p-2 border-t border-zinc-100 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setOpenSubmenu(null)}
                        className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {/* Tags Filter */}
        {showTags && onToggleTag && onClearTags && (() => {
          const isDropdownOpen = openSubmenu === '__tags__';

          const handleTagsMainClick = () => {
            if (hasActiveTags) {
              onClearTags();
            } else {
              setOpenSubmenu(isDropdownOpen ? null : '__tags__');
            }
          };

          return (
            <div className={`relative inline-flex items-center ${isDropdownOpen ? 'z-30' : ''}`}>
              <div
                className={`flex border transition-all rounded-xl ${
                  hasActiveTags
                    ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <button
                  type="button"
                  onClick={handleTagsMainClick}
                  title={hasActiveTags ? 'Click to clear selected tags' : 'Configure tags filter'}
                  className={`px-3 py-1.5 rounded-l-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    hasActiveTags ? 'hover:bg-black/10 dark:hover:bg-black/20' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <span>Tags</span>
                  {hasActiveTags && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-700 text-indigo-100 font-bold">
                      {tagsFlagCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenSubmenu(isDropdownOpen ? null : '__tags__');
                  }}
                  title="Open tags menu"
                  className={`px-2 py-1.5 rounded-r-xl border-l flex items-center justify-center transition-colors cursor-pointer ${
                    hasActiveTags
                      ? 'border-indigo-500/50 hover:bg-black/10 dark:hover:bg-black/20 text-white'
                      : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Tags Dropdown */}
              {isDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-[40]" onClick={() => setOpenSubmenu(null)} />
                  <div className="absolute top-[calc(100%+4px)] left-0 min-w-[280px] max-w-[380px] bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl z-[50] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2.5 border-b border-zinc-100 dark:border-zinc-700/60 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Filter by Motifs & Tags
                      </span>
                    </div>

                    <div className="p-2 border-b border-zinc-100 dark:border-zinc-700/60">
                      <div className="relative">
                        <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          placeholder="Search tags (e.g. green, star, bird)..."
                          value={tagSearch}
                          onChange={(e) => setTagSearch(e.target.value)}
                          className="w-full pl-8 pr-3 py-1.5 text-xs bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 rounded-lg outline-none focus:ring-2 focus:ring-indigo-500/40 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400"
                        />
                      </div>
                    </div>

                    <div className="p-2.5 flex flex-wrap gap-1.5 max-h-64 overflow-y-auto">
                      {filteredTags.length === 0 ? (
                        <div className="w-full py-4 text-center text-xs text-zinc-400">
                          No matching tags found
                        </div>
                      ) : (
                        filteredTags.map((tag, idx) => {
                          const isSelected = selectedTags?.includes(tag);
                          const countInPool = flagsPool.filter(
                            (f) => f.tags && f.tags.some((ft) => ft.toLowerCase().includes(tag.toLowerCase()))
                          ).length;
                          return (
                            <button
                              key={`${tag}-${idx}`}
                              type="button"
                              onClick={() => onToggleTag(tag)}
                              className={`px-2.5 py-1 rounded-xl text-xs font-medium border transition-all flex items-center gap-1.5 cursor-pointer ${
                                isSelected
                                  ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                                  : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-600'
                              }`}
                            >
                              {isSelected && <Check className="w-3 h-3" />}
                              <span>{tag}</span>
                              <span className={`text-[10px] px-1 py-0.2 rounded-full font-bold ${isSelected ? 'bg-indigo-700 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
                                {countInPool}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>

                    <div className="p-2 border-t border-zinc-100 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setOpenSubmenu(null)}
                        className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}

        {/* Mastery Filter (Dictionary / Progress) - Multiple Selection Enabled */}
        {showMastery && (() => {
          const isDropdownOpen = openSubmenu === '__mastery__';

          const handleMasteryMainClick = () => {
            if (hasActiveMastery) {
              handleSelectAllMastery();
            } else {
              setOpenSubmenu(isDropdownOpen ? null : '__mastery__');
            }
          };

          return (
            <div className={`relative inline-flex items-center ${isDropdownOpen ? 'z-30' : ''}`}>
              <div
                className={`flex border transition-all rounded-xl ${
                  hasActiveMastery
                    ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                    : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                <button
                  type="button"
                  onClick={handleMasteryMainClick}
                  title={hasActiveMastery ? 'Click to reset mastery filter' : 'Filter by quiz learning mastery'}
                  className={`px-3 py-1.5 rounded-l-xl text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer ${
                    hasActiveMastery ? 'hover:bg-black/10 dark:hover:bg-black/20' : 'hover:bg-zinc-100 dark:hover:bg-zinc-800'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  <span>
                    {hasActiveMastery
                      ? activeMasteryLevels.length === 1
                        ? activeMasteryLevels[0].replace('-', ' ')
                        : `Mastery (${activeMasteryLevels.length})`
                      : 'Mastery'}
                  </span>
                  {hasActiveMastery && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-indigo-700 text-indigo-100 font-bold">
                      {masteryFlagCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpenSubmenu(isDropdownOpen ? null : '__mastery__');
                  }}
                  title="Open mastery options"
                  className={`px-2 py-1.5 rounded-r-xl border-l flex items-center justify-center transition-colors cursor-pointer ${
                    hasActiveMastery
                      ? 'border-indigo-500/50 hover:bg-black/10 dark:hover:bg-black/20 text-white'
                      : 'border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-300'
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Mastery Dropdown */}
              {isDropdownOpen && (
                <>
                  <div className="fixed inset-0 z-[40]" onClick={() => setOpenSubmenu(null)} />
                  <div className="absolute top-[calc(100%+4px)] left-0 min-w-[270px] max-w-[340px] bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-xl z-[50] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-100">
                    <div className="p-2.5 border-b border-zinc-100 dark:border-zinc-700/60 flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                        Filter by Learning Mastery
                      </span>
                    </div>

                    <div className="p-2.5 flex flex-col gap-1.5 max-h-64 overflow-y-auto">
                      {/* Mastered */}
                      {(() => {
                        const isSelected = activeMasteryLevels.includes('mastered');
                        return (
                          <button
                            type="button"
                            onClick={() => handleToggleMastery('mastered')}
                            className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? 'border-emerald-500 bg-emerald-600 text-white font-semibold shadow-xs'
                                : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              {isSelected ? <Check className="w-3.5 h-3.5 text-white" /> : <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />}
                              <span>Mastered (2+ Correct)</span>
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isSelected ? 'bg-emerald-700 text-white' : 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300'}`}>
                              {masteryStats.mastered}
                            </span>
                          </button>
                        );
                      })()}

                      {/* Learning */}
                      {(() => {
                        const isSelected = activeMasteryLevels.includes('learning');
                        return (
                          <button
                            type="button"
                            onClick={() => handleToggleMastery('learning')}
                            className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? 'border-indigo-500 bg-indigo-600 text-white font-semibold shadow-xs'
                                : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              {isSelected ? <Check className="w-3.5 h-3.5 text-white" /> : <Sparkles className="w-3.5 h-3.5 text-indigo-500" />}
                              <span>Learning (In Progress)</span>
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isSelected ? 'bg-indigo-700 text-white' : 'bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300'}`}>
                              {masteryStats.learning}
                            </span>
                          </button>
                        );
                      })()}

                      {/* Needs Practice */}
                      {(() => {
                        const isSelected = activeMasteryLevels.includes('needs-practice');
                        return (
                          <button
                            type="button"
                            onClick={() => handleToggleMastery('needs-practice')}
                            className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? 'border-rose-500 bg-rose-600 text-white font-semibold shadow-xs'
                                : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              {isSelected ? <Check className="w-3.5 h-3.5 text-white" /> : <AlertCircle className="w-3.5 h-3.5 text-rose-500" />}
                              <span>Needs Practice (&lt;50%)</span>
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isSelected ? 'bg-rose-700 text-white' : 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'}`}>
                              {masteryStats.needsPractice}
                            </span>
                          </button>
                        );
                      })()}

                      {/* Unattempted */}
                      {(() => {
                        const isSelected = activeMasteryLevels.includes('unattempted');
                        return (
                          <button
                            type="button"
                            onClick={() => handleToggleMastery('unattempted')}
                            className={`px-3 py-2 rounded-xl text-xs font-medium border transition-all flex items-center justify-between cursor-pointer ${
                              isSelected
                                ? 'border-zinc-700 bg-zinc-800 text-white font-semibold shadow-xs'
                                : 'border-zinc-200 dark:border-zinc-700 bg-zinc-50/60 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                            }`}
                          >
                            <span className="flex items-center gap-1.5">
                              {isSelected ? <Check className="w-3.5 h-3.5 text-white" /> : <HelpCircle className="w-3.5 h-3.5 text-zinc-400" />}
                              <span>Unattempted</span>
                            </span>
                            <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${isSelected ? 'bg-zinc-950 text-white' : 'bg-zinc-200 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300'}`}>
                              {masteryStats.unattempted}
                            </span>
                          </button>
                        );
                      })()}
                    </div>

                    <div className="p-2 border-t border-zinc-100 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900/50 flex justify-end">
                      <button
                        type="button"
                        onClick={() => setOpenSubmenu(null)}
                        className="px-3 py-1 rounded-lg bg-indigo-600 text-white text-xs font-bold hover:bg-indigo-700 transition-colors shadow-xs cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          );
        })()}
      </div>

      {/* Selected Filters Chips Section at Bottom */}
      {showSelectedFiltersSection && (
        <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-900/50 border border-zinc-200/60 dark:border-zinc-800/60 flex flex-col gap-2 animate-in fade-in duration-150">
          <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400 flex items-center justify-between">
            <span>Selected Filters</span>
            <button
              type="button"
              onClick={handleClearAllSubmenuFilters}
              className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 cursor-pointer"
            >
              <XCircle className="w-3 h-3" />
              Clear Sub Filters
            </button>
          </div>

          <div className="flex flex-col gap-2">
            {/* Sub-options from categories */}
            {selectedSubOptions &&
              Object.entries(selectedSubOptions).map(([cat, opts]) => {
                if (!opts || opts.length === 0) return null;
                return (
                  <div key={cat} className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mr-1">{cat}:</span>
                    {opts.map((opt) => {
                      const count = FLAGS.filter((f) => f.category === cat && f.country === opt).length;
                      return (
                        <span
                          key={opt}
                          className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg text-xs font-medium bg-indigo-100/50 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30"
                        >
                          <span>
                            {opt} ({count})
                          </span>
                          {onRemoveSubOption && (
                            <button
                              type="button"
                              onClick={() => onRemoveSubOption(cat, opt)}
                              className="p-0.5 hover:bg-indigo-200 dark:hover:bg-indigo-500/40 rounded-md transition-colors cursor-pointer"
                              title={`Remove ${opt}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      );
                    })}
                  </div>
                );
              })}

            {/* Continents */}
            {hasActiveContinents && selectedContinents && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mr-1">Continents:</span>
                {activeContinentsList.map((cont) => {
                  const count = flagsPool.filter((f) => f.continent === cont).length;
                  return (
                    <span
                      key={cont}
                      className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg text-xs font-medium bg-teal-100/50 dark:bg-teal-500/20 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-500/30"
                    >
                      <span>
                        {cont} ({count})
                      </span>
                      {onToggleContinent && (
                        <button
                          type="button"
                          onClick={() => onToggleContinent(cont)}
                          className="p-0.5 hover:bg-teal-200 dark:hover:bg-teal-500/40 rounded-md transition-colors cursor-pointer"
                          title={`Remove ${cont}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Statuses */}
            {hasActiveStatuses && selectedStatuses && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mr-1">Status:</span>
                {activeStatusesList.map((st) => {
                  const count = flagsPool.filter((f) => (st === 'unspecified' ? !f.status : f.status === st)).length;
                  return (
                    <span
                      key={st}
                      className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg text-xs font-medium capitalize bg-orange-100/50 dark:bg-orange-500/20 text-orange-700 dark:text-orange-300 border border-orange-200 dark:border-orange-500/30"
                    >
                      <span>
                        {st} ({count})
                      </span>
                      {onToggleStatus && (
                        <button
                          type="button"
                          onClick={() => onToggleStatus(st)}
                          className="p-0.5 hover:bg-orange-200 dark:hover:bg-orange-500/40 rounded-md transition-colors cursor-pointer"
                          title={`Remove ${st}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Subdivision types */}
            {hasActiveTypes && selectedAdminTypes && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mr-1">Type:</span>
                {(selectedAdminTypes as string[]).filter((t) => t !== 'All').map((t) => {
                  const count = flagsPool.filter((f) => getAdminTypeKey(f) === t).length;
                  return (
                    <span
                      key={t}
                      className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg text-xs font-medium capitalize bg-sky-100/50 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30"
                    >
                      <span>
                        {t} ({count})
                      </span>
                      {onToggleAdminType && (
                        <button
                          type="button"
                          onClick={() => onToggleAdminType(t as AdminType | 'unspecified')}
                          className="p-0.5 hover:bg-sky-200 dark:hover:bg-sky-500/40 rounded-md transition-colors cursor-pointer"
                          title={`Remove ${t}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Parent regions */}
            {hasActiveParents && selectedParents && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mr-1">Parent region:</span>
                {selectedParents.map((p) => {
                  // Hierarchical count: selecting a region includes its whole
                  // subtree, so the chip shows what the filter actually yields.
                  const count = selectedParentCounts.get(p) ?? 0;
                  return (
                    <span
                      key={p}
                      className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg text-xs font-medium bg-lime-100/50 dark:bg-lime-500/20 text-lime-700 dark:text-lime-300 border border-lime-200 dark:border-lime-500/30"
                    >
                      <span>
                        {p === NO_PARENT_VALUE ? topLevelLabel : p} ({count})
                      </span>
                      {onToggleParent && (
                        <button
                          type="button"
                          onClick={() => onToggleParent(p)}
                          className="p-0.5 hover:bg-lime-200 dark:hover:bg-lime-500/40 rounded-md transition-colors cursor-pointer"
                          title={`Remove ${p}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Tags */}
            {hasActiveTags && selectedTags && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mr-1">Tags:</span>
                {selectedTags.map((tag, idx) => {
                  const count = flagsPool.filter(
                    (f) => f.tags && f.tags.some((ft) => ft.toLowerCase().includes(tag.toLowerCase()))
                  ).length;
                  return (
                    <span
                      key={`${tag}-${idx}`}
                      className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg text-xs font-medium bg-fuchsia-100/50 dark:bg-fuchsia-500/20 text-fuchsia-700 dark:text-fuchsia-300 border border-fuchsia-200 dark:border-fuchsia-500/30"
                    >
                      <span>
                        {tag} ({count})
                      </span>
                      {onToggleTag && (
                        <button
                          type="button"
                          onClick={() => onToggleTag(tag)}
                          className="p-0.5 hover:bg-fuchsia-200 dark:hover:bg-fuchsia-500/40 rounded-md transition-colors cursor-pointer"
                          title={`Remove ${tag}`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                    </span>
                  );
                })}
              </div>
            )}

            {/* Mastery */}
            {hasActiveMastery && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300 mr-1">Mastery:</span>
                {activeMasteryLevels.map((level) => {
                  const count = flagsPool.filter((f) => getFlagMasteryLevel(f.id, progress) === level).length;
                  const labelMap: Record<MasteryLevel, string> = {
                    mastered: 'Mastered',
                    learning: 'Learning',
                    'needs-practice': 'Needs Practice',
                    unattempted: 'Unattempted',
                  };
                  return (
                    <span
                      key={level}
                      className="inline-flex items-center gap-1 pl-2 pr-1 py-0.5 rounded-lg text-xs font-medium capitalize bg-amber-100/50 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30"
                    >
                      <span>
                        {labelMap[level]} ({count})
                      </span>
                      <button
                        type="button"
                        onClick={() => handleToggleMastery(level)}
                        className="p-0.5 hover:bg-amber-200 dark:hover:bg-amber-500/40 rounded-md transition-colors cursor-pointer"
                        title={`Remove ${labelMap[level]}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
