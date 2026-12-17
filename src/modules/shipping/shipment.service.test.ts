import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getServerEnv: vi.fn(),
  captureOperationalException: vi.fn(),
  getShippingOrigin: vi.fn(),
  getReusableRates: vi.fn(),
  insertQuotes: vi.fn(),
  listShippingMethods: vi.fn(),
  calculateSuperFreteRates: vi.fn(),
  hasActiveSuperFreteMethod: vi.fn(),
  getProductById: vi.fn(),
  getShippingQuote: vi.fn(),
}));

vi.mock('@/lib/env/server', () => ({ getServerEnv: mocks.getServerEnv }));

vi.mock('@/modules/observability/monitoring.service', () => ({
  captureOperationalException: mocks.captureOperationalException,
}));

vi.mock('@/modules/catalog/product.service', () => ({
  getProductById: mocks.getProductById,
}));

vi.mock('./shipment.repository', () => ({
  getShippingOriginFromRepository: mocks.getShippingOrigin,
  getReusableShippingQuoteRatesFromRepository: mocks.getReusableRates,
  getShipmentsByOrderIdFromRepository: vi.fn(),
  insertShippingQuotesInRepository: mocks.insertQuotes,
  listShippingMethodsFromRepository: mocks.listShippingMethods,
  listShipmentsByOrderIdsFromRepository: vi.fn(),
  updateShippingMethodInRepository: vi.fn(),
  upsertShippingOriginInRepository: vi.fn(),
  upsertManualShipmentInRepository: vi.fn(),
  getShippingQuoteFromRepository: mocks.getShippingQuote,
}));

vi.mock('./providers/superfrete', () => ({
  calculateSuperFreteRates: mocks.calculateSuperFreteRates,
  hasActiveSuperFreteMethod: mocks.hasActiveSuperFreteMethod,
}));

import { SuperFreteQuoteError } from '@/modules/integrations/superfrete/superfrete.client';
import {
  getShippingItemsHash,
  quoteShipping,
  validateShippingQuoteForCheckout,
} from './shipment.service';

const origin = {
  id: 'origin-1',
  storeId: 'store-1',
  senderName: 'Brasil Drones',
  postalCode: '85801210',
  street: 'Rua Teste',
  number: '1',
  district: 'Centro',
  city: 'Cascavel',
  state: 'PR',
  country: 'BR',
  status: 'active' as const,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const externalMethod = {
  id: 'superfrete-method',
  storeId: 'store-1',
  kind: 'external' as const,
  providerKey: 'superfrete',
  serviceCode: 'superfrete-quote',
  name: 'SuperFrete',
  status: 'active' as const,
  sortOrder: 1,
  price: 0,
  settings: {},
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const nativeMethod = {
  id: 'fixed-method',
  storeId: 'store-1',
  kind: 'fixed' as const,
  serviceCode: 'fixed-standard',
  name: 'Entrega Brasil Drones',
  status: 'active' as const,
  sortOrder: 2,
  price: 49.9,
  minDeliveryDays: 3,
  maxDeliveryDays: 7,
  settings: {},
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
};

const nativeMethodWithSubtotalFreeShipping = {
  ...nativeMethod,
  freeOverSubtotal: 500,
};

const input = {
  storeId: 'store-1',
  subtotal: 51.8,
  destinationPostalCode: '01310-100',
  items: [
    {
      productId: 'product-1',
      variantId: 'variant-1',
      quantity: 1,
    },
  ],
};

describe('shipping quote fallback', () => {
  beforeEach(() => {
    mocks.getServerEnv.mockReturnValue({ ENABLE_MANUAL_SHIPPING_FALLBACK: 'true' });
    mocks.getShippingOrigin.mockResolvedValue(origin);
    mocks.getReusableRates.mockResolvedValue([]);
    mocks.listShippingMethods.mockResolvedValue([externalMethod, nativeMethod]);
    mocks.hasActiveSuperFreteMethod.mockReturnValue(true);
    mocks.insertQuotes.mockImplementation(async ({ rates }) => rates);
    mocks.getProductById.mockResolvedValue({
      requiresShipping: true,
      freeShipping: false,
      variants: [],
    });
  });

  it('prefers SuperFrete rates when the carrier responds', async () => {
    mocks.calculateSuperFreteRates.mockResolvedValue([
      {
        methodId: externalMethod.id,
        kind: 'external',
        providerKey: 'superfrete',
        serviceCode: '1',
        serviceName: 'PAC',
        price: 18.5,
      },
    ]);

    await expect(quoteShipping(input)).resolves.toMatchObject([
      {
        methodId: externalMethod.id,
        serviceName: 'PAC',
      },
    ]);
  });

  it('bypasses cached quotes when checkout requests a forced refresh', async () => {
    mocks.getReusableRates.mockResolvedValue([
      {
        methodId: externalMethod.id,
        kind: 'external',
        providerKey: 'superfrete',
        serviceCode: 'cached',
        serviceName: 'Cached rate',
        price: 10,
      },
    ]);
    mocks.calculateSuperFreteRates.mockResolvedValue([
      {
        methodId: externalMethod.id,
        kind: 'external',
        providerKey: 'superfrete',
        serviceCode: 'fresh',
        serviceName: 'Fresh rate',
        price: 12,
      },
    ]);

    await expect(
      quoteShipping(input, { bypassCache: true })
    ).resolves.toMatchObject([
      {
        serviceCode: 'fresh',
        serviceName: 'Fresh rate',
      },
    ]);
    expect(mocks.getReusableRates).not.toHaveBeenCalled();
    expect(mocks.calculateSuperFreteRates).toHaveBeenCalledOnce();
  });

  it.each([
    ['timeout', new SuperFreteQuoteError('superfrete_quote_timeout')],
    ['network error', new SuperFreteQuoteError('superfrete_quote_network_failed')],
    ['HTTP 429', new SuperFreteQuoteError('superfrete_quote_failed', 429)],
    ['HTTP 503', new SuperFreteQuoteError('superfrete_quote_failed', 503)],
  ])('uses the active native method on %s when fallback is enabled', async (_scenario, error) => {
    mocks.calculateSuperFreteRates.mockRejectedValue(error);

    await expect(quoteShipping(input)).resolves.toMatchObject([
      {
        methodId: nativeMethod.id,
        kind: 'fixed',
        serviceName: 'Entrega Brasil Drones',
        price: 49.9,
      },
    ]);
    expect(mocks.captureOperationalException).toHaveBeenCalledWith(
      expect.objectContaining({ area: 'shipping', storeId: input.storeId, code: error.code })
    );
  });

  it.each([
    new SuperFreteQuoteError('superfrete_quote_timeout'),
    new SuperFreteQuoteError('superfrete_quote_failed', 500),
  ])('preserves $code when fallback is disabled', async (error) => {
    mocks.getServerEnv.mockReturnValue({ ENABLE_MANUAL_SHIPPING_FALLBACK: 'false' });
    mocks.calculateSuperFreteRates.mockRejectedValue(error);

    await expect(quoteShipping(input)).rejects.toBe(error);
    expect(mocks.insertQuotes).not.toHaveBeenCalled();
  });

  it.each([
    new SuperFreteQuoteError('superfrete_quote_failed', 400),
    new SuperFreteQuoteError('superfrete_quote_failed', 422),
    new SuperFreteQuoteError('superfrete_quote_failed', 401),
    new SuperFreteQuoteError('superfrete_quote_failed', 403),
    new SuperFreteQuoteError('superfrete_token_missing'),
    new SuperFreteQuoteError('superfrete_config_invalid'),
    new SuperFreteQuoteError('superfrete_quote_invalid_response'),
    new SuperFreteQuoteError('superfrete_no_services'),
    new Error('shipping_origin_required'),
  ])('rejects non-transient error %s even when fallback is enabled', async (error) => {
    mocks.calculateSuperFreteRates.mockRejectedValue(error);

    await expect(quoteShipping(input)).rejects.toBe(error);
    expect(mocks.insertQuotes).not.toHaveBeenCalled();
  });

  it('does not use a fixed rate when no carrier can quote the parcel', async () => {
    mocks.calculateSuperFreteRates.mockResolvedValue([]);

    await expect(quoteShipping(input)).resolves.toEqual([]);
    expect(mocks.insertQuotes).not.toHaveBeenCalled();
  });

  it('keeps native methods available when there is no active external method', async () => {
    mocks.getServerEnv.mockReturnValue({ ENABLE_MANUAL_SHIPPING_FALLBACK: 'false' });
    mocks.listShippingMethods.mockResolvedValue([nativeMethod]);
    mocks.hasActiveSuperFreteMethod.mockReturnValue(false);

    await expect(quoteShipping(input)).resolves.toMatchObject([{ methodId: nativeMethod.id }]);
    expect(mocks.calculateSuperFreteRates).not.toHaveBeenCalled();
  });

  it('never serves a cached native fallback under the external-only policy', async () => {
    mocks.getServerEnv.mockReturnValue({ ENABLE_MANUAL_SHIPPING_FALLBACK: 'false' });
    mocks.getReusableRates.mockResolvedValue([
      {
        methodId: nativeMethod.id,
        kind: 'fixed',
        serviceCode: nativeMethod.serviceCode,
        serviceName: nativeMethod.name,
        price: 49.9,
      },
    ]);
    const error = new SuperFreteQuoteError('superfrete_quote_timeout');
    mocks.calculateSuperFreteRates.mockRejectedValue(error);

    await expect(quoteShipping(input)).rejects.toBe(error);
  });

  it('partitions cached quotes when fallback or active method settings change', async () => {
    mocks.calculateSuperFreteRates.mockResolvedValue([]);
    await quoteShipping(input);
    const firstKey = mocks.getReusableRates.mock.lastCall?.[0].cacheKey;

    mocks.getServerEnv.mockReturnValue({ ENABLE_MANUAL_SHIPPING_FALLBACK: 'false' });
    await quoteShipping(input);
    const withoutFallback = mocks.getReusableRates.mock.lastCall?.[0].cacheKey;

    mocks.listShippingMethods.mockResolvedValue([
      { ...externalMethod, updatedAt: '2026-02-01T00:00:00.000Z' },
      nativeMethod,
    ]);
    await quoteShipping(input);
    const afterMethodEdit = mocks.getReusableRates.mock.lastCall?.[0].cacheKey;

    expect(withoutFallback).not.toBe(firstKey);
    expect(afterMethodEdit).not.toBe(withoutFallback);
  });

  it('does not reuse an external quote after variant dimensions change without a product revision', async () => {
    const catalogueItem = {
      requiresShipping: true,
      freeShipping: false,
      updatedAt: '2026-01-01T00:00:00.000Z',
    };
    mocks.getProductById.mockResolvedValue({
      ...catalogueItem,
      variants: [{ id: 'variant-1', height: 7, width: 12, depth: 16, weight: 0.15 }],
    });
    mocks.calculateSuperFreteRates.mockResolvedValue([]);
    await quoteShipping(input);
    const originalKey = mocks.getReusableRates.mock.lastCall?.[0].cacheKey;

    mocks.getProductById.mockResolvedValue({
      ...catalogueItem,
      variants: [{ id: 'variant-1', height: 700, width: 1200, depth: 1600, weight: 0.15 }],
    });
    await quoteShipping(input);

    expect(mocks.getReusableRates.mock.lastCall?.[0].cacheKey).not.toBe(originalKey);
  });

  it('charges the native fallback above the former Brasil Drones threshold when the rule is disabled', async () => {
    mocks.listShippingMethods.mockResolvedValue([externalMethod, nativeMethod]);
    mocks.calculateSuperFreteRates.mockRejectedValue(
      new SuperFreteQuoteError('superfrete_quote_failed', 503)
    );

    await expect(
      quoteShipping({
        ...input,
        subtotal: 3_848,
      })
    ).resolves.toMatchObject([
      {
        serviceName: 'Entrega Brasil Drones',
        price: 49.9,
      },
    ]);
  });

  it('keeps subtotal free shipping available for stores that configure it', async () => {
    mocks.listShippingMethods.mockResolvedValue([
      externalMethod,
      nativeMethodWithSubtotalFreeShipping,
    ]);
    mocks.calculateSuperFreteRates.mockRejectedValue(
      new SuperFreteQuoteError('superfrete_quote_failed', 503)
    );

    const rates = await quoteShipping({
      ...input,
      subtotal: 500,
    });

    expect(rates).toMatchObject([
      {
        serviceName: 'Entrega Brasil Drones',
        price: 0,
      },
    ]);
    expect(rates[0]?.freeShippingReason).toBeUndefined();
  });

  it('preserves the external error when no native method can serve checkout', async () => {
    mocks.listShippingMethods.mockResolvedValue([externalMethod]);
    mocks.calculateSuperFreteRates.mockRejectedValue(
      new SuperFreteQuoteError('superfrete_quote_failed', 503)
    );

    await expect(quoteShipping(input)).rejects.toThrow(
      'superfrete_quote_failed'
    );
  });

  it('does not hide invalid product dimensions behind a native fallback', async () => {
    mocks.calculateSuperFreteRates.mockRejectedValue(
      new Error('shipping_product_dimensions_missing')
    );

    await expect(quoteShipping(input)).rejects.toThrow(
      'shipping_product_dimensions_missing'
    );
  });

  it('does not replace a selected external service with the native fallback during checkout validation', async () => {
    mocks.getProductById.mockResolvedValue({
      requiresShipping: true,
      freeShipping: true,
      variants: [],
    });
    mocks.getShippingQuote.mockResolvedValue({
      id: 'quote-1',
      storeId: input.storeId,
      methodId: externalMethod.id,
      providerKey: 'superfrete',
      serviceCode: '1',
      serviceName: 'PAC',
      price: 0,
      destinationPostalCode: '01310100',
      itemsHash: getShippingItemsHash(input.items),
      expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString(),
      rawPayload: {
        productFreeShipping: true,
        originalPrice: 18.5,
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    mocks.calculateSuperFreteRates.mockRejectedValue(
      new SuperFreteQuoteError('superfrete_quote_timeout')
    );

    await expect(
      validateShippingQuoteForCheckout({
        storeId: input.storeId,
        quoteId: 'quote-1',
        subtotal: input.subtotal,
        destinationPostalCode: input.destinationPostalCode,
        items: input.items,
      })
    ).rejects.toThrow('superfrete_quote_timeout');
  });

  it('keeps carrier and delivery data but charges zero when every shippable item has free shipping', async () => {
    mocks.getProductById.mockResolvedValue({
      requiresShipping: true,
      freeShipping: true,
      variants: [],
    });
    mocks.calculateSuperFreteRates.mockResolvedValue([
      {
        methodId: externalMethod.id,
        kind: 'external',
        providerKey: 'superfrete',
        serviceCode: '1',
        serviceName: 'PAC',
        carrierName: 'Correios',
        price: 18.5,
        deliveryMinDays: 5,
      },
    ]);

    await expect(quoteShipping(input)).resolves.toMatchObject([
      {
        methodId: externalMethod.id,
        serviceName: 'PAC',
        carrierName: 'Correios',
        price: 0,
        freeShippingReason: 'product',
        deliveryMinDays: 5,
        rawPayload: {
          freeShippingReason: 'product',
          productFreeShipping: true,
          originalPrice: 18.5,
        },
      },
    ]);
  });

  it('does not grant free shipping to a mixed cart', async () => {
    mocks.getProductById.mockImplementation(async (_storeId, productId) => ({
      requiresShipping: true,
      freeShipping: productId === 'product-1',
      variants: [],
    }));
    mocks.calculateSuperFreteRates.mockResolvedValue([
      {
        methodId: externalMethod.id,
        kind: 'external',
        providerKey: 'superfrete',
        serviceCode: '1',
        serviceName: 'PAC',
        price: 18.5,
      },
    ]);

    await expect(
      quoteShipping({
        ...input,
        items: [
          ...input.items,
          {
            productId: 'product-2',
            variantId: 'variant-2',
            quantity: 1,
          },
        ],
      })
    ).resolves.toMatchObject([{ price: 18.5 }]);
  });

  it('partitions the quote cache when product free-shipping eligibility changes', async () => {
    mocks.calculateSuperFreteRates.mockResolvedValue([
      {
        methodId: externalMethod.id,
        kind: 'external',
        providerKey: 'superfrete',
        serviceCode: '1',
        serviceName: 'PAC',
        price: 18.5,
      },
    ]);

    await quoteShipping(input);
    const paidCacheKey = mocks.getReusableRates.mock.calls[0][0].cacheKey;

    mocks.getProductById.mockResolvedValue({
      requiresShipping: true,
      freeShipping: true,
      variants: [],
    });
    await quoteShipping(input);
    const freeCacheKey = mocks.getReusableRates.mock.calls[1][0].cacheKey;

    expect(freeCacheKey).not.toBe(paidCacheKey);
  });

  it('partitions the quote cache when the pricing policy changes', async () => {
    mocks.calculateSuperFreteRates.mockResolvedValue([
      {
        methodId: externalMethod.id,
        kind: 'external',
        providerKey: 'superfrete',
        serviceCode: '1',
        serviceName: 'PAC',
        price: 18.5,
      },
    ]);

    await quoteShipping({
      ...input,
      pricingFingerprint: 'pj-discount-10',
    });
    const firstCacheKey = mocks.getReusableRates.mock.calls[0][0].cacheKey;

    await quoteShipping({
      ...input,
      pricingFingerprint: 'pj-discount-15',
    });
    const secondCacheKey = mocks.getReusableRates.mock.calls[1][0].cacheKey;

    expect(secondCacheKey).not.toBe(firstCacheKey);
  });
});
