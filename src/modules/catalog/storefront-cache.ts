import 'server-only';

import { unstable_cache } from 'next/cache';
import { cache } from 'react';
import {
  getProductBySlugWithSourceFromRepository,
  listCategoriesWithSourceFromRepository,
  listStorefrontProductsWithSourceFromRepository,
} from './product.repository';
import { toStorefrontCategories, toStorefrontProducts } from './storefront-product.adapter';
import { storefrontCatalogTag } from './storefront-cache-tags';

class UncachedStorefrontValue<T> extends Error {
  constructor(readonly value: T) {
    super('Uncacheable storefront data');
  }
}

async function readStorefrontCache<T>(
  storeId: string,
  keyParts: string[],
  load: () => Promise<{ data: T; cacheable: boolean }>
): Promise<T> {
  const read = unstable_cache(async () => {
    const { data, cacheable } = await load();
    // Keep fallback responses and product misses out of the shared Data Cache.
    if (!cacheable) throw new UncachedStorefrontValue(data);
    return data;
  }, keyParts, { revalidate: 60, tags: [storefrontCatalogTag(storeId)] });

  try {
    return await read();
  } catch (error) {
    if (error instanceof UncachedStorefrontValue) return error.value as T;
    throw error;
  }
}

export const getCachedStorefrontListing = cache(async (storeId: string) =>
  readStorefrontCache(storeId, ['storefront-listing-v1', storeId], async () => {
    const [products, categories] = await Promise.all([
      listStorefrontProductsWithSourceFromRepository(storeId),
      listCategoriesWithSourceFromRepository(storeId),
    ]);

    return {
      cacheable: products.source === 'supabase' && categories.source === 'supabase',
      data: {
        products: toStorefrontProducts(products.data),
        categories: toStorefrontCategories(categories.data, products.data),
        marketingItems: products.data.slice(0, 24).map((product) => {
          const variant = product.variants[0];

          return {
            item_id: variant?.sku ?? variant?.id ?? product.id,
            item_name: product.name,
            item_brand: product.brand,
            item_category: product.categories[0]?.name,
            price: variant?.promotionalPrice ?? variant?.price,
            quantity: 1,
          };
        }),
      },
    };
  })
);

export const getCachedStorefrontProduct = cache(async (storeId: string, slug: string) =>
  readStorefrontCache(storeId, ['storefront-product-v1', storeId, slug], async () => {
    const { data, source } = await getProductBySlugWithSourceFromRepository(storeId, slug);
    return { data, cacheable: source === 'supabase' && data !== null };
  })
);
