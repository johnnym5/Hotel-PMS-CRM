'use client';

import React, { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useTheme } from 'next-themes';
import {
  BedDouble,
  Building2,
  ClipboardCheck,
  Clock,
  FileSpreadsheet,
  Info,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  Moon,
  Receipt,
  Search,
  ShieldAlert,
  Settings,
  ShoppingBag,
  Sun,
  Users,
  UserCheck,
  Wine,
  Wrench,
} from 'lucide-react';
import { useOperations } from '@/context/OperationsContext';
import { useSyncScheduler } from '@/hooks/useSyncScheduler';
import { getBankSettings } from '@/lib/db';
import { getAllowedModes, getNavItems, isReadOnlyRole, ROLE_LABELS } from '@/lib/rbac';
import { NavId, OperationalMode, UserRole } from '@/lib/types';

const NAV_ICONS: Record<NavId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  hotel_rooms: BedDouble,
  lounge_tables: Wine,
  invoicing: Receipt,
  portal_orders: ShoppingBag,
  reconciliation: FileSpreadsheet,
  crm: Users,
  attendance: Clock,
  hr: UserCheck,
  maintenance: Wrench,
  audit_logs: ShieldAlert,
  settings: Settings,
};

const MODE_ICONS: Record<OperationalMode, React.ComponentType<{ className?: string }>> = {
  combined: Layers,
  hotel: BedDouble,
  lounge: Wine,
  attendance: Clock,
};

const MODE_LABELS: Record<OperationalMode, string> = {
  hotel: 'Hotel Mode',
  lounge: 'Lounge Mode',
  combined: 'Combined Overview',
  attendance: 'Attendance & Tasks',
};

export function AppShell({ children }: { children: React.ReactNode }) {
  const {
    currentUser,
    activeMode,
    activeNav,
    isSandbox,
    setActiveMode,
    setActiveNav,
    loginAsSandboxRole,
    logout,
  } = useOperations();
  const { theme, setTheme } = useTheme();
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const [hideSandbox, setHideSandbox] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showInfoPopover, setShowInfoPopover] = useState(false);
  const { isSyncing, lastSyncStatus, pendingCount, triggerFlush } = useSyncScheduler(currentUser);

  useEffect(() => {
    const updateSettings = () => {
      getBankSettings(isSandbox).then((s) => setHideSandbox(Boolean(s.hideSandbox)));
    };
    updateSettings();
    window.addEventListener('see2ru_local_update', updateSettings);
    window.addEventListener('storage', updateSettings);
    return () => {
      window.removeEventListener('see2ru_local_update', updateSettings);
      window.removeEventListener('storage', updateSettings);
    };
  }, [isSandbox, activeNav]);

  if (!currentUser) return null;

  const allowedModes = getAllowedModes(currentUser.role);
  const navItems = getNavItems(currentUser.role, activeMode);
  const readOnly = isReadOnlyRole(currentUser.role);

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-x-hidden">
      {/* Dynamic Hover Sidebar (Desktop/Tablet only) */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        className={`hidden md:flex fixed inset-y-0 left-0 z-30 flex-col bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-200 ${
          sidebarHovered ? 'w-60 shadow-xl' : 'w-16'
        }`}
      >
        <div className="h-14 flex items-center px-4 border-b border-slate-200 dark:border-slate-800 gap-3 overflow-hidden">
          <div className="h-8 w-8 shrink-0 rounded-lg bg-emerald-600 text-white flex items-center justify-center">
            <Building2 className="h-4 w-4" />
          </div>
          {sidebarHovered && (
            <span className="font-bold text-sm tracking-tight whitespace-nowrap">
              SEE2RU Ops
            </span>
          )}
        </div>

        <nav className="flex-1 py-3 px-2 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = NAV_ICONS[item.id] ?? ClipboardCheck;
            const active = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveNav(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold transition ${
                  active
                    ? 'bg-emerald-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {sidebarHovered && <span className="whitespace-nowrap">{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="p-2 border-t border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={logout}
            className="w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {sidebarHovered && <span className="whitespace-nowrap">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-16 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="h-14 sticky top-0 z-20 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            {allowedModes.length > 1 ? (
              <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-800 p-1">
                {allowedModes.map((mode) => {
                  const ModeIcon = MODE_ICONS[mode];
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setActiveMode(mode)}
                      title={MODE_LABELS[mode]}
                      className={`px-2.5 sm:px-3 py-1 rounded-md text-xs font-semibold transition inline-flex items-center gap-1.5 ${
                        activeMode === mode
                          ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      <ModeIcon className="h-3.5 w-3.5 md:hidden" />
                      <span className="hidden md:inline">{MODE_LABELS[mode]}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="px-3 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-800">
                {MODE_LABELS[activeMode]}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            {/* System Info Toggle Icon */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowInfoPopover((prev) => !prev)}
                aria-label="System Information"
                title="System Information"
                className={`p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition text-slate-600 dark:text-slate-300 relative ${
                  showInfoPopover ? 'bg-slate-100 dark:bg-slate-800 ring-2 ring-emerald-500/20' : ''
                }`}
              >
                <Info className="h-4 w-4" />
                {(readOnly || (isSandbox && !hideSandbox)) && (
                  <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-amber-500 animate-pulse" />
                )}
              </button>

              {showInfoPopover && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowInfoPopover(false)}
                  />
                  <div className="absolute right-0 mt-2 w-72 z-50 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl space-y-3">
                    <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                      <h4 className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        System Information
                      </h4>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                        {ROLE_LABELS[currentUser.role]}
                      </span>
                    </div>

                    {readOnly && (
                      <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/50">
                        <ShieldAlert className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                            Read-Only Audit Mode
                          </p>
                          <p className="text-[11px] text-amber-700/80 dark:text-amber-400/80 leading-tight mt-0.5">
                            You are viewing records in read-only mode. Database modifications are restricted for your role.
                          </p>
                        </div>
                      </div>
                    )}

                    {isSandbox && !hideSandbox && (
                      <div className="flex items-start gap-2.5 p-2.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700">
                        <Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            Sandbox Mode
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                            Operating in local sandbox mode with isolated localStorage data.
                          </p>
                        </div>
                      </div>
                    )}

                    {!readOnly && (!isSandbox || hideSandbox) && (
                      <div className="p-2.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/50">
                        <p className="text-xs font-bold text-emerald-800 dark:text-emerald-300">
                          Live Production Mode
                        </p>
                        <p className="text-[11px] text-emerald-700/80 dark:text-emerald-400/80 leading-tight mt-0.5">
                          Connected to real-time database with active write access.
                        </p>
                      </div>
                    )}

                    {currentUser && (
                      <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-semibold">
                          <span className="text-slate-500">Local Batch Queue:</span>
                          <span className="font-bold text-slate-800 dark:text-slate-200">
                            {pendingCount} pending op{pendingCount !== 1 ? 's' : ''}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                          {currentUser.department === 'lounge'
                            ? 'Auto-sync window: Every hour (:00)'
                            : currentUser.department === 'hotel'
                            ? 'Auto-sync window: Every half-hour (:30)'
                            : 'Auto-sync window: Every 30 mins'}
                        </p>
                        {lastSyncStatus && (
                          <p className="text-[10px] font-semibold text-emerald-600 dark:text-emerald-400">
                            {lastSyncStatus}
                          </p>
                        )}
                        {pendingCount > 0 && (
                          <button
                            type="button"
                            onClick={() => triggerFlush()}
                            disabled={isSyncing}
                            className="mt-1.5 w-full py-1 px-2 rounded text-[11px] font-bold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50 transition"
                          >
                            {isSyncing ? 'Syncing Now...' : 'Force Sync Queue Now'}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {isSandbox && !hideSandbox ? (
              <select
                value={currentUser.role}
                onChange={(e) => loginAsSandboxRole(e.target.value as UserRole)}
                aria-label="Switch sandbox role"
                className="max-w-[135px] sm:max-w-none truncate px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs font-semibold"
              >
                {(Object.keys(ROLE_LABELS) as UserRole[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            ) : (
              <div className="hidden sm:block text-right">
                <p className="text-xs font-semibold leading-none">{currentUser.name}</p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {ROLE_LABELS[currentUser.role]}
                </p>
              </div>
            )}
          </div>
        </header>

        <main className="flex-1 p-3 sm:p-6 pb-20 md:pb-6 max-w-7xl w-full mx-auto">{children}</main>
      </div>

      {/* Mobile 5-Slot Revolver Wheel Navigation */}
      {(() => {
        const len = navItems.length;
        const activeIdx = Math.max(0, navItems.findIndex((n) => n.id === activeNav));
        const offsets = len >= 5 ? [-2, -1, 0, 1, 2] : len >= 3 ? [-1, 0, 1] : [0];
        const wheelItems = offsets.map((off) => ({
          off,
          item: navItems[(activeIdx + off + len * 2) % len],
        }));
        const prevItem = navItems[(activeIdx - 1 + len) % len];
        const nextItem = navItems[(activeIdx + 1) % len];
        const filteredModules = navItems.filter((n) =>
          n.label.toLowerCase().includes(searchQuery.trim().toLowerCase())
        );

        const startLongPress = () => {
          longPressTimer.current = setTimeout(() => {
            setSearchQuery('');
            setSearchOpen(true);
          }, 450);
        };
        const cancelLongPress = () => {
          if (longPressTimer.current) {
            clearTimeout(longPressTimer.current);
            longPressTimer.current = null;
          }
        };

        return (
          <>
            <AnimatePresence>
              {searchOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 12 }}
                  className="fixed bottom-24 inset-x-4 z-40 md:hidden bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200 dark:border-slate-700 rounded-2xl shadow-2xl p-3 space-y-2 max-w-md mx-auto"
                >
                  <div className="flex items-center gap-2">
                    <Search className="h-4 w-4 text-slate-400 shrink-0" />
                    <input
                      type="text"
                      autoFocus
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search available modules..."
                      className="flex-1 bg-transparent text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setSearchOpen(false)}
                      className="text-[11px] font-semibold text-slate-400 hover:text-slate-600"
                    >
                      Close
                    </button>
                  </div>
                  <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredModules.length === 0 ? (
                      <p className="py-3 text-center text-xs text-slate-400">No result</p>
                    ) : (
                      filteredModules.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setActiveNav(m.id);
                            setSearchOpen(false);
                          }}
                          className="w-full text-left py-2 px-2 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
                        >
                          {m.label}
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <nav
              onContextMenu={(e) => {
                e.preventDefault();
                setSearchQuery('');
                setSearchOpen(true);
              }}
              onTouchStart={(e) => {
                (e.currentTarget as HTMLElement).dataset.touchX = String(e.touches[0].clientX);
                startLongPress();
              }}
              onTouchMove={cancelLongPress}
              onTouchEnd={(e) => {
                cancelLongPress();
                const startX = Number((e.currentTarget as HTMLElement).dataset.touchX || 0);
                const diff = e.changedTouches[0].clientX - startX;
                if (diff > 35 && prevItem) setActiveNav(prevItem.id);
                else if (diff < -35 && nextItem) setActiveNav(nextItem.id);
              }}
              className="fixed bottom-0 inset-x-0 z-30 md:hidden bg-white/65 dark:bg-slate-900/65 backdrop-blur-xl backdrop-saturate-150 border-t border-white/40 dark:border-slate-700/50 rounded-t-[50%] shadow-[0_-8px_30px_rgba(0,0,0,0.12)] px-4 pt-3 pb-2 flex items-end justify-between max-w-md mx-auto select-none"
            >
              {wheelItems.map(({ off, item }) => {
                const Icon = NAV_ICONS[item.id] ?? ClipboardCheck;
                const isCenter = off === 0;
                const isOuter = Math.abs(off) === 2;
                return (
                  <motion.button
                    key={item.id}
                    layout
                    transition={{ type: 'spring', stiffness: 240, damping: 26 }}
                    type="button"
                    onClick={() => setActiveNav(item.id)}
                    title={item.label}
                    className={`flex flex-col items-center justify-center ${
                      isCenter
                        ? '-translate-y-2.5 scale-110'
                        : isOuter
                        ? 'translate-y-2 scale-75 opacity-50 hover:opacity-85'
                        : 'translate-y-0 scale-90 opacity-75 hover:opacity-100'
                    }`}
                  >
                    <span
                      className={`rounded-full flex items-center justify-center transition-colors duration-200 ${
                        isCenter
                          ? 'h-11 w-11 bg-emerald-600 text-white shadow-lg shadow-emerald-600/30'
                          : 'h-9 w-9 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[9px] font-semibold mt-0.5 whitespace-nowrap">
                      {item.label.split(' ')[0]}
                    </span>
                  </motion.button>
                );
              })}
            </nav>
          </>
        );
      })()}
    </div>
  );
}
