import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  order: { id: '11111111-1111-4111-8111-111111111111', status: 'pending', paymentStatus: 'pending', payment: { status: 'error', rawStatus: 'approved' } },
  createPreference: vi.fn(),
}));
vi.mock('next/navigation', () => ({ redirect: (path: string) => { throw new Error(`NEXT_REDIRECT:${path}`); } }));
vi.mock('@/lib/supabase/server', () => ({ createOptionalClient: async () => ({ auth: { getUser: async () => ({ data: { user: { id: 'buyer', email: 'buyer@example.test' } } }) } }) }));
vi.mock('@/modules/customer-account/customer-account.service', () => ({ getCustomerOrderForUser: async () => mocks.order }));
vi.mock('@/modules/stores/store-resolution', () => ({ resolveCurrentStoreFromHeaders: async () => ({ id: 'store-a' }), getCurrentStorefrontOrigin: async () => 'https://store.example' }));
vi.mock('@/modules/integrations/mercado-pago/mercado-pago.connector', () => ({
  MercadoPagoPreferenceError: class extends Error {},
  createCheckoutPreference: mocks.createPreference,
}));

import { retryCustomerOrderPaymentAction } from './actions';

describe('authenticated order payment retry', () => {
  beforeEach(() => {
    mocks.order.paymentStatus = 'pending';
    mocks.order.payment = { status: 'error', rawStatus: 'approved' };
    mocks.createPreference.mockReset().mockResolvedValue({ checkoutUrl: 'https://payment.example/checkout' });
  });

  it('blocks a direct retry request when a payment was approved but is in review', async () => {
    const form = new FormData();
    form.set('orderId', mocks.order.id);
    await expect(retryCustomerOrderPaymentAction(form)).rejects.toThrow(`NEXT_REDIRECT:/conta/pedidos/${mocks.order.id}?payment=review`);
    expect(mocks.createPreference).not.toHaveBeenCalled();
  });

  it('continues allowing a genuinely rejected payment to be retried', async () => {
    mocks.order.payment = { status: 'rejected', rawStatus: 'rejected' };
    const form = new FormData();
    form.set('orderId', mocks.order.id);
    await expect(retryCustomerOrderPaymentAction(form)).rejects.toThrow('NEXT_REDIRECT:https://payment.example/checkout');
    expect(mocks.createPreference).toHaveBeenCalledOnce();
  });

  it.each(['charged_back', 'refunded'])('blocks a direct retry after %s even if the local order is pending', async rawStatus => {
    mocks.order.payment = { status: 'error', rawStatus };
    const form = new FormData();
    form.set('orderId', mocks.order.id);
    await expect(retryCustomerOrderPaymentAction(form)).rejects.toThrow(`NEXT_REDIRECT:/conta/pedidos/${mocks.order.id}?payment=unavailable`);
    expect(mocks.createPreference).not.toHaveBeenCalled();
  });

  it('keeps a refunded order unavailable when the transaction snapshot still says approved', async () => {
    mocks.order.paymentStatus = 'refunded';
    mocks.order.payment = { status: 'approved', rawStatus: 'approved' };
    const form = new FormData();
    form.set('orderId', mocks.order.id);
    await expect(retryCustomerOrderPaymentAction(form)).rejects.toThrow(`NEXT_REDIRECT:/conta/pedidos/${mocks.order.id}?payment=unavailable`);
    expect(mocks.createPreference).not.toHaveBeenCalled();
  });
});
