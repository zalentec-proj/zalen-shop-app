/** Monetary fields must fit payment_transactions.amount (numeric(12,2)). */
export function amountInCents(value: unknown): number | undefined {
  if (typeof value !== 'number' && typeof value !== 'string') return undefined;
  const match = /^(\d{1,10})(?:\.(\d{1,2}))?$/.exec(String(value));
  if (!match) return undefined;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

interface ProviderFinancialFields {
  transaction_amount?: unknown;
  shipping_amount?: unknown;
  transaction_amount_refunded?: unknown;
  coupon_amount?: unknown;
  captured?: unknown;
  installments?: unknown;
  refunds?: unknown;
  fee_details?: unknown;
  charges_details?: unknown;
}

export interface ProviderTransactionAmounts {
  total_paid_amount?: unknown;
  net_received_amount?: unknown;
  installment_amount?: unknown;
  overpaid_amount?: unknown;
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
}

function code(value: unknown) {
  return typeof value === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(value) ? value : undefined;
}

export function projectPaymentFinancials(payment: ProviderFinancialFields, details?: ProviderTransactionAmounts) {
  let invalid = false;

  function amount(raw: unknown) {
    if (raw == null) return undefined;
    const cents = amountInCents(raw);
    if (cents === undefined) {
      invalid = true;
      return undefined;
    }
    return cents / 100;
  }

  function list(raw: unknown): unknown[] | undefined {
    if (raw == null) return undefined;
    if (Array.isArray(raw)) return raw;
    invalid = true;
    return undefined;
  }

  const captured = payment.captured;
  if (captured != null && typeof captured !== 'boolean') invalid = true;
  const installments = payment.installments;
  if (installments != null && (typeof installments !== 'number' || !Number.isSafeInteger(installments) || installments < 0)) {
    invalid = true;
  }
  const fields = {
    transaction_amount: amount(payment.transaction_amount),
    shipping_amount: amount(payment.shipping_amount),
    transaction_amount_refunded: amount(payment.transaction_amount_refunded),
    coupon_amount: amount(payment.coupon_amount),
    captured: typeof captured === 'boolean' ? captured : undefined,
    installments: typeof installments === 'number' && Number.isSafeInteger(installments) ? installments : undefined,
    refund_count: list(payment.refunds)?.length,
    total_paid_amount: amount(details?.total_paid_amount),
    net_received_amount: amount(details?.net_received_amount),
    installment_amount: amount(details?.installment_amount),
    overpaid_amount: amount(details?.overpaid_amount),
    fee_details: list(payment.fee_details)?.map(entry => {
      const fee = record(entry);
      return { type: code(fee.type), fee_payer: code(fee.fee_payer), amount: amount(fee.amount) };
    }),
    charges_details: list(payment.charges_details)?.map(entry => {
      const charge = record(entry);
      const accounts = record(charge.accounts);
      const amounts = record(charge.amounts);
      return {
        type: code(charge.type), name: code(charge.name),
        accounts: { from: code(accounts.from), to: code(accounts.to) },
        amounts: { original: amount(amounts.original), refunded: amount(amounts.refunded) },
      };
    }),
  };
  return { ...fields, invalid };
}

export type MercadoPagoPaymentFinancials = ReturnType<typeof projectPaymentFinancials>;
