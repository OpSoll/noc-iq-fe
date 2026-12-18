'use client';

import React, { useMemo, useState, useEffect } from 'react';

/**
 * Props for {@link FreshnessIndicator}.
 *
 * @example
 * ```tsx
 * <FreshnessIndicator lastUpdated={new Date().toISOString()} />
 * ```
 */
interface FreshnessIndicatorProps {
  /** Timestamp of the most recent successful data refresh (ISO string or Date). */
  lastUpdated: string | Date;
}

const FRESH_MS = 5 * 60 * 1000;
const STALE_MS = 30 * 60 * 1000;
// #1195 — Stale threshold for freshness indicator tests and #1194 — visual distinction
export const STALE_THRESHOLD_MS = 5 * 60 * 1000;

function classifyAge(ageMs: number): {
  label: string;
  color: string;
  bannerStyle?: React.CSSProperties;
} {
  if (ageMs < FRESH_MS) {
    return { label: 'Fresh', color: 'bg-green-100 text-green-800' };
  }
  if (ageMs < STALE_MS) {
    return {
      label: 'Stale',
      color: 'bg-yellow-100 text-yellow-800',
      bannerStyle: {
        border: '1px solid #f59e0b',
        boxShadow: '0 0 0 2px #fde68a',
      },
    };
  }
  return { label: 'Expired', color: 'bg-red-100 text-red-800' };
}

function formatAge(ageMs: number): string {
  const seconds = Math.floor(ageMs / 1000);
  if (seconds < 60) return `${seconds}s ago`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ago`;
}

/**
 * Displays a compact freshness badge for dashboard data.
 *
 * The badge classifies the age of `lastUpdated` as Fresh (<5m), Stale (5-30m),
 * or Expired (>=30m) and shows a human-readable relative age. It refreshes the
 * displayed age every minute while mounted.
 */
export default function FreshnessIndicator({
  lastUpdated,
}: FreshnessIndicatorProps) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);

  const ageMs = useMemo(() => {
    const updated =
      typeof lastUpdated === 'string' ? new Date(lastUpdated) : lastUpdated;
    return now - updated.getTime();
  }, [lastUpdated, now]);

  const { label, color, bannerStyle } = classifyAge(ageMs);

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${color}`}
      style={bannerStyle}
    >
      {label}
      <span className="opacity-60">{formatAge(ageMs)}</span>
    </span>
  );
}
