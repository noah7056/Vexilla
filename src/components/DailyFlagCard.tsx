import { useState, useEffect, useMemo, useRef } from 'react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import {
  Sparkles,
  ChevronDown,
  ChevronRight,
  MapPin,
  Pencil,
  Shuffle,
  RotateCcw,
  Search,
  X,
  Check,
  Pin,
  Maximize2,
} from 'lucide-react';
import { Flag } from '../types';
import { useFlags } from '../contexts/FlagsContext';
import { useAdmin } from '../contexts/AdminContext';
import { db } from '../lib/firebase';
import {
  DailyFlagRecord,
  getTodayDateKey,
  loadDailyFlagCollapsed,
  loadLocalDailyFlag,
  pickDeterministicDailyFlag,
  saveDailyFlagCollapsed,
  saveLocalDailyFlag,
} from '../lib/dailyFlag';
import { getParentChainLabel } from '../lib/subnational';
import { resolveGeo } from '../lib/geo';
import { FlagImage } from './FlagImage';

interface DailyFlagCardProps {
  onViewFlag: (flag: Flag) => void;
  onShowOnMap: (flagId: string) => void;
}

const MAX_PICKER_RESULTS = 60;

export function DailyFlagCard({ onViewFlag, onShowOnMap }: DailyFlagCardProps) {
  const { flags: FLAGS, parentLinks, isFirestoreConnected } = useFlags();
  const { isAdmin } = useAdmin();

  const [todayKey, setTodayKey] = useState<string>(() => getTodayDateKey());
  const [record, setRecord] = useState<DailyFlagRecord | null>(() => loadLocalDailyFlag());
  const [serverReady, setServerReady] = useState(false);
  const [collapsed, setCollapsed] = useState<boolean>(() => loadDailyFlagCollapsed());
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [pickerSearch, setPickerSearch] = useState('');
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const autoLockedDateRef = useRef<string | null>(null);

  // Keep todayKey fresh if the tab stays open across UTC midnight.
  useEffect(() => {
    const id = window.setInterval(() => {
      const next = getTodayDateKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    }, 60_000);
    return () => window.clearInterval(id);
  }, []);

  // Subscribe to the shared Firestore daily flag doc.
  useEffect(() => {
    if (!isFirestoreConnected) {
      setServerReady(true);
      return;
    }
    const ref = doc(db, 'daily_flag', 'current');
    const unsub = onSnapshot(
      ref,
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as Partial<DailyFlagRecord>;
          if (typeof data.date === 'string' && typeof data.flagId === 'string') {
            const next: DailyFlagRecord = {
              date: data.date.trim(),
              flagId: data.flagId.trim(),
              pinned: Boolean(data.pinned),
              updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
            };
            setRecord(next);
            saveLocalDailyFlag(next);
          }
        }
        setServerReady(true);
      },
      (err) => {
        console.warn('Daily flag Firestore listener error:', err);
        setServerReady(true);
      }
    );
    return () => unsub();
  }, [isFirestoreConnected]);

  const flagById = useMemo(() => {
    const m = new Map<string, Flag>();
    for (let i = 0; i < FLAGS.length; i++) {
      m.set(FLAGS[i].id, FLAGS[i]);
    }
    return m;
  }, [FLAGS]);

  const persistDailyFlag = (next: DailyFlagRecord, notifyText?: string) => {
    setRecord(next);
    saveLocalDailyFlag(next);
    if (isFirestoreConnected) {
      setDoc(doc(db, 'daily_flag', 'current'), next).catch((err) => {
        console.warn('Failed to sync daily flag to Firestore:', err);
      });
    }
    if (notifyText) {
      setSaveNotice(notifyText);
      window.setTimeout(() => setSaveNotice((cur) => (cur === notifyText ? null : cur)), 2500);
    }
  };

  // Resolve today's flag: prefer locked record if date matches and flag still exists.
  const lockedFlag =
    record && record.date === todayKey ? flagById.get(record.flagId) || null : null;

  const fallbackFlag = useMemo(
    () => (lockedFlag ? null : pickDeterministicDailyFlag(FLAGS, todayKey)),
    [lockedFlag, FLAGS, todayKey]
  );

  const dailyFlag = lockedFlag || fallbackFlag;

  // Lock the auto-selected flag once per day so later flag adds/edits never shift it.
  useEffect(() => {
    if (!serverReady || FLAGS.length === 0) return;
    if (lockedFlag) {
      autoLockedDateRef.current = todayKey;
      return;
    }
    if (!fallbackFlag) return;
    if (autoLockedDateRef.current === todayKey) return;
    autoLockedDateRef.current = todayKey;
    const next: DailyFlagRecord = {
      date: todayKey,
      flagId: fallbackFlag.id,
      pinned: false,
      updatedAt: Date.now(),
    };
    setRecord(next);
    saveLocalDailyFlag(next);
    if (isFirestoreConnected) {
      setDoc(doc(db, 'daily_flag', 'current'), next).catch((err) => {
        console.warn('Failed to lock daily flag to Firestore:', err);
      });
    }
  }, [serverReady, FLAGS.length, lockedFlag, fallbackFlag, todayKey, isFirestoreConnected]);

  const isPinned = Boolean(record && record.date === todayKey && record.pinned && lockedFlag);
  const canShowOnMap = useMemo(() => (dailyFlag ? Boolean(resolveGeo(dailyFlag)) : false), [dailyFlag]);
  const parentChain = useMemo(() => {
    if (!dailyFlag || !(dailyFlag.parentRegion || '').trim()) return '';
    return getParentChainLabel(dailyFlag, FLAGS, parentLinks) || (dailyFlag.parentRegion || '').trim();
  }, [dailyFlag, FLAGS, parentLinks]);

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      saveDailyFlagCollapsed(next);
      return next;
    });
  };

  const pickerResults = useMemo(() => {
    if (!isPickerOpen) return [] as Flag[];
    const q = pickerSearch.trim().toLowerCase();
    const out: Flag[] = [];
    for (let i = 0; i < FLAGS.length; i++) {
      const f = FLAGS[i];
      if (!q) {
        out.push(f);
        if (out.length >= MAX_PICKER_RESULTS) break;
        continue;
      }
      const match =
        (f.name && f.name.toLowerCase().includes(q)) ||
        (f.country && f.country.toLowerCase().includes(q)) ||
        (f.category && f.category.toLowerCase().includes(q)) ||
        (f.parentRegion && f.parentRegion.toLowerCase().includes(q)) ||
        (f.code && f.code.toLowerCase().includes(q)) ||
        (f.continent && f.continent.toLowerCase().includes(q)) ||
        (f.tags && f.tags.some((t) => t && t.toLowerCase().includes(q)));
      if (match) {
        out.push(f);
        if (out.length >= MAX_PICKER_RESULTS) break;
      }
    }
    return out;
  }, [isPickerOpen, pickerSearch, FLAGS]);

  const handleSelectDailyFlag = (flag: Flag) => {
    persistDailyFlag(
      {
        date: todayKey,
        flagId: flag.id,
        pinned: true,
        updatedAt: Date.now(),
      },
      'Daily flag updated'
    );
    setIsPickerOpen(false);
    setPickerSearch('');
  };

  const handleRandomize = () => {
    if (FLAGS.length === 0) return;
    const pool = FLAGS.length > 1 && dailyFlag ? FLAGS.filter((f) => f.id !== dailyFlag.id) : FLAGS;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    handleSelectDailyFlag(pick);
  };

  const handleResetAuto = () => {
    const auto = pickDeterministicDailyFlag(FLAGS, todayKey);
    if (!auto) return;
    persistDailyFlag(
      {
        date: todayKey,
        flagId: auto.id,
        pinned: false,
        updatedAt: Date.now(),
      },
      'Reset to auto pick'
    );
    setIsPickerOpen(false);
    setPickerSearch('');
  };

  if (!dailyFlag) return null;

  const formattedDate = (() => {
    try {
      const [y, m, d] = todayKey.split('-').map(Number);
      return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      });
    } catch {
      return todayKey;
    }
  })();

  const metaBits = [
    dailyFlag.category,
    dailyFlag.country,
    parentChain,
  ].filter(Boolean) as string[];

  return (
    <>
      <div className="mb-5 bg-white dark:bg-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-700 shadow-xs overflow-hidden">
        {/* Header / Collapsed Bar */}
        <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-expanded={!collapsed}
            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer group"
          >
            {collapsed ? (
              <ChevronRight className="w-4 h-4 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-200 flex-shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-zinc-400 group-hover:text-zinc-600 dark:group-hover:text-zinc-200 flex-shrink-0" />
            )}
            <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400 flex-shrink-0">
              <Sparkles className="w-3.5 h-3.5" />
              Flag of the Day
            </span>
            <span className="text-[11px] font-medium text-zinc-400 dark:text-zinc-500 flex-shrink-0">
              {formattedDate}
            </span>
            {isPinned && (
              <span
                className="inline-flex items-center gap-1 text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/60 flex-shrink-0"
                title="Manually chosen by editor"
              >
                <Pin className="w-2.5 h-2.5" />
                Pinned
              </span>
            )}
            {collapsed && (
              <span className="flex items-center gap-2 min-w-0 ml-1">
                <span className="w-6 h-4 rounded-[3px] bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-600 overflow-hidden flex items-center justify-center flex-shrink-0">
                  <FlagImage flag={dailyFlag} alt={dailyFlag.name} className="w-full h-full object-contain" />
                </span>
                <span className="text-xs font-bold text-zinc-800 dark:text-zinc-100 truncate">
                  {dailyFlag.name}
                </span>
              </span>
            )}
          </button>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {saveNotice && (
              <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50">
                {saveNotice}
              </span>
            )}
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setPickerSearch('');
                  setIsPickerOpen(true);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 text-[11px] font-semibold transition-colors cursor-pointer"
                title="Change today's Flag of the Day"
              >
                <Pencil className="w-3 h-3" />
                <span>Change</span>
              </button>
            )}
          </div>
        </div>

        {/* Expanded Body */}
        {!collapsed && (
          <div className="px-3.5 pb-3.5 pt-1 flex flex-col sm:flex-row sm:items-center gap-3.5 border-t border-zinc-100 dark:border-zinc-700/60">
            <button
              type="button"
              onClick={() => onViewFlag(dailyFlag)}
              className="group relative w-full sm:w-32 h-20 rounded-xl bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 overflow-hidden flex items-center justify-center p-2 flex-shrink-0 cursor-pointer hover:border-indigo-400 dark:hover:border-indigo-500 transition-colors"
              title="Open flag details"
            >
              <FlagImage
                flag={dailyFlag}
                alt={dailyFlag.name}
                className="max-w-full max-h-full object-contain rounded drop-shadow-xs group-hover:scale-105 transition-transform duration-150"
              />
              <div className="absolute inset-0 bg-black/25 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                <span className="p-1 rounded-full bg-white/90 dark:bg-zinc-800/90 text-zinc-800 dark:text-white shadow-xs">
                  <Maximize2 className="w-3 h-3" />
                </span>
              </div>
            </button>

            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <h3 className="text-base sm:text-lg font-extrabold text-zinc-900 dark:text-white truncate">
                  {dailyFlag.name}
                </h3>
                {dailyFlag.code && (
                  <span className="text-[11px] font-mono font-semibold text-zinc-400 dark:text-zinc-500 uppercase">
                    {dailyFlag.code}
                  </span>
                )}
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5 truncate" title={metaBits.join(' • ')}>
                {metaBits.join(' • ')}
              </p>
              <div className="flex flex-wrap items-center gap-2 mt-2.5">
                <button
                  type="button"
                  onClick={() => onViewFlag(dailyFlag)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  View details
                </button>
                {canShowOnMap && (
                  <button
                    type="button"
                    onClick={() => onShowOnMap(dailyFlag.id)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700/80 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <MapPin className="w-3.5 h-3.5 text-emerald-500" />
                    Show on map
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Editor Picker Modal */}
      {isAdmin && isPickerOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsPickerOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Change Flag of the Day"
            className="bg-white dark:bg-zinc-800 rounded-2xl border border-zinc-200 dark:border-zinc-700 shadow-2xl w-full max-w-lg max-h-[82vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-4 py-3.5 border-b border-zinc-100 dark:border-zinc-700/70 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-extrabold text-zinc-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-indigo-500" />
                  Change Flag of the Day ({formattedDate})
                </h3>
                <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-0.5">
                  Search all {FLAGS.length.toLocaleString()} flags or roll a random pick. Changes stay locked for today.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsPickerOpen(false)}
                className="p-1.5 rounded-lg text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Search + Quick Actions */}
            <div className="p-3.5 border-b border-zinc-100 dark:border-zinc-700/70 space-y-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoFocus
                  value={pickerSearch}
                  onChange={(e) => setPickerSearch(e.target.value)}
                  placeholder="Search by name, country, category, or tag..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 placeholder-zinc-400 text-xs focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
                />
                {pickerSearch && (
                  <button
                    type="button"
                    onClick={() => setPickerSearch('')}
                    className="p-1 text-zinc-400 hover:text-zinc-600 dark:hover:text-zinc-200 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    aria-label="Clear search"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleRandomize}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Randomize
                </button>
                {isPinned && (
                  <button
                    type="button"
                    onClick={handleResetAuto}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-zinc-700 text-xs font-semibold transition-colors cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset to auto pick
                  </button>
                )}
              </div>
            </div>

            {/* Results List */}
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
              {pickerResults.length === 0 ? (
                <div className="py-8 text-center text-xs text-zinc-400">
                  No flags match &ldquo;{pickerSearch}&rdquo;.
                </div>
              ) : (
                pickerResults.map((flag) => {
                  const isCurrent = dailyFlag.id === flag.id;
                  const sub = [flag.category, flag.country, (flag.parentRegion || '').trim()]
                    .filter(Boolean)
                    .join(' • ');
                  return (
                    <button
                      key={flag.id}
                      type="button"
                      onClick={() => handleSelectDailyFlag(flag)}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                        isCurrent
                          ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                          : 'border-transparent hover:bg-zinc-100 dark:hover:bg-zinc-700/60'
                      }`}
                    >
                      <div className="w-10 h-7 rounded-md bg-zinc-50 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-700 overflow-hidden flex items-center justify-center flex-shrink-0 p-0.5">
                        <FlagImage flag={flag} alt={flag.name} className="w-full h-full object-contain" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-zinc-900 dark:text-zinc-100 truncate">
                          {flag.name}
                        </div>
                        <div className="text-[11px] text-zinc-500 dark:text-zinc-400 truncate">
                          {sub}
                        </div>
                      </div>
                      {isCurrent && (
                        <Check className="w-4 h-4 text-indigo-600 dark:text-indigo-400 flex-shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
              {pickerResults.length >= MAX_PICKER_RESULTS && (
                <div className="py-2 text-center text-[10px] text-zinc-400">
                  Showing first {MAX_PICKER_RESULTS} matches — refine your search to see more.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
