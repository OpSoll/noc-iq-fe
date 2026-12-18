/**
 * API error-mapping tests for payment service.
 * Closes #1139
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
  },
}));

import { api } from '@/lib/api';
import {
  fetchPayments,
  fetchPayment,
  fetchPaymentHistory,
  retryPayment,
  reconcilePayment,
  normalizePayment,
  normalizePaymentHistoryEntry,
} from '@/services/paymentService';

const mockGet = vi.mocked(api.get);
const mockPost = vi.mocked(api.post);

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

const rawPayment = {
  id: 'pay-1',
  type: 'penalty',
  amount: '100.00',
  asset_code: 'USDC',
  status: 'completed',
  created_at: '2024-01-01T00:00:00Z',
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// normalizePayment — unit tests (no network)
// ---------------------------------------------------------------------------

describe('normalizePayment', () => {
  it('maps snake_case fields to camelCase correctly', () => {
    const result = normalizePayment({
      id: 'p1',
      type: 'reward',
      amount: '50.00',
      asset_code: 'USDC',
      status: 'confirmed',
      created_at: '2024-06-01T00:00:00Z',
      transaction_hash: 'abc123',
      to_address: 'GDEST',
      from_address: 'GSRC',
    });
    expect(result.id).toBe('p1');
    expect(result.transactionHash).toBe('abc123');
    expect(result.toAddress).toBe('GDEST');
    expect(result.fromAddress).toBe('GSRC');
    expect(result.amount).toBe('50.00');
  });

  it('defaults missing optional fields to null', () => {
    const result = normalizePayment({ id: 'p2', status: 'pending' });
    expect(result.transactionHash).toBeNull();
    expect(result.outageId).toBeNull();
    expect(result.explorerUrl).toBeNull();
    expect(result.idempotencyKey).toBeNull();
    expect(result.idempotencyStatus).toBeNull();
  });

  it('defaults amount to "0.00" when missing', () => {
    const result = normalizePayment({ id: 'p3' });
    expect(result.amount).toBe('0.00');
    expect(result.amountValue).toBe(0);
  });

  it('defaults assetCode to USDC when missing', () => {
    const result = normalizePayment({ id: 'p4', status: 'pending' });
    expect(result.assetCode).toBe('USDC');
  });

  it('marks idempotencyStatus as duplicate_prevented when flag set', () => {
    const result = normalizePayment({
      id: 'p5',
      idempotency_key: 'idem-1',
      duplicate_prevented: true,
    });
    expect(result.idempotencyStatus).toBe('duplicate_prevented');
    expect(result.idempotencyKey).toBe('idem-1');
  });

  it('marks idempotencyStatus as unique when key present and not duplicate', () => {
    const result = normalizePayment({
      id: 'p6',
      idempotency_key: 'idem-2',
      duplicate_prevented: false,
    });
    expect(result.idempotencyStatus).toBe('unique');
  });
});

// ---------------------------------------------------------------------------
// normalizePaymentHistoryEntry — unit tests
// ---------------------------------------------------------------------------

describe('normalizePaymentHistoryEntry', () => {
  it('maps history entry fields correctly', () => {
    const result = normalizePaymentHistoryEntry({
      id: 'h1',
      payment_id: 'pay-1',
      status: 'confirmed',
      previous_status: 'pending',
      timestamp: '2024-06-01T00:00:00Z',
      event_type: 'status_change',
      actor: 'system',
      note: 'Auto-confirmed',
    });
    expect(result.id).toBe('h1');
    expect(result.paymentId).toBe('pay-1');
    expect(result.status).toBe('confirmed');
    expect(result.previousStatus).toBe('pending');
    expect(result.eventType).toBe('status_change');
    expect(result.actor).toBe('system');
    expect(result.note).toBe('Auto-confirmed');
  });

  it('uses fallbackPaymentId when id, payment_id, and paymentId are all absent', () => {
    // normalizePaymentHistoryEntry uses record.id as paymentId when payment_id is missing,
    // so the fallback only applies when neither field is present in the raw record.
    const result = normalizePaymentHistoryEntry(
      { status: 'pending' },
      'fallback-id'
    );
    expect(result.paymentId).toBe('fallback-id');
  });

  it('prefers record.id as paymentId when payment_id is absent', () => {
    const result = normalizePaymentHistoryEntry(
      { id: 'h2', status: 'pending' },
      'fallback-id'
    );
    // record.payment_id ?? record.paymentId ?? record.id — so id is used before fallback
    expect(result.paymentId).toBe('h2');
  });

  it('defaults eventType to status_change when missing', () => {
    const result = normalizePaymentHistoryEntry({
      id: 'h3',
      status: 'pending',
    });
    expect(result.eventType).toBe('status_change');
  });
});

// ---------------------------------------------------------------------------
// fetchPayments — success response mapping
// ---------------------------------------------------------------------------

describe('fetchPayments — success response mapping', () => {
  it('returns normalized paginated payments', async () => {
    mockGet.mockResolvedValueOnce({
      data: { items: [rawPayment], total: 1, page: 1, page_size: 10 },
    });
    const result = await fetchPayments();
    expect(result.items).toHaveLength(1);
    expect(result.items[0].id).toBe('pay-1');
    expect(result.total).toBe(1);
  });

  it('falls back to transactions array when items is absent', async () => {
    mockGet.mockResolvedValueOnce({
      data: { transactions: [rawPayment], total: 1 },
    });
    const result = await fetchPayments();
    expect(result.items).toHaveLength(1);
  });

  it('returns empty items and inferred total when both arrays absent', async () => {
    mockGet.mockResolvedValueOnce({ data: { total: 0 } });
    const result = await fetchPayments();
    expect(result.items).toEqual([]);
    expect(result.total).toBe(0);
  });
});

// ---------------------------------------------------------------------------
// fetchPayments — API error mapping
// ---------------------------------------------------------------------------

describe('fetchPayments — API error mapping', () => {
  it('throws on 500 server error', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(500, 'Server error'));
    await expect(fetchPayments()).rejects.toThrow();
  });

  it('throws on 401 unauthorized', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(401, 'Unauthorized'));
    await expect(fetchPayments()).rejects.toThrow();
  });

  it('throws on 403 forbidden', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(403, 'Forbidden'));
    await expect(fetchPayments()).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// fetchPayment — success and error
// ---------------------------------------------------------------------------

describe('fetchPayment', () => {
  it('returns a normalized single payment on success', async () => {
    mockGet.mockResolvedValueOnce({ data: rawPayment });
    const result = await fetchPayment('pay-1');
    expect(result.id).toBe('pay-1');
    expect(result.status).toBe('completed');
  });

  it('throws on 404 not found', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(404, 'Not found'));
    await expect(fetchPayment('missing')).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// fetchPaymentHistory — success and error
// ---------------------------------------------------------------------------

describe('fetchPaymentHistory', () => {
  it('returns sorted history entries from transactions array', async () => {
    mockGet.mockResolvedValueOnce({
      data: {
        transactions: [
          {
            id: 'h1',
            payment_id: 'pay-1',
            status: 'confirmed',
            timestamp: '2024-06-02T00:00:00Z',
          },
          {
            id: 'h2',
            payment_id: 'pay-1',
            status: 'pending',
            timestamp: '2024-06-01T00:00:00Z',
          },
        ],
      },
    });
    const result = await fetchPaymentHistory({
      id: 'pay-1',
      outageId: null,
      transactionHash: null,
    });
    expect(result).toHaveLength(2);
    // Sorted descending by timestamp
    expect(result[0].status).toBe('confirmed');
    expect(result[1].status).toBe('pending');
  });

  it('returns empty array when no history entries match', async () => {
    mockGet.mockResolvedValueOnce({ data: { transactions: [] } });
    const result = await fetchPaymentHistory({
      id: 'pay-1',
      outageId: null,
      transactionHash: null,
    });
    expect(result).toEqual([]);
  });

  it('throws on API error', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(500, 'Server error'));
    await expect(
      fetchPaymentHistory({
        id: 'pay-1',
        outageId: null,
        transactionHash: null,
      })
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// retryPayment and reconcilePayment — success and error
// ---------------------------------------------------------------------------

describe('retryPayment', () => {
  it('returns normalized payment on success', async () => {
    mockPost.mockResolvedValueOnce({
      data: { ...rawPayment, status: 'pending' },
    });
    const result = await retryPayment('pay-1');
    expect(result.status).toBe('pending');
  });

  it('throws on API error', async () => {
    mockPost.mockRejectedValueOnce(makeAxiosError(400, 'Cannot retry'));
    await expect(retryPayment('pay-1')).rejects.toThrow();
  });
});

describe('reconcilePayment', () => {
  it('returns normalized payment on success', async () => {
    mockPost.mockResolvedValueOnce({
      data: { ...rawPayment, reconciliation_status: 'matched' },
    });
    const result = await reconcilePayment('pay-1');
    expect(result.reconciliationStatus).toBe('matched');
  });

  it('throws on API error', async () => {
    mockPost.mockRejectedValueOnce(makeAxiosError(409, 'Conflict'));
    await expect(reconcilePayment('pay-1')).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Non-Axios error fallback
// ---------------------------------------------------------------------------

describe('payment service — non-Axios error fallback', () => {
  it('fetchPayments propagates plain Error messages', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network down'));
    await expect(fetchPayments()).rejects.toThrow('Network down');
  });

  it('fetchPayment propagates plain Error messages', async () => {
    mockGet.mockRejectedValueOnce(new Error('Timeout'));
    await expect(fetchPayment('pay-1')).rejects.toThrow('Timeout');
  });
});
