'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createOptionalClient } from '@/lib/supabase/server';
import { getCustomerOrderForUser } from '@/modules/customer-account/customer-account.service';
import { isPaymentAwaitingReconciliation, isPaymentBlockedForRetry } from '@/modules/payments/payment-review';
import {
  MercadoPagoPreferenceError,
  createCheckoutPreference,
} from '@/modules/integrations/mercado-pago/mercado-pago.connector';
import {
  getCurrentStorefrontOrigin,
  resolveCurrentStoreFromHeaders,
} from '@/modules/stores/store-resolution';

const retryPaymentSchema = z.object({
  orderId: z.string().trim().uuid(),
});

function redirectToOrder(orderId: string, paymentState: string): never {
  redirect(
    `/conta/pedidos/${orderId}?payment=${encodeURIComponent(paymentState)}`
  );
}

export async function retryCustomerOrderPaymentAction(formData: FormData) {
  const parsed = retryPaymentSchema.safeParse({
    orderId: formData.get('orderId'),
  });

  if (!parsed.success) {
    redirect('/conta/pedidos');
  }

  const orderId = parsed.data.orderId;
  const supabase = await createOptionalClient();

  if (!supabase) {
    redirect(`/conta/entrar?next=/conta/pedidos/${orderId}`);
  }

  const { data } = await supabase.auth.getUser();

  if (!data.user) {
    redirect(`/conta/entrar?next=/conta/pedidos/${orderId}`);
  }

  const store = await resolveCurrentStoreFromHeaders();
  const order = await getCustomerOrderForUser({
    storeId: store.id,
    authUserId: data.user.id,
    email: data.user.email,
    orderId,
  });

  if (!order) {
    redirect('/conta/pedidos?payment=not_found');
  }
  if (order.status === 'cancelled' || order.paymentStatus === 'refunded') {
    redirectToOrder(order.id, 'unavailable');
  }

  const isPaid =
    order.paymentStatus === 'paid' || order.payment?.status === 'approved';
  if (order.paymentStatus !== 'paid' && isPaymentAwaitingReconciliation(order.payment)) {
    redirectToOrder(order.id, 'review');
  }
  if (!isPaymentAwaitingReconciliation(order.payment) && isPaymentBlockedForRetry(order.payment)) {
    redirectToOrder(order.id, 'unavailable');
  }
  const isUnavailable = order.payment?.status === 'refunded';

  if (isPaid) {
    redirectToOrder(order.id, 'already_paid');
  }

  if (isUnavailable) {
    redirectToOrder(order.id, 'unavailable');
  }

  let checkoutUrl: string | undefined;

  try {
    const payment = await createCheckoutPreference({
      order,
      baseUrl: await getCurrentStorefrontOrigin(store),
    });

    checkoutUrl = payment.checkoutUrl;
  } catch (error) {
    if (error instanceof MercadoPagoPreferenceError) {
      redirectToOrder(order.id, 'mercado_pago_error');
    }

    redirectToOrder(order.id, 'retry_error');
  }

  if (!checkoutUrl) {
    redirectToOrder(order.id, 'retry_error');
  }

  redirect(checkoutUrl);
}
