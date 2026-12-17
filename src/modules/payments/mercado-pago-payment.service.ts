import 'server-only';

import {
  MercadoPagoPaymentLookupError,
  getMercadoPagoPayment,
} from '@/modules/integrations/mercado-pago/mercado-pago.connector';
import type {
  MercadoPagoEnvironment,
  MercadoPagoPaymentLookupResult,
} from '@/modules/integrations/mercado-pago/mercado-pago.types';
import { amountInCents } from '@/modules/integrations/mercado-pago/mercado-pago-financials';
import { tryAutoSendOrderToBling } from '@/modules/integrations/bling/orders/bling-order-send.service';
import {
  getStaticActiveStoreContext,
  getStoreByIdFromRepository,
} from '@/modules/stores/store.repository';
import { sendPaymentStatusStoreEmail } from '@/modules/email/store-transactional-email.service';
import { enqueueOrderWhatsAppNotification } from '@/modules/integrations/evolution-whatsapp/evolution-whatsapp.service';
import { dispatchPurchaseMarketingEvent } from '@/modules/marketing/marketing.service';
import {
  getOrderByIdFromRepository,
  markOrderPaymentApprovedIfPendingInRepository,
  updateOrderPaymentStateInRepository,
} from '@/modules/orders/order.repository';
import type {
  OrderListItem,
  OrderStatus,
  PaymentStatus,
} from '@/modules/orders/order.types';
import { getLatestPaymentTransactionByOrderId, upsertPaymentTransaction } from './payment-transaction.repository';
import { isPaymentAwaitingReconciliation, isPaymentEvidenceConflict } from './payment-review';
import type { PaymentTransactionStatus } from './payment-transaction.types';

type PaymentUpdateSource = 'return' | 'webhook' | 'poll' | 'cron';

export type MercadoPagoPaymentProcessingStatus =
  | 'approved'
  | 'pending'
  | 'rejected'
  | 'cancelled'
  | 'refunded'
  | 'error';

export interface MercadoPagoPaymentProcessingResult {
  ok: boolean;
  status: MercadoPagoPaymentProcessingStatus;
  orderId?: string;
  orderNumber?: string;
  paymentId?: string;
  alreadyPaid?: boolean;
  blingTriggered?: boolean;
  errorCode?: string;
}

interface PaymentStateMapping {
  transactionStatus: PaymentTransactionStatus;
  resultStatus: MercadoPagoPaymentProcessingStatus;
  orderPaymentStatus?: PaymentStatus;
  orderStatus?: OrderStatus;
  lastError?: string;
}

export function mapMercadoPagoStatus(status: string | undefined): PaymentStateMapping {
  switch (status) {
    case 'approved':
      return {
        transactionStatus: 'approved',
        resultStatus: 'approved',
        orderPaymentStatus: 'paid',
        orderStatus: 'confirmed',
      };
    case 'pending':
    case 'in_process':
    case 'authorized':
    case 'in_mediation':
      return {
        transactionStatus: 'pending',
        resultStatus: 'pending',
        orderPaymentStatus: 'pending',
      };
    case 'rejected':
      return {
        transactionStatus: 'rejected',
        resultStatus: 'rejected',
        orderPaymentStatus: 'failed',
      };
    case 'cancelled':
    case 'charged_back':
      return {
        transactionStatus: 'cancelled',
        resultStatus: 'cancelled',
        orderPaymentStatus: 'failed',
      };
    case 'refunded':
      return {
        transactionStatus: 'refunded',
        resultStatus: 'refunded',
        orderPaymentStatus: 'refunded',
      };
    default:
      return {
        transactionStatus: 'error',
        resultStatus: 'error',
        lastError: status ? `unsupported_status:${status}` : 'missing_status',
      };
  }
}

function getApprovedAmountError(payment: MercadoPagoPaymentLookupResult, order: OrderListItem) {
  const financial = payment.financial;
  if (order.status === 'cancelled') return 'payment_cancelled_order_review';
  if (financial.invalid) return 'payment_invalid_financial_fields';
  if (financial.captured === false) return 'payment_not_captured';
  if (payment.statusDetail && payment.statusDetail !== 'accredited') return 'payment_approval_detail_review';
  if (financial.transaction_amount_refunded || financial.refund_count) return 'payment_refund_review';
  if (financial.coupon_amount || financial.overpaid_amount) return 'payment_adjustment_review';

  const total = amountInCents(order.total);
  const subtotal = amountInCents(order.subtotal);
  const freight = amountInCents(order.shippingTotal);
  const charged = amountInCents(financial.transaction_amount);
  const paid = amountInCents(financial.total_paid_amount);
  const shipping = amountInCents(financial.shipping_amount);

  if (
    !total || subtotal === undefined || freight === undefined || charged === undefined ||
    amountInCents(order.discountTotal) !== 0 || subtotal + freight !== total
  ) {
    return 'payment_amount_mismatch';
  }

  // The buyer may pay interest in installments. Merchant fees affect the net receipt only.
  if (paid !== undefined && (paid < total || (paid > total && (financial.installments ?? 0) < 2))) {
    return 'payment_amount_mismatch';
  }

  if (shipping === undefined || shipping === 0) {
    return charged === total ? undefined : 'payment_amount_mismatch';
  }

  // Our direct Brick POST always sends the full order total. Only Pro splits items and freight.
  if (
    payment.metadata?.checkout_mode === 'payment_brick' || charged !== subtotal ||
    shipping !== freight || paid === undefined || financial.captured !== true
  ) {
    return 'payment_amount_mismatch';
  }
  return undefined;
}

function getReconciliationError(input: {
  payment: MercadoPagoPaymentLookupResult;
  order: OrderListItem;
  storeId: string;
  environment?: MercadoPagoEnvironment;
  transactionStatus: PaymentTransactionStatus;
}) {
  if (input.payment.collectorMatches === false) return 'payment_collector_mismatch';
  const metadataOrderId = input.payment.metadata?.order_id;
  const metadataStoreId = input.payment.metadata?.store_id;

  if (metadataOrderId !== undefined && metadataOrderId !== input.order.id) {
    return 'payment_metadata_order_mismatch';
  }

  if (metadataStoreId !== undefined && metadataStoreId !== input.storeId) {
    return 'payment_metadata_store_mismatch';
  }

  if (
    input.transactionStatus === 'approved' &&
    input.payment.currencyId !== 'BRL'
  ) {
    return 'payment_currency_mismatch';
  }

  const environment = input.environment ?? input.payment.environment;
  const metadataEnvironment = input.payment.metadata?.environment;
  if (metadataEnvironment !== undefined && metadataEnvironment !== environment) return 'payment_environment_mismatch';
  const expectedLiveMode = environment === 'production';

  if (
    (input.transactionStatus === 'approved' || typeof input.payment.liveMode === 'boolean') &&
    input.payment.liveMode !== expectedLiveMode
  ) {
    return 'payment_environment_mismatch';
  }

  return input.transactionStatus === 'approved' ? getApprovedAmountError(input.payment, input.order) : undefined;
}

function toSafeLookupError(error: unknown) {
  if (error instanceof MercadoPagoPaymentLookupError) {
    return `mercado_pago_lookup_failed:${error.status}:${error.reason}`;
  }

  if (error instanceof Error && error.message === 'mercado_pago_not_configured') {
    return error.message;
  }

  return 'mercado_pago_lookup_failed';
}

export async function processMercadoPagoPaymentUpdate(input: {
  storeId: string;
  paymentId: string;
  environment?: MercadoPagoEnvironment;
  source: PaymentUpdateSource;
}): Promise<MercadoPagoPaymentProcessingResult> {
  let payment;

  try {
    payment = await getMercadoPagoPayment({
      storeId: input.storeId,
      paymentId: input.paymentId,
      environment: input.environment,
    });
  } catch (error) {
    return {
      ok: false,
      status: 'error',
      paymentId: input.paymentId,
      errorCode: toSafeLookupError(error),
    };
  }

  if (payment.id !== input.paymentId.trim()) {
    return { ok: false, status: 'error', paymentId: input.paymentId, errorCode: 'payment_id_mismatch' };
  }
  if (!payment.externalReference) {
    return {
      ok: false,
      status: 'error',
      paymentId: payment.id,
      errorCode: 'payment_external_reference_missing',
    };
  }

  const order = await getOrderByIdFromRepository(
    input.storeId,
    payment.externalReference
  );

  if (!order) {
    return {
      ok: false,
      status: 'error',
      paymentId: payment.id,
      orderId: payment.externalReference,
      errorCode: 'order_not_found',
    };
  }

  const previous = await getLatestPaymentTransactionByOrderId({
    storeId: input.storeId, orderId: order.id, requirePersistence: true,
  });
  // Checkout creation anchors the environment. A test payment can never claim an unanchored order.
  const checkoutEnvironment = previous?.metadata?.environment;
  if ((checkoutEnvironment !== undefined || payment.environment === 'test') && checkoutEnvironment !== payment.environment) {
    return {
      ok: false, status: 'error', paymentId: payment.id, orderId: order.id,
      orderNumber: order.orderNumber, errorCode: 'payment_environment_mismatch',
    };
  }
  const samePayment = previous?.externalPaymentId === payment.id;
  const reversal = payment.status === 'charged_back' || payment.status === 'refunded';
  const priorApproval = isPaymentAwaitingReconciliation(previous) || order.paymentStatus === 'paid';
  const priorReversal = previous?.rawStatus === 'charged_back' || previous?.status === 'refunded' || order.paymentStatus === 'refunded';

  const keepApproval = priorApproval && (!samePayment || (payment.status !== 'approved' && !reversal));
  const keepReversal = priorReversal && (!samePayment || !reversal);
  if (keepApproval || keepReversal) {
    return {
      ok: false, status: 'error', paymentId: payment.id, orderId: order.id,
      orderNumber: order.orderNumber, errorCode: 'payment_prior_approval_requires_review',
    };
  }

  const mapping = mapMercadoPagoStatus(payment.status);
  const reconciliationError = getReconciliationError({
    payment, order, storeId: input.storeId, environment: input.environment,
    transactionStatus: mapping.transactionStatus,
  });
  if (reconciliationError && reversal && (priorApproval || priorReversal)) {
    return {
      ok: false, status: 'error', paymentId: payment.id, orderId: order.id,
      orderNumber: order.orderNumber, errorCode: reconciliationError,
    };
  }
  const status = reconciliationError ? 'error' : mapping.transactionStatus;
  const processedAt = new Date().toISOString();
  try {
    await upsertPaymentTransaction({
      storeId: input.storeId,
      orderId: order.id,
      provider: 'mercado_pago',
      externalPaymentId: payment.id,
      externalReference: order.id,
      status,
      amount: status === 'approved' ? order.total : payment.transactionAmount ?? order.total,
      rawStatus: payment.status,
      rawStatusDetail: payment.statusDetail,
      approvedAt: status === 'approved' ? processedAt : undefined,
      processedAt,
      lastError: reconciliationError ?? mapping.lastError ?? null,
      metadata: {
        source: input.source,
        order_number: order.orderNumber,
        environment: payment.environment,
        currency_id: payment.currencyId,
        live_mode: payment.liveMode,
        payment_method_id: payment.paymentMethodId,
        payment_type_id: payment.paymentTypeId,
        payment_instructions: payment.paymentInstructions,
        financial: payment.financial,
      },
    });
  } catch (error) {
    if (!(error instanceof Error) || !isPaymentEvidenceConflict(error.message)) throw error;
    return {
      ok: false, status: 'error', paymentId: payment.id, orderId: order.id,
      orderNumber: order.orderNumber, errorCode: error.message,
    };
  }

  if (reconciliationError) {
    return {
      ok: false, status: 'error', paymentId: payment.id, orderId: order.id,
      orderNumber: order.orderNumber, errorCode: reconciliationError,
    };
  }

  let transitionedToPaid = false;
  let updatedPaymentState = false;

  if (mapping.transactionStatus === 'approved') {
    transitionedToPaid = await markOrderPaymentApprovedIfPendingInRepository({
      storeId: input.storeId,
      orderId: order.id,
      paymentId: payment.id,
    });
  } else if (mapping.orderPaymentStatus) {
    updatedPaymentState = await updateOrderPaymentStateInRepository({
      storeId: input.storeId,
      orderId: order.id,
      paymentStatus: mapping.orderPaymentStatus,
      chargeback: payment.status === 'charged_back',
      status: mapping.orderStatus,
    });
  }

  const alreadyPaid = mapping.transactionStatus === 'approved' && !transitionedToPaid;
  if (mapping.orderPaymentStatus && !transitionedToPaid && !updatedPaymentState) {
    const current = await getOrderByIdFromRepository(input.storeId, order.id);
    if (!alreadyPaid || current?.paymentStatus !== 'paid') {
      return {
        ok: false, status: 'error', paymentId: payment.id, orderId: order.id,
        orderNumber: order.orderNumber, errorCode: 'payment_order_state_changed',
      };
    }
  }
  let blingTriggered = false;

  if (mapping.transactionStatus === 'approved' && transitionedToPaid) {
    await dispatchPurchaseMarketingEvent({
      storeId: input.storeId,
      order,
    }).catch(() => undefined);

    blingTriggered = true;
    await tryAutoSendOrderToBling({
      storeId: input.storeId,
      orderId: order.id,
    });
  }

  const store =
    (await getStoreByIdFromRepository(input.storeId)) ??
    getStaticActiveStoreContext();

  if (mapping.transactionStatus === 'approved' && transitionedToPaid) {
    await sendPaymentStatusStoreEmail({
      storeId: input.storeId,
      storeName: store.shortName,
      order,
      status: 'approved',
    }).catch(() => undefined);
    await enqueueOrderWhatsAppNotification({ storeId: input.storeId, storeName: store.shortName, order, eventKey: 'payment_approved' }).catch(() => undefined);
  } else if (updatedPaymentState && mapping.orderPaymentStatus === 'pending' && input.source !== 'poll' && input.source !== 'cron') {
    await sendPaymentStatusStoreEmail({
      storeId: input.storeId,
      storeName: store.shortName,
      order,
      status: 'pending',
    }).catch(() => undefined);
    await enqueueOrderWhatsAppNotification({ storeId: input.storeId, storeName: store.shortName, order, eventKey: 'payment_pending', idempotencySuffix: payment.id }).catch(() => undefined);
  } else if (updatedPaymentState && mapping.orderPaymentStatus === 'failed') {
    await sendPaymentStatusStoreEmail({
      storeId: input.storeId,
      storeName: store.shortName,
      order,
      status: 'failed',
    }).catch(() => undefined);
    await enqueueOrderWhatsAppNotification({ storeId: input.storeId, storeName: store.shortName, order, eventKey: 'payment_failed', idempotencySuffix: payment.id }).catch(() => undefined);
  }

  return {
    ok: mapping.transactionStatus !== 'error',
    status: mapping.resultStatus,
    paymentId: payment.id,
    orderId: order.id,
    orderNumber: order.orderNumber,
    alreadyPaid,
    blingTriggered,
    errorCode: mapping.lastError,
  };
}
