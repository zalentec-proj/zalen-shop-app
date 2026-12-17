import { notFound } from 'next/navigation';
import { AdminPageFrame, AdminPageHeader } from '@/components/admin/AdminLayout';
import { getManualProduct } from '@/modules/catalog/manual-product.service';
import { loadImportedProduct } from '@/modules/catalog/imported-product.service';
import { resolveCurrentStoreFromHeaders } from '@/modules/stores/store-resolution';
import { ProductEditor } from '../../ProductEditor';
import { ImportedProductEditor } from '../../ImportedProductEditor';

export const metadata = { title: 'Editar produto — Zalen Shop' };
export default async function EditProductPage({ params, searchParams }: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ salvo?: string }>;
}) {
  const store = await resolveCurrentStoreFromHeaders();
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const product = await getManualProduct(store.id, id);
  if (product) return <AdminPageFrame><AdminPageHeader eyebrow="Catálogo" title="Editar produto" description={`${product.name} · ${store.name}`} /><ProductEditor key={product.productId} initial={product} /></AdminPageFrame>;

  const imported = await loadImportedProduct(store.id, id);
  if (!imported.ok) notFound();
  return <AdminPageFrame>
    <AdminPageHeader eyebrow="Catálogo" title="Editar produto" description={`${imported.draft.fields.name} · ${store.name}`} />
    <ImportedProductEditor key={id} initial={imported.draft} saved={query.salvo === '1'} />
  </AdminPageFrame>;
}
