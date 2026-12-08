'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Clock, Pause, Play, Search, XCircle } from 'lucide-react';
import { useOperations } from '@/context/OperationsContext';
import { fetchFinanceData, fetchPortalOrders, pushNotification, updateLoungePrepTimer, updatePortalOrderStatus } from '@/lib/db';
import { isReadOnlyRole } from '@/lib/rbac';
import { CatalogCategory, CatalogItem, PortalOrder } from '@/lib/types';

type Grouping = 'day' | 'week' | 'month';
const PAGE_SIZE = 10;
const localDateKey = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

function getGroup(order: PortalOrder, grouping: Grouping): { key: string; label: string } {
  const date = new Date(order.createdAt);
  if (grouping === 'month') {
    return { key: `${date.getFullYear()}-${date.getMonth()}`, label: date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }) };
  }
  if (grouping === 'week') {
    const start = new Date(date);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    return {
      key: localDateKey(start),
      label: `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`,
    };
  }
  return { key: localDateKey(date), label: date.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }) };
}

function explainActionError(error: unknown): string {
  const message = error instanceof Error ? error.message : 'The order could not be updated.';
  if (message.toLowerCase().includes('permission')) return 'Firestore rejected this update. Check the signed-in staff role and deployed Firestore rules.';
  return message;
}

export function PortalOrdersModule() {
  const { currentUser, activeMode, isSandbox } = useOperations();
  const [orders, setOrders] = useState<PortalOrder[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [queryText, setQueryText] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState<'all' | 'hotel' | 'lounge'>('all');
  const [grouping, setGrouping] = useState<Grouping>('day');
  const [page, setPage] = useState(0);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [prepBusyOrderId, setPrepBusyOrderId] = useState<string | null>(null);
  const [timerNow, setTimerNow] = useState(() => Date.now());
  const [actionError, setActionError] = useState('');
  const [loadError, setLoadError] = useState('');
  const readOnly = currentUser ? isReadOnlyRole(currentUser.role) : true;

  const load = async () => {
    try {
      const [data, finance] = await Promise.all([fetchPortalOrders(isSandbox), fetchFinanceData(isSandbox)]);
      setOrders(data);
      setCatalog(finance.catalog);
      setCategories(finance.categories);
      setLoadError('');
    } catch (error) {
      setLoadError(explainActionError(error));
    }
  };

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 4000);
    return () => clearInterval(id);
  }, [isSandbox]);

  useEffect(() => {
    const id = setInterval(() => setTimerNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const dueOrder = orders.find((order) => order.department === 'lounge' && order.status === 'paid'
      && order.prepStatus === 'running' && Number(order.prepReadyAtMs ?? Infinity) <= timerNow);
    if (!dueOrder || readOnly) return;
    void updateLoungePrepTimer(dueOrder.id, 'completeIfDue', isSandbox)
      .then((completed) => { if (completed) void load(); })
      .catch((error) => setActionError(explainActionError(error)));
  }, [orders, timerNow, isSandbox, readOnly]);

  const fmt = (n: number) => `₦${n.toLocaleString('en-NG')}`;
  const scoped = useMemo(() => {
    const term = queryText.trim().toLocaleLowerCase();
    return orders.filter((order) => {
      if (activeMode !== 'combined' && order.department !== activeMode) return false;
      if (departmentFilter !== 'all' && order.department !== departmentFilter) return false;
      if (!term) return true;
      const itemDetails = (order.items ?? []).flatMap((line) => {
        const catalogItem = catalog.find((item) => item.id === line.catalogItemId || item.name === line.name);
        const category = categories.find((item) => item.id === line.categoryName || item.id === catalogItem?.categoryId);
        return [line.name, line.categoryName, catalogItem?.name, category?.name];
      });
      const date = new Date(order.createdAt);
      const text = [order.customerName, order.customerPhone, order.customerLocation, order.department,
        order.type, order.tableOrRoom, order.itemsSummary, order.checkInDate,
        date.toISOString(), date.toLocaleDateString(), ...itemDetails]
        .filter(Boolean).join(' ').toLocaleLowerCase();
      return text.includes(term);
    }).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [orders, activeMode, departmentFilter, queryText, catalog, categories]);

  useEffect(() => setPage(0), [activeMode, departmentFilter, queryText, grouping]);

  const pageCount = Math.max(1, Math.ceil(scoped.length / PAGE_SIZE));
  const pageOrders = scoped.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
  const groups = new Map<string, { label: string; orders: PortalOrder[] }>();
  for (const order of pageOrders) {
    const group = getGroup(order, grouping);
    const existing = groups.get(group.key);
    if (existing) existing.orders.push(order);
    else groups.set(group.key, { label: group.label, orders: [order] });
  }

  const handleAction = async (order: PortalOrder, status: 'paid' | 'denied') => {
    if (readOnly || !currentUser || busyOrderId) return;
    setBusyOrderId(order.id);
    setActionError('');
    try {
      await updatePortalOrderStatus(order, status, currentUser, isSandbox);
      await load();
      if (order.ownerUid) {
        try {
          await pushNotification({
            recipient: 'guest',
            title: status === 'paid' ? 'Payment Received' : 'Payment Not Received',
            message: status === 'paid' ? `Payment received for ${order.tableOrRoom}.` : `Your payment of ${fmt(order.amount)} was not received.`,
          }, isSandbox, order.ownerUid, order.id);
        } catch {
          setActionError('The order status was saved, but the guest notification could not be sent.');
        }
      }
    } catch (error) {
      setActionError(explainActionError(error));
      await load();
    } finally {
      setBusyOrderId(null);
    }
  };

  const handlePrepAction = async (order: PortalOrder, action: 'start5' | 'start10' | 'pause' | 'resume' | 'ready') => {
    if (readOnly || prepBusyOrderId) return;
    setPrepBusyOrderId(order.id);
    setActionError('');
    try {
      await updateLoungePrepTimer(order.id, action, isSandbox);
      await load();
    } catch (error) {
      setActionError(explainActionError(error));
    } finally {
      setPrepBusyOrderId(null);
    }
  };

  const remainingLabel = (order: PortalOrder) => {
    const ms = order.prepStatus === 'running'
      ? Number(order.prepReadyAtMs ?? timerNow) - timerNow
      : Number(order.prepRemainingMs ?? 0);
    const seconds = Math.ceil(Math.max(0, ms) / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-bold tracking-tight">Public Orders &amp; Bookings</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">Review guest bookings and lounge orders, confirm payments, and search order details.</p>
      </div>

      <div className="flex flex-col lg:flex-row gap-2.5">
        <label className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <input value={queryText} onChange={(event) => setQueryText(event.target.value)} placeholder="Search guest, phone, date, room, category, or item..." className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900" />
        </label>
        <select value={departmentFilter} onChange={(event) => setDepartmentFilter(event.target.value as typeof departmentFilter)} aria-label="Filter service type" className="px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
          <option value="all">All services</option><option value="hotel">Hotel bookings</option><option value="lounge">Lounge orders</option>
        </select>
        <select value={grouping} onChange={(event) => setGrouping(event.target.value as Grouping)} aria-label="Group orders by period" className="px-3 py-2.5 text-sm rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
          <option value="day">Group by day</option><option value="week">Group by week</option><option value="month">Group by month</option>
        </select>
      </div>

      {(actionError || loadError) && <p role="alert" className="rounded-lg bg-rose-50 dark:bg-rose-950/30 px-3 py-2 text-sm text-rose-700 dark:text-rose-300">{actionError || loadError}</p>}
      {scoped.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-8 text-center text-xs text-slate-400">{queryText ? 'No orders match this search.' : 'No public portal orders or bookings yet.'}</div>
      ) : (
        <div className="space-y-6">
          {[...groups.entries()].map(([key, group]) => (
            <section key={key} className="space-y-3">
              <h3 className="text-sm font-bold text-slate-500 dark:text-slate-400">{group.label}<span className="ml-2 text-xs font-normal">{group.orders.length} order{group.orders.length === 1 ? '' : 's'}</span></h3>
              {group.orders.map((order, index) => (
                <motion.div key={order.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.16, delay: index * 0.015 }} className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold">{order.customerName}</span><span className="text-xs text-slate-400">({order.customerPhone})</span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase ${order.status === 'paid' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300' : order.status === 'denied' ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'}`}>{order.status}</span>
                    </div>
                    {order.department === 'hotel' && order.customerLocation && <p className="text-[11px] text-slate-500">Guest location: {order.customerLocation}</p>}
                    <p className="text-xs text-slate-600 dark:text-slate-300 break-words"><strong>{order.tableOrRoom}</strong> • {order.itemsSummary}</p>
                    <p className="text-[11px] text-slate-400 capitalize">{order.department} • Method: <strong>{order.paymentMethod}</strong> • {new Date(order.createdAt).toLocaleString()}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="text-sm font-extrabold tabular-nums">{fmt(order.amount)}</span>
                    {order.status === 'pending' && !readOnly && <div className="flex items-center gap-1.5">
                      <button type="button" disabled={Boolean(busyOrderId)} onClick={() => void handleAction(order, 'paid')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold disabled:opacity-50"><CheckCircle2 className="h-3.5 w-3.5" />{busyOrderId === order.id ? 'Saving…' : 'Acknowledge Paid'}</button>
                      <button type="button" disabled={Boolean(busyOrderId)} onClick={() => void handleAction(order, 'denied')} className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"><XCircle className="h-3.5 w-3.5" />Not Received</button>
                    </div>}
                    {order.status === 'paid' && !readOnly && order.department === 'lounge' && <div className="flex flex-wrap items-center justify-end gap-1.5">
                      {order.prepStatus === 'ready' ? <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"><CheckCircle2 className="h-3.5 w-3.5" />Ready · guest notified</span> : <>
                        {order.prepStatus === 'running' && <><span aria-live="polite" className="mr-1 inline-flex items-center gap-1 text-xs font-bold tabular-nums text-amber-600 dark:text-amber-300"><Clock className="h-3.5 w-3.5" />{remainingLabel(order)}</span><button type="button" disabled={Boolean(prepBusyOrderId)} onClick={() => void handlePrepAction(order, 'pause')} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[10px] font-semibold disabled:opacity-50 dark:border-slate-700"><Pause className="h-3 w-3" />Pause</button></>}
                        {order.prepStatus === 'paused' && <><span className="mr-1 inline-flex items-center gap-1 text-xs font-semibold text-slate-500"><Pause className="h-3.5 w-3.5" />Paused · {remainingLabel(order)}</span><button type="button" disabled={Boolean(prepBusyOrderId)} onClick={() => void handlePrepAction(order, 'resume')} className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2 py-1 text-[10px] font-semibold disabled:opacity-50 dark:border-slate-700"><Play className="h-3 w-3" />Resume</button></>}
                        {!order.prepStatus && <><button type="button" disabled={Boolean(prepBusyOrderId)} onClick={() => void handlePrepAction(order, 'start5')} className="rounded-md border border-slate-200 px-2 py-1 text-[10px] font-semibold disabled:opacity-50 dark:border-slate-700">Start 5m</button><button type="button" disabled={Boolean(prepBusyOrderId)} onClick={() => void handlePrepAction(order, 'start10')} className="rounded-md border border-slate-200 px-2 py-1 text-[10px] font-semibold disabled:opacity-50 dark:border-slate-700">Start 10m</button></>}
                        <button type="button" disabled={Boolean(prepBusyOrderId)} onClick={() => void handlePrepAction(order, 'ready')} className="rounded-md bg-emerald-600 px-2.5 py-1 text-[10px] font-semibold text-white disabled:opacity-50">{order.prepStatus ? 'Ready now' : 'Ready'}</button>
                      </>}
                      {prepBusyOrderId === order.id && <span className="text-[10px] text-slate-400">Saving…</span>}
                    </div>}
                    {order.status === 'pending' && readOnly && <span className="inline-flex items-center gap-1 text-xs text-amber-600"><Clock className="h-3.5 w-3.5" />Pending</span>}
                  </div>
                </motion.div>
              ))}
            </section>
          ))}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 dark:border-slate-800 pt-4">
            <p className="text-xs text-slate-500">Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, scoped.length)} of {scoped.length} orders</p>
            <div className="flex items-center gap-2"><button type="button" disabled={page === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} className="px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-40">Previous</button><span className="text-xs tabular-nums">Page {page + 1} of {pageCount}</span><button type="button" disabled={page + 1 >= pageCount} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} className="px-3 py-1.5 rounded-lg border text-xs font-semibold disabled:opacity-40">Next</button></div>
          </div>
        </div>
      )}
    </div>
  );
}
