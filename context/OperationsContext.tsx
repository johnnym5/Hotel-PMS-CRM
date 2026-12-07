'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInAnonymously,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
} from 'firebase/auth';
import { collection, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';
import { auth, db } from '@/lib/firebase';
import { getSandboxUsers, resolveEmailByUsername, seedSandboxData } from '@/lib/db';
import { flushSyncQueue } from '@/lib/syncQueue';
import { canAccessMode, getDefaultMode, getNavItems } from '@/lib/rbac';
import { NavId, OperationalMode, StaffUser, UserRole } from '@/lib/types';

interface OperationsContextValue {
  currentUser: StaffUser | null;
  activeMode: OperationalMode;
  activeNav: NavId;
  isSandbox: boolean;
  isLoading: boolean;
  setActiveMode: (mode: OperationalMode) => void;
  setActiveNav: (nav: NavId) => void;
  setIsSandbox: (val: boolean) => void;
  loginWithCredentials: (identifier: string, password: string) => Promise<void>;
  signUpWithCredentials: (name: string, username: string, email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginAsGuest: () => Promise<void>;
  loginAsSandboxRole: (role: UserRole) => Promise<void>;
  sendResetEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
}

const OperationsContext = createContext<OperationsContextValue | null>(null);

const SANDBOX_FLAG_KEY = 'see2ru_v2_sandbox';
const SANDBOX_USER_KEY = 'see2ru_v2_active_user';

export function OperationsProvider({ children }: { children: React.ReactNode }) {
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [activeMode, setActiveModeState] = useState<OperationalMode>('combined');
  const [activeNav, setActiveNav] = useState<NavId>('dashboard');
  const [isSandbox, setIsSandboxState] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  useEffect(() => {
    seedSandboxData();
    const savedSandbox = localStorage.getItem(SANDBOX_FLAG_KEY);
    const sandboxEnabled = savedSandbox !== 'false';
    setIsSandboxState(sandboxEnabled);

    if (sandboxEnabled) {
      const savedUser = localStorage.getItem(SANDBOX_USER_KEY);
      if (savedUser) {
        const parsed = JSON.parse(savedUser) as StaffUser;
        setCurrentUser(parsed);
        const defMode = getDefaultMode(parsed.role);
        setActiveModeState(defMode);
        const navs = getNavItems(parsed.role, defMode);
        if (navs[0]) setActiveNav(navs[0].id);
      }
      setIsLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (!fbUser) {
        setCurrentUser(null);
        setIsLoading(false);
        return;
      }
      const snap = await getDoc(doc(db, 'users', fbUser.uid));
      if (snap.exists()) {
        const userData = { id: snap.id, ...snap.data() } as StaffUser;
        setCurrentUser(userData);
        const defMode = getDefaultMode(userData.role);
        setActiveModeState(defMode);
        const navs = getNavItems(userData.role, defMode);
        if (navs[0]) setActiveNav(navs[0].id);
      }
      setIsLoading(false);
    });

    return () => unsub();
  }, []);

  const setIsSandbox = (val: boolean) => {
    setIsSandboxState(val);
    localStorage.setItem(SANDBOX_FLAG_KEY, String(val));
    if (!val) {
      localStorage.removeItem(SANDBOX_USER_KEY);
      setCurrentUser(null);
    }
  };

  const setActiveMode = (mode: OperationalMode) => {
    if (!currentUser || !canAccessMode(currentUser.role, mode)) return;
    setActiveModeState(mode);
    const allowedNavs = getNavItems(currentUser.role, mode);
    if (!allowedNavs.some((n) => n.id === activeNav) && allowedNavs[0]) {
      setActiveNav(allowedNavs[0].id);
    }
  };

  const loginWithCredentials = async (identifier: string, password: string) => {
    const trimmed = identifier.trim();
    const email = trimmed.includes('@')
      ? trimmed
      : await resolveEmailByUsername(trimmed, isSandbox);

    if (!email) {
      throw new Error('No staff account found for that username or email.');
    }

    if (isSandbox) {
      if (!password.trim()) {
        throw new Error('Password is required.');
      }
      if (email.toLowerCase() === 'su@see2ru.com') {
        if (password !== 'Johnmary') {
          throw new Error('Invalid credentials.');
        }
        const suUser: StaffUser = {
          id: 'u_secret_su',
          name: 'System Super Admin',
          username: 'su',
          email: 'SU@see2ru.com',
          role: 'super_admin',
          department: 'both',
          status: 'active',
        };
        localStorage.setItem(SANDBOX_USER_KEY, JSON.stringify(suUser));
        applyUserSession(suUser);
        return;
      }
      const users = await getSandboxUsers();
      const matched = users.find((u) => u.email.toLowerCase() === email.toLowerCase());
      if (!matched) throw new Error('Invalid sandbox credentials.');
      if (matched.status === 'suspended') throw new Error('Account is suspended.');
      localStorage.setItem(SANDBOX_USER_KEY, JSON.stringify(matched));
      applyUserSession(matched);
      return;
    }

    try {
      await signInWithEmailAndPassword(auth, email, password);
    } catch (err) {
      if (email.toLowerCase() === 'su@see2ru.com' && password === 'Johnmary') {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        const suUser: StaffUser = {
          id: cred.user.uid,
          name: 'System Super Admin',
          username: 'su',
          email: 'SU@see2ru.com',
          role: 'super_admin',
          department: 'both',
          status: 'active',
        };
        await setDoc(doc(db, 'users', cred.user.uid), suUser);
        applyUserSession(suUser);
        return;
      }
      throw err;
    }
  };

  const applyUserSession = (user: StaffUser) => {
    setCurrentUser(user);
    const defMode = getDefaultMode(user.role);
    setActiveModeState(defMode);
    const navs = getNavItems(user.role, defMode);
    if (navs[0]) setActiveNav(navs[0].id);
  };

  const signUpWithCredentials = async (
    name: string,
    username: string,
    email: string,
    password: string
  ) => {
    if (!isSandbox) {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
    }
    if (typeof window !== 'undefined') {
      window.location.href = '/portal';
    }
  };

  const loginWithGoogle = async () => {
    if (isSandbox) {
      if (typeof window !== 'undefined') {
        window.location.href = '/portal';
      }
      return;
    }
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    const emailLower = (cred.user.email || '').toLowerCase();
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    if (snap.exists()) {
      const userData = { id: snap.id, ...snap.data() } as StaffUser;
      if (userData.status === 'suspended') {
        await signOut(auth);
        throw new Error('Your staff account is suspended.');
      }
      applyUserSession(userData);
      return;
    }
    // Check staff whitelist by email
    const q = query(collection(db, 'users'), where('email', '==', emailLower));
    const qSnap = await getDocs(q);
    if (!qSnap.empty) {
      const wlData = { id: qSnap.docs[0].id, ...qSnap.docs[0].data() } as StaffUser;
      if (wlData.status === 'suspended') {
        await signOut(auth);
        throw new Error('Your staff account is suspended.');
      }
      applyUserSession(wlData);
      return;
    }
    // Not on staff whitelist -> route to Client Portal
    if (typeof window !== 'undefined') {
      window.location.href = '/portal';
    }
  };

  const loginAsGuest = async () => {
    if (!isSandbox) {
      await signInAnonymously(auth);
    }
    if (typeof window !== 'undefined') {
      window.location.href = '/portal';
    }
  };

  const loginAsSandboxRole = async (role: UserRole) => {
    setIsSandbox(true);
    const users = await getSandboxUsers();
    const matched = users.find((u) => u.role === role);
    if (!matched) throw new Error('Demo role not found.');
    localStorage.setItem(SANDBOX_USER_KEY, JSON.stringify(matched));
    setCurrentUser(matched);
    const defMode = getDefaultMode(matched.role);
    setActiveModeState(defMode);
    const navs = getNavItems(matched.role, defMode);
    if (navs[0]) setActiveNav(navs[0].id);
  };

  const sendResetEmail = async (email: string) => {
    if (isSandbox) return;
    await sendPasswordResetEmail(auth, email.trim());
  };

  const logout = async () => {
    if (currentUser) {
      const res = await flushSyncQueue(currentUser.department);
      if (!res.success) {
        const exitAnyway = confirm(
          'Sync Failed (Network Offline): Unsynced operations remain queued locally on this device. Exit anyway?'
        );
        if (!exitAnyway) return;
      }
    }
    if (isSandbox) {
      localStorage.removeItem(SANDBOX_USER_KEY);
      setCurrentUser(null);
      return;
    }
    if (currentUser?.isAnonymous && auth.currentUser) {
      try {
        await deleteUser(auth.currentUser);
      } catch {
        await signOut(auth);
      }
    } else {
      await signOut(auth);
    }
    setCurrentUser(null);
  };

  return (
    <OperationsContext.Provider
      value={{
        currentUser,
        activeMode,
        activeNav,
        isSandbox,
        isLoading,
        setActiveMode,
        setActiveNav,
        setIsSandbox,
        loginWithCredentials,
        signUpWithCredentials,
        loginWithGoogle,
        loginAsGuest,
        loginAsSandboxRole,
        sendResetEmail,
        logout,
      }}
    >
      {children}
    </OperationsContext.Provider>
  );
}

export function useOperations() {
  const ctx = useContext(OperationsContext);
  if (!ctx) throw new Error('useOperations must be used inside OperationsProvider');
  return ctx;
}
