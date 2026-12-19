"use client";

import React, { useEffect, useState } from "react";
import { VedroLogo } from "@/components/shared/vedro-logo";

const SIGNING_IN_KEY = "vedro_signing_in";

export function markSigningIn() {
  if (typeof window !== "undefined") {
    try {
      sessionStorage.setItem(SIGNING_IN_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
  }
}

export function isSigningIn(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const val = sessionStorage.getItem(SIGNING_IN_KEY);
    if (!val) return false;
    // Expire stale flag automatically after 20 seconds
    const ts = Number(val);
    if (!Number.isFinite(ts) || Date.now() - ts > 20000) {
      sessionStorage.removeItem(SIGNING_IN_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function clearSigningIn() {
  if (typeof window !== "undefined") {
    try {
      sessionStorage.removeItem(SIGNING_IN_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

interface SigningInOverlayProps {
  title?: string;
  subtitle?: string;
  stages?: string[];
}

const DEFAULT_SIGNIN_STAGES = [
  "Signing you in...",
  "Verifying your account...",
  "Preparing your Vedro dashboard...",
  "Loading live business data...",
];

/**
 * Full-screen Vedro branded overlay shown while authenticating and loading the dashboard.
 */
export function SigningInOverlay({
  title,
  subtitle = "Please wait while we securely load your workspace",
  stages = DEFAULT_SIGNIN_STAGES,
}: SigningInOverlayProps) {
  const [stageIndex, setStageIndex] = useState(0);

  useEffect(() => {
    if (title || stages.length <= 1) return;
    const interval = setInterval(() => {
      setStageIndex((prev) => (prev < stages.length - 1 ? prev + 1 : prev));
    }, 1100);
    return () => clearInterval(interval);
  }, [title, stages]);

  const activeMessage = title || stages[stageIndex] || "Signing you in...";

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] bg-[#493020] flex flex-col items-center justify-center p-6 vedro-fade-in"
    >
      {/* Subtle warm radial glow behind logo */}
      <div
        className="pointer-events-none absolute w-80 h-80 rounded-full opacity-20 blur-3xl"
        style={{
          background: "radial-gradient(circle, #E4BF22 0%, transparent 70%)",
        }}
      />

      <div className="relative flex flex-col items-center max-w-sm w-full text-center">
        {/* Animated concentric spinner ring around Vedro emblem */}
        <div className="relative flex items-center justify-center w-24 h-24 mb-6">
          <div className="absolute inset-0 rounded-full border-2 border-[#E4BF22]/20" />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#E4BF22] border-r-[#E4BF22]/70 animate-spin" />
          <div className="w-16 h-16 rounded-2xl bg-[#3b2619] border border-[#E4BF22]/25 flex items-center justify-center shadow-lg">
            <VedroLogo variant="dark" collapsed size="md" />
          </div>
        </div>

        {/* Full Wordmark */}
        <VedroLogo variant="dark" size="sm" className="mb-4 opacity-95" />

        {/* Dynamic Status Message */}
        <div className="flex items-center justify-center gap-2 mb-1.5">
          <h2 className="text-base sm:text-lg font-bold text-[#FCFAF3] tracking-tight">
            {activeMessage}
          </h2>
        </div>

        <p className="text-xs text-[#F2EBD8]/70 mb-6">{subtitle}</p>

        {/* Smooth Indeterminate Gold Progress Bar */}
        <div className="w-56 h-1.5 rounded-full bg-[#3b2619] overflow-hidden border border-[#E4BF22]/20">
          <div className="h-full w-full rounded-full bg-gradient-to-r from-[#E4BF22]/40 via-[#E4BF22] to-[#E4BF22]/40 vedro-progress-bar" />
        </div>

        {/* Bouncing Gold Dots */}
        <div className="flex items-center justify-center gap-1.5 mt-4">
          <span className="w-1.5 h-1.5 rounded-full bg-[#E4BF22] vedro-dot-1" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#E4BF22] vedro-dot-2" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#E4BF22] vedro-dot-3" />
        </div>
      </div>
    </div>
  );
}

interface PageLoadingStateProps {
  title?: string;
  subtitle?: string;
  cards?: number;
  showChart?: boolean;
  rows?: number;
}

/**
 * Branded CRM page loading state shown until API data finishes loading.
 * Prevents flashing ₹0 KPI cards or empty tables while Neon/API responds.
 */
export function PageLoadingState({
  title = "Loading dashboard data...",
  subtitle = "Fetching latest records from Vedro database",
  cards = 4,
  showChart = false,
  rows = 5,
}: PageLoadingStateProps) {
  return (
    <div role="status" aria-live="polite" className="space-y-6 vedro-fade-in">
      {/* Top Branded Loading Card */}
      <div className="bg-white border border-[#E8E2D5] rounded-2xl p-4 sm:p-5 shadow-xs overflow-hidden relative">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="relative flex items-center justify-center w-10 h-10 shrink-0">
              <div className="absolute inset-0 rounded-full border-2 border-[#E8E2D5]" />
              <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#E4BF22] border-r-[#493020] animate-spin" />
              <div className="w-5 h-5 rounded-full bg-[#FDF8E2] flex items-center justify-center">
                <span className="w-2 h-2 rounded-full bg-[#493020] animate-pulse" />
              </div>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[#493020] truncate">{title}</h3>
                <span className="inline-flex items-center gap-1">
                  <span className="w-1 h-1 rounded-full bg-[#E4BF22] vedro-dot-1" />
                  <span className="w-1 h-1 rounded-full bg-[#E4BF22] vedro-dot-2" />
                  <span className="w-1 h-1 rounded-full bg-[#E4BF22] vedro-dot-3" />
                </span>
              </div>
              <p className="text-[11px] text-[#77736A] mt-0.5 truncate">{subtitle}</p>
            </div>
          </div>
          <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[#FDF8E2] text-[#493020] border border-[#E4BF22]/40 shrink-0">
            <span className="w-1.5 h-1.5 rounded-full bg-[#E4BF22] animate-ping" />
            Syncing
          </span>
        </div>

        {/* Bottom animated gold progress bar */}
        <div className="mt-4 h-1 w-full rounded-full bg-[#F3EFE7] overflow-hidden">
          <div className="h-full w-full rounded-full bg-gradient-to-r from-[#E4BF22]/30 via-[#E4BF22] to-[#493020]/60 vedro-progress-bar" />
        </div>
      </div>

      {/* KPI Card Skeletons */}
      {cards > 0 && (
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            cards === 3 ? "lg:grid-cols-3" : "lg:grid-cols-4"
          } gap-4`}
        >
          {Array.from({ length: cards }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white border border-[#E8E2D5] rounded-2xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="h-3 w-24 rounded-md vedro-shimmer" />
                <div className="w-8 h-8 rounded-xl vedro-shimmer" />
              </div>
              <div className="h-7 w-32 rounded-lg vedro-shimmer" />
              <div className="h-2.5 w-20 rounded-md vedro-shimmer" />
            </div>
          ))}
        </div>
      )}

      {/* Optional Chart / Visual Panel Skeleton */}
      {showChart && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="lg:col-span-2 bg-white border border-[#E8E2D5] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="h-4 w-44 rounded-md vedro-shimmer" />
              <div className="h-6 w-24 rounded-lg vedro-shimmer" />
            </div>
            <div className="h-48 w-full rounded-xl vedro-shimmer" />
          </div>
          <div className="bg-white border border-[#E8E2D5] rounded-2xl p-5 space-y-3">
            <div className="h-4 w-36 rounded-md vedro-shimmer" />
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-10 w-full rounded-xl vedro-shimmer" />
            ))}
          </div>
        </div>
      )}

      {/* Table / List Skeleton */}
      {rows > 0 && (
        <div className="bg-white border border-[#E8E2D5] rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-3.5 bg-[#FCFAF3] border-b border-[#E8E2D5] flex items-center justify-between">
            <div className="h-3.5 w-36 rounded-md vedro-shimmer" />
            <div className="h-3.5 w-24 rounded-md vedro-shimmer" />
          </div>
          <div className="divide-y divide-[#E8E2D5]">
            {Array.from({ length: rows }).map((_, idx) => (
              <div
                key={idx}
                className="px-5 py-3.5 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="w-8 h-8 rounded-lg vedro-shimmer shrink-0" />
                  <div className="space-y-2 flex-1 max-w-xs">
                    <div className="h-3.5 w-3/4 rounded-md vedro-shimmer" />
                    <div className="h-2.5 w-1/2 rounded-md vedro-shimmer" />
                  </div>
                </div>
                <div className="hidden sm:block h-5 w-20 rounded-full vedro-shimmer" />
                <div className="h-4 w-20 rounded-md vedro-shimmer" />
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Compact subtle live-sync pill shown when cached data is visible while refreshing fresh data.
 */
export function SyncingIndicator({ label = "Refreshing live data..." }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FDF8E2] border border-[#E4BF22]/50 text-[#493020] text-[11px] font-semibold shadow-2xs vedro-fade-in"
    >
      <span className="relative flex h-2 w-2">
        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#E4BF22] opacity-75" />
        <span className="relative inline-flex rounded-full h-2 w-2 bg-[#A96B13]" />
      </span>
      <span>{label}</span>
    </div>
  );
}
