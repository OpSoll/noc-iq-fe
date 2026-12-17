import { beforeEach, describe, expect, it, vi } from 'vitest';

const { get, post } = vi.hoisted(() => ({
  get: vi.fn(),
  post: vi.fn(),
}));

vi.mock('@/lib/api', () => ({
  api: { get, post },
}));

import {
  bulkImportOutages,
  dryRunImportOutages,
  fetchBulkImportHistory,
} from './bulkImportService';

function csvFile(): File {
  return new File(['site_id,start_time\nSITE1,2026-01-01T00:00:00Z'], 'a.csv', {
    type: 'text/csv',
  });
}

function canceledError() {
  return Object.assign(new Error('canceled'), { name: 'CanceledError' });
}

/**
 * #1143 — Bulk import service: API response and error mapping.
 */
describe('bulk import service error mapping (#1143)', () => {
  beforeEach(() => {
    get.mockReset();
    post.mockReset();
  });

  it('returns the API payload unchanged on a successful upload', async () => {
    const payload = {
      imported: 3,
      skipped: 1,
      errors: [{ row: 4, message: 'bad end_time' }],
    };
    post.mockResolvedValueOnce({ data: payload });

    await expect(bulkImportOutages(csvFile())).resolves.toBe(payload);
    expect(post).toHaveBeenCalledWith(
      '/outages/bulk',
      expect.any(FormData),
      expect.objectContaining({
        headers: { 'Content-Type': 'multipart/form-data' },
      })
    );
  });

  it('maps an endpoint-reported failure message onto the thrown error', async () => {
    post.mockRejectedValueOnce({
      response: { status: 422, data: { message: 'Missing required columns' } },
    });

    await expect(bulkImportOutages(csvFile())).rejects.toThrow(
      'Missing required columns'
    );
  });

  it('falls back to the transport message when the body has none', async () => {
    post.mockRejectedValueOnce(new Error('socket hang up'));

    await expect(bulkImportOutages(csvFile())).rejects.toThrow(
      'socket hang up'
    );
  });

  it('uses a stable fallback message when no message is available', async () => {
    post.mockRejectedValueOnce({ response: { status: 503, data: {} } });

    await expect(bulkImportOutages(csvFile())).rejects.toThrow(
      'Something went wrong during bulk import.'
    );
  });

  it('rethrows cancellations untouched so the UI can ignore them', async () => {
    const cancel = canceledError();
    post.mockRejectedValueOnce(cancel);

    const rejection = await bulkImportOutages(csvFile()).then(
      () => null,
      (err: unknown) => err
    );
    expect(rejection).toBe(cancel);
    expect((rejection as { name?: string }).name).toBe('CanceledError');
  });

  it('validates a missing file before any request is made', async () => {
    await expect(bulkImportOutages(null as unknown as File)).rejects.toThrow(
      'No file provided for upload.'
    );
    await expect(dryRunImportOutages(null as unknown as File)).rejects.toThrow(
      'No file provided for validation.'
    );
    expect(post).not.toHaveBeenCalled();
  });

  it('routes dry runs to the validate-only endpoint and maps its errors', async () => {
    post.mockResolvedValueOnce({
      data: { would_import: 2, would_reject: 1, errors: [] },
    });

    await expect(dryRunImportOutages(csvFile())).resolves.toMatchObject({
      would_import: 2,
      would_reject: 1,
    });
    expect(post).toHaveBeenCalledWith(
      '/outages/bulk/validate',
      expect.any(FormData),
      expect.anything()
    );

    post.mockRejectedValueOnce({
      response: { status: 413, data: { message: 'File exceeds size limit' } },
    });
    await expect(dryRunImportOutages(csvFile())).rejects.toThrow(
      'File exceeds size limit'
    );
  });

  it('reports upload progress only when a callback is supplied', async () => {
    post.mockResolvedValue({ data: { imported: 0 } });

    await bulkImportOutages(csvFile());
    expect(post.mock.calls[0][2].onUploadProgress).toBeUndefined();

    const onProgress = vi.fn();
    await bulkImportOutages(csvFile(), { onProgress });
    const config = post.mock.calls.at(-1)?.[2] as {
      onUploadProgress?: (event: unknown) => void;
    };
    expect(typeof config?.onUploadProgress).toBe('function');
    config.onUploadProgress?.({ loaded: 10 });
    expect(onProgress).toHaveBeenCalledWith(0);
  });

  it('returns history rows from the history endpoint and maps its errors', async () => {
    const rows = [{ id: 'job-1', filename: 'a.csv', status: 'completed' }];
    get.mockResolvedValueOnce({ data: rows });
    await expect(fetchBulkImportHistory()).resolves.toBe(rows);
    expect(get).toHaveBeenCalledWith('/outages/bulk/history');

    get.mockRejectedValueOnce({ response: { data: {} } });
    await expect(fetchBulkImportHistory()).rejects.toThrow(
      'Something went wrong during bulk import.'
    );
  });
});
