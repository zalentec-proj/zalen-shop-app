# Auditoria de frete, valores e conciliação — 17/12/2026

Atualização após a auditoria: o usuário autorizou corrigir os pontos.
A implementação local e validação estão registradas em
`SHIPPING_PAYMENT_FIX_PLAN_2026-12-17.md`. A causa da cotação SuperFrete foi
reproduzida por teste protegido em produção: ver
`SUPERFRETE_QUOTE_AUDIT_2026-12-17.md`. As seções de achados abaixo descrevem
o comportamento auditado antes da correção; release ainda é etapa separada.
O SKU 877 já foi corrigido em produção após confirmação de medida física,
com nova cotação válida. Bling recusou a renovação por empresa inativa, e o
envio automático de vendas está desabilitado; ver `BLING_CONNECTION_AUDIT_2026-12-17.md`.

## Resultado confirmado pela integração

**O frete de R$ 49,90 foi cobrado. O comprador pagou R$ 324,90.**
O Mercado Pago informa pagamento `approved/accredited`, capturado, em produção,
BRL, uma parcela, sem cupom e sem reembolso na consulta.
O líquido informado pelo provedor é **R$ 309,96**. Não foi consultada conta
bancária nem comprovada transferência/saque do saldo para um banco.

| Componente retornado pelo provedor | Valor |
| --- | ---: |
| Produtos — `transaction_amount` | R$ 275,00 |
| Frete — `shipping_amount` | R$ 49,90 |
| Pago pelo comprador — `transaction_details.total_paid_amount` | **R$ 324,90** |
| Tarifa `mercadopago_fee`, cobrada do recebedor | R$ 8,09 |
| Encargo `financed_advance_fee`, cobrado do recebedor | R$ 6,85 |
| Total das duas tarifas | R$ 14,94 |
| Líquido — `transaction_details.net_received_amount` | **R$ 309,96** |

As duas tarifas foram conferidas em `charges_details`, com origem `collector`.
R$ 324,90 − R$ 8,09 − R$ 6,85 = R$ 309,96.
O rótulo `financed_advance_fee` é o código exato do provedor. Não foi auditado
o contrato de antecipação/prazo do lojista para afirmar por que essa tarifa
está habilitada ou qual tabela comercial ele contratou. Uma parcela não
significa ausência de tarifa do recebedor.

`fee_details` retorna apenas R$ 8,09 neste caso; usá-lo sozinho ocultaria os
R$ 6,85. A tarifa de R$ 8,09 também aparece em `charges_details`: são duas
representações da mesma tarifa, e não devem ser somadas em duplicidade.
O registro de R$ 49,90 de tipo `shipping` é frete pago pelo comprador; não é
uma terceira tarifa a deduzir novamente do líquido.

A preferência real confirma dois itens totalizando R$ 275,00,
`shipments.cost=49.90`, `mode=not_specified`, `free_shipping=false` e
`marketplace_fee=0`. Não há configuração omitindo o frete nessa preferência,
nem cobrança de comissão de marketplace nessa operação.

O pedido comercial do provedor está `paid/closed`. O único pagamento nele
informa `transaction_amount=275`, `shipping_cost=49.9` e
`total_paid_amount=324.9`. Os campos gerais `total_amount` e `paid_amount`
dessa ordem comercial são 275: também não substituem o total com frete.

## Origem do frete e SuperFrete — conferência adicional

O cruzamento do pedido com sua cotação salva e seu método de entrega confirma
que **os R$ 49,90 são frete fixo da loja, não uma cotação da SuperFrete**:

- Método e cotação: `kind=fixed`, serviço `fixed-standard`, nome
  **Entrega Brasil Drones**.
- Preço configurado no método: 49.9; preço no snapshot da cotação: 49.9;
  frete do pedido: 49.9.
- `provider_key` nulo no pedido, na cotação e no método.
- Zero registros de envio e zero registros de etiqueta para esse pedido na Zalen.

Esse preço fixo foi efetivamente cobrado do comprador no pagamento Mercado
Pago. Não foi um cálculo sem cobrança. Também não significa pagamento de
postagem à SuperFrete ou compra automática de etiqueta.

A integração SuperFrete implementada na Zalen é **somente cotação** pelo
`POST /api/v0/calculator`; não inclui carrinho de frete, geração/pagamento de
etiqueta ou impressão. Neste pedido nem o preço selecionado veio dela.
A contratação da postagem permanece uma operação separada no Bling/SuperFrete.
Não foi consultada eventual compra feita fora da Zalen nesses serviços.
Fontes locais: `docs/integrations/superfrete-research.md`,
`src/modules/integrations/superfrete/superfrete.client.ts` e os registros de
`shipping_quotes`, `shipping_methods` e `shipments`, filtrados por loja/pedido.

## Por que o frete fixo apareceu e ficou selecionado

Conferência adicional do mesmo pedido:

- SuperFrete e Entrega Brasil Drones constam como métodos ativos; retirada e
  entrega manual estão desabilitadas. Método fixo tem preço 49.9.
- A cotação selecionada foi criada às **08:52:11 BRT**. O grupo salvo da mesma
  chave de cálculo e instante contém **somente `fixed-standard` por 49.9**,
  sem serviço SuperFrete. Não registrar chave de cache, CEP ou dados do comprador.
- `calculateShippingRates` em `src/modules/shipping/shipment.service.ts:245`
  prefere as opções SuperFrete quando existem. Se a consulta retorna vazio
  ou falha por motivos não classificados como dimensões inválidas, e existe
  opção nativa ativa, devolve a opção fixa como alternativa. O erro é capturado
  sem registrar o motivo no snapshot nem emitir observabilidade nesse caminho.
- `src/app/carrinho/CartClient.tsx:1251` preserva uma seleção ainda válida;
  caso contrário, pré-seleciona a primeira opção com ID de cotação. Como o
  grupo salvo só continha o fixo, ele é elegível para seleção automática.
  O banco não guarda clique versus seleção automática: não atribuir ao
  comprador uma escolha manual comprovada.
- O valor da alternativa é o preço fixo configurado, não o menor preço de uma
  lista SuperFrete e não um preço calculado de transportadora.

O caminho de contingência explica a presença exclusiva do fixo, mas a
**causa histórica da ausência de opções SuperFrete não foi preservada**.
Os campos `fallbackReason`/`errorCode` dessa cotação são nulos e a consulta
de logs Vercel por `superfrete` na janela 08:50–08:55 não trouxe grupos.
Não afirmar timeout, token inválido ou falta de cobertura como fato.

Foi identificado ainda que `isManualShippingFallbackEnabled` lê
`ENABLE_MANUAL_SHIPPING_FALLBACK`, mas não é chamada pelo fluxo de cotação.
Logo essa variável, por si só, não controla a contingência efetiva. O valor
de produção da variável não foi confirmado como booleano legível.

Prevenção adicional: definir política explícita para permitir alternativa
fixa, respeitá-la no servidor, registrar código seguro do motivo da
contingência e exigir confirmação clara quando houver substituição. Não
alterar configuração ou bloquear checkout em produção sem decidir a política.
Os **13 testes existentes** de `shipment.service.test.ts` passaram; incluem
preferência pela SuperFrete e contingência nativa, mas não validam controle
efetivo dessa flag nem uma confirmação explícita do comprador.

## Identidade, método e limites

O usuário solicitou auditoria detalhada pela integração e informou não ter
acesso à conta bancária do lojista. Foram usados o Supabase e as credenciais
OAuth já conectadas à Brasil Drones, sem solicitar acesso bancário.
Pagamento, referência do pedido, metadados de loja/pedido, moeda, ambiente,
recebedor da credencial, pedido comercial e preferência foram cruzados.
As identidades retornaram compatíveis. IDs, comprador, endereço, contato,
cartão, credenciais e payload bruto não são registrados neste relatório.

As variáveis de produção são Sensitive na Vercel, sem leitura local.
A consulta foi executada dentro do ambiente protegido de build de produção,
com script isolado contendo apenas GET aos hosts fixos do projeto e do
Mercado Pago. Não foi chamado o serviço de conciliação da aplicação nem a
renovação de token. Foram consultados `payments`, `merchant_orders`,
`checkout/preferences` e busca de pagamentos por referência exata.

O build diagnóstico usou `--prod --skip-domain` e foi encerrado
**intencionalmente com exit 1** depois da saída sanitizada, impedindo gerar
artefato publicável. Esse erro esperado não é falha nova do site.
Todos os aliases foram relidos e permaneceram no mesmo deployment de produção.
Não houve promoção, alteração de domínio/configuração, mudança de credenciais,
cobrança, reembolso, baixa do pedido, envio ao ERP ou notificação.

Evidência operacional autenticada: builds diagnósticos
[`AzYRPiEL83kHu3jcDjxhGhVxFqDc`](https://vercel.com/zalentec-8411s-projects/zalen-shop-app/AzYRPiEL83kHu3jcDjxhGhVxFqDc)
e [`J9PzupmmrXmX9iTTkbEV4VN61mKc`](https://vercel.com/zalentec-8411s-projects/zalen-shop-app/J9PzupmmrXmX9iTTkbEV4VN61mKc),
às 15:14 e 15:18 BRT, respectivamente. Saída com allowlist financeira;
segundo build acrescentou a busca de duplicidade. Arquivos temporários locais
removidos após a consulta; nenhuma credencial foi gravada neles.

Produção conferida: `f1373218ac3e1d480d8c99f81dce0eb4eaccfaaa`, deployment
`dpl_6jyhZmkJXgS365UPCGXvq634kvfF` de 11/12, READY. O handoff anterior ainda
registrava `37f4aea` como última produção conhecida; esta consulta o atualiza.
Os módulos de pagamentos auditados não diferem entre essas revisões.

Fixture mínima com campos financeiros permitidos:
[`fixtures/mercado-pago-checkout-pro-shipping-2026-12-17.json`](fixtures/mercado-pago-checkout-pro-shipping-2026-12-17.json).
Ela preserva o contrato observado, não é payload bruto nem inclui identidades.

## Por que o pedido ficou pendente

1. A preferência Checkout Pro envia produtos e frete separadamente.
2. O GET real devolveu `transaction_amount=275` e `shipping_amount=49.9`.
3. `getMercadoPagoPayment` preserva somente `transaction_amount`, descartando
   frete, total pago, líquido e encargos.
4. O serviço compara R$ 275,00 com `orders.total=324.90` e grava
   `payment_amount_mismatch`, apesar de `approved/accredited`.
5. O serviço retorna antes de marcar `paid/confirmed` e antes dos efeitos de
   aprovação para Bling, e-mail, WhatsApp e marketing.

O banco mantém subtotal 275, frete 49.9, desconto zero, total 324.9,
pedido `pending` e pagamento local `error`, bruto `approved/accredited`.
A pendência é de conciliação na Zalen, e não prova de falta de pagamento.

O webhook **chegou**: evento inserido em **17/12 às 08:55:19 BRT**, com erro
`payment_amount_mismatch`. O registro de transação mais recente tem origem
`return` e processamento às **08:55:26 BRT**. O upsert retém apenas a última
origem: ela não apaga a evidência de que houve webhook.

A URL real da notificação e as três URLs de retorno usam
`www.brasildroneseparts.com.br`. Esse host já funcionava durante a falha de
DNS de `app`/wildcard. Não atribuir a pendência deste pedido ao DNS.

## Por que não se recuperou automaticamente

- O webhook grava o erro de divergência, mas responde HTTP 200. Essa resposta
  não solicita nova tentativa de entrega por erro transitório. Repetir o
  mesmo evento antes de corrigir o cálculo também repetiria a divergência.
- O cron é ativo, a cada dez minutos, mas seleciona apenas `payment_attempts`
  recentes em `created/pending`, com ID de pagamento conhecido.
- O Checkout Pro cria `checkout_attempts` e `payment_transactions`. Este caso
  tem zero `payment_attempts`; não entra na seleção do job nem no gate SQL.
- Houve 144 execuções SQL do job nas 24 horas anteriores à consulta, sem
  falha SQL. Isso não comprova 144 chamadas HTTP nem 144 conciliações: o gate
  pode encerrar sem request e `pg_net` é assíncrono.
- O job rotula a origem como `webhook`, dificultando distinguir a trilha.
- O polling que consulta o provedor está no fluxo Pix do Brick. O refresh
  da conta apenas relê o banco e não é montado para pagamento local `error`.

## Abrangência e outros riscos encontrados

Nos **16 registros atuais** de `payment_transactions` da Brasil Drones,
há 1 `error/approved/payment_amount_mismatch`, 5 `approved/approved` e
10 `cancelled/cancelled`. São registros atuais por pedido/provedor, não um
histórico completo de todas as tentativas de cobrança.

A busca autenticada por referência exata no Mercado Pago retornou
`paging.total=1`, um resultado, o mesmo pagamento conhecido e aprovado.
A página cobre todos os resultados informados para essa referência.
Não foi encontrada cobrança duplicada nessa referência na consulta. Isso
não é busca por toda a conta bancária nem exclui cobranças com outra referência.

| Prioridade | Achado | Consequência / correção necessária |
| --- | --- | --- |
| P0 | Conciliação ignora frete separado | Aprovação real fica pendente; preservar e validar composição do provedor |
| P0 | Conta e Brick podem oferecer nova tentativa após aprovado bruto com erro local | Risco de segunda cobrança; bloquear nova criação server-side enquanto estiver em revisão |
| P1 | Página `/sucesso` pode exibir confirmação em erro de conciliação | Exibir revisão/pendência real e não incentivar novo pagamento |
| P1 | Cron ignora Pro e exclui erros recuperáveis | Incluir pagamentos conhecidos com seleção limitada, backoff e diagnóstico, por loja/ambiente |
| P1 | Uma linha por pedido/provedor sobrescreve tentativa e origem | Manter vínculo ao pagamento aceito e trilha por tentativa; `last_error` precisa ser limpo explicitamente no sucesso |
| P1 | Eventos de tentativas diferentes podem regredir/reaprovar pedido | Condicionar transições ao pagamento aceito e ao estado permitido; preservar idempotência |
| P1 | `approved/partially_refunded` usa somente status bruto | Não liberar aprovação integral/ERP sem tratar devolução parcial; revisar chargeback e captura |
| P2 | Falhas anteriores à persistência do webhook não aparecem na tabela | Observar rejeições operacionais com códigos seguros, sem corpo/assinatura/tokens |

Não foi demonstrada duplicação de envio ao ERP, de mensagens ou de cobrança.
A auditoria identificou os caminhos de risco; não os executou com dinheiro real.

## Correção proposta e critérios de teste

Não publicar uma soma cega de frete local, aceitar apenas subtotal, usar o
líquido como valor do pedido ou trocar indiscriminadamente pelo total pago
do comprador: juros, cupom e devolução mudam a composição. Manter a igualdade
estrita do Brick, que já envia `transaction_amount=order.total`.

1. **Conector e conciliação** — em `mercado-pago.types.ts`,
   `mercado-pago.connector.ts` e `mercado-pago-payment.service.ts`, preservar
   os campos financeiros opcionais, ausência versus zero e centavos válidos.
   Validar a composição comercial comprovada no mesmo pagamento, junto a
   identidade/loja/moeda/ambiente; não duplicar frete de um total já inclusivo.
   Pagamento sem prova suficiente deve permanecer em revisão.
2. **Proteção contra recobrança e UX** — ações de carrinho e retry da conta
   devem rejeitar nova cobrança quando houver aprovação bruta não conciliada.
   `/sucesso` e painel devem mostrar o estado de revisão e a causa operacional.
3. **Recuperação e histórico** — revisar seleção SQL/repositório/rota do job
   para Pro com ID conhecido, registrar origem `cron`, distinguir falha
   transitória de revisão financeira e limitar retries. Não mascarar uma
   divergência permanente com retentativas infinitas.
4. **Reprocessar o caso auditado depois da correção testada e autorização** —
   nova leitura do provedor, confirmação de ausência de estorno/duplicidade,
   transição idempotente pelo serviço e conferência dos efeitos de ERP/avisos.
   Não executar UPDATE SQL direto para forçar `paid`.

Testes de aceitação para a correção:

- Fixture real sanitizada: 275 + frete 49.9 = 324.9, líquido 309.96,
  aprovado/capturado, uma única confirmação e um único envio por efeito.
- Brick: total 324.9 enviado de uma vez continua validado estritamente;
  Pro com frete grátis e total já inclusivo não soma o frete duas vezes.
- Frete ausente/errado, valor insuficiente, moeda/ambiente/loja/pedido/conta
  incompatíveis e dinheiro inválido continuam bloqueados.
- Juros do comprador, tarifas do recebedor, cupom e devolução parcial/total
  não se confundem com valor comercial; captura incompleta não libera ERP.
- Aprovação bruta com revisão bloqueia retry autenticado, carrinho/Brick e
  novas preferências, inclusive por requisição direta, não apenas pelo botão.
- Retorno + webhook + cron concorrentes e eventos atrasados de outra tentativa
  não geram nova aprovação, regressão nem duplicação de efeitos.
- Checkout Pro com ID conhecido sem `payment_attempts` entra na recuperação
  apropriada; falha transitória tem retry limitado e observável.

Os 15 testes existentes dos arquivos de conector e conciliação passaram.
Isso **não valida a correção**, que não foi implementada nesta auditoria:
a suíte atual não cobre a composição real de frete separado nem os riscos
acima. Não foi feita venda de teste em produção.
Consistência da fixture validada em centavos, scanner de segredos e
`git diff --check` aprovados. Sem mudança de código da aplicação: build da
aplicação e suíte completa não foram repetidos nesta frente documental.

## Fontes oficiais consultadas

- [Obter pagamento](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-pro-preferences/get-payment/get).
- [Frete no Checkout Pro](https://www.mercadopago.com.br/developers/pt/docs/checkout-pro-preferences/additional-settings/shipping-cost).
- [Obter pedido comercial](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-pro-preferences/merchant-orders/get-merchant-order/get).
- [Obter preferência](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-pro-preferences/get-preference/get).
- [Buscar pagamentos](https://www.mercadopago.com.br/developers/pt/reference/online-payments/checkout-pro-preferences/search-payments/get).
- [Tipos financeiros do SDK oficial](https://github.com/mercadopago/sdk-nodejs/blob/master/src/clients/payment/commonTypes.ts).

As conclusões monetárias vêm das leituras autenticadas do mesmo pagamento,
não de uma interpretação isolada da captura ou de valores genéricos dos exemplos.
