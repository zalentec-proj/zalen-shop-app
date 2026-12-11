import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Product } from './product.types';
import {
  getCachedStorefrontListing,
  getCachedStorefrontProduct,
} from './storefront-cache';
import { invalidateStorefrontCatalog } from './storefront-cache-tags';

const mocks = vi.hoisted(() => ({
  listings: vi.fn(),
  categories: vi.fn(),
  product: vi.fn(),
  expireTag: vi.fn(),
  entries: new Map<string, { value: unknown; tags: string[] }>(),
}));

vi.mock('react', async (importOriginal) => ({
  ...await importOriginal<typeof import('react')>(),
  cache: (fn: unknown) => fn,
}));

vi.mock('next/cache', () => ({
  unstable_cache: (
    read: () => Promise<unknown>,
    keyParts: string[],
    { tags }: { tags: string[] }
  ) => async () => {
    const key = JSON.stringify(keyParts);
    const entry = mocks.entries.get(key);
    if (entry) return entry.value;
    const value = await read();
    mocks.entries.set(key, { value, tags });
    return value;
  },
  revalidateTag: (tag: string, expiration: unknown) => {
    mocks.expireTag(tag, expiration);
    for (const [key, entry] of mocks.entries) {
      if (entry.tags.includes(tag)) mocks.entries.delete(key);
    }
  },
}));

vi.mock('./product.repository', () => ({
  listStorefrontProductsWithSourceFromRepository: mocks.listings,
  listCategoriesWithSourceFromRepository: mocks.categories,
  getProductBySlugWithSourceFromRepository: mocks.product,
}));

function catalogProduct(storeId: string, name: string): Product {
  return {
    id: storeId + '-product',
    storeId,
    slug: 'shared-slug',
    name,
    status: 'active',
    requiresShipping: true,
    freeShipping: false,
    variants: [],
    images: [],
    categories: [],
    createdAt: '2026-01-01T00:00:00Z',
    updatedAt: '2026-01-01T00:00:00Z',
  };
}

describe('public storefront data cache', () => {
  beforeEach(() => {
    mocks.entries.clear();
    mocks.listings.mockReset().mockImplementation(async (storeId: string) => ({
      data: [catalogProduct(storeId, 'Catalog of ' + storeId)],
      source: 'supabase',
    }));
    mocks.categories.mockReset().mockResolvedValue({ data: [], source: 'supabase' });
    mocks.product.mockReset().mockImplementation(async (storeId: string) => ({
      data: catalogProduct(storeId, 'Product of ' + storeId),
      source: 'supabase',
    }));
    mocks.expireTag.mockReset();
  });

  it('reuses a projected listing across reads and scopes it by store', async () => {
    expect((await getCachedStorefrontListing('store-a')).products[0].name)
      .toBe('Catalog of store-a');
    expect((await getCachedStorefrontListing('store-b')).products[0].name)
      .toBe('Catalog of store-b');
    await getCachedStorefrontListing('store-a');

    expect(mocks.listings.mock.calls).toEqual([['store-a'], ['store-b']]);
    expect(mocks.categories).toHaveBeenCalledTimes(2);
  });

  it('reuses product details while keeping the same slug separate in each store', async () => {
    expect((await getCachedStorefrontProduct('store-a', 'shared-slug'))?.name)
      .toBe('Product of store-a');
    expect((await getCachedStorefrontProduct('store-b', 'shared-slug'))?.name)
      .toBe('Product of store-b');
    await getCachedStorefrontProduct('store-a', 'shared-slug');

    expect(mocks.product).toHaveBeenCalledTimes(2);
  });

  it('reads again after a demo fallback or a product miss', async () => {
    mocks.categories.mockResolvedValueOnce({ data: [], source: 'unavailable' });
    mocks.product
      .mockResolvedValueOnce({ data: catalogProduct('store-a', 'Demo'), source: 'mock' })
      .mockResolvedValueOnce({ data: null, source: 'supabase' });

    await getCachedStorefrontListing('store-a');
    await getCachedStorefrontListing('store-a');
    expect(mocks.listings).toHaveBeenCalledTimes(2);

    expect((await getCachedStorefrontProduct('store-a', 'shared-slug'))?.name).toBe('Demo');
    expect(await getCachedStorefrontProduct('store-a', 'shared-slug')).toBeNull();
    expect((await getCachedStorefrontProduct('store-a', 'shared-slug'))?.name)
      .toBe('Product of store-a');
    expect(mocks.product).toHaveBeenCalledTimes(3);
  });

  it('expires listings and details after a write to the affected store only', async () => {
    for (const storeId of ['store-a', 'store-b']) {
      await getCachedStorefrontListing(storeId);
      await getCachedStorefrontProduct(storeId, 'shared-slug');
    }
    invalidateStorefrontCatalog('store-a');
    for (const storeId of ['store-a', 'store-b']) {
      await getCachedStorefrontListing(storeId);
      await getCachedStorefrontProduct(storeId, 'shared-slug');
    }

    expect(mocks.expireTag).toHaveBeenCalledWith('storefront:store-a:catalog', { expire: 0 });
    expect(mocks.listings.mock.calls).toEqual([['store-a'], ['store-b'], ['store-a']]);
    expect(mocks.product).toHaveBeenCalledTimes(3);
  });
});
