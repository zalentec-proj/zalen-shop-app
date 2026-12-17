import { NextResponse } from 'next/server';
import { getServerEnv } from '@/lib/env/server';
import { captureOperationalException } from '@/modules/observability/monitoring.service';
import { processMercadoPagoPaymentUpdate } from '@/modules/payments/mercado-pago-payment.service';
import { updatePaymentAttempt } from '@/modules/payments/payment-attempt.repository';
import {
  listMercadoPagoReconciliationTargets,
  recordMercadoPagoReconciliationLookupFailure,
} from '@/modules/payments/payment-reconciliation.repository';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function isAuthorized(request: Request) {
  const secret = getServerEnv().CRON_SECRET ?? getServerEnv().INTERNAL_JOB_SECRET;

  return Boolean(
    secret && request.headers.get('authorization') === `Bearer ${secret}`
  );
}

async function handle(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ ok: false, error: 'unauthorized' }, { status: 401 });
  }

  let targets;

  try {
    targets = await listMercadoPagoReconciliationTargets();
  } catch (error) {
    captureOperationalException({ error, area: 'payment', code: 'payment_reconcile_queue_unavailable' });
    return NextResponse.json({ ok: false, error: 'payment_reconcile_queue_unavailable' }, { status: 503 });
  }

  let processed = 0;
  let failed = 0;

  for (const target of targets) {
    const result = await processMercadoPagoPaymentUpdate({
      storeId: target.store_id,
      paymentId: target.payment_id,
      environment: target.environment,
      source: 'cron',
    }).catch((error) => {
      captureOperationalException({
        error,
        area: 'payment',
        storeId: target.store_id,
        code: 'payment_reconcile_processing_failed',
      });
      return null;
    });

    if (result?.ok) {
      processed += 1;
    } else {
      failed += 1;
      await recordMercadoPagoReconciliationLookupFailure(target, result?.errorCode).catch((error) => {
        captureOperationalException({
          error,
          area: 'payment',
          storeId: target.store_id,
          code: 'payment_reconcile_lookup_failure_not_saved',
        });
      });
    }

    if (result && target.attempt_id) {
      await updatePaymentAttempt({
        attemptId: target.attempt_id,
        storeId: target.store_id,
        status: result.ok ? result.status : 'error',
        ...(result.ok ? {} : { lastError: result.errorCode }),
      }).catch((error) => {
        captureOperationalException({
          error,
          area: 'payment',
          storeId: target.store_id,
          code: 'payment_reconcile_attempt_update_failed',
        });
      });
    }
  }

  return NextResponse.json({ ok: true, processed, failed });
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
