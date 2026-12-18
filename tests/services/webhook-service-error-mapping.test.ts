/**
 * API error-mapping tests for webhook service.
 * Closes #1140
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';

vi.mock('@/lib/api', () => ({
  api: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

import { api } from '@/lib/api';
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
import type { Webhook } from '@/types/webhook';

const mockGet = vi.mocked(api.get);
const mockPost = vi.mocked(api.post);
const mockPatch = vi.mocked(api.patch);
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

const sampleWebhook: Webhook = {
  id: 'wh-1',
  url: 'https://example.com/hook',
  events: ['outage.created'],
  active: true,
  created_at: '2024-01-01T00:00:00Z',
};

beforeEach(() => {
  vi.clearAllMocks();
});

// ---------------------------------------------------------------------------
// Success response mapping
// ---------------------------------------------------------------------------

describe('webhook service — success response mapping', () => {
  it('fetchWebhooks returns array of webhooks', async () => {
    mockGet.mockResolvedValueOnce({ data: [sampleWebhook] });
    const result = await fetchWebhooks();
    expect(result).toHaveLength(1);
    expect(result[0].id).toBe('wh-1');
    expect(result[0].url).toBe('https://example.com/hook');
  });

  it('fetchWebhooks returns empty array when no webhooks exist', async () => {
    mockGet.mockResolvedValueOnce({ data: [] });
    const result = await fetchWebhooks();
    expect(result).toEqual([]);
  });

  it('createWebhook returns the created webhook', async () => {
    mockPost.mockResolvedValueOnce({ data: sampleWebhook });
    const result = await createWebhook({
      url: 'https://example.com/hook',
      events: ['outage.created'],
    });
    expect(result.id).toBe('wh-1');
    expect(result.active).toBe(true);
  });

  it('updateWebhook returns the updated webhook', async () => {
    const updated = { ...sampleWebhook, active: false };
    mockPatch.mockResolvedValueOnce({ data: updated });
    const result = await updateWebhook('wh-1', { active: false });
    expect(result.active).toBe(false);
  });

  it('deleteWebhook resolves without returning data', async () => {
    mockDelete.mockResolvedValueOnce({ data: undefined });
    await expect(deleteWebhook('wh-1')).resolves.toBeUndefined();
  });

  it('fetchWebhookDeliveries returns deliveries array', async () => {
    const deliveries = [
      {
        id: 'd1',
        webhook_id: 'wh-1',
        event: 'outage.created',
        status: 'success',
        response_code: 200,
        created_at: '2024-01-01T00:00:00Z',
      },
    ];
    mockGet.mockResolvedValueOnce({ data: deliveries });
    const result = await fetchWebhookDeliveries('wh-1');
    expect(result).toHaveLength(1);
    expect(result[0].status).toBe('success');
  });

  it('testWebhookConnection returns statusCode and latencyMs', async () => {
    mockPost.mockResolvedValueOnce({
      data: { status_code: 200, latency_ms: 42 },
    });
    const result = await testWebhookConnection('https://example.com/hook');
    expect(result.statusCode).toBe(200);
    expect(result.latencyMs).toBe(42);
  });

  it('rotateWebhookSecret returns updated webhook with secret preview', async () => {
    const rotated = { ...sampleWebhook, secret_preview: 'whsec_...ab12' };
    mockPost.mockResolvedValueOnce({ data: rotated });
    const result = await rotateWebhookSecret('wh-1', {
      grace_period_hours: 24,
    });
    expect(result.secret_preview).toBe('whsec_...ab12');
  });
});

// ---------------------------------------------------------------------------
// API error mapping
// ---------------------------------------------------------------------------

describe('webhook service — API error mapping', () => {
  it('fetchWebhooks throws on 500', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(500, 'Server error'));
    await expect(fetchWebhooks()).rejects.toThrow();
  });

  it('fetchWebhooks throws on 401 unauthorized', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(401, 'Unauthorized'));
    await expect(fetchWebhooks()).rejects.toThrow();
  });

  it('createWebhook throws on 422 validation error', async () => {
    mockPost.mockRejectedValueOnce(makeAxiosError(422, 'Invalid URL'));
    await expect(
      createWebhook({ url: 'not-a-url', events: [] })
    ).rejects.toThrow();
  });

  it('createWebhook throws on 403 forbidden', async () => {
    mockPost.mockRejectedValueOnce(makeAxiosError(403, 'Forbidden'));
    await expect(
      createWebhook({ url: 'https://example.com', events: ['outage.created'] })
    ).rejects.toThrow();
  });

  it('updateWebhook throws on 404 not found', async () => {
    mockPatch.mockRejectedValueOnce(makeAxiosError(404, 'Webhook not found'));
    await expect(
      updateWebhook('missing-id', { active: false })
    ).rejects.toThrow();
  });

  it('deleteWebhook throws on 404', async () => {
    mockDelete.mockRejectedValueOnce(makeAxiosError(404, 'Webhook not found'));
    await expect(deleteWebhook('missing-id')).rejects.toThrow();
  });

  it('fetchWebhookDeliveries throws on 404', async () => {
    mockGet.mockRejectedValueOnce(makeAxiosError(404, 'Webhook not found'));
    await expect(fetchWebhookDeliveries('missing-id')).rejects.toThrow();
  });

  it('retryDelivery throws on 400', async () => {
    mockPost.mockRejectedValueOnce(
      makeAxiosError(400, 'Cannot retry succeeded delivery')
    );
    await expect(retryDelivery('wh-1', 'd1')).rejects.toThrow();
  });

  it('testWebhookConnection throws on 502', async () => {
    mockPost.mockRejectedValueOnce(makeAxiosError(502, 'Bad gateway'));
    await expect(
      testWebhookConnection('https://example.com/hook')
    ).rejects.toThrow();
  });

  it('rotateWebhookSecret throws on 409 conflict', async () => {
    mockPost.mockRejectedValueOnce(
      makeAxiosError(409, 'Rotation already in progress')
    );
    await expect(
      rotateWebhookSecret('wh-1', { grace_period_hours: 24 })
    ).rejects.toThrow();
  });
});

// ---------------------------------------------------------------------------
// Non-Axios error fallback
// ---------------------------------------------------------------------------

describe('webhook service — non-Axios error fallback', () => {
  it('fetchWebhooks propagates plain Error messages', async () => {
    mockGet.mockRejectedValueOnce(new Error('Network gone'));
    await expect(fetchWebhooks()).rejects.toThrow('Network gone');
  });

  it('createWebhook propagates plain Error messages', async () => {
    mockPost.mockRejectedValueOnce(new Error('DNS failure'));
    await expect(
      createWebhook({ url: 'https://example.com', events: ['outage.created'] })
    ).rejects.toThrow('DNS failure');
  });

  it('deleteWebhook propagates plain Error messages', async () => {
    mockDelete.mockRejectedValueOnce(new Error('Request aborted'));
    await expect(deleteWebhook('wh-1')).rejects.toThrow('Request aborted');
  });
});
