import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  ListOrdered,
  Plus,
  Edit2,
  Trash2,
  X,
  Search,
  ChevronUp,
  ChevronDown,
  RotateCcw,
  Tag,
  Check,
  Palette,
  Move,
  GripVertical,
} from 'lucide-react';
import { useFlags } from '../contexts/FlagsContext';
import { useCollections } from '../hooks/useCollections';
import {
  useTierLists,
  TierList,
  TierRow,
  TIER_COLOR_PRESETS,
  DEFAULT_TIER_LABELS,
  DEFAULT_TIER_COLORS,
  generateId,
} from '../hooks/useTierLists';
import { Flag } from '../types';
import { FlagImage } from './FlagImage';
import { FlagModal } from './FlagModal';
import {
  CreateTierListModal,
  DeleteTierListModal,
  AddFlagsModal,
} from './TierListModals';

const UNRANKED_ZONE = '__unranked__';

function formatRelativeTime(timestamp: number): string {
  const diffSec = Math.floor((Date.now() - timestamp) / 1000);
  if (diffSec < 60) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(timestamp).toLocaleDateString();
}

export function TierListView() {
  const { flags: FLAGS } = useFlags();
  const { collections } = useCollections();
  const {
    tierLists,
    createTierList,
    updateTierListName,
    updateTierList,
    deleteTierList,
  } = useTierLists();

  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [listToDelete, setListToDelete] = useState<TierList | null>(null);
  const [isAddingFlags, setIsAddingFlags] = useState(false);

  // Rename state (works on both overview cards and editor header)
  const [editingListId, setEditingListId] = useState<string | null>(null);
  const [editListName, setEditListName] = useState('');

  // Inline tier label edit
  const [editingTierId, setEditingTierId] = useState<string | null>(null);
  const [editTierLabel, setEditTierLabel] = useState('');

  // Open color picker popover for a tier
  const [colorPickerTierId, setColorPickerTierId] = useState<string | null>(null);
  const colorPickerRef = useRef<HTMLDivElement>(null);

  // Search filters
  const [searchLists, setSearchLists] = useState('');
  const [searchPool, setSearchPool] = useState('');

  // Display options
  const [showLabels, setShowLabels] = useState(true);
  const [inspectFlagId, setInspectFlagId] = useState<string | null>(null);

  // Drag & Drop state
  const [draggedFlagId, setDraggedFlagId] = useState<string | null>(null);
  const [dragOverZone, setDragOverZone] = useState<string | null>(null);
  const [dragOverFlagId, setDragOverFlagId] = useState<string | null>(null);

  // Click-to-move selection fallback (great for touch / mobile)
  const [selectedMoveFlagId, setSelectedMoveFlagId] = useState<string | null>(null);

  // Mobile touch edit mode + hold-to-drag vs hold-to-select
  const [isTouchEditMode, setIsTouchEditMode] = useState(false);
  const [touchActionFlagId, setTouchActionFlagId] = useState<string | null>(null);
  const [closingPopoverFlagId, setClosingPopoverFlagId] = useState<string | null>(null);
  const [touchHoldingFlagId, setTouchHoldingFlagId] = useState<string | null>(null);
  const [touchDragState, setTouchDragState] = useState<{ flagId: string; x: number; y: number } | null>(null);
  const longPressTimerRef = useRef<number | null>(null);
  const popoverCloseTimerRef = useRef<number | null>(null);
  const touchGestureRef = useRef<{
    flagId: string;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    holdReady: boolean;
    dragging: boolean;
  } | null>(null);
  const longPressFiredRef = useRef(false);

  const clearLongPressTimer = () => {
    if (longPressTimerRef.current !== null) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const closeTouchPopover = (immediate = false) => {
    if (popoverCloseTimerRef.current !== null) {
      window.clearTimeout(popoverCloseTimerRef.current);
      popoverCloseTimerRef.current = null;
    }
    if (immediate || !touchActionFlagId) {
      setTouchActionFlagId(null);
      setClosingPopoverFlagId(null);
      return;
    }
    const closingId = touchActionFlagId;
    setClosingPopoverFlagId(closingId);
    popoverCloseTimerRef.current = window.setTimeout(() => {
      setTouchActionFlagId((prev) => (prev === closingId ? null : prev));
      setClosingPopoverFlagId((prev) => (prev === closingId ? null : prev));
      popoverCloseTimerRef.current = null;
    }, 250);
  };

  const findDropZoneAt = (clientX: number, clientY: number): string | null => {
    const els = document.elementsFromPoint(clientX, clientY);
    for (const el of els) {
      const zone = (el as HTMLElement).getAttribute?.('data-tier-drop-zone');
      if (zone) return zone;
    }
    return null;
  };

  const flagById = useMemo(() => {
    const map = new Map<string, Flag>();
    for (const f of FLAGS) map.set(f.id, f);
    return map;
  }, [FLAGS]);

  const activeList = useMemo(
    () => tierLists.find((l) => l.id === activeListId) ?? null,
    [tierLists, activeListId]
  );

  const filteredLists = useMemo(() => {
    if (!searchLists.trim()) return tierLists;
    const term = searchLists.toLowerCase().trim();
    return tierLists.filter((l) => l.name.toLowerCase().includes(term));
  }, [tierLists, searchLists]);

  useEffect(() => {
    if (!colorPickerTierId) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (colorPickerRef.current && !colorPickerRef.current.contains(e.target as Node)) {
        setColorPickerTierId(null);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [colorPickerTierId]);

  // Clear selection/drag states when switching active list
  useEffect(() => {
    setSelectedMoveFlagId(null);
    setIsTouchEditMode(false);
    setTouchActionFlagId(null);
    setClosingPopoverFlagId(null);
    setTouchHoldingFlagId(null);
    setTouchDragState(null);
    touchGestureRef.current = null;
    clearLongPressTimer();
    setDraggedFlagId(null);
    setDragOverZone(null);
    setDragOverFlagId(null);
    setEditingTierId(null);
    setColorPickerTierId(null);
    setSearchPool('');
  }, [activeListId]);

  // Deactivate mobile edit mode when tapping anything that isn't a flag or action popover
  useEffect(() => {
    if (!isTouchEditMode || selectedMoveFlagId) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-tier-flag-tile]') || target.closest('[data-tier-flag-actions]')) {
        return;
      }
      setIsTouchEditMode(false);
      closeTouchPopover();
    };
    document.addEventListener('click', handleOutsideClick);
    return () => document.removeEventListener('click', handleOutsideClick);
  }, [isTouchEditMode, selectedMoveFlagId, touchActionFlagId]);

  // Non-passive touchmove/touchend listeners so dragging a flag prevents page scroll smoothly
  useEffect(() => {
    if (!touchHoldingFlagId && !touchDragState) return;

    const handleWindowTouchMove = (e: TouchEvent) => {
      const g = touchGestureRef.current;
      const touch = e.touches[0];
      if (!g || !touch) return;
      if (!g.holdReady) return;

      e.preventDefault();
      g.lastX = touch.clientX;
      g.lastY = touch.clientY;
      const dx = Math.abs(touch.clientX - g.startX);
      const dy = Math.abs(touch.clientY - g.startY);

      if (!g.dragging && (dx > 10 || dy > 10)) {
        g.dragging = true;
        setTouchActionFlagId(null);
        setClosingPopoverFlagId(null);
        setSelectedMoveFlagId(null);
      }

      if (g.dragging) {
        setTouchDragState({ flagId: g.flagId, x: touch.clientX, y: touch.clientY });
        setDragOverZone(findDropZoneAt(touch.clientX, touch.clientY));
      }
    };

    const handleWindowTouchEnd = () => {
      const g = touchGestureRef.current;
      clearLongPressTimer();
      touchGestureRef.current = null;
      setTouchHoldingFlagId(null);

      if (!g) return;

      if (g.dragging) {
        const dropZone = findDropZoneAt(g.lastX, g.lastY);
        if (dropZone) {
          moveFlag(g.flagId, dropZone, null);
        }
        setTouchDragState(null);
        setDragOverZone(null);
        longPressFiredRef.current = true;
      } else if (g.holdReady) {
        // Released after holding without dragging -> enter select mode & pop out buttons
        longPressFiredRef.current = true;
        setIsTouchEditMode(true);
        setSelectedMoveFlagId(null);
        setClosingPopoverFlagId(null);
        setTouchActionFlagId(g.flagId);
      }
    };

    window.addEventListener('touchmove', handleWindowTouchMove, { passive: false });
    window.addEventListener('touchend', handleWindowTouchEnd);
    window.addEventListener('touchcancel', handleWindowTouchEnd);
    return () => {
      window.removeEventListener('touchmove', handleWindowTouchMove);
      window.removeEventListener('touchend', handleWindowTouchEnd);
      window.removeEventListener('touchcancel', handleWindowTouchEnd);
    };
  }, [touchHoldingFlagId, touchDragState]);

  useEffect(() => {
    return () => {
      clearLongPressTimer();
      if (popoverCloseTimerRef.current !== null) {
        window.clearTimeout(popoverCloseTimerRef.current);
      }
    };
  }, []);

  const existingFlagIds = useMemo(() => {
    if (!activeList) return new Set<string>();
    const set = new Set<string>(activeList.unrankedFlagIds);
    for (const t of activeList.tiers) {
      for (const fid of t.flagIds) set.add(fid);
    }
    return set;
  }, [activeList]);

  const filteredUnrankedFlags = useMemo(() => {
    if (!activeList) return [];
    const term = searchPool.toLowerCase().trim();
    const flags = activeList.unrankedFlagIds
      .map((id) => flagById.get(id))
      .filter(Boolean) as Flag[];
    if (!term) return flags;
    return flags.filter(
      (f) =>
        f.name.toLowerCase().includes(term) ||
        f.code.toLowerCase().includes(term) ||
        (f.country && f.country.toLowerCase().includes(term)) ||
        (f.continent && f.continent.toLowerCase().includes(term)) ||
        (f.aliases && f.aliases.some((a) => a && a.toLowerCase().includes(term)))
    );
  }, [activeList, flagById, searchPool]);

  /* ---------------------------- List CRUD ---------------------------- */

  const handleCreateList = (name: string, tiers: TierRow[], initialFlagIds: string[]) => {
    const created = createTierList(name, tiers, initialFlagIds);
    setActiveListId(created.id);
  };

  const handleStartRenameList = (list: TierList) => {
    setEditingListId(list.id);
    setEditListName(list.name);
  };

  const handleSaveRenameList = () => {
    if (editingListId && editListName.trim()) {
      updateTierListName(editingListId, editListName.trim());
    }
    setEditingListId(null);
  };

  const handleConfirmDeleteList = () => {
    if (listToDelete) {
      deleteTierList(listToDelete.id);
      if (activeListId === listToDelete.id) {
        setActiveListId(null);
      }
      setListToDelete(null);
    }
  };

  /* --------------------------- Flag Movement -------------------------- */

  const moveFlag = (flagId: string, targetZone: string, beforeFlagId?: string | null) => {
    if (!activeList) return;
    updateTierList(activeList.id, (list) => {
      // Remove from everywhere first
      const unranked = list.unrankedFlagIds.filter((id) => id !== flagId);
      const tiers = list.tiers.map((t) => ({
        ...t,
        flagIds: t.flagIds.filter((id) => id !== flagId),
      }));

      if (targetZone === UNRANKED_ZONE) {
        if (beforeFlagId && unranked.includes(beforeFlagId)) {
          const idx = unranked.indexOf(beforeFlagId);
          unranked.splice(idx, 0, flagId);
        } else {
          unranked.push(flagId);
        }
      } else {
        const tier = tiers.find((t) => t.id === targetZone);
        if (tier) {
          if (beforeFlagId && tier.flagIds.includes(beforeFlagId)) {
            const idx = tier.flagIds.indexOf(beforeFlagId);
            tier.flagIds.splice(idx, 0, flagId);
          } else {
            tier.flagIds.push(flagId);
          }
        } else {
          unranked.push(flagId);
        }
      }

      return { ...list, tiers, unrankedFlagIds: unranked };
    });
  };

  const removeFlagFromList = (flagId: string) => {
    if (!activeList) return;
    updateTierList(activeList.id, (list) => ({
      ...list,
      tiers: list.tiers.map((t) => ({
        ...t,
        flagIds: t.flagIds.filter((id) => id !== flagId),
      })),
      unrankedFlagIds: list.unrankedFlagIds.filter((id) => id !== flagId),
    }));
    if (selectedMoveFlagId === flagId) setSelectedMoveFlagId(null);
    if (touchActionFlagId === flagId) setTouchActionFlagId(null);
  };

  const handleAddFlags = (flagIds: string[]) => {
    if (!activeList || flagIds.length === 0) return;
    updateTierList(activeList.id, (list) => {
      const existing = new Set<string>(list.unrankedFlagIds);
      for (const t of list.tiers) {
        for (const id of t.flagIds) existing.add(id);
      }
      const toAdd = flagIds.filter((id) => !existing.has(id));
      if (toAdd.length === 0) return list;
      return {
        ...list,
        unrankedFlagIds: [...list.unrankedFlagIds, ...toAdd],
      };
    });
  };

  const handleResetToUnranked = () => {
    if (!activeList) return;
    const allRanked = activeList.tiers.flatMap((t) => t.flagIds);
    if (allRanked.length === 0) return;
    updateTierList(activeList.id, (list) => ({
      ...list,
      tiers: list.tiers.map((t) => ({ ...t, flagIds: [] })),
      unrankedFlagIds: [...list.unrankedFlagIds, ...list.tiers.flatMap((t) => t.flagIds)],
    }));
    setSelectedMoveFlagId(null);
    setIsTouchEditMode(false);
    setTouchActionFlagId(null);
  };

  /* --------------------------- Tier Controls -------------------------- */

  const handleAddTier = () => {
    if (!activeList || activeList.tiers.length >= 12) return;
    updateTierList(activeList.id, (list) => {
      const idx = list.tiers.length;
      const newTier: TierRow = {
        id: generateId(),
        label: DEFAULT_TIER_LABELS[idx] ?? `Tier ${idx + 1}`,
        color: DEFAULT_TIER_COLORS[idx % DEFAULT_TIER_COLORS.length],
        flagIds: [],
      };
      return { ...list, tiers: [...list.tiers, newTier] };
    });
  };

  const handleStartEditTier = (tier: TierRow) => {
    setEditingTierId(tier.id);
    setEditTierLabel(tier.label);
  };

  const handleSaveTierLabel = () => {
    if (!activeList || !editingTierId) {
      setEditingTierId(null);
      return;
    }
    const trimmed = editTierLabel.trim();
    updateTierList(activeList.id, (list) => ({
      ...list,
      tiers: list.tiers.map((t) =>
        t.id === editingTierId ? { ...t, label: trimmed || t.label } : t
      ),
    }));
    setEditingTierId(null);
  };

  const handleSetTierColor = (tierId: string, color: string) => {
    if (!activeList) return;
    updateTierList(activeList.id, (list) => ({
      ...list,
      tiers: list.tiers.map((t) => (t.id === tierId ? { ...t, color } : t)),
    }));
    setColorPickerTierId(null);
  };

  const handleMoveTier = (tierId: string, direction: -1 | 1) => {
    if (!activeList) return;
    updateTierList(activeList.id, (list) => {
      const idx = list.tiers.findIndex((t) => t.id === tierId);
      const targetIdx = idx + direction;
      if (idx === -1 || targetIdx < 0 || targetIdx >= list.tiers.length) return list;
      const nextTiers = [...list.tiers];
      const [moved] = nextTiers.splice(idx, 1);
      nextTiers.splice(targetIdx, 0, moved);
      return { ...list, tiers: nextTiers };
    });
  };

  const handleDeleteTier = (tierId: string) => {
    if (!activeList || activeList.tiers.length <= 1) return;
    updateTierList(activeList.id, (list) => {
      const target = list.tiers.find((t) => t.id === tierId);
      if (!target) return list;
      return {
        ...list,
        tiers: list.tiers.filter((t) => t.id !== tierId),
        unrankedFlagIds: [...list.unrankedFlagIds, ...target.flagIds],
      };
    });
  };

  /* --------------------------- Drag Handlers -------------------------- */

  const handleDragStart = (e: React.DragEvent, flagId: string) => {
    setDraggedFlagId(flagId);
    setSelectedMoveFlagId(null);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', flagId);
  };

  const handleDragEnd = () => {
    setDraggedFlagId(null);
    setDragOverZone(null);
    setDragOverFlagId(null);
  };

  const handleZoneDragOver = (e: React.DragEvent, zoneId: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverZone !== zoneId) {
      setDragOverZone(zoneId);
    }
  };

  const handleZoneDrop = (e: React.DragEvent, zoneId: string) => {
    e.preventDefault();
    const flagId = draggedFlagId || e.dataTransfer.getData('text/plain');
    if (flagId) {
      moveFlag(flagId, zoneId, null);
    }
    handleDragEnd();
  };

  const handleFlagDragOver = (e: React.DragEvent, zoneId: string, targetFlagId: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    setDragOverZone(zoneId);
    if (dragOverFlagId !== targetFlagId) {
      setDragOverFlagId(targetFlagId);
    }
  };

  const handleFlagDrop = (e: React.DragEvent, zoneId: string, targetFlagId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const flagId = draggedFlagId || e.dataTransfer.getData('text/plain');
    if (flagId && flagId !== targetFlagId) {
      moveFlag(flagId, zoneId, targetFlagId);
    }
    handleDragEnd();
  };

  const handleZoneClickForSelected = (zoneId: string) => {
    if (!selectedMoveFlagId) return;
    moveFlag(selectedMoveFlagId, zoneId, null);
    setSelectedMoveFlagId(null);
    setTouchActionFlagId(null);
    setIsTouchEditMode(false);
  };

  /* --------------------------- Render Tile ---------------------------- */

  const renderFlagTile = (flag: Flag, zoneId: string) => {
    const isDragging = draggedFlagId === flag.id || touchDragState?.flagId === flag.id;
    const isHolding = touchHoldingFlagId === flag.id && !touchDragState;
    const isDropTarget = dragOverFlagId === flag.id && draggedFlagId !== flag.id;
    const isSelected = selectedMoveFlagId === flag.id;
    const isTouchPopoverOpen =
      (touchActionFlagId === flag.id || closingPopoverFlagId === flag.id) &&
      !selectedMoveFlagId &&
      !touchDragState;
    const isPopoverClosing = closingPopoverFlagId === flag.id;
    const shouldWiggle =
      isTouchEditMode && !selectedMoveFlagId && !isTouchPopoverOpen && !isHolding && !isDragging;
    const wiggleDelayMs = (flag.id.charCodeAt(0) % 5) * 45;

    return (
      <div
        key={flag.id}
        data-tier-flag-tile="true"
        draggable
        onDragStart={(e) => handleDragStart(e, flag.id)}
        onDragEnd={handleDragEnd}
        onDragOver={(e) => handleFlagDragOver(e, zoneId, flag.id)}
        onDrop={(e) => handleFlagDrop(e, zoneId, flag.id)}
        onTouchStart={(e) => {
          const touch = e.touches[0];
          if (!touch) return;
          longPressFiredRef.current = false;
          touchGestureRef.current = {
            flagId: flag.id,
            startX: touch.clientX,
            startY: touch.clientY,
            lastX: touch.clientX,
            lastY: touch.clientY,
            holdReady: false,
            dragging: false,
          };
          clearLongPressTimer();
          longPressTimerRef.current = window.setTimeout(() => {
            if (!touchGestureRef.current || touchGestureRef.current.flagId !== flag.id) return;
            touchGestureRef.current.holdReady = true;
            setTouchHoldingFlagId(flag.id);
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(15);
            }
          }, 320);
        }}
        onTouchMove={(e) => {
          const g = touchGestureRef.current;
          const touch = e.touches[0];
          if (!g || !touch || g.holdReady) return;
          // Moved before hold threshold -> user is scrolling, cancel hold
          const dx = Math.abs(touch.clientX - g.startX);
          const dy = Math.abs(touch.clientY - g.startY);
          if (dx > 10 || dy > 10) {
            clearLongPressTimer();
            touchGestureRef.current = null;
          }
        }}
        onTouchEnd={() => {
          const g = touchGestureRef.current;
          if (!g || (!g.holdReady && !g.dragging)) {
            clearLongPressTimer();
            touchGestureRef.current = null;
          }
        }}
        onTouchCancel={() => {
          const g = touchGestureRef.current;
          if (!g || (!g.holdReady && !g.dragging)) {
            clearLongPressTimer();
            touchGestureRef.current = null;
          }
        }}
        onContextMenu={(e) => {
          if (isTouchEditMode || touchHoldingFlagId || touchDragState || longPressFiredRef.current) {
            e.preventDefault();
          }
        }}
        onClick={(e) => {
          e.stopPropagation();
          if (longPressFiredRef.current) {
            longPressFiredRef.current = false;
            return;
          }
          if (isTouchEditMode && !selectedMoveFlagId) {
            if (touchActionFlagId === flag.id && !closingPopoverFlagId) {
              closeTouchPopover();
            } else {
              if (popoverCloseTimerRef.current !== null) {
                window.clearTimeout(popoverCloseTimerRef.current);
                popoverCloseTimerRef.current = null;
              }
              setClosingPopoverFlagId(null);
              setTouchActionFlagId(flag.id);
            }
            return;
          }
          setInspectFlagId(flag.id);
        }}
        title={flag.name}
        style={shouldWiggle ? { animationDelay: `-${wiggleDelayMs}ms` } : undefined}
        className={`group relative select-none cursor-pointer active:cursor-grabbing rounded-xl bg-white dark:bg-zinc-800 border transition-all flex flex-col overflow-visible ${
          shouldWiggle ? 'animate-flag-wiggle' : ''
        } ${
          showLabels ? 'w-[88px] sm:w-[100px]' : 'w-[80px] sm:w-[92px]'
        } ${
          isDragging
            ? 'opacity-30 scale-95 border-indigo-400'
            : isHolding
            ? 'scale-105 shadow-xl border-indigo-500 ring-2 ring-indigo-500/70 z-40'
            : isTouchPopoverOpen && !isPopoverClosing
            ? 'border-indigo-500 ring-2 ring-indigo-500/60 shadow-lg -translate-y-0.5 z-40'
            : isSelected
            ? 'border-indigo-500 ring-2 ring-indigo-500/60 shadow-lg -translate-y-0.5 z-30'
            : isDropTarget
            ? 'border-l-4 border-l-indigo-500 border-zinc-200 dark:border-zinc-700 scale-[1.03]'
            : isTouchEditMode
            ? 'border-zinc-300 dark:border-zinc-600'
            : 'border-zinc-200 dark:border-zinc-700/70 hover:border-indigo-400/70 hover:shadow-md'
        }`}
      >
        <div className="relative z-10 rounded-xl overflow-hidden flex flex-col w-full bg-white dark:bg-zinc-800">
          <div className="aspect-[3/2] bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center p-1">
            <FlagImage
              flag={flag}
              draggable={false}
              className="w-full h-full object-contain pointer-events-none"
            />
          </div>

          {showLabels && (
            <div className="px-1.5 py-1 border-t border-zinc-100 dark:border-zinc-700/60 bg-white dark:bg-zinc-800">
              <p className="text-[10px] font-semibold text-zinc-800 dark:text-zinc-100 truncate text-center leading-tight">
                {flag.name}
              </p>
            </div>
          )}
        </div>

        {/* Mobile pop-out floating action buttons (invisible container, dead-center above flag) */}
        {isTouchPopoverOpen && (
          <div
            data-tier-flag-actions="true"
            className="sm:hidden absolute left-0 right-0 -top-12 z-50 flex items-center justify-center gap-2 pointer-events-none"
          >
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                closeTouchPopover(true);
                setSelectedMoveFlagId(flag.id);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              className={`pointer-events-auto w-10 h-10 flex items-center justify-center rounded-full bg-indigo-600 text-white active:bg-indigo-700 shadow-lg border border-indigo-400/40 cursor-pointer ${
                isPopoverClosing ? 'animate-flag-btn-move-out' : 'animate-flag-btn-move'
              }`}
              aria-label={`Move ${flag.name} to a tier`}
            >
              <Move className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                closeTouchPopover(true);
                removeFlagFromList(flag.id);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              onTouchStart={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
              className={`pointer-events-auto w-10 h-10 flex items-center justify-center rounded-full bg-rose-500 text-white active:bg-rose-600 shadow-lg border border-rose-300/40 cursor-pointer ${
                isPopoverClosing ? 'animate-flag-btn-delete-out' : 'animate-flag-btn-delete'
              }`}
              aria-label={`Remove ${flag.name}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Quick hover actions (desktop) */}
        <div
          className={`hidden sm:flex absolute top-0.5 right-0.5 items-center gap-0.5 transition-opacity ${
            isSelected
              ? 'opacity-100'
              : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
          }`}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setSelectedMoveFlagId((prev) => (prev === flag.id ? null : flag.id));
            }}
            className={`p-1 rounded-md shadow-xs cursor-pointer transition-colors ${
              isSelected
                ? 'bg-indigo-600 text-white hover:bg-indigo-700'
                : 'bg-white/90 dark:bg-zinc-900/90 text-zinc-500 hover:text-indigo-600 dark:hover:text-indigo-400'
            }`}
            title={isSelected ? 'Cancel move' : 'Move to tier'}
            aria-label={isSelected ? `Cancel moving ${flag.name}` : `Move ${flag.name} to a tier`}
          >
            <Move className="w-3 h-3" />
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              removeFlagFromList(flag.id);
            }}
            className="p-1 rounded-md bg-white/90 dark:bg-zinc-900/90 text-zinc-500 hover:text-rose-600 dark:hover:text-rose-400 shadow-xs cursor-pointer"
            title="Remove from tier list"
            aria-label={`Remove ${flag.name}`}
          >
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>
    );
  };

  /* ==================================================================== */
  /*                              EDITOR VIEW                             */
  /* ==================================================================== */

  if (activeList) {
    const totalRanked = activeList.tiers.reduce((sum, t) => sum + t.flagIds.length, 0);
    const totalFlags = totalRanked + activeList.unrankedFlagIds.length;
    const allFlagsInList = Array.from(existingFlagIds)
      .map((id) => flagById.get(id))
      .filter(Boolean) as Flag[];

    return (
      <div className="w-full max-w-7xl mx-auto py-5 px-4 flex flex-col gap-5 pb-12">
        {/* Top bar */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col gap-1.5 min-w-0">
            <button
              onClick={() => setActiveListId(null)}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline self-start flex items-center gap-1 cursor-pointer"
            >
              &larr; Back to Tier Lists
            </button>

            <div className="flex flex-wrap items-center gap-2">
              {editingListId === activeList.id ? (
                <input
                  type="text"
                  value={editListName}
                  onChange={(e) => setEditListName(e.target.value)}
                  onBlur={handleSaveRenameList}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveRenameList();
                    if (e.key === 'Escape') setEditingListId(null);
                  }}
                  autoFocus
                  className="text-xl sm:text-2xl font-bold bg-white dark:bg-zinc-900 border border-indigo-300 dark:border-indigo-500/60 rounded-xl px-2.5 py-1 text-zinc-900 dark:text-zinc-100 outline-none ring-2 ring-indigo-500/20"
                />
              ) : (
                <>
                  <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight flex items-center gap-2.5 truncate">
                    <ListOrdered className="w-7 h-7 text-indigo-500 shrink-0" />
                    <span className="truncate">{activeList.name}</span>
                  </h2>
                  <button
                    onClick={() => handleStartRenameList(activeList)}
                    className="p-1.5 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-zinc-100 dark:hover:bg-zinc-800 rounded-lg transition-colors cursor-pointer"
                    title="Rename tier list"
                    aria-label="Rename tier list"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() => setListToDelete(activeList)}
                    className="p-1.5 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                    title="Delete tier list"
                    aria-label="Delete tier list"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-zinc-500 dark:text-zinc-400">
              <span>
                {totalRanked} / {totalFlags} flags ranked
              </span>
              <span>•</span>
              <span>{activeList.tiers.length} tiers</span>
              <span>•</span>
              <span className="inline-flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-medium">
                <Check className="w-3.5 h-3.5" />
                Saved locally
              </span>
            </div>
          </div>

          {/* Toolbar actions */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowLabels((v) => !v)}
              className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                showLabels
                  ? 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800 text-indigo-700 dark:text-indigo-300'
                  : 'bg-white dark:bg-zinc-800 border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700'
              }`}
              title="Toggle flag names on tiles"
            >
              <Tag className="w-3.5 h-3.5" />
              <span>{showLabels ? 'Labels On' : 'Labels Off'}</span>
            </button>

            <button
              type="button"
              onClick={handleResetToUnranked}
              disabled={totalRanked === 0}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-600 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-700 disabled:opacity-40 transition-colors cursor-pointer"
              title="Move all ranked flags back to unranked"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              onClick={handleAddTier}
              disabled={activeList.tiers.length >= 12}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-700 disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Tier</span>
            </button>

            <button
              type="button"
              onClick={() => setIsAddingFlags(true)}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-xs hover:shadow transition-all active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Flags</span>
            </button>
          </div>
        </div>

        {/* Click-to-move hint banner when a flag is selected */}
        {selectedMoveFlagId && (
          <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 text-xs sm:text-sm text-indigo-800 dark:text-indigo-200">
            <div className="flex items-center gap-2 min-w-0">
              <GripVertical className="w-4 h-4 shrink-0 text-indigo-500" />
              <span className="truncate">
                Selected <strong>{flagById.get(selectedMoveFlagId)?.name}</strong> — click any tier
                row or the unranked pool to move it there.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMoveFlagId(null)}
              className="text-xs font-bold text-indigo-600 dark:text-indigo-300 hover:underline shrink-0 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        )}

        {/* Mobile edit mode hint banner */}
        {isTouchEditMode && !selectedMoveFlagId && (
          <div className="sm:hidden flex items-center justify-between gap-3 px-4 py-2 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-xs text-zinc-600 dark:text-zinc-300">
            <span>Edit mode — tap any flag for move/remove, or tap outside to finish.</span>
            <button
              type="button"
              onClick={() => {
                setIsTouchEditMode(false);
                setTouchActionFlagId(null);
              }}
              className="font-bold text-indigo-600 dark:text-indigo-400 shrink-0"
            >
              Done
            </button>
          </div>
        )}

        {/* Tier Board */}
        <div className="rounded-2xl overflow-visible border border-zinc-200 dark:border-zinc-700/80 shadow-sm bg-zinc-200/70 dark:bg-zinc-700/60 flex flex-col gap-[1px]">
          {activeList.tiers.map((tier, tierIdx) => {
            const isOver = dragOverZone === tier.id;
            const tierFlags = tier.flagIds
              .map((id) => flagById.get(id))
              .filter(Boolean) as Flag[];

            return (
              <div
                key={tier.id}
                data-tier-drop-zone={tier.id}
                onDragOver={(e) => handleZoneDragOver(e, tier.id)}
                onDrop={(e) => handleZoneDrop(e, tier.id)}
                onClick={() => handleZoneClickForSelected(tier.id)}
                className={`relative flex flex-col sm:flex-row min-h-[88px] transition-colors ${
                  selectedMoveFlagId ? 'cursor-pointer' : ''
                } ${colorPickerTierId === tier.id ? 'z-30' : ''}`}
              >
                {/* Tier Label Column */}
                <div
                  className={`group/label relative sm:w-32 md:w-36 shrink-0 flex sm:flex-col items-center justify-between sm:justify-center px-3 py-2 sm:py-3 text-white font-extrabold select-none ${
                    tierIdx === 0 ? 'rounded-t-[15px] sm:rounded-tr-none' : ''
                  } ${
                    tierIdx === activeList.tiers.length - 1 ? 'sm:rounded-bl-[15px]' : ''
                  } ${colorPickerTierId === tier.id ? 'z-30' : ''}`}
                  style={{ backgroundColor: tier.color }}
                >
                  {editingTierId === tier.id ? (
                    <input
                      type="text"
                      value={editTierLabel}
                      onChange={(e) => setEditTierLabel(e.target.value)}
                      onBlur={handleSaveTierLabel}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveTierLabel();
                        if (e.key === 'Escape') setEditingTierId(null);
                      }}
                      onClick={(e) => e.stopPropagation()}
                      autoFocus
                      maxLength={24}
                      className="w-full text-center bg-black/25 text-white placeholder-white/60 rounded-lg px-2 py-1 text-sm sm:text-base font-bold outline-none ring-2 ring-white/60"
                    />
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleStartEditTier(tier);
                      }}
                      className="text-base sm:text-xl font-black tracking-tight break-words max-w-full text-center px-1 rounded-lg hover:bg-black/15 transition-colors cursor-text drop-shadow-xs"
                      title="Click to rename tier"
                    >
                      {tier.label}
                    </button>
                  )}

                  {/* Tier row controls */}
                  <div
                    className={`flex items-center gap-0.5 sm:mt-1.5 transition-opacity ${
                      colorPickerTierId === tier.id
                        ? 'opacity-100'
                        : 'sm:opacity-0 sm:group-hover/label:opacity-100 sm:focus-within:opacity-100'
                    }`}
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() =>
                          setColorPickerTierId((prev) => (prev === tier.id ? null : tier.id))
                        }
                        className="p-1 rounded-md bg-black/15 hover:bg-black/30 text-white transition-colors cursor-pointer"
                        title="Change tier color"
                        aria-label="Change tier color"
                      >
                        <Palette className="w-3 h-3" />
                      </button>

                      {colorPickerTierId === tier.id && (
                        <div
                          ref={colorPickerRef}
                          className="absolute right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 top-full mt-1.5 p-2 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 shadow-2xl z-50 grid grid-cols-4 gap-1.5 w-[132px]"
                        >
                          {TIER_COLOR_PRESETS.map((preset) => (
                            <button
                              key={preset.value}
                              type="button"
                              onClick={() => handleSetTierColor(tier.id, preset.value)}
                              className={`w-6 h-6 rounded-md border cursor-pointer transition-transform hover:scale-110 ${
                                tier.color === preset.value
                                  ? 'ring-2 ring-indigo-500 ring-offset-1 dark:ring-offset-zinc-900 border-white'
                                  : 'border-black/10'
                              }`}
                              style={{ backgroundColor: preset.value }}
                              title={preset.name}
                              aria-label={preset.name}
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleMoveTier(tier.id, -1)}
                      disabled={tierIdx === 0}
                      className="p-1 rounded-md bg-black/15 hover:bg-black/30 disabled:opacity-35 text-white transition-colors cursor-pointer"
                      title="Move tier up"
                      aria-label="Move tier up"
                    >
                      <ChevronUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveTier(tier.id, 1)}
                      disabled={tierIdx === activeList.tiers.length - 1}
                      className="p-1 rounded-md bg-black/15 hover:bg-black/30 disabled:opacity-35 text-white transition-colors cursor-pointer"
                      title="Move tier down"
                      aria-label="Move tier down"
                    >
                      <ChevronDown className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTier(tier.id)}
                      disabled={activeList.tiers.length <= 1}
                      className="p-1 rounded-md bg-black/15 hover:bg-rose-600 disabled:opacity-35 text-white transition-colors cursor-pointer"
                      title="Delete tier (moves flags to unranked)"
                      aria-label="Delete tier"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                {/* Tier Drop Zone */}
                <div
                  className={`flex-1 p-2.5 flex flex-wrap items-center content-start gap-2 transition-colors ${
                    tierIdx === 0 ? 'sm:rounded-tr-[15px]' : ''
                  } ${
                    tierIdx === activeList.tiers.length - 1 ? 'rounded-b-[15px] sm:rounded-bl-none' : ''
                  } ${
                    isOver
                      ? 'bg-indigo-50/90 dark:bg-indigo-950/50 ring-2 ring-inset ring-indigo-500/60'
                      : 'bg-white dark:bg-zinc-900/95'
                  }`}
                >
                  {tierFlags.length === 0 ? (
                    <span className="text-xs text-zinc-300 dark:text-zinc-600 font-medium px-2 py-1 select-none pointer-events-none">
                      {selectedMoveFlagId ? 'Click here to move flag' : 'Drop flags here'}
                    </span>
                  ) : (
                    tierFlags.map((flag) => renderFlagTile(flag, tier.id))
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Unranked Pool */}
        <section
          data-tier-drop-zone={UNRANKED_ZONE}
          onDragOver={(e) => handleZoneDragOver(e, UNRANKED_ZONE)}
          onDrop={(e) => handleZoneDrop(e, UNRANKED_ZONE)}
          onClick={() => handleZoneClickForSelected(UNRANKED_ZONE)}
          className={`rounded-2xl border-2 border-dashed transition-colors p-4 ${
            dragOverZone === UNRANKED_ZONE
              ? 'border-indigo-500 bg-indigo-50/50 dark:bg-indigo-950/30'
              : 'border-zinc-300 dark:border-zinc-700 bg-zinc-50/80 dark:bg-zinc-900/50'
          } ${selectedMoveFlagId ? 'cursor-pointer' : ''}`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-3">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-zinc-800 dark:text-zinc-100">
                Unranked Flags ({activeList.unrankedFlagIds.length})
              </h3>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Drag flags into any tier above, or click a flag then click a tier.
              </p>
            </div>

            <div className="flex items-center gap-2">
              {activeList.unrankedFlagIds.length > 0 && (
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-zinc-400" />
                  <input
                    type="text"
                    value={searchPool}
                    onChange={(e) => setSearchPool(e.target.value)}
                    onClick={(e) => e.stopPropagation()}
                    placeholder="Filter pool..."
                    className="pl-8 pr-7 py-1.5 w-44 sm:w-52 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-xs text-zinc-900 dark:text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                  />
                  {searchPool && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSearchPool('');
                      }}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-600 cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setIsAddingFlags(true);
                }}
                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-white dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Flags</span>
              </button>
            </div>
          </div>

          {activeList.unrankedFlagIds.length === 0 ? (
            <div className="py-10 text-center flex flex-col items-center justify-center">
              <p className="text-zinc-500 dark:text-zinc-400 text-sm sm:text-base font-medium">
                {totalFlags === 0
                  ? 'No flags in this tier list yet.'
                  : 'All flags have been ranked!'}
              </p>
              {totalFlags === 0 && (
                <p className="text-zinc-400 dark:text-zinc-500 text-xs sm:text-sm mt-1">
                  Use the Add Flags button above to get started.
                </p>
              )}
            </div>
          ) : filteredUnrankedFlags.length === 0 ? (
            <div className="py-8 text-center text-xs text-zinc-500 dark:text-zinc-400">
              No unranked flags match "{searchPool}".
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {filteredUnrankedFlags.map((flag) => renderFlagTile(flag, UNRANKED_ZONE))}
            </div>
          )}
        </section>

        {/* Mobile touch drag ghost following finger */}
        {touchDragState && (() => {
          const ghostFlag = flagById.get(touchDragState.flagId);
          if (!ghostFlag) return null;
          return (
            <div
              className="fixed z-[100] pointer-events-none select-none rounded-xl bg-white dark:bg-zinc-800 border-2 border-indigo-500 shadow-2xl overflow-hidden flex flex-col w-[92px] opacity-95"
              style={{
                left: touchDragState.x,
                top: touchDragState.y,
                transform: 'translate(-50%, -65%) scale(1.06)',
              }}
            >
              <div className="aspect-[3/2] bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center p-1">
                <FlagImage
                  flag={ghostFlag}
                  draggable={false}
                  className="w-full h-full object-contain pointer-events-none"
                />
              </div>
              {showLabels && (
                <div className="px-1.5 py-1 border-t border-zinc-100 dark:border-zinc-700/60 bg-white dark:bg-zinc-800">
                  <p className="text-[10px] font-semibold text-zinc-800 dark:text-zinc-100 truncate text-center leading-tight">
                    {ghostFlag.name}
                  </p>
                </div>
              )}
            </div>
          );
        })()}

        {/* Modals */}
        {isAddingFlags && (
          <AddFlagsModal
            allFlags={FLAGS}
            collections={collections}
            existingFlagIds={existingFlagIds}
            onClose={() => setIsAddingFlags(false)}
            onAddFlags={handleAddFlags}
          />
        )}

        {listToDelete && (
          <DeleteTierListModal
            tierList={listToDelete}
            onClose={() => setListToDelete(null)}
            onConfirm={handleConfirmDeleteList}
          />
        )}

        {inspectFlagId && flagById.get(inspectFlagId) && (
          <FlagModal
            flag={flagById.get(inspectFlagId)!}
            flagsList={allFlagsInList}
            onClose={() => setInspectFlagId(null)}
            onSelectFlag={(f) => setInspectFlagId(f.id)}
          />
        )}
      </div>
    );
  }

  /* ==================================================================== */
  /*                             OVERVIEW VIEW                            */
  /* ==================================================================== */

  return (
    <div className="w-full max-w-7xl mx-auto py-6 px-4 flex flex-col relative z-0 h-full">
      <div className="mb-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl sm:text-3xl font-extrabold text-zinc-900 dark:text-white tracking-tight flex items-center gap-2.5">
            <ListOrdered className="w-7 h-7 text-indigo-500" />
            Tier Lists
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
            Create custom tier lists, rank flags by dragging them around, and save them locally.
          </p>
        </div>

        <div className="flex items-center gap-2.5 w-full md:w-auto flex-shrink-0">
          <div className="relative flex-1 md:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-400 dark:text-zinc-500" />
            <input
              type="text"
              placeholder="Search tier lists..."
              value={searchLists}
              onChange={(e) => setSearchLists(e.target.value)}
              className="w-full pl-9 pr-8 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 dark:placeholder-zinc-500 text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 dark:focus:border-indigo-400 shadow-xs"
            />
            {searchLists && (
              <button
                type="button"
                onClick={() => setSearchLists('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 cursor-pointer"
                title="Clear search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            onClick={() => setIsCreating(true)}
            className="flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold rounded-xl transition-all shadow-sm hover:shadow active:scale-95 flex-shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>New Tier List</span>
          </button>
        </div>
      </div>

      {isCreating && (
        <CreateTierListModal
          allFlags={FLAGS}
          collections={collections}
          onClose={() => setIsCreating(false)}
          onSubmit={handleCreateList}
        />
      )}

      {listToDelete && (
        <DeleteTierListModal
          tierList={listToDelete}
          onClose={() => setListToDelete(null)}
          onConfirm={handleConfirmDeleteList}
        />
      )}

      {tierLists.length === 0 ? (
        <div className="text-center py-24 flex flex-col items-center justify-center flex-1 my-auto">
          <p className="text-zinc-500 dark:text-zinc-400 text-base sm:text-lg font-medium">
            No tier lists yet.
          </p>
          <p className="text-zinc-400 dark:text-zinc-500 text-sm mt-1">
            Create one to start ranking flags.
          </p>
        </div>
      ) : filteredLists.length === 0 ? (
        <div className="text-center py-24 flex flex-col items-center justify-center flex-1 my-auto">
          <p className="text-zinc-500 dark:text-zinc-400 text-base sm:text-lg font-medium">
            No tier lists found.
          </p>
          <p className="text-zinc-400 dark:text-zinc-500 text-sm mt-1">
            Try a different search term.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 pb-8 overflow-y-auto">
          {filteredLists.map((list) => {
            const rankedCount = list.tiers.reduce((sum, t) => sum + t.flagIds.length, 0);
            const totalCount = rankedCount + list.unrankedFlagIds.length;
            const previewIds = [
              ...list.tiers.flatMap((t) => t.flagIds),
              ...list.unrankedFlagIds,
            ].slice(0, 4);

            return (
              <div
                key={list.id}
                className="group bg-white dark:bg-zinc-800 rounded-2xl shadow-sm border border-zinc-200 dark:border-zinc-700/60 overflow-hidden flex flex-col hover:shadow-md transition-shadow"
              >
                <div
                  className="p-5 flex-1 cursor-pointer hover:bg-zinc-50/70 dark:hover:bg-zinc-700/30 transition-colors flex flex-col"
                  onClick={() => setActiveListId(list.id)}
                >
                  {editingListId === list.id ? (
                    <input
                      type="text"
                      value={editListName}
                      onChange={(e) => setEditListName(e.target.value)}
                      onBlur={handleSaveRenameList}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleSaveRenameList();
                        if (e.key === 'Escape') setEditingListId(null);
                      }}
                      autoFocus
                      className="w-full bg-white dark:bg-zinc-900 border border-indigo-300 dark:border-indigo-500/50 rounded-lg px-2 py-1 text-zinc-900 dark:text-zinc-100 text-lg font-bold outline-none ring-2 ring-indigo-500/20"
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <h3 className="text-lg font-bold text-zinc-900 dark:text-zinc-100 truncate flex items-center gap-2">
                      <ListOrdered className="w-5 h-5 text-indigo-400 shrink-0" />
                      <span className="truncate">{list.name}</span>
                    </h3>
                  )}

                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 font-medium">
                    {list.tiers.length} tiers • {rankedCount}/{totalCount} ranked
                  </p>

                  {/* Mini tier color strip */}
                  <div className="mt-3 flex h-2 w-full rounded-full overflow-hidden bg-zinc-100 dark:bg-zinc-700/70 gap-[1px]">
                    {list.tiers.map((t) => {
                      const weight = rankedCount > 0 ? Math.max(t.flagIds.length, 0.35) : 1;
                      return (
                        <div
                          key={t.id}
                          style={{ backgroundColor: t.color, flexGrow: weight }}
                          title={`${t.label}: ${t.flagIds.length}`}
                        />
                      );
                    })}
                  </div>

                  {/* Preview flag thumbnails */}
                  <div className="mt-4 flex items-center justify-between">
                    <div className="flex -space-x-2">
                      {previewIds.map((fid, i) => {
                        const flag = flagById.get(fid);
                        if (!flag) return null;
                        return (
                          <div
                            key={`${list.id}-${fid}-${i}`}
                            className="w-8 h-8 rounded-full border-2 border-white dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-900 flex items-center justify-center overflow-hidden relative"
                            style={{ zIndex: 4 - i }}
                          >
                            <FlagImage flag={flag} className="w-full h-full object-cover" />
                          </div>
                        );
                      })}
                      {totalCount > 4 && (
                        <div className="w-8 h-8 rounded-full border-2 border-white dark:border-zinc-800 bg-zinc-100 dark:bg-zinc-700 flex items-center justify-center text-[10px] font-bold text-zinc-500 dark:text-zinc-300 relative z-0">
                          +{totalCount - 4}
                        </div>
                      )}
                      {totalCount === 0 && (
                        <span className="text-[11px] text-zinc-400 dark:text-zinc-500 italic">
                          Empty
                        </span>
                      )}
                    </div>

                    <span className="text-[11px] text-zinc-400 dark:text-zinc-500">
                      {formatRelativeTime(list.updatedAt)}
                    </span>
                  </div>
                </div>

                <div className="border-t border-zinc-100 dark:border-zinc-700/60 p-2 flex justify-end gap-1 bg-zinc-50/50 dark:bg-zinc-900/50">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleStartRenameList(list);
                    }}
                    className="p-1.5 text-zinc-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/30 rounded-lg transition-colors cursor-pointer"
                    title="Rename"
                    aria-label={`Rename ${list.name}`}
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setListToDelete(list);
                    }}
                    className="p-1.5 text-zinc-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-900/30 rounded-lg transition-colors cursor-pointer"
                    title="Delete tier list"
                    aria-label={`Delete ${list.name}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
