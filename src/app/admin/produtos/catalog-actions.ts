'use server';

import { revalidatePath, updateTag } from 'next/cache';
import { storefrontCatalogTag } from '@/modules/catalog/storefront-cache-tags';
import { resolveCurrentStoreFromHeaders } from '@/modules/stores/store-resolution';
import { saveManualProduct } from '@/modules/catalog/manual-product.service';
import { saveImportedProduct } from '@/modules/catalog/imported-product.service';
import { manualProductSchema } from '@/modules/catalog/manual-product';

export async function saveManualProductAction(form: FormData) {
  const store = await resolveCurrentStoreFromHeaders();
  const input = Object.fromEntries(Object.keys(manualProductSchema.shape).map(key => [key, form.get(key)]));
  const result = await saveManualProduct(store.id, input);
  if (result.ok) {
    updateTag(storefrontCatalogTag(store.id));
    revalidatePath('/admin');
    revalidatePath('/admin/produtos');
    revalidatePath('/admin/produtos/novo');
    revalidatePath(`/admin/produtos/${result.productId}/editar`);
    revalidatePath('/');
    revalidatePath(`/produto/${result.productId}`);
  }
  return result;
}

export async function saveImportedProductAction(form: FormData) {
  const payload = form.get('product');
  const files = form.getAll('photo');
  if (typeof payload !== 'string' || !files.every(file => file instanceof File)) {
    return { ok: false as const, message: 'Revise os campos e as fotos do produto.' };
  }
  let input: unknown;
  try { input = JSON.parse(payload); }
  catch { return { ok: false as const, message: 'Revise os campos do produto.' }; }

  const store = await resolveCurrentStoreFromHeaders();
  const result = await saveImportedProduct(store.id, input, files);
  if (result.ok) {
    updateTag(storefrontCatalogTag(store.id));
    revalidatePath('/admin');
    revalidatePath('/admin/produtos');
    revalidatePath(`/admin/produtos/${result.productId}/editar`);
    revalidatePath(`/produto/${result.slug}`);
  }
  return result;
}
