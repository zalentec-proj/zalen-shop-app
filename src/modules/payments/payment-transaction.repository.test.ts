import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getLatestPaymentTransactionByOrderId, upsertPaymentTransaction } from './payment-transaction.repository';

const mocks = vi.hoisted(() => ({ client: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createOptionalAdminClient: mocks.client }));

const identity = { storeId: 'store', orderId: 'order' };

describe('payment transaction persistence', () => {
  beforeEach(() => vi.resetAllMocks());

  it('requires a working database for the charge guard and preserves optional reads', async () => {
    mocks.client.mockReturnValue(null);
    await expect(getLatestPaymentTransactionByOrderId({ ...identity, requirePersistence: true })).rejects.toThrow('payment_transaction_lookup_failed');
    await expect(getLatestPaymentTransactionByOrderId(identity)).resolves.toBeNull();
  });

  it('distinguishes a failed guard query from an order with no payment', async () => {
    const order = vi.fn()
      .mockResolvedValueOnce({ error: {}, data: null })
      .mockResolvedValueOnce({ error: null, data: [] });
    const query = {
      from: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(), order,
    };
    mocks.client.mockReturnValue(query);
    await expect(getLatestPaymentTransactionByOrderId({ ...identity, requirePersistence: true })).rejects.toThrow('payment_transaction_lookup_failed');
    await expect(getLatestPaymentTransactionByOrderId({ ...identity, requirePersistence: true })).resolves.toBeNull();
    expect(query.eq).toHaveBeenCalledWith('store_id', 'store');
    expect(query.in).toHaveBeenCalledWith('order_id', ['order']);
  });

  it.each(['payment_prior_approval_requires_review', 'payment_environment_mismatch'])('propagates only the stable trigger conflict %s', async message => {
    const db = {
      from: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
      upsert: vi.fn().mockResolvedValue({ error: { code: 'P0001', message, details: 'untrusted' } }),
    };
    mocks.client.mockReturnValue(db);
    await expect(upsertPaymentTransaction({
      ...identity, provider: 'mercado_pago', externalReference: 'order', amount: 324.9, status: 'pending',
    })).rejects.toThrow(message);
  });

  it('explicitly writes SQL null to remove a repaired reconciliation error', async () => {
    const db = {
      from: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null }),
      upsert: vi.fn().mockResolvedValue({ error: null }),
    };
    mocks.client.mockReturnValue(db);
    await upsertPaymentTransaction({
      ...identity, provider: 'mercado_pago', externalReference: 'order', amount: 324.9,
      status: 'approved', lastError: null,
    });
    expect(db.upsert).toHaveBeenCalledWith(
      expect.objectContaining({ last_error: null, status: 'approved' }),
      { onConflict: 'store_id,order_id,provider' },
    );
  });
});
