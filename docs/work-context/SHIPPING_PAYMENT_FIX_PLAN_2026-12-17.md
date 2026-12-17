# Correção de frete e conciliação — 17/12/2026

Objetivo autorizado: corrigir os pontos da auditoria, preservando isolamento
por loja, valores server-side, validação do provedor e idempotência. A correção
não compra etiqueta nem autoriza uma nova cobrança. Base: auditoria de valores
e frete em `PAYMENT_AMOUNT_AUDIT_2026-12-17.md` e produção `f137321`.

## Evidências e decisões

- Consulta no backend de produção: SuperFrete configurada no host de produção,
  token presente e sem prefixo Bearer duplicado, fallback configurado `false`.
- Pedido reproduzido com catálogo atual: item de 0.15 kg com 1200 × 700 × 1600
  cm e outro com 12 × 7 × 16 cm. A SuperFrete retornou HTTP 400 com campos
  `correios.height` e `package_dimensions_sum_or_weight`.
- Controle alterando só as três medidas exageradas por fator 1/100, sem gravar
  dados: HTTP 200, três cotações. Isso comprova a falha atual por dimensões,
  mas não valida uma medida física real para substituir no cadastro.
- Não adivinhar correção física nem dividir medidas automaticamente na sync.
  Conferir a fonte Bling para preparar qualquer reparo de dado com valor antes/depois.
- HTTP 400/401/403/422, erro de dados, origem/credencial/configuração inválida
  não devem virar frete fixo. Contingência para falha transitória só quando
  explicitamente habilitada; preservar métodos nativos quando não há provider externo.
- Pagamento real provou produtos 275 + frete 49.9 = 324.9, líquido 309.96.
  Preservar composição do provedor; não comparar líquido, não somar frete local
  sem evidência, não duplicar frete no Brick ou aceitar subtotal arbitrariamente.
- Aprovação bruta com erro de conciliação deve bloquear nova cobrança pelo
  servidor e mostrar revisão. Conciliação de pedido real pode acionar ERP e
  avisos; publicação/reprocessamento serão uma etapa revisável, separada do teste.

## Trabalho e validação

- [x] Conector Mercado Pago projeta campos financeiros opcionais; serviço
  valida composição e mantém bloqueios de identidade, moeda, ambiente, captura,
  reembolso/cupom não resolvidos. Testar fixture Pro e Brick, ausências,
  subcobrança, frete incompatível, dinheiro inválido e efeitos idempotentes.
- [x] SuperFrete preserva código seguro do erro HTTP, valida resposta sem
  transformar preço ausente em zero, respeita flag de contingência e evita
  reutilizar cotação nativa de contingência incompatível. Testar 400 real,
  timeout/5xx com flag ligada/desligada, dados físicos e cache.
- [x] Ações de retry/Brick/Pro e páginas da conta/retorno bloqueiam nova
  cobrança do pedido aprovado bruto em revisão. Testar requisição direta.
- [x] Recuperação automática considera Checkout Pro com ID conhecido, sem
  depender só de payment_attempts, preserva limite/ambiente/store_id e registra
  source cron. Gate SQL e worker precisam concordar; teste isolado da migration.
- [ ] Conferir origem das medidas no Bling e preparar reparo somente com
  evidência; registrar pendência se o ERP ainda contiver unidade ambígua.
- [x] Revisar branch completa, rodar TypeScript, suíte e cobertura, build e
  scanner de segredos. Atualizar auditoria/handoff, commit/push e preparar
  publicação revisável. Nenhum pagamento ou etiqueta de teste em produção.

## Resultado da validação e pendências

- SKU 877 confirmado pelo usuário e corrigido em produção para 12 × 7 × 16 cm.
  Nova consulta com o cadastro salvo: 200, PAC 23.93, SEDEX 46.85, Jadlog 21.85.
- Bling: GET 401 e refresh 403 FORBIDDEN, indicando empresa vinculada inativa.
  Sem escrita de credencial. Envio automático de vendas desabilitado. Origem
  das unidades no ERP continua pendente de acesso válido; não normalizar em lote.
- 618 testes/92 arquivos, TypeScript, scanner de segredos e diff check verdes.
  Ambas migrations e testes SQL passaram sequencialmente em PGlite isolado.
  Revisão independente final sem novos P1. Build final Next 16.3.8 passou.
- Duas migrations devem preceder a publicação do código. Ainda sem aplicação
  de migration, publicação ou reprocessamento de pedido. O reparo de dimensão
  é a única escrita de dado de produção desta etapa.
- Limite residual documentado: criação simultânea de cobranças com IDs ainda
  desconhecidos não foi serializada globalmente; não houve duplicidade observada.

## Comparação com Nuvemshop

Nuvem Envio usa origem/destino e dimensões/peso do carrinho, estima pacote por
empilhamento e aplica elegibilidade/cubagem dos serviços. Contingência existe,
com custo/prazo configuráveis e opção de desligar; não é validação de pacote
fisicamente incorreto. O comprador paga frete junto aos produtos; etiqueta é
uma contratação separada pelo lojista. Não trocar algoritmo de embalagem da
SuperFrete por uma imitação da Nuvemshop: a API já embala por products[].

Fontes consultadas em 17/12/2026:

- https://developers.superfrete.com/guias/frete
- https://developers.superfrete.com/guias/autenticacao
- https://developers.superfrete.com/guias/erros
- https://developers.superfrete.com/referencia/md/calculateShipping.md
- https://atendimento.nuvemshop.com.br/pt_BR/sobre-o-nuvem-envio/como-funciona-o-calculo-de-frete-no-nuvem-envio
- https://atendimento.nuvemshop.com.br/pt_BR/frete-e-loja-fisica/como-configurar-o-custo-e-prazo-de-entrega-padrao
- https://atendimento.nuvemshop.com.br/pt_BR/informacoes-gerais-2/quem-paga-pelo-custo-do-envio-na-minha-loja-nuvemshop
