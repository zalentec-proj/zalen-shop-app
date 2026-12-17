import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getServerEnv: vi.fn(), fetch: vi.fn() }));

vi.mock('@/lib/env/server', () => ({ getServerEnv: mocks.getServerEnv }));

import { quoteSuperFreteShipping } from './superfrete.client';

const request = {
  from: { postal_code: '85801210' },
  to: { postal_code: '01310100' },
  services: '1,2,3,17',
  options: {
    own_hand: false as const,
    receipt: false as const,
    insurance_value: 0,
    use_insurance_value: false,
  },
  products: [
    { quantity: 1, weight: 0.15, height: 700, width: 1200, length: 1600 },
    { quantity: 1, weight: 0.15, height: 7, width: 12, length: 16 },
  ],
};

describe('SuperFrete quote client', () => {
  beforeEach(() => {
    mocks.fetch.mockReset();
    vi.stubGlobal('fetch', mocks.fetch);
    mocks.getServerEnv.mockReturnValue({
      SUPERFRETE_API_BASE_URL: 'https://api.superfrete.com',
      SUPERFRETE_API_TOKEN_BRASIL_DRONES: 'test-credential',
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('classifies the reproduced HTTP 400 through allowlisted fields, without including provider text or unknown keys', async () => {
    mocks.fetch.mockResolvedValue(Response.json({
      message: 'Provider message with extra context',
      errors: {
        'correios.height': ['Detailed parcel data'],
        package_dimensions_sum_or_weight: ['Detailed parcel data'],
        'sensitive-address-01310100': ['Do not expose this key'],
      },
    }, { status: 400 }));

    await expect(quoteSuperFreteShipping(request)).rejects.toMatchObject({
      code: 'shipping_product_out_of_limits',
      status: 400,
      fields: ['correios.height', 'package_dimensions_sum_or_weight'],
      message: 'shipping_product_out_of_limits',
    });
  });

  it.each([401, 403])('identifies credential errors from HTTP %s', async (status) => {
    mocks.fetch.mockResolvedValue(Response.json({ error: 'Provider credential details' }, { status }));

    await expect(quoteSuperFreteShipping(request)).rejects.toMatchObject({
      code: 'superfrete_quote_unauthorized',
      status,
    });
  });

  it('rejects invalid origin configuration before making an authenticated request', async () => {
    mocks.getServerEnv.mockReturnValue({
      SUPERFRETE_API_BASE_URL: 'not a URL',
      SUPERFRETE_API_TOKEN_BRASIL_DRONES: 'test-credential',
    });

    await expect(quoteSuperFreteShipping(request)).rejects.toMatchObject({
      code: 'superfrete_config_invalid',
    });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('preserves transient HTTP status and never uses response text as the error', async () => {
    mocks.fetch.mockResolvedValue(Response.json({ error: 'Detailed upstream error' }, { status: 503 }));

    await expect(quoteSuperFreteShipping(request)).rejects.toMatchObject({
      code: 'superfrete_quote_failed',
      status: 503,
      message: 'superfrete_quote_failed',
    });
  });

  it('fails closed on a configured header that cannot be sent on the wire', async () => {
    mocks.getServerEnv.mockReturnValue({
      SUPERFRETE_API_BASE_URL: 'https://api.superfrete.com',
      SUPERFRETE_API_TOKEN_BRASIL_DRONES: 'test-credential',
      SUPERFRETE_USER_AGENT: 'Store🚁/1.0 (contact@example.test)',
    });
    mocks.fetch.mockResolvedValue(Response.json([]));

    await expect(quoteSuperFreteShipping(request)).rejects.toMatchObject({
      code: 'superfrete_config_invalid',
    });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('classifies actual fetch rejection as a network error', async () => {
    mocks.fetch.mockRejectedValue(new TypeError('fetch failed with sensitive cause'));

    await expect(quoteSuperFreteShipping(request)).rejects.toMatchObject({
      code: 'superfrete_quote_network_failed',
      message: 'superfrete_quote_network_failed',
    });
  });
});
