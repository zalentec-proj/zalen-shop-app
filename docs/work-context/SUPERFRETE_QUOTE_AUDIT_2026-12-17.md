# SuperFrete — diagnóstico reproduzido e comparação com Nuvemshop

## Causa reproduzida no backend de produção

O carrinho do pedido auditado contém um produto de 0,15 kg cadastrado com
largura **1200 cm**, altura **700 cm** e comprimento **1600 cm**. O outro
produto tem 12 × 7 × 16 cm, também com 0,15 kg. A Zalen envia essas medidas
em `products[]` sem mudança de escala. A SuperFrete exige centímetros e kg.

Foi executado somente o endpoint de cálculo, sem carrinho de etiqueta,
compra de frete, alteração de pedido, produto ou credenciais:

| Teste | Resposta | Duração |
| --- | --- | ---: |
| Configuração e produtos atuais do pedido | **HTTP 400** | 476 ms |
| Mesmo teste, alterando somente as três medidas exageradas por fator 1/100 | **HTTP 200**, três opções válidas | 1660 ms |

O HTTP 400 apontou os campos **`correios.height`** e
**`package_dimensions_sum_or_weight`**. No controle, a API retornou PAC 23.93,
SEDEX 46.85 e Jadlog 21.85. Esses preços são de uma **simulação atual com
medidas hipotéticas**, não uma nova cotação contratada, nem o preço histórico
que deveria ter sido cobrado, nem prova das medidas físicas corretas.

Comprovado nesse teste: host `api.superfrete.com`, token presente e aceito,
sem prefixo Bearer duplicado, origem ativa e CEPs com oito dígitos. Serviços
configurados `1,2,3,17`. A falha reproduzida não é falta de token ou timeout:
o mesmo token funcionou e ambos os testes concluíram dentro dos 5 s do cliente.

A configuração `ENABLE_MANUAL_SHIPPING_FALLBACK` vale **`false`** no backend
de produção. O código anterior não consultava essa flag no caminho efetivo.
O cliente convertia HTTP 400 em erro genérico e o serviço o substituía pela
tarifa fixa ativa de R$ 49,90. O checkout pré-selecionava a primeira opção.
Essa combinação explica a contingência indevida diante de dados físicos inválidos.

A resposta original das 08:52 não foi persistida, e o snapshot nativo não
contém medidas. O diagnóstico comprova a causa com o catálogo atual do mesmo
pedido; não é recuperação de um log histórico da requisição original.

## Origem das medidas e limite de reparo

Produto afetado: **SKU 877 — Braço Traseiro Direito DJI Mini 2/SE/2SE/4K
Original**. Dados de catálogo não são contatos ou documentos do comprador.
A conversão 12 × 7 × 16 em metros para centímetros produz exatamente os
valores exagerados encontrados. O mapper Bling respeita a unidade informada
pelo ERP, mas a unidade original desse item ainda não foi confirmada.

A consulta GET dos dois produtos ao Bling retornou **HTTP 401**. O teste
posterior com renovação retornou **403 FORBIDDEN**, com indicação de empresa
inativa. Nenhuma credencial foi alterada; o ERP continua sem leitura válida.
Ver `BLING_CONNECTION_AUDIT_2026-12-17.md`.

O usuário confirmou **12 × 7 × 16 cm** em resposta à pergunta sobre a medida
física do SKU 877. Foi aplicado reparo restrito no banco de produção da Zalen:
largura 1200 → 12, altura 700 → 7, comprimento 1600 → 16. O UPDATE exigiu
store_id, SKU, vínculo com o item do pedido e os três valores antigos exatos,
com uma única linha alterada. Peso de 0,15 kg, preço e estoque preservados.
Nenhuma cotação aberta precisou ser expirada (zero elegíveis).

A nova consulta com os dados **já salvos**, mesmos itens e CEPs, retornou
**HTTP 200 em 2347 ms**, com PAC **R$ 23,93**, SEDEX **R$ 46,85** e Jadlog
**R$ 21,85**. São preços da cotação atual, sem contratação, e não reconstituição
do preço histórico. Nenhum valor do pedido ou pagamento foi alterado.

Antes do reparo, 13 de 532 variantes físicas ativas tinham dimensão acima de
500 cm; o SKU 877 era uma delas. As demais 12 precisam de conferência física
e da unidade no ERP. Não foi aplicada divisão automática em lote. A origem
da escala no Bling ainda precisa ser corrigida, se confirmada: uma futura
sincronização poderia sobrescrever o reparo local com o dado incorreto.

## Execução e privacidade

Diagnósticos executados no ambiente protegido de build de produção da Vercel,
com domínios fixos permitidos e saída sanitizada, sem CEP/endereço, comprador,
cartão, credenciais ou payload bruto em log/documentação. Builds com
`--skip-domain`, encerrados intencionalmente após o diagnóstico, sem release.

- [SuperFrete, 15:40 BRT](https://vercel.com/zalentec-8411s-projects/zalen-shop-app/8kxXcStP2NcbKvsRQxDqrTKuRo87).
- [Consulta das medidas Bling, 15:50 BRT](https://vercel.com/zalentec-8411s-projects/zalen-shop-app/58JaMKi3DzQzmAgq9tvG8CFXcaqx).
- [Cotação após o reparo, 16:15 BRT](https://vercel.com/zalentec-8411s-projects/zalen-shop-app/Dfp82B9ce2AaMEpCjjhDGFiy5YcV).

## Como funciona na Nuvemshop

O Nuvem Envio usa CEP de origem/destino e peso/dimensões dos itens. A
documentação descreve estimativa de pacote por empilhamento: base do maior
item, menor dimensão tomada como altura e soma das alturas. A transportadora
aplica cubagem, peso e limites de elegibilidade. As medidas devem representar
o produto preparado para envio, considerando embalagem. A página de produto
simula o item; o carrinho considera todos os itens.

O lojista pode configurar frete personalizado, gratuidade e custos/prazos
adicionais. Também existe custo/prazo de contingência configurável e que pode
ser desligado, usado em instabilidade ou ausência de preço/prazo. Isso não
documenta permissão para ignorar limites físicos ou CEP inelegível.

O comprador paga produtos e frete ao intermediador de pagamento da loja.
A aquisição da etiqueta é uma etapa separada do lojista. Não presumir repasse
automático do frete recebido para uma carteira de postagem.

A Zalen continuará usando a própria SuperFrete para calcular a caixa por
`products[]`; copiar outro algoritmo não corrige medida ou unidade errada.
A política de contingência deve ser explícita e respeitada pelo servidor.

## Fontes oficiais verificadas em 17/12/2026

Os links antigos `superfrete.readme.io` não ficaram acessíveis na revisão.
Documentação oficial atual:

- https://developers.superfrete.com/guias/frete
- https://developers.superfrete.com/guias/autenticacao
- https://developers.superfrete.com/guias/erros
- https://developers.superfrete.com/referencia/md/calculateShipping.md
- https://atendimento.nuvemshop.com.br/pt_BR/sobre-o-nuvem-envio/como-funciona-o-calculo-de-frete-no-nuvem-envio
- https://atendimento.nuvemshop.com.br/pt_BR/frete-e-loja-fisica/como-configurar-o-custo-e-prazo-de-entrega-padrao
- https://atendimento.nuvemshop.com.br/pt_BR/informacoes-gerais-2/quem-paga-pelo-custo-do-envio-na-minha-loja-nuvemshop
