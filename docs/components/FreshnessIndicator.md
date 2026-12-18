# FreshnessIndicator

`FreshnessIndicator` renders a small badge showing how recently dashboard data was updated.

## Props

| Prop | Type | Required | Description |
| --- | --- | --- | --- |
| `lastUpdated` | `string \| Date` | Yes | Timestamp of the latest successful data refresh. ISO strings and `Date` objects are supported. |

## Behavior

- `Freshness` (< 5 minutes): green "Fresh" badge.
- `Stale` (5-30 minutes): yellow "Stale" badge with warning styling.
- `Expired` (>= 30 minutes): red "Expired" badge.
- The relative age label updates every 60 seconds while mounted.

## Usage

```tsx
import FreshnessIndicator from '@/components/dashboard/FreshnessIndicator';

export function DashboardHeader({ lastUpdated }: { lastUpdated: string }) {
  return (
    <div className="flex items-center gap-2">
      <h2>Dashboard</h2>
      <FreshnessIndicator lastUpdated={lastUpdated} />
    </div>
  );
}
```

Use the prop name `lastUpdated` (not `timestamp`/`updatedAt`) to match the component API.
