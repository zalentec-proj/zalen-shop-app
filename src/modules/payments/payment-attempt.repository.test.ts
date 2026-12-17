import { beforeEach, describe, expect, it, vi } from 'vitest';
import { updatePaymentAttempt } from './payment-attempt.repository';

const { update, matchAttempt, matchStore } = vi.hoisted(() => {
  const matchStore = vi.fn();
  const matchAttempt = vi.fn(() => ({ eq: matchStore }));
  const update = vi.fn(() => ({ eq: matchAttempt }));
  return { update, matchAttempt, matchStore };
});

vi.mock('@/lib/supabase/server', () => ({
  createOptionalAdminClient: () => ({ from: () => ({ update }) }),
}));

beforeEach(() => {
  vi.clearAllMocks();
  matchStore.mockResolvedValue({ error: null });
});

describe('updatePaymentAttempt', () => {
  it('clears an earlier lookup error when the same attempt is approved', async () => {
    await updatePaymentAttempt({ attemptId: 'attempt', storeId: 'store', status: 'approved' });

    expect(update).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      status: 'approved',
      last_error: null,
    }));
    expect(matchAttempt).toHaveBeenCalledExactlyOnceWith('id', 'attempt');
    expect(matchStore).toHaveBeenCalledExactlyOnceWith('store_id', 'store');
  });

  it('records the reconciliation error when an attempt fails', async () => {
    await updatePaymentAttempt({
      attemptId: 'attempt', storeId: 'store', status: 'error', lastError: 'payment_amount_mismatch',
    });

    expect(update).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      status: 'error',
      last_error: 'payment_amount_mismatch',
    }));
  });
});
