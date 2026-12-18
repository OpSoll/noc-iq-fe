'use client';

import { useSearchParams } from 'next/navigation';
import { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FixedSizeList } from 'react-window';
import {
  fetchWebhooks,
  createWebhook,
  updateWebhook,
  deleteWebhook,
  fetchWebhookDeliveries,
  retryDelivery,
  testWebhookConnection,
  rotateWebhookSecret,
} from '@/services/webhookService';
import { saveDraft, loadDraft, clearDraft } from '@/lib/drafts';
import { formatTimestamp } from '@/lib/time';
import type { Webhook, WebhookDelivery } from '@/types/webhook';
import { WebhookDeliveryChart } from '@/components/webhooks/WebhookDeliveryChart';
import { DeliverySearchFilter } from '@/components/webhooks/DeliverySearchFilter';
import { DeliveryStatusLegend } from '@/components/webhooks/DeliveryStatusLegend';
import {
  readDeliveryLogFilters,
  filterDeliveryLogs,
  type DeliveryLogFilters,
  updateDeliveryLogUrl,
} from '@/lib/webhookDeliveryFilter';
import { JsonPayloadViewer } from '@/components/webhooks/JsonPayloadViewer';
import { useToast } from '@/components/ui/toast';
import { RotateSecretModal } from '@/components/webhooks/RotateSecretModal';
import { validateWebhookForm } from '@/lib/webhookForm';

const AVAILABLE_EVENTS = [
  'outage.created',
  'outage.resolved',
  'payment.processed',
  'sla.breached',
];
const DRAFT_KEY = 'webhook-new';

export default function WebhooksPage() {
  const qc = useQueryClient();
  const toast = useToast();
  const [selectedWebhook, setSelectedWebhook] = useState<Webhook | null>(null);
  const [inspectedDelivery, setInspectedDelivery] =
    useState<WebhookDelivery | null>(null);
  const [rotatingWebhookId, setRotatingWebhookId] = useState<string | null>(
    null
  );
  const [showForm, setShowForm] = useState(false);
  const [formUrl, setFormUrl] = useState('');
  const [formEvents, setFormEvents] = useState<string[]>([]);
  const [formError, setFormError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hasDraft] = useState(() => !!loadDraft(DRAFT_KEY));
  const [draftRestoreShown, setDraftRestoreShown] = useState(hasDraft);
  const [draftRestored, setDraftRestored] = useState(hasDraft);

  const searchParams = useSearchParams();
  const [deliveryFilters, setDeliveryFilters] = useState<DeliveryLogFilters>(
    () => readDeliveryLogFilters(searchParams)
  );

  useEffect(() => {
    const restoreFiltersFromUrl = () => {
      setDeliveryFilters(
        readDeliveryLogFilters(new URLSearchParams(window.location.search))
      );
    };

    window.addEventListener('popstate', restoreFiltersFromUrl);
    return () => window.removeEventListener('popstate', restoreFiltersFromUrl);
  }, []);

  useEffect(() => {
    if (!showForm || editingId || !draftRestored) return;
    const timer = setInterval(() => {
      saveDraft(DRAFT_KEY, {
        url: formUrl,
        events: JSON.stringify(formEvents),
      });
    }, 3000);
    return () => clearInterval(timer);
  }, [showForm, editingId, draftRestored, formUrl, formEvents]);

  function restoreWebhookDraft() {
    const draft = loadDraft(DRAFT_KEY);
    if (draft) {
      setFormUrl(draft.values.url || '');
      try {
        setFormEvents(JSON.parse(draft.values.events || '[]'));
      } catch {
        setFormEvents([]);
      }
    }
    setDraftRestoreShown(false);
  }

  function dismissWebhookDraft() {
    clearDraft(DRAFT_KEY);
    setDraftRestoreShown(false);
  }

  const { data: webhooks = [], isLoading } = useQuery({
    queryKey: ['webhooks'],
    queryFn: fetchWebhooks,
  });

  const { data: deliveries = [], isLoading: deliveriesLoading } = useQuery({
    queryKey: ['webhook-deliveries', selectedWebhook?.id],
    queryFn: () => fetchWebhookDeliveries(selectedWebhook!.id),
    enabled: !!selectedWebhook,
  });

  const filteredDeliveries = useMemo(() => {
    return filterDeliveryLogs(deliveries, deliveryFilters, {
      webhookUrl: selectedWebhook?.url,
    });
  }, [deliveries, deliveryFilters, selectedWebhook?.url]);

  const [customHeaders, setCustomHeaders] = useState<
    Array<{ key: string; value: string }>
  >([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [disableThreshold, setDisableThreshold] = useState(5);

  const addHeader = () =>
    setCustomHeaders([...customHeaders, { key: '', value: '' }]);
  const removeHeader = (index: number) =>
    setCustomHeaders(customHeaders.filter((_, i) => i !== index));
  const updateHeader = (index: number, k: string, v: string) => {
    const updated = [...customHeaders];
    updated[index] = { key: k, value: v };
    setCustomHeaders(updated);
  };

  const handleExportCSV = () => {
    const headers = ['ID', 'Event', 'Response Code', 'Timestamp'];
    const rows = filteredDeliveries.map((d) => [
      d.id,
      d.event,
      d.response_code ?? 'N/A',
      d.created_at,
    ]);
    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const link = document.createElement('a');
    link.href = encodeURI(csvContent);
    link.download = 'webhook_deliveries.csv';
    link.click();
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(filteredDeliveries, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'webhook_deliveries.json';
    link.click();
  };
  const [maxRetries, setMaxRetries] = useState(3);
  const [backoffSeconds, setBackoffSeconds] = useState(5);

  const verifySnippetNode = `const crypto = require('crypto');
const signature = req.headers['x-signature'];
const hash = crypto.createHmac('sha256', secret).update(payload).digest('hex');
const isValid = crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(hash));`;

  const verifySnippetPython = `import hmac, hashlib
signature = request.headers.get('X-Signature')
hash = hmac.new(secret.encode(), payload.encode(), hashlib.sha256).hexdigest()
is_valid = hmac.compare_digest(signature, hash)`;

  const createMutation = useMutation({
    mutationFn: createWebhook,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['webhooks'] });
      clearDraft(DRAFT_KEY);
      resetForm();
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: Parameters<typeof updateWebhook>[1];
    }) => updateWebhook(id, payload),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['webhooks'] });
      resetForm();
    },
    onError: (err: Error) => setFormError(err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: deleteWebhook,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['webhooks'] });
      if (selectedWebhook) setSelectedWebhook(null);
    },
  });

  const rotateMutation = useMutation({
    mutationFn: ({
      webhookId,
      graceHours,
    }: {
      webhookId: string;
      graceHours: number;
    }) => rotateWebhookSecret(webhookId, { grace_period_hours: graceHours }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['webhooks'] });
      setRotatingWebhookId(null);
    },
  });

  const retryMutation = useMutation({
    mutationFn: ({
      webhookId,
      deliveryId,
    }: {
      webhookId: string;
      deliveryId: string;
    }) => retryDelivery(webhookId, deliveryId),
    onSuccess: () => {
      qc.invalidateQueries({
        queryKey: ['webhook-deliveries', selectedWebhook?.id],
      });
      toast('Webhook redelivery triggered.', 'success');
    },
    onError: (err: Error) =>
      toast(err.message || 'Webhook redelivery failed.', 'error'),
  });

  const testConnectionMutation = useMutation({
    mutationFn: testWebhookConnection,
  });

  function resetForm() {
    setShowForm(false);
    setFormUrl('');
    setFormEvents([]);
    setFormError(null);
    setEditingId(null);
    clearDraft(DRAFT_KEY);
  }

  function openCreate() {
    setEditingId(null);
    setFormUrl('');
    setFormEvents([]);
    setFormError(null);
    setShowForm(true);
  }

  function openEdit(wh: Webhook) {
    setEditingId(wh.id);
    setFormUrl(wh.url);
    setFormEvents(wh.events);
    setFormError(null);
    setShowForm(true);
  }

  function updateDeliveryFilters(next: DeliveryLogFilters) {
    window.history.pushState(
      {},
      '',
      updateDeliveryLogUrl(window.location.href, next)
    );
    setDeliveryFilters(next);
  }

  function toggleEvent(event: string) {
    setFormEvents((prev) =>
      prev.includes(event) ? prev.filter((e) => e !== event) : [...prev, event]
    );
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);
    const urlError = validateWebhookForm({
      url: formUrl,
      description: '',
      secret: '',
      topics: formEvents,
    }).url;
    if (urlError) {
      setFormError(urlError);
      return;
    }
    if (formEvents.length === 0) {
      setFormError('Select at least one event.');
      return;
    }

    if (editingId) {
      updateMutation.mutate({
        id: editingId,
        payload: { url: formUrl, events: formEvents },
      });
    } else {
      createMutation.mutate({ url: formUrl, events: formEvents });
    }
  }

  function handleTestConnection() {
    const urlError = validateWebhookForm({
      url: formUrl,
      description: '',
      secret: '',
      topics: ['outage.created'],
    }).url;
    if (urlError) {
      setFormError(urlError);
      return;
    }
    setFormError(null);
    testConnectionMutation.mutate(formUrl);
  }

  const isSaving = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="mx-auto max-w-4xl space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">Webhooks</h1>
          <p className="text-sm text-gray-500">
            Manage webhook endpoints and delivery history.
          </p>
        </div>
        <button
          onClick={openCreate}
          className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
        >
          + New webhook
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          aria-labelledby="webhook-form-heading"
          className="space-y-4 rounded-xl border bg-white p-5 shadow-sm"
        >
          <h2
            id="webhook-form-heading"
            className="text-base font-semibold text-gray-700"
          >
            {editingId ? 'Edit webhook' : 'New webhook'}
          </h2>

          {draftRestoreShown && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-800">
              <span>You have an unsaved draft. </span>
              <button
                onClick={restoreWebhookDraft}
                className="font-medium underline hover:text-amber-900"
              >
                Restore
              </button>
              <span> | </span>
              <button
                onClick={dismissWebhookDraft}
                className="font-medium underline hover:text-amber-900"
              >
                Discard
              </button>
            </div>
          )}

          <div className="space-y-1">
            <label className="block text-sm font-medium text-gray-700">
              Payload URL
            </label>
            <div className="flex items-center gap-2">
              <input
                type="url"
                required
                value={formUrl}
                onChange={(e) => setFormUrl(e.target.value)}
                placeholder="https://example.com/webhook"
                className="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
              />
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={!formUrl || testConnectionMutation.isPending}
                className="shrink-0 rounded-lg border px-3 py-2 text-sm text-gray-600 hover:bg-gray-50 disabled:opacity-40"
              >
                {testConnectionMutation.isPending
                  ? 'Testing…'
                  : 'Test Connection'}
              </button>
            </div>
            {testConnectionMutation.data && (
              <p className="text-xs text-green-600">
                HTTP {testConnectionMutation.data.statusCode} &middot;{' '}
                {testConnectionMutation.data.latencyMs}ms
              </p>
            )}
            {testConnectionMutation.isError && (
              <p className="text-xs text-red-600">
                {(testConnectionMutation.error as Error).message ||
                  'Connection test failed.'}
              </p>
            )}
          </div>

          <div className="space-y-2">
            <p className="text-sm font-medium text-gray-700">Events</p>
            <div className="flex flex-wrap gap-2">
              {AVAILABLE_EVENTS.map((ev) => (
                <label
                  key={ev}
                  className="flex cursor-pointer items-center gap-1.5 text-sm"
                >
                  <input
                    type="checkbox"
                    checked={formEvents.includes(ev)}
                    onChange={() => toggleEvent(ev)}
                    className="rounded"
                  />
                  {ev}
                </label>
              ))}
            </div>
          </div>

          {formError && (
            <p className="rounded-lg bg-red-50 px-4 py-2 text-sm text-red-600">
              {formError}
            </p>
          )}

          <div className="relative group">
            <span className="text-xs text-blue-600 cursor-pointer underline">
              View Event Payload Schema
            </span>
            <div className="hidden group-hover:block absolute left-0 bottom-6 bg-slate-900 text-white text-xs rounded p-3 w-64 shadow-lg z-50">
              <p className="font-bold border-b pb-1 mb-1">Payload Fields:</p>
              <p>
                <strong>id:</strong> string (UUID)
              </p>
              <p>
                <strong>event:</strong> string (event name)
              </p>
              <p>
                <strong>timestamp:</strong> number (epoch millis)
              </p>
              <p>
                <strong>data:</strong> object (event content)
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={isSaving}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40"
            >
              {isSaving ? 'Saving…' : 'Save'}
            </button>
            <button
              type="button"
              onClick={resetForm}
              className="rounded-lg border px-4 py-2 text-sm text-gray-600 hover:bg-gray-50"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <section aria-labelledby="webhooks-list-heading">
        <h2 id="webhooks-list-heading" className="sr-only">
          Configured webhooks
        </h2>
        {isLoading ? (
          <p role="status" className="text-sm text-gray-400">
            Loading webhooks…
          </p>
        ) : webhooks.length === 0 ? (
          <p className="text-sm text-gray-400">No webhooks configured yet.</p>
        ) : (
          <div className="space-y-3">
            {webhooks.map((wh) => (
              <div
                key={wh.id}
                className="rounded-xl border bg-white p-4 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-800">
                      {wh.url}
                    </p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      {wh.events.join(', ')} &middot;{' '}
                      <span
                        className={
                          wh.active ? 'text-green-600' : 'text-gray-400'
                        }
                      >
                        {wh.active ? 'Active' : 'Inactive'}
                      </span>
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedWebhook(
                          selectedWebhook?.id === wh.id ? null : wh
                        )
                      }
                      aria-label={`${selectedWebhook?.id === wh.id ? 'Hide deliveries' : 'View deliveries'} for ${wh.url}`}
                      aria-expanded={selectedWebhook?.id === wh.id}
                      className="rounded border px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      {selectedWebhook?.id === wh.id
                        ? 'Hide deliveries'
                        : 'Deliveries'}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(wh)}
                      aria-label={`Edit webhook ${wh.url}`}
                      className="rounded border px-2 py-1 text-xs text-gray-600 hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setRotatingWebhookId(
                          rotatingWebhookId === wh.id ? null : wh.id
                        )
                      }
                      aria-label={`Rotate secret for ${wh.url}`}
                      className="rounded border border-amber-200 px-2 py-1 text-xs text-amber-700 hover:bg-amber-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                    >
                      Rotate Secret
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteMutation.mutate(wh.id)}
                      disabled={deleteMutation.isPending}
                      aria-label={`Delete webhook ${wh.url}`}
                      className="rounded border border-red-200 px-2 py-1 text-xs text-red-600 hover:bg-red-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500"
                    >
                      Delete
                    </button>
                  </div>
                </div>

                {selectedWebhook?.id === wh.id && (
                  <div className="mt-4 border-t pt-4">
                    <div className="mb-3">
                      <WebhookDeliveryChart deliveries={filteredDeliveries} />
                    </div>
                    <div className="mb-2 space-y-2">
                      <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                        Delivery history
                      </h3>
                      <DeliverySearchFilter
                        filters={deliveryFilters}
                        onChange={updateDeliveryFilters}
                        events={AVAILABLE_EVENTS}
                        totalCount={deliveries.length}
                        resultCount={filteredDeliveries.length}
                      />
                      {!deliveriesLoading && filteredDeliveries.length > 0 && (
                        <DeliveryStatusLegend />
                      )}
                    </div>
                    {deliveriesLoading ? (
                      <p role="status" className="text-xs text-gray-400">
                        Loading…
                      </p>
                    ) : filteredDeliveries.length === 0 ? (
                      <p className="text-xs text-gray-400">
                        No deliveries match the current filters.
                      </p>
                    ) : (
                      <div
                        className="rounded-lg"
                        style={{
                          height: Math.min(filteredDeliveries.length, 15) * 44,
                        }}
                      >
                        <FixedSizeList
                          height={Math.min(filteredDeliveries.length, 15) * 44}
                          width="100%"
                          itemCount={filteredDeliveries.length}
                          itemSize={44}
                          itemData={filteredDeliveries}
                        >
                          {({ index, style, data }) => {
                            const d: WebhookDelivery = data[index];
                            return (
                              <div
                                style={style}
                                className="flex items-center justify-between rounded-lg bg-gray-50 px-3 py-2 text-xs"
                              >
                                <div className="flex items-center gap-3">
                                  <span
                                    className={
                                      d.status === 'success'
                                        ? 'text-green-600'
                                        : d.status === 'failed'
                                          ? 'text-red-600'
                                          : 'text-yellow-600'
                                    }
                                  >
                                    {d.status}
                                  </span>
                                  <span className="text-gray-500">
                                    {d.event}
                                  </span>
                                  {d.response_code && (
                                    <span className="text-gray-400">
                                      HTTP {d.response_code}
                                    </span>
                                  )}
                                  <span className="text-gray-400">
                                    {formatTimestamp(d.created_at)}
                                  </span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setInspectedDelivery(
                                        inspectedDelivery?.id === d.id
                                          ? null
                                          : d
                                      )
                                    }
                                    aria-label={`${inspectedDelivery?.id === d.id ? 'Hide payload' : 'View payload'} for delivery ${d.event}`}
                                    aria-expanded={
                                      inspectedDelivery?.id === d.id
                                    }
                                    className="rounded border border-gray-200 px-2 py-0.5 text-gray-600 hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                  >
                                    {inspectedDelivery?.id === d.id
                                      ? 'Hide Payload'
                                      : 'View Payload'}
                                  </button>
                                  {d.status === 'failed' && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        retryMutation.mutate({
                                          webhookId: String(wh.id),
                                          deliveryId: d.id,
                                        })
                                      }
                                      disabled={retryMutation.isPending}
                                      aria-label={`Retry delivery ${d.event}`}
                                      className="rounded border border-blue-200 px-2 py-0.5 text-blue-600 hover:bg-blue-50 disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                                    >
                                      Retry
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          }}
                        </FixedSizeList>
                      </div>
                    )}

                    {inspectedDelivery && (
                      <div className="mt-3 space-y-3">
                        <JsonPayloadViewer
                          title="Request payload"
                          payload={
                            inspectedDelivery.request_body ?? {
                              note: 'No request body recorded for this delivery.',
                            }
                          }
                        />
                        <JsonPayloadViewer
                          title="Response body"
                          payload={
                            inspectedDelivery.response_body ?? {
                              note: 'No response body recorded for this delivery.',
                            }
                          }
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
