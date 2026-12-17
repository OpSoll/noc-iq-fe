import { api } from '@/lib/api';
import { ExportFormat, OutageExportFilters } from '../types/export';

interface ExportErrorShape {
  status?: number;
  code?: string;
  message?: string;
  response?: {
    status?: number;
    data?: { message?: string; detail?: unknown };
  };
}

function detailToMessage(detail: unknown): string | undefined {
  if (Array.isArray(detail)) {
    const joined = detail
      .map((entry) => (entry as { msg?: string }).msg)
      .filter(Boolean)
      .join('; ');
    return joined || undefined;
  }
  return undefined;
}

/**
 * #1142 — Map export endpoint failures to operator-readable messages.
 *
 * Handles axios-shaped errors (status under `response`), network aborts, and
 * the normalized `Error` objects produced by the shared API client.
 */
export function mapExportError(error: unknown): string {
  const e = (error ?? {}) as ExportErrorShape;
  const status = e.status ?? e.response?.status;
  const data = e.response?.data;
  const message = detailToMessage(data?.detail) ?? data?.message ?? e.message;

  if (e.code === 'ERR_NETWORK' || e.code === 'ECONNABORTED') {
    return 'Cannot reach the export endpoint. Check your connection and retry.';
  }
  if (status === 401 || status === 403) {
    return 'Session expired. Please sign in again.';
  }
  if (status === 404) return 'No export endpoint matched this request.';
  if (status === 422) {
    return message ?? 'The selected export filters were rejected.';
  }
  return message ?? 'Export failed. Please try again.';
}

function getFilenameFromDisposition(
  dispositionHeader: string | undefined,
  fallbackFormat: ExportFormat
) {
  const match = dispositionHeader?.match(/filename="?([^"]+)"?/i);
  if (match?.[1]) {
    return match[1];
  }

  return `outages_export_${new Date().toISOString().slice(0, 10)}.${fallbackFormat}`;
}

export const exportOutages = async (
  format: ExportFormat,
  filters: OutageExportFilters = {}
): Promise<void> => {
  const params: Record<string, string> = { format };

  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined && value !== '') {
      params[key] = value;
    }
  });

  const response = await api.get<Blob>('/outages/export', {
    params,
    responseType: 'blob',
  });

  const mimeType =
    (response.headers['content-type'] as string | undefined) ??
    (format === 'csv' ? 'text/csv' : 'application/json');
  const blob =
    response.data instanceof Blob
      ? response.data
      : new Blob(
          [
            typeof response.data === 'string'
              ? response.data
              : JSON.stringify(
                  response.data,
                  null,
                  format === 'json' ? 2 : undefined
                ),
          ],
          { type: mimeType }
        );
  const url = URL.createObjectURL(blob);
  const filename = getFilenameFromDisposition(
    response.headers['content-disposition'] as string | undefined,
    format
  );
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();

  URL.revokeObjectURL(url);
};
