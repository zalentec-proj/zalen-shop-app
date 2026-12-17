# Valores e conciliação de pagamento — 17/12/2026

## Escopo

Usuário perguntou a diferença entre o total no painel e o comprovante do
Mercado Pago, e esclareceu que não tem acesso à conta do lojista. Diagnóstico
somente leitura, sem alteração de pedido/pagamento, cobrança, reembolso,
reconciliação manual, envio ao ERP ou mudança de credenciais.
Não registrar comprador, contato, cartão, IDs da transação ou payload bruto.

## Confirmado

O pedido da Brasil Drones da captura, criado em 17/12, registra no banco:

| Composição | Valor |
| --- | ---: |
| Produtos | R$ 275,00 |
| Frete | R$ 49,90 |
| Desconto | R$ 0,00 |
| Total | R$ 324,90 |

A captura do Mercado Pago mostra R$ 275,00 na chamada principal, status
“Aprovado” e “Total recebido” de R$ 309,96. Esse recebido é maior que o
subtotal de produtos: a imagem não mostra recebimento de somente R$ 275,00.
A diferença aritmética entre total do pedido e recebido é **R$ 14,94**.
É compatível com deduções/taxas, mas o detalhamento não foi confirmado.
Não afirmar taxa percentual nem composição exata desses R$ 14,94.

O registro local de pagamento contém `raw_status=approved`,
`raw_status_detail=accredited`, `amount=275.00`, `status=error` e
`last_error=payment_amount_mismatch`. O pedido segue `payment_status=pending`.
Metadados: Checkout Pro, produção, BRL, live mode, origem `return`.
Não havia `payment_attempts` associado; não tratar este caso como Payment Brick.

## Configuração e causa da pendência

`src/modules/integrations/mercado-pago/mercado-pago.connector.ts:701` monta
o frete separadamente na preferência Checkout Pro, quando há endereço:
`shipments.cost = order.shippingTotal`, com `free_shipping` somente quando
esse valor é zero. Os produtos seguem em `items`. Não foi identificada ali
uma configuração para intencionalmente omitir/cancelar o frete deste pedido.
Isso descreve o código, não prova o payload integral da transação já realizada.

O lookup `getMercadoPagoPayment` projeta `transaction_amount` e não preserva
os detalhes de frete/total pago/líquido/taxas. Em
`src/modules/payments/mercado-pago-payment.service.ts:107`, `amountsMatch`
compara esse valor diretamente a `order.total`; a condição em torno da
linha 286 registra `payment_amount_mismatch` mesmo com status bruto aprovado.
Essa comparação de R$ 275,00 com R$ 324,90 explica a pendência no painel.

Não foi comprovado que o comprador deixou de pagar o frete. Antes de mudar
a regra ou marcar o pedido como pago, conferir o retorno autenticado completo
do provedor: `shipping_amount`, `transaction_details.total_paid_amount`,
`transaction_details.net_received_amount`, `fee_details` e eventuais encargos.
Juros de parcelamento e valor líquido não devem ser usados indiscriminadamente
como total comercial do pedido; manter validações de loja/pedido/moeda/ambiente.

## Limites da consulta e continuidade

Não foi possível obter os campos financeiros completos pela execução local
com ambiente da Vercel: faltaram variáveis necessárias, inclusive após
isolar o arquivo local com valores vazios. O script parou antes de ler
credenciais da integração ou chamar a API do Mercado Pago. Não houve refresh
de token ou exportação de credenciais para arquivo.

A sessão Mercado Pago disponível no navegador não encontrou a transação
na busca específica. Nenhuma ação financeira foi realizada, nenhuma outra
transação foi aberta e a aba temporária foi fechada. Não pedir ao usuário
acesso à conta do lojista; ele esclareceu que não o possui.

Próximo passo técnico: obter os campos completos pelo backend autorizado da
integração, confirmar a composição antes de ajustar a conciliação, testar
Checkout Pro com frete separado e Payment Brick com total único sem enfraquecer
as proteções. Não corrigir silenciosamente status/dados financeiros nesta
investigação; o pedido do usuário foi explicação dos valores.

Fonte oficial consultada para a semântica de total pago/valor líquido:
[Obter pagamento — Mercado Pago](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-api-payments/get-payment/get).
