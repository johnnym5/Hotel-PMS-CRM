'use client';

import React from 'react';
import { OperationsProvider, useOperations } from '@/context/OperationsContext';
import { LoginView } from '@/components/auth/LoginView';
import { AppShell } from '@/components/shell/AppShell';
import { DailySnapshot } from '@/components/dashboard/DailySnapshot';

function StaffRouter() {
  const { currentUser, isLoading } = useOperations();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950">
        <div className="h-8 w-8 rounded-full border-4 border-emerald-600 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (!currentUser) return <LoginView audience="staff" />;

  return (
    <AppShell>
      <DailySnapshot />
    </AppShell>
  );
}

export default function StaffPage() {
  return (
    <OperationsProvider audience="staff">
      <StaffRouter />
    </OperationsProvider>
  );
}
