import 'server-only';

import { revalidateTag } from 'next/cache';

export function storefrontCatalogTag(storeId: string) {
  return `storefront:${storeId}:catalog`;
}

export function invalidateStorefrontCatalog(storeId: string) {
  revalidateTag(storefrontCatalogTag(storeId), { expire: 0 });
}
