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
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, firebaseConfigStatus } from '@/lib/firebase';
import { claimGuestUsername, ensureStaffUsernameLookup, getSandboxUsers, resolveUsernameLogin, seedSandboxData } from '@/lib/db';
import { normalizeUsername } from '@/lib/authUsername';
import { flushSyncQueue } from '@/lib/syncQueue';
import { canAccessMode, getDefaultMode, getNavItems } from '@/lib/rbac';
import { AuthAudience, getAuthAudienceDecision } from '@/lib/authAudience';
import { NavId, OperationalMode, StaffUser, UserRole } from '@/lib/types';

interface OperationsContextValue {
  currentUser: StaffUser | null;
  activeMode: OperationalMode;
  activeNav: NavId;
  isSandbox: boolean;
  isLoading: boolean;
  authAudience: AuthAudience;
  authError: string | null;
  authRedirecting: boolean;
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
const PENDING_GUEST_SIGNUP_KEY = 'see2ru_v2_pending_guest_username_signup';

export function OperationsProvider({ children, audience }: { children: React.ReactNode; audience: AuthAudience }) {
  const [currentUser, setCurrentUser] = useState<StaffUser | null>(null);
  const [activeMode, setActiveModeState] = useState<OperationalMode>('combined');
  const [activeNav, setActiveNav] = useState<NavId>('dashboard');
  const [isSandbox, setIsSandboxState] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authRedirecting, setAuthRedirecting] = useState(false);
  const requireFirebaseConfiguration = () => {
    if (!firebaseConfigStatus.configured) throw new Error(`Firebase setup is incomplete: ${firebaseConfigStatus.missingFields.join(', ')}.`);
  };

  useEffect(() => {
    seedSandboxData();
    const savedSandbox = localStorage.getItem(SANDBOX_FLAG_KEY);
    const sandboxEnabled = audience === 'staff' && savedSandbox === 'true';
    setIsSandboxState(sandboxEnabled);

    if (sandboxEnabled && audience === 'staff') {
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

    if (!firebaseConfigStatus.configured) {
      setAuthError(`This property is not configured. Set the required Firebase values: ${firebaseConfigStatus.missingFields.join(', ')}.`);
      setIsLoading(false);
      return;
    }

    let authChangeVersion = 0;
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      const version = ++authChangeVersion;
      if (!fbUser) {
        setCurrentUser(null);
        if (version === authChangeVersion) setIsLoading(false);
        return;
      }
      try {
        const snap = await getDoc(doc(db, 'users', fbUser.uid));
        if (version !== authChangeVersion) return;
        let userData = snap.exists() ? ({ id: snap.id, ...snap.data() } as StaffUser) : null;
        const decision = getAuthAudienceDecision(audience, userData);
        if (decision === 'allow' && audience === 'staff' && userData) {
          setAuthError(null);
          applyUserSession(userData);
          void ensureStaffUsernameLookup(userData).catch((error) => {
            console.warn('Could not refresh the staff username lookup:', error);
          });
        } else if (decision === 'allow' && audience === 'guest') {
          setCurrentUser(null);
          setAuthError(null);
          const completingGuestSignup = typeof window !== 'undefined'
            && window.sessionStorage.getItem(PENDING_GUEST_SIGNUP_KEY) === 'true';
          if (typeof window !== 'undefined' && window.location.pathname === '/' && !completingGuestSignup) {
            setAuthRedirecting(true);
            window.location.replace('/portal');
          }
        } else if (audience === 'guest' && decision === 'wrong-audience') {
          setCurrentUser(null);
          setAuthError(null);
          if (typeof window !== 'undefined') {
            setAuthRedirecting(true);
            window.location.replace('/staff');
          }
        } else {
          setCurrentUser(null);
          const message = decision === 'inactive-staff'
            ? 'This staff account is inactive. Contact an administrator.'
            : 'This account is not a staff account. Sign in through the guest page.';
          setAuthError(message);
          await signOut(auth);
        }
      } catch (error) {
        if (version !== authChangeVersion) return;
        console.error('Unable to load the signed-in user profile:', error);
        setCurrentUser(null);
        setAuthError('We could not verify this account. Try again when your connection is available.');
      } finally {
        if (version === authChangeVersion) setIsLoading(false);
      }
    });

    return () => {
      authChangeVersion += 1;
      unsub();
    };
  }, [audience]);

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
    setAuthError(null);
    const trimmed = identifier.trim();
    const usernameResolution = trimmed.includes('@') ? null : await resolveUsernameLogin(trimmed, isSandbox);
    if (!trimmed.includes('@') && !usernameResolution) {
      throw new Error('No account was found with that username. Try your email address instead.');
    }
    if (usernameResolution && usernameResolution.accountType !== audience) {
      throw new Error(usernameResolution.accountType === 'staff'
        ? 'Staff accounts must sign in at /staff.'
        : 'Guest accounts must sign in from the main guest page.');
    }
    if (isSandbox) {
      if (!password.trim()) {
        throw new Error('Password is required.');
      }
      const users = await getSandboxUsers();
      const matched = usernameResolution
        ? users.find((u) => u.id === usernameResolution.uid)
        : users.find((u) => u.email.toLowerCase() === trimmed.toLowerCase());
      if (!matched) throw new Error('Invalid sandbox credentials.');
      if (matched.status === 'suspended') throw new Error('Account is suspended.');
      localStorage.setItem(SANDBOX_USER_KEY, JSON.stringify(matched));
      applyUserSession(matched);
      return;
    }
    requireFirebaseConfiguration();
    const email = usernameResolution?.email ?? trimmed;
    const credential = await signInWithEmailAndPassword(auth, email, password);
    if (usernameResolution && credential.user.uid !== usernameResolution.uid) {
      await signOut(auth);
      throw new Error('We could not verify this username. Try signing in with your email address.');
    }
    const profileSnapshot = await getDoc(doc(db, 'users', credential.user.uid));
    const profile = profileSnapshot.exists()
      ? ({ id: profileSnapshot.id, ...profileSnapshot.data() } as StaffUser)
      : null;
    const decision = getAuthAudienceDecision(audience, profile);
    if (decision !== 'allow') {
      await signOut(auth);
      const message = decision === 'inactive-staff'
        ? 'This staff account is inactive. Contact an administrator.'
        : audience === 'staff'
          ? 'No active staff account is linked to this login. Use the guest sign-in page.'
          : 'Staff accounts must sign in at /staff.';
      setAuthError(message);
      throw new Error(message);
    }
    if (audience === 'staff' && profile) {
      applyUserSession(profile);
      try { await ensureStaffUsernameLookup(profile); } catch (error) {
        console.warn('Could not refresh the staff username lookup:', error);
      }
    }
    else if (typeof window !== 'undefined') window.location.href = '/portal';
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
    if (audience !== 'guest') throw new Error('Public sign-up is available on the guest sign-in page only.');
    setAuthError(null);
    if (!isSandbox) {
      requireFirebaseConfiguration();
      const normalizedUsername = normalizeUsername(username);
      if (typeof window !== 'undefined') window.sessionStorage.setItem(PENDING_GUEST_SIGNUP_KEY, 'true');
      let credential: Awaited<ReturnType<typeof createUserWithEmailAndPassword>> | null = null;
      try {
        credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        await claimGuestUsername(normalizedUsername);
      } catch (error) {
        if (credential) {
          try { await deleteUser(credential.user); } catch (cleanupError) {
            console.warn('Could not remove an account whose username could not be claimed:', cleanupError);
          }
        }
        throw error;
      } finally {
        if (typeof window !== 'undefined') window.sessionStorage.removeItem(PENDING_GUEST_SIGNUP_KEY);
      }
    }
    if (typeof window !== 'undefined') {
      window.location.href = '/portal';
    }
  };

  const loginWithGoogle = async () => {
    setAuthError(null);
    if (isSandbox) {
      throw new Error('Google sign-in is unavailable while Sandbox Mode is active.');
    }
    requireFirebaseConfiguration();
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const cred = await signInWithPopup(auth, provider);
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    const userData = snap.exists() ? ({ id: snap.id, ...snap.data() } as StaffUser) : null;
    const decision = getAuthAudienceDecision(audience, userData);
    if (decision !== 'allow') {
      await signOut(auth);
      const message = decision === 'inactive-staff'
        ? 'This staff account is inactive. Contact an administrator.'
        : audience === 'staff'
          ? 'This Google account is not linked to an active staff profile.'
          : 'Staff accounts must sign in at /staff.';
      setAuthError(message);
      throw new Error(message);
    }
    if (audience === 'staff' && userData) {
      applyUserSession(userData);
      try { await ensureStaffUsernameLookup(userData); } catch (error) {
        console.warn('Could not refresh the staff username lookup:', error);
      }
    } else if (typeof window !== 'undefined') {
      window.location.href = '/portal';
    }
  };

  const loginAsGuest = async () => {
    if (audience !== 'guest') throw new Error('Guest access is available on the main sign-in page only.');
    setAuthError(null);
    if (!isSandbox) {
      requireFirebaseConfiguration();
      await signInAnonymously(auth);
    }
    if (typeof window !== 'undefined') {
      window.location.href = '/portal';
    }
  };

  const loginAsSandboxRole = async (role: UserRole) => {
    if (audience !== 'staff') throw new Error('Sandbox staff roles are available on the staff sign-in page only.');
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
    setAuthError(null);
    if (isSandbox) return;
    requireFirebaseConfiguration();
    await sendPasswordResetEmail(auth, email.trim());
  };

  const logout = async () => {
    if (currentUser) {
      try {
        await Promise.race([
          flushSyncQueue(currentUser.department),
          new Promise((res) => setTimeout(() => res({ success: false, count: 0 }), 3000)),
        ]);
      } catch (err) {
        console.warn('Sync queue flush error during logout:', err);
      }
    }
    try {
      if (isSandbox) {
        localStorage.removeItem(SANDBOX_USER_KEY);
      } else if (currentUser?.isAnonymous && auth.currentUser) {
        await deleteUser(auth.currentUser);
      } else if (auth.currentUser) {
        await signOut(auth);
      }
    } catch (e) {
      console.warn('Signout error:', e);
    }
    setCurrentUser(null);
    if (typeof window !== 'undefined') {
      window.location.href = '/';
    }
  };

  return (
    <OperationsContext.Provider
      value={{
        currentUser,
        activeMode,
        activeNav,
        isSandbox,
        isLoading,
        authAudience: audience,
        authError,
        authRedirecting,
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
