import { beforeEach, describe, expect, it, vi } from 'vitest';
import fixture from '../../../docs/work-context/fixtures/mercado-pago-checkout-pro-shipping-2026-12-17.json';
import { amountInCents } from '@/modules/integrations/mercado-pago/mercado-pago-financials';
import { ACTIVE_STORE_ID } from '@/modules/stores/current-store';

const mocks = vi.hoisted(() => ({
  integration: vi.fn(), decrypt: vi.fn(), latest: vi.fn(),
  readOrder: vi.fn(), transition: vi.fn(), update: vi.fn(), persist: vi.fn(),
  bling: vi.fn(), email: vi.fn(), whatsapp: vi.fn(), marketing: vi.fn(),
}));
vi.mock('@/lib/env/server', () => ({
  getServerEnv: () => ({ MERCADO_PAGO_ACCESS_TOKEN: 'test-access' }),
}));
vi.mock('@/modules/integrations/mercado-pago/mercado-pago.config', () => ({
  getDefaultMercadoPagoEnvironment: () => 'production',
}));
vi.mock('@/modules/integrations/mercado-pago/mercado-pago.repository', () => ({
  getMercadoPagoIntegrationFromRepository: mocks.integration,
}));
vi.mock('@/modules/integrations/core/credential-vault', () => ({ decryptIntegrationCredentials: mocks.decrypt }));
vi.mock('@/modules/orders/order.repository', () => ({
  getOrderByIdFromRepository: mocks.readOrder,
  markOrderPaymentApprovedIfPendingInRepository: mocks.transition,
  updateOrderPaymentStateInRepository: mocks.update,
}));
vi.mock('./payment-transaction.repository', () => ({ upsertPaymentTransaction: mocks.persist, getLatestPaymentTransactionByOrderId: mocks.latest }));
vi.mock('@/modules/integrations/bling/orders/bling-order-send.service', () => ({ tryAutoSendOrderToBling: mocks.bling }));
vi.mock('@/modules/email/store-transactional-email.service', () => ({ sendPaymentStatusStoreEmail: mocks.email }));
vi.mock('@/modules/integrations/evolution-whatsapp/evolution-whatsapp.service', () => ({ enqueueOrderWhatsAppNotification: mocks.whatsapp }));
vi.mock('@/modules/marketing/marketing.service', () => ({ dispatchPurchaseMarketingEvent: mocks.marketing }));
vi.mock('@/modules/stores/store.repository', () => ({ getStoreByIdFromRepository: () => ({ shortName: 'Test' }) }));
import {
  mapMercadoPagoStatus,
  processMercadoPagoPaymentUpdate,
} from './mercado-pago-payment.service';

describe('Mercado Pago payment status mapping', () => {
  it.each([
    ['approved', 'approved', 'paid'],
    ['pending', 'pending', 'pending'],
    ['in_process', 'pending', 'pending'],
    ['rejected', 'rejected', 'failed'],
    ['cancelled', 'cancelled', 'failed'],
    ['refunded', 'refunded', 'refunded'],
  ] as const)(
    'maps %s to the safe Zalen state',
    (providerStatus, transactionStatus, orderPaymentStatus) => {
      const mapped = mapMercadoPagoStatus(providerStatus);

      expect(mapped.transactionStatus).toBe(transactionStatus);
      expect(mapped.orderPaymentStatus).toBe(orderPaymentStatus);
    }
  );

  it('keeps unknown status as an error instead of approving an order', () => {
    expect(mapMercadoPagoStatus('unexpected')).toMatchObject({
      transactionStatus: 'error',
      resultStatus: 'error',
      lastError: 'unsupported_status:unexpected',
    });
    expect(mapMercadoPagoStatus(undefined)).toMatchObject({
      transactionStatus: 'error',
      lastError: 'missing_status',
    });
  });

  it('requires exact representable cent amounts before comparing', () => {
    expect(amountInCents(42.5)).toBe(4250);
    expect(amountInCents(1.01)).toBe(101);
    expect(amountInCents('0.00')).toBe(0);
    for (const invalid of [42.504, '42.500', Infinity, NaN, null, undefined, '', -3, 1e10]) {
      expect(amountInCents(invalid)).toBeUndefined();
    }
  });
});

const order = {
  id: 'order-1', storeId: ACTIVE_STORE_ID, orderNumber: 'TEST-1', paymentStatus: 'pending',
  subtotal: fixture.order.subtotal, shippingTotal: fixture.order.shipping_total,
  discountTotal: fixture.order.discount_total, total: fixture.order.total,
};
const update = {
  paymentId: 'payment-1', storeId: ACTIVE_STORE_ID, environment: 'production', source: 'webhook',
} as const;
const metadata = { store_id: ACTIVE_STORE_ID, order_id: order.id, environment: 'production' };

function stubLookup(fields: Record<string, unknown> = {}) {
  const body = {
    ...fixture.payment, id: update.paymentId, external_reference: order.id, metadata,
    refunds: [], payer: { email: 'private@example.test' }, ...fields,
  };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json(body)));
}

describe('Mercado Pago payment reconciliation', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.integration.mockResolvedValue(null);
    mocks.latest.mockResolvedValue(null);
    mocks.update.mockResolvedValue(true);
    mocks.readOrder.mockResolvedValue(order);
    mocks.transition.mockResolvedValue(true);
    for (const mock of [mocks.bling, mocks.email, mocks.whatsapp, mocks.marketing]) {
      mock.mockResolvedValue(undefined);
    }
    stubLookup();
  });

  it('confirms the sanitized Checkout Pro payment once across concurrent webhook, return and cron', async () => {
    mocks.transition.mockResolvedValue(false).mockResolvedValueOnce(true);
    mocks.readOrder
      .mockResolvedValueOnce(order).mockResolvedValueOnce(order).mockResolvedValueOnce(order)
      .mockResolvedValue({ ...order, paymentStatus: 'paid' });
    const results = await Promise.all((['webhook', 'return', 'cron'] as const).map(source =>
      processMercadoPagoPaymentUpdate({ ...update, source })
    ));
    for (const result of results) expect(result).toMatchObject({ ok: true, status: 'approved' });
    expect(results.filter(result => result.blingTriggered)).toHaveLength(1);
    expect(mocks.persist).toHaveBeenCalledWith(expect.objectContaining({
      amount: 324.9, status: 'approved', lastError: null,
      metadata: expect.objectContaining({
        financial: expect.objectContaining({
          transaction_amount: 275, shipping_amount: 49.9,
          total_paid_amount: 324.9, net_received_amount: 309.96,
          coupon_amount: 0, transaction_amount_refunded: 0, captured: true,
          fee_details: fixture.payment.fee_details, charges_details: fixture.payment.charges_details,
        }),
      }),
    }));
    expect(JSON.stringify(mocks.persist.mock.calls)).not.toContain('private@example.test');
    for (const effect of [mocks.bling, mocks.email, mocks.whatsapp, mocks.marketing]) {
      expect(effect).toHaveBeenCalledTimes(1);
    }
  });

  it('returns review when the paid transition lost a race with a terminal order', async () => {
    mocks.transition.mockResolvedValue(false);
    mocks.readOrder.mockResolvedValueOnce(order).mockResolvedValue({ ...order, status: 'cancelled' });
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false, errorCode: 'payment_order_state_changed' });
    expect(mocks.bling).not.toHaveBeenCalled();
  });

  it('approves direct Brick with freight in the charged amount and payer interest above the commercial total', async () => {
    stubLookup({
      transaction_amount: 324.9, shipping_amount: undefined, installments: 3,
      metadata: { ...metadata, checkout_mode: 'payment_brick' },
      transaction_details: { total_paid_amount: 335.9, net_received_amount: 300 },
    });
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: true, status: 'approved' });
    const financial = mocks.persist.mock.calls[0][0].metadata.financial;
    expect(JSON.parse(JSON.stringify(financial))).not.toHaveProperty('shipping_amount');
  });

  it('accepts explicitly free shipping without adding any freight', async () => {
    mocks.readOrder.mockResolvedValue({ ...order, shippingTotal: 0, total: 275 });
    stubLookup({ shipping_amount: 0, transaction_details: { total_paid_amount: 275 } });
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: true, status: 'approved' });
    expect(mocks.persist.mock.calls[0][0].metadata.financial.shipping_amount).toBe(0);
  });

  it.each(['pending', 'rejected', 'approved', 'refunded', 'charged_back'])(
    'keeps the accepted payment when a different payment reports %s', async (status) => {
      mocks.latest.mockResolvedValue({ status: 'error', rawStatus: 'approved', externalPaymentId: 'accepted' });
      stubLookup({ status });
      expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({
        ok: false, errorCode: 'payment_prior_approval_requires_review',
      });
      expect(mocks.persist).not.toHaveBeenCalled();
      expect(mocks.update).not.toHaveBeenCalled();
      expect(mocks.transition).not.toHaveBeenCalled();
      expect(mocks.bling).not.toHaveBeenCalled();
    },
  );

  it.each(['pending', 'rejected'])('preserves the prior approval on an older %s observation of the same payment', async status => {
    mocks.latest.mockResolvedValue({ status: 'approved', externalPaymentId: update.paymentId });
    stubLookup({ status });
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false });
    expect(mocks.persist).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it.each([['refunded', 'refunded'], ['charged_back', 'failed']])(
    'allows an authoritative %s for the accepted payment', async (status, expected) => {
      mocks.latest.mockResolvedValue({ status: 'approved', externalPaymentId: update.paymentId });
      stubLookup({ status });
      expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: true });
      expect(mocks.update).toHaveBeenCalledWith(expect.objectContaining({ paymentStatus: expected }));
      expect(mocks.bling).not.toHaveBeenCalled();
    },
  );

  it.each(['test', undefined])('does not overwrite a checkout in %s with a payment from another environment', async checkoutEnvironment => {
    mocks.integration.mockResolvedValue({ status: 'connected', credentialsEncrypted: 'fixture', settings: {} });
    mocks.decrypt.mockReturnValue({ accessToken: 'fixture' });
    const lookupEnvironment = checkoutEnvironment === 'test' ? 'production' : 'test';
    mocks.latest.mockResolvedValue({ status: 'created', metadata: { environment: checkoutEnvironment } });
    stubLookup({ metadata: { ...metadata, environment: lookupEnvironment }, live_mode: lookupEnvironment === 'production' });
    expect(await processMercadoPagoPaymentUpdate({ ...update, environment: lookupEnvironment })).toMatchObject({
      ok: false, errorCode: 'payment_environment_mismatch',
    });
    expect(mocks.persist).not.toHaveBeenCalled();
    expect(mocks.transition).not.toHaveBeenCalled();
    expect(mocks.bling).not.toHaveBeenCalled();
  });

  it('rejects a test return for a checkout created in production even if the remote payment agrees with the return', async () => {
    mocks.integration.mockResolvedValue({ status: 'connected', credentialsEncrypted: 'fixture', settings: {} });
    mocks.decrypt.mockReturnValue({ accessToken: 'fixture' });
    mocks.latest.mockResolvedValue({ status: 'created', metadata: { environment: 'production' } });
    stubLookup({ metadata: { ...metadata, environment: 'test' }, live_mode: false });
    expect(await processMercadoPagoPaymentUpdate({ ...update, environment: 'test', source: 'return' })).toMatchObject({
      ok: false, errorCode: 'payment_environment_mismatch',
    });
    expect(mocks.persist).not.toHaveBeenCalled();
    expect(mocks.transition).not.toHaveBeenCalled();
  });

  it.each([
    [new TypeError('sensitive error body'), 'mercado_pago_lookup_failed:503:network'],
    [new DOMException('sensitive timeout', 'TimeoutError'), 'mercado_pago_lookup_failed:408:timeout'],
  ])('classifies lookup transport failures for retry without exposing provider messages', async (error, errorCode) => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(error));
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false, errorCode });
    expect(mocks.persist).not.toHaveBeenCalled();
  });

  it.each(['payment_prior_approval_requires_review', 'payment_environment_mismatch'])(
    'returns review and suppresses all order effects when the database rejects a stale concurrent write (%s)', async errorCode => {
      mocks.persist.mockRejectedValueOnce(new Error(errorCode));
      expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false, errorCode });
      for (const effect of [mocks.update, mocks.transition, mocks.email, mocks.whatsapp, mocks.bling, mocks.marketing]) {
        expect(effect).not.toHaveBeenCalled();
      }
    },
  );

  it('keeps provider-supplied email and credentials out of operational lookup errors', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      message: 'private@example.test', cause: [{ description: 'sensitive-token' }],
    }, { status: 503 })));
    const result = await processMercadoPagoPaymentUpdate(update);
    expect(result.errorCode).toBe('mercado_pago_lookup_failed:503:http_error');
  });

  it('does not fulfill when a chargeback wins the accepted-payment lock before order approval', async () => {
    mocks.transition.mockResolvedValue(false);
    mocks.readOrder.mockResolvedValueOnce(order).mockResolvedValueOnce({ ...order, paymentStatus: 'failed' });
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false, errorCode: 'payment_order_state_changed' });
    expect(mocks.transition).toHaveBeenCalledWith({ storeId: update.storeId, orderId: order.id, paymentId: update.paymentId });
    for (const effect of [mocks.bling, mocks.email, mocks.whatsapp, mocks.marketing]) {
      expect(effect).not.toHaveBeenCalled();
    }
  });

  it('retains review when the collector differs from the authenticated store account', async () => {
    mocks.integration.mockResolvedValue({ status: 'connected', credentialsEncrypted: 'fixture', settings: {} });
    mocks.decrypt.mockReturnValue({ accessToken: 'fixture', userId: '17' });
    stubLookup({ collector_id: 18 });
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false, errorCode: 'payment_collector_mismatch' });
    expect(mocks.transition).not.toHaveBeenCalled();
  });

  it('does not write a transaction for an unexpected payment id', async () => {
    stubLookup({ id: 'other' });
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false, errorCode: 'payment_id_mismatch' });
    expect(mocks.persist).not.toHaveBeenCalled();
  });

  it('does not use an arbitrary split when the order subtotal is missing', async () => {
    mocks.readOrder.mockResolvedValue({ ...order, subtotal: undefined });
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false, errorCode: 'payment_amount_mismatch' });
    expect(mocks.transition).not.toHaveBeenCalled();
  });

  it.each([
    ['subtotal only', { shipping_amount: undefined }],
    ['wrong provider freight', { shipping_amount: 48 }],
    ['unmatched split with equal sum', { transaction_amount: 274, shipping_amount: 50.9 }],
    ['split on provider-marked direct Brick', { metadata: { ...metadata, checkout_mode: 'payment_brick' } }],
    ['double shipping', { transaction_amount: 324.9 }],
    ['missing transaction amount', { transaction_amount: undefined }],
    ['cent fractions', { transaction_amount: '275.004' }],
    ['nonfinite text', { transaction_amount: 'Infinity' }],
    ['malformed optional shipping', { transaction_amount: 324.9, shipping_amount: 'bad' }],
    ['fee-only net amount', { transaction_amount: 309.96 }],
    ['underpaid buyer total', { transaction_details: { total_paid_amount: 275 } }],
    ['unverified separate shipping total', { transaction_details: {} }],
    ['partial refund detail', { status_detail: 'partially_refunded' }],
    ['refunded amount', { transaction_amount_refunded: 10 }],
    ['refund records', { refunds: [{}] }],
    ['uncaptured payment', { captured: false }],
    ['unresolved coupon', { coupon_amount: 0.01 }],
    ['environment mismatch', { live_mode: false }],
    ['missing currency', { currency_id: undefined }],
    ['wrong currency', { currency_id: 'USD' }],
    ['undercharged Brick', { transaction_amount: 324.89, shipping_amount: 0 }],
    ['missing live mode', { live_mode: null }],
    ['unknown payment status detail', { status_detail: 'other' }],
    ['malformed refund amount', { transaction_amount_refunded: false }],
    ['wrong order', { metadata: { ...metadata, order_id: 'other' } }],
    ['wrong store', { metadata: { ...metadata, store_id: 'other' } }],
    ['wrong metadata environment', { metadata: { ...metadata, environment: 'test' } }],
  ])('keeps %s in review and suppresses fulfillment', async (_label, fields) => {
    stubLookup(fields as Record<string, unknown>);
    expect(await processMercadoPagoPaymentUpdate(update)).toMatchObject({ ok: false, status: 'error' });
    expect(mocks.persist).toHaveBeenCalledWith(expect.objectContaining({ status: 'error', rawStatus: 'approved' }));
    for (const effect of [mocks.transition, mocks.update, mocks.bling, mocks.email, mocks.whatsapp, mocks.marketing]) {
      expect(effect).not.toHaveBeenCalled();
    }
  });
});
