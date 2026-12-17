import Link from 'next/link';
import { CheckCircle2, Clock3 } from 'lucide-react';
import { getOrderById } from '@/modules/orders/order.service';
import { MarketingDataLayer } from '@/modules/marketing/MarketingDataLayer';
import { MarketingScripts } from '@/modules/marketing/MarketingScripts';
import { getMarketingRuntimeConfig } from '@/modules/marketing/marketing.service';
import { noindexMetadata } from '@/modules/seo/seo.service';
import { getGuestCheckoutOrderAccess } from '@/modules/payments/guest-checkout-access.service';
import {
  getCurrentStorefrontOrigin,
  resolveCurrentStoreFromHeaders,
} from '@/modules/stores/store-resolution';
import { ClearCartOnApproved } from '../ClearCartOnApproved';
import {
  type MercadoPagoReturnSearchParams,
  processMercadoPagoReturn,
} from '../mercado-pago-return';

interface PageProps {
  searchParams?: MercadoPagoReturnSearchParams;
}

export const metadata = {
  title: 'Retorno do pagamento',
  ...noindexMetadata,
};

export default async function MercadoPagoSuccessPage({
  searchParams,
}: PageProps) {
  const result = searchParams
    ? await processMercadoPagoReturn(searchParams)
    : null;
  const isApproved = result?.ok === true && result.status === 'approved';
  const isPending = result?.ok === true && result.status === 'pending';
  const store = await resolveCurrentStoreFromHeaders();
  const [storefrontOrigin, marketingConfig, order, guestAccess] = await Promise.all([
    getCurrentStorefrontOrigin(store),
    getMarketingRuntimeConfig(store),
    isApproved && result?.orderId
      ? getOrderById(store.id, result.orderId)
      : Promise.resolve(null),
    result?.orderId
      ? getGuestCheckoutOrderAccess({
          storeId: store.id,
          orderId: result.orderId,
        })
      : Promise.resolve(null),
  ]);
  const orderHref = guestAccess
    ? `${storefrontOrigin}/pedido/${guestAccess.order.id}`
    : result?.orderId
      ? `${storefrontOrigin}/conta/entrar?next=${encodeURIComponent(`/conta/pedidos/${result.orderId}`)}`
    : `${storefrontOrigin}/conta/entrar?next=/conta/pedidos`;

  return (
    <>
      <MarketingScripts config={marketingConfig} />
      {isApproved && order ? (
        <MarketingDataLayer
          config={marketingConfig}
          event={{
            event: 'purchase',
            event_id: `purchase:${store.id}:${order.id}`,
            ecommerce: {
              currency: 'BRL',
              value: order.total,
              shipping: order.shippingTotal,
              transaction_id: order.id,
              items: order.items.map((item) => ({
                item_id: item.sku ?? item.variantId,
                item_name: item.name,
                price: item.unitPrice,
                quantity: item.quantity,
              })),
            },
            meta: {
              eventName: 'Purchase',
              contentIds: order.items.map((item) => item.sku ?? item.variantId),
            },
          }}
        />
      ) : (
        <MarketingDataLayer config={marketingConfig} />
      )}
      <main className="min-h-screen bg-brand-bg px-4 py-16 text-white">
      <section className="mx-auto flex max-w-lg flex-col items-center gap-5 rounded-[32px] border border-green-accent/20 bg-white/[0.03] p-8 text-center">
        {isApproved ? (
          <CheckCircle2 className="h-14 w-14 text-green-accent" />
        ) : (
          <Clock3 className="h-14 w-14 text-yellow-300" />
        )}
        <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-green-accent">
          {isApproved ? 'Pagamento confirmado' : isPending ? 'Pagamento em análise' : 'Pagamento em verificação'}
        </p>
        <h1 className="text-2xl font-black">Acompanhe seu pedido</h1>
        <p className="text-sm leading-6 text-brand-muted">
          {isApproved
            ? 'O Mercado Pago confirmou o pagamento e a loja já está preparando o pedido.'
            : isPending
              ? 'O Mercado Pago recebeu o pagamento, mas ainda está concluindo a análise. O pedido permanece salvo.'
              : 'Estamos verificando a confirmação do pagamento. Acompanhe seu pedido e não faça um novo pagamento enquanto a verificação estiver em andamento.'}
        </p>
        {result?.orderNumber ? (
          <p className="rounded-full border border-white/10 px-4 py-2 text-xs font-bold text-white">
            Pedido {result.orderNumber}
          </p>
        ) : null}
        {isApproved ? <ClearCartOnApproved /> : null}
        <div className="mt-2 grid w-full gap-2 sm:grid-cols-2">
          <Link
            href={orderHref}
            className="flex h-12 items-center justify-center rounded-xl bg-blue-primary px-4 text-sm font-bold text-white"
          >
            Acompanhar pedido
          </Link>
          <Link
            href={storefrontOrigin}
            className="flex h-12 items-center justify-center rounded-xl border border-white/10 px-4 text-sm font-bold text-white transition hover:border-white/20"
          >
            Continuar comprando
          </Link>
        </div>
      </section>
      </main>
    </>
  );
}
