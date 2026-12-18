'use client';

import type { ReactNode } from 'react';

import EmptyState from '@/components/emptyState/EmptyState';
import { WebhookListSkeleton } from '@/components/ui/loading-and-session';
import type { Webhook } from '@/types/webhook';

export interface WebhookListProps {
  /** Endpoints registered for the workspace. */
  webhooks: Webhook[];
  /** True while the endpoint query is in flight. */
  isLoading?: boolean;
  /** Endpoint whose delivery panel is expanded, if any. */
  selectedId?: string | null;
  /** Toggles the delivery history panel for one endpoint. */
  onToggleDeliveries: (webhook: Webhook) => void;
  /** Opens the edit form for one endpoint. */
  onEdit: (webhook: Webhook) => void;
  /** Opens the secret rotation panel for one endpoint. */
  onRotateSecret: (webhook: Webhook) => void;
  /** Opens the delete confirmation dialog for one endpoint. */
  onRequestDelete: (webhook: Webhook) => void;
  /** Renders the expanded delivery panel below a row. */
  renderDetails?: (webhook: Webhook) => ReactNode;
  /** Creates the first endpoint from the empty state. */
  onCreate?: () => void;
}

/**
 * Consistent list surface for registered webhook endpoints.
 *
 * Loading, empty, and populated states all render in one place so every
 * webhook surface shows the same skeleton, the same empty state (with a call
 * to action), and the same row affordances.
 *
 * Closes #1146 — consistent empty state for the webhooks list: the list,
 * delivery history, and dead-letter tables share the same empty states.
 */
export function WebhookList({
  webhooks,
  isLoading = false,
  selectedId = null,
  onToggleDeliveries,
  onEdit,
  onRotateSecret,
  onRequestDelete,
  renderDetails,
  onCreate,
}: WebhookListProps) {
  if (isLoading) {
    return (
      <div data-testid="webhook-list-loading" role="status">
        <p className="sr-only">Loading webhooks…</p>
        <WebhookListSkeleton />
      </div>
    );
  }

  if (webhooks.length === 0) {
    return (
      <div data-testid="webhook-list-empty">
        <EmptyState
          kind="no-data"
          title="No webhooks configured yet."
          description="Register an endpoint to receive outage, SLA, and payment events the moment they happen."
          action={
            onCreate
              ? { label: 'Register first endpoint', onClick: onCreate }
              : undefined
          }
        />
      </div>
    );
  }

  return (
    <ul
      data-testid="webhook-list"
      className="space-y-3"
      aria-label="Registered webhook endpoints"
    >
      {webhooks.map((webhook) => (
        <li
          key={webhook.id}
          className="rounded-xl border bg-white p-4 shadow-sm"
          data-selected={selectedId === webhook.id || undefined}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-gray-800">
                {webhook.url}
              </p>
              <p className="mt-0.5 text-xs text-gray-400">
                {webhook.events.join(', ') || 'no topics subscribed'} &middot;{' '}
                <span
                  className={
                    webhook.active ? 'text-green-600' : 'text-gray-400'
                  }
                >
                  {webhook.active ? 'Active' : 'Inactive'}
                </span>
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                onClick={() => onToggleDeliveries(webhook)}
                className="rounded border px-2 py-1 text-xs text-gray-600 hover:bg-gray-50"
              >
                {selectedId === webhook.id ? 'Hide deliveries' : 'Deliveries'}
              </button>
              <button
                type="button"
                onClick={() => onEdit(webhook)}
                className="rounded border px-2 py-1 text-xs text-gray-600 hover:bg-gray-50"
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => onRotateSecret(webhook)}
                className="rounded border border-amber-200 px-2 py-1 text-xs text-amber-700 hover:bg-amber-50"
              >
                Rotate Secret
              </button>
              <button
                type="button"
                onClick={() => onRequestDelete(webhook)}
                data-testid={`webhook-delete-button-${webhook.id}`}
                className="rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50"
              >
                Delete
              </button>
            </div>
          </div>
          {selectedId === webhook.id ? renderDetails?.(webhook) : null}
        </li>
      ))}
    </ul>
  );
}

export default WebhookList;
