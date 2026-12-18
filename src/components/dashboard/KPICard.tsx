import React from 'react';
import type { KPIConfidence } from '@/services/analytics';
import { SkeletonMetricCard, SkeletonStatus } from '@/components/ui/skeleton';

import { RouteLoadingState } from '@/components/ui/route-state';
import MetricDefinitionTip from './MetricDefinitionTip';

interface KPICardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  highlight?: 'green' | 'red' | 'blue' | 'yellow';
  confidence?: KPIConfidence;
  onClick?: () => void;
  actionLabel?: string;
  /** Precise definition of how the metric is computed (#1017). */
  definition?: string;
  loading?: boolean;
}

const highlightMap: Record<string, string> = {
  green: 'border-green-500 bg-green-50',
  red: 'border-red-500 bg-red-50',
  blue: 'border-blue-500 bg-blue-50',
  yellow: 'border-yellow-500 bg-yellow-50',
};

const valueColorMap: Record<string, string> = {
  green: 'text-green-700',
  red: 'text-red-700',
  blue: 'text-blue-700',
  yellow: 'text-yellow-700',
};

const KPICard: React.FC<KPICardProps> = ({
  title,
  value,
  subtitle,
  highlight = 'blue',
  confidence,
  onClick,
  actionLabel,
  definition,
  loading,
}) => {
  if (loading) {
    return (
      <RouteLoadingState
        title={title}
        description={`Loading ${title} metrics`}
        icon={
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-slate-300 border-t-slate-700" />
        }
      />
    );
  }

  const interactive = typeof onClick === 'function';

  return (
    <div
      className={`relative rounded-xl border-l-4 shadow-sm ${highlightMap[highlight]} ${interactive ? 'transition-transform hover:-translate-y-0.5' : ''}`}
    >
      {/* #1017: rendered as a sibling of the interactive region (not nested
          inside the card's button) so the placed affordance stays valid HTML
          and remains independently keyboard-focusable. */}
      {definition ? (
        <span className="absolute right-3 top-3 z-10">
          <MetricDefinitionTip title={title} definition={definition} />
        </span>
      ) : null}
      {interactive ? (
        <button
          type="button"
          onClick={onClick}
          aria-label={actionLabel ?? `Open ${title} details`}
          className="w-full p-5 text-left focus:outline-none focus:ring-2 focus:ring-slate-400 focus:ring-inset"
        >
          <div className="flex items-start justify-between">
            <p className="text-sm font-medium text-gray-500">{title}</p>
            {confidence && (
              <div className="flex flex-col items-end gap-0.5">
                <span
                  className={`text-xs font-medium ${
                    confidence.isSparse ? 'text-amber-500' : 'text-gray-400'
                  }`}
                  title={confidence.warning}
                >
                  {confidence.confidence}% conf.
                </span>
                <span className="text-[10px] text-gray-400">
                  n={confidence.sampleSize}
                </span>
              </div>
            )}
          </div>
          <p className={`mt-1 text-3xl font-bold ${valueColorMap[highlight]}`}>
            {value}
          </p>
          {subtitle && <p className="mt-1 text-xs text-gray-400">{subtitle}</p>}
          {confidence?.warning && (
            <p className="mt-1 text-xs text-amber-500">{confidence.warning}</p>
          )}
        </button>
      ) : (
        <div className="p-5">
          <div className="flex items-start justify-between">
            <p className="text-sm font-medium text-gray-500">{title}</p>
            {confidence && (
              <div className="flex flex-col items-end gap-0.5">
                <span
                  className={`text-xs font-medium ${
                    confidence.isSparse ? 'text-amber-500' : 'text-gray-400'
                  }`}
                  title={confidence.warning}
                >
                  {confidence.confidence}% conf.
                </span>
                <span className="text-[10px] text-gray-400">
                  n={confidence.sampleSize}
                </span>
              </div>
            )}
          </div>
          <p className={`mt-1 text-3xl font-bold ${valueColorMap[highlight]}`}>
            {value}
          </p>
          {subtitle && <p className="mt-1 text-xs text-gray-400">{subtitle}</p>}
          {confidence?.warning && (
            <p className="mt-1 text-xs text-amber-500">{confidence.warning}</p>
          )}
        </div>
      )}
    </div>
  );
};

export default KPICard;
