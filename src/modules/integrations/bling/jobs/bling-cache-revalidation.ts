import 'server-only';

import { revalidatePath } from 'next/cache';
import { invalidateStorefrontCatalog } from '@/modules/catalog/storefront-cache-tags';

export function revalidateBlingCatalogPaths(changedStoreIds: string[]) {
  for (const storeId of changedStoreIds) {
    invalidateStorefrontCatalog(storeId);
  }
  revalidatePath('/');
  revalidatePath('/admin');
  revalidatePath('/admin/integracoes/bling');
  revalidatePath('/categoria/[slug]', 'page');
  revalidatePath('/produto/[slug]', 'page');
}
