import React from 'react';
import { Button } from './button';
import { cn } from '@/lib/utils';

interface EmptyStateProps {
  icon?: React.ElementType;
  title: string;
  description?: string;
  action?: {
    label: string;
    onClick: () => void;
  };
  className?: string;
}

/**
 * Displays a centered message for an empty collection or result set.
 *
 * `title` is required. Optional props are a decorative icon component,
 * `description`, `className`, and an `action` with a button `label` and
 * `onClick` handler. For example:
 * `<EmptyState title="No results" description="Try changing your filters." />`
 */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center space-y-4 rounded-lg border border-dashed p-8 text-center',
        className
      )}
    >
      {Icon && <Icon className="h-12 w-12 text-gray-400" aria-hidden="true" />}
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">{title}</h3>
        {description && <p className="text-sm text-gray-500">{description}</p>}
      </div>
      {action && (
        <Button onClick={action.onClick} variant="outline">
          {action.label}
        </Button>
      )}
    </div>
  );
}
