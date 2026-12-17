import { NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { invalidateStorefrontCatalog } from '@/modules/catalog/storefront-cache-tags';
import {
  checkStoreRole,
  storeOperationalRoles,
} from '@/modules/auth/auth.service';
import { runBlingInventorySync } from '@/modules/integrations/bling/inventory/bling-inventory-sync.service';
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

  const result = await runBlingInventorySync(store.id);

  if (result.status === 'success') {
    invalidateStorefrontCatalog(store.id);
    revalidatePath('/');
    revalidatePath('/admin');
    revalidatePath('/categoria/[slug]', 'page');
    revalidatePath('/produto/[slug]', 'page');
  }

  return NextResponse.json(result, {
    status: result.status === 'success' ? 200 : 400,
  });
}
