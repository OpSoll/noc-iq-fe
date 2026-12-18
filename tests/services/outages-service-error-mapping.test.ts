/**
 * API error-mapping tests for outages service.
 * Closes #1138
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';

// Mock the api module so we control every call
vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    delete: vi.fn(),
  },
}));

import { api } from '@/lib/api';
import {
  listOutages,
  getOutages,
  getOutage,
  createOutage,
  updateOutage,
  deleteOutage,
  resolveOutage,
  escalateOutage,
  batchAcknowledgeOutages,
  batchResolveOutages,
  batchRecalculateSLA,
} from '@/services/outages';

const mockGet = vi.mocked(api.get);
const mockPost = vi.mocked(api.post);
const mockPut = vi.mocked(api.put);
const mockDelete = vi.mocked(api.delete);

function makeAxiosError(status: number, message: string) {
  const err = new axios.AxiosError(message);
  err.isAxiosError = true;
  err.response = {
    status,
    data: { message },
    statusText: '',
    headers: {},
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    config: {} as any,
  };
  return err;
}

const sampleOutage = {
  id: 'o1',
  site_name: 'DC-1',
  severity: 'high',
  status: 'open',
  start_time: '2024-01-01T00:00:00Z',
  end_time: null,
  description: '',
  created_at: '2024-01-01T00:00:00Z',
  updated_at: '2024-01-01T00:00:00Z',
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Success response mapping
// ---------------------------------------------------------------------------

describe('outages service — success response mapping', () => {
  it('listOutages returns items array from paginated response', async () => {
    mockGet.mockResolvedValueOnce({
      data: { items: [sampleOutage], total: 1, page: 1, page_size: 10 },
    });
    const result = await listOutages();
    expect(result).toEqual([sampleOutage]);
  });

  it('getOutages returns the full paginated response', async () => {
    const payload = { items: [sampleOutage], total: 1, page: 1, page_size: 10 };
    mockGet.mockResolvedValueOnce({ data: payload });
    const result = await getOutages({ page: 1, page_size: 10 });
    expect(result).toEqual(payload);
  });

  it('getOutage returns a single outage', async () => {
    mockGet.mockResolvedValueOnce({ data: sampleOutage });
    const result = await getOutage('o1');
    expect(result).toEqual(sampleOutage);
  });

  it('createOutage returns the created outage', async () => {
    const payload = {
      site_name: 'DC-1',
      severity: 'high' as const,
      start_time: '2024-01-01T00:00:00Z',
      description: '',
    };
    mockPost.mockResolvedValueOnce({ data: sampleOutage });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await createOutage(payload as any);
    expect(result).toEqual(sampleOutage);
  });

  it('updateOutage returns the updated outage', async () => {
    mockPut.mockResolvedValueOnce({
      data: { ...sampleOutage, severity: 'critical' },
    });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await updateOutage('o1', { severity: 'critical' as any });
    expect(result.severity).toBe('critical');
  });

  it('deleteOutage returns success message', async () => {
    mockDelete.mockResolvedValueOnce({ data: { message: 'Deleted' } });
    const result = await deleteOutage('o1');
    expect(result.message).toBe('Deleted');
  });

  it('resolveOutage returns the resolution response', async () => {
    const resResponse = { outage: sampleOutage, sla_result: null };
    mockPost.mockResolvedValueOnce({ data: resResponse });
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await resolveOutage('o1', { mttr_minutes: 30 } as any);
    expect(result).toEqual(resResponse);
  });

  it('batchAcknowledgeOutages returns counts', async () => {
    mockPost.mockResolvedValueOnce({
      data: { success_count: 2, failure_count: 0 },
    });
    const result = await batchAcknowledgeOutages(['o1', 'o2']);
    expect(result.success_count).toBe(2);
    expect(result.failure_count).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// API error mapping (Axios errors)
// ---------------------------------------------------------------------------

describe('outages service — API error mapping', () => {
  it('listOutages throws with the backend message on 500', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(500, 'Internal server error'));
    await expect(listOutages()).rejects.toThrow('Internal server error');
  });

  it('getOutages throws with the backend message on 503', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(503, 'Service unavailable'));
    await expect(getOutages()).rejects.toThrow('Service unavailable');
  });

  it('getOutage throws when API returns 404', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(404, 'Outage not found'));
    await expect(getOutage('missing')).rejects.toThrow('Outage not found');
  });

  it('getOutage throws immediately when id is empty', async () => {
    await expect(getOutage('')).rejects.toThrow('Outage ID is required.');
    expect(mockGet).not.toHaveBeenCalled();
  });

  it('createOutage throws with the backend message on 422', async () => {
    mockPost.mockRejectedValueOnce(makeAxiosError(422, 'Validation failed'));
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect(createOutage({} as any)).rejects.toThrow('Validation failed');
  });

  it('updateOutage throws when id is empty', async () => {
    await expect(updateOutage('', {})).rejects.toThrow(
      'Outage ID is required.'
    );
    expect(mockPut).not.toHaveBeenCalled();
  });

  it('deleteOutage throws with backend message on 403', async () => {
    mockDelete.mockRejectedValueOnce(makeAxiosError(403, 'Forbidden'));
    await expect(deleteOutage('o1')).rejects.toThrow('Forbidden');
  });

  it('resolveOutage throws when id is empty', async () => {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect(resolveOutage('', {} as any)).rejects.toThrow(
      'Outage ID is required.'
    );
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('escalateOutage throws when reason is blank', async () => {
    await expect(
      escalateOutage('o1', { severity: 'critical', reason: '   ' })
    ).rejects.toThrow('An escalation reason is required.');
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('escalateOutage throws with backend message on API failure', async () => {
    mockPost.mockRejectedValueOnce(makeAxiosError(400, 'Bad escalation'));
    await expect(
      escalateOutage('o1', { severity: 'critical', reason: 'Valid reason' })
    ).rejects.toThrow('Bad escalation');
  });

  it('batchAcknowledgeOutages throws when ids array is empty', async () => {
    await expect(batchAcknowledgeOutages([])).rejects.toThrow(
      'At least one outage ID is required.'
    );
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('batchResolveOutages throws when ids array is empty', async () => {
    await expect(batchResolveOutages([])).rejects.toThrow(
      'At least one outage ID is required.'
    );
    expect(mockPost).not.toHaveBeenCalled();
  });

  it('batchRecalculateSLA throws when ids array is empty', async () => {
    await expect(batchRecalculateSLA([])).rejects.toThrow(
      'At least one outage ID is required.'
    );
    expect(mockPost).not.toHaveBeenCalled();
  });
});

// ---------------------------------------------------------------------------
// Non-Axios error fallback
// ---------------------------------------------------------------------------

describe('outages service — non-Axios error fallback', () => {
  it('listOutages re-throws a plain Error with its own message', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network gone'));
    await expect(listOutages()).rejects.toThrow('Network gone');
  });

  it('getOutage re-throws a plain Error with its own message', async () => {
    mockGet.mockRejectedValueOnce(new Error('DNS failure'));
    await expect(getOutage('o1')).rejects.toThrow('DNS failure');
  });

  it('createOutage falls back to a generic message for unknown throws', async () => {
    mockPost.mockRejectedValueOnce('totally unexpected');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await expect(createOutage({} as any)).rejects.toThrow(
      'Failed to create outage.'
    );
  });

  it('deleteOutage falls back to a generic message for unknown throws', async () => {
    // A non-Error, non-Axios value like a plain string uses the fallback message
    mockDelete.mockRejectedValueOnce('totally unexpected');
    await expect(deleteOutage('o1')).rejects.toThrow(
      'Failed to delete outage.'
    );
  });
});
