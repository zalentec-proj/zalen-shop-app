import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET, POST } from './route';

const { rpc, processPayment, updatePaymentAttempt } = vi.hoisted(() => ({
  rpc: vi.fn(),
  processPayment: vi.fn(),
  updatePaymentAttempt: vi.fn(),
}));

vi.mock('@/lib/env/server', () => ({ getServerEnv: () => ({ CRON_SECRET: 'test-cron' }) }));
vi.mock('@/lib/supabase/server', () => ({ createOptionalAdminClient: () => ({ rpc }) }));
vi.mock('@/modules/observability/monitoring.service', () => ({ captureOperationalException: vi.fn() }));
vi.mock('@/modules/payments/mercado-pago-payment.service', () => ({
  processMercadoPagoPaymentUpdate: processPayment,
}));
vi.mock('@/modules/payments/payment-attempt.repository', () => ({
  updatePaymentAttempt,
}));

function cronRequest(secret?: string) {
  return new Request('https://example.test/api/jobs/mercado-pago/reconcile', {
    headers: secret ? { authorization: `Bearer ${secret}` } : {},
  });
}

const proPayment = {
  store_id: 'store-pro',
  environment: 'production',
  payment_id: '1234',
  attempt_id: null,
  transaction_order_id: 'order-pro',
  transaction_status: 'pending',
  transaction_updated_at: '2026-12-17T12:00:00Z',
};

const brickPayment = {
  store_id: 'store-brick',
  environment: 'test',
  payment_id: '2345',
  attempt_id: 'attempt-brick',
};

beforeEach(() => {
  vi.resetAllMocks();
  rpc.mockResolvedValue({ data: [], error: null });
  processPayment.mockResolvedValue({ ok: true, status: 'approved' });
  updatePaymentAttempt.mockResolvedValue(undefined);
});

describe('Mercado Pago reconciliation job', () => {
  it('rejects an unauthorized request before selecting or processing payments', async () => {
    const response = await GET(cronRequest('wrong'));

    expect(response.status).toBe(401);
    expect(rpc).not.toHaveBeenCalled();
    expect(processPayment).not.toHaveBeenCalled();
    expect(updatePaymentAttempt).not.toHaveBeenCalled();
  });

  it('queries an identified Checkout Pro payment without creating a Brick attempt', async () => {
    rpc.mockResolvedValue({ data: [proPayment], error: null });

    const response = await POST(cronRequest('test-cron'));

    expect(await response.json()).toEqual({ ok: true, processed: 1, failed: 0 });
    expect(processPayment).toHaveBeenCalledExactlyOnceWith({
      storeId: 'store-pro', paymentId: '1234', environment: 'production', source: 'cron',
    });
    expect(updatePaymentAttempt).not.toHaveBeenCalled();
  });

  it('uses the eligible Brick attempt for bookkeeping after a single provider lookup', async () => {
    rpc.mockResolvedValue({ data: [brickPayment], error: null });

    const response = await GET(cronRequest('test-cron'));

    expect(await response.json()).toEqual({ ok: true, processed: 1, failed: 0 });
    expect(processPayment).toHaveBeenCalledExactlyOnceWith({
      storeId: 'store-brick', paymentId: '2345', environment: 'test', source: 'cron',
    });
    expect(updatePaymentAttempt).toHaveBeenCalledExactlyOnceWith({
      attemptId: 'attempt-brick', storeId: 'store-brick', status: 'approved',
    });
  });

  it('records a failed Brick reconciliation and continues with the next payment', async () => {
    rpc.mockResolvedValue({ data: [brickPayment, proPayment], error: null });
    processPayment.mockResolvedValueOnce({
      ok: false, status: 'error', errorCode: 'payment_amount_mismatch',
    });

    const response = await POST(cronRequest('test-cron'));

    expect(await response.json()).toEqual({ ok: true, processed: 1, failed: 1 });
    expect(processPayment).toHaveBeenCalledTimes(2);
    expect(updatePaymentAttempt).toHaveBeenCalledExactlyOnceWith({
      attemptId: 'attempt-brick', storeId: 'store-brick', status: 'error',
      lastError: 'payment_amount_mismatch',
    });
  });

  it.each(['mercado_pago_lookup_failed:403:forbidden', 'mercado_pago_lookup_failed:503:network'])('records lookup failure %s against the exact transaction snapshot', async (errorCode) => {
    rpc.mockResolvedValueOnce({
      data: [{ ...proPayment, transaction_status: 'approved' }],
      error: null,
    });
    processPayment.mockResolvedValueOnce({ ok: false, status: 'error', errorCode });

    const response = await POST(cronRequest('test-cron'));

    expect(await response.json()).toEqual({ ok: true, processed: 0, failed: 1 });
    expect(rpc).toHaveBeenNthCalledWith(2, 'record_mercado_pago_reconciliation_lookup_failure', {
      target_store_id: 'store-pro',
      target_order_id: 'order-pro',
      target_environment: 'production',
      target_payment_id: '1234',
      target_status: 'approved',
      target_updated_at: '2026-12-17T12:00:00Z',
      lookup_error: errorCode,
    });
    expect(updatePaymentAttempt).not.toHaveBeenCalled();
  });

  it('leaves financial review results to the payment service', async () => {
    rpc.mockResolvedValue({ data: [proPayment], error: null });
    processPayment.mockResolvedValueOnce({
      ok: false, status: 'error', errorCode: 'payment_amount_mismatch',
    });

    const response = await POST(cronRequest('test-cron'));

    expect(await response.json()).toEqual({ ok: true, processed: 0, failed: 1 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith('list_mercado_pago_reconciliation_targets');
  });
});
