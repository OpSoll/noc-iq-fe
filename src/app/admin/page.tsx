'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

interface AdminSummary {
  openDisputes: number;
  errorBudgetRemaining: number;
  waveStatus: string;
}

/**
 * Primary admin landing page.
 *
 * Heading structure (sequential for screen readers):
 * - h1: Admin
 * - h2: Overview
 * - h2: Tools
 */
export default function AdminPage() {
  const [loading, setLoading] = useState(true);
  const [summary, setSummary] = useState<AdminSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      try {
        // Lightweight summary fetch; failures still leave the page usable.
        const res = await fetch('/api/admin/summary', {
          signal: controller.signal,
          credentials: 'include',
        });
        if (cancelled) return;
        if (!res.ok) {
          // Auth/data pending failure — keep shell + tools visible.
          setSummary(null);
          setError('Unable to load admin summary.');
        } else {
          const data = (await res.json()) as AdminSummary;
          if (!cancelled) setSummary(data);
        }
      } catch (err) {
        if (
          cancelled ||
          (err instanceof DOMException && err.name === 'AbortError')
        ) {
          return;
        }
        if (!cancelled) {
          setSummary(null);
          setError('Unable to load admin summary.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
      controller.abort();
    };
  }, []);

  return (
    <div className="mx-auto max-w-5xl space-y-8 p-8">
      <header className="space-y-1">
        <h1 id="admin-heading" className="text-2xl font-bold text-slate-900">
          Admin
        </h1>
        <p className="text-sm text-slate-500">
          Operations overview and links to admin tools.
        </p>
      </header>

      <section aria-labelledby="admin-overview-heading" className="space-y-4">
        <h2
          id="admin-overview-heading"
          className="text-lg font-semibold text-slate-800"
        >
          Overview
        </h2>

        {loading && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-slate-200 bg-white px-5 py-4 text-sm text-slate-600 shadow-sm"
          >
            Loading admin data…
          </div>
        )}

        {!loading && error && (
          <p
            role="alert"
            className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-3 text-sm text-amber-800"
          >
            {error}
          </p>
        )}

        {!loading && summary && (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-xs text-slate-500">Open disputes</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {summary.openDisputes}
              </p>
            </div>
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-xs text-slate-500">Error budget remaining</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {summary.errorBudgetRemaining}%
              </p>
            </div>
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-xs text-slate-500">Wave status</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">
                {summary.waveStatus}
              </p>
            </div>
          </div>
        )}
      </section>

      <section aria-labelledby="admin-tools-heading" className="space-y-4">
        <h2
          id="admin-tools-heading"
          className="text-lg font-semibold text-slate-800"
        >
          Tools
        </h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <li>
            <Link
              href="/admin/error-budget"
              className="block rounded-xl border bg-white px-5 py-4 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50"
            >
              Error Budget Dashboard
            </Link>
          </li>
          <li>
            <Link
              href="/admin/wave5"
              className="block rounded-xl border bg-white px-5 py-4 text-sm font-medium text-slate-800 shadow-sm hover:bg-slate-50"
            >
              Wave 5 Closure Dashboard
            </Link>
          </li>
        </ul>
      </section>
    </div>
  );
}
