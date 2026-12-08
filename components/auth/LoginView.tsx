'use client';

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Building2, Eye, EyeOff, KeyRound, Lock, ShieldCheck, User, Wine } from 'lucide-react';
import { useOperations } from '@/context/OperationsContext';
import { getBankSettings } from '@/lib/db';
import { ROLE_LABELS } from '@/lib/rbac';
import { UserRole } from '@/lib/types';

const WELCOME_MESSAGES = [
  {
    eyebrow: 'Welcome to SEE2RU',
    subtitle: 'Effortless stays, room service, and lounge dining in one place.',
  },
  {
    eyebrow: 'Your Stay, Simplified',
    subtitle: 'Book your suite, check in seamlessly, and customize your stay.',
  },
  {
    eyebrow: 'Dining & Lounge',
    subtitle: 'Order fresh meals, drinks, and amenities straight to your room.',
  },
];

const DEMO_ROLES: { role: UserRole; hint: string }[] = [
  { role: 'super_admin', hint: 'Hotel + Lounge + Executive' },
  { role: 'auditor', hint: 'Read-Only Audit & Finance' },
  { role: 'hotel_manager', hint: 'Hotel Manager (Full)' },
  { role: 'lounge_manager', hint: 'Lounge Manager (Full)' },
  { role: 'hotel_staff', hint: 'Hotel Staff (Rooms, Sales, Tasks)' },
  { role: 'lounge_staff', hint: 'Lounge Staff (Bar, Sales, Tasks)' },
];

export function LoginView({ audience }: { audience: 'guest' | 'staff' }) {
  const {
    isSandbox,
    setIsSandbox,
    loginWithCredentials,
    signUpWithCredentials,
    loginWithGoogle,
    loginAsGuest,
    loginAsSandboxRole,
    sendResetEmail,
    authError,
  } = useOperations();

  const [authTab, setAuthTab] = useState<'signin' | 'signup'>('signin');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [hasSavedLogin, setHasSavedLogin] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [resetEmail, setResetEmail] = useState('');
  const [showGuestWarning, setShowGuestWarning] = useState(false);
  const [guestUsername, setGuestUsername] = useState('');
  const [hideSandbox, setHideSandbox] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const updateSettings = () => {
      if (audience === 'staff' && isSandbox) {
        getBankSettings(true).then((s) => setHideSandbox(Boolean(s.hideSandbox)));
      }
    };
    updateSettings();
    if (audience === 'staff') {
      window.addEventListener('see2ru_local_update', updateSettings);
      window.addEventListener('storage', updateSettings);
    }
    const saved = localStorage.getItem('see2ru_v2_remembered_user');
    if (saved) setIdentifier(saved);
    return () => {
      if (audience === 'staff') {
        window.removeEventListener('see2ru_local_update', updateSettings);
        window.removeEventListener('storage', updateSettings);
      }
    };
  }, [audience, isSandbox]);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [msgIndex, setMsgIndex] = useState(0);
  const isStaffLogin = audience === 'staff';

  useEffect(() => {
    const id = setInterval(() => {
      setMsgIndex((prev) => (prev + 1) % WELCOME_MESSAGES.length);
    }, 3500);
    return () => clearInterval(id);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      if (authTab === 'signin') {
        if (rememberMe) {
          localStorage.setItem('see2ru_v2_remembered_user', identifier.trim());
        } else {
          localStorage.removeItem('see2ru_v2_remembered_user');
        }
        await loginWithCredentials(identifier, password);
      } else {
        await signUpWithCredentials(name, username, email, password);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setSubmitting(true);
    try {
      await sendResetEmail(resetEmail);
      setNotice('Password reset instructions sent if the account exists.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send reset email.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await loginWithGoogle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google sign-in failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleGuestSignIn = async () => {
    setError(null);
    setSubmitting(true);
    try {
      await loginAsGuest();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Guest sign-in failed. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="relative min-h-[100dvh] flex items-center justify-center bg-[#05060C] p-4 overflow-hidden">
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 680px 680px at 50% 45%, rgba(255,90,31,0.12) 0%, rgba(11,14,31,0.92) 70%, #05060C 100%)',
        }}
      />
      <div className="relative z-10 w-full max-w-md bg-[#FBF7F0] dark:bg-[#141A33] text-[#16181D] dark:text-[#FBF9F5] border border-[#E6DDCE] dark:border-[#26304F] rounded-[28px] shadow-[0_40px_100px_-25px_rgba(0,0,0,0.75)] p-6 sm:p-7 space-y-5 animate-step-in">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-2xl bg-[#FF5A1F] text-white flex items-center justify-center shadow-[0_8px_20px_-6px_rgba(255,90,31,0.55)] shrink-0">
              <Building2 className="h-5 w-5" />
            </div>
            <div key={msgIndex} className="animate-loc-reveal">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#C2410C] dark:text-[#FF8A5B]">
                {isStaffLogin ? 'Staff Access' : WELCOME_MESSAGES[msgIndex].eyebrow}
              </p>
              <h1 className="text-[22px] font-bold text-[#16181D] dark:text-white leading-tight tracking-tight">
                {isStaffLogin ? 'Staff sign in' : 'Welcome to SEE2RU'}
              </h1>
              <p className="text-xs text-[#636874] dark:text-[#8891B0] mt-0.5">
                {isStaffLogin ? 'Authorized hotel and lounge staff only.' : WELCOME_MESSAGES[msgIndex].subtitle}
              </p>
            </div>
          </div>
        </div>

        {(error || authError) && (
          <div className="text-xs font-medium text-[#A92E2E] bg-[#FBE4E4] border border-[#FF6767]/40 rounded-xl p-3 animate-loc-reveal">
            {error || authError}
          </div>
        )}
        {notice && (
          <div className="text-xs font-medium text-[#17713A] bg-[#E2F4E8] border border-[#2FBF71]/40 rounded-xl p-3 animate-loc-reveal">
            {notice}
          </div>
        )}

        {!forgotMode ? (
          <>
            <div className="grid grid-cols-2 rounded-full bg-[#F1ECE3] dark:bg-[#0B0E1F] p-1 border border-[#E6DDCE] dark:border-[#26304F]">
              <button
                type="button"
                onClick={() => setAuthTab('signin')}
                className={`py-2 rounded-full text-xs font-semibold transition-all ${
                  authTab === 'signin'
                    ? 'bg-[#FFFFFF] dark:bg-[#FF5A1F] text-[#16181D] dark:text-white shadow-sm'
                    : 'text-[#636874] dark:text-[#8891B0] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >
                Sign In
              </button>
              {!isStaffLogin && <button
                type="button"
                onClick={() => setAuthTab('signup')}
                className={`py-2 rounded-full text-xs font-semibold transition-all ${
                  authTab === 'signup'
                    ? 'bg-[#FFFFFF] dark:bg-[#FF5A1F] text-[#16181D] dark:text-white shadow-sm'
                    : 'text-[#636874] dark:text-[#8891B0] hover:text-[#16181D] dark:hover:text-white'
                }`}
              >Sign Up</button>}
            </div>

            <form onSubmit={handleSubmit} className="space-y-3">
              {authTab === 'signup' && (
                <>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={30}
                    pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,29}"
                    autoComplete="username"
                    autoCapitalize="none"
                    spellCheck={false}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/^@/, '').toLowerCase().replace(/[^a-z0-9._-]/g, '').slice(0, 30))}
                    placeholder="Choose a username"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                  />
                </>
              )}

              {authTab === 'signin' && (
                <div>
                  <label className="block text-xs font-semibold text-[#16181D] dark:text-[#FBF9F5] mb-1">
                    {isSandbox ? 'Username or Email' : 'Email or username'}
                  </label>
                  <div className="relative">
                    <User className="h-4 w-4 text-[#636874] dark:text-[#8891B0] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      autoCapitalize="none"
                      spellCheck={false}
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={isSandbox ? 'e.g. johndoe or john@doe.com' : 'Enter your email or username'}
                      className="w-full pl-9 pr-3 py-2.5 text-sm rounded-xl border border-[#E6DDCE] dark:border-[#26304F] bg-[#FFFFFF] dark:bg-[#0B0E1F] text-[#16181D] dark:text-white placeholder:text-[#636874]/70 dark:placeholder:text-[#8891B0]/70 focus:outline-none focus:border-[#FF5A1F]"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-[#16181D] dark:text-[#FBF9F5]">
                    Password
                  </label>
                    {authTab === 'signin' && (
                    <button
                      type="button"
                      onClick={() => setForgotMode(true)}
                      className="text-xs text-[#C2410C] dark:text-[#FF8A5B] hover:underline font-medium"
                    >
                      Forgot Password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#636874] dark:text-[#8891B0] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-9 py-2.5 text-sm rounded-xl border border-[#E6DDCE] dark:border-[#26304F] bg-[#FFFFFF] dark:bg-[#0B0E1F] text-[#16181D] dark:text-white placeholder:text-[#636874]/70 dark:placeholder:text-[#8891B0]/70 focus:outline-none focus:border-[#FF5A1F]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label="Toggle password visibility"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#636874] dark:text-[#8891B0] hover:text-[#16181D] dark:hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              {authTab === 'signin' && (
                <label className="flex items-center gap-2 text-xs text-[#636874] dark:text-[#8891B0] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded accent-[#FF5A1F]"
                  />
                  Remember me
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-full bg-[#FF5A1F] hover:bg-[#e64e17] text-white text-sm font-semibold shadow-[0_14px_30px_-10px_rgba(255,90,31,0.45)] transition disabled:opacity-50"
              >
                {submitting
                  ? 'Please wait...'
                  : authTab === 'signin'
                  ? hasSavedLogin
                    ? 'Welcome Back'
                    : 'Welcome to SEE2RU'
                  : 'Sign Up to SEE2RU'}
              </button>
            </form>

            <div className={`grid ${isStaffLogin ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
              <button
                type="button"
                disabled={submitting}
                onClick={handleGoogleSignIn}
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
              >
                {isStaffLogin ? 'Sign in with Google' : 'Continue with Google'}
              </button>
              {!isStaffLogin && <button
                type="button"
                onClick={() => setShowGuestWarning(true)}
                className="py-2 px-3 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                Continue as Guest
              </button>}
            </div>

            {!isStaffLogin && showGuestWarning && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 p-3 space-y-2 text-xs">
                <p className="font-bold text-amber-800 dark:text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  Temporary Guest Session Warning
                </p>
                <p className="text-amber-700 dark:text-amber-200 text-[11px]">
                  Your guest account will be deleted when you sign out and your personal history
                  won&apos;t be kept (organization records remain saved). Logging in as a guest
                  again starts fresh.
                </p>
                <input
                  type="text"
                  value={guestUsername}
                  onChange={(e) => setGuestUsername(e.target.value)}
                  placeholder="Enter your name or username (no password)"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGuestWarning(false)}
                    className="flex-1 py-1.5 rounded-lg border border-amber-300 dark:border-amber-700 font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (guestUsername.trim()) {
                        localStorage.setItem('innsphere_v2_remembered_user', guestUsername.trim());
                      }
                      void handleGuestSignIn();
                    }}
                    className="flex-1 py-1.5 rounded-lg bg-amber-600 text-white font-semibold"
                  >
                    I Understand, Enter
                  </button>
                </div>
              </div>
            )}
          </>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                {isStaffLogin ? 'Staff Email Address' : 'Email Address'}
              </label>
              <div className="relative">
                <KeyRound className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={(e) => setResetEmail(e.target.value)}
                  placeholder="staff@see2ru.local"
                  className="w-full pl-9 pr-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setForgotMode(false)}
                className="flex-1 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold"
              >
                Back to Login
              </button>
              {authTab === 'signin' && (
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded"
                  />
                  Remember me
                </label>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex-1 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                Send Reset Link
              </button>
            </div>
          </form>
        )}

        {isStaffLogin && isSandbox && !hideSandbox && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-slate-500 dark:text-slate-400">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-amber-500" />
                Quick Sandbox Role Switcher
              </span>
              <a href="/portal" className="text-emerald-600 hover:underline">
                Guest Portal →
              </a>
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {DEMO_ROLES.map(({ role, hint }) => (
                <button
                  key={role}
                  type="button"
                  onClick={() => loginAsSandboxRole(role)}
                  className="flex items-center justify-between px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 text-left transition"
                >
                  <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                    {ROLE_LABELS[role]}
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    {role === 'lounge_manager' && <Wine className="h-3 w-3" />}
                    {hint}
                  </span>
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  window.location.href = '/portal';
                }}
                className="flex items-center justify-between px-3 py-2 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/30 hover:bg-emerald-100/60 text-left transition"
              >
                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  Client (Guest Portal)
                </span>
                <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
                  Book Room &amp; Lounge Order
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
