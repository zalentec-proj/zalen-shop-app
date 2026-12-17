# Estado atual — Zalen Shop

Este arquivo é o handoff versionado do projeto. Ele deve permitir que o trabalho
continue em outra máquina sem depender da memória de uma conversa. Não registrar
tokens, senhas, chaves, payloads sensíveis ou qualquer outro segredo aqui.

## Brasil Drones operando pelo admin com o Bling pausado (17/12/2026)

- O lojista deixou de usar o Bling e quer manter o catálogo pelo admin.
  Verificado em produção que os **685 produtos da loja vieram do Bling**
  (532 publicados, 115 rascunhos e 38 ocultos).
- Às 17:05 BRT, a integração Bling de produção da Brasil Drones passou de
  `connected` para `disconnected`. O UPDATE exigiu loja ativa, provedor,
  ambiente, estado anterior, versão da linha e ausência de jobs pendentes
  ou em execução. Alterou uma linha e conservou configuração e credencial
  criptografada para eventual reconexão. A loja e o catálogo foram preservados.
- Leitura após a alteração confirmou status `disconnected`, envio de pedidos
  desativado e zero jobs Bling pendentes ou em execução. A loja deixou de ser
  selecionada para sincronização automática e para a fila de webhooks no
  processamento agendado. O recebimento de webhooks assinados no endpoint
  permanece disponível; revisar a fila caso a loja volte a usar o Bling.
- **Produtos → Editar** já altera estoque da primeira variante e publicação
  dos importados. **Produtos → Novo produto** cadastra itens nativos com nome,
  descrição, preço, SKU, estoque, imagem, categoria e medidas. O editor completo
  continua restrito a produto nativo de uma variante, inclusive no banco.
- **Pedidos** registra separação e rastreio após confirmação. O checkout
  valida a quantidade e o lojista controla o saldo após a venda. O painel
  não emite NF-e. Mercado Pago confirmado conectado e método SuperFrete ativo.
- Verificação: contagem pós-pausa preservada (685 produtos, 532 publicados),
  vitrine HTTP 200 e painel anônimo redirecionando ao login. 44 testes locais
  de cadastro, saldo no checkout, envio ERP e detalhes do pedido passaram.
- Próximo passo do modo manual, se for necessário editar o cadastro completo
  dos importados: habilitar edição sob controle local preservando IDs, SKUs,
  URLs e variantes. A publicação e conciliação auditadas abaixo permanecem
  em sua frente própria. Ver `BLING_CONNECTION_AUDIT_2026-12-17.md` e
  `docs/zalen-shop/MANUAL_CATALOG.md`.

## Correções de frete e pagamento — prontas para liberação (17/12/2026)

- Objetivo autorizado: corrigir a auditoria de frete/pagamento e comparar com
  Nuvemshop. Branch `codex/fix-shipping-payment-reconciliation`, integrada com
  produção `f137321` no merge `f6e8e11`; cache/cron de dezembro preservados.
- **Reparo de dado já aplicado em produção**: usuário confirmou 12 × 7 × 16 cm
  para SKU 877. UPDATE com store_id/SKU/item do pedido e valores antigos exatos
  alterou uma linha de 1200 × 700 × 1600 para 12 × 7 × 16; peso 0,15 kg,
  preço/estoque preservados. Zero cotações abertas para expirar. Readback correto.
- **SuperFrete comprovada**: dados antigos retornaram 400 (`correios.height`,
  `package_dimensions_sum_or_weight`); token válido, fallback configurado false.
  Após o reparo salvo, mesma cotação retornou 200 em 2347 ms: PAC 23.93,
  SEDEX 46.85, Jadlog 21.85. Só cálculo, sem etiqueta. Resposta original das
  08:52 não foi salva; não afirmar que esses eram os preços históricos.
- **Bling não saudável no momento do diagnóstico**: GET 401, refresh OAuth
  403 FORBIDDEN com indicação de empresa inativa. Sem credenciais alteradas.
  A causa administrativa da inatividade e a unidade original não foram
  consultadas. `orderSend.enabled` ausente = false: vendas automáticas ao ERP
  desabilitadas. A integração foi pausada depois, conforme seção acima.
- Antes do reparo eram 13 de 532 variantes físicas ativas >500 cm; restam 12
  para conferir, sem divisão em lote. Sync futura pode sobrescrever o SKU 877
  se a fonte ainda estiver errada. Sem alterar unidades no ERP indisponível.
- **Código concluído, ainda não publicado**: composição financeira real Pro,
  validação estrita Brick; evidência aprovada/refund/chargeback preservada;
  bloqueio server-side de nova cobrança em revisão; telas sem falso sucesso
  ou remount do Brick após submissão. Cron inclui Pro com ID conhecido,
  recuperação por alvo/ambiente, cooldown e erros permitidos, limite 24h/100.
  SuperFrete valida HTTP/dados/preço/moeda, respeita fallback explícito apenas
  em falha transitória e cacheia levando política/dimensões em conta.
- Duas migrations locais **não aplicadas**:
  `20261217184743_gate_mercado_pago_reconciliation.sql` (RPC de seleção/gate)
  e `20261217190332_preserve_mercado_pago_payment_evidence.sql` (trigger de
  evidência + RPC de baixa atômica bloqueando a transação e conferindo valor).
  Aplicar ambas antes de publicar o código que usa as RPCs. ACL service_role,
  SECURITY INVOKER; não relaxar RLS.
- Revisão independente final sem novos P1. Testes: **618/618, 92 arquivos**;
  TypeScript, scanner e diff check verdes. Cobertura configurada dos quatro
  módulos críticos: 99,37% statements, 89,17% branches (não toda a aplicação).
  PGlite: bootstrap, ambas migrations e ambas suítes SQL em sequência verdes;
  cron stub não valida despacho HTTP real. Build final Next 16.3.8 passou.
- Limite conhecido: duas cobranças simultâneas com IDs ainda desconhecidos não
  têm serialização global. Nenhuma duplicidade observada no pedido auditado;
  não anunciar garantia geral contra todo duplo pagamento ou exactly-once.
- Pedido auditado segue pending/pending, total 324.9; transação error com
  raw_status approved e payment_amount_mismatch. **Sem baixa manual**, nova
  cobrança, etiqueta, mensagem, reembolso ou alteração de credenciais. Migrações,
  código novo e reprocessamento real ainda não liberados. Domínios continuam
  apontados a `dpl_6jyhZmkJXgS365UPCGXvq634kvfF` / `f137321`.
- Diagnósticos em builds protegidos, encerrados sem release. Não exportadas
  variáveis Sensitive; saídas sanitizadas. Scripts diagnósticos temporários removidos após a conferência final; relatórios sanitizados preservados.
- Relatórios: `SHIPPING_PAYMENT_FIX_PLAN_2026-12-17.md`,
  `SUPERFRETE_QUOTE_AUDIT_2026-12-17.md`, `BLING_CONNECTION_AUDIT_2026-12-17.md`
  e `PAYMENT_AMOUNT_AUDIT_2026-12-17.md` nesta pasta.
- Próximo passo exato: liberar o conjunto de banco/aplicação desta revisão
  versionada em `codex/fix-shipping-payment-reconciliation`. Liberar ambas migrations e código juntos após revisão da publicação;
  consultar o estado atual do pagamento antes de reprocessar. Reprocessamento
  pode acionar e-mail/marketing/WhatsApp e envio ERP se habilitado: informar
  o efeito concreto e evitar repetir envio/aviso. O cliente optou por operar
  sem Bling por enquanto.

## Auditoria financeira concluída pela integração (17/12/2026)

- Objetivo: auditoria detalhada de frete cobrado, pendência e prevenção de
  recorrência. Usuário não tem acesso bancário do lojista; não pedir esse acesso.
- **Comprovado no Mercado Pago**: produtos 275 + frete 49.9, total pago 324.9,
  líquido 309.96. `charges_details`: 8.09 `mercadopago_fee` + 6.85
  `financed_advance_fee`, ambos do recebedor. Diferença 14.94 explicada.
  Não foi auditado o contrato comercial de antecipação, nem saque bancário.
- Pagamento `approved/accredited`, capturado, BRL, produção, uma parcela,
  sem cupom/estorno. Identidades da loja/pedido/recebedor/preferência e ordem
  comercial compatíveis. Preferência: frete 49.9, não grátis, dois itens,
  comissão de marketplace zero. Consulta por referência: **um único pagamento**
  conhecido e aprovado, página completa; não foi encontrada duplicidade nessa
  referência. Fixture sanitizada em `docs/work-context/fixtures/`.
- Causa: lookup descarta `shipping_amount` e compara apenas 275 com
  `orders.total=324.9`. Persiste `payment_amount_mismatch`, sem `paid/confirmed`
  e sem efeitos de aprovação ERP/marketing/e-mail/WhatsApp. Estado ainda pendente.
- Origem do frete conferida no follow-up: **frete fixo da loja**, método e
  cotação `fixed/fixed-standard`, nome Entrega Brasil Drones, preço configurado
  e cotado 49.9, provider nulo. Não foi cotação SuperFrete. Zero registros de
  envio/etiqueta para esse pedido. O valor foi cobrado via Mercado Pago, sem
  compra automática de postagem. Integração SuperFrete da Zalen é quote-only;
  não foi consultada eventual compra operacional fora da plataforma.
- Seleção do frete: cotação de 08:52:11 BRT guarda só o fixo. SuperFrete e
  fixo ativos; pickup/manual desabilitados. Backend usa fixo se SuperFrete
  falha/retorna vazio, e frontend pré-seleciona a primeira cotação válida.
  Não há prova de clique manual do comprador; a contingência explica o fluxo.
  Motivo específico da ausência de serviços SuperFrete não foi persistido;
  snapshot sem fallbackReason/errorCode, logs da janela sem grupos. Não
  inventar timeout/token/cobertura. Helper da flag de fallback existe mas não
  é usado pelo fluxo. Política explícita, observabilidade e confirmação da
  substituição entram nas correções propostas, ainda não implementadas.
  13 testes existentes de shipping service passaram nesta conferência.
- **Webhook chegou às 08:55:19 BRT**, gravado como erro de valor; retorno
  também processou às 08:55:26. Notificação/retornos da preferência apontam
  `www.brasildroneseparts.com.br`, já funcional. Não culpar o DNS por este caso.
- Recuperação: cron */10 seleciona só `payment_attempts` recentes pendentes;
  Pro usa `checkout_attempts/payment_transactions` e este tem zero
  `payment_attempts`. 144 execuções SQL/24h sem erro não provam requests HTTP
  nem conciliação. Divergência por webhook responde 200. Job registra origem
  incorreta `webhook`. Entre 16 transações atuais: 1 mismatch, 5 approved,
  10 cancelled; não é ledger de todas as tentativas históricas.
- Riscos: novas tentativas podem ser oferecidas mesmo com aprovação bruta
  não conciliada; selo de sucesso pode enganar; histórico por pedido sobrescreve
  tentativa/origem, pode manter `last_error`; parcial/refund e eventos de outras
  tentativas exigem transições seguras. Não afirmar duplicidade observada.
- Método: GETs somente, dentro do build protegido de produção Vercel; variáveis
  Sensitive não foram extraídas para local. Sem refresh de token. Dois builds
  diagnósticos com `--skip-domain`, encerrados intencionalmente com exit 1 após
  relatório sanitizado, sem artefato publicável. Aliases preservados.
  Esses builds ERROR esperados não representam quebra nova do site.
- Produção atual conferida: `f1373218ac3e1d480d8c99f81dce0eb4eaccfaaa`,
  `dpl_6jyhZmkJXgS365UPCGXvq634kvfF`, READY, de 11/12. Este dado substitui a
  última referência de produção conhecida de outubro nos snapshots abaixo.
  Diff dos módulos de pagamentos entre `37f4aea` e `f137321` vazio.
- Nenhuma mudança em dado financeiro, pedido, ERP, mensagens, saldo, credencial,
  conta ou domínio nesta auditoria. Nenhuma correção funcional publicada.
  Somente relatório, fixture sem identidades e pesquisa técnica versionados.
- Validação: 15 testes existentes do conector/conciliação passaram; não cobrem
  o cenário de frete separado. Fixture financeira conferida em centavos.
  Alertas críticos Supabase: zero, checks security/performance/health completos.
- Relatório com evidências, sequência de correção e critérios de teste:
  `docs/work-context/PAYMENT_AMOUNT_AUDIT_2026-12-17.md`.
- Próximo passo exato: preparar correção a partir de `f137321` preservando cache
  e cron de dezembro: projetar composição financeira completa no lookup,
  validar Pro sem relaxar Brick; bloquear nova cobrança na revisão; corrigir
  recuperação Pro e transições por tentativa. Executar os testes de aceitação
  do relatório. Publicar e reprocessar só no escopo autorizado, pois a
  reconciliação real pode acionar ERP e notificações. Não forçar paid por SQL.

## Acesso restaurado — DNS (17/12/2026)

- Objetivo: verificar o site fora do ar e, após aprovação, restaurar o acesso
  do cliente ao painel da Brasil Drones. O diagnóstico confirmou NXDOMAIN para
  `app.zalenshop.com.br`, `brasil-drones.zalenshop.com.br` e
  `editora-rochedo.zalenshop.com.br`; a falha ocorria antes da aplicação.
- Zona usa `aurora.dns-parking.com` / `nebula.dns-parking.com`. Vercel antes
  sinalizava DNS incorreto; agora `app` e `brasil-drones` estão sem esse alerta.
  Depois de abrir a conta correta no Chrome, o histórico confirmou redefinição
  da zona em **14/12**, snapshot `204622751`, removendo os apontamentos.
  Não atribuir a uma pessoa específica: o painel informa somente a conta.
- `https://brasildroneseparts.com.br` redireciona ao `www`, que retornou HTTP
  200 e HTML da vitrine com produtos. Não testados checkout/pagamentos.
- Supabase `zalen.shop` / `xtwobxfepsdfjrtducqb` está `ACTIVE_HEALTHY` e o
  health sem API key respondeu 401, não o 402 generalizado de novembro.
  Não tratar o antigo excesso de egress como causa confirmada de hoje.
- Acesso: connector Hostinger recebeu 403 `DNS:4002`, mas o usuário abriu a
  sessão correta no navegador e a leitura da zona funcionou. Captura do usuário
  confirmou cliente tentando acessar `app.zalenshop.com.br/login`.
- **Publicados após autorização explícita**: CNAME `app` →
  `f5b70cdd052111de.vercel-dns-017.com`, A `brasil-drones` → `76.76.21.21`
  e A `*` → `76.76.21.21`, TTL 300. Existiam antes da redefinição. Criados
  individualmente e relidos após reload; cinco registros na zona. Não repetir.
- A aprovação resolveu o primeiro bloqueio da revisão. O formulário agrupado
  tinha contagem visual inconsistente e não foi submetido; recarregar/usar um
  registro por vez eliminou a ambiguidade. Nenhum bloqueio de publicação resta.
- Validação: DNS público dos três hosts correto; Vercel `misconfigured=false`
  para app/Brasil; login anônimo HTTPS 200; admin anônimo HTTPS 307 para o login
  central com destino da Brasil preservado. Sessão global já aberta carregou
  o painel real (685 produtos/16 pedidos/12 clientes), sem ação comercial.
  Editora Rochedo pública também retornou HTTPS 200 pelo wildcard restaurado.
- Conta do cliente da captura: Auth com e-mail confirmado, sem bloqueio e
  vínculo `store_admin` da Brasil Drones ativa, somente leitura. Não foi testada
  sua senha nem criada sessão em nome dele. Ele pode repetir o login atual.
- Próximo passo: cliente confirmar entrada com suas credenciais; caso haja
  mensagem de erro, investigar esse sintoma. Não pedir/alterar senha sem escopo
  próprio. Evidência `/private/tmp/brasil-drones-painel-restaurado-2026-12-17.jpg`.
  Abas Hostinger e painel marcadas como resultado; não encerrar a sessão global.
- O reset também removeu DKIM, SPF/MX `send` e DMARC; correção de e-mail ainda
  não executada. `@`, `www` e os nameservers foram preservados.
- Relatório: `docs/work-context/SITE_AVAILABILITY_2026-12-17.md`.
- Remoto conferido: `origin/refactor/migrate-to-next` avançou para `f137321`
  (cache/cron de 11/12); handoff dessa revisão ainda descreve promoção e
  migration pendentes. Não publicar nem reaplicar por inferência. Esta branch
  de diagnóstico permanece `codex/platform-store-customization`.
- Alteração cloud limitada aos três registros DNS aprovados. Sem deploy,
  migration, dado, job, papel ou credencial alterados. Código local sem mudança;
  somente relatório/handoff versionados. Valores de consumo abaixo são históricos.

## Cache da vitrine e cron do WhatsApp (11/12/2026)

- A branch `codex/storefront-cache-whatsapp-cron` contém a implementação validada a partir de `37f4aea`. Esta rodada usou um sandbox com dados fictícios.
- A home e o detalhe público reaproveitam dados por loja. Metadata e página compartilham a leitura do produto na mesma renderização. Admin e Bling expiram a tag da loja após mudanças de catálogo. Leituras do checkout continuam passando pelo serviço de preço e estoque.
- A migration `20261211202000_gate_whatsapp_delivery_cron.sql` preserva o job e o intervalo de cinco minutos. O POST só é necessário para entregas devidas ou travas antigas em processamento.
- TypeScript, 485 testes com cobertura, build do Next.js e scanner de segredos passaram. Em PostgreSQL isolado, fila vazia gerou zero despachos, fila elegível gerou um despacho e trava vencida acordou o worker.
- O servidor compilado isolou dois domínios com o mesmo slug e manteve a URL canônica de cada loja. No Chromium, produto, carrinho e checkout de convidado funcionaram em viewport móvel. Nenhum pagamento real foi feito.
- Na amostra simulada, as consultas saíram de 12 para 6 na home e de 11 para 6 no produto entre cache frio e quente. O ganho de CPU faturada precisa ser medido em produção após a liberação.
- O lockfile ganhou as duas entradas opcionais exigidas pelo npm no Linux. O `npm ci` concluiu com o ajuste.
- A etapa de produção é promover a revisão e aplicar a migration em `zalen.shop`. Após a liberação, comparar sete dias de CPU por mil requisições e POSTs do cron, com acompanhamento de retries e atraso de entrega.

Nota de continuidade: a publicação de f137321 foi confirmada em 17/12; o
registro acima descreve o estado validado naquela sessão de 11/12.

## Snapshot de 09/11/2026 (histórico)

- Atualizado em: 2026-11-09.
- Frente atual concluída: diagnóstico somente leitura de egress e logs do
  Supabase. Organização restrita por **Egress Exceeded**, API/imagens HTTP 402.
  Projeto `zalen.shop` / `xtwobxfepsdfjrtducqb`: 5,712 GB egress e 2,064 GB logs
  no ciclo 18/10–18/11; organização 5,978/5 GB e 2,28/1 GB, respectivamente.
  Sem mudança de produção, plano, dados ou agendamentos. Relatório:
  `docs/work-context/SUPABASE_USAGE_AUDIT_2026-11-09.md`.
- Próxima frente técnica proposta: reduzir consultas/payload do catálogo,
  cache público e invalidação por loja, memoização de contexto; tratar falhas
  repetidas do Bling e allowlist do cron diário. Ainda não implementada.
  Egress no pico de 29/10 foi 98,8% PostgREST; em 07/11 houve 37.633 eventos
  de gateway e 463 leituras de produtos ativos sem ID/slug/limit explícito.
- Último incremento funcional concluído (19/10): cadastro e edição manual de
  produtos pelo painel da loja,
  solicitado para os livros reais da Editora Rochedo. **Produtos → Novo produto**
  publicado e conferido na sessão real do dono global naquela data.
- Último código de produção registrado (19/10):
  `37f4aeaeba1815bed0fea941a996fac53c0048d1`, deployment
  `dpl_CVNPGBZQBrzGcvGMcbGthMVRUQu1`, então READY nos aliases oficiais.
  Fonte: branch `refactor/migrate-to-next`, avançada por fast-forward.
  Trabalho/handoff: `codex/platform-store-customization`; ambos enviados.
- Migration local `20261019184654_manual_catalog_management.sql` aplicada em
  `zalen.shop` / `xtwobxfepsdfjrtducqb`, histórico remoto `20261019194936`, nome
  `manual_catalog_management`. RPC e ledger conferidos, sem produto real criado.
  Migrations anteriores de provisioning/índice continuam aplicadas; não repetir.
- Editora Rochedo: `17e1e202-00f9-4a83-9843-d6c36a440cfb`, slug
  `editora-rochedo`, agora `active`, apresentação Editorial revisão 3 publicada
  em `2026-10-19T18:41:19Z`. Essa publicação aconteceu antes das mutações desta
  frente; foi observada e preservada. As seções anteriores que dizem `planned`
  registram o histórico da preparação. Zero produtos/categorias/integrações.
- Responsável `rochedoacademy@gmail.com`: vínculo existente `store_owner`
  somente da Rochedo. Dono global `zalentec@gmail.com` preservado. Nenhuma conta,
  senha, sessão, papel ou integração foi criada/alterada nesta tarefa.
- Brasil Drones: ativa, 685 produtos e 65 categorias, sem cópia ou alteração
  comercial. LB London continua case futuro e não foi cadastrada.
- Validações do incremento em 19/10: TypeScript, 481 testes em 83 arquivos, thresholds de cobertura
  dos quatro módulos críticos, build Next.js 16.3.8, SQL em PostgreSQL 17
  descartável, scanner de segredos e diff check aprovados. Cadastro/edição
  exercitados pela UI local, sem credenciais ou dados cloud.
- Conferência de produção em 19/10: dono abriu painel da Rochedo → Produtos → Novo produto, contexto
  correto e default Rascunho. Sem sessão → 307 login, private/no-store. Vitrines
  Rochedo/Brasil e categoria Baterias → 200. Logs error/fatal do deployment
  consultados sem grupos. Não foi feito teste de venda nem criado livro falso.
- Cadastro de livros continua disponível após restabelecer o serviço: preencher
  os livros reais pelo formulário
  `https://editora-rochedo.zalenshop.com.br/admin/produtos/novo`. Nome, preço e
  estoque obrigatórios; demais campos opcionais. Produtos nascem em rascunho.
  Capa é URL HTTPS; upload de arquivo e entrega automática de e-book não fazem
  parte deste incremento. Contatos, frete e pagamento ainda têm configuração própria.
- Bloqueio atual: franquia de egress da organização excedida. Dashboard indica
  upgrade ou reinício do ciclo em 18/11 para liberar atendimento; nenhuma
  alteração de cobrança autorizada/realizada nesta frente. A otimização ainda
  precisa ser implementada para evitar recorrência. Nenhuma lista de livros foi
  fornecida; o usuário escolheu cadastrar pelo painel. Não inventar catálogo
  com as capas ilustrativas da referência.
- Contrato: `docs/zalen-shop/MANUAL_CATALOG.md`; case e assets em
  `docs/cases/editora-rochedo.md` e `editora-rochedo-assets.md`.
- Guia de continuidade: `docs/work-context/IDE_HANDOFF.md`.

## Auditoria de consumo Supabase (09/11/2026)

- Objetivo solicitado: verificar por que `zalen.shop` excede egress e Log
  Ingestion. Confirmados conta/projeto corretos; a aba ambiente apontava outro
  projeto. Leitura de dashboard, logs históricos, advisors e agregações SQL.
- Concluído: diagnóstico documentado no relatório acima. API PostgREST
  predominante no pico, catálogo inteiro com relações recarregado em home/
  categoria/modelos; consultas repetidas de loja/domínio e metadata.
  Em 07/11, gateway somou 144,4 MB de atributos JSON; isso não é reprodução
  dos bytes faturados. Contagens são requisições, não usuários.
- Jobs: 503 erros de produto e 503 de estoque Bling no ciclo consultado;
  predominam `token_refresh_already_attempted` e `bling_inventory_sync_failed`.
  Cron diário falhou 23 vezes porque a migration de WhatsApp removeu seu path
  da allowlist. Falhas secundárias não explicam sozinhas os gigabytes.
- Últimas 24h consultadas já estavam restritas, todos os 1.801 pedidos HTTP
  retornaram 402. Usada também janela de 07/11 anterior ao bloqueio geral;
  não atribuir todo o ciclo aos logs posteriores. `pg_stat_statements` é
  cumulativo desde junho e não mede este ciclo.
- Próximo passo exato: implementar itens 1–4 do relatório com isolamento por
  `store_id`, invalidação em mutações/ERP, revisão de cache do Next instalado
  e testes de volume/isolações. Depois validar/publish conforme escopo
  autorizado. Nenhum fix, migration, upgrade ou deploy foi feito nesta auditoria.
- Validação desta frente: conferência cruzada de dashboard/logs/código;
  somente documentação alterada. Diff check e scanner de segredos aprovados.
- Limites: sem bytes de resposta por endpoint nos logs; percentuais de serviço
  registrados são do pico de 29/10. Não há atribuição exata de todo o ciclo
  nem evidência suficiente para afirmar bots ou invasão como causa.

## Catálogo manual no painel da loja (19/10/2026)

- Objetivo: usuário cadastrar os livros reais diretamente em Produtos → Novo
  produto. A listagem anterior só alterava status/estoque de itens existentes.
- Novas rotas `/admin/produtos/novo` e `/admin/produtos/[id]/editar`; nome,
  descrição, SKU, formato, autor/ISBN opcionais, preço, estoque, status, categoria,
  capa HTTPS e medidas. Uma variante, uma capa e uma categoria. Padrão rascunho.
  Sem upload/entrega de e-books ou integração externa nova.
- Escrever exige papel global ou owner/admin/operator da loja no service e na
  função SQL. Loja/ator vêm de host/Auth; frontend não escolhe o `store_id`.
  Produtos de integração e múltiplas variantes recusam a edição completa.
- Migration `20261019184654_manual_catalog_management.sql`: RPC invoker público
  service-only → definer privado, transação de produto/variante/capa/categoria,
  retry de criação por UUID estável e ledger privado com RLS e sem grants de
  cliente. SELECT de categorias para quem já possui leitura do catálogo.
- Resolução administrativa permite `planned` somente por vínculo/papel global
  no subdomínio Zalen. Público continua somente `active`; inativas sem painel.
  Login, seletor e ficha global oferecem o acesso operacional em preparação.
- Conferência cloud prévia: Brasil Drones ativa com 685 produtos; Rochedo já
  ativa/revisão 3 publicada, zero produtos/categorias/integrações. RPC manual
  ainda ausente. Não atribuir a publicação da loja a esta tarefa.
- Validações: TypeScript, 481 testes em 83 arquivos, cobertura crítica
  configurada e build de produção aprovados. PostgreSQL 17 descartável cobre
  atomicidade por falha de filho, retry, SKU duplicado, isolamento entre lojas,
  viewer/ERP e leitura privada mesmo com produto ativo em loja planned.
- UI local com Next/SDK reais + Auth loopback fictício + PG descartável:
  lojista abriu admin planned, cadastrou exemplar fictício e editou preço para
  45,90, saldo 8, descrição, autor e capa. Valores conferidos no banco; loja
  permaneceu planned/produto draft. Nenhum dado cloud usado nessa fixture.
  Celular medido 390 px, scrollWidth 382, sem overflow; viewport restaurado.
  Evidência temporária `/private/tmp/catalogo-rochedo-formulario-local-mobile.jpg`.
- Migration aplicada pelo MCP, histórico remoto `20261019194936`. Primeira
  chamada perdeu o estado da solicitação; leitura confirmou função/tabela/
  migration ausentes antes da repetição bem-sucedida. Não reaplicar.
- Conferência cloud: wrapper invoker, definer privado com search_path vazio,
  EXECUTE somente service_role; ledger com RLS e zero linhas. Advisor INFO de
  RLS sem política é intencional para o ledger privado sem grants. Índice novo
  ainda sem uso é esperado. Advisor também mantém o padrão de múltiplas
  políticas permissivas SELECT em categories (público ativo/serviço/membros);
  nenhum grant de escrita foi aberto. Aviso Auth de proteção de senha vazada
  preexistente permanece fora do incremento.
- Release `37f4aea`, deployment `dpl_CVNPGBZQBrzGcvGMcbGthMVRUQu1`, READY.
  UI real do dono: ficha → Abrir painel → Produtos → Novo produto. Conferidos
  contexto Editora Rochedo, campos vazios, físico e Rascunho como defaults.
  Formulário não foi submetido: nenhum livro real informado. Catálogo cloud
  Rochedo segue zero; Brasil Drones 685 produtos/65 categorias, ambas ativas.
- Público Rochedo e Brasil/categoria Baterias HTTP 200. Novo formulário anônimo
  → 307 login com destino exato e private/no-store. Consulta de error/fatal
  nos últimos dez minutos do deployment não retornou grupos.
- Screenshot real `/private/tmp/rochedo-cadastro-produtos-producao.jpg`.
  Aba real marcada como resultado. Fixture local, contêiner e diretório
  temporário encerrados/removidos; aba local fechada e viewport restaurado.
- Próximo passo: usuário preencher os livros reais no formulário publicado.
  Contrato: `docs/zalen-shop/MANUAL_CATALOG.md`.

## Editora Rochedo — direção editorial aplicada (19/10/2026)

- Referência recebida do responsável: layout claro, serifas, verde profundo,
  creme, marca Rochedo Editora, composição de livros/tablet e seis temas.
- Campo `visualStyle` allowlisted (`essential`/`editorial`) dentro do renderer
  `neutral`; defaults compatíveis com JSON anterior. Barra superior, chamada,
  destaque do título, sobre e até seis temas editáveis por formulário controlado.
  Mesmo guard, revisão, transação e RLS; sem migration ou alteração de papéis.
- Assets gerados pela ferramenta integrada a partir da referência; finais em
  `public/brand/editora-rochedo/`. Prompts e origem registrados em
  `docs/cases/editora-rochedo-assets.md`. São imagens de ambientação/marca,
  não produtos. Sem newsletter fictícia, contatos ou perfis inventados.
- Catálogo real vazio mostra estado próprio; temas sem categoria correspondente
  não viram links. Shared header/footer reconhecem o modelo. Cores/tokens claros
  são escopados; Brasil Drones e admin/login preservam seus temas.
- Conferência local pelo admin com Next/SDK reais, Auth fictício loopback e
  PostgreSQL 17 descartável: criação de fixture, seleção, salvar e prévia
  com assets carregados. Desktop medido 1280 px; celular IAB medido 390 px,
  sem overflow horizontal (tema 348/scroll 348). Override de viewport resetado.
  Screenshots temporários `/private/tmp/rochedo-editorial-local-desktop.jpg`
  e `/private/tmp/rochedo-editorial-local-mobile.jpg`. São evidências locais.
- TypeScript, 470 testes em 80 arquivos, thresholds de cobertura configurados
  nos mesmos quatro módulos e build Next.js aprovados. Regressões de defaults
  legados, formulário aberto antes do deploy, limite de temas, escape de texto,
  isolamento visual do Brasil e catálogo sem produtos fictícios.
- Release por Git fast-forward: commit `f7d2637`, deployment
  `dpl_GfhSvKZVVJ55eB4MFmpgP5MtZ4iG`,
  `https://zalen-shop-5cawb1v5w-zalentec-8411s-projects.vercel.app`, READY.
  Consulta pelo domínio `app.zalenshop.com.br` confirmou o ID e SHA exatos.
  Sem migration. Fonte de produção anterior: `7a989f7`.
- Após o release, ficha real recarregada e configurada pela sessão dona:
  Editorial, verde `#335c43` / destaque `#2f543e`, imagens PNG/WebP verificadas
  HTTP 200, barra superior e hero da referência, seis temas e textos editoriais.
  Salvar rascunho confirmado na UI e banco: revisão 3, `planned`, nenhum
  snapshot publicado; zero produtos/categorias/integrações e contatos vazios.
  Não foi alterado o vínculo do responsável nem o status da Brasil Drones.
- Prévia real revisão 3 conferida no Chrome, 1720 px, com as três imagens
  carregadas (logo, hero e logo do rodapé). Ao voltar à ficha, valor DOM do
  modelo permaneceu `editorial`. Navegação de compra continua bloqueada pela
  prévia, que agora usa rolagem da página em vez de quadro de 800 px.
  Screenshot `/private/tmp/editora-rochedo-editorial-preview.jpg`; aba deixada
  na prévia privada real como resultado.
- Busca com resultado vazio, abrir/fechar menu a 390 px e carrinho vazio foram
  exercitados numa página de componentes apenas na cópia local descartável.
  Carrinho com fundo branco e título escuro confirmados por estilo computado.
  Página de teste e alteração temporária de resolução não foram versionadas.
  Fixture/servidor/contêiner encerrados, diretório removido, aba local fechada;
  viewport restaurado. Não representa homologação de checkout/vendas.
- Verificação final: domínio público da editora → 404 (em preparação); prévia
  normal/RSC sem sessão → 307 login com `private, no-store`; home e categoria
  Baterias Brasil Drones → 200. Consulta de error/fatal dos últimos dez minutos
  por deployment após o save/prévia não retornou grupos. Sem teste de compra,
  publicação de loja, novo login/conta, envio de e-mail ou integração real.

## Editora Rochedo — cadastrada em preparação (19/10/2026)

- Correção explícita do usuário: criar a loja para a Editora Rochedo da igreja,
  em substituição à LB London; informou que fornecerá a identidade existente.
- O responsável escolheu outra conta existente e informou explicitamente
  `rochedoacademy@gmail.com`. Consulta no projeto correto confirmou uma conta
  com esse e-mail, verificada e não excluída/bloqueada; slug livre. Cadastro
  concluído pelo botão Cadastrar e personalizar, na sessão real do dono global.
- Loja criada uma vez: `17e1e202-00f9-4a83-9843-d6c36a440cfb`; vínculo
  `store_owner` com a conta indicada, perfil, rascunho neutro e duas listas
  PF/PJ sem desconto automático. Sem papel global para o responsável.
- Textos iniciais salvos pela interface: marca/home/rodapé Editora Rochedo,
  descrição “Conheça as publicações da Editora Rochedo.” e título SEO
  “Editora Rochedo — Publicações”. Banco confirmou revisão 2 e eventos create
  e save com sucesso, nenhuma apresentação publicada.
- Prévia autenticada conferida com o nome e textos próprios, catálogo vazio e
  sem identidade/contatos da Brasil Drones. Cores são defaults do Modelo
  Essencial, não uma paleta oficial escolhida. Logo, ícone, banner e contatos
  vazios até o usuário fornecer referências. E-mail de responsável não foi
  usado como e-mail público de atendimento.
- Validação cloud: zero produtos e integrações da nova loja, apenas as duas
  listas nativas; Brasil Drones continua ativa. HTTP público da editora → 404
  por estar em preparação; prévia sem sessão → 307 login privado/no-store;
  home Brasil Drones → 200. Sem ativação pública, nova conta, envio de e-mail,
  configuração de ERP/pagamento ou cópia de dados/credenciais.
- Ficha deixada aberta em
  `https://app.zalenshop.com.br/platform/lojas/17e1e202-00f9-4a83-9843-d6c36a440cfb`.
  Evidência: `/private/tmp/editora-rochedo-previa-inicial.jpg` (prévia desktop).
  Não houve alteração no código, migration ou novo deployment desta operação.

## LB London — preparo inicial substituído (19/10/2026)

- Este preparo foi substituído pelo pedido de Editora Rochedo acima; não
  retomar o cadastro LB London sem nova solicitação explícita.

- Solicitação explícita: cadastrar LB London e iniciar a identidade pelo admin
  geral. Não inclui ativação pública, configuração Mercos, pagamentos ou cópia
  de dados da Brasil Drones.
- Documentação do case define apenas nome, isolamento e Mercos futuro; não há
  e-mail de responsável, logo, paleta ou segmento confirmados no repositório.
- Branch e remoto conferidos e sincronizados antes do trabalho. Consulta no
  projeto `zalen.shop` / `xtwobxfepsdfjrtducqb`: slug `lb-london` livre, apenas
  Brasil Drones ativa. Conta global existente está utilizável e confirmada.
- Formulário real com sessão dona preservado no Chrome, nome e slug preenchidos,
  e-mail vazio. Nenhum POST de cadastro ou alteração de banco nesta solicitação.
  Evidência temporária `/private/tmp/lb-london-cadastro-preparado.jpg`.
- Usuário recebeu duas perguntas: conta responsável e identidade existente ou
  base provisória marinho/dourado. Aguarda o dado obrigatório de responsável.
  Depois do cadastro, o nome em texto pode servir como marca inicial; não
  inventar logo oficial, URLs de imagens, contatos ou catálogo comercial.

## Cadastro e personalização — publicação de 19/10/2026

- Aprovação explícita do responsável para migration e publicação. Preflight:
  branch e remoto sincronizados, produção anterior `32ab561`, migration ainda
  ausente, uma loja Brasil Drones ativa, conta dona já em `platform_owner`.
- Migration principal aplicada pelo MCP na conexão Zalen Tech. Conferência
  posterior: cinco tabelas com RLS; `anon`/`authenticated` somente SELECT no
  snapshot publicado com política de loja ativa; nenhuma leitura/escrita dos
  rascunhos, perfis, eventos ou idempotência. RPC público invoker e função
  privada definer com `search_path` vazio; EXECUTE exclusivo de `service_role`.
  Nenhuma linha nas novas tabelas; continua apenas a Brasil Drones ativa.
- Advisor de desempenho identificou FK sem índice no ledger privado de
  idempotência. Migration adicional cobre `platform_store_requests.store_id`;
  índice confirmado no catálogo, novo advisor sem FK descoberta deste
  incremento. Suite SQL descartável repetida com ambas as migrations: passou,
  incluindo envios concorrentes. Os dois scripts locais aplicam ambas.
- Os quatro avisos INFO de RLS sem políticas são intencionais: tabelas
  administrativas sem grants para clientes e deny por padrão. Não adicionar
  políticas permissivas para remover o aviso. Referência do advisor:
  [RLS sem políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).
  Aviso Auth de proteção contra senha vazada permanece fora deste incremento:
  [orientação do Supabase](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
  Índices novos ainda sem uso são esperados em tabelas vazias.
- Primeiro deployment Git de produção `dpl_F1LfENBd7PgurHc9yeNwzgfD98p5`,
  commit `7c4c685`, READY com aliases oficiais. Sessão real do dono mostrou
  Nova loja/Personalizar e abriu o cadastro. A ficha Brasil Drones expôs uma
  incompatibilidade: `z.uuid()` rejeitava o UUID seed legado sem bits RFC.
  `storeIdSchema` agora usa `z.guid()` para o formato aceito pelo PostgreSQL;
  UUID de requisição permanece estrito. Regressões cobrem leitura do seed,
  publicação e rejeição de identificadores malformados antes do cliente admin.
- Correção `7a989f7`: TypeScript, 461 testes/78 arquivos, thresholds existentes,
  build Next.js 16.3.8, scanner de segredos e diff check aprovados.
  Deployment Git final: `dpl_7VPPLmu5TdLu1NG3iTZRr1ekQEM9`,
  `https://zalen-shop-4432ho7cf-zalentec-8411s-projects.vercel.app`.
  READY com todos os aliases oficiais. Consulta pelo domínio central confirmou
  esse ID e o commit exato `7a989f745528d0a31f2a46ea6a32c72548c39d5d`.
- No primeiro release, HTTP sem sessão: lista/cadastro/admin e prévia RSC
  retornaram 307 para login com `private, no-store`; home/categoria Baterias
  da Brasil Drones retornaram 200 e subdomínio 308 ao domínio canônico.
  Consulta de logs error/fatal do deployment retornou nenhum grupo na amostra
  de dez minutos.
- Verificação final na sessão real já aberta: lista com Nova loja e Personalizar,
  formulário de cadastro, ficha Brasil Drones e prévia privada versão 0 com
  identidade e catálogo próprios abriram na versão corrigida. Nenhum rascunho
  foi salvo. A conta dona continua com o papel global existente. Aba deixada no
  formulário vazio `/platform/lojas/nova`, pronta para o responsável preencher.
  Evidência visual: `/private/tmp/zalen-stores-production.jpg` (desktop).
- HTTP da versão final: cadastro e prévia normal/RSC sem sessão → 307 para
  login com `private, no-store`; home e categoria Baterias Brasil Drones → 200.
  Após os acessos da ficha/prévia, consulta error/fatal dos últimos dez minutos
  filtrada pelo deployment final não retornou grupos. Não é auditoria completa
  de todos os fluxos, nem homologação móvel ou de vendas em novas lojas.
- Nenhum POST de cadastro/salvamento/publicação/desativação em loja real.
  Sem criação de conta, envio de e-mail, cópia de dados/credenciais ou compra.

## Cadastro e personalização — implementação anterior ao release

- Rotas: `/platform/lojas/nova`, `/platform/lojas/[id]` e prévia privada.
  Cadastro cria loja `planned`, vínculo `store_owner`, perfil, rascunho e
  listas nativas PF/PJ sem preços/desconto herdados na mesma transação.
  Reenvio tem chave por ator, trava transacional e unicidade de slug.
- Dono global cria, publica/ativa e desativa; admin global edita rascunhos.
  Guards por entrada e nova checagem do papel dentro da transação. O wrapper
  RPC público é invoker, exclusivo de `service_role`; definer no schema privado.
- Configuração pública separada do rascunho; editor validado por Zod, renderers
  allowlisted, cores hex e imagens por URL HTTPS. Upload, troca de responsável,
  alteração de slug, convites, billing e editor livre não foram implementados.
- Modelo Essencial neutro; Brasil Drones conserva o custom. Logo, contatos,
  rodapé, imagens ausentes e SEO das páginas comuns deixam de herdar a Brasil
  Drones. Fallbacks locais de catálogo/menu só atendem seu case conhecido.
- Disponibilidade: loja não retornada pelo banco não volta por fallback
  estático, inclusive no domínio próprio. RLS pública de produtos e documentos
  também exige loja ativa. Home desconhecida/inativa retorna 404.
- Verificação com Next.js/SDK reais + Auth fictício no loopback + PostgreSQL 17
  descartável: cadastro pela interface, responsável, salvar rascunho, prévia,
  publicar/ativar e desativar passaram. Lojista (com `user_metadata` global
  forjado) ficou restrito a sua loja; admin global sem cadastro/publicação.
- Respostas HTTP locais com host de loja: home, produto fictício, conta e
  carrinho 200 com marca/cor Aurora e sem Brasil Drones; custom Brasil Drones
  200 com hero próprio. Desativação → 404. Prévia sem sessão, normal e RSC →
  307 login, privado/no-store. Categoria é coberta pelos componentes comuns e
  regressões, sem novo catálogo real.
- UI de prévia conferida no Chrome em desktop. O subdomínio local `lvh.me` foi
  bloqueado pelo cliente do navegador; a verificação pública usou HTTP nativo
  com Host explícito, sem contornar avisos de certificado. A tentativa de
  viewport móvel não alterou a geometria medida; não registrar homologação
  móvel. Override foi restaurado.
- Evidência visual temporária: `/private/tmp/zalen-new-store-preview.jpg`, loja
  fictícia Ateliê Aurora; não é uma loja criada no Supabase real.
- Scripts reproduzíveis: `npm run test:platform-stores:db` e
  `node scripts/dev-platform-stores-fixture.mjs`. O segundo cria endpoint de
  sessão somente na cópia temporária; o app versionado não contém esse endpoint.
- Banco real foi apenas lido: uma loja (Brasil Drones ativa); tabelas/função do
  incremento ainda ausentes. Nenhuma migration real, nova conta, e-mail,
  compra, cobrança, ativação de ERP ou cópia de credencial nesta implementação.
- Cobertura publicada pelo Vitest refere-se apenas aos quatro arquivos já
  configurados em `vitest.config.ts`, não ao app inteiro.
- Preview Git Vercel READY para o código `82bf6c8`:
  `dpl_HVLrrETARoPcEcFn1dqQTuLhdDdH`,
  `https://zalen-shop-fts0catw4-zalentec-8411s-projects.vercel.app`.
  Build cloud confirmado; não é release de produção nem homologação de CRUD
  com dados reais (a migration ainda não foi aplicada).
- Ambientes descartáveis e a aba de teste foram encerrados. A evidência de
  desktop e os testes versionados foram preservados; painel real do dono
  permaneceu aberto.
- Contrato de operação e release:
  `docs/zalen-shop/STORE_PROVISIONING_AND_PRESENTATION.md`.

## Contexto permanente

- A Zalen Shop é a plataforma; Brasil Drones é o primeiro caso de uso.
- O core deve permanecer multi-store, com dados de loja isolados por `store_id`.
- Login e admin pertencem à identidade Zalen Shop; o storefront pertence à loja ativa.
- `/platform` completo, billing, marketplace e automações de IA continuam fora do MVP.
- Integrações externas passam por services/connectors server-side e seguem a pesquisa oficial documentada.

## Publicação do Platform Admin e encaminhamento central (19/10/2026)

- Objetivo: concluir o acesso do dono ao admin geral. Após redefinir a senha,
  o responsável relatou falha no `/admin` central e depois acesso ao painel da
  Brasil Drones com a identificação de dono. A versão ativa ainda era a de
  06/10 (`c6b9580`), sem a primeira etapa global. O responsável confirmou
  explicitamente “Sim, publicar agora” após a preparação da entrega.
- Primeiro release: push fast-forward do commit `8124f0b` para a branch de
  produção, sem force push. Vercel concluiu o deployment Git
  `dpl_9MtxQ85LqVXTFZNEwNDkxj5B4yec`, com os aliases oficiais. Antes disso,
  foi criado um build de produção isolado por CLI, sem atribuir os domínios:
  `dpl_HwUr9Bo3cJq1NnwVEt8dj5o99qje`, a partir de `git archive` de `8124f0b`,
  somente arquivos versionados. A cópia temporária já foi removida. O candidato
  isolado não é a versão ativa e não substitui o deployment Git rastreável.
- Verificado no Chrome com a sessão real já aberta: `/login` e `/admin` no host
  central chegaram a `/platform/lojas`; identificação “Dono da plataforma”,
  uma loja ativa real e link correto. Abertura do admin Brasil Drones e retorno
  pelo link “Plataforma” funcionaram. Nenhuma senha foi manipulada nem sessão
  encerrada/criada pelo agente.
- Verificado sem sessão: login HTTP 200 e `/platform/lojas` HTTP 307 para login
  com `next`, cache privado/no-store. Vitrine no subdomínio redireciona 308 ao
  domínio próprio; home e `/categoria/baterias` no domínio canônico retornaram
  200. O teste real do lojista não foi refeito com outra conta; isolamento segue
  coberto pelas regressões e pelo smoke isolado de 16/10.
- Ajuste complementar: a checagem de logs encontrou `StoreNotFoundError` no
  `/admin` central, pois a página de loja pode executar em paralelo ao redirect
  do layout. O proxy agora encaminha esse host ao login antes da renderização,
  preservando `next` e cookies renovados. O login continua resolvendo o destino
  por papel/vínculo server-side; guards de layout e de dados permanecem ativos.
- Release final: `32ab561` enviado por fast-forward à branch de implementação
  e à de produção. Deployment Git `dpl_ELU9p8MAW7trDXjwtmF7xzRJ8HjS`,
  `https://zalen-shop-c4afp2ll4-zalentec-8411s-projects.vercel.app`, READY e
  associado aos aliases oficiais, inclusive `app.zalenshop.com.br` e loja.
  A conferência do domínio central confirmou esse ID e o commit exato.
- Verificação final na sessão real do dono: `/admin` e
  `/admin/pedidos?page=2` no host central chegaram ao admin geral; abertura
  do painel operacional e retorno por “Plataforma” funcionaram na nova versão.
  Nenhum grupo error/fatal retornou na amostra de 10 minutos filtrada pelo
  deployment final após os acessos centrais. Isso não é uma auditoria de todos
  os fluxos do app. Na versão final, `/admin` e `/platform/lojas` sem sessão
  retornaram 307 para login com `next` e cache privado/no-store. A nova consulta
  filtrada por `/admin` após abrir a loja e voltar também não retornou erros.
  A aba Chrome foi deixada em `/platform/lojas` como resultado.
- Validação do ajuste: TypeScript, 435 testes em 75 arquivos com os thresholds
  de cobertura configurados, build Next.js 16.3.8, scanner de segredos e diff
  check aprovados. Novas regressões cobrem hosts centrais, caminho/filtros,
  cookies renovados e manutenção do painel operacional na loja. A cobertura
  continua limitada aos quatro arquivos configurados, não ao aplicativo todo.
- Próximo passo exato da plataforma: iniciar o incremento de cadastro atômico
  e personalização de lojas descrito em `PLATFORM_ADMIN_NEXT_STEPS_2026-10-16.md`
  quando o responsável autorizar ampliar o escopo mínimo atual. A publicação,
  a conta dona e o destino de login desta primeira etapa estão concluídos.
- Referência anterior à etapa: `dpl_CBwwBUCKN3XxCHVn6W9rF9feeMrg` / `c6b9580`.
  Sem migration, alteração de dados comerciais, integração, credencial, SMTP,
  política RLS ou compra/pagamento. Cadastro e personalização de novas lojas
  continuam sendo o próximo incremento, fora da listagem somente leitura.

## Recuperação de senha — destino localhost (19/10/2026)

- Objetivo: corrigir o retorno do link de recuperação da conta dona, conforme
  falha relatada pelo responsável. Não registrar o código ou a URL recebida.
- Causa confirmada no painel Chrome do projeto `zalen.shop`: Site URL em
  `http://localhost:3000` e nenhum Redirect URL cadastrado. O app publicado já
  chama `resetPasswordForEmail` com `/auth/callback?next=/login/update-password`;
  o Supabase usa Site URL quando o destino solicitado não está permitido.
- Correção SALVA após o responsável confirmar explicitamente os dois ajustes:
  Site URL
  `https://app.zalenshop.com.br` e Redirect URL exato
  `https://app.zalenshop.com.br/auth/callback?next=/login/update-password`.
  O painel foi recarregado e confirmou ambos persistidos, com um único Redirect
  URL cadastrado. Sem wildcards nem outros destinos. A aba Chrome de URL
  Configuration foi preservada como resultado para o responsável.
- A leitura administrativa posterior ao clique do usuário confirmou e-mail
  verificado e `platform_owner` persistido. O responsável já pode tentar login
  com a senha criada por ele. Nenhuma confirmação administrativa foi aplicada.
- Verificações públicas, sem sessão/código: callback retornou 307 para
  `/login?auth=missing-code`; `/login/update-password` retornou 200. A ausência
  do código no teste é deliberada; não consumiu um link real nem enviou e-mail.
- Resultado posterior: o próprio responsável informou que redefiniu a senha;
  a sessão dele foi usada para a verificação real do admin geral publicado,
  conforme bloco acima. Senha preenchida e submetida somente pelo usuário.
  Não reaproveitar o link antigo nem copiar seu código para outro domínio.
  O `site_url` local de `supabase/config.toml` foi preservado.
- Sem mudança no código, senha, sessão, política RLS, confirmação automática,
  templates ou SMTP nesta correção de URL. Somente os dois campos de URL
  Configuration foram alterados. A publicação posterior está no bloco acima.
  Git sincronizado antes do registro; diff check aprovado. Referência:
  documentação oficial Supabase de Redirect URLs, também em AUTH_AND_ACCESS.md.

## Conta dona configurada (19/10/2026)

- Objetivo autorizado: após criar a nova conta no projeto correto, o responsável
  solicitou explicitamente conferir e configurar o acesso de dono da plataforma.
- Projeto conferido pela conexão Zalen Tech: `zalen.shop`
  (`xtwobxfepsdfjrtducqb`), saudável. A busca pelo e-mail indicado encontrou
  exatamente uma conta, sem bloqueio de login, ainda sem confirmação de e-mail.
  Não foi usado o ID exibido na captura do projeto Leehov.
- Concluído: vínculo `platform_owner` salvo em `public.platform_users` para o
  ID Auth conferido, com filtro do usuário exato e operação idempotente por
  `user_id`. A leitura posterior confirmou o papel, um único vínculo global
  para a conta e RLS habilitada. Nenhuma migration ou alteração de políticas.
- Ativação: aplica-se o fluxo de nova conta explicitamente autorizada, criado
  pelo próprio responsável no painel. O e-mail inicialmente estava pendente;
  nova consulta após o clique dele no link de recuperação confirmou a ativação.
  O retorno falhou por configuração de destino, conforme bloco acima. Nenhuma
  senha foi lida/alterada, sessão criada ou mensagem enviada pelo agente.
- Publicação: as telas `/platform/lojas` e o novo destino de login foram
  publicados após autorização explícita, com verificação real da sessão dona
  entre os hosts. O fluxo do lojista permanece coberto pelas regressões;
  não houve troca para outra conta real nesta verificação.
- Validação desta operação: identidade/projeto, unicidade, papel persistido e
  RLS conferidos no banco real. Sem mudança de código; não repetir a suíte de
  16/10 apenas por este vínculo. Fetch e pull --rebase concluídos antes do
  handoff. Senha, sessão, vínculos de loja e contas Leehov preservados.

## Reconferência das conexões Supabase (19/10/2026 — histórico anterior ao vínculo)

- Conferência da captura de usuários: o painel exibido é Leehov Academy
  (`jgxkenqfpknjcsbpcata`), conforme título e cabeçalho lidos no navegador.
  A conta indicada existe nesse projeto. Uma nova consulta pelo e-mail exato
  no projeto da Zalen Shop (`xtwobxfepsdfjrtducqb`) retornou zero usuários.
  Usuários Auth são específicos de cada projeto; não copiar IDs nem atribuir
  papéis no projeto Leehov para concluir o acesso à Zalen Shop.
- Próximo passo da conta: entrar no painel Supabase com acesso à organização
  Zalen Tech e criar a conta autorizada em Authentication → Users do projeto
  `zalen.shop`. Preservar as contas Leehov. Nenhuma escrita no Supabase,
  alteração de senha, troca de conta no navegador ou publicação foi executada.

- Atualização após reabertura da conversa: Zalen Tech agora está disponível.
  A listagem confirmou `zalen.shop` (`xtwobxfepsdfjrtducqb`) saudável e a
  consulta administrativa funcionou. A conta exata autorizada ainda não foi
  encontrada em `auth.users`; `platform_users` continua com zero registros.
- Bloqueio atual: o conector oferece SQL, mas não criação de usuários Auth;
  não usar inserção direta em `auth.users` como substituto da API oficial.
  A aba do painel continua autenticada na conta Leehov, cuja lista de
  organizações não inclui Zalen. Nenhuma troca de conta ou senha foi realizada.
- Próximo passo atualizado: o responsável entra no painel com a conta Zalen
  e cria o usuário autorizado em Authentication → Users, preenchendo a senha
  diretamente no Supabase. Depois consultar o ID/e-mail verificado e atribuir
  `platform_owner` conforme `AUTH_AND_ACCESS.md`. O acesso ao projeto pelo
  conector já está resolvido; não solicitar outra reconexão por esse motivo.
- Nenhuma escrita no Supabase ou publicação nesta atualização. Git sincronizado
  antes do registro; sem mudança de código ou necessidade de repetir testes.

### Verificação anterior à reabertura da conversa

- Objetivo: verificar se a nova conexão permite concluir a conta dona já
  autorizada, sem alterar o escopo de implementação ou publicar a aplicação.
- Evidência atual: a captura enviada pelo responsável mostra quatro conexões,
  incluindo Zalen Tech. As ferramentas desta conversa disponibilizam apenas
  três conexões; a consulta real de projetos retornou Zalen Events, App Provision
  e os projetos Blackboy/Zalen Finance. Nenhuma lista contém `zalen.shop`.
- A conexão que anteriormente permitia consultar `xtwobxfepsdfjrtducqb` agora
  lista App Provision. Uma nova consulta somente de leitura ao usuário indicado
  no projeto da Zalen Shop retornou falta de permissão. Não foi possível
  reconfirmar se a conta ou o papel global foram criados fora desta conversa.
- Bloqueio: Zalen Tech ainda não está exposta nas ferramentas desta sessão.
  Não confundir a conexão OAuth do Codex com um usuário do Supabase Auth do app.
- Próximo passo exato: atualizar/reabrir a conversa para carregar a conexão
  Zalen Tech; conferir acesso ao projeto exato e consultar a conta autorizada.
  Se a conta existir, seguir o procedimento de primeiro dono em
  `docs/zalen-shop/AUTH_AND_ACCESS.md`. Se não existir, a criação continua
  dependendo da API administrativa oficial ou do painel de Authentication.
- Validação: três listagens de projetos e uma consulta negada, sem escrita no
  Supabase. Branch limpa e sincronizada após fetch e pull --rebase antes deste
  registro. Nenhuma conta, permissão, senha, configuração ou deploy alterado;
  não houve mudança de código que exija repetir os testes de 16/10.

## Platform Admin mínimo — primeira etapa (16/10/2026)

- Objetivo autorizado: implementar o acesso do dono da plataforma, ajustar o
  login e entregar `/platform/lojas`, seguindo o plano registrado nesta pasta.
  O responsável também identificou uma conta para ser dona e autorizou criar
  uma nova conta Auth quando a consulta exata não encontrou usuário existente.
- Concluído em código: guard global de sessão/papel em `platform_users`, usado
  no layout e junto da leitura privilegiada; `/platform` encaminha para a lista
  de lojas. A listagem tem busca por nome, paginação de 25, status e links para
  o admin das lojas ativas. Falha do banco é distinta de lista vazia e não usa mocks.
- Login: papel global segue para plataforma; um vínculo ativo segue para sua
  loja; múltiplos vínculos seguem para `/lojas`; conta sem vínculo recebe estado
  seguro. `next` de loja exige resolução e permissão, inclusive no mesmo host;
  `next` global exige papel global. Não há escolha implícita da Brasil Drones.
  Sessão já autenticada é encaminhada pela página server-side após a renovação
  dos cookies no proxy. O `/admin` do host central segue a mesma resolução.
- Seletor `/lojas`: consulta somente vínculos do usuário validado; preserva
  compatibilidade com memberships legadas. Lojistas que acessam a área global
  são encaminhados ao seletor com aviso, sem obter a listagem global por RSC.
- UI: identidade Zalen Shop, Server Components e links de navegação para a área
  da conta no admin operacional. Rotas novas têm noindex, ficam fora do
  canonical público e não exibem atendimento WhatsApp ou carrinho da vitrine.
- Escopo formalizado em AGENTS, PRD, overview, arquitetura, auth, segurança,
  experiência admin, domínios, roadmap e critérios de aceite. Cadastro/ativação
  de lojas, templates e customização visual continuam no próximo incremento.
  Sem billing, marketplace, conector novo ou alteração de checkout nesta etapa.
- Supabase real: conferência administrativa somente de leitura no projeto
  `zalen.shop` confirmou as colunas de `stores`, `platform_users`,
  `store_memberships` e `memberships`, com RLS nas quatro. Snapshot: uma loja
  ativa e zero papéis globais. Nenhuma migration é necessária para esta etapa.
- Conta dona PENDENTE: o e-mail indicado pelo responsável não foi encontrado
  no Auth. A tentativa de criação pela API foi interrompida ANTES de qualquer
  escrita porque não havia credencial administrativa disponível: CLI Supabase
  sem login; `vercel env run` não forneceu URL/chave necessárias, inclusive em
  contexto temporário sem `.env.local`; sessão do browser sem acesso ao projeto.
  Isso não significa que as credenciais do deployment estejam ausentes. Não
  extrair, reconfigurar ou restaurar segredos para contornar essa limitação.
  Foi solicitado ao responsável criar a conta em Authentication → Users e
  avisar quando pronta, com a senha definida por ele no painel. Depois conferir
  o usuário exato/e-mail verificado e atribuir `platform_owner` conforme o
  procedimento documentado em `AUTH_AND_ACCESS.md`. Nenhuma conta, papel,
  senha, sessão de produção, integração ou dado comercial foi alterado.
- Validação: TypeScript, 432 testes em 75 arquivos com os thresholds de cobertura
  configurados, build Next.js 16.3.8, auditoria de dependências de produção com
  zero vulnerabilidades, scanner de segredos e diff check aprovados. A cobertura
  segue limitada aos quatro arquivos da configuração; não representa todo o app.
- Navegador: `npm run test:platform-access` cria cópia temporária sem `.env` e
  executa Next/SDK reais contra Auth/Data API fictícios em localhost. Passaram
  login de owner/admin, seletor de lojista, negação por URL/RSC mesmo com
  `user_metadata` forjado, conta sem vínculo, busca, paginação, falha do banco,
  logout e viewport mobile sem overflow. Zero erros JS; nenhuma escrita em
  Data API real ou envio de mensagem. O script limpa seu build temporário.
- Próximo passo exato: concluir a conta autorizada assim que o responsável
  criá-la no Auth, conferir o papel persistido e publicar deliberadamente esta
  branch; depois validar login real do dono e do lojista entre hosts. O código
  não foi promovido à branch de produção nem publicado nesta sessão.
  As pendências de estoque/pedido/pagamento registradas em 06/10 continuam
  separadas e devem ser resolvidas antes de expandir vendas de novas lojas.
- Arquivos principais: `src/app/platform/`, `src/app/lojas/`,
  `src/components/platform/`, `src/modules/platform/`, navegação/acesso em
  `src/modules/auth/`, login, proxy, layouts admin e
  `scripts/verify-platform-access.mjs`.

## Próxima fase proposta — painel da plataforma e novas lojas (16/10/2026)

- Objetivo solicitado: ler a documentação e identificar o próximo passo para o
  admin geral do dono da Zalen e a criação de lojas personalizadas além da
  Brasil Drones. Esta sessão não recebeu pedido de implementar a nova área.
- Concluído: leitura dos documentos obrigatórios, handoff, roadmap, templates e
  resolução de domínio; conferência do código de auth/login, stores, storefront,
  configurações e migrations. `git fetch origin` concluído; branch
  `codex/production-readiness-audit` estava limpa e sincronizada com seu remoto.
- Diagnóstico: papéis globais, memberships, resolução por host, admin por loja
  e registro de conectores já existem. Faltam `/platform`, criação de lojas,
  seletor/destino de login por acesso e apresentação persistida por loja.
  A composição pública ainda contém marca/conteúdo da Brasil Drones/GG/DJI.
- Plano e critérios de aceite registrados em
  `docs/work-context/PLATFORM_ADMIN_NEXT_STEPS_2026-10-16.md`.
- Próximo passo exato proposto: ao iniciar a implementação, formalizar o escopo
  mínimo nos documentos/AGENTS, criar guard global, destino de login por papel
  e vínculo e listagem `/platform/lojas`; seguir com cadastro atômico,
  apresentação configurável e piloto isolado da segunda loja.
- Decisões: manter uma aplicação e um banco, `/admin` operacional por loja e
  `/platform` para Zalen. Preservar Brasil Drones como storefront custom e
  preparar apresentação neutra; Mercos não precisa bloquear o piloto visual.
  Billing, marketplace e editor livre continuam fora desta proposta.
- Condições pendentes: confirmar papel da conta dona e ambiente de homologação
  ao implementar. Tratar estoque concorrente, pedido/itens atômicos e pagamento
  fora de ordem antes de liberar vendas de novas lojas, conforme bloco mais
  recente de 06/10. Esta sessão não reconfirmou saúde do Bling em produção.
- Validação desta frente: revisão estática, referência oficial Supabase de
  RLS, `git diff --check` e scanner de segredos aprovados. Nenhuma consulta ao
  banco, migration, mudança de papel, integração,
  código de aplicação ou deploy. A regra vigente que mantém `/platform` futuro
  permanece até a formalização da próxima fase. Seções antigas de “Objetivo
  atual” e “Próximo passo exato” mais abaixo pertencem ao histórico; este bloco
  registra a análise mais recente, sem concluir as pendências de produção.

## Publicação das correções e verificação real (06/10/2026)

- Objetivo: publicar os lotes de correção já validados e o ajuste do login,
  conforme autorização explícita do responsável. Working tree limpa e remotos
  conferidos antes da publicação; a produção anterior era ancestral da entrega.
- Concluído: push fast-forward do commit `c6b9580` para
  `origin/refactor/migrate-to-next`, sem force push. Vercel criou o deployment
  de produção `dpl_CBwwBUCKN3XxCHVn6W9rF9feeMrg`, READY às
  20:21:16 UTC (17:21:16 de Brasília), no projeto `zalen-shop-app`.
  Build Next.js 16.3.8 concluído; aproximadamente 104 segundos de build.
- URL da versão: `https://zalen-shop-mikc8oeds-zalentec-8411s-projects.vercel.app`.
  Os aliases `app.zalenshop.com.br`, `brasil-drones.zalenshop.com.br`,
  `www.brasildroneseparts.com.br`, `brasildroneseparts.com.br` e wildcard da
  plataforma constam no novo deployment. Não houve edição de domínio ou env.
- Regressão real do login: logout autorizado da sessão anterior, abertura de
  `https://app.zalenshop.com.br/login`, nova autenticação pelo formulário e
  chegada a `https://brasil-drones.zalenshop.com.br/admin`, sem reload manual,
  formulário vazio ou tela nativa de falha. Painel e navegação para Produtos
  renderizados corretamente; sidebar sem os antigos números/siglas.
  Credenciais não foram copiadas para arquivos, comandos ou documentação.
- Verificações públicas sem sessão: login da plataforma, home da loja e
  `/categoria/baterias` responderam HTTP 200. Admin da loja respondeu 307 para
  login na plataforma com `next` absoluto da loja, preservando o guard.
- Registros consultados: nova versão, ambiente production, janela de 10 minutos,
  níveis error/fatal agrupados por requestPath; nenhum grupo retornado na amostra.
  Isso NÃO atesta ausência geral de falhas nem substitui testes financeiros.
  GitHub CI remoto não foi confirmado nesta sessão; validações locais completas
  estão registradas no bloco da correção abaixo.
- Nenhuma compra, pagamento, reenfileiramento/sincronização do Bling, migration,
  mudança de dados, credencial, papel ou configuração foi executada na publicação.
  Autenticação/logout foram as únicas ações de sessão. Aba autenticada preservada.
- Referência de rollback: deployment anterior `dpl_6afxpJYsYqncpFB8WfHB8vt3fqsb`,
  commit `a376b1ac539c4862b4af52cf5f33ba2357ffa7c3`. Não houve rollback.
- Próximo passo exato: seguir com homologação isolada de estoque concorrente,
  persistência atômica de pedido/itens e eventos de pagamento fora de ordem;
  conferir autorização/saúde do Bling antes de reenviar pedido real. Sessão
  expirada e conta sem permissão entre hosts continuam cobertas por regressões
  automatizadas, mas não foram simuladas em produção. A publicação não equivale
  a aprovação integral de todo o app ou de todos os papéis/telas.

## Correção do encaminhamento pós-login (06/10/2026)

- Objetivo autorizado após o diagnóstico: corrigir o destino pós-login e
  adicionar regressões, sem publicar automaticamente em produção. Branch e
  remoto sincronizados antes de editar; nenhuma mudança local anterior.
- Concluído: a Server Action resolve o destino final antes de chamar `redirect`.
  Login no host da plataforma termina diretamente no subdomínio administrativo
  da loja, com URL absoluta, evitando o fetch RSC que seguia um redirect entre
  origens. O cookie compartilhado existente não foi alterado.
- Antes de encaminhar entre hosts, o serviço resolve a loja e usa `canAccessStore`
  com o ID retornado pela autenticação do Supabase. Loja inexistente ou sem
  membership/papel global não recebe navegação autorizada. O destino padrão
  continua sendo a loja ativa do MVP, somente quando a conta pode acessá-la;
  não foi implementado seletor de lojas nem `/platform`.
- O retorno ao login guarda o host da loja, path e filtros de `next`; uma URL
  administrativa de outra loja não vira Brasil Drones silenciosamente. Página,
  proxy e action compartilham a validação: bloqueia hosts externos, credenciais
  na URL, protocolo/porta externos inesperados, barras invertidas e controles.
  Navegação no mesmo host/local/preview mantém os guards existentes. Preview
  sem loja configurada não ganha fallback público nem nova permissão.
- Feedback: distingue credencial inválida, falta de permissão e falha ao resolver
  o painel, sem incluir respostas brutas do provedor. Guards de layout, leituras
  e mutações continuam presentes; não há autorização via `user_metadata`.
- Validação: 55 regressões novas (navegação, destino autorizado, Server Action,
  página e proxy); suíte completa 371 testes/70 arquivos e cobertura configurada
  aprovadas, TypeScript, build Next.js 16.3.8, auditoria completa de dependências
  com zero vulnerabilidades conhecidas, scanner de segredos e diff check.
  Cobertura reportada continua limitada aos quatro arquivos da configuração,
  não à aplicação inteira ou ao login real em produção.
- Navegador local com build de produção: formulário renderiza e submissão
  fictícia retorna mensagem de erro sem tela travada. Não há chaves Supabase
  locais; portanto NÃO foi validado login real entre domínios com esta versão.
  O destino do formulário foi validado por teste da página; o navegador oculta
  valores de campos escondidos da inspeção. Servidor e aba local encerrados;
  aba de produção anteriormente autenticada preservada.
- Consulta pós-correção somente leitura no projeto `zalen.shop`: Brasil Drones
  ativa e dois vínculos de acesso à loja. Isso confirma o contexto do
  destino, não que a versão nova já execute em produção. Nenhum usuário, senha,
  papel, cookie de produção, pedido, integração ou configuração foi modificado
  nesta entrega; fluxo de recuperação/alteração de senha não foi alterado.
- Referências conferidas: [redirect Next.js](https://nextjs.org/docs/app/api-reference/functions/redirect),
  [Supabase SSR](https://supabase.com/docs/guides/auth/server-side/advanced-guide)
  e changelog oficial. Regras de domínio/cookie e credenciais existentes mantidas.
- Arquivos: `src/modules/auth/login-navigation{,.test}.ts`,
  `src/modules/auth/login-destination.service{,.test}.ts`,
  `src/app/login/{actions.ts,actions.test.ts,page.tsx,page.test.ts}`,
  `src/proxy{,.test}.ts` e este handoff.
- Próximo passo registrado naquela etapa: decidir publicação deliberada da
  branch de correções. Autorização recebida, publicação e novo login real por
  `app` concluídos no bloco acima. Testes de sessão expirada/conta sem permissão
  entre hosts não foram executados contra contas reais em produção.

## Diagnóstico do login da plataforma — histórico (06/10/2026)

- Solicitação: verificar a falha ao entrar por `https://app.zalenshop.com.br/login`.
  O responsável autorizou explicitamente sair da sessão e entrar novamente.
  Credenciais fornecidas NÃO devem ser copiadas para código, documentação ou logs.
- Produção reconferida: `a376b1a`, deployment `dpl_6afxpJYsYqncpFB8WfHB8vt3fqsb`,
  READY. `app` e o subdomínio Brasil Drones pertencem ao mesmo projeto, com
  domínios verificados e sem redirect adicional configurado nos aliases.
- Com a sessão prévia, abrir `/login` da plataforma chegou ao admin da loja.
  Depois de sair e entrar novamente, Supabase registrou autenticação bem-sucedida
  às 19:36:54 UTC; conta confirmada, sem bloqueio, membership `store_admin`
  da Brasil Drones. O problema reproduzido não foi credencial inválida ou falta
  de permissão. Não foram consultados hashes, cookies ou tokens da conta.
- Evidência correlacionada de requests: POST `app /login` 303 → GET `app /admin`
  307 → GET `brasil-drones /admin` 307 → GET `app /login` 200. O navegador ficou
  na URL `app /admin` exibindo formulário de login vazio. Um reload completo
  levou ao admin correto, autenticado. A tela nativa preta da captura original
  não foi reproduzida exatamente; foi reproduzida a falha de encaminhamento.
- Causa técnica fortemente sustentada pelo código/fluxo: a Server Action faz
  redirect relativo para `/admin` (`src/app/login/actions.ts:148`); o proxy muda
  esse destino para outro host (`src/proxy.ts:170`). O Next tenta obter a resposta
  RSC internamente; ao seguir redirect entre origens, o fetch do Node remove
  Cookie/Authorization. A requisição interna da loja parece desautenticada e
  volta ao login, embora o browser tenha recebido a sessão válida. Inferência
  baseada nos requests e implementações oficiais; headers internos reais não
  foram capturados, para não coletar credenciais.
- Referências: [Server Action na versão publicada](https://github.com/vercel/next.js/blob/v16.2.11/packages/next/src/server/app-render/action-handler.ts#L338-L447),
  [fetch entre origens](https://github.com/nodejs/undici/blob/main/lib/web/fetch/index.js#L1251-L1263).
- Correção proposta nesta etapa, implementada posteriormente no bloco acima: resolver no servidor o destino
  administrativo final autorizado e navegar diretamente para a origem da loja,
  evitando a cadeia de redirects internos entre hosts. Preservar `next` seguro,
  cookies, autorização por loja e navegação local/preview; não desabilitar guards
  nem fixar o destino de todos os usuários em uma loja sem validar contexto.
  Testar sessão nova/expirada, credencial inválida, logout, URLs diretas e lojas.
- Contorno validado nesta sessão: reload após autenticação ou acesso direto ao
  admin no subdomínio da loja. Aba de conferência deixada autenticada para o
  usuário; não há garantia de que o contorno elimine a falha em todo navegador.
- Somente diagnóstico nesta frente: nenhum código/configuração de produção,
  senha, membership, pedido ou integração foi alterado. Logs agregados de erro
  do MCP expiraram por timeout; fallback CLI limitado confirmou os requests,
  sem mensagens de erro de aplicação na amostra. Isso não prova ausência geral.
- Próximo passo registrado naquela etapa: autorização para aplicar a correção
  em lote isolado. Implementação, publicação e teste real da versão nova entre
  domínios foram concluídos nos blocos acima.

## Correções de produção — lote 2: dependências e renderização (06/10/2026)

- Concluído o próximo lote previsto: Next.js fixado em 16.3.8, Sharp 0.35.5,
  Vitest/coverage 4.1.11 e overrides corrigidos de brace-expansion, fast-uri,
  browserslist, baseline-browser-mapping e source-map-js. Lockfile atualizado
  pelo registro oficial, sem `audit fix --force`, scripts de instalação ou
  dependência visual nova. Auditoria completa, incluindo desenvolvimento:
  zero vulnerabilidades conhecidas retornadas pelo registro nesta validação.
- Referências oficiais consultadas:
  [Next.js](https://github.com/vercel/next.js/security/advisories/GHSA-vcvr-r3jv-pc5j),
  [Sharp](https://github.com/lovell/sharp/security/advisories/GHSA-wq5f-xc86-pv6w),
  [Vitest](https://github.com/vitest-dev/vitest/security/advisories/GHSA-82fw-gwwq-j7x9).
- A verificação com servidor local de produção encontrou `DYNAMIC_SERVER_USAGE`
  nas páginas de catálogo: os parâmetros estáticos usavam loja global, mas a
  página/metadados resolvem loja pelo host da requisição. Categoria, produto,
  modelo e linha agora são explicitamente dinâmicos; os geradores globais de
  parâmetros foram removidos. Nenhum HTML de catálogo de uma loja é gerado
  globalmente no build. Configuração existente de cache de dados não foi editada.
  Quatro testes de regressão verificam essa configuração das rotas.
- O servidor local de produção deixou de registrar aquele erro e respondeu
  404 para categoria sem catálogo conectado, comportamento esperado nessa
  configuração. Isso NÃO valida catálogo real ou isolamento entre lojas em E2E.
- Verificação visual local em desenvolvimento, com dados demonstrativos:
  produto e Baterias sem excesso horizontal em 390×844 (382px úteis) e
  1440×1000 (1432px úteis). Carrinho vazio em 390×844: 390px úteis/scrollWidth.
  Conferidos preço de duas casas, ausência da promessa Pix 5%, link de dúvidas
  específico do produto e novidades apontando ao Instagram. Carrinho preenchido,
  fluxo financeiro e as 17 telas com todos os papéis não foram homologados.
- Validações finais: 316 testes/65 arquivos, TypeScript, build Next.js 16.3.8,
  scanner de segredos e diff check aprovados. Sharp também passou conversão PNG
  nativa local. Cobertura permanece restrita aos quatro arquivos configurados;
  não representa cobertura integral. O Next dev acrescentou seu bloco gerenciado
  a `AGENTS.md`; preservadas todas as instruções anteriores do repositório.
- Servidores e abas temporárias de verificação encerrados; aba do admin aberta
  pelo usuário preservada. Nenhuma compra, pagamento, chamada corretiva a ERP,
  migration, alteração de credenciais ou promoção de produção neste lote.
- Situação ao concluir este lote: entrega na branch
  `codex/production-readiness-audit`, sem publicação automática. A autorização
  posterior e publicação dos dois lotes estão registradas no bloco de publicação.
- Próximo passo exato: com o responsável, preparar ambiente de homologação
  comprovadamente isolado e conferir autorização/saúde do Bling. Definir reserva
  de estoque conciliada com ERP, persistência atômica de pedido/itens e transições
  monotônicas de pagamento antes de implementar/testar concorrência. Não reenviar
  cegamente o pedido pago sem ERP nem tratar testes locais como aprovação geral.
- Arquivos: `package.json`, `package-lock.json`, `next-env.d.ts`, `AGENTS.md`,
  páginas `src/app/{categoria,produto,modelos}/[slug]/page.tsx`,
  `src/app/modelos/linha/[slug]/page.tsx`, `src/app/storefront-rendering.test.ts`
  e documentos de auditoria/handoff.

## Correções de produção — lote 1 e limpeza autorizada (06/10/2026)

- Objetivo aprovado: iniciar as correções da auditoria sem ampliar o MVP e
  excluir os pedidos de teste pendentes identificados pelo responsável.
  Branch/remoto conferidos; working tree inicialmente limpo e rebase atualizado.
- Limpeza já executada no projeto correto `zalen.shop`, exclusivamente na loja
  Brasil Drones: sete pedidos de teste pendentes (dois aguardando pagamento e
  cinco não aprovados), nove itens, sete transações e cinco tentativas removidos.
  Responsável confirmou explicitamente os sete; dois pedidos pagos do mesmo
  comprador foram preservados. Verificação posterior: zero IDs-alvo restantes,
  os dois pagos intactos e 15 pedidos na loja. Nenhum cliente, usuário, produto,
  envio ou vínculo ERP foi excluído. Registros de checkout continuam sem o
  pedido, conforme `ON DELETE SET NULL`; não foram apagados separadamente.
- Recuperação: cópia integral LOCAL TEMPORÁRIA, fora do Git, em
  `/private/tmp/zalen-order-cleanup.ISLG15ee/orders-backup.json`, arquivo com
  permissão 600 e diretório 700. Contém dados pessoais/fiscais; não imprimir,
  versionar nem enviar. Não há lixeira no app: eventual recuperação é manual,
  condicionada à disponibilidade desse arquivo temporário. Restauração não testada.
- Código concluído: retirada da promessa Pix 5% não aplicada; preço promocional
  e duas casas decimais compartilhados entre produto, relacionados, categorias
  e modelos. Política/desconto CNPJ não alterados. Glows de categoria/carrinho
  confinados à camada decorativa, sem cortar menus. Newsletter simulada
  substituída por link ao Instagram já existente; vídeo simulado removido.
- Segurança: produtos/clientes/compatibilidade verificam papel junto da leitura
  privilegiada, antes das consultas. Viewer e dados demonstrativos não expõem
  mutações; Server Actions mantêm seus próprios guards e isolamento por loja.
- Checkout: valida quantidade inteira/positiva, produto/variante ativos da loja
  e soma de linhas repetidas contra estoque; indisponibilidade retorna mensagem
  segura ao comprador. NÃO reserva nem decrementa estoque; concorrência continua
  pendente. Criação do pedido/itens ainda não é transacional.
- Payment Brick: removido fallback para status bruto quando reconciliação falha;
  tentativa começa pendente, nunca aprovada antes da validação. Testes incluem
  divergências de valor, loja, pedido, ambiente e moeda. Isso NÃO resolve a
  regressão de pedido/transação paga por eventos antigos nem toda concorrência.
- Compatibilidade: removido limite obsoleto de 31 modelos (34 no catálogo atual);
  limite de tamanho da requisição mantido e repository continua validando IDs
  por `store_id`. Erros administrativos deixam de desaparecer após cinco segundos.
- Validação do lote: TypeScript, 312 testes/64 arquivos, build, scanner de
  segredos e `git diff --check` aprovados. Testes de leitura usam mocks/SSR;
  não representam homologação de papéis em produção. Nenhuma compra, cobrança,
  reenvio Bling ou migration foi executado durante as correções.
- Próximo lote previsto naquela etapa: atualizar versões vulneráveis; já
  concluído no lote 2 acima. Homologação isolada, correção atômica de
  pagamento/pedido/estoque e conferência/reautorização Bling continuam pendentes.
- Não aprovar o app integralmente para produção, nem promover esta branch
  automaticamente. As lacunas do relatório histórico abaixo permanecem salvo
  as correções explicitamente listadas neste bloco.
- Arquivos principais: `src/modules/admin/admin-access.ts`, páginas de produtos,
  clientes e compatibilidade, `src/modules/pricing/pricing.service.ts`,
  `src/modules/payments/brick-payment-status.ts`, `src/app/carrinho/actions.ts`,
  `src/modules/catalog/catalog-price.ts` e testes de regressão correspondentes.

## Auditoria de produção e simplificação da sidebar (06/10/2026)

- Objetivo: revisar prontidão para produção sem afetar vendas reais e retirar
  números/siglas da sidebar, preservando ícones, rótulos e rotas. Não inferir
  autorização para compras, pagamentos, sincronizações, reenvios, migrations ou
  alteração de regras de negócio a partir da solicitação de revisão.
- Concluído: revisão estrutural dos fluxos críticos, leitura das telas e
  consultas agregadas de integridade/saúde. Sidebar sem contadores/siglas, com
  dois testes de regressão. Relatório:
  `docs/work-context/PRODUCTION_READINESS_AUDIT_2026-10-06.md`.
- Supabase reconectado: o plugin agora permite leitura do projeto correto
  `zalen.shop`. O bloqueio registrado na frente anterior não é mais vigente
  para estas consultas. Nenhum dado/configuração de produção foi alterado.
- Evidência principal: Bling com 121 falhas de produtos e 121 de estoque nos
  últimos sete dias, desde 01/10 às 18:00 UTC; última sincronização bem-sucedida
  em 01/10 por volta de 17:00 UTC. Conexão ativa não comprova saúde operacional.
  Há um pedido pago sem ID do ERP; não foi enviado durante a auditoria.
- Lacunas de código: checkout sem validação/reserva atômica de estoque;
  atualizações de pagamento não aprovado podem regredir pedido pago;
  reconciliação Brick pode falhar e a UI usar status bruto; pedido/itens gravados
  separadamente; leituras privilegiadas de produtos/clientes/compatibilidade
  dependem do layout sem guard junto da leitura.
- Front: produto por URL ainda anuncia Pix 5% só visual e pode exibir três casas
  decimais, apesar de a home usar componente já diferente. Categoria/checkout
  apresentaram overflow no mobile causado por glows decorativos. Também há
  newsletter apenas simulada e estados administrativos fixos enganadores.
- Validações: TypeScript, 266 testes/58 arquivos, build, scanner de segredos e
  diff check aprovados. Cobertura configurada apenas para quatro arquivos,
  não para todo o app. Auditoria de dependências continua reprovada: nove
  pacotes afetados (um crítico, sete altos, um moderado). Advisor Supabase
  aponta proteção de senhas vazadas desligada e oportunidades de desempenho.
- Integridade pontual: 22 pedidos, todos com itens e totais coerentes; nenhum
  store_id cruzado nas relações consultadas. Esses resultados não certificam
  autorização, concorrência ou o ciclo financeiro completo.
- Bloqueios de homologação: isolamento de ambiente/credenciais não comprovado;
  não há contas de teste para todos os papéis/segunda loja; compra, callbacks,
  NF-e, entrega de notificações e restauração de backup não testados ponta a
  ponta. O relatório NÃO aprova prontidão integral para produção.
- Próximo passo exato: com o responsável, conferir autorização/saúde do Bling
  e o pedido pago pendente sem reenvio cego. Preparar homologação separada;
  tratar dependências/guards, estado de pagamento, estoque/persistência e
  promessas de preço em lotes com testes. Não publicar esta branch na produção
  antes de revisão; não ampliar o redesenho antes dos riscos críticos.
- Arquivos alterados: `src/app/admin/AdminSidebar.tsx`,
  `src/app/admin/AdminSidebar.test.ts` e estes documentos de auditoria/handoff.
- Entrega deve ficar versionada e enviada em branch separada, sem merge ou
  promoção automática para produção. Conferir o hash final no histórico Git.

## Detalhe operacional de pedidos e envio manual Bling (06/10/2026)

- Objetivo solicitado: tornar uma venda existente operável pelo lojista, com
  dados para conferir a NF-e e encaminhamento manual ao Bling quando o envio
  automático estiver desligado. Este bloco é o estado vigente desta frente;
  registros anteriores de conexão/ativação não foram reconfirmados em produção.
- Concluído em código: modal central com snapshot fiscal PF/PJ, CPF/CNPJ,
  razão social, IE/isento, contato, endereço completo, modalidade/prazo, itens
  com SKU/quantidade/unitário/total, resumo financeiro e pagamento. IDs ficam
  em detalhes técnicos; descontos incorporados nos itens não são subtraídos
  novamente. A lista ganhou situação de pagamento.
- O `record` é resolvido pela loja independentemente da página/busca/filtro.
  Leitura exige acesso antes das consultas. Viewer não recebe formulários;
  owner/admin/operator continuam autorizados no servidor para cada ação.
- O formulário de envio abre com transportadora, rastreio, link e situação
  atuais. A gravação atualiza o mesmo shipment da loja/pedido e preserva as
  datas originais de postagem/entrega; pedidos cancelados não podem avançar.
- Nova ação explícita `Enviar pedido ao Bling`: confirmação obrigatória,
  somente pedido pago, não cancelado, conexão `connected`. Não ativa envio
  automático, não usa homologação, não emite NF-e nem etiqueta. Dados PJ novos
  incluem razão social e IE/indicador de isenção no contato; contatos existentes
  no ERP são preservados e precisam de conferência fiscal antes de faturar.
- Concorrência protegida por reivindicação condicional nas colunas ERP já
  existentes. Resposta inconclusiva após o POST e processo interrompido mantêm
  marcadores duráveis, bloqueando reenvio até conferência operacional no Bling.
  Nunca limpar o marcador apenas por timeout; resolver após verificar se a
  venda externa existe. Não foi criada migration nem alterada regra de preço.
- Validações locais: build de produção, TypeScript, 264 testes em 57 arquivos,
  renderização do detalhe, permissões, URLs copiáveis, isolamento de loja,
  snapshots fiscais, reivindicação e envio inconclusivo. Scanner de segredos e
  `git diff --check` passaram. Nenhuma chamada de teste criou venda real.
- A auditoria de dependências NÃO passou: 9 alertas preexistentes, incluindo
  um crítico no Next.js, sete altos e um moderado. Atualização de dependências
  não foi misturada nesta frente; deve ser tratada prioritariamente com novo
  build/testes. Não relatar o quality gate inteiro como aprovado.
- Bloqueio externo: plugin Supabase não tem permissão sobre o projeto da loja
  `xtwobxfepsdfjrtducqb`; CLI vinculada também retornou 403. Nenhum acesso a
  dados de outros projetos foi tentado. Sem variáveis Supabase locais válidas,
  a venda real e o E2E autenticado não foram verificáveis nesta sessão.
- Próximo passo exato: reconectar o plugin Supabase à organização da Zalen;
  após publicação, abrir `/admin/pedidos`, conferir o pedido real em desktop e
  mobile, conectar o Bling com a conta administradora e, por decisão do lojista,
  confirmar uma única vez o envio manual. Conferir referência/cliente/itens/total
  no ERP antes de gerar a nota. Não executar homologação para esta venda.
- Arquivos: `src/app/admin/pedidos/{page,OrderDetails}.tsx`,
  `src/app/admin/orders/actions.ts`, `src/modules/orders/order-admin-summary.ts`,
  `src/modules/orders/order.repository.ts`, `src/modules/shipping/shipment.repository.ts`,
  `src/modules/integrations/bling/orders/*` e pesquisa Bling.

## Busca pública e Mini 4 Pro (01/09/2026)

- A busca do cabeçalho agora apresenta resultados globais imediatamente por
  nome, SKU, marca e categoria, com normalização de acentos e palavras em
  qualquer ordem. O mesmo catálogo leve de prévias é usado na home e nas
  páginas de categoria, linha e modelo; o cliente pode abrir o produto direto
  da sugestão em desktop ou mobile.
- A auditoria de compatibilidade identificou exatamente três drones completos
  vinculados indevidamente ao Mini 4 Pro: dois Mini 5 Pro e um Neo 2. Somente
  esses três vínculos cruzados foram removidos; os vínculos corretos desses
  produtos com Mini 5 Pro e Neo 2 foram preservados. A leitura posterior
  confirmou que a página Mini 4 Pro contém como drone completo apenas o DJI
  Mini 4 Pro, mantendo acessórios e peças compartilhadas.
- O gerador do catálogo passou a detectar a compatibilidade de drones completos
  somente pelo nome e pela aba de origem. Referências a outros modelos dentro
  da descrição comercial não voltarão a criar vínculos cruzados em uma futura
  geração do catálogo.
- Os cards expansíveis da navegação, incluindo Baterias, deixaram de calcular a
  posição a partir do botão individual. Todos agora são centralizados pela
  largura completa da barra de categorias, evitando que o card ultrapasse as
  bordas da tela em notebooks e larguras intermediárias.
- A descrição pública de produtos agora interpreta títulos editoriais como
  `Especificações:` e `Importante:`, linhas técnicas no formato `Rótulo: valor`
  e benefícios iniciados por ✅ como blocos estruturados. Isso recupera as
  listas do catálogo mesmo quando o ERP envia linhas sem marcadores Markdown.
- A página de produto ganhou uma ação de dúvidas via WhatsApp abaixo do bloco
  de compra. A mensagem é montada por produto com nome, SKU quando disponível
  e URL direta, reutilizando o mesmo destino do botão flutuante da loja.

## Botão de atendimento no storefront (28/08/2026)

- O botão flutuante do WhatsApp deixou de ser montado somente pelo componente
  da página inicial e passou para o layout compartilhado da aplicação.
- Ele agora permanece disponível na home, categorias, modelos, produtos,
  carrinho, pedidos, conta e demais páginas públicas da loja. As rotas internas
  `/admin`, `/login`, `/auth`, callbacks internos e endpoints de verificação
  continuam sem o botão para preservar a separação entre a identidade da loja
  ativa e a identidade da plataforma Zalen Shop.
- Nenhuma configuração, credencial, integração externa ou dado persistido foi
  alterado nesta frente.

## Admin Zalen Shop padronizado (27/08/2026)

- Objetivo: reduzir a densidade técnica das 17 telas do admin e consolidar
  autenticação, loja ativa, sidebar, conta e logout em um único shell Zalen.
- Foi criado `src/app/admin/layout.tsx` com `AdminShell`; os shells próprios de
  Configurações, Bling, WhatsApp, Marketing e Mercado Pago deixaram de montar
  sidebars e cabeçalhos de conta paralelos. Logo, navegação e identidade agora
  permanecem constantes entre as telas.
- `/admin/pedidos`, `/admin/produtos`, `/admin/clientes` e
  `/admin/integracoes` são rotas reais. Links antigos `?view=` redirecionam para
  elas preservando os demais parâmetros. O `AdminDashboard` cliente antigo foi
  removido.
- Produtos, pedidos e clientes usam paginação server-side com `store_id`,
  contagem exata, busca/filtro normalizados e relações limitadas aos IDs da
  página. Compatibilidade usa a mesma paginação de produtos, 25 itens por
  página. Os tipos e utilitários compartilhados ficam em
  `src/modules/admin/admin-pagination.ts`.
- Editores são controlados por `record` e fecham com `router.replace`, mantendo
  busca, filtro e página. Em 27/08, o overlay compartilhado deixou de abrir em
  drawer lateral: todas as telas agora usam modal central amplo e responsivo,
  inclusive menu público, produtos, pedidos, clientes, compatibilidade e
  documentos legais. Os overlays tratam `Esc`, foco inicial, contenção de Tab
  e restauração de foco.
- As mutações do admin agora usam um feedback visual compartilhado: o formulário
  mostra processamento imediatamente, bloqueia reenvio e apresenta confirmação
  de sucesso ou erro em mensagem acessível. O padrão cobre compatibilidade,
  produtos, clientes, pedidos, preços, envios, documentos legais e menu público;
  Domínios, Marketing, Mercado Pago, WhatsApp e Bling preservam seus retornos
  próprios já existentes. As Server Actions cobertas deixaram de falhar
  silenciosamente em validação, permissão ou persistência.
- Em 28/08, a compatibilidade foi corrigida para nomes com barra que repetem o
  prefixo e colam o número, como `Air 2S / Air2`. O seletor agora preserva
  escolhas manuais ao adicionar sugestões, destaca as opções marcadas, mostra
  a relação exata antes do envio e serializa explicitamente esse conjunto. A
  confirmação informa quantos modelos foram vinculados. O SKU `35435` foi
  corrigido em produção de forma pontual e uma leitura posterior confirmou os
  vínculos `Air 2` e `Air 2S`, sem alterar seus demais dados.
- A visão geral agora prioriza quatro KPIs, fila e próximas ações. Produtos,
  pedidos e clientes são tabelas compactas; detalhes técnicos ficam
  recolhidos. Compatibilidade, menu público e documentos legais mantêm apenas
  um editor aberto. Loja online separa o menu das categorias do catálogo e
  oferece reordenação por botões. Configurações está agrupada em Loja, Vendas e
  Catálogo. DNS, envio e diagnósticos de pagamento ficam recolhidos.
- Os conectores compartilham o shell. O catálogo de integrações tem busca,
  filtro, status e uma ação por card. Bling mantém a operação principal visível
  e as ferramentas de diagnóstico em seções avançadas; WhatsApp e Marketing
  preservam seus serviços separados; Mercado Pago prioriza ambiente e saúde.
- Nenhuma migration, alteração de dados, dependência visual, chamada nova a
  provedor ou rota `/platform` foi introduzida.
- Validações concluídas: TypeScript, 214 testes em 49 arquivos, build de
  produção, auditoria npm com zero vulnerabilidades, scanner de segredos e
  `git diff --check`.
- A verificação visual local confirmou login carregando sem tela vazia ou
  overlay. As capturas autenticadas das 17 telas não puderam ser geradas porque
  nem o navegador isolado nem o Chrome possuíam sessão válida para localhost;
  nenhuma credencial foi lida ou transmitida. Próximo passo exato: após abrir
  uma sessão admin em `http://localhost:3000`, capturar as 17 rotas em
  1440×1000 e 390×844 e conferir item ativo, overflow, filtros, paginação,
  modal/drawers, `Esc` e restauração de foco.

## Estoque e composição do detalhe de produto (24/08/2026)

- Objetivo: confirmar se produtos sem dados físicos e estoque zero estavam
  chegando indevidamente ao carrinho e antecipar as ações de compra na página
  pública de produto.
- A auditoria somente-leitura de produção confirmou 419 produtos físicos ativos
  sem peso/dimensões, todos com estoque zero. Os 111 produtos ativos com estoque
  positivo possuem peso e as três dimensões completos; não existe atualmente
  produto comprável com dados físicos incompletos.
- O SKU `1395`, Bling `16690730980`, está ativo com saldo zero. A sincronização
  integral de estoque concluída em 24/08/2026 às 14:01 BRT consultou as 679
  variantes, retornou zero alteração e confirmou que o saldo local já coincidia
  com o Bling.
- O storefront deriva disponibilidade de `stock > 0`. Cards e detalhe bloqueiam
  as ações de compra quando o saldo é zero; o handler compartilhado também
  recusa adicionar produto indisponível. Portanto, o comportamento exibido para
  o SKU `1395` está correto.
- A descrição longa foi removida da coluna de preço/compra nos dois detalhes de
  produto. Em desktop, ela aparece abaixo da galeria à esquerda; em mobile, a
  ordem é galeria, informações/compra e descrição. Isso mantém os CTAs antes do
  conteúdo longo sem duplicar a descrição.
- Arquivos alterados: `src/components/product/ProductDetailsView.tsx` e
  `src/app/produto/[slug]/ProductDetailClient.tsx`.
- Validações: TypeScript, testes do parser de descrição, build de produção e
  inspeção visual local em 1440x1000 e 390x844 passaram. Nenhum pedido, sync ou
  dado de produção foi alterado pela validação.
- Próximo passo: publicar somente após autorização explícita e conferir um
  produto real com descrição longa no domínio comercial.

## Auditoria de dimensões Bling (em andamento seguro)

- Em 2026-08-21 foi executado o dry-run somente-leitura contra o aplicativo
  privado da Brasil Drones no Bling. Foram listados e lidos 534 produtos, sem
  erro de API e sem qualquer `POST`, `PUT`, `PATCH` ou `DELETE`.
- O contrato vigente do Bling foi confirmado pela referência oficial:
  `dimensoes.unidadeMedida` usa `0` para metros, `1` para centímetros e `2`
  para milímetros. O relatório local ignorado pelo Git está em
  `saida_bling/bling_dimensoes_dry_run.md`.
- Resultado: 98 produtos tinham medidas numéricas plausíveis (majoritariamente
  `12 x 7 x 16`) gravadas no Bling com unidade `metros`. A sincronização
  anterior as converteu para `1200 x 700 x 1600 cm` na Zalen, por isso a
  SuperFrete as rejeitava. A correção aplicada a cada um deles foi estritamente
  `unidadeMedida: 1`, mantendo largura, altura, profundidade e peso intactos.
- Há 432 produtos no Bling sem medidas físicas válidas. Eles permanecem
  bloqueados de cotação SuperFrete até receberem dados reais; nenhum valor deve
  ser inferido. Apenas 4 produtos atuais já estão seguros sem correção.
- A consulta somente-leitura ao catálogo Zalen confirmou 679 variantes
  históricas, 178 com peso e as três dimensões, 501 incompletas e 98 acima de
  500 cm. Logo, as medidas existiam no sync anterior, mas havia uma
  inconsistência de unidade e também variantes históricas que exigiam
  reconciliação após a correção no Bling. A reconciliação foi concluída em
  seguida: 86 variantes foram atualizadas, 12 já estavam corretas, não houve
  erros e nenhuma cotação de frete aberta precisou ser expirada.
- A verificação final do catálogo ativo retornou 534 produtos/variantes, 102
  com peso e dimensões completas e zero dimensão acima de 500 cm. As 432
  variantes restantes continuam sem dados físicos suficientes e não devem ser
  estimadas.
- Foram adicionados um auditor local, testes para a conversão de unidades e
  uma proteção de frete: dados físicos inválidos não caem silenciosamente no
  frete fixo. Validações desta frente: `npm test` (198 testes), `npm run lint`,
  `npm run build`, `node --check` dos scripts e `git diff --check`.
- A correção e sua reflexão no catálogo Zalen foram concluídas usando somente
  o aplicativo privado da Brasil Drones no Bling. Próximo passo operacional:
  testar uma cotação real no checkout com um dos SKUs corrigidos; depois,
  completar os dados físicos reais das 432 variantes ainda pendentes.

## Última mudança conhecida

- Em 2026-08-21 foi implementada a correção da política de frete da Brasil
  Drones. A gratuidade geral acima de R$ 500 foi removida da configuração
  versionada sem alterar o preço de contingência de R$ 49,90 nem o prazo do
  método `fixed-standard`. Uma trigger em schema privado expira imediatamente
  cotações abertas quando preço, gratuidade, prazo ou status de um método muda.

  A cotação da SuperFrete continua usando `price` como valor final cobrado,
  arredondado em centavos; `discount` e o preço informado pelo provedor ficam
  apenas no snapshot sanitizado de auditoria e não sofrem nova subtração. A
  gratuidade agora depende de todos os produtos físicos estarem elegíveis no
  ERP. Nesse caso, o checkout recebe `freeShippingReason: 'product'`, mostra
  “Frete grátis pelos produtos” e preserva o preço original da cotação como
  custo interno de referência. Carrinho misto e produto não elegível pagam a
  cotação final; a chave de cache continua separando mudanças de elegibilidade.

  O admin orienta deixar o limite por subtotal vazio quando a loja usa somente
  o ERP e não aceita mais zero como limite de gratuidade. A pesquisa SuperFrete,
  a documentação de frete e os critérios de aceite foram atualizados.

  Validações locais concluídas: TypeScript, 186 testes em 44 arquivos, testes
  dirigidos de frete/SuperFrete/Mercado Pago, build de produção, auditoria npm
  com zero vulnerabilidades e `git diff --check`. O build terminou com sucesso;
  houve apenas aviso `ENOSPC` ao gravar parte do cache local do webpack.

  A Supabase CLI foi autenticada novamente na organização correta e a migration
  `20260821165412_brasil_drones_erp_only_free_shipping.sql` foi aplicada em
  produção. Antes do push, cinco migrations de WhatsApp com o mesmo nome e SQL
  tinham somente timestamps locais/remotos diferentes; hashes do conteúdo
  compactado comprovaram equivalência e os arquivos locais foram renomeados
  para as versões remotas, sem reexecutar SQL antigo. A lista final de migrations
  ficou integralmente alinhada.

  A verificação de produção confirmou `free_over_subtotal=null`, preço R$ 49,90,
  prazo de 2 a 4 dias e zero cotação aberta do método antigo. A trigger está ativa
  em `private`, usa `security definer` com `search_path` vazio e não expõe função
  aos papéis de navegador. O SKU `1379` permanece ativo com
  `free_shipping=false`. Um sync incremental oficial do Bling foi disparado e
  terminou com sucesso: 40 produtos processados/atualizados e inventário sem
  divergência.

  Security Advisor não apontou alerta criado pela DDL; permanece o aviso global
  já existente de proteção contra senhas vazadas desativada. Performance Advisor
  continua listando avisos preexistentes de políticas RLS não inicializadas por
  `select` e políticas permissivas sobrepostas; nenhum deles foi introduzido
  pela trigger de frete. Próximo passo operacional: repetir no storefront uma
  cotação com o SKU `1379`, um carrinho misto e um carrinho integralmente elegível
  para confirmar os três textos/valores no ambiente público.

  A primeira verificação pública adicionou duas unidades do SKU `1379`, total de
  R$ 898,00, e confirmou no checkout “Frete: A calcular” e “Total parcial”, sem
  gratuidade automática pelo subtotal. A sessão de comprador disponível está
  com cadastro incompleto; o teste parou antes de transmitir ou sobrescrever
  dados pessoais. O carrinho dessa sessão permaneceu com as duas unidades para
  não apagar estado do usuário sem autorização.

- Em 2026-08-20 foi corrigida a entrada do checkout expresso com endereço
  salvo. A consulta automática de CEP repetia o endereço completo logo após a
  primeira cotação e limpava a modalidade recém-selecionada; como o CEP não
  mudava, a cotação não era refeita até o cliente clicar em “Recalcular”. O CEP
  de um endereço completo agora inicia como já resolvido, preservando o cálculo
  automático. Falhas inesperadas da Server Action de frete também encerram o
  estado de carregamento e permitem nova tentativa.

  O resumo não confunde mais frete desconhecido com frete grátis: antes de uma
  modalidade válida mostra “A calcular” ou “Calculando...” e “Total parcial”;
  “Grátis” aparece somente depois de uma opção de preço zero ter sido realmente
  retornada. O cálculo continua necessário mesmo para produto com gratuidade,
  pois valida cobertura, serviço e prazo de entrega.

  Após gerar Pix pendente, cliente autenticado agora segue para
  `/conta/pedidos/[id]?payment=pending`, onde encontra QR Code, copia-e-cola,
  botão de cópia, link oficial e vencimento devolvido pelo Mercado Pago. A tela
  atualiza o pedido automaticamente nos dois primeiros minutos e pode ser
  reaberta enquanto o pagamento estiver válido. Durante essa validade, a ação
  de gerar outra cobrança fica oculta; ela reaparece depois do vencimento ou
  quando não há instruções recuperáveis. Webhook assinado e
  reconciliação permanecem como fontes de confirmação. Checkout convidado
  mantém a Status Screen antes do acesso público temporário ao pedido.

  Validações locais concluídas: TypeScript, 183 testes unitários em 43 arquivos,
  build de produção, auditoria npm com zero vulnerabilidades, scanner de
  segredos, `git diff --check`, inspeção no navegador sem overlay/erros e dois
  E2E Playwright em Chromium desktop/Pixel 7. O navegador confirmou “A
  calcular” e ausência de “Grátis” antes da modalidade. A jornada autenticada
  real não foi executada localmente porque o dev server não possui as variáveis
  Supabase; a transição foi coberta por teste de contrato e TypeScript. Próximo
  passo operacional após a publicação: repetir uma compra Pix supervisionada
  com a conta recorrente da Brasil Drones, sem concluir uma cobrança não
  desejada.

  O commit funcional `9ed1b18` (`fix: stabilize shipping and pix checkout`) foi
  enviado ao branch `refactor/migrate-to-next` e publicado automaticamente pela
  integração Git/Vercel em 2026-08-20. O status Vercel associado ao commit foi
  `success`; `https://www.brasildroneseparts.com.br/` e `/carrinho` responderam
  HTTP 200, e `https://brasil-drones.zalenshop.com.br/carrinho` respondeu 308
  para o domínio principal. A verificação pós-deploy em navegador separado
  adicionou um produto real sem concluir pedido e confirmou “A calcular”,
  “Total parcial”, ausência de “Grátis” antes da cotação, ausência de overlay e
  zero erros de console. Os logs runtime da Vercel não puderam ser consultados
  pela CLI local porque a sessão retornou `Not authorized`; não relincar o
  projeto para contornar isso.

- Em 2026-08-20 foi implementada a revisão completa da experiência observada
  no vídeo do cliente. “Adicionar ao carrinho” agora abre um drawer global em
  home, categorias, modelos e produto; “Comprar agora” adiciona o item e segue
  diretamente para `/carrinho`. O drawer mostra frete como calculado no
  checkout, permite continuar comprando, bloqueia o scroll de fundo, prende e
  restaura o foco e funciona sem overflow horizontal em viewport móvel.

  O visitante começa o checkout diretamente em quatro etapas: Dados, Entrega,
  Envio e Pagamento. Conta, senha e OTP deixaram de ser barreira anterior ao
  pagamento. Entrar continua opcional para preencher dados salvos, e clientes
  autenticados completos preservam o checkout expresso existente.

  No servidor, checkout convidado não cria nem altera `customers` ou endereços:
  os dados ficam no snapshot imutável do pedido. Depois da criação, um cookie
  HttpOnly `SameSite=Lax`, sem PII e limitado a cinco pedidos por 24 horas,
  guarda uma capacidade aleatória. Pagamento, polling de Pix e `/pedido/[id]`
  só são liberados quando loja, pedido, chave e tentativa idempotente concluída
  correspondem no banco. Validar posteriormente o mesmo e-mail pelo Supabase
  Auth associa à conta apenas pedidos convidados sem `customer_id` da mesma
  loja. O ID do pedido isolado não concede leitura.

  Os retornos do Mercado Pago preservam o acompanhamento convidado, enquanto
  e-mails de pedido direcionam à ativação autenticada. O script de marketing
  foi ajustado para `afterInteractive`, eliminando o aviso de script em
  navegação cliente sem carregar o GTM antes do consentimento padrão.

  Validações concluídas: TypeScript, 180 testes unitários em 43 arquivos, build
  de produção, auditoria npm com zero vulnerabilidades, scanner de segredos,
  `git diff --check`, dois E2E Playwright em Chromium desktop/Pixel 7 e
  verificação independente no navegador. A jornada adicionar → drawer →
  checkout e Comprar agora → checkout passou; Axe encontrou zero violações
  WCAG A/AA no checkout e no drawer. Link de pedido sem capacidade exibiu
  recuperação genérica sem revelar o pedido. Nenhuma conta pessoal, pedido real
  ou cobrança foi usado nessa validação local.

- Em 2026-08-20 foi implementado o checkout expresso para clientes
  recorrentes. Depois que uma conta existente é validada, clientes com dados
  cadastrais e endereço completos seguem diretamente para a revisão e o
  pagamento. A tela final mostra o endereço salvo e a modalidade de envio,
  ambos com ação `Alterar`; as etapas completas continuam disponíveis quando
  faltam dados ou quando o comprador deseja fazer uma mudança. Clientes novos
  permanecem no fluxo integral de identificação, cadastro e entrega.

  As cotações de frete passam a ser solicitadas imediatamente para o cliente
  recorrente assim que carrinho e endereço ficam disponíveis. O pagamento fica
  bloqueado enquanto o frete está sendo calculado ou quando nenhuma cotação
  válida foi selecionada, evitando iniciar uma cobrança com frete ausente ou
  divergente. Após validar o OTP, os endereços da conta são carregados no
  servidor e devolvidos somente para a sessão autenticada da mesma loja.
  Nenhuma migration ou alteração de integração externa foi necessária.

  Validações locais concluídas: TypeScript, 174 testes em 40 arquivos, build
  de produção, scanner de segredos e `git diff --check`. A automação visual no
  navegador local não ficou disponível nesta sessão. O commit `c3024e4`
  (`feat: streamline checkout for returning customers`) foi enviado ao branch
  padrão; o deployment de produção `dpl_5st9qSdrAZvKujNbJ7qULAJbMkkQ` chegou a
  `READY`, recebeu os domínios públicos da Brasil Drones, respondeu HTTP 200 em
  `/carrinho` e não apresentou erros de runtime após a publicação. O próximo
  passo é repetir uma compra supervisionada, primeiro com uma conta recorrente
  e depois com uma conta nova.

- Em 2026-08-20, a primeira tentativa de pagamento após a homologação do OTP
  foi bloqueada antes de criar pedido ou chamar o Mercado Pago. A auditoria da
  tentativa registrou `shipping_quote_stale`; a cotação ainda estava dentro dos
  30 minutos de validade e preservava frete grátis. A causa foi a segunda
  consulta à SuperFrete: quando a modalidade escolhida não era reencontrada, a
  revalidação podia cair para o método fixo da loja e apresentar o conflito
  como uma falha genérica de pagamento.

  A correção mantém a validação server-side, mas não troca silenciosamente o
  provedor escolhido. Falhas ou mudanças da modalidade agora retornam uma ação
  segura de recuperação: a tentativa idempotente é descartada no navegador, o
  cache antigo é ignorado, as opções são cotadas novamente e o cliente volta à
  etapa de envio para confirmar a nova seleção. Nenhum pedido, preferência ou
  cobrança é criado nesse caminho. A telemetria passa a usar o código seguro da
  causa conhecida em vez de agrupar tudo como `checkout_start_failed`.

  Validações locais concluídas: 171 testes em 39 arquivos, TypeScript, build de
  produção e `git diff --check`. O próximo passo é publicar a correção e repetir
  a compra supervisionada com uma cotação nova.

- Em 2026-08-19 foi implementada localmente a integração transacional de
  WhatsApp por loja com Evolution API. Ela usa o provider global
  `evolution_whatsapp`, uma integração de produção por `store_id`, QR Code
  efêmero no Admin e uma fila idempotente para notificações de pedido,
  pagamento e envio. A URL e a chave global nunca entram no frontend, no banco
  ou no Git; o segredo de webhook é exclusivo por loja e criptografado no cofre
  já existente. O cliente só recebe mensagens depois de confirmar o telefone
  em "Minha conta" e optar pelas mensagens transacionais. O e-mail continua
  obrigatório no primeiro vínculo; para contas já autenticadas e com opt-in,
  o mesmo OTP também é enviado imediatamente pelo WhatsApp.

  A VPS central foi inspecionada sem expor segredos: Evolution API `2.3.7`,
  imagem `evoapicloud/evolution-api:latest`, volume persistente em
  `/evolution/instances` e instância existente `brasil_drones`. Em 2026-08-19
  ela foi vinculada pelo Admin à loja Brasil Drones sem recriação, conferida
  como `connected` e teve o webhook configurado. A pesquisa técnica está em
  `docs/integrations/evolution-whatsapp-research.md`.

  A migration `20260819210003_whatsapp_evolution_integration.sql` foi aplicada
  ao projeto Supabase de produção `xtwobxfepsdfjrtducqb`. Ela cria
  preferências/validação de contato, fila, auditoria de webhook, provider, RLS
  de service role e cron de entregas a cada cinco minutos; o provider e as
  quatro tabelas com RLS foram conferidos após a aplicação. O advisor de
  segurança não apontou regressão nesta frente; permanece apenas o aviso
  preexistente de proteção contra senhas vazadas desativada no Supabase Auth.

  `EVOLUTION_API_BASE_URL` e `EVOLUTION_API_GLOBAL_API_KEY` foram salvas como
  segredos criptografados na Vercel; a chave global também ficou disponível em
  Preview e deve ser restrita a Production antes da liberação final. Nunca
  registrar os valores dessas variáveis neste arquivo. O commit `1c5c2db`
  (`feat: add per-store WhatsApp integration`) foi enviado ao branch padrão
  `refactor/migrate-to-next`; ele inclui a correção de categoria `communication`
  e o link direto do card para a integração. As notificações foram ativadas
  para `access_code`, `order_received`, `payment_approved` e os dois alertas
  operacionais; o telefone de alerta ainda não foi definido. Validações locais
  concluídas: `npm run lint` e `npm test` (143 testes). O build compilou e
  passou no TypeScript, mas a execução nesta sessão não retornou após a etapa
  de coleta de dados; repetir `npm run build` antes de outro deploy manual.

- Ainda em 2026-08-19, o primeiro teste de confirmação de telefone falhou
  antes de enfileirar a mensagem. A causa foi a expressão regular E.164 da
  migration inicial, que escapava o `+` duas vezes e rejeitava números válidos.
  A migration `20260819223000_fix_whatsapp_phone_e164_validation.sql` foi
  aplicada no Supabase de produção e validada com um formato `+55…`. O campo de
  telefone da conta agora remove caracteres não numéricos, aceita colagem com
  ou sem código do país e exibe `(DD) 9XXXX-XXXX`. Commit `bdf5c41` enviado ao
  branch padrão; o deployment de produção correspondente ficou `READY`.

- A mesma máscara reutilizável foi aplicada ao telefone operacional da
  integração WhatsApp. O admin e "Minha conta" aceitam dígitos ou colagem em
  E.164, exibem o número nacional formatado e mantêm a normalização E.164 no
  servidor. Teste unitário em `src/lib/phone/brazilian-phone.test.ts`; commit
  `cedeb6f` enviado ao branch padrão (deployment em andamento no momento do
  handoff).

- No teste do checkout em 2026-08-19, o WhatsApp recebeu com atraso um código
  de confirmação de telefone, que pertence a outro desafio e, portanto, não
  pode validar o OTP de login emitido pelo Supabase. O serviço de login foi
  ajustado para usar a preferência de WhatsApp já verificada e com opt-in como
  critério de elegibilidade, sem exigir novamente que o vínculo `authUserId`
  esteja preenchido no mesmo registro de cliente. Assim, quando elegível, o
  mesmo OTP recém-emitido segue para e-mail e WhatsApp. As telas de conta e
  checkout agora confirmam explicitamente se o segundo canal foi enfileirado;
  mensagens genéricas de busca de conta não revelam a existência do cadastro.
  Não reutilizar códigos anteriores: sempre solicitar um novo código após o
  deploy desta correção.

- Ainda em 2026-08-19 foi corrigido um retry indevido da fila WhatsApp. Após a
  Evolution aceitar uma mensagem, o worker voltava a selecionar a linha com
  status `accepted` a cada cron de cinco minutos e reenviava o mesmo conteúdo.
  `accepted` agora é terminal para o envio; somente `queued` pode entrar no
  worker de retry, enquanto um webhook futuro pode promover o estado para
  `delivered` sem reenviar a mensagem. A entrega que já havia sido aceita na
  Brasil Drones foi marcada como `delivered` e a migration
  `20260819234000_stop_accepted_whatsapp_delivery_retries.sql` foi aplicada e
  verificada em produção: não restaram linhas aceitas/na fila e o índice de
  busca passou a cobrir somente `queued`.

- A etapa de validação de conta no checkout explica que o WhatsApp confirmado
  recebe o mesmo código do e-mail. Depois de solicitar o código, a confirmação
  é precisa: informa e-mail e WhatsApp quando a entrega complementar foi
  enfileirada, ou somente e-mail quando não há preferência elegível.

- Em 2026-08-19, um novo teste deslogado com uma conta já configurada não criou
  entrega WhatsApp. A auditoria de produção confirmou um único cliente para a
  conta, vínculo com Auth, telefone confirmado e opt-in transacional ativo; também
  confirmou integração conectada, notificações globais ativas e worker com
  respostas HTTP 200. A causa foi exclusivamente operacional: o array
  `enabledEvents` havia sido salvo sem `access_code`, mantendo apenas
  `order_received` e `operator_payment_approved`. O evento `access_code` foi
  reativado diretamente na configuração da integração Brasil Drones, sem
  alterar os demais eventos e sem disparar um OTP durante a correção. O próximo
  teste deve solicitar um código novo; a evidência esperada é uma única linha
  `customer_login` na fila, seguida de `accepted`/`delivered`, sempre com o
  mesmo OTP enviado pelo e-mail.

- A revisão final de QA do WhatsApp em 2026-08-19 encontrou e corrigiu riscos
  que ainda impediam considerar a entrega pronta: workers concorrentes podiam
  reivindicar a mesma linha; códigos permaneciam legíveis na fila; eventos
  reais `messages.update` da Evolution 2.3.7 não eram reconhecidos; números
  nacionais com DDD 55 podiam ser confundidos com código do país; o admin
  podia apagar o telefone operacional ao salvar outro campo; e telas exibiam
  estado antigo após Server Actions. A UI do checkout agora mostra os canais
  efetivamente usados, bloqueia reenvio por 60 segundos e deixa claro que o
  mesmo OTP vale no e-mail e no WhatsApp. Em "Minha conta", a pessoa vê o
  número confirmado, pode trocar o número e pode ativar ou desativar o opt-in
  sem repetir a confirmação.

  As migrations `20260819235900_harden_whatsapp_delivery_queue.sql` e
  `20260820001000_add_whatsapp_foreign_key_indexes.sql` foram aplicadas ao
  Supabase de produção. A auditoria posterior confirmou zero linha em fila ou
  processamento, zero mensagem terminal não redigida, políticas das quatro
  tabelas restritas explicitamente a `service_role`, colunas de expiração e
  trava presentes e todos os índices desta frente criados. O advisor não
  apontou problema de performance nessas tabelas; na segurança permaneceu
  somente o aviso preexistente de proteção contra senhas vazadas desativada.
  Validações locais: 158 testes em 38 arquivos, TypeScript, build de produção,
  scanner de segredos e `git diff --check` aprovados. O commit `9df60c5`
  (`fix: harden WhatsApp delivery experience`) foi publicado e o deployment de
  produção `dpl_4qKgieMSWzRj3qzUTndjnTpvy7Xi` chegou a `READY`. A inspeção
  autenticada de `/conta` confirmou número atual, consentimento marcado e as
  ações de salvar preferência e trocar número; a Vercel não registrou erro de
  runtime no deployment. O próximo passo exato é repetir uma jornada
  supervisionada com um OTP novo e confirmar o mesmo código uma única vez.

- Em 2026-08-19, os cards de produto passaram a apresentar uma etiqueta
  prioritária e visível de `Sem estoque` no canto superior da imagem, tanto em
  desktop quanto em mobile. A etiqueta substitui o aviso discreto anterior no
  rodapé da imagem; o botão de adicionar ao carrinho continua bloqueado para
  esses itens. A alteração é exclusivamente visual, centralizada em
  `ProductCard`, portanto cobre vitrines, busca e categorias sem alterar
  estoque, catálogo ou Bling. TypeScript e 140 testes foram aprovados; o build
  de produção compilou e concluiu a checagem de tipos.

- Em 2026-08-19 foi restaurada a navegação com submenus e preview visual no
  desktop, sem reintroduzir o mega-menu vazio. `Categorias` conserva seu
  dropdown compacto por clique; cada item editorial que possui filhos também
  volta a exibir seta e, no hover/foco, apresenta seus links e preview de
  produto. As categorias filhas do Bling permanecem visíveis no submenu mesmo
  se ainda estiverem sem produtos, permitindo que `Novos` e `Semi novos`
  apareçam sob `Drones`. A alteração é somente de interface e não modifica
  dados do catálogo ou do Bling. Validações locais: TypeScript, 140 testes,
  build de produção e `git diff --check` aprovados.

- Em 2026-08-19 foi corrigida a seleção da vitrine "Drones" da home. Quando
  uma seção possui categoria sincronizada, a vitrine agora usa exclusivamente
  seus vínculos de categoria e descendentes, sem complementar por palavras do
  título/descrição. Isso impedia que hélices, placas e outras peças cujo nome
  contém "drone" aparecessem como se fossem aeronaves. A categoria Bling
  `Semi novos` já possui o produto SKU `1251` vinculado; `Novos` está criada
  como filha de `Drones`, mas ainda não possui produto vinculado no Bling.
  A navegação editorial `Drones` também foi ajustada no banco da loja para
  expandir os filhos vindos do Bling, exibindo `Novos` e `Semi novos` no menu.
  Nenhum produto, preço, estoque, pedido ou categoria no Bling foi alterado.
  Validações locais: TypeScript, 140 testes, build de produção e
  `git diff --check` aprovados. A mudança de código ainda precisa de commit e
  publicação para alcançar o storefront; a alteração de navegação já está
  persistida para a loja Brasil Drones.

- Em 2026-08-19 foi simplificado o menu desktop de categorias do storefront.
  O item `Categorias` agora abre apenas por clique um dropdown compacto,
  acessível por teclado e fechado por clique externo ou `Esc`. O antigo
  mega-menu por hover, com preview de produto e coluna vazia quando a página
  não possuía produtos, foi removido. O dropdown parte somente dos itens
  editoriais da navegação, mantém filhos úteis em uma expansão curta e oculta
  ramos sem produtos. As categorias e vínculos no Bling não foram modificados
  por essa alteração de interface. TypeScript e 140 testes passaram; o build
  de produção compilou, concluiu a checagem de tipos e gerou as 21 páginas.

  Foi iniciada pelo Admin a sincronização incremental do catálogo para trazer
  uma mudança feita no Bling no produto SKU `1251` (Drone DJI Avata 2 seminovo).
  Antes do job, as categorias Bling `Novos` e `Semi novos` já existiam como
  filhas de `Drones`, mas ainda não tinham produtos vinculados no espelho. O
  job deve ser conferido até o estado final `success` antes de validar a página
  pública de `Semi novos`; não iniciar outro sync concorrente.

- Em 2026-08-19 foi removida a nuvem de tags técnicas da página pública de
  categoria. A rota não repassa mais toda a árvore de categorias sincronizada
  do Bling para renderização como chips; preserva título, contagem de produtos,
  ordenação e grade. A navegação superior e os filtros próprios continuam
  disponíveis em seus respectivos contextos. A correção não altera categorias,
  produtos, preços, estoque, pedidos ou qualquer dado no Bling. Validações
  locais: TypeScript, 140 testes, build de produção e `git diff --check`
  aprovados.

- Em 2026-08-18 foi reforçada a apresentação de descrição e imagem do
  catálogo. A normalização de conteúdo do Bling agora é compartilhada pelo
  conector e pela leitura do catálogo, de modo que registros antigos com HTML
  ou Markdown não exibam tags, ícones ou marcação literal no storefront. A
  página de produto converte esse conteúdo em títulos, parágrafos e listas
  renderizados exclusivamente como nós de texto React — nunca injeta HTML do
  ERP. Produtos sem uma imagem permanente renderizável, inclusive no Admin,
  usam agora um fallback local com fundo preto e a logo Brasil Drones, em vez
  da imagem genérica. Nenhum produto, preço, estoque, pedido ou dado no Bling
  foi alterado por esta correção. Validações locais: TypeScript, 140 testes,
  build de produção e `git diff --check` aprovados. A mudança foi publicada em
  2026-08-19 no commit `d129bbd` (`fix: render Bling catalog content safely`)
  no branch `refactor/migrate-to-next`.

- Em 2026-08-18 foi corrigida a persistência de mídia e descrições retornadas
  pelo Bling. A sincronização agora coleta todas as fotos do produto e de suas
  variações, copia URLs internas assinadas de `orgbling.s3.amazonaws.com` para
  o bucket permanente `product-images` e vincula a galeria completa ao produto.
  O download é estritamente server-side, valida hostname HTTPS, tipo, limite de
  10 MiB, timeout de 15 segundos e não segue redirecionamentos. Os caminhos no
  Storage são determinísticos por loja/produto/origem, permitindo reexecução
  idempotente sem expor a assinatura temporária. Galerias permanentes auditadas
  são preservadas e referências temporárias só são removidas depois de existir
  imagem durável.

  `descricaoCurta` agora é convertida de HTML do Bling para texto simples
  legível antes da persistência; blocos ativos como `script` e `style` são
  descartados e quebras CRLF são normalizadas. Os commits `dabe92b` e `711e5d2`
  foram publicados; o deployment produtivo final da implementação
  `dpl_79QwL3XpJvjfFjRFES4VcfZJTNKL` ficou `READY`. O produto Bling
  `16689921780` foi reprocessado com sucesso: passou de uma URL temporária para
  cinco imagens permanentes nas posições 0–4, ficou sem referência a
  `orgbling.s3.amazonaws.com`, tags HTML ou caracteres CR na descrição. A
  página pública carregou as cinco imagens reais do Storage, com dimensões
  naturais válidas e sem exibir HTML literal. A implementação local passou em
  TypeScript, 137 testes e build de produção.

- Em 2026-08-18 foi implementada a reconciliação automática de ausências do
  catálogo Bling. O job diário consulta todas as páginas de `GET /produtos` e
  só então inativa registros locais `active` cujo `external_id` não apareceu no
  snapshot. Falha de rede, resposta sem lista, ID inválido, duplicidade ou
  repetição de página encerra o job sem alterar produto algum. Produtos
  atualizados após o início da leitura também são preservados para não competir
  com o sync incremental/webhook. A auditoria fica em `sync_jobs` com
  `job_type = product_reconciliation` e em
  `store_integrations.settings_json.productReconciliation`.

  A rota interna protegida é
  `/api/jobs/bling/products/reconcile`; a migration
  `20260818193356_bling_product_reconciliation_schedule.sql` a agenda para
  06:15 UTC (03:15 BRT). Os testes locais cobrem snapshot paginado, página
  repetida e falha parcial sem inativação. TypeScript, 132 testes, build,
  scanner de segredos, `git diff --check` e auditoria npm sem vulnerabilidades
  altas/críticas passaram. O commit `ae28884` foi publicado e o deployment de
  produção `dpl_G67m9vZFmYBN6UAGBv4JG1r6yyBo` ficou `READY`; a rota respondeu
  corretamente `401` sem o segredo interno. A migration foi aplicada ao
  Supabase de produção e `zalen-bling-product-reconciliation` está agendado
  para `15 6 * * *` (06:15 UTC / 03:15 BRT). O histórico de migrations local e
  remoto está alinhado. Os Advisors não apontaram regressão: permanecem o aviso
  global conhecido de proteção contra senhas vazadas e avisos de performance
  preexistentes sobre FKs/políticas.

  Antes dessa migration, os três timestamps divergentes do histórico local de
  migrations foram comparados ao schema remoto e alinhados aos registros já
  aplicados (`20260721104839`, `20260724173855` e `20260813114549`), sem rodar
  SQL ou alterar dados. `supabase migration list --linked` ficou sem
  divergências.

- Em 2026-08-18 foi reparado o vínculo das imagens do lote legado da Brasil
  Drones. O Bling devolvia as mídias internas como URLs S3 assinadas e
  temporárias; elas expiraram e fizeram Admin e storefront exibirem o fallback.
  O artefato auditado de julho ainda continha 91 imagens públicas permanentes
  para 72 produtos identificados pelos IDs reais do Bling. A restauração foi
  executada em uma única transação e alterou somente `product_images`, sem tocar
  em produtos, variantes, preços, estoque, pedidos ou categorias.

  A quantidade de produtos com imagem permanente passou de 597 para 645 e as
  referências temporárias restantes caíram de 53 para 5. Os cinco produtos
  restantes não pertencem ao conjunto aprovado; outros 29 não possuem linha de
  imagem. O código do repositório agora descarta URL não renderizável antes de
  montar a galeria. A validação no domínio público encontrou 64 imagens do
  Storage entre 75 imagens renderizadas, quatro fallbacks legítimos e zero
  imagem quebrada. No Admin, os produtos citados na falha — FPV Controller 3,
  DJI Neo 2, HUB Flip, HUB Mini 5 Pro e controle Mavic — carregaram as imagens
  reais, também sem erro no console. O reparo reproduzível está em
  `scripts/catalog/restore-brasil-drones-legacy-images.mjs`.

- Em 2026-08-18 o catálogo de produtos do Admin passou a ter paginação real.
  A tela renderiza 50 produtos por página por padrão, permite alternar para
  100 e calcula 14 ou 7 páginas, respectivamente, para os 679 produtos atuais.
  Os controles anterior/próxima agora são funcionais, o intervalo exibido é
  informado no rodapé e qualquer alteração em busca, categoria, origem, status
  ou tamanho da página retorna à primeira página. A implementação passou em
  TypeScript, 126 testes em 30 arquivos, build de produção e
  `git diff --check`.

- Em 2026-08-18 foi concluído o reparo das imagens temporárias do catálogo
  legado. A API do Bling devolvia mídia interna como URLs S3 assinadas com
  `AWSAccessKeyId`, `Expires` e `Signature`; a sincronização antiga persistiu
  esses endereços como se fossem permanentes. Havia 78 produtos nesse estado,
  76 URLs já expiradas, 39 produtos ativos e 36 ativos com estoque.

  O commit `6399b7b` centralizou a detecção dessas URLs e passou a descartá-las
  tanto no adapter server-side quanto no componente visual antes da primeira
  renderização. O deployment produtivo
  `dpl_4qUsSHMWrkpWjSCVe7UtM9GDCW9i` ficou `READY`. A auditoria encontrou 25
  correspondências únicas por nome normalizado com produtos do catálogo
  permanente e zero correspondências ambíguas. Uma transação atômica removeu
  25 linhas temporárias e copiou 63 imagens permanentes do Storage para esses
  25 produtos, sem alterar produtos, variantes, estoque, preços ou pedidos.

  Restaram 53 produtos legados com a referência temporária preservada apenas
  para auditoria; 24 estão ativos e com estoque. No storefront, eles recebem o
  fallback local antes de qualquer requisição ao S3. A verificação final
  confirmou 679 produtos, 679 variantes, 594 ativos, 597 produtos com imagens
  permanentes e 1.488 linhas permanentes. O navegador confirmou zero imagens
  quebradas, zero URL temporária no DOM, fallback local carregado e nenhuma
  mensagem de erro no console.

- Em 2026-08-18 o aviso público de desconto PJ recebeu espaçamento responsivo
  compatível com as duas linhas do cabeçalho desktop. Em telas `xl`, a faixa
  agora começa abaixo do menu fixo de categorias; em tablet/mobile preserva o
  deslocamento menor do cabeçalho de uma linha.

- Em 2026-08-18 foi corrigido o contraste dos seletores nativos de categoria e
  ordenação nas páginas públicas de modelos e categorias. Os controles agora
  declaram esquema de cores escuro e opções com fundo escuro/texto branco,
  evitando texto branco sobre o menu nativo claro observado no macOS. A
  alteração passou em TypeScript, 123 testes e build de produção.

- Em 2026-08-18 foi corrigida a causa de o Admin exibir apenas seis produtos:
  as consultas de variantes, imagens e categorias enviavam os 679 UUIDs em um
  único `.in()`, excediam o limite da URL do PostgREST e acionavam silenciosamente
  o catálogo de demonstração. As relações agora são consultadas em lotes de 100,
  e produção nunca mais substitui uma falha real por dados mockados; o painel
  mostra indisponibilidade explícita.

  O sync Bling deixou de apagar galerias auditadas e passou a rejeitar URLs
  assinadas/temporárias de `orgbling.s3.amazonaws.com`. O script seletivo
  `scripts/catalog/restore-brasil-drones-storefront-assets.mjs` foi criado com
  dry-run e trava de autorização. O plano auditado contém 599 produtos, 1.425
  imagens permanentes no Storage e 818 vínculos de compatibilidade, sem tocar
  em produtos, variantes, preços, estoque, pedidos ou categorias. Executar a
  restauração real somente depois que o commit protetor estiver em produção.
  O commit foi publicado no deployment produtivo
  `dpl_397ofhJpmmBBB8iqPuzdsWTWiAFK`, que ficou `READY`, e então a restauração
  foi executada em 12 transações idempotentes. A verificação final confirmou
  599 produtos, 1.425 imagens, 572 produtos com galeria, 818 vínculos e zero
  URL não permanente nesse conjunto. Os 80 produtos anteriores ao novo
  catálogo foram preservados; 40 continuam ativos e 37 deles possuem estoque
  positivo. Eles não pertencem ao artefato auditado e, por isso, não tiveram
  suas imagens substituídas automaticamente.

  O storefront agora ordena itens disponíveis antes dos esgotados, bloqueia
  compra sem estoque e troca imagens inválidas por fallback local. O menu móvel
  é opaco, fixo, rolável e bloqueia o scroll do fundo; os filtros mostram 12
  categorias inicialmente e oferecem busca/expansão; as empresas do Grupo GG
  usam carrossel horizontal compacto no mobile. Admin e configuração Bling
  foram simplificados com seções recolhíveis e sem rótulos técnicos de
  Supabase/Mock para o lojista.

  Validações concluídas: TypeScript, 123 testes em 29 arquivos, build de
  produção, scanner de segredos, `git diff --check` e teste responsivo local.
  O teste visual confirmou página com conteúdo, sem overlay/erro de console,
  nenhuma imagem quebrada após fallback, menu móvel opaco e filtro limitado.
  No domínio comercial, o Admin autenticado passou a carregar 679 produtos
  reais (594 ativos), sem fallback de demonstração. A integração Bling de
  produção permanece `connected`, com envio automático ligado; catálogo e
  estoque registraram `success` em 18/08/2026 às 11:00 e 11:01 BRT.

- Em 2026-08-17 foi recuperada e concluída a sincronização incremental do
  catálogo Bling da Brasil Drones. A investigação nos erros de runtime da
  Vercel mostrou que um delta grande de produtos excedia o limite de 300 s e
  deixava jobs em estado `running`. O client Bling agora tem limite de resposta
  de 20 s, a sincronização pagina o delta, persiste um cursor de retomada e
  atualiza categorias somente na primeira página. As gravações de produtos já
  resolvidos usam concorrência limitada de três, preservando o ritmo de leitura
  da API Bling. Os commits publicados foram `c3e9165`, `6cbdafc`, `e4eb56b` e
  `ca16715`; o deployment produtivo final `dpl_AwGXDeMmgjLisv6KxYdsPsNT1zKd`
  ficou `READY`.

  A execução manual percorreu 14 páginas, atualizou 555 registros e terminou
  às `2026-08-17T17:34:14Z`; o último lote atualizou 36 produtos sem erro e o
  estado da integração ficou `success`. Uma página intermediária registrou uma
  falha transitória entre 40 itens (39 atualizados); o diagnóstico mantido no
  resumo do job foi deslocado pelos itens posteriores e não conservou o ID
  daquele item. Os 679 produtos e 679 variantes ligados ao Bling continuam
  presentes no catálogo. A sincronização de estoque executada em seguida
  processou as 679 variantes às `2026-08-17T17:36:26Z`, com zero alterações e
  zero erros. A Vercel não registrou erro de runtime no endpoint de catálogo
  nos 30 minutos posteriores à correção.

  Próxima melhoria operacional recomendada: preservar diagnósticos de erro
  independentemente do limite de itens recentes e não avançar `last_sync_at`
  quando qualquer página incremental tiver erro. Isso permitirá reprocessar
  precisamente um item transitório sem repetir o catálogo inteiro.

- Em 2026-08-13 foi concluída a carga auditada de imagens do MundoDrone para o
  novo catálogo da Brasil Drones. Dos 599 produtos, 581 tiveram página/galeria
  compatível; 572 passaram pela auditoria visual e receberam 1.425 imagens
  únicas no bucket público `product-images`, sob o prefixo exclusivo
  `bling/brasil-drones/catalogo-2026-08/`. O app privado da Brasil Drones enviou
  somente `midia.imagens.imagensURL` ao Bling. A API aceitou os 572 produtos e
  terminou sem erro pendente; amostras de duas e sete imagens foram confirmadas
  diretamente no painel, preservando a primeira imagem como principal. O campo
  `imagensURL` é `writeOnly` no OpenAPI, por isso o `GET` de produto não serve
  para conferir as URLs enviadas. Dezoito produtos sem correspondência segura e
  nove com imagem principal inválida permaneceram sem imagem. A função
  temporária usada apenas na cópia ao Storage foi neutralizada com resposta 410
  e exigência de JWT; nenhum segredo foi versionado.

- Em 2026-08-12 foi preparado o novo catálogo da Brasil Drones a partir de
  `Catalogo_Bling_por_Modelo_Editavel (1) (4) (1).xlsx`. As abas por modelo são
  a fonte de quantidade e categoria: 600 linhas de origem resultam em 599
  produtos físicos, porque os códigos `12918` e `3345436` descrevem o mesmo
  DJI RC 2 e foram mesclados. A colisão real do código `593` foi resolvida:
  o cabo Mavic 3 preserva `593` e o braço dianteiro esquerdo Mini 3 usa
  `593-MINI3-DE`. A carga deve preservar o estoque das abas por modelo: 504
  unidades, distribuídas em 111 produtos positivos; os demais ficam em zero.
  O pipeline usa exclusivamente credenciais `BLING_CUSTOMER_*` do app privado
  da Brasil Drones, recusa o token global da Zalen, valida o OpenAPI oficial
  vigente, verifica código antes de criar e não envia GTIN, imagens ou custo.
  As categorias ausentes `Mini SE`, `Mavic 2` e `Mavic Platinum` serão criadas
  na mesma autorização antes dos produtos. A execução real foi concluída pelo
  app privado `Brasil Drones Parts GPT`: 599 produtos criados, zero produtos
  existentes, zero erros de produto e zero conflitos de código. O depósito
  `Geral` foi selecionado por ser o único ativo que considera saldo. Foram
  criados 111 balanços positivos e os outros 488 produtos permaneceram em
  zero, totalizando 504 unidades. A conferência posterior via API não encontrou
  divergência de saldo nem erro de estoque. O produto Mini 3 corrigido foi
  criado com o código `593-MINI3-DE`; o código `593` permaneceu no cabo Mavic 3.
  As credenciais privadas ficam somente no `.env.local`, com permissão `0600`,
  e não foram registradas neste handoff ou nos logs versionados.

- Em 2026-08-12 foi corrigido o roteamento do admin no host central. Uma sessão
  autenticada que acessava `app.zalenshop.com.br/admin` não era redirecionada ao
  subdomínio da loja e, por isso, a resolução de storefront a tratava como host
  reservado e exibia “Loja não encontrada”. A proxy agora encaminha o admin do
  host central para `brasil-drones.zalenshop.com.br/admin`, preservando path e
  query. A resolução de domínios próprios permanece encaminhada pelo resolver
  server-side. Os testes de host/store passaram; o typecheck completo estava
  bloqueado por erros pré-existentes em um arquivo não rastreado da frente de
  catálogo, fora desta correção.

- Em 2026-07-24 foi identificada a origem do uso elevado de Fluid Active CPU:
  três jobs internos chamavam funções da Vercel a cada 10 minutos mesmo sem
  venda, pagamento pendente ou webhook. Eram 432 invocações HTTP por dia em
  estado ocioso. A migration
  `20260724200310_optimize_internal_job_schedules.sql` torna o worker Bling e a
  reconciliação Mercado Pago condicionais à existência de trabalho e reduz a
  sincronização incremental geral do Bling para uma vez por hora. As rotas do
  Bling também passam a revalidar o cache somente quando houve alteração
  processada. A expectativa em repouso é cair de 432 para cerca de 24
  invocações diárias, redução aproximada de 94%. A migration foi aplicada ao
  Supabase de produção `zalen.shop` (`xtwobxfepsdfjrtducqb`); a inspeção
  confirmou os três jobs ativos, os comandos condicionais, o fallback horário e
  os dois índices parciais de fila. No primeiro ciclo após a mudança, às
  20:10 UTC, os jobs de webhook Bling e reconciliação Mercado Pago concluíram
  com `0 rows`; os logs da Vercel no mesmo intervalo confirmaram zero
  invocações HTTP.
- Em 2026-07-24 foi implementada a política nativa de desconto automático para
  contas PJ, sempre isolada por `store_id`. A lista `PJ empresa` agora possui
  ativação, percentual e política promocional. O preço explícito da variante
  prevalece; na ausência dele, a regra percentual compara com a promoção e
  cobra o menor preço sem acumular descontos. O frete permanece separado e não
  recebe o percentual.
- O cadastro público permite escolher PF/PJ. PJ informa responsável, CNPJ,
  razão social e inscrição estadual/isento antes do envio do código; o perfil
  empresarial só é persistido após a confirmação do e-mail. A elegibilidade
  usa CNPJ matematicamente válido e dados fiscais completos, sempre consultados
  no servidor. Contas existentes podem completar ou trocar os dados PJ em
  `/conta`. Conflitos de e-mail/CNPJ retornam mensagens genéricas e não
  permitem assumir cadastro de outro usuário.
- Carrinho, checkout e pedido preservam snapshots de preço público, percentual,
  economia e preço final. A cotação de frete inclui a impressão digital da
  política de preço, invalidando prévias antigas após mudança administrativa.
  Mercado Pago recebe itens no preço final em `additional_info.items` e envio
  separado; Bling recebe preço final por item e nenhum desconto PJ global,
  evitando duplicidade.
- O Admin ganhou `/admin/configuracoes/precos`, com ativação e percentual de
  zero a 100% (maior que zero quando ativo), exemplo de cálculo e política
  “melhor preço”. Catálogo e produto mantêm preço público/SEO e apenas exibem
  aviso do benefício quando a regra estiver ativa.
- A migration `20260724171944_add_automatic_pj_discount.sql` foi aplicada com
  sucesso ao Supabase `zalen.shop` (`xtwobxfepsdfjrtducqb`). A conferência
  posterior confirmou a Brasil Drones com percentual `10.00`, política
  `best_price` e `automatic_discount_enabled = false`. Portanto, a estrutura
  está pronta sem alterar preços reais. O rollback operacional é manter ou
  voltar essa chave para desativada no Admin.
- A implementação passou em `npm run lint`, `npm test` (112 testes em 27
  arquivos), `npm run build` e `git diff --check`. Próximo passo exato após o
  deployment: validar PF com a regra desligada, ativar 10% por uma janela
  controlada, autenticar uma conta PJ de homologação, confirmar carrinho com
  produto de R$ 100/R$ 90 e frete inalterado, concluir uma compra e conferir
  Mercado Pago + Bling antes de manter a regra ativa para a Brasil Drones.
- O commit funcional `76f0a5e` foi enviado ao remoto. O primeiro Quality Gate
  passou em TypeScript, testes e build, mas a auditoria do npm apontou alertas
  recém-publicados nas dependências do Next. A correção compatível atualizou o
  Next para `16.2.11`, Fast URI para `3.1.4` e fixou overrides seguros para
  PostCSS `8.5.23` e Sharp `0.35.3`, sem usar o downgrade incompatível sugerido
  por `npm audit fix --force`. A auditoria de produção passou com zero
  vulnerabilidades; `npm run lint`, os 112 testes, `npm run build`, o scanner
  de segredos e `git diff --check` também passaram novamente. O primeiro
  rerun do CI (`30116966133`) parou no `npm ci` Linux porque o npm do macOS
  havia removido do lockfile as entradas raiz opcionais de `@emnapi/core` e
  `@emnapi/runtime`; as duas entradas multiplataforma foram restauradas com as
  mesmas versões `1.11.2` já declaradas. Uma nova instalação limpa confirmou
  ambas no nível raiz, preservou o lockfile e manteve a auditoria zerada. O
  Quality Gate `30117136356` concluiu integralmente verde no commit `c5d525c`,
  e o deployment produtivo `dpl_Hw26iDQvCqVMc1MSxWMA253g8wDN` ficou `READY`.

- Em 2026-07-21 foi concluída a limpeza controlada dos pedidos históricos de
  teste da Brasil Drones. Antes da exclusão havia 34 pedidos; a transação
  preservou explicitamente `BD-167498` e `BD-647495` e abortaria se qualquer
  outro candidato tivesse pagamento aprovado ou ID externo no ERP. Foram
  removidos 32 pedidos sem pagamento aprovado e sem vínculo externo. A
  verificação posterior confirmou somente os dois pedidos validados, ambos
  `paid`, `synced` e com os IDs Bling `26384566933` e `26386477388`; não ficaram
  órfãos em itens, tentativas/transações de pagamento ou envios.
- Em 2026-07-21 foi concluída a ativação controlada do menu público de modelos
  da Brasil Drones. A ação administrativa em
  `/admin/configuracoes/compatibilidade` habilitou os 38 itens preparados em
  `storefront_navigation_items`: 8 linhas raiz e 30 modelos filhos. A consulta
  de produção confirmou todos os 38 registros ativos, e o domínio comercial
  passou a exibir Linha Lito, Flip, Neo, Mini, Air, Avata, Mavic e Phantom. A
  página pública `/modelos/linha/air` foi validada com 18 produtos compatíveis.
- O navbar também foi corrigido para não cortar os submenus: a navegação
  horizontal completa fica disponível a partir de 1280 px com overflow
  visível; em larguras menores a loja usa o menu móvel, que preserva a
  hierarquia de linhas e modelos sem comprimir ou ocultar opções. A alteração
  passou em TypeScript, 25 arquivos/104 testes, build de produção, scanner de
  segredos e `git diff --check`. O commit `e5802a4` foi publicado; o Quality
  Gate `29841695861` ficou verde e o deployment produtivo
  `dpl_FB6xFE238A5e4HHBvXXtwvNz5tez` ficou `READY`, com os aliases comerciais
  ativos. A validação final no domínio comercial confirmou as oito linhas no
  navbar largo e, em tela menor, o menu móvel com linhas e respectivos modelos.
- Em 2026-07-21 o caminho produtivo multi-store do webhook do Mercado Pago foi
  publicado e salvo no painel como
  `/api/webhooks/mercado-pago/<store_id>/production`. A simulação assinada ainda
  retornou `401` mesmo após sincronizar a assinatura atual no ambiente de
  produção e concluir o redeploy `dpl_A6tToUbihERJdpodEzP3qGpKEsN6`. A causa
  foi isolada na opção de tolerância do SDK Node 3.1.0: a documentação e o
  provedor enviam `ts` Unix em segundos, mas essa opção o interpreta como
  milissegundos. O HMAC continua validado pelo SDK e a janela anti-replay de
  cinco minutos passou a ser aplicada separadamente, normalizando segundos ou
  milissegundos. A correção foi publicada no commit `e9234eb`, passou em 25
  arquivos/104 testes, TypeScript, build, scanner de segredos e
  `git diff --check`; o CI `29838817155` ficou verde e o deployment produtivo
  `dpl_HgotDQDJSN9kbHo7M1siiYwhToau` ficou `READY`. A nova simulação oficial
  assinada do pagamento `168939464233` retornou HTTP 200 no painel, e o mesmo
  POST 200 foi confirmado nos logs da Vercel no endpoint contextualizado.
- O primeiro CI após esse patch revelou que o npm do runner Linux ainda
  exigia `@emnapi/core@1.11.2` e `@emnapi/runtime@1.11.2` no nível raiz do
  lockfile. As duas dependências transitivas foram declaradas como opcionais e
  fixadas nessas versões, com metadados e integridades confirmados no registry,
  para tornar o `npm ci` reproduzível entre macOS e Linux. Uma nova instalação
  limpa local, 24 arquivos/100 testes, TypeScript, build e varredura de segredos
  passaram. O GitHub Actions `29836267798` concluiu integralmente verde e o
  deployment `dpl_3rC7VD3pWXkcjmmpJRYRqHiaVXTw` ficou `READY` antes do redeploy
  exclusivo de variável citado acima.
- Em 2026-07-21 o domínio comercial `brasildroneseparts.com.br` foi associado e
  ativado pela Zalen/Vercel. No hPanel Hostinger, o apex passou a usar os dois A
  records exatos informados pela Vercel (`216.198.79.1` e `64.29.17.1`) e `www`
  passou a usar o CNAME dedicado da associação. A propagação pública foi
  confirmada: `https://www.brasildroneseparts.com.br/` responde HTTP 200 com
  certificado válido e o storefront Brasil Drones & Parts; o apex responde 308
  para `www`. O subdomínio `brasil-drones.zalenshop.com.br` permanece como
  fallback administrativo/público da plataforma.
- O `package-lock.json` foi regenerado com npm 11.6.2 para incluir dependências
  opcionais `@emnapi/*` ausentes que bloqueavam `npm ci` no GitHub Actions.
  A instalação limpa, TypeScript, build, 24 arquivos/99 testes, cobertura,
  varredura de segredos e `git diff --check` passaram localmente. A auditoria
  com nível de bloqueio alto passou; permanecem duas ocorrências moderadas do
  PostCSS interno do Next, cuja correção automática sugeriria downgrade
  incompatível para Next 9 e não deve ser aplicada.
- Em 2026-07-21 o primeiro checkout completo de produção após a ativação foi
  concluído com sucesso. O pedido `BD-647495` (`269ad7a4-3eae-4532-8670-8162f17fa1e4`)
  ficou `confirmed`, pagamento `paid`, total R$ 5,00 e frete R$ 0,00. O envio
  automático ao ERP terminou `synced`, sem erro, com ID externo
  `26386477388`; o fulfillment permanece `unfulfilled`, aguardando a operação
  normal de separação e expedição.
- Em 2026-07-21 a área pública do pedido deixou de mencionar o Bling enquanto
  aguarda expedição. Para pedidos pagos sem rastreio, o cliente agora vê apenas
  “O rastreio será disponibilizado assim que o pedido for enviado.”; nomes de
  ERP permanecem restritos ao backend e ao admin.
- Durante o deployment dessa mensagem, uma consulta pública vazia de resolução
  de loja expôs uma inconsistência do fallback da primeira loja. O repositório
  agora usa o contexto estático somente quando o slug conhecido
  `brasil-drones` retorna vazio ou erro; qualquer slug desconhecido continua
  bloqueado. A seleção do hostname também prioriza o domínio público solicitado
  e normaliza listas de proxy. URL e chave pública do Supabase na Vercel foram
  alinhadas com o par local validado, sem registrar valores.
- O storefront público foi revalidado com catálogo real. A URL direta do pedido
  não abriu na sessão de navegador usada na checagem final porque aquela sessão
  pertencia a outra conta autenticada e não listava o pedido; o vínculo correto
  do comprador foi preservado no banco. A suíte passou com 24 arquivos e 99
  testes, além de TypeScript e `git diff --check`. O deployment final é
  `dpl_eZnVMedngPnYwJiXFeb3rAmLYFk3` e ficou `READY`.
- Em 2026-07-21 foi corrigida em produção a regra de frete grátis por produto
  sincronizado do Bling. O contrato oficial `ProdutosDadosDTO.freteGratis` foi
  mapeado para a nova coluna `products.free_shipping`, criada pela migration
  `20260721104332_add_product_free_shipping.sql`. O valor ausente assume
  `false`.
- A cotação continua consultando o provider e preserva modalidade,
  transportadora, prazo e preço original nos metadados, mas cobra zero quando
  todos os itens físicos do carrinho forem elegíveis. Carrinho misto permanece
  com frete pago. A elegibilidade participa da chave do cache e é revalidada
  server-side antes do pedido.
- O produto Bling `16676393579` (`PRO-TP`) foi marcado como elegível após a
  confirmação do lojista. O endpoint de sincronização manual não foi usado
  porque a sessão administrativa disponível não tinha vínculo com a Brasil
  Drones; as próximas sincronizações e webhooks já preservam o campo oficial.
- A validação real no checkout da Brasil Drones retornou PAC, SEDEX, Mini
  Envios, Jadlog e Loggi como `Grátis`, mantendo os respectivos prazos. As
  cinco cotações foram persistidas com preço `0.00`, marca de frete grátis e
  preço original. O total do produto de teste permaneceu R$ 5,00.
- O deployment de produção `dpl_2tn3SCYwPUqLoQnPrpNAyxgZgKSr` ficou `READY`.
  A suíte completa passou com 23 arquivos e 95 testes, além de lint, build e
  `git diff --check`.
- O Security Advisor não apontou regressão da migration; permanece apenas o
  aviso já conhecido de proteção contra senhas vazadas desativada. Os avisos
  de performance existentes são dívida anterior e não foram ampliados por esta
  coluna.
- Ainda em 2026-07-21, o envio de código por e-mail foi recuperado com a
  configuração válida do Resend em produção e confirmado por envio com status
  `sent`; nenhum segredo foi registrado neste handoff.

- Em 2026-07-20 o envio automático de pedidos ao Bling foi ativado somente para
  a Brasil Drones (`orderSend.enabled = true`), depois da criação/cancelamento
  controlado do pedido `BD-167498`. O painel e o banco confirmaram a trava
  ligada; novos envios continuam condicionados a pagamento aprovado, SKU
  existente e idempotência por pedido/ID externo.
- A chave de criptografia de integrações foi rotacionada sem indisponibilidade.
  Os três registros criptografados existentes — Bling produção e Mercado Pago
  teste/produção — foram recriptografados e validados somente com a chave nova.
  A chave anterior foi removida da Vercel e do ambiente local. Uma sincronização
  real de 77 saldos Bling terminou com sucesso após a rotação.
- A conta Bling Drones Brasil está corretamente conectada como cliente OAuth do
  aplicativo público criado pela Zalen. O endpoint oficial de homologação só
  aceita a empresa/conta criadora do aplicativo; por isso o erro Bling de
  empresa divergente não é falha operacional da loja cliente. O painel passa a
  explicá-lo como “Conta cliente (OK)” e não renova token nesse caso.
- Ainda não foi recebido webhook Bling. O cron incremental e o processador de
  pendências permanecem ativos a cada 10 minutos e foram aceitos como
  contingência temporária. A configuração e o teste do webhook devem ser feitos
  posteriormente na conta Bling criadora do aplicativo Zalen.
- A conta criadora foi confirmada na interface do Bling como Bza Soluções em
  Tecnologia LTDA, com o cadastro do aplicativo Zalen Shop aberto. Após
  autorização explícita, o servidor `Zalen Shop Produção` foi salvo em
  `https://app.zalenshop.com.br/api/webhooks/bling`; a persistência foi
  confirmada após recarregar a página. Estoques e produtos v1 estão ativos para
  criação, atualização e exclusão. Pedidos de venda foi desligado após aparecer
  ativo além do escopo suportado; fornecedores de produtos também está inativo.
  O painel Zalen ainda mostra zero webhooks recebidos, como esperado antes de um
  novo evento real; cron incremental, estoque e filas permanecem sem erro.

- Em 2026-07-20 foi concluída a homologação controlada do envio de pedidos no
  Bling real. A correção publicada resolve previamente o contato por documento,
  cria-o quando ausente, resolve os produtos por SKU e envia `contato.id` e
  `produto.id`, como exigido pelo `POST /pedidos/vendas`.
- O pedido pago histórico `BD-167498` foi enviado uma única vez e criado no
  Bling com ID `26384566933`, número de venda `73` e referência de loja
  `BD-167498`. Foram conferidos cliente, SKU `PRO-TP`, quantidade 1, preço
  histórico de R$ 10,00 e total de R$ 22,16. O registro continha observação
  explícita para não faturar nem expedir e foi alterado para `Cancelado` na
  interface autenticada do Bling após a validação.
- A Zalen persistiu o vínculo com `external_erp_sync_status = synced`, sem erro.
  O deployment de produção do commit `d4e3f9e` ficou `READY`. A suíte completa
  passou (21 arquivos, 87 testes), além de lint, build, checagem de segredos e
  `git diff --check`. A trava automática permaneceu desligada durante esse teste
  e só foi ativada após as validações posteriores registradas acima.

- Em 2026-07-20 foi auditada ao vivo a integração Bling da Brasil Drones. O
  admin Zalen mostrou `connected`, ambiente `production`, sync incremental de
  77 produtos/variantes/saldos e 56 categorias ERP, sem erro. No Bling, a conta
  está em teste Cobalto com módulos de produtos e pedidos acessíveis; a
  instalação pública `Zalen Shop` aparece autenticada e possui recursos de
  leitura e gerenciamento de produtos e pedidos de venda.
- Durante essa auditoria, a trava `orderSend.enabled` permanecia desligada. O último envio registrado em
  2026-07-13 terminou em erro, `BD-167498` não existia na listagem de pedidos do
  Bling durante aquela auditoria e nenhum pedido externo foi criado. O painel também
  mostrou zero webhooks recebidos, pendentes ou com erro.
- A homologação oficial falhava no primeiro `GET produtos` com
  `request_failed`, mesmo após renovar o token. A auditoria encontrou ausência
  de `enable-jwt: 1` nas chamadas autenticadas dos clientes operacional e de
  homologação, embora o fluxo OAuth já enviasse o header. A correção foi
  aplicada nos dois clientes e coberta por testes de regressão; o envio
  automático não deve ser ligado antes do deployment e do novo teste manual
  controlado.

- Em 2026-07-16 foi implementado o autosserviço de domínio próprio por loja,
  protegido por `DOMAIN_SELF_SERVICE_ENABLED` e allowlist. Owner/admin pode
  cadastrar um domínio já adquirido, copiar os registros DNS retornados pela
  Vercel, acompanhar propriedade/DNS/SSL, verificar, ativar, trocar o principal
  e remover apenas a associação com o projeto. Operador e viewer permanecem em
  modo leitura. Token e IDs da Vercel são exclusivamente server-side e o client
  nunca envia `force`.
- As migrations `20260716193747_custom_domain_self_service`,
  `20260716193934_custom_domain_fk_indexes` e
  `20260716194351_defer_empty_domain_verification_cron` foram aplicadas ao
  Supabase `xtwobxfepsdfjrtducqb`. Elas criam `store_domains`,
  `store_domain_events`, RLS sem acesso `anon`, unicidade global, ativação
  transacional, auditoria e o job de verificação a cada cinco minutos. O cron
  só faz a chamada HTTP quando existe domínio pendente com verificação vencida;
  as tabelas estão vazias e a rota ainda não existe no deployment atual, então
  não há chamada 404 periódica antes da publicação.
- A resolução pública agora diferencia localhost, `lvh.me`, subdomínio Zalen e
  domínio externo ativo. Host externo desconhecido ou pendente retorna 404 e
  nunca abre a Brasil Drones. O hostname principal alimenta SEO, feed e URLs
  públicas; variantes e domínios antigos recebem redirect 308, preservando path
  e query. `/admin` em domínio próprio passa pelo resolvedor central e termina
  no subdomínio administrativo da loja.
- A integração oficial da Vercel está documentada em
  `docs/integrations/vercel-domains-research.md`. O recurso permanece desligado,
  sem token/IDs configurados, sem domínio real cadastrado e sem deployment. O
  piloto planejado continua sendo `www.brasildrones.com.br`, somente depois do
  bloqueio de pagamento descrito abaixo ser resolvido.

- Em 2026-07-16 a autenticação e a área do cliente foram simplificadas para a
  experiência da loja. A tela de entrada deixou de exibir a coluna institucional
  “Conta do comprador”, regras PF/PJ e explicações sobre o painel Zalen; agora
  apresenta apenas logo, e-mail, código de acesso e criação de cadastro. O
  resumo da conta também passou a falar somente de pedidos, pagamentos e
  entregas. A autenticação por código e os redirecionamentos permanecem iguais.

- Em 2026-07-16 foi revisada a estrutura responsiva compartilhada do admin. A
  navegação lateral fica fixa a partir de 1280 px e pode ser recolhida para uma
  coluna de ícones; abaixo disso ela vira um drawer. A preferência de largura é
  persistida no navegador e o conteúdo acompanha a transição. Cards e grids
  compartilhados agora aceitam encolhimento com
  `min-width: 0`, painéis laterais empilham antes de comprimir o conteúdo e
  tabelas largas mantêm rolagem horizontal dentro do próprio módulo.
- Formulários de envio, domínios, pagamentos e navegação da loja foram ajustados
  para não deixar inputs, selects ou colunas implícitas aumentarem a largura da
  página. `npm run lint` e `npm run build` passaram antes da revisão preventiva
  final; devem ser executados novamente antes de publicar. O preview local está
  em `http://localhost:3012`, sem novo deployment nesta etapa.

- Em 2026-07-16 foi concluída a auditoria e correção de integridade do admin.
  O dashboard agora calcula faturamento, ticket médio, série temporal e consumo
  de clientes apenas a partir de pedidos com `payment_status = 'paid'`; valores
  pendentes permanecem em fila separada. A distribuição de categorias deixou
  de usar percentuais fixos e passa a derivar os valores dos itens de pedidos
  pagos e dos vínculos reais de produto-categoria.
- As ações que criam clientes e os endpoints operacionais do Bling passaram a
  exigir função operacional (`owner`, `admin` ou `operator`); OAuth e
  homologação exigem `owner` ou `admin`. A interface também desabilita essas
  operações para leitor e quando a origem exibida é mock/indisponível. O admin
  não exibe mais perfil, notificações, meios de pagamento ou domínio próprio
  como se fossem configurações persistidas quando não são.
- Foi aplicada ao projeto Supabase de produção a migration
  `20260716143538_harden_admin_data_integrity`. Ela fixa o `search_path` dos
  dois gatilhos apontados pelo advisor, mantém inativos os 38 links de modelos
  até o deploy seguro e cria a restrição que impede novos pedidos sem pagamento
  de avançar para processamento, envio ou entrega. A validação posterior
  confirmou zero links de modelo ativos e o `search_path` vazio nos dois
  gatilhos.
- Há um único pedido histórico já enviado com pagamento pendente. Ele foi
  preservado: não é seguro inferir se o correto é confirmar o pagamento ou
  reverter a expedição. Um operador deve resolver esse registro no processo
  operacional; depois disso, validar a restrição do banco se desejar remover o
  estado `NOT VALID`.
- O Security Advisor agora só aponta a proteção contra senhas vazadas do
  Supabase Auth como desativada. Essa opção precisa ser habilitada no painel do
  projeto, pois não há alteração de schema ou de código que a substitua.

- O navbar público da Brasil Drones foi reorganizado em duas faixas: a superior
  concentra logo, busca, conta e carrinho; a inferior concentra somente a
  navegação de categorias. A fonte continua sendo `storefront_navigation_items`,
  portanto visibilidade, ordem e submenus seguem controlados pelo admin. As
  páginas de categoria e compatibilidade por modelo receberam espaçamento para
  o novo cabeçalho fixo. Nos submenus de desktop, a lista de subcategorias é
  acompanhada por uma prévia navegável de produto do catálogo. Sem acesso local
  ao Supabase, o fallback preserva linhas e modelos a partir de
  `drone-model.definitions.ts`; em produção a configuração salva pela loja tem
  prioridade. Esta alteração ainda não foi publicada.

- A logo do storefront Brasil Drones foi atualizada no asset
  `src/assets/logo brasil.svg` e enviada ao Git no commit `8533a5e`. Se a
  produção ainda exibir a logo antiga, verificar se o deploy em produção está
  apontando para esse commit/branch e se há cache/CDN servindo o asset anterior.

- Foi implementada a base de compatibilidade por modelo DJI para Brasil Drones,
  separada das categorias técnicas do Bling. As migrations de produção
  `20260713230351_add_drone_model_compatibility.sql` e
  `20260713230504_add_drone_model_foreign_key_indexes.sql` criaram tabelas
  com RLS para linhas, modelos e vínculos produto-modelo; foram semeadas oito
  linhas e 31 modelos. Não houve alteração de produto, categoria técnica,
  preço, estoque ou dados no Bling.
- A navegação do storefront recebeu suporte a rotas internas seguras e foram
  preparados os destinos `/modelos/[slug]` e `/modelos/linha/[slug]`, além da
  tela administrativa `/admin/configuracoes/compatibilidade`. As sugestões são
  derivadas de nome/SKU e ficam em revisão; apenas vínculos confirmados por um
  operador aparecem no storefront.
- Os 38 itens de menu por modelo foram propositalmente desativados pela
  migration `20260713230806_defer_model_navigation_until_storefront_deployment.sql`.
  O handoff vigente bloqueia novo deploy até a validação de pagamento em
  produção; isso evita expor itens de menu antes do código de rotas estar
  publicado. Os atalhos anteriores Baterias e Master Airscrew foram mantidos
  visíveis. Após um deploy seguro, o admin permite ativar todos os itens por
  meio do comando protegido “Ativar menu de modelos”, que permanece bloqueado
  enquanto não houver ao menos uma compatibilidade confirmada.

- Foi implementado localmente um Status Screen de Pix para o checkout. Depois
  de criar um Pix pendente, o cliente permanece na tela de pagamento com o
  componente oficial do Mercado Pago e um contador de dois minutos. Nesse
  período, o servidor confere o pagamento a cada quatro segundos, respeitando
  autenticação, vínculo do pedido e rate limit. Quando o pagamento é aprovado,
  a tela confirma e encaminha automaticamente ao pedido.
- A consulta curta do checkout é uma melhoria de experiência e não substitui o
  webhook. O webhook continua sendo a fonte assíncrona para atualização
  definitiva, inclusive quando o cliente fecha a página.
- O detalhe do pedido não deve mais mostrar um aviso de pagamento pendente
  quando a transação já estiver confirmada.
- A publicação desta mudança foi deliberadamente suspensa até restaurar a
  configuração segura de produção do ambiente de deploy e validar novamente a
  assinatura de webhook. Não publicar uma nova versão antes dessa etapa.
- A auditoria de 2026-07-13 confirmou que o `vercel env pull` não deve ser
  usado para inferir que um segredo de produção está vazio: a CLI omite valores
  sensíveis ao baixá-los. A presença de uma variável no arquivo temporário não
  prova o seu conteúdo.
- Foram restauradas na Vercel, sem publicar deployment, as configurações com
  fonte local validada: Supabase, `APP_URL`, OAuth do Bling, chave de
  criptografia de integrações, Resend, fallback de produção do Mercado Pago e
  uma nova chave de hash do rate limit. Os valores não foram registrados aqui.
- A validação de API confirmou as credenciais locais de Supabase e o token de
  produção de Mercado Pago antes da restauração.
- O callback OAuth de produção do Mercado Pago foi salvo na Vercel. A auditoria
  do painel do provedor confirmou tentativas de `payment.updated` respondidas
  com `401`, o que mantém como causa ativa a assinatura de webhook ausente ou
  divergente no deployment vigente.
- A tela de configuração de webhooks confirma que o ambiente de produção tem
  uma assinatura secreta própria. O seu valor não foi copiado para arquivos,
  logs ou documentação e ainda precisa ser salvo como
  `MERCADO_PAGO_WEBHOOK_SECRET_PRODUCTION` na Vercel.

- A função persistente de rate limit foi corrigida pela migration
  `20260711165710_fix_security_rate_limit_timestamp.sql`.
- A migration foi aplicada ao Supabase de produção e uma chamada real retornou
  `allowed = true`.
- `RATE_LIMIT_HASH_SECRET` foi configurado na Vercel para produção.
- O deployment de produção do commit `e8e9a5a` está `READY`.
- Falhas de infraestrutura do rate limit na consulta de CEP agora são enviadas
  ao Sentry somente com código operacional seguro.
- A cotação de frete passou a validar apenas o CEP de destino, que é o único
  dado usado pelo cálculo. O endereço completo continua validado antes da
  criação do pedido.
- A validação completa do endereço agora usa campos obrigatórios explícitos e
  aceita complemento vazio, evitando bloqueio antes do Mercado Pago.
- O Payment Brick também exige `www.mercadolibre.com` para frame e verificações
  de segurança executadas pelo SDK. A CSP global deve permitir esse host apenas
  em `connect-src` e `frame-src`, mantendo `script-src` restrito ao SDK oficial.
- O boleto falhava ao criar o pagamento porque o backend descartava o endereço
  validado do pedido. O payload agora envia `payer.address` com CEP, rua,
  número, bairro, cidade e UF, como exigido pelo endpoint `/v1/payments`.
- O `entityType` do Payment Brick é sempre inicializado como `individual` ou
  `association`, inclusive no sandbox, sem voltar a pré-preencher CPF/CNPJ,
  nome ou endereço nos cartões de teste.
- O conector agora persiste os dados de instrução de boleto retornados pelo
  Mercado Pago: código de barras, linha digitável quando disponível, referência,
  vencimento e URL externa. A página do pedido permite copiar o código para
  pagamento manual, mas não cria arquivo, PDF ou boleto local: o documento é
  aberto somente pela URL oficial retornada pelo Mercado Pago.
- O deployment de produção `dpl_E4Mf3FSYHC8euP4C3RukyHnsiy7U` do commit
  `0cdf2f9` está `READY` e foi associado ao domínio
  `brasil-drones.zalenshop.com.br`.
- Auditoria de 2026-07-11 do conector Mercado Pago: a validação de entrega de
  webhooks em produção permanece pendente. O diagnóstico detalhado e quaisquer
  dados operacionais sensíveis devem ficar fora de documentação versionada.
- Foi preparada localmente uma homologação manual de pedido para a conta Bling
  operacional. Ela permanece separada do disparo automático: exige owner/admin,
  confirmação explícita e um pedido Zalen já pago; registra `testMode` no job e
  inclui o aviso “não faturar / não expedir” nas observações do Bling. Nenhum
  pedido externo foi enviado durante essa preparação.
- O painel de homologação Bling agora aceita o número visível do pedido ou o
  UUID interno. O erro `order_not_found` observado ao informar `BD-167498`
  ocorreu porque a primeira versão consultava somente `orders.id`; a resolução
  passa a usar `orders.order_number` quando a referência não é UUID, sempre
  filtrada pela loja ativa.
- A árvore de categorias de linhas/modelos DJI foi criada no Bling usando
  exclusivamente o app privado da Brasil Drones. Foram incluídas 38 categorias:
  `Flip` e as linhas Lito, Neo, Mini, Air, Avata, Mavic e Phantom, com seus
  respectivos modelos. A criação retornou zero erros e não alterou produtos,
  estoque, preço ou as categorias técnicas existentes.
- A automação idempotente está em
  `scripts/bling/create-brasil-drones-model-categories.mjs`; o callback OAuth
  separado está em `capture-and-create-bling-model-categories.js`. Os scripts
  exigem as variáveis de ambiente exclusivas do app do cliente e não aceitam as
  credenciais globais da Zalen Shop. O resultado e o mapa local de categorias
  ficam em `saida_bling/`, que é ignorado pelo Git.
- Produtos no Bling mantêm uma categoria principal. As linhas/modelos não devem
  substituir as categorias técnicas como Braços, Câmeras ou Frames. Para o
  menu estilo Mundrone filtrar todas as peças compatíveis com um drone, o
  catálogo Zalen precisará de uma relação própria de compatibilidade por modelo.
- A tela administrativa de compatibilidade foi ajustada para usar caixas de
  seleção agrupadas por linha, em vez de um seletor múltiplo que dependia de
  `Cmd` no macOS. Cada modelo selecionado pode ser removido individualmente,
  toda a seleção pode ser limpa e uma sugestão pode ser adicionada ou usada
  como substituta. O detector também reconhece referências abreviadas com barra,
  como `Air 3 / 3S`, como compatibilidade com ambos os modelos.
- Em 2026-07-15 foram consultados exclusivamente os SKUs
  `BDP-AIR3S-BRACO-TRASEIRO-DIREITO-L060` e
  `BDP-AIR2S-HELICE-GERAL-L072`. Os vínculos já estavam corretos: o braço tem
  Air 3 e Air 3S, e as hélices têm somente Air 2S. Nenhuma alteração direta de
  dados foi necessária.

## Objetivo atual

Publicar de forma controlada a nova jornada de carrinho e checkout convidado e
repetir uma compra supervisionada em ambiente seguro. O resultado esperado é
concluir pagamento sem OTP inicial, preservar o checkout expresso autenticado e
recuperar o pedido convidado após validar o mesmo e-mail.

## Em andamento

A nova jornada de carrinho e checkout convidado está validada localmente e
aguarda publicação explícita. A validação não criou pedido, preferência ou
cobrança no Mercado Pago e não usou dados pessoais reais.

A reconciliação automática está publicada e agendada em produção. Ela não foi
disparada manualmente: a primeira execução diária deve registrar
`product_reconciliation` com snapshot completo e zero inativações para o
catálogo atual de 556 itens ativos.

A correção `enable-jwt: 1`, a resolução de referências de contato/produto e a
rotação segura de chave estão publicadas. A homologação de pedido criou e depois
cancelou o Bling `26384566933`; `BD-167498` está sincronizado sem erro. O envio
automático está ligado somente para a Brasil Drones.

O deployment de produção vigente é anterior à implementação de confirmação
visual de Pix. A conciliação periódica pode atualizar pedidos que não receberam
o webhook em tempo real, mas não oferece a experiência imediata do checkout.

A configuração de pagamentos em produção continua bloqueada até a restauração
controlada dos segredos por ambiente e a validação de entrega autenticada do
webhook.

O catálogo de modelos no banco está pronto e já possui vínculos manuais
confirmados pontuais; o menu público permanece inativo. O próximo operador deve
revisar as sugestões na tela de compatibilidade depois que o código estiver
publicado; não deve criar vínculos automáticos em massa apenas pelo nome da
peça.

O deployment funcional de produção do commit `43ce6cb` está `READY`; o redeploy
`dpl_EGmmuwnQ4BmugPjzX5nFr3Su2zCk` carregou a chave nova com a janela temporária
de fallback. Os registros foram recriptografados, a chave anterior foi removida
e o próximo deployment deve confirmar a configuração final sem fallback. Os
scripts locais não rastreados e não relacionados devem continuar preservados.

O autosserviço de domínios está publicado e o primeiro piloto real foi concluído
com DNS, SSL, storefront e redirecionamento validados. As credenciais continuam
exclusivamente server-side e a habilitação permanece restrita à allowlist.

## Próximo passo exato

0. Publicar o deployment da jornada convidada e executar uma compra supervisionada
   primeiro em sandbox: confirmar criação única do pedido, pagamento Pix/cartão,
   retorno em `/pedido/[id]`, ativação da conta com o mesmo e-mail e associação
   do pedido em `/conta/pedidos/[id]`. Um pagamento real exige confirmação
   operacional explícita antes da cobrança.
1. Após 06:15 UTC do dia seguinte, conferir o último `sync_jobs` de
   `product_reconciliation`: status `success`, snapshot completo e nenhuma
   inativação inesperada. Se houver erro, investigar o código seguro sem repetir
   a baixa manualmente.
2. Acompanhar o próximo pedido novo pago da Brasil Drones e confirmar que o
   webhook produtivo permanece HTTP 200 e que o pedido foi criado uma única vez
   no Bling, com `external_erp_sync_status = synced`.

### Pendências paralelas já registradas

0. Resolver manualmente o pedido histórico que está como enviado sem pagamento
   confirmado; registrar a decisão operacional antes de validar integralmente a
   restrição `orders_fulfillment_requires_payment`.
1. Gerar um único segredo de cron e atualizar, na mesma operação, os valores
   `CRON_SECRET` e `INTERNAL_JOB_SECRET` na Vercel e o segredo
   `zalen_cron_secret` do Vault do Supabase, caso a rotação coordenada ainda não
   tenha sido concluída fora deste handoff.
2. Preservar a `notification_url` contextualizada por loja e ambiente em cada
   pagamento e manter somente os tópicos efetivamente processados pelo conector.
3. Depois do deploy seguro do código de compatibilidade, abrir
   `/admin/configuracoes/compatibilidade`, revisar os modelos sugeridos por
   produto e salvar apenas os vínculos confirmados. Só então usar “Ativar menu
   de modelos”. Não recategorizar produtos já classificados tecnicamente no
   Bling.

## Bloqueios e dúvidas

Não há bloqueio técnico conhecido para domínio, checkout produtivo, webhook de
pagamento ou envio automático ao Bling. O próximo pedido real deve ser
acompanhado como observação pós-lançamento. Nenhum código ou credencial deve ser
compartilhado no handoff.

O acesso ao projeto Supabase correto foi restabelecido. A troca coordenada do
segredo de cron continua condicionada à validação dos ambientes da Vercel e não
deve expor o valor em terminal, código ou documentação.

## Validação

- A otimização dos jobs passou em `npm run lint`, `npm test` (115 testes em 28
  arquivos), `npm run build`, `npm run security:audit` com zero
  vulnerabilidades, scanner de segredos e `git diff --check`. O Advisor de
  segurança não apontou regressão da migration; permaneceu apenas o aviso global
  já conhecido de proteção contra senhas vazadas desativada. O Advisor de
  performance não apontou falha nos índices novos; os avisos exibidos pertencem
  a FKs e políticas preexistentes, fora desta frente.
- O commit funcional `ae61b36` foi enviado ao remoto. O Quality Gate
  `30122794357` concluiu todas as etapas com sucesso e o deployment produtivo
  `dpl_HQBPwXJAi652C1i5i7B7oUb9tjSN` ficou `READY`.
- A correção JWT do Bling passou em 84 testes distribuídos em 20 arquivos,
  `npm run lint`, `npm run build` e `git diff --check`. Os testes novos validam
  `enable-jwt: 1` no cliente operacional e na sequência de homologação.
- O autosserviço de domínios passou em `npm run lint`, `npm test` (82 testes em
  18 arquivos), `npm run build`, `git diff --check` e no scanner de segredos.
  O build confirmou as novas rotas `.well-known`, job e resolvedor
  administrativo.
- `npx supabase migration list --linked` terminou sem divergências após
  reconciliar as versões locais de 11 e 13 de julho e aplicar as três migrations
  de domínio. A inspeção do catálogo confirmou RLS ativo, zero privilégio
  `anon`, leitura `authenticated` por política, escrita/RPC por `service_role`,
  FKs compostos e cron ativo a cada cinco minutos.
- O Security Advisor não apontou alerta novo para domínios; permanece somente o
  aviso global de proteção contra senhas vazadas desativada. O Performance
  Advisor deixou de apontar FKs sem índice nas tabelas novas; os avisos restantes
  nelas são apenas índices ainda não usados porque não existem registros.
- `npm run security:audit` não encontrou vulnerabilidade alta/crítica. Há duas
  ocorrências moderadas de PostCSS dentro do Next; a correção automática
  sugerida exigiria `--force` e downgrade incompatível para Next 9, por isso não
  foi aplicada.

- A correção de integridade do admin passou em `npm run lint`, `npm run
  test:unit` (53 testes em 13 arquivos) e `npm run build`. A migração foi
  aplicada e verificada no Supabase de produção sem expor dados sensíveis.
- Documentação obrigatória do projeto e o handoff foram relidos antes da alteração.
- A interface de compatibilidade compilou e a checagem de TypeScript passou
  com `npm run lint`; a suíte Vitest passou com 53 testes. O build de produção
  também compilou e concluiu a validação de TypeScript via `npm run build`.
- A chamada direta de `consume_security_rate_limit` falhava antes da migration
  com erro de tipo e passou depois, retornando `allowed = true`.
- `npm run lint` passou.
- Testes de rate limit, CEP e frete passaram: 16 testes em 3 arquivos.
- `npm run build` passou. O Next utilizou o fallback WASM para SWC local, sem
  impacto no resultado do build.
- Testes de input de cotação, frete, CEP e rate limit passaram: 18 testes em 4
  arquivos.
- `npm run lint` e `npm run build` passaram novamente após a correção da
  cotação.
- Testes de endereço, cotação, frete, CEP e rate limit passaram: 20 testes em
  5 arquivos.
- `npm run lint` e `npm run build` passaram após a correção do complemento.
- A implementação local do acompanhamento de Pix passou em `npm run lint`,
  `npm test` (44 testes) e `npm run build`. O build utilizou o fallback WASM
  local conhecido para SWC e terminou com sucesso.
- A preparação do envio manual de homologação Bling passou no teste dedicado
  de mapeamento (2 testes), em `npm run lint` e em `npm run build`; o build
  usou o fallback WASM local conhecido. Não houve chamada externa ao Bling.
- A correção de referência de pedido passou em 49 testes, `npm run lint` e
  `npm run build`. A validação de produção confirmou `BD-167498` como pago por
  Pix em produção, ainda sem ID externo Bling; nenhum envio foi disparado pelo
  diagnóstico.
- A captura de produção posterior mostrou a CSP bloqueando explicitamente
  `https://www.mercadolibre.com` em `connect-src` e `frame-src`, origem usada
  pelo Payment Brick para segurança. O ajuste foi mantido restrito a esse host.
- O deployment de produção `dpl_DsGNoGZftFze51LiTA4TNbUo5yub` do commit
  `3ffaf07` ficou `READY`. A resposta HTTPS de `/carrinho` confirmou
  `www.mercadolibre.com` nas diretivas `connect-src` e `frame-src`.
- A captura de console seguinte mostrou bloqueios explícitos do script de
  componente em `https://http2.mlstatic.com` e da telemetria em
  `https://api.mercadolibre.com/tracks`. Ambas as permissões adicionais foram
  mantidas no escopo estrito do Payment Brick.
- O deployment de produção `dpl_7drvtibNjaVKmzQMPYYLKyT74Q4B` do commit
  `6b0b679` ficou `READY`. A resposta HTTPS de `/carrinho` confirmou
  `http2.mlstatic.com` em `script-src` e `connect-src`, além de
  `api.mercadolibre.com` em `connect-src`.
- O SDK público do Payment Brick foi inspecionado para cobrir os meios sem
  depender de tentativa e erro: Pix e boleto usam a API principal já permitida,
  enquanto cartão usa `api-static.mercadopago.com` e os hosts `secure-fields`
  de produção e sandbox. Os payloads de Pix e boleto já têm testes que asseguram
  a ausência de token, emissor e parcelas de cartão.
- O deployment de produção `dpl_D2BQxqezzjm5ko14d6zig9jZ7ipZ` do commit
  `27b98b8` ficou `READY`. A resposta HTTPS de `/carrinho` confirmou
  `api-static.mercadopago.com`, `secure-fields.mercadopago.com` e
  `secure-fields-stg.mercadopago.com` em `connect-src`. Os testes de CSP,
  payload de Pix/boleto/cartão e conector passaram: 11 testes em 3 arquivos.
- A tentativa de cartão posterior foi salva como erro técnico sem dados
  pessoais. A documentação oficial foi relida: o e-mail do Brick em teste deve
  ser um e-mail comum diferente do vendedor, não um usuário de teste. O ajuste
  remove a injeção de e-mail de teste, não pré-preenche CPF/CNPJ no Brick de
  sandbox e impede o fallback do documento salvo em cartões de sandbox.
- O deployment de produção `dpl_9dkYsStvnphxq5FGZuSEtiLGo43x` do commit
  `4194e84` ficou `READY`. Os testes de CSP, payload de cartão/Pix/boleto e
  conector passaram: 12 testes em 3 arquivos; `npm run lint` e `npm run build`
  também passaram.
- O commit funcional `745836e` passou nos testes de payload e conector do
  Mercado Pago: 12 testes em 2 arquivos. `npm run build` e `npm run lint`
  passaram; o build usou o fallback WASM já conhecido para SWC local.
- O deployment de produção `dpl_C11LitsEu9YD9ivA1BZGE3C4LpVe` chegou a
  `READY` com o commit `454e3e5`, que contém a correção funcional `745836e`.
- O commit funcional `12c989f` passou nos testes de payload e conector do
  Mercado Pago: 12 testes em 2 arquivos. `npm run lint` e `npm run build`
  também passaram; o build usou o fallback WASM já conhecido para SWC local.
- O deployment de produção `dpl_27w5qbDkCJ7vD9GX91geqtFiwdki` chegou a
  `READY` com o commit `231ca62`, que contém a correção funcional `12c989f`.
- A implementação de compatibilidade por modelo passou em `npm run lint`,
  `npm run test:unit` (52 testes em 13 arquivos) e `npm run build`. O build
  local utilizou o fallback WASM conhecido para SWC e terminou com sucesso.
- As migrations de modelo foram aplicadas ao projeto Supabase `zalen.shop`.
  A validação posterior confirmou 8 linhas, 31 modelos, zero vínculos de
  produto e 38 itens de navegação adiados. A auditoria de segurança não apontou
  alerta novo das funções adicionadas; a auditoria de performance confirmou os
  índices das duas novas chaves estrangeiras.

## Decisões de continuidade

### Catálogo Brasil Drones no Bling privado (12/08/2026)

- O catálogo novo continua com 599 produtos derivados de 600 linhas da planilha
  `Catalogo_Bling_por_Modelo_Editavel (1) (4) (1).xlsx`; a duplicidade do código
  `593` foi resolvida anteriormente e o lote foi importado no app privado
  `Brasil Drones Parts GPT`, nunca no conector global da Zalen Shop.
- Os saldos foram relidos no único depósito ativo `Geral` (`14889026859`) e
  conferem exatamente com a planilha: 504 unidades, sem divergência por SKU
  antes ou depois dos lançamentos de custo.
- Dos 596 GTIN/EAN preenchidos na fonte, 591 foram aceitos pelo Bling. Cinco
  permaneceram vazios: SKUs `35435`, `37672`, `3923783`, `3243` e `32324`.
  O painel confirmou que os prefixos `638` e `852` não são válidos no GS1;
  os dois últimos códigos também falham no dígito verificador. Não corrigir nem
  inventar esses GTINs sem uma nova fonte válida.
- A planilha contém preço de custo em 116 produtos. A API de estoque aceitou o
  custo nos balanços, mas esse valor não alimenta o campo de fornecedor padrão.
  Como não havia fornecedor cadastrado e o app privado não tem escopo para criar
  contatos, foi criado pelo painel o contato técnico `Fornecedor não informado
  - estoque inicial Brasil Drones`.
- Foram criados 116 vínculos produto-fornecedor padrão via
  `/produtos/fornecedores`. A auditoria final confirmou 116 de 116 custos
  exatamente iguais à planilha, zero erro de API e zero divergência.
- Scripts adicionados: `scripts/bling/update-brasil-drones-commercial-data.mjs`,
  `scripts/bling/sync-brasil-drones-supplier-costs.mjs` e os respectivos
  capturadores OAuth. Eles recusam a credencial global e usam somente variáveis
  `BLING_CUSTOMER_*`.
- Relatórios locais estão em `saida_bling/`, incluindo
  `novo_catalogo_relatorio_dados_comerciais.md`. Esses artefatos não devem
  conter tokens nem ser tratados como substitutos da planilha original.
- A coleta das imagens do MundoDrone foi concluída em 13/08/2026 conforme o
  registro acima. As 27 pendências de imagem devem ser tratadas apenas após
  revisão manual ou nova fonte confiável.

### Navegação e catálogo público por categorias Bling (13/08/2026)

- A árvore de categorias Bling já está espelhada no Supabase da Brasil Drones,
  incluindo as linhas Lito, Neo, Mini, Air, Avata, Mavic e Phantom e seus
  modelos. O menu público deve manter apenas as raízes editoriais; os filhos são
  gerados em leitura a partir dessa árvore, evitando a manutenção duplicada no
  admin da Zalen.
- A migration `20260810191356_source_storefront_subcategories_from_bling.sql`
  foi aplicada em produção. Ela vinculou as oito raízes de modelo aos slugs do
  Bling, removeu 35 cópias manuais de filhos e cadastrou os modelos ausentes
  Mini SE, Mavic 2 e Mavic Platinum sem IDs fixos.
- O código local gera os submenus a partir das categorias cujo `external_id`
  começa com `bling:`, preserva ordem/visibilidade das raízes e encaminha
  modelos para as páginas de compatibilidade. O admin informa quantas
  subcategorias de cada raiz são gerenciadas pelo Bling.
- A auditoria encontrou 435 produtos no catálogo Supabase: 355 pertencem ao
  lote novo de 599 e 80 são registros antigos. Portanto, o menu pode ser
  publicado, mas o catálogo público ainda não reflete integralmente o Bling.
- O dry-run da reconciliação canônica confirmou 599 produtos, 504 unidades,
  599 categorias principais, 818 vínculos de compatibilidade, 572 produtos com
  imagem e 1.425 imagens. A reconciliação canônica ampla não foi executada; ela
  substitui vínculos e imagens e inativa os 80 registros antigos, portanto
  continua exigindo autorização explícita para essa troca integral.
- O reconciliador versionado usa apenas os artefatos produzidos pelo app privado
  Bling da Brasil Drones e recusa qualquer dependência do app global da Zalen.
  Comandos: `npm run catalogo:brasil-drones:loja:dry` e, após autorização,
  `npm run catalogo:brasil-drones:loja:sync`.
- Em 13/08/2026, a auditoria de produção confirmou 435 produtos no Supabase:
  395 ativos, 40 em rascunho e 355 pertencentes ao lote novo de 599. O botão
  antigo de reprocessamento completo atingiu o timeout de 300 segundos da
  Vercel antes de processar qualquer item; o job órfão foi encerrado com o erro
  operacional `product_sync_request_timeout`.
- O sincronizador completo foi alterado para processar uma página de até 40
  produtos por requisição. O admin coordena as páginas sequencialmente e soma
  as métricas, evitando o timeout sem mudar o fluxo incremental ou o
  reprocessamento unitário. Como a fila de webhooks também usa a trava de
  produtos, o admin aguarda e repete páginas que encontrem um job unitário em
  andamento. O job unitário não relê mais todas as categorias do Bling; isso
  reduz sua duração e libera a trava rapidamente.
- Cada página completa consulta os detalhes individualmente, mas agrupa os
  saldos dos produtos em uma única chamada a `/estoques/saldos`. Isso remove
  dezenas de chamadas redundantes por lote sem alterar os saldos gravados.
- As leituras de detalhes usam no máximo três requisições simultâneas e mantêm
  início espaçado em 400 ms. A taxa continua limitada a 2,5 chamadas por
  segundo, mas a latência de rede deixa de bloquear toda a página.
- O painel Bling aceita um ID numérico para reprocessamento pontual. Isso permite
  corrigir falhas isoladas sem repetir todas as páginas do catálogo.
- O produto de teste já existe no Bling e na loja: SKU `PRO-TP`, preço R$ 5,00,
  estoque 9, ativo e com frete grátis. O Mercado Pago de produção e o envio
  automático ao Bling estão conectados. O pedido pago `BD-647495`, de R$ 5,00,
  já foi sincronizado com sucesso ao Bling, confirmando o fluxo de pedido.
- A sincronização paginada de produção foi concluída em 16 páginas. A comparação
  exata contra os 599 IDs retornados pela importação confirmou 599 presentes e
  599 ativos, sem ID ausente e sem item do lote em rascunho. O catálogo da loja
  agora possui 679 registros vinculados ao Bling: 639 ativos e 40 rascunhos
  antigos, mantidos separados do lote novo.
- O único item inicialmente ausente, Bling `16690733656`, SKU `825`, foi
  reprocessado pontualmente e criado como ativo, com categoria `Mini 3`, imagem
  e saldo sincronizado. O último sync de produto terminou com sucesso em
  `2026-08-13T13:35:34.307Z`.
- O storefront de produção foi validado com o produto `PRO-TP` no carrinho:
  subtotal R$ 5,00, frete grátis e total R$ 5,00. Não foi criada uma nova compra
  em nome do cliente; o próximo teste real deve usar os dados e o pagamento do
  próprio operador. Ao aprovar o pagamento, o serviço chama automaticamente o
  envio do pedido ao Bling.
- As mudanças de sincronização estão publicadas no deployment de produção
  `dpl_CzDiCbwrUSAzV6VoYrxUn2w6t7Fp`, com o commit `a153895`. Antes da publicação,
  lint, build e a suíte completa passaram: 120 testes em 29 arquivos.

### Higienização de descrições Mundrone no Bling privado (21/08/2026)

- Foi criado o fluxo OAuth `catalogo:brasil-drones:descricoes:*`, exclusivo do
  app privado da Brasil Drones. Ele recusa credenciais do conector global da
  Zalen Shop e valida o OpenAPI oficial antes de qualquer alteração.
- A auditoria leu os 534 produtos atualmente retornados pela API do Bling e
  encontrou 178 produtos com referência textual a `Mundrone` em
  `descricaoCurta` e/ou `descricaoComplementar`.
- A correção substituiu somente as referências de marca e domínio por `Brasil
  Drones & Parts` e `brasildroneseparts.com.br`. Os PATCHes não enviam nome,
  SKU, preço, custo, saldo, categoria, marca, GTIN ou imagens.
- A primeira execução atualizou e verificou 146 produtos, mas uma instabilidade
  de rede deixou 32 requisições sem confirmação. A retomada reauditoriou os 534
  produtos, identificou 31 pendências reais e atualizou/verificou todas sem
  erro. O item restante já havia sido persistido pelo Bling antes da queda de
  conexão.
- Resultado final: 178 produtos corrigidos e verificados sem referência
  remanescente à Mundrone nos campos alterados. Os relatórios locais ignorados
  pelo Git estão em `saida_bling/novo_catalogo_descricoes_mundrone_*`.
- Validações locais: teste unitário do sanitizador e `npm run lint` passaram.

### Experiência de pagamento Pix no checkout (22/08/2026)

- Foi corrigida uma transição visual no checkout de convidados: após o Mercado
  Pago criar um Pix pendente, o carrinho é limpo de propósito, mas a tela de
  carrinho vazio era avaliada antes da tela de pagamento.
- O checkout agora prioriza a tela de status do Pix gerado, com QR Code/código
  de pagamento e acompanhamento automático, mesmo depois de limpar o carrinho.
  Durante a criação da cobrança, a interface mostra um estado explícito de
  processamento para evitar a impressão de erro.
- A mesma proteção foi estendida a cartão, boleto, Pix autenticado e ao
  redirecionamento externo do Mercado Pago: depois de uma confirmação válida,
  o cliente vê uma tela de encaminhamento de pagamento em vez do carrinho vazio
  até a navegação terminar.
- Validações locais: `npm run lint`, a suíte completa (`202` testes em `46`
  arquivos), `git diff --check` e o build de produção passaram. Não foi criado
  um Pix real apenas para validar esta alteração.

### Produto duplicado e falso sucesso do webhook Bling (25/08/2026)

- O cadastro antigo Bling `16690733041`, SKU `251`, preço R$ 52,50 e saldo
  zero foi confirmado como a origem do produto incorreto no storefront e
  inativado no próprio Bling. O cadastro canônico é `16690733422`, SKU `3243`,
  preço R$ 46,00 e saldo 6.
- No cadastro canônico, os números `12 x 7 x 16` estavam salvos com unidade
  `Metros`. A unidade foi corrigida para `Centímetros` no Bling sem alterar
  preço, estoque, peso, imagens ou descrição.
- Os dois webhooks `product.updated` chegaram e foram processados, porém os
  syncs unitários falharam internamente e ainda assim terminaram com status de
  sucesso. A base da loja foi reparada com guardas pelos IDs/SKUs: SKU `251`
  inativo e SKU `3243` ativo, R$ 46,00, saldo 6, peso 0,150 kg e dimensões
  `12 x 7 x 16` cm.
- O storefront de produção foi validado: o cadastro canônico aparece por
  R$ 46,00, em estoque, com compra habilitada; a URL antiga não exibe mais o
  produto.
- O sincronizador unitário agora converte qualquer erro interno do item em
  falha real do job. Assim, o webhook entra em retry em vez de ser registrado
  como sucesso sem persistir o produto. O comportamento parcial dos syncs em
  lote foi preservado.
- Validações locais: TypeScript, 205 testes em 47 arquivos e build de produção
  passaram. A correção foi enviada ao Git no commit `be3a961`; o estado do
  deployment deve ser conferido separadamente na Vercel.

### Proporção e legibilidade do hero público (25/08/2026)

- O hero somava `100svh` e `pt-44` mesmo quando o cabeçalho fixo e o aviso de
  desconto já estavam compensados acima dele. Isso empurrava o conteúdo para
  baixo, alongava a primeira dobra e distorcia a proporção das imagens 2048 x
  768.
- O componente agora recebe explicitamente se existe aviso superior e calcula
  uma altura limitada pelo espaço restante da viewport. Sem aviso, preserva a
  compensação necessária para o cabeçalho fixo.
- A largura útil foi reduzida para `max-w-6xl`, o espaçamento vertical foi
  compactado e título, descrição e selo receberam contraste/tamanhos mais
  legíveis.
- No slide promocional, os três benefícios deixaram de ocupar uma segunda linha
  estreita à esquerda e passaram para uma faixa horizontal centralizada. A
  paginação agora é posicionada em relação à seção, não ao conteúdo interno.
- Validação visual local concluída em 1707 x 1187 e 390 x 844: os três slides
  mantêm texto, CTAs e fundos na área útil, sem overlay do Next.js ou erro de
  console. TypeScript, 205 testes e build de produção passaram.
- Arquivos alterados: `src/components/home/Hero.tsx` e `src/App.tsx`. Alteração
  enviada ao Git no commit `05de656` e publicada.
- Após conferir o deployment em viewports desktop altas e ultralargas, foi
  identificado que o “corte” reportado era a linha onde o hero começava abaixo
  do aviso, e não o enquadramento interno da arte. A tentativa local de usar
  `contain` foi descartada porque criava emendas laterais; o fundo permanece
  contínuo em `cover`.
- A faixa de desconto CNPJ deixou de participar do fluxo vertical da
  home. Ela permanece sobreposta abaixo do menu fixo, enquanto o hero e sua
  imagem agora começam no topo real da viewport, atrás do cabeçalho. A reserva
  superior passou para o conteúdo interno do hero, evitando sobreposição sem
  criar a faixa escura observada acima da imagem. A correção foi validada em
  2308 x 1188, TypeScript, 205 testes e build de produção e segue no commit
  imediatamente posterior a `05de656`.

### Novas faixas Brasil Drones e GG Assistência (25/08/2026)

- Foi adicionada uma faixa institucional da Brasil Drones & Parts exatamente
  depois da primeira vitrine de produtos, `Drones`. A composição é deliberadamente
  limpa e exibe somente o logotipo oficial sobre um fundo tecnológico discreto,
  sem texto comercial ou CTA.
- Foi adicionada uma chamada de assistência técnica depois das empresas do
  Grupo GG e antes do rodapé. O banner usa texto e botão em HTML, o logotipo
  oficial da GG Assistência e uma imagem de oficina dedicada, com recortes
  independentes para desktop e mobile.
- O fundo fotográfico da assistência foi gerado sem texto, marcas ou logotipos
  incorporados; os elementos de identidade permanecem como assets/HTML da
  aplicação para manter legibilidade, acessibilidade e responsividade.
- Arquivos novos: `src/components/home/BrasilDronesBrandSpotlight.tsx`,
  `src/components/home/AssistanceBanner.tsx`,
  `public/brand/home/gg-assistencia-repair-banner.webp`.
- Validações locais: TypeScript, 205 testes em 47 arquivos, build de produção,
  `git diff --check` e inspeção visual em 1440 x 1000 e 390 x 844 passaram sem
  erro de console. As duas seções e a primeira revisão do hero foram enviadas
  ao Git no commit `05de656` e publicadas.

### Limpeza de mensagem técnica no checkout (25/08/2026)

- O card “Compra segura — Documento e preço são validados no servidor antes de
  criar o pedido” foi removido do resumo do checkout por expor um detalhe
  técnico sem benefício para a decisão do comprador.
- As validações server-side de documento, preço, frete e total permanecem
  inalteradas; somente a mensagem visual foi removida.
- TypeScript e `git diff --check` passaram após a remoção.

### Limpeza dos selos do hero (25/08/2026)

- Os selos decorativos “Tecnologia que eleva”, “Oferta especial” e “Parceiros e
  assistências” foram removidos dos três slides da home. Títulos, logotipos,
  descrições e CTAs permanecem inalterados.

### Guia operacional do Bling — Brasil Drones (25/08/2026)

- Criado `docs/cases/BRASIL_DRONES_BLING_GUIA_OPERACIONAL.md`, com trilha de
  vídeos e tutoriais oficiais do Bling, rotina para produto, estoque, pedido,
  NF-e e etiqueta, e regras para evitar duplicidade operacional.
- O guia registra o fluxo vigente: pedidos pagos da Zalen chegam ao Bling pelo
  conector server-side; não devem ser recriados no menu multiloja ou na Central
  de Extensões. Nenhuma configuração, pedido, estoque ou dado no Bling foi
  alterado.
- A versão pronta para distribuição está em
  `output/pdf/guia-operacional-bling-brasil-drones.pdf`; foi conferida em quatro
  páginas renderizadas, com conteúdo e links internos ao PDF presentes.

### SEO e Google Search Console (25/08/2026)

- A propriedade de prefixo `https://www.brasildroneseparts.com.br/` foi
  verificada no Google Search Console. O sitemap foi enviado e a home entrou
  na fila prioritária de indexação. No momento da inspeção, o Google ainda a
  classificava como “Detectada, mas não indexada no momento”; o processamento
  é assíncrono e deve ser acompanhado pelo relatório de Páginas.
- O commit `6386722` adicionou a verificação pública configurada por ambiente,
  imagem Open Graph da loja e URLs ativas de linhas/modelos no sitemap. Também
  retirou datas artificiais de modificação da home e das categorias.
- A configuração de Google Merchant Center foi ativada no admin da Brasil
  Drones; o feed público continua em `/feeds/google-merchant.xml`.
- O produto `Produto Teste Produçao` (SKU `DJI-PROD-TEST-PROD`) foi movido para
  rascunho pelo admin, removendo-o do storefront, sitemap e feed público.
- Validações locais do commit: TypeScript, 205 testes em 47 arquivos, build de
  produção e `git diff --check`. O deploy de produção associado foi concluído.

### Reconexão OAuth do Bling (25/08/2026)

- A tentativa de reconexão foi recusada pelo próprio Bling com `FORBIDDEN`: o
  usuário conectado não possui autorização para todos os recursos solicitados.
  Segundo a documentação oficial, isso ocorre quando o usuário perdeu
  privilégios já concedidos ou quando a empresa deixou de estar ativa. A
  reconexão precisa ser repetida com o usuário administrador da conta Bling ou
  após restaurar as permissões/situação da conta.
- Foi identificado também um erro independente no callback da Zalen: o host
  reservado `app.zalenshop.com.br` não identifica uma loja e fazia a rota
  retornar HTTP 500 antes de tratar a resposta do provedor.
- O fluxo local agora inclui o slug normalizado da loja no `state` OAuth junto
  de um nonce aleatório. O callback exige igualdade com o cookie HttpOnly,
  resolve a loja somente depois dessa validação e retorna ao subdomínio
  administrativo correto. Tokens e credenciais não são expostos no estado.
- Validações locais: TypeScript, 208 testes em 48 arquivos e build de produção
  passaram. O build emitiu apenas aviso de cache local por falta de espaço,
  sem impedir a compilação.
- Próximo passo: publicar esta correção; entrar no Bling com o usuário
  administrador/conta ativa; iniciar uma nova conexão (links OAuth antigos não
  devem ser reutilizados); confirmar atualização das credenciais e executar a
  sincronização completa do catálogo.

### Reconexão e taxonomia de baterias no Bling (27/08/2026)

- A correção do callback OAuth foi publicada no commit `e4c3747`. A integração
  Bling da Brasil Drones está conectada, com credenciais atualizadas e rotinas
  horárias concluindo sem erro de token; uma nova autorização não foi forçada
  para evitar invalidar a conexão válida.
- A reconciliação completa percorreu 14 páginas e processou 530 registros. Dois
  itens foram ignorados isoladamente pelo conector, sem interromper os lotes;
  os diagnósticos atuais não preservaram a identidade desses dois registros.
- A categoria comercial Baterias passou a complementar — sem substituir — a
  categoria original de modelo recebida do Bling. Nomes com “bateria” entram em
  Baterias e em Novo ou Semi Novo; expressões como “sem bateria” são excluídas.
- A migration `20260827120707_link_battery_commercial_categories.sql` foi
  aplicada no Supabase. Resultado: Baterias com 20 produtos (15 ativos e 3 com
  estoque), Novo com 19 (14 ativos e 2 com estoque) e Semi Novo com 1 produto
  ativo e em estoque.
- O commit `4d231ca` foi enviado ao remoto e implantado em produção. Home e as
  rotas `/categoria/baterias-e-tampas`, `/categoria/novo` e
  `/categoria/semi-novo` respondem HTTP 200; o menu público contém Baterias,
  Novo e Semi Novo.
- Validações: lint, 211 testes em 48 arquivos, build de produção e
  `git diff --check` passaram.

### Menu completo e compatibilidade Air 2S (27/08/2026)

- O dropdown “Categorias” descartava seus filhos editoriais e usava somente as
  raízes independentes Drones e Baterias. A composição foi corrigida para unir
  Peças, Acessórios, Hélices e Rotores, Sensores/IMU/GPS, Câmeras/CMOS e
  Carregadores e Hubs às raízes comerciais, preservando ordem e hierarquia.
- Baterias foi habilitada também como item direto da barra superior, sem deixar
  de aparecer no dropdown e sem perder os filhos Novo e Semi Novo vindos do
  espelho de categorias Bling.
- A migration `20260827122555_fix_brasil_drones_navigation_and_air2s_links.sql`
  foi aplicada em produção. Ela acrescentou Air 2S, preservando Air 2, aos
  produtos Bling/SKUs `16690729176`/`79`, `16690729373`/`809` e
  `16690729192`/`259`.
- A verificação no Supabase confirmou os três produtos com os modelos `air-2`
  e `air-2s`, e Baterias habilitada na barra e no dropdown. Teste dirigido do
  menu, lint, 211 testes e build de produção passaram.

### Quarta lâmina da GG Assistência (27/08/2026)

- O conteúdo da GG Assistência foi duplicado como a quarta lâmina do Hero da
  home, preservando também o banner independente existente antes do rodapé.
- A nova lâmina usa o mesmo carrossel automático de sete segundos, indicador e
  comportamento responsivo das três lâminas anteriores. O CTA externo abre o
  Instagram da GG Assistência e o CTA secundário mantém o acesso às peças.
- A composição foi verificada visualmente em desktop e mobile. Lint, 211 testes,
  build de produção e `git diff --check` passaram.

- O estado técnico relevante deve ser atualizado aqui e enviado ao Git.
- A conversa do Codex é contexto auxiliar; este arquivo e o código versionado são a fonte de verdade entre máquinas.
- Trabalho incompleto pode ser salvo em commit `wip`, desde que não contenha segredos.
- `git stash` é local e não substitui um handoff versionado.

## Encerramento de uma sessão

Antes de trocar de máquina:

1. Atualizar objetivo, concluído, andamento, próximo passo, bloqueios e validações.
2. Remover qualquer segredo ou saída sensível acidental.
3. Verificar `git diff` e `git status`.
4. Fazer commit, inclusive `wip` quando necessário, e enviar ao remoto.
