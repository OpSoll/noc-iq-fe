'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';

import KPICard from '@/components/dashboard/KPICard';
import OutageAlertBanner from '@/components/dashboard/OutageAlertBanner';
import PenaltiesRewardsChart from '@/components/dashboard/PenaltiesRewardsChart';
import SLATrendChart from '@/components/dashboard/SLATrendChart';
import AutoRefreshControl from '@/components/dashboard/AutoRefreshControl';
import ExportModal from '@/components/dashboard/ExportModal';
import FinancialSummaryWidget from '@/components/dashboard/FinancialSummaryWidget';
import PenaltyCreditsWidget from '@/components/dashboard/PenaltyCreditsWidget';
import MTTRHistogramChart from '@/components/dashboard/MTTRHistogramChart';
import MttrMtbfCards from '@/components/dashboard/MttrMtbfCards';
import SLABreachCountdownCard from '@/components/dashboard/SLABreachCountdownCard';
import SystemStatusWidget from '@/components/dashboard/SystemStatusWidget';
import SiteSelector, {
  deriveSiteOptions,
} from '@/components/dashboard/SiteSelector';
import RiskGauge from '@/components/charts/RiskGauge';
import SlaTrendChart from '@/components/charts/SlaTrendChart';
import { BreachToast } from '@/components/notifications/BreachToast';
import type { DashboardWidget } from '@/components/dashboard/DashboardGrid';
import { useToast } from '@/components/ui/toast';
import { RouteErrorState } from '@/components/ui/route-state';
import {
  Skeleton,
  SkeletonChart,
  SkeletonMetricCard,
  SkeletonStatus,
} from '@/components/ui/skeleton';
import {
  buildDashboardShareUrl,
  buildDashboardSnapshot,
} from '@/lib/dashboardSnapshot';
import { useUrlSync } from '@/hooks/useUrlSync';
import { useAutoRefresh } from '@/hooks/useAutoRefresh';
import { buildMttrHistogram } from '@/lib/mttrHistogram';
import { KPI_DEFINITIONS } from '@/lib/kpiDefinitions';
import { buildSlaTrendSeries, resolveTrendWindow } from '@/lib/slaTrendSeries';
import { getOutages } from '@/services/outages';
import {
  fetchDashboardMetrics,
  type DashboardFilters,
} from '@/services/dashboardService';
import type { DashboardMetrics, TrendPoint } from '@/types/dashboard';
import { queryKeys } from '@/lib/queryKeys';
import {
  DATE_RANGE_PRESETS,
  computePresetRange,
  type DateRangePreset,
} from '@/lib/dateRangePresets';
import { exportSlaReportPdf } from '@/lib/pdfExport';

function delta(a: number, b: number) {
  const d = a - b;
  return `${d >= 0 ? '+' : ''}${d.toFixed(1)}`;
}

const SEVERITIES = ['', 'low', 'medium', 'high', 'critical'];
// Closes #610: highlight tones for the four KPI card placeholders, in the same
// order and colours as the real cards below.
const METRIC_CARD_TONES = ['green', 'red', 'green', 'red'] as const;
// Closes #609: the export modal reuses the MTTR widget's cache entry, so the
// resolved-outage sample is fetched once and shared between both components.
const MTTR_SAMPLE_PARAMS = { status: 'resolved', page_size: 500 };
// Closes #601/#603: the gauge and the history chart need the raw outage
// records, not the aggregated analytics payload. Unfiltered by status, because
// downtime that is still accruing counts against the error budget.
const DASHBOARD_OUTAGE_PARAMS = { page_size: 500 };
const DASHBOARD_DEFAULTS = {
  date_from: '',
  date_to: '',
  severity: '',
  site: '',
  compare: '0',
  compare_from: '',
  compare_to: '',
  // Closes #448: which quick-preset (if any) produced the current date
  // range, persisted in the query string so a reload keeps the button
  // highlighted instead of just the raw dates.
  preset: '',
};

/**
 * SLA analytics dashboard view (rendered at `/`).
 *
 * This component takes no props; filters (date range, severity, site, compare)
 * are synced to the URL via `useUrlSync`, so the current view is linkable.
 * Compose it as the page content: `<SLADashboardView />`.
 */
export default function SLADashboardView() {
  const router = useRouter();
  const toast = useToast();
  const autoRefresh = useAutoRefresh();
  const [urlState, setUrlState] = useUrlSync(DASHBOARD_DEFAULTS);
  // Closes #609: section/format selection lives inside ExportModal; the view
  // only owns the open/closed flag so the toolbar button can toggle it.
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const compareMode = urlState.compare === '1';
  const filters = useMemo<DashboardFilters>(
    () => ({
      date_from: urlState.date_from || undefined,
      date_to: urlState.date_to || undefined,
      severity: urlState.severity || undefined,
      site: urlState.site || undefined,
    }),
    [urlState]
  );

  /**
   * Build comparison filters. If explicit compare_from/compare_to are set, use them.
   * Otherwise, mirror the primary window length shifted back by the same duration.
   */
  const compareFilters = useMemo<DashboardFilters>(() => {
    if (!compareMode) return {};
    if (urlState.compare_from || urlState.compare_to) {
      return {
        date_from: urlState.compare_from || undefined,
        date_to: urlState.compare_to || undefined,
        severity: urlState.severity || undefined,
        site: urlState.site || undefined,
      };
    }
    // Auto-shift: compute previous period of same length
    if (filters.date_from && filters.date_to) {
      const fromMs = new Date(filters.date_from).getTime();
      const toMs = new Date(filters.date_to).getTime();
      const span = toMs - fromMs;
      if (span > 0) {
        const prevTo = new Date(fromMs - 86400000).toISOString().slice(0, 10);
        const prevFrom = new Date(fromMs - span - 86400000)
          .toISOString()
          .slice(0, 10);
        return {
          date_from: prevFrom,
          date_to: prevTo,
          severity: filters.severity,
          site: filters.site,
        };
      }
    }
    return { severity: filters.severity, site: filters.site };
  }, [
    compareMode,
    urlState.compare_from,
    urlState.compare_to,
    urlState.severity,
    urlState.site,
    filters,
  ]);

  const compareLabel = useMemo(() => {
    if (urlState.compare_from || urlState.compare_to) {
      const f = urlState.compare_from || '…';
      const t = urlState.compare_to || '…';
      return `${f} → ${t}`;
    }
    if (compareFilters.date_from && compareFilters.date_to) {
      return `${compareFilters.date_from} → ${compareFilters.date_to}`;
    }
    return 'Previous period';
  }, [urlState.compare_from, urlState.compare_to, compareFilters]);

  // Closes #447: human-readable date range fed into the chart's aria-label.
  const primaryRangeLabel = useMemo(() => {
    if (filters.date_from && filters.date_to)
      return `${filters.date_from} to ${filters.date_to}`;
    if (filters.date_from) return `${filters.date_from} onward`;
    if (filters.date_to) return `through ${filters.date_to}`;
    return 'all time';
  }, [filters.date_from, filters.date_to]);

  function set(key: keyof DashboardFilters, value: string) {
    // A manual date edit invalidates whichever preset was active. Closes #448.
    const clearsPreset = key === 'date_from' || key === 'date_to';
    setUrlState({
      [key]: value || '',
      compare: compareMode ? '1' : '0',
      ...(clearsPreset ? { preset: '' } : {}),
    });
  }

  function setCompareMode(value: boolean) {
    setUrlState({ compare: value ? '1' : '0' });
  }

  function buildSnapshotUrl() {
    return buildDashboardShareUrl(
      window.location.origin,
      window.location.pathname,
      filters,
      compareMode
    );
  }

  function downloadSnapshot(metrics: DashboardMetrics) {
    const snapshot = buildDashboardSnapshot(
      metrics,
      filters,
      'dashboard',
      buildSnapshotUrl()
    );
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `sla-snapshot-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    toast(
      snapshot.is_empty
        ? 'Empty dashboard snapshot exported.'
        : 'Dashboard snapshot exported.',
      'success'
    );
  }

  async function shareSnapshot(metrics: DashboardMetrics) {
    try {
      const snapshotUrl = buildSnapshotUrl();
      const snapshot = buildDashboardSnapshot(
        metrics,
        filters,
        'dashboard',
        snapshotUrl
      );
      const shareText = snapshot.is_empty
        ? 'Dashboard snapshot shared with the current empty-state filters.'
        : 'Dashboard snapshot shared with the current filters and time range.';

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function'
      ) {
        await navigator.share({
          title: 'NOC IQ dashboard snapshot',
          text: shareText,
          url: snapshotUrl,
        });
      } else {
        await navigator.clipboard.writeText(snapshotUrl);
      }
      toast('Dashboard snapshot link copied.', 'success');
    } catch (error) {
      const message =
        error instanceof Error && error.name === 'AbortError'
          ? null
          : error instanceof Error
            ? error.message
            : 'Failed to share the dashboard snapshot.';
      if (message) {
        toast(message, 'error');
      }
    }
  }

  function pushOutageDrilldown(point?: TrendPoint) {
    const params = new URLSearchParams();
    if (filters.severity) params.set('severity', filters.severity);
    if (filters.site) {
      params.set('site', filters.site);
      params.set('search', filters.site);
    }
    if (point?.period) params.set('date_from', point.period);
    if (filters.date_from) params.set('date_from', filters.date_from);
    if (filters.date_to) params.set('date_to', filters.date_to);
    router.push(`/outages?${params.toString()}`);
  }

  function pushPaymentDrilldown(
    type: 'penalty' | 'reward',
    point?: TrendPoint
  ) {
    const params = new URLSearchParams();
    params.set('type', type);
    if (point?.period) {
      params.set('dateFrom', point.period);
      params.set('dateTo', point.period);
    } else {
      if (filters.date_from) params.set('dateFrom', filters.date_from);
      if (filters.date_to) params.set('dateTo', filters.date_to);
    }
    router.push(`/payments?${params.toString()}`);
  }

  const primary = useQuery<DashboardMetrics>({
    queryKey: queryKeys.dashboard.metrics(filters as Record<string, unknown>),
    queryFn: () => fetchDashboardMetrics(filters),
    staleTime: 30_000,
    refetchInterval: autoRefresh.refetchInterval,
  });

  const secondary = useQuery<DashboardMetrics>({
    queryKey: queryKeys.dashboard.compare(
      compareFilters as Record<string, unknown>
    ),
    queryFn: () => fetchDashboardMetrics(compareFilters),
    staleTime: 30_000,
    enabled: compareMode,
    refetchInterval: autoRefresh.refetchInterval,
  });

  // Closes #609: feeds the MTTR section of the export summary. Shares the
  // cache key with MTTRHistogramChart, so this adds no extra request.
  const mttrSample = useQuery({
    queryKey: queryKeys.outages.list(MTTR_SAMPLE_PARAMS),
    queryFn: () => getOutages(MTTR_SAMPLE_PARAMS),
    staleTime: 30_000,
  });

  const mttrBuckets = useMemo(
    () =>
      buildMttrHistogram(mttrSample.data?.items ?? [], {
        dateFrom: filters.date_from,
        dateTo: filters.date_to,
      }),
    [mttrSample.data, filters.date_from, filters.date_to]
  );

  // Closes #601/#603: one outage sample feeds both the breach-risk gauge and
  // the compliance history chart.
  const outagesQuery = useQuery({
    queryKey: queryKeys.outages.list(DASHBOARD_OUTAGE_PARAMS),
    queryFn: () => getOutages(DASHBOARD_OUTAGE_PARAMS),
    staleTime: 30_000,
    refetchInterval: autoRefresh.refetchInterval,
  });

  const outageItems = outagesQuery.data?.items;

  const trendWindow = useMemo(
    () => resolveTrendWindow(filters.date_from, filters.date_to),
    [filters.date_from, filters.date_to]
  );

  const trendSeries = useMemo(
    () => buildSlaTrendSeries(outageItems ?? [], trendWindow),
    [outageItems, trendWindow]
  );

  // The day buckets partition the window and merging is local to each bucket,
  // so the sum is the merged downtime for the whole window.
  const windowDowntimeMinutes = useMemo(
    () => trendSeries.reduce((sum, day) => sum + day.downtimeMinutes, 0),
    [trendSeries]
  );

  const windowMinutes = useMemo(
    () => (trendWindow.to.getTime() - trendWindow.from.getTime()) / 60_000,
    [trendWindow]
  );

  // Closes #602: the site menu is derived from the same sample, so it always
  // lists sites that actually have data behind them.
  const siteOptions = useMemo(
    () => deriveSiteOptions(outageItems ?? []),
    [outageItems]
  );

  const isDashboardRefreshing =
    primary.isFetching ||
    secondary.isFetching ||
    mttrSample.isFetching ||
    outagesQuery.isFetching;

  const handleDashboardRefresh = useCallback(async () => {
    await Promise.all([
      primary.refetch(),
      secondary.refetch(),
      mttrSample.refetch(),
      outagesQuery.refetch(),
    ]);
  }, [primary, secondary, mttrSample, outagesQuery]);

  const onTrendClick = useCallback(
    (point: TrendPoint) => {
      pushOutageDrilldown(point);
    },
    [pushOutageDrilldown]
  );

  const onPenaltyClick = useCallback(
    (point: TrendPoint) => {
      pushPaymentDrilldown('penalty', point);
    },
    [pushPaymentDrilldown]
  );

  const onRewardClick = useCallback(
    (point: TrendPoint) => {
      pushPaymentDrilldown('reward', point);
    },
    [pushPaymentDrilldown]
  );

  // Closes #610: placeholder state that mirrors the real widget geometry, so
  // the first paint already occupies the final layout box and nothing shifts
  // when the metrics query resolves.
  if (primary.isLoading || (primary.isFetching && !primary.data)) {
    return (
      <div className="space-y-6 p-6">
        <div className="space-y-1" aria-hidden="true">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-5 w-96 max-w-full" />
        </div>
        <SkeletonStatus label="Loading SLA metrics" className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {METRIC_CARD_TONES.map((highlight, index) => (
              <SkeletonMetricCard key={index} highlight={highlight} />
            ))}
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SkeletonChart rows={4} />
            <SkeletonChart rows={4} />
          </div>
        </SkeletonStatus>
      </div>
    );
  }

  if (primary.isError || !primary.data) {
    return (
      <RouteErrorState
        title="Dashboard unavailable"
        description="We could not load the latest analytics right now."
        primaryAction={{
          label: 'Retry',
          onClick: () => void primary.refetch(),
        }}
      />
    );
  }

  const metrics = primary.data;
  const netBalance = metrics.rewards.total - metrics.penalties.total;
  const lastUpdated = primary.dataUpdatedAt
    ? new Date(primary.dataUpdatedAt).toLocaleString()
    : 'Not synced yet';
  const cmp = compareMode && secondary.data ? secondary.data : null;
  const isEmptyDataset =
    metrics.trends.length === 0 &&
    metrics.penalties.count === 0 &&
    metrics.rewards.count === 0;

  // Closes #448: quick-preset date range buttons. The range math lives in
  // computePresetRange() so it's covered by plain unit tests; this just
  // applies the result and remembers which preset produced it.
  function applyPreset(preset: DateRangePreset) {
    const { date_from, date_to } = computePresetRange(preset);
    setUrlState({
      date_from,
      date_to,
      preset,
      compare: compareMode ? '1' : '0',
    });
  }

  // Closes #450: client-side PDF export of the current KPI summary + trend chart.
  async function handleExportPdf() {
    try {
      const filename = await exportSlaReportPdf(metrics, filters);
      toast(`Exported ${filename}.`, 'success');
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Failed to export the PDF report.';
      toast(message, 'error');
    }
  }

  // Closes #606: every dashboard card is described once here and handed to
  // DashboardGrid, so it can be reordered, hidden, and restored from
  // localStorage. Only the widget list and the ids change; the markup each
  // widget renders is exactly what this view rendered before.
  const kpiCards = (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <KPICard
        title="SLA Compliance"
        definition={KPI_DEFINITIONS.slaCompliance}
        value={`${metrics.sla_compliance_percentage.toFixed(1)}%`}
        subtitle={
          cmp
            ? `vs ${cmp.sla_compliance_percentage.toFixed(1)}% (${delta(metrics.sla_compliance_percentage, cmp.sla_compliance_percentage)}pp)`
            : 'Overall compliance rate'
        }
        highlight={metrics.sla_compliance_percentage >= 90 ? 'green' : 'red'}
        onClick={() => pushOutageDrilldown()}
        actionLabel="Open filtered outages"
      />
      <KPICard
        title="Total Penalties"
        definition={KPI_DEFINITIONS.totalPenalties}
        value={`$${metrics.penalties.total.toLocaleString()}`}
        subtitle={
          cmp
            ? `vs $${cmp.penalties.total.toLocaleString()} (${delta(metrics.penalties.total, cmp.penalties.total)})`
            : `${metrics.penalties.count} incidents`
        }
        highlight="red"
        onClick={() => pushPaymentDrilldown('penalty')}
        actionLabel="Open filtered penalty payments"
      />
      <KPICard
        title="Total Rewards"
        definition={KPI_DEFINITIONS.totalRewards}
        value={`$${metrics.rewards.total.toLocaleString()}`}
        subtitle={
          cmp
            ? `vs $${cmp.rewards.total.toLocaleString()} (${delta(metrics.rewards.total, cmp.rewards.total)})`
            : `${metrics.rewards.count} achievements`
        }
        highlight="green"
        onClick={() => pushPaymentDrilldown('reward')}
        actionLabel="Open filtered reward payments"
      />
      <KPICard
        title="Net Balance"
        definition={KPI_DEFINITIONS.netBalance}
        value={`${netBalance >= 0 ? '+' : ''}$${netBalance.toLocaleString()}`}
        subtitle={(() => {
          if (!cmp) return 'Rewards minus penalties';
          const cmpNet = cmp.rewards.total - cmp.penalties.total;
          return `vs ${cmpNet >= 0 ? '+' : ''}$${cmpNet.toLocaleString()} (${delta(netBalance, cmpNet)})`;
        })()}
        highlight={netBalance >= 0 ? 'green' : 'red'}
        onClick={() =>
          pushPaymentDrilldown(netBalance >= 0 ? 'reward' : 'penalty')
        }
        actionLabel="Open filtered payment drilldown"
      />
    </div>
  );

  const trendCharts = (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <SLATrendChart
        data={metrics.trends}
        onPointClick={onTrendClick}
        dateRangeLabel={primaryRangeLabel}
      />
      <PenaltiesRewardsChart
        data={metrics.trends}
        onPenaltyClick={onPenaltyClick}
        onRewardClick={onRewardClick}
      />
    </div>
  );

  const comparisonSection = (
    <>
      {cmp && cmp.trends.length > 0 ? (
        <div>
          <p className="mb-3 text-sm font-semibold text-gray-500 uppercase tracking-wide">
            Comparison Window — {compareLabel}
          </p>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SLATrendChart data={cmp.trends} dateRangeLabel={compareLabel} />
            <PenaltiesRewardsChart data={cmp.trends} />
          </div>
        </div>
      ) : null}

      {compareMode && secondary.isLoading ? (
        <div className="rounded-lg border border-dashed border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-600">
          Loading comparison data for {compareLabel}…
        </div>
      ) : null}

      {compareMode && cmp && cmp.trends.length === 0 && !secondary.isLoading ? (
        <div className="rounded-lg border border-dashed border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-700">
          No data available for the comparison window ({compareLabel}). Adjust
          the comparison dates or disable compare mode.
        </div>
      ) : null}

      {compareMode && secondary.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Failed to load comparison data.{' '}
          <button
            type="button"
            onClick={() => void secondary.refetch()}
            className="font-medium hover:underline"
          >
            Retry
          </button>
        </div>
      ) : null}
    </>
  );

  const widgets: DashboardWidget[] = [
    {
      id: 'breach-countdown',
      title: 'SLA Breach Countdown',
      render: () => <SLABreachCountdownCard />,
    },
    { id: 'kpi-cards', title: 'KPI Summary', render: () => kpiCards },
    {
      id: 'financial-summary',
      title: 'Penalty and Reward Settlement',
      render: () => <FinancialSummaryWidget metrics={metrics} />,
    },
    {
      id: 'trend-charts',
      title: 'Compliance and Payout Trends',
      render: () => trendCharts,
    },
    {
      id: 'mttr-histogram',
      title: 'MTTR Distribution',
      render: () => (
        <MTTRHistogramChart
          dateFrom={filters.date_from}
          dateTo={filters.date_to}
        />
      ),
    },
    {
      id: 'penalty-credits',
      title: 'Penalty Credits',
      render: () => <PenaltyCreditsWidget metrics={metrics} />,
    },
    ...(compareMode
      ? [
          {
            id: 'comparison',
            title: `Comparison Window (${compareLabel})`,
            render: () => comparisonSection,
          },
        ]
      : []),
  ];

  return (
    <div className="space-y-6 p-6">
      {/* Closes #604: sticky critical-outage alert, pinned above the header. */}
      <OutageAlertBanner />

      {/* Closes #605: SLA breach alert with an Open Remediation action. */}
      <BreachToast />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold text-gray-800">
            SLA Analytics Dashboard
          </h1>
          <p className="text-sm text-gray-500">
            Live backend analytics for compliance, payouts, and trend movement.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {/* Closes #611: readiness pill in the header control row. */}
          <SystemStatusWidget />
          <span className="text-xs uppercase tracking-wide text-gray-400">
            Updated {lastUpdated}
          </span>
          <AutoRefreshControl
            value={autoRefresh.intervalMs}
            onChange={autoRefresh.setIntervalMs}
            isTabVisible={autoRefresh.isTabVisible}
          />
          <button
            type="button"
            onClick={() => setCompareMode(!compareMode)}
            className={`rounded-lg border px-3 py-2 text-sm font-medium transition-colors ${compareMode ? 'border-blue-400 bg-blue-50 text-blue-700' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
          >
            {compareMode ? 'Exit Compare' : 'Compare'}
          </button>
          <button
            type="button"
            onClick={() => downloadSnapshot(metrics)}
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
          >
            Export
          </button>
          <button
            type="button"
            onClick={() => setIsExportModalOpen(true)}
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
          >
            Export Summary
          </button>
          <button
            type="button"
            onClick={() => void handleExportPdf()}
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
          >
            Export PDF Report
          </button>
          <button
            type="button"
            onClick={() => void shareSnapshot(metrics)}
            className="rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
          >
            Share snapshot
          </button>
          <button
            type="button"
            onClick={() => void handleDashboardRefresh()}
            disabled={isDashboardRefreshing}
            aria-label="Refresh dashboard"
            className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${isDashboardRefreshing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            {isDashboardRefreshing ? 'Refreshing' : 'Refresh'}
          </button>
        </div>
      </div>

      {compareMode && secondary.isLoading ? (
        <p className="text-sm text-gray-400">Loading comparison window…</p>
      ) : null}

      <div
        className="flex flex-wrap gap-2 text-sm text-slate-600 mb-2"
        role="group"
        aria-label="Quick date range presets"
      >
        {DATE_RANGE_PRESETS.map(({ key, label }) => (
          <button
            key={key}
            type="button"
            onClick={() => applyPreset(key)}
            aria-pressed={urlState.preset === key}
            className={`rounded-full px-3 py-1 transition-colors ${
              urlState.preset === key
                ? 'bg-blue-100 font-semibold text-blue-700'
                : 'hover:bg-slate-100 hover:underline'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm md:grid-cols-4">
        <label className="space-y-1 text-xs">
          <span className="font-medium text-slate-600">From</span>
          <input
            type="date"
            className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
            value={filters.date_from ?? ''}
            onChange={(e) => set('date_from', e.target.value)}
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-slate-600">To</span>
          <input
            type="date"
            className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
            value={filters.date_to ?? ''}
            onChange={(e) => set('date_to', e.target.value)}
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-medium text-slate-600">Severity</span>
          <select
            className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
            value={filters.severity ?? ''}
            onChange={(e) => set('severity', e.target.value)}
          >
            {SEVERITIES.map((s) => (
              <option key={s} value={s}>
                {s || 'All'}
              </option>
            ))}
          </select>
        </label>
        {/* Closes #602: a controlled site dropdown replaces the free-text
            input, so the filter value is always one the data actually has. */}
        <SiteSelector
          options={siteOptions}
          value={urlState.site}
          onChange={(siteId) => set('site', siteId)}
          loading={outagesQuery.isLoading}
        />
      </div>

      {compareMode ? (
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-blue-200 bg-blue-50/50 p-4 shadow-sm md:grid-cols-4">
          <p className="col-span-full text-xs font-medium text-blue-700">
            Comparison window: {compareLabel}
          </p>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-600">Compare from</span>
            <input
              type="date"
              className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
              value={urlState.compare_from}
              onChange={(e) => setUrlState({ compare_from: e.target.value })}
              placeholder="Auto if empty"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="font-medium text-slate-600">Compare to</span>
            <input
              type="date"
              className="w-full rounded border border-slate-200 bg-white px-2 py-1.5 text-sm"
              value={urlState.compare_to}
              onChange={(e) => setUrlState({ compare_to: e.target.value })}
              placeholder="Auto if empty"
            />
          </label>
          <p className="col-span-2 text-xs text-slate-500 self-center">
            Leave blank to auto-compare against the previous period of equal
            length.
          </p>
        </div>
      ) : null}

      {/* Closes #601/#603: error-budget gauge and compliance history. */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <RiskGauge
          downtimeMinutes={windowDowntimeMinutes}
          windowMinutes={windowMinutes}
        />
        <SlaTrendChart
          outages={outageItems ?? []}
          dateFrom={filters.date_from}
          dateTo={filters.date_to}
        />
      </div>

      {isEmptyDataset ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-600">
          No dashboard data matches the current filters yet. Export and share
          still include the active filter state so you can reference the empty
          view.
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KPICard
          title="SLA Compliance"
          definition={KPI_DEFINITIONS.slaCompliance}
          value={`${metrics.sla_compliance_percentage.toFixed(1)}%`}
          subtitle={
            cmp
              ? `vs ${cmp.sla_compliance_percentage.toFixed(1)}% (${delta(metrics.sla_compliance_percentage, cmp.sla_compliance_percentage)}pp)`
              : 'Overall compliance rate'
          }
          highlight={metrics.sla_compliance_percentage >= 90 ? 'green' : 'red'}
          onClick={() => pushOutageDrilldown()}
          actionLabel="Open filtered outages"
        />
        <KPICard
          title="Total Penalties"
          definition={KPI_DEFINITIONS.totalPenalties}
          value={`$${metrics.penalties.total.toLocaleString()}`}
          subtitle={
            cmp
              ? `vs $${cmp.penalties.total.toLocaleString()} (${delta(metrics.penalties.total, cmp.penalties.total)})`
              : `${metrics.penalties.count} incidents`
          }
          highlight="red"
          onClick={() => pushPaymentDrilldown('penalty')}
          actionLabel="Open filtered penalty payments"
        />
        <KPICard
          title="Total Rewards"
          definition={KPI_DEFINITIONS.totalRewards}
          value={`$${metrics.rewards.total.toLocaleString()}`}
          subtitle={
            cmp
              ? `vs $${cmp.rewards.total.toLocaleString()} (${delta(metrics.rewards.total, cmp.rewards.total)})`
              : `${metrics.rewards.count} achievements`
          }
          highlight="green"
          onClick={() => pushPaymentDrilldown('reward')}
          actionLabel="Open filtered reward payments"
        />
        <KPICard
          title="Net Balance"
          definition={KPI_DEFINITIONS.netBalance}
          value={`${netBalance >= 0 ? '+' : ''}$${netBalance.toLocaleString()}`}
          subtitle={(() => {
            if (!cmp) return 'Rewards minus penalties';
            const cmpNet = cmp.rewards.total - cmp.penalties.total;
            return `vs ${cmpNet >= 0 ? '+' : ''}$${cmpNet.toLocaleString()} (${delta(netBalance, cmpNet)})`;
          })()}
          highlight={netBalance >= 0 ? 'green' : 'red'}
          onClick={() =>
            pushPaymentDrilldown(netBalance >= 0 ? 'reward' : 'penalty')
          }
          actionLabel="Open filtered payment drilldown"
        />
      </div>

      {/* Closes #600: MTTR/MTBF with previous-cycle trend indicators. */}
      <MttrMtbfCards dateFrom={filters.date_from} dateTo={filters.date_to} />

      <FinancialSummaryWidget metrics={metrics} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SLATrendChart
          data={metrics.trends}
          onPointClick={onTrendClick}
          dateRangeLabel={primaryRangeLabel}
        />
        <PenaltiesRewardsChart
          data={metrics.trends}
          onPenaltyClick={onPenaltyClick}
          onRewardClick={onRewardClick}
        />
      </div>

      <MTTRHistogramChart
        dateFrom={filters.date_from}
        dateTo={filters.date_to}
      />

      {cmp && cmp.trends.length > 0 ? (
        <div>
          <p className="mb-3 text-sm font-semibold text-gray-500 uppercase tracking-wide">
            Comparison Window — {compareLabel}
          </p>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <SLATrendChart data={cmp.trends} dateRangeLabel={compareLabel} />
            <PenaltiesRewardsChart data={cmp.trends} />
          </div>
        </div>
      ) : null}

      {compareMode && secondary.isLoading ? (
        <div className="rounded-lg border border-dashed border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-600">
          Loading comparison data for {compareLabel}…
        </div>
      ) : null}

      {compareMode && cmp && cmp.trends.length === 0 && !secondary.isLoading ? (
        <div className="rounded-lg border border-dashed border-yellow-200 bg-yellow-50 px-4 py-3 text-sm text-yellow-700">
          No data available for the comparison window ({compareLabel}). Adjust
          the comparison dates or disable compare mode.
        </div>
      ) : null}

      {compareMode && secondary.isError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          Failed to load comparison data.{' '}
          <button
            type="button"
            onClick={() => void secondary.refetch()}
            className="font-medium hover:underline"
          >
            Retry
          </button>
        </div>
      ) : null}

      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        metrics={metrics}
        filters={filters}
        mttrBuckets={mttrBuckets}
        onExported={(filename) => toast(`Exported ${filename}.`, 'success')}
      />
    </div>
  );
}
