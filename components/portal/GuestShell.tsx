'use client';

import React from 'react';
import { ArrowLeft, Settings } from 'lucide-react';

interface GuestShellProps {
  /** Current step number (1-indexed) for the progress bar. */
  step?: number;
  /** Total number of steps in the flow. */
  totalSteps?: number;
  /** Uppercase eyebrow label above the title (e.g., "STEP 1 OF 4"). */
  eyebrow?: string;
  /** Main screen title. */
  title?: string;
  /** Optional subtitle below the title. */
  subtitle?: string;
  /** Callback for the circular back button. */
  onBack?: () => void;
  /** Callback for the settings gear button. */
  onSettings?: () => void;
  /** Primary CTA label in the sticky bottom bar. */
  ctaLabel?: string;
  /** Optional item count badge in the 3-slot CTA. */
  ctaCount?: number;
  /** Optional formatted total price in the 3-slot CTA. */
  ctaTotal?: string;
  /** Whether the primary CTA is disabled. */
  ctaDisabled?: boolean;
  /** Callback when the primary CTA is clicked. */
  onCtaClick?: () => void;
  /** Optional secondary helper text above the CTA. */
  ctaHelper?: React.ReactNode;
  /** Optional right-side slot in the top bar (e.g. notification bell). */
  rightSlot?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Street Bukka-inspired mobile-first guest shell:
 * - Full-bleed 100dvh on mobile
 * - Centered 520px floating rounded card (32px radius) over a deep navy ambient backdrop on desktop
 * - Fixed top bar with continuous 4px progress track + sticky bottom action bar
 */
export function GuestShell({
  step = 1,
  totalSteps = 4,
  eyebrow,
  title,
  subtitle,
  onBack,
  onSettings,
  ctaLabel,
  ctaCount,
  ctaTotal,
  ctaDisabled = false,
  onCtaClick,
  ctaHelper,
  rightSlot,
  children,
}: GuestShellProps) {
  const progressPct = Math.min(100, Math.max(0, (step / totalSteps) * 100));
  const hasSummarySlots = typeof ctaCount === 'number' && ctaCount > 0 && Boolean(ctaTotal);

  return (
    <div className="relative min-h-[100dvh] w-full bg-[#05060C] flex items-center justify-center overflow-hidden">
      {/* Desktop Ambient Backdrop */}
      <div
        aria-hidden="true"
        className="hidden sm:block fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse 620px 640px at 50% 50%, rgba(11,14,31,0.35) 0%, rgba(11,14,31,0.92) 82%, #05060C 100%)',
        }}
      />

      {/* Framed Phone / Tablet / Desktop Card */}
      <div className="relative z-10 w-full max-w-[520px] md:max-w-[680px] lg:max-w-[780px] h-[100dvh] sm:h-[92vh] sm:max-h-[940px] sm:rounded-[32px] sm:border sm:border-[#E6DDCE] dark:sm:border-[#26304F] sm:shadow-[0_50px_120px_-30px_rgba(0,0,0,0.8)] bg-[#FBF7F0] dark:bg-[#0B0E1F] text-[#16181D] dark:text-[#FBF9F5] flex flex-col overflow-hidden transition-all duration-300">
        {/* Top Navigation Bar */}
        <header className="shrink-0 px-5 pt-4 pb-3 bg-gradient-to-b from-[#FBF7F0] via-[#FBF7F0] to-[#FBF7F0]/90 dark:from-[#0B0E1F] dark:via-[#0B0E1F] dark:to-[#0B0E1F]/90 flex items-center gap-3">
          {onBack ? (
            <button
              type="button"
              onClick={onBack}
              aria-label="Go back"
              className="w-[38px] h-[38px] rounded-full border border-[#E6DDCE] dark:border-[#26304F] bg-[#FFFFFF] dark:bg-[#141A33] flex items-center justify-center text-[#16181D] dark:text-white hover:border-[#FF5A1F] transition-colors shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-[38px] shrink-0" />
          )}

          {/* Continuous 4px Progress Track */}
          <div className="flex-1 h-1 bg-[#E6DDCE] dark:bg-[#26304F] rounded-full overflow-hidden">
            <div
              className="h-full bg-[#FF5A1F] rounded-full transition-all duration-500 ease-out"
              style={{ width: `${progressPct}%` }}
            />
          </div>

          {rightSlot ? (
            <div className="shrink-0 flex items-center gap-2">{rightSlot}</div>
          ) : onSettings ? (
            <button
              type="button"
              onClick={onSettings}
              aria-label="Guest settings"
              className="w-[34px] h-[34px] rounded-full border border-[#E6DDCE] dark:border-[#26304F] bg-[#FFFFFF] dark:bg-[#141A33] flex items-center justify-center text-[#636874] dark:text-[#8891B0] hover:border-[#FF5A1F] hover:text-[#16181D] dark:hover:text-white transition-colors shrink-0"
            >
              <Settings className="w-4 h-4" />
            </button>
          ) : (
            <div className="w-[34px] shrink-0" />
          )}
        </header>

        {/* Scrollable Middle Content */}
        <main className="flex-1 overflow-y-auto px-5 pb-6 animate-step-in">
          {(eyebrow || title || subtitle) && (
            <div className="mb-5">
              {eyebrow && (
                <p className="text-[12px] font-semibold uppercase tracking-[0.14em] text-[#C2410C] dark:text-[#FF8A5B] mb-1.5">
                  {eyebrow}
                </p>
              )}
              {title && (
                <h1 className="text-[28px] sm:text-[32px] font-semibold leading-[1.14] tracking-[-0.01em] text-[#16181D] dark:text-white">
                  {title}
                </h1>
              )}
              {subtitle && (
                <p className="mt-1.5 text-[14px] text-[#636874] dark:text-[#8891B0] leading-relaxed">
                  {subtitle}
                </p>
              )}
            </div>
          )}

          {children}
        </main>

        {/* Sticky Bottom Action Bar */}
        {ctaLabel && onCtaClick && (
          <footer className="shrink-0 px-5 pt-3 pb-5 bg-gradient-to-t from-[#FBF7F0] via-[#FBF7F0] to-[#FBF7F0]/80 border-t border-[#E6DDCE]/60">
            {ctaHelper && (
              <div className="mb-2.5 text-center text-[12.5px] text-[#636874]">
                {ctaHelper}
              </div>
            )}
            <button
              type="button"
              disabled={ctaDisabled}
              onClick={onCtaClick}
              className={`w-full min-h-[52px] px-5 rounded-full font-semibold text-[15px] transition-all flex items-center justify-center ${
                ctaDisabled
                  ? 'bg-[#FF5A1F] text-white opacity-35 cursor-not-allowed'
                  : 'bg-[#FF5A1F] text-white shadow-[0_14px_30px_-10px_rgba(255,90,31,0.45)] hover:bg-[#e64e17] active:scale-[0.99]'
              }`}
            >
              {hasSummarySlots ? (
                <span className="w-full flex items-center justify-between">
                  <span className="inline-flex items-center justify-center min-w-[26px] h-[26px] px-2 rounded-full bg-white text-[#C2410C] text-[13px] font-bold">
                    {ctaCount}
                  </span>
                  <span>{ctaLabel}</span>
                  <span className="text-[14px] font-bold tabular-nums">{ctaTotal}</span>
                </span>
              ) : (
                <span>{ctaLabel}</span>
              )}
            </button>
          </footer>
        )}
      </div>
    </div>
  );
}
