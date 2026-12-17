import 'server-only';

import { createOptionalAdminClient } from '@/lib/supabase/server';
import type { MercadoPagoEnvironment } from '@/modules/integrations/mercado-pago/mercado-pago.types';

interface MercadoPagoReconciliationTarget {
  store_id: string;
  environment: MercadoPagoEnvironment;
  payment_id: string;
  attempt_id: string | null;
  transaction_order_id: string | null;
  transaction_status: string | null;
  transaction_updated_at: string | null;
}

export async function listMercadoPagoReconciliationTargets(): Promise<MercadoPagoReconciliationTarget[]> {
  const supabase = createOptionalAdminClient();

  if (!supabase) {
    throw new Error('payment_reconcile_queue_unavailable');
  }

  const { data, error } = await supabase.rpc('list_mercado_pago_reconciliation_targets');

  if (error) {
    throw new Error('payment_reconcile_queue_unavailable');
  }

  return data ?? [];
}

export async function recordMercadoPagoReconciliationLookupFailure(
  target: MercadoPagoReconciliationTarget,
  errorCode?: string
) {
  if (
    !target.transaction_order_id || !target.transaction_status || !target.transaction_updated_at ||
    !errorCode ||
    (errorCode !== 'mercado_pago_not_configured' && !/^mercado_pago_lookup_failed(?::[1-5]\d{2}:|$)/.test(errorCode))
  ) {
    return;
  }

  const supabase = createOptionalAdminClient();
  if (!supabase) {
    throw new Error('payment_reconcile_lookup_failure_not_saved');
  }

  const { error } = await supabase.rpc('record_mercado_pago_reconciliation_lookup_failure', {
    target_store_id: target.store_id,
    target_order_id: target.transaction_order_id,
    target_environment: target.environment,
    target_payment_id: target.payment_id,
    target_status: target.transaction_status,
    target_updated_at: target.transaction_updated_at,
    lookup_error: errorCode,
  });

  if (error) {
    throw new Error('payment_reconcile_lookup_failure_not_saved');
  }
}
