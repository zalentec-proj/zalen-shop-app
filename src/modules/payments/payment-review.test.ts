import { describe, expect, it } from 'vitest';
import { isPaymentAwaitingReconciliation, isPaymentBlockedForRetry } from './payment-review';

describe('Mercado Pago retry evidence', () => {
  it.each([
    { status: 'refunded', rawStatus: undefined },
    { status: 'error', rawStatus: 'refunded' },
    { status: 'cancelled', rawStatus: 'charged_back' },
  ] as const)('blocks existing checkout links after $status / $rawStatus', transaction => {
    expect(isPaymentBlockedForRetry(transaction)).toBe(true);
    expect(isPaymentAwaitingReconciliation(transaction)).toBe(false);
  });
});
