import { beforeEach, expect, it, vi } from 'vitest';
import { markOrderPaymentApprovedIfPendingInRepository, updateOrderPaymentStateInRepository } from './order.repository';

const mocks = vi.hoisted(() => ({ admin: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createOptionalAdminClient: mocks.admin }));
const identity = { storeId: 'store', orderId: 'order' };
const query = {
  from: vi.fn().mockReturnThis(), update: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(),
  in: vi.fn().mockReturnThis(), neq: vi.fn().mockReturnThis(), select: vi.fn().mockReturnThis(),
  maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
};

beforeEach(() => { vi.clearAllMocks(); mocks.admin.mockReturnValue(query); });

it.each(['failed', 'pending'] as const)('uses a write-time condition before applying %s', async paymentStatus => {
  expect(await updateOrderPaymentStateInRepository({ ...identity, paymentStatus })).toBe(false);
  expect(query.in).toHaveBeenCalledWith('payment_status', ['pending', 'failed']);
  expect(query.eq).toHaveBeenCalledWith('store_id', identity.storeId);
});

it('asks the database to lock the accepted payment before approving the order', async () => {
  const rpc = vi.fn().mockResolvedValue({ data: true, error: null });
  mocks.admin.mockReturnValue({ rpc });
  expect(await markOrderPaymentApprovedIfPendingInRepository({ ...identity, paymentId: 'payment' })).toBe(true);
  expect(rpc).toHaveBeenCalledWith('approve_order_for_mercado_pago_payment', {
    p_store_id: identity.storeId, p_order_id: identity.orderId, p_payment_id: 'payment',
  });
});
