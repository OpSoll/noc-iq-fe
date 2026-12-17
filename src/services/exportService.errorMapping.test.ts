import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { get } = vi.hoisted(() => ({ get: vi.fn() }));

vi.mock('@/lib/api', () => ({
  api: { get },
}));

import { exportOutages, mapExportError } from './exportService';

/**
 * #1142 — Export service: API response and error mapping.
 */
describe('export service error mapping (#1142)', () => {
  it('maps session expiry (401) to a sign-in prompt', () => {
    expect(
      mapExportError({
        response: { status: 401, data: { message: 'token expired' } },
      })
    ).toBe('Session expired. Please sign in again.');
  });

  it('maps forbidden (403) the same way as an expired session', () => {
    expect(mapExportError({ response: { status: 403 } })).toBe(
      'Session expired. Please sign in again.'
    );
  });

  it('joins 422 validation details into one readable message', () => {
    expect(
      mapExportError({
        response: {
          status: 422,
          data: {
            detail: [
              { msg: 'start_date is invalid' },
              { msg: 'end_date must follow start_date' },
            ],
          },
        },
      })
    ).toBe('start_date is invalid; end_date must follow start_date');
  });

  it('falls back to the endpoint message when detail is absent', () => {
    expect(
      mapExportError({
        response: { status: 422, data: { message: 'severity not supported' } },
      })
    ).toBe('severity not supported');
  });

  it('maps network failures to a retry hint', () => {
    expect(mapExportError({ code: 'ERR_NETWORK' })).toBe(
      'Cannot reach the export endpoint. Check your connection and retry.'
    );
    expect(mapExportError({ code: 'ECONNABORTED' })).toBe(
      'Cannot reach the export endpoint. Check your connection and retry.'
    );
  });

  it('maps a missing endpoint (404) explicitly', () => {
    expect(mapExportError({ response: { status: 404 } })).toBe(
      'No export endpoint matched this request.'
    );
  });

  it('prefers the error message for unexpected statuses, then defaults', () => {
    expect(
      mapExportError({ response: { status: 500, data: { message: 'boom' } } })
    ).toBe('boom');
    expect(mapExportError(new Error('offline mid-download'))).toBe(
      'offline mid-download'
    );
    expect(mapExportError(null)).toBe('Export failed. Please try again.');
  });

  it('maps errors thrown by exportOutages into readable messages', async () => {
    const apiError = {
      response: {
        status: 422,
        data: { message: 'format must be csv or json' },
      },
    };
    get.mockRejectedValueOnce(apiError);

    await expect(exportOutages('csv')).rejects.toBe(apiError);
    expect(mapExportError(apiError)).toBe('format must be csv or json');
  });
});

describe('export service response mapping (#1142)', () => {
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  let clickSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    get.mockReset();
    createObjectURL = vi.fn(() => 'blob:export-url');
    revokeObjectURL = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectURL,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectURL,
    });
    clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends only non-empty filters as query params', async () => {
    get.mockResolvedValueOnce({
      data: 'id,title\n1,First',
      headers: {
        'content-type': 'text/csv',
        'content-disposition': 'attachment; filename="outages.csv"',
      },
    });

    await exportOutages('csv', {
      status: 'open',
      severity: '',
      start_date: '2026-01-01',
    });

    expect(get).toHaveBeenCalledWith('/outages/export', {
      params: {
        format: 'csv',
        status: 'open',
        start_date: '2026-01-01',
      },
      responseType: 'blob',
    });
  });

  it('uses the filename from content-disposition when present', async () => {
    get.mockResolvedValueOnce({
      data: 'id,title\n1,First',
      headers: {
        'content-type': 'text/csv',
        'content-disposition': 'attachment; filename="reports.csv"',
      },
    });

    await exportOutages('csv');

    expect(clickSpy).toHaveBeenCalledOnce();
    const anchor = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement;
    expect(anchor.download).toBe('reports.csv');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:export-url');
  });

  it('falls back to a dated filename when the header is missing', async () => {
    get.mockResolvedValueOnce({
      data: 'id,title\n1,First',
      headers: { 'content-type': 'text/csv' },
    });

    const clickOn = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(function mockClick(this: HTMLAnchorElement) {
        expect(anchorDownloadPattern.test(this.download)).toBe(true);
      });

    await exportOutages('csv');

    expect(clickOn).toHaveBeenCalledOnce();
  });
});

const anchorDownloadPattern = /^outages_export_\d{4}-\d{2}-\d{2}\.csv$/;
