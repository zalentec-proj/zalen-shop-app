import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ result: null as null | { ok: boolean; status: string; orderId?: string } }));
vi.mock('../mercado-pago-return', () => ({ processMercadoPagoReturn: async () => mocks.result }));
vi.mock('@/modules/stores/store-resolution', () => ({
  resolveCurrentStoreFromHeaders: async () => ({ id: 'store-a' }),
  getCurrentStorefrontOrigin: async () => 'https://store.example',
}));
vi.mock('@/modules/marketing/marketing.service', () => ({ getMarketingRuntimeConfig: async () => ({}) }));
vi.mock('@/modules/marketing/MarketingDataLayer', () => ({ MarketingDataLayer: () => null }));
vi.mock('@/modules/marketing/MarketingScripts', () => ({ MarketingScripts: () => null }));
vi.mock('@/modules/orders/order.service', () => ({ getOrderById: async () => null }));
vi.mock('@/modules/payments/guest-checkout-access.service', () => ({ getGuestCheckoutOrderAccess: async () => null }));
vi.mock('../ClearCartOnApproved', () => ({ ClearCartOnApproved: () => createElement('span', null, 'cart-cleared') }));

import SuccessPage from './page';

describe('payment return confirmation', () => {
  beforeEach(() => { mocks.result = null; });

  it.each([null, { ok: false, status: 'error' }, { ok: false, status: 'approved' }])(
    'does not tell the buyer payment succeeded without verified approval: %j', async result => {
      mocks.result = result;
      const html = renderToStaticMarkup(await SuccessPage({ searchParams: Promise.resolve({}) }));
      expect(html).not.toContain('Pagamento confirmado');
      expect(html).not.toContain('cart-cleared');
      expect(html).toContain('Pagamento em verificação');
      expect(html).toContain('não faça um novo pagamento');
    }
  );

  it('confirms and clears the cart only after server verification', async () => {
    mocks.result = { ok: true, status: 'approved' };
    const html = renderToStaticMarkup(await SuccessPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain('Pagamento confirmado');
    expect(html).toContain('cart-cleared');
  });

  it('keeps pending approval distinct from a confirmed payment', async () => {
    mocks.result = { ok: true, status: 'pending' };
    const html = renderToStaticMarkup(await SuccessPage({ searchParams: Promise.resolve({}) }));
    expect(html).toContain('Pagamento em análise');
    expect(html).not.toContain('Pagamento confirmado');
    expect(html).not.toContain('cart-cleared');
  });
});
