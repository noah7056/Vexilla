import { useState, useMemo, useEffect, useRef, Fragment, ReactNode } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  Filter,
  Globe2,
  Layers,
  ArrowUpDown,
  X,
  XCircle,
  Maximize2,
  MapPin,
  Star,
  ArrowLeftRight,
  Plus,
  ShieldCheck,
  Settings,
  Check,
  RotateCcw,
  Trash2,
  FileJson,
  Wand2,
  Cloud,
  ChevronDown,
  ChevronRight
} from 'lucide-react';
import { PROVINCE_COUNTRIES  } from '../data/flags';
import { useFlags } from '../contexts/FlagsContext';
import { useAdmin } from '../contexts/AdminContext';
import { FICTIONAL_MEDIA_TYPES } from '../data/fictional';
import {
  Flag,
  Category,
  Continent,
  FlagProgress,
  FlagStatus,
  MasteryFilter,
  MasteryLevel,
  AdminType,
  ALL_ADMIN_TYPES,
  ALL_STATUSES,
  getFlagMasteryLevel
} from '../types';
import {
  AdminTypeFilter,
  SUBNATIONAL_CATEGORIES,
  getAncestorChain,
  getParentChainLabel,
  getSubnationalCountry,
  getTopLevelLabel,
  matchesAdminTypes,
  matchesParentsHierarchical,
} from '../lib/subnational';
import { FlagImage } from './FlagImage';
import { requestShowOnMap } from '../lib/atlasBus';
import { FlagModal } from './FlagModal';
import { FlagCompareModal } from './FlagCompareModal';
import { FlagEditorModal } from './FlagEditorModal';
import { TrashBinModal } from './TrashBinModal';
import { CategoryFilterChips } from './CategoryFilterChips';
import { AdditionalFiltersBar } from './AdditionalFiltersBar';
import { SyncLocalFlagsBanner } from './SyncLocalFlagsBanner';
import { DailyFlagCard } from './DailyFlagCard';
import { ImportExportModal } from './ImportExportModal';
import { SubnationalClassifyModal } from './SubnationalClassifyModal';
import { useFavorites } from '../hooks/useFavorites';

interface FlagDictionaryProps {
  progress: Record<string, FlagProgress>;
}

const ALL_CATEGORIES: Category[] = [
  'Sovereign States',
  'Non-Sovereign & Unrecognized',
  'US States',
  'Provinces & Territories',
  'Fictional',
  'Indigenous & Cultural Populations',
  'LGBTQI+',
  'Languages',
  'Pirate Flags',
  'Organizations'
];

const ALL_CONTINENTS: Continent[] = [
  'Africa',
  'Asia',
  'Europe',
  'North America',
  'South America',
  'Oceania',
  'Antarctica'
];

type SortOption = 'name-asc' | 'name-desc' | 'continent' | 'category' | 'parent';
type ItemsPerPage = number | 'All';
const ITEMS_PER_PAGE_PRESETS: ItemsPerPage[] = [12, 25, 50, 100, 'All'];

export function FlagDictionary({ progress }: FlagDictionaryProps) {
  const { flags: FLAGS, trash, isFirestoreConnected, getCategories, parentLinks } = useFlags();
  const dynamicCatCount = useMemo(() => {
    try {
      return getCategories().length;
    } catch {
      return ALL_CATEGORIES.length;
    }
  }, [getCategories, FLAGS]);
  const { isAdmin } = useAdmin();
  const { favoritesSet, toggleFavorite } = useFavorites();
  const [search, setSearch] = useState('');
  // Debounced query drives the expensive full-array filter so typing stays
  // instant (the input itself updates immediately) while filtering runs once
  // the user pauses. Results are identical, just computed less often.
  const [debouncedSearch, setDebouncedSearch] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search), 150);
    return () => clearTimeout(t);
  }, [search]);
  const [searchTags, setSearchTags] = useState<string[]>([]);
  const [selectedCategories, setSelectedCategories] = useState<string[]>(['All']);
  const [selectedContinents, setSelectedContinents] = useState<string[]>(['All']);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>(['All']);
  const [selectedSubOptions, setSelectedSubOptions] = useState<Record<string, string[]>>({});
  const [selectedAdminTypes, setSelectedAdminTypes] = useState<AdminTypeFilter[]>(['All']);
  const [selectedParents, setSelectedParents] = useState<string[]>([]);
  const [selectedMastery, setSelectedMastery] = useState<(MasteryLevel | 'all')[]>(['all']);
  const [openSubmenu, setOpenSubmenu] = useState<string | null>(null);
  const [submenuSearch, setSubmenuSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('name-asc');
  const [showFavoritesOnly, setShowFavoritesOnly] = useState(false);
  const [groupByParent, setGroupByParent] = useState(true);
  const [focusedFlag, setFocusedFlag] = useState<Flag | null>(null);
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [flagToEdit, setFlagToEdit] = useState<Flag | null>(null);
  const [editorInitialTab, setEditorInitialTab] = useState<'flag' | 'categories'>('flag');
  const [isTrashOpen, setIsTrashOpen] = useState(false);
  const [isImportExportOpen, setIsImportExportOpen] = useState(false);
  const [isClassifyOpen, setIsClassifyOpen] = useState(false);
  
  const [itemsPerPage, setItemsPerPage] = useState<ItemsPerPage>(12);
  const [itemsPerPageInput, setItemsPerPageInput] = useState<string>('12');
  const [isPerPageOpen, setIsPerPageOpen] = useState(false);
  const perPageRef = useRef<HTMLDivElement>(null);
  const [displayedCount, setDisplayedCount] = useState<number>(12);
  const [expandedSections, setExpandedSections] = useState<Set<string>>(new Set());
  const [fullyExpandedSections, setFullyExpandedSections] = useState<Set<string>>(new Set());

  // Close custom per-page dropdown on outside click
  useEffect(() => {
    if (!isPerPageOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (perPageRef.current && !perPageRef.current.contains(e.target as Node)) {
        setIsPerPageOpen(false);
        setItemsPerPageInput(itemsPerPage === 'All' ? 'All' : String(itemsPerPage));
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isPerPageOpen, itemsPerPage]);

  const applyItemsPerPage = (val: ItemsPerPage) => {
    setItemsPerPage(val);
    setItemsPerPageInput(val === 'All' ? 'All' : String(val));
    setIsPerPageOpen(false);
  };

  const commitPerPageInput = (raw: string) => {
    const trimmed = raw.trim().toLowerCase();
    if (trimmed === 'all') {
      applyItemsPerPage('All');
      return;
    }
    const parsed = parseInt(trimmed, 10);
    if (!Number.isNaN(parsed) && parsed >= 1) {
      const clamped = Math.min(parsed, 10000);
      applyItemsPerPage(clamped);
    } else {
      setItemsPerPageInput(itemsPerPage === 'All' ? 'All' : String(itemsPerPage));
    }
  };

  const addSearchTag = (tagToAdd?: string) => {
    const val = (tagToAdd !== undefined ? tagToAdd : search).trim();
    if (val && !searchTags.includes(val)) {
      setSearchTags((prev) => [...prev, val]);
      setSearch('');
    }
  };

  const removeSearchTag = (tagToRemove: string) => {
    setSearchTags((prev) => prev.filter((t) => t !== tagToRemove));
  };

  const clearSearchTags = () => {
    setSearchTags([]);
  };

  // Reset displayedCount and section expand overrides when filters or itemsPerPage changes
  useEffect(() => {
    setDisplayedCount(itemsPerPage === 'All' ? FLAGS.length : itemsPerPage);
    setFullyExpandedSections(new Set());
  }, [debouncedSearch, searchTags, selectedCategories, selectedContinents, selectedStatuses, selectedSubOptions, selectedAdminTypes, selectedParents, selectedMastery, sortBy, showFavoritesOnly, itemsPerPage]);

  // Flag Comparison State
  const [compareFlags, setCompareFlags] = useState<Flag[]>([]);
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [compareMode, setCompareMode] = useState(false);

  const toggleCompareFlag = (flag: Flag) => {
    setCompareFlags((prev) => {
      const existsIndex = prev.findIndex((f) => f.id === flag.id);
      if (existsIndex >= 0) {
        return prev.filter((f) => f.id !== flag.id);
      }
      if (prev.length >= 2) {
        // Replace second flag if already 2
        return [prev[0], flag];
      }
      return [...prev, flag];
    });
  };

  const handleStartCompareFromModal = (flag: Flag) => {
    setFocusedFlag(null);
    setCompareMode(true);
    setCompareFlags((prev) => {
      const exists = prev.some((f) => f.id === flag.id);
      if (exists) return prev;
      if (prev.length === 0) return [flag];
      return [prev[0], flag];
    });
  };

  // Toggle Category
  const toggleCategory = (cat: Category | 'All') => {
    if (cat === 'All') {
      setSelectedCategories(['All']);
      setSelectedSubOptions({});
      setSelectedAdminTypes(['All']);
      setSelectedParents([]);
      return;
    }
    const resetSubnationalIfIrrelevant = (next: string[]) => {
      const stillRelevant =
        next.includes('All') ||
        next.some((c) => (SUBNATIONAL_CATEGORIES as readonly string[]).includes(c));
      if (!stillRelevant) {
        setSelectedAdminTypes(['All']);
        setSelectedParents([]);
      }
    };
    setSelectedCategories((prev) => {
      if (prev.includes('All')) return [cat];
      const exists = prev.includes(cat);
      if (exists) {
        const next = prev.filter((c) => c !== cat);
        setSelectedSubOptions(prevSub => {
          const newSub = { ...prevSub };
          delete newSub[cat];
          return newSub;
        });
        const finalNext = next.length === 0 ? ['All'] : next;
        resetSubnationalIfIrrelevant(finalNext);
        return finalNext;
      } else {
        const next = [...prev, cat];
        if (next.length === dynamicCatCount) {
          setSelectedSubOptions({});
          return ['All'];
        }
        resetSubnationalIfIrrelevant(next);
        return next;
      }
    });
  };

  // Toggle Sub-Option
  const toggleSubOption = (category: string, option: string) => {
    setSelectedSubOptions((prev) => {
      const currentList = prev[category] || [];
      const updatedList = currentList.includes(option)
        ? currentList.filter((o) => o !== option)
        : [...currentList, option];
      return { ...prev, [category]: updatedList };
    });
    setSelectedCategories((prev) => {
      if (prev.includes('All')) {
        return [category as Category];
      }
      if (!prev.includes(category as Category)) {
        return [...prev, category as Category];
      }
      return prev;
    });
  };

  const handleClearSubOptions = (cat: string) => {
    setSelectedSubOptions((prev) => {
      const newSub = { ...prev };
      delete newSub[cat];
      return newSub;
    });
  };

  const toggleMastery = (level: MasteryLevel) => {
    setSelectedMastery((prev) => {
      if (prev.includes('all') || prev.length === 0) {
        return [level];
      }
      const exists = prev.includes(level);
      if (exists) {
        const next = prev.filter((m) => m !== level);
        return next.length === 0 ? ['all'] : next;
      } else {
        const next = [...prev, level];
        return next.length === 4 ? ['all'] : next;
      }
    });
  };

  const selectAllMastery = () => {
    setSelectedMastery(['all']);
  };

  const clearAllSubmenuFilters = () => {
    setSelectedSubOptions({});
    setSelectedContinents(['All']);
    setSelectedStatuses(['All']);
    setSelectedAdminTypes(['All']);
    setSelectedParents([]);
    setSearchTags([]);
    setSelectedMastery(['all']);
  };

  // Toggle Continent
  const toggleContinent = (cont: Continent) => {
    setSelectedContinents((prev) => {
      if (prev.includes('All')) {
        return [cont];
      }
      const exists = prev.includes(cont);
      if (exists) {
        const next = prev.filter((c) => c !== cont);
        return next.length === 0 ? ['All'] : next;
      } else {
        const next = [...prev, cont];
        if (next.length === ALL_CONTINENTS.length) {
          return ['All'];
        }
        return next;
      }
    });
  };

  // Toggle Status
  const toggleStatus = (st: FlagStatus | 'unspecified') => {
    setSelectedStatuses((prev) => {
      if (prev.includes('All')) {
        return [st];
      }
      const exists = prev.includes(st);
      if (exists) {
        const next = prev.filter((s) => s !== st);
        return next.length === 0 ? ['All'] : next;
      } else {
        const next = [...prev, st];
        if (next.length === ALL_STATUSES.length + 1) {
          return ['All'];
        }
        return next;
      }
    });
  };

  const selectAllCategories = () => {
    setSelectedCategories(['All']);
    setSelectedSubOptions({});
  };
  const selectAllContinents = () => setSelectedContinents(['All']);
  const selectAllStatuses = () => setSelectedStatuses(['All']);

  // --- Subnational facets (Type + Parent region) ---
  const subnationalContextActive =
    selectedCategories.includes('All') ||
    selectedCategories.some((c) => (SUBNATIONAL_CATEGORIES as readonly string[]).includes(c));

  const provinceCountries = useMemo(
    () => selectedSubOptions['Provinces & Territories'] || [],
    [selectedSubOptions]
  );
  const usStatesActive =
    !selectedCategories.includes('All') && selectedCategories.includes('US States');
  // Parent facet is scoped to explicitly selected countries. It stays disabled
  // until >=1 country is picked (or US States is the active context, which
  // implies United States).
  const parentScopeCountries = useMemo(() => {
    if (provinceCountries.length > 0) return provinceCountries;
    if (usStatesActive) return ['United States'];
    return [];
  }, [provinceCountries, usStatesActive]);

  const hasActiveAdminTypes =
    !selectedAdminTypes.includes('All') && selectedAdminTypes.length > 0;
  const hasActiveParents = selectedParents.length > 0;

  const toggleAdminType = (t: AdminType | 'unspecified') => {
    setSelectedAdminTypes((prev) => {
      if (prev.includes('All')) return [t];
      const exists = prev.includes(t);
      if (exists) {
        const next = prev.filter((s) => s !== t);
        return next.length === 0 ? (['All'] as AdminTypeFilter[]) : (next as AdminTypeFilter[]);
      }
      const next = [...prev, t] as AdminTypeFilter[];
      if (next.length === ALL_ADMIN_TYPES.length + 1) return ['All'];
      return next;
    });
  };
  const selectAllAdminTypes = () => setSelectedAdminTypes(['All']);
  const toggleParent = (p: string) => {
    setSelectedParents((prev) =>
      prev.includes(p) ? prev.filter((x) => x !== p) : [...prev, p]
    );
  };
  const clearParents = () => setSelectedParents([]);

  const clearAllFilters = () => {
    setSearch('');
    setSearchTags([]);
    setSelectedCategories(['All']);
    setSelectedContinents(['All']);
    setSelectedStatuses(['All']);
    setSelectedSubOptions({});
    setSelectedAdminTypes(['All']);
    setSelectedParents([]);
    setSelectedMastery(['all']);
    setSortBy('name-asc');
    setShowFavoritesOnly(false);
    setGroupByParent(true);
  };

  const isMasteryCustom = !selectedMastery.includes('all') && selectedMastery.length > 0 && selectedMastery.length < 4;

  const hasCustomFilters =
    search.trim() !== '' ||
    searchTags.length > 0 ||
    !selectedCategories.includes('All') ||
    !selectedContinents.includes('All') ||
    !selectedStatuses.includes('All') ||
    isMasteryCustom ||
    hasActiveAdminTypes ||
    hasActiveParents ||
    Object.values(selectedSubOptions as Record<string, string[]>).some(arr => arr.length > 0) ||
    showFavoritesOnly;

  // Base pool of flags restricted by Category & Sub-options
  const categoryFlagsPool = useMemo(() => {
    return FLAGS.filter((flag) => {
      const matchesCat = selectedCategories.includes('All') || selectedCategories.includes(flag.category);
      if (!matchesCat) return false;

      if (['Provinces & Territories', 'Indigenous & Cultural Populations', 'Fictional', 'LGBTQI+', 'Languages', 'Pirate Flags', 'Organizations', 'Concepts'].includes(flag.category)) {
        const activeSubOptions = selectedSubOptions[flag.category] || [];
        if (activeSubOptions.length > 0) {
          if (!flag.country || !activeSubOptions.includes(flag.country)) {
            return false;
          }
        }
      }
      return true;
    });
  }, [selectedCategories, selectedSubOptions, FLAGS]);

  // Filter and Sort Flags
  const filteredFlags = useMemo(() => {
    const liveQuery = debouncedSearch.trim().toLowerCase();
    const activeTerms = [
      ...searchTags.filter(Boolean).map((t) => t.toLowerCase()),
      ...(liveQuery ? [liveQuery] : [])
    ];

    const activeMasteryList = selectedMastery.filter((m): m is MasteryLevel => m !== 'all');
    const isMasteryActive = activeMasteryList.length > 0 && activeMasteryList.length < 4;

    const filtered = FLAGS.filter((flag) => {
      if (showFavoritesOnly && !favoritesSet.has(flag.id)) {
        return false;
      }

      const matchesSearch =
        activeTerms.length === 0 ||
        activeTerms.every((q) => {
          return (
            (flag.name && flag.name.toLowerCase().includes(q)) ||
            (flag.code && flag.code.toLowerCase().includes(q)) ||
            (flag.continent && flag.continent.toLowerCase().includes(q)) ||
            (flag.category && flag.category.toLowerCase().includes(q)) ||
            (flag.status && flag.status.toLowerCase().includes(q)) ||
            (flag.adminType && flag.adminType.toLowerCase().includes(q)) ||
            (flag.parentRegion && flag.parentRegion.toLowerCase().includes(q)) ||
            (flag.country && flag.country.toLowerCase().includes(q)) ||
            (flag.creator && flag.creator.toLowerCase().includes(q)) ||
            (flag.aliases && flag.aliases.some((alias) => alias && alias.toLowerCase().includes(q))) ||
            (flag.tags && flag.tags.some((tag) => tag && tag.toLowerCase().includes(q)))
          );
        });

      const matchesCat = selectedCategories.includes('All') || selectedCategories.includes(flag.category);
      const isGlobalCat = flag.category === 'Fictional' || flag.category === 'LGBTQI+' || flag.category === 'Languages' || flag.category === 'Pirate Flags' || flag.category === 'Organizations' || flag.category === 'Concepts';
      const matchesCont = selectedContinents.includes('All') || isGlobalCat || (flag.continent ? selectedContinents.includes(flag.continent) : false);

      // Status Filter
      const matchesStatus =
        selectedStatuses.includes('All') ||
        selectedStatuses.length === 0 ||
        (Boolean(flag.status) && selectedStatuses.includes(flag.status as string)) ||
        (!flag.status && selectedStatuses.includes('unspecified'));

      // Sub-options filtering for specific categories
      if (['Provinces & Territories', 'Indigenous & Cultural Populations', 'Fictional', 'LGBTQI+', 'Languages', 'Pirate Flags', 'Organizations', 'Concepts'].includes(flag.category)) {
        const activeSubOptions = selectedSubOptions[flag.category] || [];
        if (activeSubOptions.length > 0) {
          if (!flag.country || !activeSubOptions.includes(flag.country)) {
            return false;
          }
        }
      }

      // Mastery filter
      if (isMasteryActive) {
        const flagLevel = getFlagMasteryLevel(flag.id, progress);
        if (!activeMasteryList.includes(flagLevel)) {
          return false;
        }
      }

      // Subnational facets (Type + Parent). Skipped when the bar is hidden
      // (non-subnational categories only) so stale selections can't trap the grid.
      if (subnationalContextActive) {
        if (!matchesAdminTypes(flag, selectedAdminTypes)) return false;
        if (!matchesParentsHierarchical(flag, selectedParents, FLAGS, parentLinks)) return false;
      }

      return matchesSearch && matchesCat && matchesCont && matchesStatus;
    });

    // Sort
    return filtered.sort((a, b) => {
      switch (sortBy) {
        case 'name-desc':
          return b.name.localeCompare(a.name);
        case 'continent':
          return (a.continent || '').localeCompare(b.continent || '') || a.name.localeCompare(b.name);
        case 'category':
          return a.category.localeCompare(b.category) || a.name.localeCompare(b.name);
        case 'parent':
          return (a.parentRegion || '').localeCompare(b.parentRegion || '') || a.name.localeCompare(b.name);
        case 'name-asc':
        default:
          return a.name.localeCompare(b.name);
      }
    });
  }, [debouncedSearch, searchTags, selectedCategories, selectedContinents, selectedStatuses, selectedSubOptions, selectedAdminTypes, selectedParents, subnationalContextActive, selectedMastery, sortBy, showFavoritesOnly, favoritesSet, progress, FLAGS, parentLinks]);

  // Visible slice + optional grouping by parent region. Grouped sections appear
  // only for focused subnational browsing (Provinces/US States categories with a
  // single country in scope, or an active Parent filter) so multi-country
  // overviews stay a flat grid.
  const visibleFlags = useMemo(
    () => filteredFlags.slice(0, displayedCount),
    [filteredFlags, displayedCount]
  );

  const canGroupByParent = useMemo(() => {
    const subOnly =
      !selectedCategories.includes('All') &&
      selectedCategories.length > 0 &&
      selectedCategories.every((c) => (SUBNATIONAL_CATEGORIES as readonly string[]).includes(c));
    if (!subOnly) return false;
    return parentScopeCountries.length === 1 || hasActiveParents;
  }, [selectedCategories, parentScopeCountries, hasActiveParents]);

  // Build hierarchical grouped sections from ALL filteredFlags (before
  // pagination) so top-level regions/states appear first with their direct
  // child dropdowns nested underneath. Deeper subdivisions stay hidden until
  // their parent dropdown is opened.
  const groupedSectionRoots = useMemo(() => {
    if (!groupByParent) return null;
    if (!canGroupByParent) return null;
    const multiCountry = new Set(filteredFlags.map((f) => getSubnationalCountry(f))).size > 1;
    const topLevelLabel = getTopLevelLabel(filteredFlags, []);
    type GroupDraft = {
      key: string;
      shortTitle: string;
      fullTitle: string;
      country: string;
      parent: string;
      parentKey: string | null;
      depth: number;
      flags: Flag[];
      childKeys: string[];
    };
    const groups = new Map<string, GroupDraft>();

    const ensureNode = (
      country: string,
      parent: string,
      chain: string[],
      ancestorIdx: number
    ): GroupDraft => {
      const key = `${country}|||${parent}`;
      let g = groups.get(key);
      if (!g) {
        const remainingChain = parent ? chain.slice(ancestorIdx) : [];
        const fullLabel = parent ? (remainingChain.join(' • ') || parent) : topLevelLabel;
        const shortLabel = parent || topLevelLabel;
        const depth = parent ? Math.max(1, remainingChain.length) : 0;
        let parentKey: string | null = null;
        if (parent) {
          if (remainingChain.length > 1) {
            parentKey = `${country}|||${remainingChain[1]}`;
          } else {
            parentKey = `${country}|||`;
          }
        }
        g = {
          key,
          shortTitle: multiCountry ? `${shortLabel} · ${country}` : shortLabel,
          fullTitle: multiCountry ? `${fullLabel} · ${country}` : fullLabel,
          country,
          parent,
          parentKey,
          depth,
          flags: [],
          childKeys: [],
        };
        groups.set(key, g);
      }
      return g;
    };

    filteredFlags.forEach((f) => {
      const country = getSubnationalCountry(f);
      const parent = (f.parentRegion || '').trim();
      const chain = parent ? getAncestorChain(f, FLAGS, parentLinks) : [];
      const leafGroup = ensureNode(country, parent, chain, 0);
      leafGroup.flags.push(f);
      // Ensure intermediate ancestor container nodes exist so e.g. a state
      // with only nested county->city flags still appears as a state dropdown.
      for (let i = 1; i < chain.length; i++) {
        ensureNode(country, chain[i], chain, i);
      }
    });

    const sortDrafts = (a: GroupDraft, b: GroupDraft) => {
      if (a.country !== b.country) return a.country.localeCompare(b.country);
      if (a.depth !== b.depth) return a.depth - b.depth;
      if (!a.parent && b.parent) return -1;
      if (a.parent && !b.parent) return 1;
      return a.parent.localeCompare(b.parent);
    };

    const roots: GroupDraft[] = [];
    groups.forEach((g) => {
      if (g.parentKey && groups.has(g.parentKey) && g.parentKey !== g.key) {
        groups.get(g.parentKey)!.childKeys.push(g.key);
      } else {
        roots.push(g);
      }
    });

    groups.forEach((g) => {
      if (g.childKeys.length > 1) {
        g.childKeys.sort((ka, kb) => sortDrafts(groups.get(ka)!, groups.get(kb)!));
      }
    });
    roots.sort(sortDrafts);

    const totalMemo = new Map<string, number>();
    const computeTotal = (key: string, visiting: Set<string>): number => {
      if (visiting.has(key)) return 0;
      if (totalMemo.has(key)) return totalMemo.get(key)!;
      const node = groups.get(key);
      if (!node) return 0;
      visiting.add(key);
      let sum = node.flags.length;
      node.childKeys.forEach((ck) => {
        sum += computeTotal(ck, visiting);
      });
      visiting.delete(key);
      totalMemo.set(key, sum);
      return sum;
    };

    type SectionNode = {
      key: string;
      title: string;
      country: string;
      parent: string;
      depth: number;
      flags: Flag[];
      totalSubtreeCount: number;
      children: SectionNode[];
    };

    const buildTree = (draft: GroupDraft, isRoot: boolean, visiting: Set<string>): SectionNode => {
      visiting.add(draft.key);
      const children: SectionNode[] = [];
      draft.childKeys.forEach((ck) => {
        if (visiting.has(ck)) return;
        const child = groups.get(ck);
        if (child) children.push(buildTree(child, false, visiting));
      });
      visiting.delete(draft.key);
      return {
        key: draft.key,
        title: isRoot ? draft.fullTitle : draft.shortTitle,
        country: draft.country,
        parent: draft.parent,
        depth: draft.depth,
        flags: draft.flags,
        totalSubtreeCount: computeTotal(draft.key, new Set()),
        children,
      };
    };

    return roots.map((r) => buildTree(r, true, new Set()));
  }, [filteredFlags, groupByParent, canGroupByParent, FLAGS, parentLinks]);

  // Collect all section keys for Expand All / group count summary
  const allSectionKeys = useMemo(() => {
    if (!groupedSectionRoots) return [] as string[];
    const keys: string[] = [];
    const walk = (list: typeof groupedSectionRoots) => {
      list.forEach((node) => {
        keys.push(node.key);
        if (node.children.length > 0) walk(node.children);
      });
    };
    walk(groupedSectionRoots);
    return keys;
  }, [groupedSectionRoots]);

  // Build a stable signature for the current filter/view context so we freeze
  // the initial open set ONCE per view change (collapsing a section never
  // causes sections below it to pop open).
  const groupedResetKey = useMemo(
    () =>
      JSON.stringify({
        debouncedSearch,
        searchTags,
        selectedCategories,
        selectedContinents,
        selectedStatuses,
        selectedSubOptions,
        selectedAdminTypes,
        selectedParents,
        selectedMastery,
        sortBy,
        showFavoritesOnly,
        groupByParent,
      }),
    [
      debouncedSearch,
      searchTags,
      selectedCategories,
      selectedContinents,
      selectedStatuses,
      selectedSubOptions,
      selectedAdminTypes,
      selectedParents,
      selectedMastery,
      sortBy,
      showFavoritesOnly,
      groupByParent,
    ]
  );

  const lastResetKeyRef = useRef<string | null>(null);
  useEffect(() => {
    if (!groupedSectionRoots) {
      lastResetKeyRef.current = null;
      return;
    }
    if (lastResetKeyRef.current === groupedResetKey) return;
    lastResetKeyRef.current = groupedResetKey;
    const hasTopLevel = groupedSectionRoots.some((s) => s.depth === 0);
    const initial = new Set<string>();
    if (hasTopLevel) {
      groupedSectionRoots.forEach((s) => {
        if (s.depth === 0) initial.add(s.key);
      });
    } else if (groupedSectionRoots.length > 0) {
      initial.add(groupedSectionRoots[0].key);
    }
    setExpandedSections(initial);
    setFullyExpandedSections(new Set());
  }, [groupedSectionRoots, groupedResetKey]);

  const getPreviewFlags = (
    node: { flags: Flag[]; children: typeof groupedSectionRoots extends (infer U)[] | null ? U[] : never[] },
    limit = 3
  ): Flag[] => {
    const out: Flag[] = [];
    const seen = new Set<string>();
    const collect = (n: typeof node) => {
      for (const f of n.flags) {
        if (out.length >= limit) return;
        if (!seen.has(f.id)) {
          seen.add(f.id);
          out.push(f);
        }
      }
      for (const child of n.children) {
        if (out.length >= limit) return;
        collect(child);
      }
    };
    collect(node);
    return out;
  };

  type DisplayedSection = {
    key: string;
    title: string;
    country: string;
    parent: string;
    depth: number;
    flags: Flag[];
    previewFlags: Flag[];
    isExpanded: boolean;
    totalCount: number;
    totalSubtreeCount: number;
    shownFlags: Flag[];
    shownCount: number;
    isTruncated: boolean;
    children: DisplayedSection[];
  };

  const displayedSections = useMemo(() => {
    if (!groupedSectionRoots) return null;
    const perSectionCap = itemsPerPage === 'All' ? Number.POSITIVE_INFINITY : itemsPerPage;

    const resolveNode = (
      section: (typeof groupedSectionRoots)[number]
    ): DisplayedSection => {
      const isExpanded = expandedSections.has(section.key);
      const isFullyExpanded = fullyExpandedSections.has(section.key) || itemsPerPage === 'All';

      let visibleInSection: Flag[] = [];
      if (isExpanded && section.flags.length > 0) {
        visibleInSection = isFullyExpanded
          ? section.flags
          : section.flags.slice(0, perSectionCap);
      }

      const resolvedChildren = isExpanded
        ? section.children.map((child) => resolveNode(child))
        : [];

      return {
        key: section.key,
        title: section.title,
        country: section.country,
        parent: section.parent,
        depth: section.depth,
        flags: section.flags,
        previewFlags: getPreviewFlags(section, 3),
        isExpanded,
        totalCount: section.flags.length,
        totalSubtreeCount: section.totalSubtreeCount,
        shownFlags: visibleInSection,
        shownCount: visibleInSection.length,
        isTruncated: isExpanded && visibleInSection.length < section.flags.length,
        children: resolvedChildren,
      };
    };

    return {
      sections: groupedSectionRoots.map((section) => resolveNode(section)),
    };
  }, [groupedSectionRoots, expandedSections, fullyExpandedSections, itemsPerPage]);

  const flatVisibleSections = useMemo(() => {
    if (!displayedSections) return null;
    const out: DisplayedSection[] = [];
    const walk = (list: DisplayedSection[]) => {
      list.forEach((s) => {
        out.push(s);
        if (s.isExpanded && s.children.length > 0) walk(s.children);
      });
    };
    walk(displayedSections.sections);
    return out;
  }, [displayedSections]);

  const totalShownCount = useMemo(() => {
    if (flatVisibleSections) {
      return flatVisibleSections.reduce((sum, s) => sum + s.shownCount, 0);
    }
    return visibleFlags.length;
  }, [flatVisibleSections, visibleFlags]);

  const toggleSectionExpanded = (key: string, currentExpanded: boolean) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      if (currentExpanded) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const showAllInSection = (key: string) => {
    setExpandedSections((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
    setFullyExpandedSections((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const expandAllSections = () => {
    setExpandedSections(new Set(allSectionKeys));
  };

  const collapseAllSections = () => {
    setExpandedSections(new Set());
  };


  return (
    <div className="w-full max-w-7xl mx-auto py-6 px-4">
      {/* Header */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <Globe2 className="w-7 h-7 text-indigo-600 dark:text-indigo-400" />
            Flag Dictionary
          </h2>
        </div>

        {/* Counter Badge & Compare Toggle */}
        <div className="flex items-center gap-2 self-start md:self-auto">
          {/* Trash Bin Icon Button */}
          {isAdmin && (
          <button
            id="open-trash-bin-btn"
            onClick={() => setIsTrashOpen(true)}
            className={`relative p-2 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center justify-center active:scale-95 shadow-xs ${
              trash.length > 0
                ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-800 dark:text-zinc-100 border-zinc-300 dark:border-zinc-700 hover:bg-zinc-200 dark:hover:bg-zinc-700'
                : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 dark:text-zinc-400 border-zinc-200 dark:border-zinc-700 hover:text-zinc-800 dark:hover:text-zinc-200 hover:bg-zinc-200 dark:hover:bg-zinc-700'
            }`}
            title={
              trash.length > 0
                ? `Trash (${trash.length} deleted ${trash.length === 1 ? 'flag' : 'flags'})`
                : 'Trash'
            }
            aria-label="Trash"
          >
            <Trash2 className="w-4 h-4" />
            {trash.length > 0 && (
              <span className="absolute -top-1.5 -right-1.5 min-w-[17px] h-[17px] px-1 rounded-full text-[10px] font-bold bg-indigo-600 text-white flex items-center justify-center border-2 border-zinc-50 dark:border-zinc-900 shadow-xs">
                {trash.length}
              </span>
            )}
          </button>
          )}

          {/* Cloud Database Sync Status */}
          {isAdmin && isFirestoreConnected && (
            <div
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-semibold bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/60 shadow-2xs"
              title="Connected to Google Firebase Firestore Cloud Database. All changes are saved automatically."
            >
              <Cloud className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 animate-pulse" />
              <span className="hidden md:inline">Cloud Sync Active</span>
            </div>
          )}

          {isAdmin && (
          <button
            onClick={() => { setFlagToEdit(null); setEditorInitialTab('flag'); setIsEditorOpen(true); }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/50 hover:bg-emerald-100 dark:hover:bg-emerald-900/50"
            title="Add flags and manage categories, sub-categories, and sub-sections"
          >
            <Plus className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Add / Manage</span>
          </button>
          )}
          {isAdmin && (
          <button
            onClick={() => setIsClassifyOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700"
            title="Auto-tag obvious subdivision types (cities, municipalities, …) in cloud flags"
          >
            <Wand2 className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            <span className="hidden sm:inline">Classify</span>
          </button>
          )}
          {isAdmin && (
          <button
            onClick={() => setIsImportExportOpen(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700"
            title="Export, backup, or import custom flags"
          >
            <FileJson className="w-3.5 h-3.5 text-zinc-500 dark:text-zinc-400" />
            <span className="hidden sm:inline">Backup / Import</span>
          </button>
          )}
          <button
            id="toggle-compare-mode-btn"
            onClick={() => {
              setCompareMode(!compareMode);
            }}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold transition-all ${
              compareMode || compareFlags.length > 0
                ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm'
                : 'bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 border-zinc-200 dark:border-zinc-700 hover:bg-zinc-100 dark:hover:bg-zinc-700'
            }`}
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            <span>Compare Flags</span>
            {compareFlags.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-white/20 text-[10px] font-bold">
                {compareFlags.length}/2
              </span>
            )}
          </button>

          <span className="text-xs font-semibold px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-100 dark:border-indigo-800/80">
            Showing <strong className="font-bold">{filteredFlags.length}</strong> of{' '}
            <strong>{FLAGS.length}</strong> flags
          </span>
        </div>
      </div>

      {/* Sync Local Flags Banner (visible only when local changes exist in browser storage) */}
      {isAdmin && <SyncLocalFlagsBanner />}

      {/* Daily Flag Card */}
      <DailyFlagCard
        onViewFlag={(flag) => setFocusedFlag(flag)}
        onShowOnMap={(flagId) => requestShowOnMap(flagId)}
      />

      {/* Filter & Search Toolbar */}
      <div className="bg-white dark:bg-zinc-800 p-4 sm:p-5 rounded-2xl border border-zinc-200 dark:border-zinc-700 shadow-sm space-y-4 mb-6">
        {/* Search & Sort Row */}
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Search Bar */}
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500" />
            <input
              id="flag-dictionary-search"
              type="text"
              placeholder={searchTags.length > 0 ? "Add descriptor or term (e.g. green, bird, star)..." : "Search by name, code, alias, or tag (e.g. green, bird, star)..."}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSearchTag();
                }
              }}
              className="w-full pl-10 pr-20 py-2.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 dark:focus:border-indigo-400"
            />
            <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200"
                  title="Clear text input"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              {search.trim() && (
                <button
                  type="button"
                  onClick={() => addSearchTag()}
                  className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-indigo-100 dark:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-200 dark:hover:bg-indigo-800 transition-colors"
                  title="Add as stacked filter tag"
                >
                  + Add
                </button>
              )}
            </div>
          </div>

          {/* Sort Selector */}
          <div className="flex items-center gap-2 min-w-[190px]">
            <ArrowUpDown className="w-4 h-4 text-zinc-400 dark:text-zinc-500 flex-shrink-0" />
            <select
              id="flag-dictionary-sort"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="w-full py-2.5 px-3 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-800 dark:text-zinc-200 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              <option value="name-asc">Name (A → Z)</option>
              <option value="name-desc">Name (Z → A)</option>
              <option value="continent">Group by Continent</option>
              <option value="category">Group by Category</option>
              <option value="parent">Group by Parent region</option>
            </select>
          </div>

          {/* Group dividers toggle (subnational single-country view only) */}
          {canGroupByParent && (
            <button
              onClick={() => setGroupByParent((v) => !v)}
              title={groupByParent ? 'Hide parent-region dividers (flat alphabetical list)' : 'Show parent-region dividers'}
              aria-pressed={groupByParent}
              className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all flex-shrink-0 cursor-pointer ${
                groupByParent
                  ? 'bg-indigo-50 border-indigo-200 text-indigo-700 dark:bg-indigo-900/30 dark:border-indigo-700/50 dark:text-indigo-300'
                  : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800'
              }`}
            >
              <Layers className="w-4 h-4" />
              {groupByParent ? 'Grouped' : 'Flat list'}
            </button>
          )}

          {/* Custom Items Per Page Selector */}
          <div ref={perPageRef} className="relative flex-shrink-0">
            <div
              onClick={() => {
                setIsPerPageOpen(true);
                document.getElementById('flag-dictionary-items-per-page')?.focus();
              }}
              className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border bg-zinc-50 dark:bg-zinc-900 transition-all cursor-text ${
                isPerPageOpen
                  ? 'border-indigo-500 ring-2 ring-indigo-500/30'
                  : 'border-zinc-200 dark:border-zinc-700 hover:border-zinc-300 dark:hover:border-zinc-600'
              }`}
            >
              <Layers className="w-4 h-4 text-zinc-400 dark:text-zinc-500 flex-shrink-0" />
              <input
                id="flag-dictionary-items-per-page"
                type="text"
                inputMode="numeric"
                aria-label="Flags per page"
                value={itemsPerPageInput}
                onFocus={(e) => {
                  setIsPerPageOpen(true);
                  e.target.select();
                }}
                onChange={(e) => {
                  setItemsPerPageInput(e.target.value);
                  setIsPerPageOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    commitPerPageInput(itemsPerPageInput);
                    (e.target as HTMLInputElement).blur();
                  } else if (e.key === 'Escape') {
                    setItemsPerPageInput(itemsPerPage === 'All' ? 'All' : String(itemsPerPage));
                    setIsPerPageOpen(false);
                    (e.target as HTMLInputElement).blur();
                  }
                }}
                onBlur={() => {
                  // Delay slightly so clicking a preset option fires first
                  setTimeout(() => {
                    if (perPageRef.current && !perPageRef.current.contains(document.activeElement)) {
                      commitPerPageInput(itemsPerPageInput);
                    }
                  }, 0);
                }}
                className="w-11 text-center bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-md px-1 py-0.5 text-xs font-bold text-zinc-900 dark:text-zinc-100 focus:outline-none focus:border-indigo-500"
              />
              <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400 whitespace-nowrap select-none">
                per page
              </span>
            </div>

            {isPerPageOpen && (
              <div
                role="listbox"
                aria-label="Per page presets"
                className="absolute right-0 mt-1.5 w-36 bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl shadow-lg py-1 z-30"
              >
                {ITEMS_PER_PAGE_PRESETS.map((preset) => {
                  const isActive = itemsPerPage === preset;
                  const label = preset === 'All' ? 'All' : String(preset);
                  return (
                    <button
                      key={label}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        applyItemsPerPage(preset);
                      }}
                      className={`w-full flex items-center justify-between px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300'
                          : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/70'
                      }`}
                    >
                      <span>{label === 'All' ? 'All flags' : `${label} per page`}</span>
                      {isActive && <Check className="w-3.5 h-3.5 flex-shrink-0" />}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Favorites Filter */}
          <button
            onClick={() => setShowFavoritesOnly(!showFavoritesOnly)}
            className={`flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border text-xs font-semibold transition-all flex-shrink-0 ${
              showFavoritesOnly
                ? 'bg-amber-50 border-amber-200 text-amber-700 dark:bg-amber-900/30 dark:border-amber-700/50 dark:text-amber-400'
                : 'bg-zinc-50 border-zinc-200 text-zinc-600 hover:bg-zinc-100 dark:bg-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:bg-zinc-800'
            }`}
          >
            <Star className={`w-4 h-4 ${showFavoritesOnly ? 'fill-current' : ''}`} />
            Favorites
          </button>

          {/* Clear All Filters Button */}
          {hasCustomFilters && (
            <button
              onClick={clearAllFilters}
              className="flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:border-rose-800/60 dark:text-rose-300 text-xs font-semibold transition-colors flex-shrink-0 cursor-pointer"
              title="Clear all active filters and search terms"
            >
              <XCircle className="w-4 h-4 text-rose-500 dark:text-rose-400" />
              Clear All
            </button>
          )}
        </div>

        

        {/* Category Filter Chips */}
        <CategoryFilterChips
          selectedCategories={selectedCategories as any}
          onToggleCategory={toggleCategory}
          onSelectAllCategories={selectAllCategories}
          selectedSubOptions={selectedSubOptions}
          onToggleSubOption={toggleSubOption}
          onClearSubOptions={handleClearSubOptions}
          flagsPool={FLAGS}
          title="Categories"
          showAllOption={true}
        />

        {/* Additional Filters Bar with Mastery, Continents, Status, Tags, and Selected Filters Summary */}
        <AdditionalFiltersBar
          flagsPool={categoryFlagsPool}
          selectedContinents={selectedContinents as any}
          onToggleContinent={toggleContinent}
          onSelectAllContinents={selectAllContinents}
          selectedStatuses={selectedStatuses as any}
          onToggleStatus={toggleStatus}
          onSelectAllStatuses={selectAllStatuses}
          selectedTags={searchTags}
          onToggleTag={(tag) => setSearchTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))}
          onClearTags={clearSearchTags}
          selectedMastery={selectedMastery}
          onToggleMastery={toggleMastery}
          onSelectAllMastery={selectAllMastery}
          progress={progress}
          selectedSubOptions={selectedSubOptions}
          onRemoveSubOption={(cat, opt) => {
            setSelectedSubOptions((prev) => {
              const newOpts = (prev[cat] || []).filter((o) => o !== opt);
              return { ...prev, [cat]: newOpts };
            });
          }}
          onClearAllSubmenuFilters={clearAllSubmenuFilters}
          subnationalActive={subnationalContextActive}
          scopeCountries={parentScopeCountries}
          selectedAdminTypes={selectedAdminTypes}
          onToggleAdminType={toggleAdminType}
          onSelectAllAdminTypes={selectAllAdminTypes}
          selectedParents={selectedParents}
          onToggleParent={toggleParent}
          onClearParents={clearParents}
        />
      </div>

      {/* Flag Grid */}
      {filteredFlags.length > 0 ? (() => {
        const renderFlagCard = (flag: Flag) => {
          const flagProg = progress[flag.id];
          const attempts = flagProg?.attempts || 0;
          const correct = flagProg?.correct || 0;
          const accuracy = attempts > 0 ? Math.round((correct / attempts) * 100) : 0;
          const isMastered = attempts >= 3 && accuracy >= 80;
          const needsPractice = attempts > 0 && accuracy < 50;

          const compareIndex = compareFlags.findIndex((f) => f.id === flag.id);
          const isSelectedForCompare = compareIndex >= 0;
          const rawParent = (flag.parentRegion || '').trim();
          const parentChainLabel = rawParent ? (getParentChainLabel(flag, FLAGS, parentLinks) || rawParent) : '';

          return (
            <button
              key={flag.id}
              id={`flag-card-${flag.id}`}
              onClick={() => {
                if (compareMode) {
                  toggleCompareFlag(flag);
                } else {
                  setFocusedFlag(flag);
                }
              }}
                className={`group flex flex-col bg-white dark:bg-zinc-800 rounded-2xl border p-2.5 shadow-xs hover:shadow-md hover:-translate-y-1 active:scale-[0.98] transition-all duration-150 text-left relative overflow-hidden cursor-pointer ${
                  isSelectedForCompare
                    ? 'border-indigo-500 ring-2 ring-indigo-500/50 bg-indigo-50/20 dark:bg-indigo-950/20'
                    : 'border-zinc-200 dark:border-zinc-700 hover:border-indigo-400 dark:hover:border-indigo-500/70'
                }`}
              >
                {/* Flag Image Visual Box */}
                <div className="w-full aspect-[3/2] bg-zinc-50 dark:bg-zinc-900 rounded-xl overflow-hidden flex items-center justify-center p-2 border border-zinc-100 dark:border-zinc-700/50 relative">
                  <FlagImage
                    flag={flag}
                    alt={flag.name}
                    className="max-w-full max-h-full object-contain rounded drop-shadow-sm transition-transform duration-150 group-hover:scale-105"
                  />

                  {/* Top Left Controls: Favorite & Compare Selection */}
                  <div className="absolute top-1.5 left-1.5 flex items-center gap-1 z-10">
                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleFavorite(flag.id);
                      }}
                      role="button"
                      title="Favorite"
                      className={`p-1.5 rounded-full backdrop-blur-md transition-all hover:scale-110 ${
                        favoritesSet.has(flag.id)
                          ? 'bg-amber-100/90 text-amber-500 opacity-100 dark:bg-zinc-800/90'
                          : 'bg-white/50 dark:bg-zinc-800/50 text-zinc-400 opacity-0 group-hover:opacity-100 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`w-3.5 h-3.5 ${favoritesSet.has(flag.id) ? 'fill-current' : ''}`} />
                    </div>

                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleCompareFlag(flag);
                        if (!compareMode) setCompareMode(true);
                      }}
                      role="button"
                      title={isSelectedForCompare ? 'Remove from compare' : 'Add to compare'}
                      className={`p-1.5 rounded-full backdrop-blur-md transition-all hover:scale-110 ${
                        isSelectedForCompare
                          ? 'bg-indigo-600 text-white opacity-100'
                          : 'bg-white/50 dark:bg-zinc-800/50 text-zinc-400 opacity-0 group-hover:opacity-100 hover:text-indigo-600'
                      }`}
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </div>

                    <div
                      onClick={(e) => {
                        e.stopPropagation();
                        requestShowOnMap(flag.id);
                      }}
                      role="button"
                      title="Show on map"
                      className="p-1.5 rounded-full backdrop-blur-md transition-all hover:scale-110 bg-white/50 dark:bg-zinc-800/50 text-zinc-400 opacity-0 group-hover:opacity-100 hover:text-emerald-600"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                    </div>
                  </div>

                  {/* Selected for Compare Slot Badge */}
                  {isSelectedForCompare && (
                    <div className="absolute top-1.5 right-1.5 z-10 px-2 py-0.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold shadow-md animate-in fade-in zoom-in duration-150">
                      Slot {compareIndex + 1}
                    </div>
                  )}

                  {/* Focus Zoom Icon on Hover */}
                  {!compareMode && !isSelectedForCompare && (
                    <div className="absolute inset-0 bg-black/30 opacity-0 group-hover:opacity-100 transition-opacity duration-150 flex items-center justify-center rounded-xl backdrop-blur-[1px]">
                      <div className="p-1.5 rounded-full bg-white/90 dark:bg-zinc-800/90 text-zinc-800 dark:text-white shadow-sm">
                        <Maximize2 className="w-3.5 h-3.5" />
                      </div>
                    </div>
                  )}

                  {/* Mini Mastery Status Dot / Badge (when not in compare mode or selected) */}
                  {!isSelectedForCompare && attempts > 0 && (
                    <div className="absolute top-1.5 right-1.5">
                      {isMastered ? (
                        <div
                          title={`Mastered (${accuracy}%)`}
                          className="w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white dark:ring-zinc-800"
                        />
                      ) : needsPractice ? (
                        <div
                          title={`Needs Practice (${accuracy}%)`}
                          className="w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-zinc-800"
                        />
                      ) : (
                        <div
                          title={`Learning (${accuracy}%)`}
                          className="w-2.5 h-2.5 rounded-full bg-indigo-500 ring-2 ring-white dark:ring-zinc-800"
                        />
                      )}
                    </div>
                  )}
                </div>

                {/* Name & Metadata Underneath */}
                <div className="mt-2 px-1 flex flex-col flex-1 justify-between min-w-0">
                  <div>
                    <h3
                      className="font-bold text-xs sm:text-sm text-zinc-900 dark:text-zinc-100 truncate group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors"
                      title={flag.name}
                    >
                      {flag.name}
                    </h3>
                    <div
                      className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate mt-0.5 flex items-center gap-1"
                      title={flag.country ? `${flag.continent || flag.category} • ${flag.country}${parentChainLabel ? ` • ${parentChainLabel}` : ''}` : (flag.continent || flag.category)}
                    >
                      <span className="truncate">{flag.continent || flag.category}</span>
                      {flag.country && (
                        <>
                          <span className="text-zinc-300 dark:text-zinc-600">•</span>
                          <span className="truncate font-medium text-amber-600 dark:text-amber-400">{flag.country}</span>
                        </>
                      )}
                      {parentChainLabel && (
                        <>
                          <span className="text-zinc-300 dark:text-zinc-600">•</span>
                          <span className="truncate font-medium text-amber-600 dark:text-amber-400">{parentChainLabel}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </button>
          );
        };

        const showLoadMore = !displayedSections && visibleFlags.length < filteredFlags.length;

        const handleLoadMore = () => {
          setDisplayedCount((prev) => prev + (itemsPerPage === 'All' ? filteredFlags.length : itemsPerPage));
        };

        const renderPreviewThumbs = (previewFlags: Flag[]) => {
          if (previewFlags.length === 0) return null;
          return (
            <div className="flex items-center -space-x-1 ml-1 flex-shrink-0">
              {previewFlags.map((pf) => (
                <div
                  key={pf.id}
                  className="w-6 h-4 rounded-[3px] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-600 overflow-hidden flex items-center justify-center shadow-xs"
                  title={pf.name}
                >
                  <FlagImage
                    flag={pf}
                    alt={pf.name}
                    className="w-full h-full object-contain"
                  />
                </div>
              ))}
            </div>
          );
        };

        const renderCompactGroupCard = (section: DisplayedSection) => {
          const badgeCount = section.totalCount === 0
            ? `${section.totalSubtreeCount}`
            : section.totalSubtreeCount > section.totalCount
              ? `${section.totalCount} · ${section.totalSubtreeCount}`
              : `${section.totalCount}`;

          return (
            <button
              key={section.key}
              type="button"
              onClick={() => toggleSectionExpanded(section.key, false)}
              aria-expanded={false}
              className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800/80 hover:border-indigo-300 dark:hover:border-indigo-600 hover:bg-zinc-50 dark:hover:bg-zinc-800 transition-all cursor-pointer text-left group/card"
            >
              <div className="flex items-center gap-1.5 min-w-0">
                <ChevronRight className="w-3.5 h-3.5 text-zinc-400 group-hover/card:text-indigo-500 flex-shrink-0" />
                <span className="text-[11px] font-bold uppercase tracking-wider text-zinc-700 dark:text-zinc-200 truncate">
                  {section.title}
                </span>
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-100 dark:bg-zinc-700 text-zinc-600 dark:text-zinc-300 font-bold flex-shrink-0">
                  {badgeCount}
                </span>
              </div>
              {renderPreviewThumbs(section.previewFlags)}
            </button>
          );
        };

        const renderSectionList = (list: DisplayedSection[], isNested: boolean): ReactNode => {
          // Walk in strict A–Z order and group consecutive small sections (<= 2 flags)
          // into runs. Run membership depends ONLY on size—never on isExpanded—so
          // clicking a small card expands it in-place (col-span-full) without jumping.
          type Run =
            | { kind: 'single'; item: DisplayedSection }
            | { kind: 'small-run'; items: DisplayedSection[] };

          const runs: Run[] = [];
          let currentSmall: DisplayedSection[] = [];

          const flushSmall = () => {
            if (currentSmall.length >= 3) {
              runs.push({ kind: 'small-run', items: currentSmall });
            } else {
              currentSmall.forEach((item) => runs.push({ kind: 'single', item }));
            }
            currentSmall = [];
          };

          list.forEach((item) => {
            if (item.totalSubtreeCount <= 2) {
              currentSmall.push(item);
            } else {
              flushSmall();
              runs.push({ kind: 'single', item });
            }
          });
          flushSmall();

          return (
            <div className={isNested ? 'space-y-2.5' : 'space-y-3.5'}>
              {runs.map((run) => {
                if (run.kind === 'single') {
                  return renderSectionNode(run.item, isNested);
                }
                const runKey = run.items.map((i) => i.key).join('||');
                return (
                  <div
                    key={runKey}
                    className={`grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 ${isNested ? 'pl-3 sm:pl-4 border-l-2 border-zinc-200 dark:border-zinc-700/70' : ''}`}
                  >
                    {run.items.map((item) =>
                      item.isExpanded ? (
                        <div key={item.key} className="col-span-full py-1">
                          {renderSectionNode(item, false)}
                        </div>
                      ) : (
                        renderCompactGroupCard(item)
                      )
                    )}
                  </div>
                );
              })}
            </div>
          );
        };

        const renderSectionNode = (section: DisplayedSection, isNested = false): ReactNode => {
          const badgeCount = section.totalCount === 0
            ? `${section.totalSubtreeCount}`
            : section.isTruncated
              ? `${section.shownCount} of ${section.totalCount}`
              : section.totalSubtreeCount > section.totalCount
                ? `${section.totalCount} · ${section.totalSubtreeCount} total`
                : `${section.totalCount}`;

          return (
            <section
              key={section.key}
              className={`space-y-3 ${isNested ? 'pl-3 sm:pl-4 border-l-2 border-zinc-200 dark:border-zinc-700/70' : ''}`}
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => toggleSectionExpanded(section.key, section.isExpanded)}
                  aria-expanded={section.isExpanded}
                  className="flex items-center gap-2 text-left group/header cursor-pointer py-1 pr-2 rounded-lg hover:bg-zinc-100 dark:hover:bg-zinc-800/70 transition-colors min-w-0"
                >
                  {section.isExpanded ? (
                    <ChevronDown className="w-4 h-4 text-zinc-400 group-hover/header:text-zinc-600 dark:group-hover/header:text-zinc-200 flex-shrink-0" />
                  ) : (
                    <ChevronRight className="w-4 h-4 text-zinc-400 group-hover/header:text-zinc-600 dark:group-hover/header:text-zinc-200 flex-shrink-0" />
                  )}
                  <span className="text-xs font-bold uppercase tracking-wider text-zinc-600 dark:text-zinc-300 group-hover/header:text-zinc-900 dark:group-hover/header:text-white truncate">
                    {section.title}
                  </span>
                  <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-zinc-200 dark:bg-zinc-700 text-zinc-700 dark:text-zinc-200 font-bold flex-shrink-0">
                    {badgeCount}
                  </span>
                  {!section.isExpanded && renderPreviewThumbs(section.previewFlags)}
                </button>

                <span className="flex-1 h-px bg-zinc-200 dark:bg-zinc-700" />

                {(section.isTruncated || (!section.isExpanded && section.totalCount > 0)) && (
                  <button
                    type="button"
                    onClick={() => showAllInSection(section.key)}
                    className="text-[11px] font-semibold px-2.5 py-1 rounded-lg text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-950/50 transition-colors cursor-pointer flex-shrink-0"
                  >
                    Show all {section.totalCount}
                  </button>
                )}
              </div>

              {section.isExpanded && (
                <div className="space-y-4">
                  {section.shownFlags.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
                      {section.shownFlags.map((flag) => renderFlagCard(flag))}
                    </div>
                  )}
                  {section.children.length > 0 && renderSectionList(section.children, true)}
                </div>
              )}
            </section>
          );
        };

        const allExpanded = allSectionKeys.length > 0 && allSectionKeys.every((k) => expandedSections.has(k));
        const noneExpanded = expandedSections.size === 0;

        return (
          <div className="pb-20">
            {displayedSections ? (
              <div className="space-y-4">
                {/* Grouped Mode Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-200/80 dark:border-zinc-700/70">
                  <span className="text-xs font-medium text-zinc-500 dark:text-zinc-400">
                    Showing <span className="font-bold text-zinc-700 dark:text-zinc-200">{totalShownCount}</span> of{' '}
                    <span className="font-bold text-zinc-700 dark:text-zinc-200">{filteredFlags.length}</span> flags ·{' '}
                    <span className="font-bold text-zinc-700 dark:text-zinc-200">{allSectionKeys.length}</span>{' '}
                    {allSectionKeys.length === 1 ? 'group' : 'groups'}
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={expandAllSections}
                      disabled={allExpanded}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors ${
                        allExpanded
                          ? 'border-zinc-200 dark:border-zinc-700/60 text-zinc-400 dark:text-zinc-500 cursor-not-allowed'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer'
                      }`}
                    >
                      Expand all
                    </button>
                    <button
                      type="button"
                      onClick={collapseAllSections}
                      disabled={noneExpanded}
                      className={`text-[11px] font-semibold px-2.5 py-1 rounded-lg border transition-colors ${
                        noneExpanded
                          ? 'border-zinc-200 dark:border-zinc-700/60 text-zinc-400 dark:text-zinc-500 cursor-not-allowed'
                          : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer'
                      }`}
                    >
                      Collapse all
                    </button>
                  </div>
                </div>

                {renderSectionList(displayedSections.sections, false)}
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-3.5 sm:gap-4">
                {visibleFlags.map((flag) => renderFlagCard(flag))}
              </div>
            )}

            {/* Load More Button */}
            {showLoadMore && (
              <div className="mt-8 flex justify-center pb-8">
                <button
                  onClick={handleLoadMore}
                  className="px-6 py-2.5 rounded-xl bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 border border-zinc-200 dark:border-zinc-700 font-semibold shadow-sm hover:bg-zinc-50 dark:hover:bg-zinc-700 transition-colors flex items-center gap-2 cursor-pointer active:scale-95"
                >
                  <Plus className="w-4 h-4" />
                  <span>{`See More (${totalShownCount} of ${filteredFlags.length} shown)`}</span>
                </button>
              </div>
            )}
          </div>
        );
      })() : (
        /* Empty State */
        <div className="bg-white dark:bg-zinc-800 rounded-3xl p-10 border border-zinc-200 dark:border-zinc-700 text-center flex flex-col items-center">
          <Globe2 className="w-12 h-12 text-zinc-300 dark:text-zinc-600 mb-3" />
          <h3 className="text-lg font-bold text-zinc-900 dark:text-white">No flags match your filters</h3>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 max-w-sm">
            Try adjusting your search keyword, continent, or category selections.
          </p>
          <button
            onClick={clearAllFilters}
            className="mt-4 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors"
          >
            Clear All Filters
          </button>
        </div>
      )}

      {/* Floating Compare Action Bar / Dock */}
      {(compareMode || compareFlags.length > 0) && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-40 w-[94%] max-w-2xl bg-zinc-900/95 backdrop-blur-xl border border-zinc-700/80 shadow-2xl rounded-2xl p-3 flex items-center justify-between gap-3 select-none text-white animate-in slide-in-from-bottom-6 duration-200">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
            {/* Slot 1 */}
            <div className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-zinc-800 border border-zinc-700 min-w-0 flex-1">
              <span className="w-5 h-5 rounded-full bg-indigo-600/40 text-indigo-400 text-[10px] font-bold flex items-center justify-center shrink-0">
                1
              </span>
              {compareFlags[0] ? (
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="w-6 h-4 bg-zinc-900 rounded overflow-hidden flex items-center justify-center shrink-0">
                    <FlagImage flag={compareFlags[0]} alt={compareFlags[0].name} className="max-w-full max-h-full object-contain" />
                  </div>
                  <span className="text-xs font-medium truncate text-zinc-200">{compareFlags[0].name}</span>
                  <button
                    onClick={() => toggleCompareFlag(compareFlags[0])}
                    className="p-1 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-700 ml-auto shrink-0"
                    title="Remove flag"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <span className="text-xs text-zinc-500 italic truncate">Select 1st flag</span>
              )}
            </div>

            {/* VS Divider */}
            <span className="text-[10px] font-bold text-zinc-500 uppercase shrink-0">VS</span>

            {/* Slot 2 */}
            <div className="flex items-center gap-2 p-1.5 pr-2.5 rounded-xl bg-zinc-800 border border-zinc-700 min-w-0 flex-1">
              <span className="w-5 h-5 rounded-full bg-indigo-600/40 text-indigo-400 text-[10px] font-bold flex items-center justify-center shrink-0">
                2
              </span>
              {compareFlags[1] ? (
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  <div className="w-6 h-4 bg-zinc-900 rounded overflow-hidden flex items-center justify-center shrink-0">
                    <FlagImage flag={compareFlags[1]} alt={compareFlags[1].name} className="max-w-full max-h-full object-contain" />
                  </div>
                  <span className="text-xs font-medium truncate text-zinc-200">{compareFlags[1].name}</span>
                  <button
                    onClick={() => toggleCompareFlag(compareFlags[1])}
                    className="p-1 text-zinc-400 hover:text-white rounded-md hover:bg-zinc-700 ml-auto shrink-0"
                    title="Remove flag"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ) : (
                <span className="text-xs text-zinc-500 italic truncate">Select 2nd flag</span>
              )}
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              id="open-compare-modal-btn"
              onClick={() => {
                if (compareFlags.length === 2) {
                  setIsCompareModalOpen(true);
                }
              }}
              disabled={compareFlags.length < 2}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shadow-md ${
                compareFlags.length === 2
                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white cursor-pointer active:scale-95'
                  : 'bg-zinc-800 text-zinc-500 border border-zinc-700 cursor-not-allowed opacity-60'
              }`}
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Compare {compareFlags.length === 2 ? 'Now' : `(${compareFlags.length}/2)`}</span>
            </button>

            {compareFlags.length > 0 && (
              <button
                onClick={() => setCompareFlags([])}
                className="p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-zinc-800 text-xs transition-colors"
                title="Clear selection"
              >
                Clear
              </button>
            )}

            <button
              onClick={() => {
                setCompareMode(false);
                setCompareFlags([]);
              }}
              className="p-2 text-zinc-400 hover:text-white rounded-xl hover:bg-zinc-800 transition-colors"
              title="Close compare dock"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Flag Focus Modal with Zoom & Pan */}
      {focusedFlag && (
        <FlagModal
          flag={focusedFlag}
          flagsList={filteredFlags}
          progress={progress}
          onClose={() => setFocusedFlag(null)}
          onSelectFlag={(f) => setFocusedFlag(f)}
          onCompare={handleStartCompareFromModal}
          onEdit={(flag) => {
            setFlagToEdit(flag);
            setEditorInitialTab('flag');
            setIsEditorOpen(true);
            setFocusedFlag(null);
          }}
        />
      )}

      {/* Flag Comparison Modal with Independent Zoom & Pan */}
      {isCompareModalOpen && compareFlags.length === 2 && (
        <FlagCompareModal
          flagA={compareFlags[0]}
          flagB={compareFlags[1]}
          progress={progress}
          onClose={() => setIsCompareModalOpen(false)}
          onUpdateFlags={(a, b) => setCompareFlags([a, b])}
        />
      )}

      {/* Unified Admin Editor Modal (flag + categories tabs) */}
      <AnimatePresence>
        {isEditorOpen && (
          <FlagEditorModal
            key={`${flagToEdit ? flagToEdit.id : 'new-flag'}-${editorInitialTab}`}
            flagToEdit={flagToEdit}
            initialTab={editorInitialTab}
            onClose={() => {
              setIsEditorOpen(false);
              setFlagToEdit(null);
            }}
          />
        )}
      </AnimatePresence>

      {/* Trash Bin Modal */}
      <TrashBinModal
        isOpen={isTrashOpen}
        onClose={() => setIsTrashOpen(false)}
      />

      {/* Import / Export & Backup Modal */}
      <ImportExportModal
        isOpen={isImportExportOpen}
        onClose={() => setIsImportExportOpen(false)}
      />

      {/* Subnational auto-classify Modal (admin) */}
      <SubnationalClassifyModal
        isOpen={isClassifyOpen}
        onClose={() => setIsClassifyOpen(false)}
      />
    </div>
  );
}
