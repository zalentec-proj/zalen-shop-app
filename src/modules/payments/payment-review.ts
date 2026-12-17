import type { PaymentTransaction } from './payment-transaction.types';

export function isPaymentAwaitingReconciliation(
  transaction?: Pick<PaymentTransaction, 'status' | 'rawStatus'> | null
) {
  return transaction?.rawStatus === 'approved' || transaction?.status === 'approved';
}

export function isPaymentBlockedForRetry(
  transaction?: Pick<PaymentTransaction, 'status' | 'rawStatus'> | null
) {
  return isPaymentAwaitingReconciliation(transaction) || transaction?.status === 'refunded' ||
    transaction?.rawStatus === 'refunded' || transaction?.rawStatus === 'charged_back';
}

export function isPaymentEvidenceConflict(message: string) {
  return message === 'payment_prior_approval_requires_review' || message === 'payment_environment_mismatch';
}
