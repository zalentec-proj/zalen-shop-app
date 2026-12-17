import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ allowed: vi.fn(), client: vi.fn(), from: vi.fn(), rpc: vi.fn() }));
vi.mock('@/lib/supabase/server', () => ({ createOptionalAdminClient: mocks.client }));
vi.mock('@/modules/auth/auth.service', () => ({ checkStoreRole: mocks.allowed, storeOperationalRoles: ['store_admin'] }));

import { loadImportedProduct, saveImportedProduct } from './imported-product.service';
import { activeStore } from '@/modules/stores/current-store';

const productId = '41000000-0000-4000-8000-000000000004';
const variantId = '41000000-0000-4000-8000-000000000007';
const expectedUpdatedAt = '2026-12-16T20:00:00.000001+00:00';
const input = { productId, variantId, expectedUpdatedAt, changes: { price: '74,90', width: '12', weight: '0,15' } };

describe('imported product administration', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.allowed.mockResolvedValue({ allowed: true, user: { id: 'merchant' } });
    mocks.client.mockReturnValue({ from: mocks.from, rpc: mocks.rpc });
  });

  it('loads the safe description and all current photos for the original product', async () => {
    const tables = {
      store_integrations: [{ environment: 'production', status: 'disconnected' }],
      products: { id: productId, updated_at: expectedUpdatedAt, slug: 'original', name: 'Peça', description: '<p>Texto</p>', status: 'active' },
      product_variants: [{ id: variantId, sku: 'SKU-1', price: 65, stock: 6, width: 1200 }],
      product_images: [{ id: 'first', url: 'https://example.com/first.webp' }, { id: 'second', url: 'https://example.com/second.webp' }],
    };
    mocks.from.mockImplementation((table: keyof typeof tables) => {
      const query = Promise.resolve({ data: tables[table], error: null });
      return Object.assign(query, { select: () => query, eq: () => query, order: () => query, limit: () => query, maybeSingle: () => query });
    });
    expect(await loadImportedProduct(activeStore.id, productId)).toMatchObject({
      ok: true, draft: { productId, variantId, updatedAt: expectedUpdatedAt, fields: { description: 'Texto', width: '1200' }, images: tables.product_images },
    });
  });

  it('saves a partial edit as the verified actor and leaves the gallery out of the request', async () => {
    // The RPC rechecks the connector, product version and role at the write.
    mocks.rpc.mockResolvedValue({ data: { ok: true, productId, slug: 'original', updatedAt: '2026-12-17T20:00:01+00:00' }, error: null });
    const result = await saveImportedProduct(activeStore.id, input);
    expect(result).toMatchObject({ ok: true, productId, slug: 'original' });
    expect(mocks.rpc).toHaveBeenCalledWith('save_imported_catalog_product', {
      p_store_id: activeStore.id, p_actor_id: 'merchant',
      p_payload: { productId, variantId, expectedUpdatedAt, price: 74.9, width: 12, weight: 0.15 },
    });
  });

  it('rejects foreign stores, viewers, and unsafe image URLs before write', async () => {
    expect((await saveImportedProduct('other-store', input)).ok).toBe(false);
    mocks.allowed.mockResolvedValueOnce({ allowed: false });
    expect((await saveImportedProduct(activeStore.id, input)).ok).toBe(false);
    expect((await saveImportedProduct(activeStore.id, { ...input, images: [{ url: 'https://example.com/active.svg' }] })).ok).toBe(false);
    expect((await saveImportedProduct(activeStore.id, { ...input, images: [{ url: 'https://example.com/photo.png?X-Amz-Signature=fixture' }] })).ok).toBe(false);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});
