import { revalidatePath } from 'next/cache';
import { invalidateStorefrontCatalog } from '@/modules/catalog/storefront-cache-tags';
import { NextResponse } from 'next/server';
import {
  checkStoreRole,
  storeOperationalRoles,
} from '@/modules/auth/auth.service';
import { processBlingWebhookJobs } from '@/modules/integrations/bling/webhooks/bling-webhook-processor.service';
import { getBlingIntegrationFromRepository } from '@/modules/integrations/bling/bling.repository';
import { resolveCurrentStoreFromRequest } from '@/modules/stores/store-resolution';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const store = await resolveCurrentStoreFromRequest(request);
  const access = await checkStoreRole(store.id, storeOperationalRoles);

  if (!access.user) {
    return NextResponse.json(
      { status: 'error', errorCode: 'missing_session' },
      { status: 401 }
    );
  }

  if (!access.allowed) {
    return NextResponse.json(
      { status: 'error', errorCode: 'access_denied' },
      { status: 403 }
    );
  }

  const integration = await getBlingIntegrationFromRepository(store.id);
  if (integration?.status !== 'connected') {
    return NextResponse.json({ status: 'error', errorCode: 'bling_not_connected' }, { status: 409 });
  }

  const result = await processBlingWebhookJobs({
    storeId: store.id,
    limit: 20,
  });

  if (result.summary.productSyncs + result.summary.inventorySyncs + result.summary.productsInactivated > 0) {
    invalidateStorefrontCatalog(store.id);
  }
  revalidatePath('/');
  revalidatePath('/admin');
  revalidatePath('/admin/integracoes/bling');
  revalidatePath('/categoria/[slug]', 'page');
  revalidatePath('/produto/[slug]', 'page');

  return NextResponse.json(result);
}
