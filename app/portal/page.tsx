'use client';

import React, { useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInAnonymously } from 'firebase/auth';
import { auth } from '@/lib/firebase';
import { startBackoffPolling } from '@/lib/backoffPolling';
import Link from 'next/link';
import { motion, AnimatePresence } from 'motion/react';
import { GuestShell } from '@/components/portal/GuestShell';
import { useOperations } from '@/context/OperationsContext';
import {
  ArrowLeft,
  BedDouble,
  Bell,
  CheckCircle2,
  Clock,
  CreditCard,
  ChevronLeft,
  ChevronRight,
  History as HistoryIcon,
  Landmark,
  Banknote,
  LogOut,
  Minus,
  Plus,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Trash2,
  Wine,
  XCircle,
} from 'lucide-react';
import {
  fetchPublicCatalogData,
  claimGuestUsername,
  fetchNotifications,
  fetchPortalOrders,
  fetchGuestPortalOrderHistory,
  getPortalBankSettings,
  getGuestAuthProfile,
  markNotificationRead,
  pushNotification,
  seedSandboxData,
  sanitizeGuestText,
  submitPortalOrder,
} from '@/lib/db';
import { OperationsProvider } from '@/context/OperationsContext';
import {
  AppNotification,
  BankSettings,
  CatalogCategory,
  CatalogItem,
  PortalOrder,
  Room,
} from '@/lib/types';

const HOTEL_ADDONS = [
  { id: 'addon_breakfast', name: 'Continental Breakfast', price: 12500 },
  { id: 'addon_shuttle', name: 'Airport Shuttle Pickup', price: 20000 },
  { id: 'addon_late', name: 'Late Checkout', price: 25000 },
  { id: 'addon_laundry', name: 'Express Laundry Bag', price: 8500 },
];

const GUEST_HISTORY_PAGE_SIZE = 5;

function waitForInitialAuthState(): Promise<boolean> {
  return new Promise((resolve) => {
    let unsubscribe = () => {};
    unsubscribe = onAuthStateChanged(auth, (user) => {
      unsubscribe();
      resolve(Boolean(user));
    });
  });
}

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function PublicPortalContent() {
  const { currentUser, logout, isLoading, authError, authRedirecting } = useOperations();
  const [mode, setMode] = useState<'hotel' | 'lounge' | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [bank, setBank] = useState<BankSettings | null>(null);

  const [cart, setCart] = useState<{ item: CatalogItem; qty: number }[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<Room | null>(null);
  const [checkInDate, setCheckInDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [nights, setNights] = useState(1);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [specialRequest, setSpecialRequest] = useState('');
  const [notifs, setNotifs] = useState<AppNotification[]>([]);
  const [notifOpen, setNotifOpen] = useState(false);

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerLocation, setCustomerLocation] = useState('');
  const [guestUsername, setGuestUsername] = useState('');
  const [needsGuestUsername, setNeedsGuestUsername] = useState(false);
  const [showGuestUsernameSetup, setShowGuestUsernameSetup] = useState(false);
  const [guestNeedsPassword, setGuestNeedsPassword] = useState(false);
  const [guestUsernameDraft, setGuestUsernameDraft] = useState('');
  const [guestPasswordDraft, setGuestPasswordDraft] = useState('');
  const [guestPasswordConfirm, setGuestPasswordConfirm] = useState('');
  const [guestUsernameError, setGuestUsernameError] = useState('');
  const [savingGuestUsername, setSavingGuestUsername] = useState(false);
  const [tableOrDates, setTableOrDates] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'transfer' | 'pos' | 'cash'>('transfer');
  const [submitError, setSubmitError] = useState('');
  const [portalLoadError, setPortalLoadError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const submitAttemptIdRef = useRef<string | null>(null);
  const [activeOrder, setActiveOrder] = useState<PortalOrder | null>(null);
  const [history, setHistory] = useState<PortalOrder[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyError, setHistoryError] = useState('');
  const [historyPage, setHistoryPage] = useState(0);

  const isSandbox = false;

  useEffect(() => {
    if (isLoading || authRedirecting || authError) return;
    const initialisePortal = async () => {
      try {
        // Firebase restores persisted Google/email sessions asynchronously. Wait for
        // that initial state before creating a new anonymous user for signed-out guests.
        const hasExistingSession = await waitForInitialAuthState();
        if (!hasExistingSession) await signInAnonymously(auth);
        const guestProfile = await getGuestAuthProfile();
        if (guestProfile) {
          setGuestUsername(guestProfile.username);
        } else {
          const user = auth.currentUser;
          const canHaveUsername = Boolean(user && !user.isAnonymous);
          const hasPassword = Boolean(user?.providerData.some((provider) => provider.providerId === 'password'));
          setNeedsGuestUsername(canHaveUsername);
          setGuestNeedsPassword(canHaveUsername && !hasPassword);
        }
        seedSandboxData();
        if (typeof window !== 'undefined') {
          const savedName = localStorage.getItem('innsphere_v2_remembered_user');
          const googleName = auth.currentUser?.displayName?.trim();
          if (googleName) setCustomerName(googleName);
          else if (savedName && !savedName.includes('@')) setCustomerName(savedName);
        }
        const [publicData, publicBank] = await Promise.all([
          fetchPublicCatalogData(isSandbox),
          getPortalBankSettings(isSandbox),
        ]);
        setRooms(publicData.rooms.filter((r) => r.status === 'available'));
        setCategories(publicData.categories.filter((c) => c.department === 'lounge'));
        setCatalog(publicData.catalog.filter((i) => i.department === 'lounge' && i.isAvailable !== false && (i.stockQty ?? 1) > 0));
        setBank(publicBank);
      } catch (error) {
        console.error('Unable to initialise the guest portal:', error);
        setPortalLoadError('We could not load room, menu, or payment information. Check your connection and refresh to retry.');
      }
    };
    void initialisePortal();
  }, [isLoading, authError, authRedirecting]);

  const guestUid = auth.currentUser?.uid;

  useEffect(() => {
    if (!activeOrder || activeOrder.status !== 'pending' || !guestUid) return;
    return startBackoffPolling(async () => {
      try {
        const orders = await fetchPortalOrders(isSandbox);
        const updated = orders.find((o) => o.id === activeOrder.id);
        if (updated) setActiveOrder(updated);
      } catch (error) {
        console.error('Unable to refresh the guest order:', error);
        setPortalLoadError('Your latest order status could not be refreshed. Check your connection and retry.');
        throw error;
      }
    });
  }, [activeOrder, guestUid, isSandbox]);

  useEffect(() => {
    if (!guestUid) return;
    const loadNotifs = async () => {
      try {
        setNotifs(await fetchNotifications('guest', isSandbox));
      } catch (error) {
        console.error('Unable to load guest notifications:', error);
        setPortalLoadError('Notifications could not be loaded. Check your connection and refresh to retry.');
        throw error;
      }
    };
    void loadNotifs();
    return startBackoffPolling(loadNotifs);
  }, [guestUid, isSandbox]);

  const addToCart = (item: CatalogItem) => {
    setCart((prev) => {
      const found = prev.find((c) => c.item.id === item.id);
      if (found) return prev.map((c) => (c.item.id === item.id ? { ...c, qty: c.qty + 1 } : c));
      return [...prev, { item, qty: 1 }];
    });
  };

  const updateCartQty = (itemId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.item.id === itemId ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const addonsTotal = HOTEL_ADDONS.filter((a) => selectedAddons.includes(a.id)).reduce(
    (s, a) => s + a.price,
    0
  );
  const hotelTotal = selectedRoom ? selectedRoom.rate * nights + addonsTotal : 0;
  const cartTotal = cart.reduce((s, c) => s + c.item.price * c.qty, 0);
  const orderAmount = mode === 'hotel' ? hotelTotal : cartTotal;

  const isHotel = mode === 'hotel';
  const accentBg = isHotel ? 'bg-blue-600 hover:bg-blue-700' : 'bg-rose-600 hover:bg-rose-700';
  const accentText = isHotel ? 'text-blue-600 dark:text-blue-400' : 'text-rose-600 dark:text-rose-400';
  const accentBorder = isHotel ? 'border-blue-600' : 'border-rose-600';
  const accentSoft = isHotel
    ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300'
    : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!mode || orderAmount <= 0 || submitLockRef.current) return;
    const safeName = sanitizeGuestText(customerName, 80);
    const safePhone = sanitizeGuestText(customerPhone, 30);
    const safeLocation = sanitizeGuestText(customerLocation, 160);
    const safeTable = sanitizeGuestText(tableOrDates, 100);
    const safeSpecialRequest = sanitizeGuestText(specialRequest, 240);
    if (safeName.length < 2 || safePhone.length < 5 || (mode === 'hotel' && !safeLocation)) {
      setSubmitError('Enter a valid name and phone number, and add your location for a room booking.');
      return;
    }
    submitLockRef.current = true;
    setSubmitError('');
    setIsSubmitting(true);
    const addonNames = HOTEL_ADDONS.filter((a) => selectedAddons.includes(a.id)).map((a) => a.name);
    const order: PortalOrder = {
      id: submitAttemptIdRef.current ?? `po_${crypto.randomUUID()}`,
      department: mode,
      type: mode === 'hotel' ? 'hotel_booking' : 'lounge_order',
      roomId: mode === 'hotel' ? selectedRoom?.id : undefined,
      checkInDate: mode === 'hotel' ? checkInDate : undefined,
      nights: mode === 'hotel' ? nights : undefined,
      addonIds: mode === 'hotel' ? selectedAddons : undefined,
      itemQuantities: mode === 'lounge' ? cart.map((c) => ({ itemId: c.item.id, quantity: c.qty })) : undefined,
      customerName: safeName,
      customerPhone: safePhone,
      ...(mode === 'hotel' ? { customerLocation: safeLocation } : {}),
      tableOrRoom:
        mode === 'hotel'
          ? `Room ${selectedRoom?.number ?? ''} (${checkInDate}, ${nights} Night${nights > 1 ? 's' : ''})`
          : safeTable || 'Lounge Table',
      itemsSummary:
        mode === 'hotel'
          ? `${selectedRoom?.type ?? 'Room'}${addonNames.length ? ` + ${addonNames.join(', ')}` : ''}${safeSpecialRequest ? ` (${safeSpecialRequest})` : ''}`
          : cart.map((c) => `${c.qty}x ${c.item.name}`).join(', '),
      amount: orderAmount,
      paymentMethod,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    submitAttemptIdRef.current = order.id;
    let savedOrder: PortalOrder;
    try {
      savedOrder = await submitPortalOrder(order, isSandbox);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not submit your booking. Please try again.');
      setIsSubmitting(false);
      submitLockRef.current = false;
      return;
    }
    try {
      await pushNotification(
        { recipient: 'guest', title: 'Payment Pending', message: `Your payment of ${fmt(savedOrder.amount)} is pending staff confirmation.` },
        isSandbox
      );
    } catch { /* The order is already saved; notification delivery must not invite a duplicate retry. */ }
    const nextHist = [savedOrder, ...history.filter((item) => item.id !== savedOrder.id)];
    setHistory(nextHist);
    setActiveOrder(savedOrder);
    setCart([]);
    setSelectedRoom(null);
    setSelectedAddons([]);
    setSpecialRequest('');
    submitAttemptIdRef.current = null;
    submitLockRef.current = false;
    setIsSubmitting(false);
  };

  const handleSaveGuestUsername = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingGuestUsername) return;
    setGuestUsernameError('');
    if (guestNeedsPassword && guestPasswordDraft !== guestPasswordConfirm) {
      setGuestUsernameError('The passwords do not match.');
      return;
    }
    setSavingGuestUsername(true);
    try {
      await claimGuestUsername(guestUsernameDraft, guestNeedsPassword ? guestPasswordDraft : undefined);
      setGuestUsername(guestUsernameDraft.trim().replace(/^@/, '').toLowerCase());
      setNeedsGuestUsername(false);
      setShowGuestUsernameSetup(false);
      setGuestUsernameDraft('');
      setGuestPasswordDraft('');
      setGuestPasswordConfirm('');
    } catch (error) {
      setGuestUsernameError(error instanceof Error ? error.message : 'Could not save your username.');
    } finally {
      setSavingGuestUsername(false);
    }
  };

  const handleOrderAgain = async (prevOrder: PortalOrder) => {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitError('');
    setIsSubmitting(true);
    const orderId = submitAttemptIdRef.current ?? `po_${crypto.randomUUID()}`;
    submitAttemptIdRef.current = orderId;
    const order: PortalOrder = {
      ...prevOrder,
      id: orderId,
      status: 'pending',
      createdAt: new Date().toISOString(),
    };
    try {
      const savedOrder = await submitPortalOrder(order, isSandbox);
      try {
        await pushNotification({ recipient: 'guest', title: 'Payment Pending', message: `Your payment of ${fmt(savedOrder.amount)} is pending staff confirmation.` }, isSandbox);
      } catch { /* Keep the saved order as the source of truth. */ }
      setActiveOrder(savedOrder);
      submitAttemptIdRef.current = null;
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Could not submit the order again.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const fmt = (n: number) => `₦${n.toLocaleString('en-NG')}`;
  const lastLoungeOrder = history.find((h) => h.department === 'lounge');
  const historyPageCount = Math.max(1, Math.ceil(history.length / GUEST_HISTORY_PAGE_SIZE));
  const pagedHistory = history.slice(
    historyPage * GUEST_HISTORY_PAGE_SIZE,
    (historyPage + 1) * GUEST_HISTORY_PAGE_SIZE
  );
  const openGuestHistory = async () => {
    setHistoryOpen(true);
    setHistoryPage(0);
    setHistoryLoading(true);
    setHistoryError('');
    try {
      const orders = await fetchGuestPortalOrderHistory();
      setHistory(orders);
    } catch (error) {
      console.error('Unable to load guest order history:', error);
      setHistoryError('Your order history could not be loaded. Check your connection and try again.');
    } finally {
      setHistoryLoading(false);
    }
  };

  if (isLoading || authRedirecting) {
    return <div className="min-h-screen flex items-center justify-center bg-slate-950"><div className="h-8 w-8 rounded-full border-4 border-orange-500 border-t-transparent animate-spin" /></div>;
  }
  if (authError) {
    return <main className="min-h-screen flex items-center justify-center bg-slate-950 p-4 text-white"><section className="max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center"><h1 className="text-lg font-bold">We couldn’t verify your session</h1><p role="alert" className="mt-2 text-sm text-slate-300">{authError}</p><Link href="/" className="mt-5 inline-flex rounded-lg bg-orange-600 px-4 py-2 text-sm font-semibold">Return to sign in</Link></section></main>;
  }

  return (
    <GuestShell
      step={activeOrder ? 4 : mode ? 2 : 1}
      totalSteps={4}
      eyebrow={activeOrder ? 'STEP 4 OF 4' : mode ? 'STEP 2 OF 4' : 'WELCOME'}
      title={historyOpen ? 'Your History' :
        activeOrder
          ? activeOrder.status === 'pending'
            ? 'Request Received'
            : activeOrder.status === 'denied'
              ? 'Payment Not Confirmed'
              : 'Order Confirmed'
          : mode === 'hotel'
          ? 'Book Your Stay'
          : mode === 'lounge'
          ? 'Lounge & Room Service'
          : 'SEE2RU Guest Portal'
      }
      onBack={historyOpen ? () => setHistoryOpen(false) : mode ? () => setMode(null) : undefined}
      rightSlot={
        <div className="flex items-center gap-2 relative">
          {!activeOrder && !historyOpen && !mode && (
            <button
              type="button"
              onClick={() => void openGuestHistory()}
              aria-label="View order history"
              title="Order history"
              className="w-[38px] h-[38px] rounded-full border border-[#E6DDCE] dark:border-[#26304F] bg-[#FFFFFF] dark:bg-[#141A33] flex items-center justify-center text-[#16181D] dark:text-white hover:border-[#FF5A1F] transition-colors"
            >
              <HistoryIcon className="h-4 w-4" />
            </button>
          )}
          {activeOrder && (
            <button
              type="button"
              onClick={() => setActiveOrder(null)}
              aria-label="Back to ordering"
              title="Back to ordering"
              className="w-[38px] h-[38px] rounded-full border border-[#E6DDCE] dark:border-[#26304F] bg-[#FFFFFF] dark:bg-[#141A33] flex items-center justify-center text-[#16181D] dark:text-white hover:border-[#FF5A1F] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="relative">
            <button
              type="button"
              onClick={() => setNotifOpen((o) => !o)}
              aria-label="Guest notifications"
              className="relative w-[38px] h-[38px] rounded-full border border-[#E6DDCE] dark:border-[#26304F] bg-[#FFFFFF] dark:bg-[#141A33] flex items-center justify-center hover:border-[#FF5A1F] transition-colors"
            >
              <Bell className="h-4 w-4 text-[#16181D] dark:text-white" />
              {notifs.some((n) => !n.read) && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-[#FF5A1F]" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 top-12 w-72 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-3 space-y-2 z-50">
                <p className="text-xs font-bold text-[#16181D] dark:text-white">Notifications</p>
                <div className="max-h-60 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {notifs.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">No notifications</p>
                  ) : (
                    notifs.map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={async () => {
                          await markNotificationRead(n.id, isSandbox);
                          setNotifs((prev) =>
                            prev.map((x) => (x.id === n.id ? { ...x, read: true } : x))
                          );
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left py-2 px-2 rounded-lg text-xs ${
                          n.read ? 'opacity-60' : 'bg-emerald-50/50 dark:bg-emerald-950/20'
                        }`}
                      >
                        <p className="font-bold text-slate-800 dark:text-slate-100">{n.title}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{n.message}</p>
                      </button>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => logout()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#E6DDCE] dark:border-[#26304F] bg-[#FFFFFF] dark:bg-[#141A33] text-xs font-semibold text-[#16181D] dark:text-white hover:border-[#FF5A1F] hover:text-[#C2410C] dark:hover:text-[#FF8A5B] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      }
    >
      <div className="text-[#16181D] dark:text-[#FBF9F5]">

      <main className="max-w-5xl mx-auto p-4 sm:p-8 space-y-6">
        {portalLoadError && <div role="alert" className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between"><p>{portalLoadError}</p><button type="button" onClick={() => window.location.reload()} className="shrink-0 rounded-lg bg-amber-900 px-3 py-2 font-semibold text-white">Retry</button></div>}
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight">
            {getGreeting()}, {customerName.trim() || auth.currentUser?.displayName?.trim() || currentUser?.name || 'Guest'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {historyOpen ? 'Your recent hotel bookings and lounge orders.' : !mode
              ? 'Where can we serve you today?'
              : mode === 'lounge'
              ? "This is what's on the menu today."
              : 'These are the available rooms.'}
          </p>
        </div>

        {needsGuestUsername && !showGuestUsernameSetup && <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
          <div><h2 className="text-sm font-bold">Google sign-in is ready to use</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Username and password setup is optional. You can keep signing in with Google.</p></div>
          <button type="button" onClick={() => setShowGuestUsernameSetup(true)} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800">Set up username sign-in</button>
        </div>}
        {needsGuestUsername && showGuestUsernameSetup && <form onSubmit={handleSaveGuestUsername} className="rounded-2xl border border-orange-200 bg-orange-50 p-4 dark:border-orange-900/50 dark:bg-orange-950/20">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-bold">Add a username for faster sign-in</h2>
              <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">You can still sign in with your email. Choose a unique username for next time.{guestNeedsPassword ? ' Add a password so username sign-in works for your Google account too.' : ''}</p>
              <label className="mt-3 block text-xs font-semibold" htmlFor="guest-username">Username</label>
              <input id="guest-username" type="text" required minLength={3} maxLength={30} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,29}" autoComplete="username" autoCapitalize="none" spellCheck={false} value={guestUsernameDraft} onChange={(event) => setGuestUsernameDraft(event.target.value.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 30))} placeholder="e.g. jane.doe" className="mt-1 w-full max-w-sm rounded-lg border border-orange-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" />
              {guestNeedsPassword && <div className="mt-3 grid max-w-sm gap-2 sm:grid-cols-2"><label className="text-xs font-semibold">Create password<input type="password" required minLength={6} autoComplete="new-password" value={guestPasswordDraft} onChange={(event) => setGuestPasswordDraft(event.target.value)} className="mt-1 w-full rounded-lg border border-orange-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" /></label><label className="text-xs font-semibold">Confirm password<input type="password" required minLength={6} autoComplete="new-password" value={guestPasswordConfirm} onChange={(event) => setGuestPasswordConfirm(event.target.value)} className="mt-1 w-full rounded-lg border border-orange-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900" /></label></div>}
              {guestUsernameError && <p role="alert" className="mt-2 text-xs text-rose-700 dark:text-rose-300">{guestUsernameError}</p>}
            </div>
            <div className="flex shrink-0 gap-2"><button type="button" onClick={() => setShowGuestUsernameSetup(false)} className="min-h-10 rounded-lg border border-orange-300 px-3 py-2 text-xs font-semibold dark:border-orange-900">Cancel</button><button type="submit" disabled={savingGuestUsername} className="min-h-10 rounded-lg bg-orange-600 px-4 py-2 text-xs font-bold text-white hover:bg-orange-700 disabled:opacity-50">{savingGuestUsername ? 'Saving…' : 'Save username'}</button></div>
          </div>
        </form>}
        {guestUsername && <p className="-mt-3 text-[11px] text-slate-500 dark:text-slate-400">Signed in as <span className="font-semibold">@{guestUsername}</span></p>}

        <AnimatePresence mode="wait">
          {historyOpen ? (
            <motion.section
              key="history"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="space-y-3"
              aria-label="Order and booking history"
            >
              {historyLoading ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">Loading your history…</div>
              ) : historyError ? (
                <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800 dark:border-rose-900 dark:bg-rose-950/30 dark:text-rose-200" role="alert">
                  <p>{historyError}</p>
                  <button type="button" onClick={() => void openGuestHistory()} className="mt-3 rounded-lg bg-rose-700 px-3 py-2 text-xs font-semibold text-white">Try again</button>
                </div>
              ) : history.length === 0 ? (
                <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-slate-900">
                  <HistoryIcon className="mx-auto h-8 w-8 text-slate-400" />
                  <h2 className="mt-3 text-base font-bold">No orders yet</h2>
                  <p className="mt-1 text-xs text-slate-500">Your hotel bookings and lounge orders will appear here.</p>
                  <button type="button" onClick={() => setHistoryOpen(false)} className="mt-4 rounded-lg bg-orange-600 px-4 py-2 text-xs font-semibold text-white">Browse hotel and lounge</button>
                </div>
              ) : (
                <>
                  {pagedHistory.map((order) => (
                    <button
                      key={order.id}
                      type="button"
                      onClick={() => { setActiveOrder(order); setHistoryOpen(false); }}
                      className="w-full rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-orange-400 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-orange-500"
                    >
                      <span className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-sm font-bold">{order.department === 'hotel' ? 'Hotel booking' : 'Lounge order'}</span>
                        <span className={`rounded-full px-2.5 py-1 text-[10px] font-bold uppercase ${order.status === 'paid' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300' : order.status === 'denied' ? 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300' : 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300'}`}>{order.status}</span>
                      </span>
                      <span className="mt-2 block text-xs text-slate-600 dark:text-slate-300">{order.itemsSummary || order.tableOrRoom}</span>
                      <span className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span>{new Date(order.createdAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })} · {order.paymentMethod.toUpperCase()}</span>
                        <strong className="text-sm text-slate-900 dark:text-white">{fmt(order.amount)}</strong>
                      </span>
                    </button>
                  ))}
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
                    <button type="button" disabled={historyPage === 0} onClick={() => setHistoryPage((page) => Math.max(0, page - 1))} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40"><ChevronLeft className="h-4 w-4" />Previous</button>
                    <span className="text-xs text-slate-500">Page {historyPage + 1} of {historyPageCount} · {history.length} records</span>
                    <button type="button" disabled={historyPage + 1 >= historyPageCount} onClick={() => setHistoryPage((page) => Math.min(historyPageCount - 1, page + 1))} className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-semibold disabled:cursor-not-allowed disabled:opacity-40">Next<ChevronRight className="h-4 w-4" /></button>
                  </div>
                </>
              )}
            </motion.section>
          ) : activeOrder ? (
            <motion.div
              key="status"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0 }}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 max-w-lg mx-auto text-center space-y-4"
            >
              {activeOrder.status === 'pending' && (
                <>
                  <Clock className="h-10 w-10 text-amber-500 mx-auto animate-pulse" />
                  <h2 className="text-lg font-bold">Payment Pending Staff Confirmation</h2>
                  <p className="text-xs text-slate-500">
                    Verifying your <strong>{activeOrder.paymentMethod.toUpperCase()}</strong>{' '}
                    payment of <strong>{fmt(activeOrder.amount)}</strong>.
                  </p>
                </>
              )}
              {activeOrder.status === 'paid' && (
                <>
                  <CheckCircle2 className="h-10 w-10 text-emerald-600 mx-auto" />
                  <h2 className="text-lg font-bold text-emerald-600">Payment Confirmed (Paid)</h2>
                  <p className="text-xs text-slate-500">
                    Thank you, {activeOrder.customerName}! Your {activeOrder.tableOrRoom} is
                    confirmed.
                  </p>
                </>
              )}
              {activeOrder.status === 'denied' && (
                <>
                  <XCircle className="h-10 w-10 text-rose-600 mx-auto" />
                  <h2 className="text-lg font-bold text-rose-600">Payment Not Received (Denied)</h2>
                  <p className="text-xs text-slate-500">
                    Staff could not confirm {fmt(activeOrder.amount)}. Please check with the
                    counter.
                  </p>
                </>
              )}
              <button
                type="button"
                onClick={() => setActiveOrder(null)}
                className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-700 text-white text-xs font-semibold"
              >
                Place Another Order / Booking
              </button>
            </motion.div>
          ) : !mode ? (
            <motion.div
              key="picker"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2"
            >
              <button
                type="button"
                onClick={() => setMode('lounge')}
                className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-rose-500 p-6 text-left space-y-3 transition shadow-sm"
              >
                <div className="h-11 w-11 rounded-xl bg-rose-50 dark:bg-rose-950/50 text-rose-600 flex items-center justify-center">
                  <Wine className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Lounge &amp; Bar</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    Browse today&apos;s menu, VIP bottles, grills, and order to your table.
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setMode('hotel')}
                className="group rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 p-6 text-left space-y-3 transition shadow-sm"
              >
                <div className="h-11 w-11 rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-600 flex items-center justify-center">
                  <BedDouble className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold">Hotel Stay</h2>
                  <p className="text-xs text-slate-500 mt-1">
                    View available rooms, pick your nights, and add room service or extras.
                  </p>
                </div>
              </button>
            </motion.div>
          ) : (
            <motion.div
              key={mode}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              className="grid grid-cols-1 lg:grid-cols-3 gap-6"
            >
              <div className="lg:col-span-2 space-y-5">
                {mode === 'lounge' && lastLoungeOrder && (
                  <div className="rounded-2xl bg-rose-50/70 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" /> Wanna go for your usual?
                      </p>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        {lastLoungeOrder.itemsSummary} • {fmt(lastLoungeOrder.amount)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOrderAgain(lastLoungeOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Order Again
                    </button>
                  </div>
                )}

                {mode === 'lounge' ? (
                  categories.map((cat) => (
                    <div key={cat.id} className="space-y-2">
                      <h3 className="text-xs font-bold text-slate-500 uppercase">{cat.name}</h3>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {catalog
                          .filter((i) => i.categoryId === cat.id)
                          .map((item) => (
                            <div
                              key={item.id}
                              className="p-3.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                            >
                              <div>
                                <p className="text-sm font-semibold">{item.name}</p>
                                <p className={`text-xs font-bold tabular-nums ${accentText}`}>
                                  {fmt(item.price)}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => addToCart(item)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${accentSoft}`}
                              >
                                + Add
                              </button>
                            </div>
                          ))}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="space-y-5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {rooms.map((r) => (
                        <button
                          key={r.id}
                          type="button"
                          onClick={() => setSelectedRoom(r)}
                          className={`p-4 rounded-2xl border text-left transition ${
                            selectedRoom?.id === r.id
                              ? `${accentSoft} ${accentBorder}`
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <p className="text-sm font-bold">Room {r.number}</p>
                          <p className="text-xs text-slate-500">{r.type}</p>
                          <p className={`text-sm font-extrabold mt-2 tabular-nums ${accentText}`}>
                            {fmt(r.rate)} / night
                          </p>
                        </button>
                      ))}
                    </div>

                    {selectedRoom && (
                      <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 space-y-4">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs font-bold mb-1">Check-In Date</label>
                            <input
                              type="date"
                              value={checkInDate}
                              onChange={(e) => setCheckInDate(e.target.value)}
                              className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                            />
                          </div>
                          <div className="flex items-center justify-between sm:justify-end gap-3 pt-4 sm:pt-0">
                            <span className="text-xs font-bold">Nights</span>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => setNights((n) => Math.max(1, n - 1))}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="text-sm font-bold tabular-nums">{nights}</span>
                              <button
                                type="button"
                                onClick={() => setNights((n) => n + 1)}
                                className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="space-y-2">
                          <p className="text-xs font-bold">Add-ons &amp; Room Service</p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {HOTEL_ADDONS.map((a) => {
                              const active = selectedAddons.includes(a.id);
                              return (
                                <button
                                  key={a.id}
                                  type="button"
                                  onClick={() => toggleAddon(a.id)}
                                  className={`p-2.5 rounded-xl border text-left text-xs flex justify-between items-center ${
                                    active
                                      ? `${accentSoft} ${accentBorder}`
                                      : 'border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <span className="font-semibold">{a.name}</span>
                                  <span className="tabular-nums">+{fmt(a.price)}</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>

                        <input
                          type="text"
                          maxLength={240}
                          value={specialRequest}
                          onChange={(e) => setSpecialRequest(e.target.value)}
                          placeholder="Any special requests? (e.g. extra pillows, quiet wing)"
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* How do you want to pay? */}
              <form
                onSubmit={handleSubmit}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 h-fit"
              >
                <h3 className="text-sm font-bold flex items-center gap-1.5">
                  <ShoppingBag className={`h-4 w-4 ${accentText}`} />
                  How do you want to pay?
                </h3>

                <input
                  type="text"
                  required
                  maxLength={80}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your Full Name *"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                {mode === 'hotel' && <input type="text" required maxLength={160} value={customerLocation} onChange={(e) => setCustomerLocation(e.target.value)} placeholder="Your Location / Address *" className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800" />}
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="Phone Number *"
                  className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
                {mode === 'lounge' && (
                  <input
                    type="text"
                    maxLength={100}
                    value={tableOrDates}
                    onChange={(e) => setTableOrDates(e.target.value)}
                    placeholder="Table / VIP Booth #"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                )}
                {submitError && <p role="alert" className="text-xs text-rose-600 dark:text-rose-400">{submitError}</p>}

                <div className="grid grid-cols-3 gap-1.5">
                  {[
                    { id: 'transfer', label: 'Transfer', icon: Landmark },
                    { id: 'pos', label: 'POS', icon: CreditCard },
                    { id: 'cash', label: 'Cash', icon: Banknote },
                  ].map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setPaymentMethod(id as 'transfer' | 'pos' | 'cash')}
                      className={`p-2 rounded-lg border text-xs font-semibold flex flex-col items-center gap-1 transition ${
                        paymentMethod === id
                          ? `${accentBg} text-white ${accentBorder}`
                          : 'border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>

                {paymentMethod === 'transfer' && bank && (
                  <div className="rounded-xl bg-slate-50 dark:bg-slate-800 p-3 text-xs space-y-1">
                    <p className="font-bold">{bank.bankName}</p>
                    <p className={`font-mono text-sm font-extrabold ${accentText}`}>
                      {bank.accountNumber}
                    </p>
                    <p className="text-slate-500">{bank.accountName}</p>
                  </div>
                )}

                {mode === 'lounge' && (
                  <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                    <p className="text-xs font-bold">Your Order ({cart.reduce((s, c) => s + c.qty, 0)})</p>
                    {cart.length === 0 ? (
                      <p className="text-[11px] text-slate-400">No items in cart yet.</p>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {cart.map((c) => (
                          <div key={c.item.id} className="flex items-center justify-between gap-2 text-xs">
                            <span className="truncate flex-1">{c.item.name}</span>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => updateCartQty(c.item.id, -1)}
                                className="p-1 rounded border border-slate-200 dark:border-slate-700"
                              >
                                <Minus className="h-3 w-3" />
                              </button>
                              <span className="w-5 text-center font-bold tabular-nums">{c.qty}</span>
                              <button
                                type="button"
                                onClick={() => updateCartQty(c.item.id, 1)}
                                className="p-1 rounded border border-slate-200 dark:border-slate-700"
                              >
                                <Plus className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => updateCartQty(c.item.id, -c.qty)}
                                className="p-1 text-rose-500"
                                title="Remove"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="border-t border-slate-200 dark:border-slate-800 pt-3 flex justify-between text-sm font-bold">
                  <span>Total</span>
                  <span className="tabular-nums">{fmt(orderAmount)}</span>
                </div>

                <button
                  type="submit"
                  disabled={orderAmount <= 0 || isSubmitting}
                  className={`w-full py-2.5 rounded-lg text-white text-xs font-semibold disabled:opacity-40 transition ${accentBg}`}
                >
                  {isSubmitting ? 'Submitting…' : 'Submit &amp; Notify Staff'}
                </button>
              </form>
            </motion.div>
          )}
        </AnimatePresence>
      </main>
      </div>
    </GuestShell>
  );
}

export default function PublicPortalPage() {
  return (
    <OperationsProvider audience="guest">
      <PublicPortalContent />
    </OperationsProvider>
  );
}
