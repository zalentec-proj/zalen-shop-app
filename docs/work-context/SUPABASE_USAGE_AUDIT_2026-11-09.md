# Diagnóstico de egress e Log Ingestion — 09/11/2026

## Escopo e resultado

Investigação solicitada pelo dono da plataforma, somente leitura de produção.
Projeto confirmado pelo connector e pelo dashboard: `zalen.shop`, referência
`xtwobxfepsdfjrtducqb`, organização `mpfbfxthveiysywzptwy` (zalente).
O projeto `jgxkenqfpknjcsbpcata` da aba ambiente é outro projeto; não foi usado.

O consumo predominante observado é da API de dados (PostgREST). O código
recarrega o catálogo público com relações completas, sem cache persistente
explícito e com consultas repetidas de contexto de loja. O gateway registra
essas requisições automaticamente, aumentando também Log Ingestion.
Rotinas agendadas acrescentam tráfego e mantêm tentativas após falhas.

**Impacto atual confirmado:** organização restrita por **Egress Exceeded**;
requisições às APIs e imagens retornam HTTP 402. Este diagnóstico não corrigiu
o consumo nem levantou a restrição. Nenhum código, dado comercial, credencial,
job, política de segurança, plano ou deployment foi alterado.

## Consumo no dashboard

Ciclo exibido: **18/10/2026–18/11/2026**. Valores arredondados pelo dashboard,
consultado em 09/11, aproximadamente 08:30–09:00 BRT.

| Métrica | Zalen Shop | Organização / cota exibida |
| --- | ---: | ---: |
| Egress | 5,712 GB | 5,978 / 5 GB (120%) |
| Log Ingestion | 2,064 GB | 2,28 / 1 GB (228%) |
| Cached Egress | 0,087 GB | 0,089 / 5 GB |

A Zalen Shop representa aproximadamente 96% do egress e 91% dos logs da
organização. A franquia é compartilhada entre os projetos da organização.
Database Size (0,129 GB) e Storage Size (0,065 GB) são métricas de armazenamento,
não limites para o volume de downloads/consultas repetidas.

O dashboard identifica expressamente **egress** como motivo do bloqueio.
A seção de Log Ingestion informa que a cobrança começa após a carência,
no início de 2027. A documentação consultada já apresenta outra franquia
de logs; para esta conta, a tabela acima registra a cota efetivamente exibida,
sem assumir que a documentação representa o rollout aplicado à organização.

## Evidências anteriores à restrição

No gráfico filtrado por projeto, o tooltip de **29/10/2026** mostra:

- PostgREST Egress: **609,812 MB (98,8%)**.
- Storage Egress: **7,469 MB (1,2%)**.

O gráfico informa que o detalhamento por serviço inclui cached egress, embora
ele seja contabilizado separadamente. Esses percentuais são desse dia, não
uma divisão exata do total de 5,712 GB do ciclo.

Logs consultados para **07/11 00:00–08/11 00:00 UTC**, uma janela anterior ao
bloqueio generalizado:

| Endpoint | Respostas 200 |
| --- | ---: |
| `/rest/v1/product_categories` | 5.620 |
| `/rest/v1/stores` | 5.154 |
| `/rest/v1/store_domains` | 5.144 |
| `/rest/v1/product_variants` | 4.663 |
| `/rest/v1/product_images` | 4.641 |
| `/rest/v1/categories` | 2.854 |
| `/rest/v1/storefront_presentations` | 2.636 |
| `/rest/v1/products` | 2.293 |

Das 2.293 leituras de produtos, **463** usaram `select=*`, status ativo,
sem filtro por ID/slug e sem `limit` explícito. O padrão coincide com o leitor
de catálogo completo do repositório. Outras 1.224 consultas foram por slug;
as restantes usaram IDs. Não são contagens de visitantes ou pageviews.

Logs dessa janela por serviço:

| Fonte | Eventos | Bytes dos atributos serializados como JSON |
| --- | ---: | ---: |
| `edge_logs` (gateway) | 37.633 | 144.416.922 |
| `postgrest_logs` | 3.674 | 1.003.002 |
| `postgres_logs` | 2.353 | 1.360.505 |
| `pgbouncer_logs` | 1.447 | 342.939 |
| `storage_logs` | 582 | 1.100.044 |

O gateway domina o volume de atributos observado nesse dia. Essa medida
diagnóstica não equivale aos bytes faturados de Log Ingestion: não inclui
necessariamente o evento inteiro nem reproduz o processamento do medidor.
Não foi atribuída uma porcentagem exata dos 2,064 GB a cada endpoint.

## Amplificação no código

- `src/modules/catalog/product.repository.ts`, `fetchSupabaseProducts`:
  lê todos os produtos ativos com `select('*')`, sem paginação explícita.
- `mapSupabaseProductsWithRelations`: para cada lote de 100 produtos, busca
  variantes, todas as linhas de imagens e vínculos de categorias; depois
  consulta as categorias. Para 532 produtos, são seis lotes e até 20 chamadas
  somente para esse carregamento: produto + 18 consultas de relações + categorias.
- Home, categoria e páginas de modelos/linhas chamam
  `listStorefrontProducts`. Categoria/modelos carregam o catálogo inteiro
  também para a navegação/busca, além dos itens específicos da página.
- `src/app/produto/[slug]/page.tsx` chama `getProductBySlug` no metadata e na
  página; outros caminhos também repetem resolução de loja/domínio. Isso
  merece medição de deduplicação por requisição, além do cache público entre
  requisições. O Next instalado documenta memoização automática de GETs
  idênticos: duas chamadas de função não provam duas chamadas de rede.
- `src/lib/supabase/server.ts` cria clientes públicos/server com Supabase JS,
  sem configuração explícita de cache persistente para essas leituras.
  O `cache()` de React existente em apresentação não cria sozinho um TTL
  compartilhado entre requisições.

Uma agregação SQL atual, sem baixar o catálogo, encontrou para Brasil Drones
532 produtos ativos, 532 variantes e 2.743 linhas de imagens. A soma de
`octet_length(to_jsonb(row)::text)` dessas três tabelas foi **1.779.646 bytes**.
São dados/URLs de imagens, não arquivos de imagem. É uma estimativa de volume
lógico sem compressão, categorias ou headers; não mede o egress real por visita.

Conclusão sustentada: o caminho de leitura pública produz chamadas e dados
repetidos, e corresponde ao padrão encontrado nos logs. O gráfico identifica
a API do banco como principal serviço no pico. Não há evidência suficiente
para atribuir todos os bytes do ciclo a uma única rota, a bots ou a uma invasão.
Os 3 MAU do painel não contabilizam toda a navegação anônima ou os workers.

## Rotinas automáticas e falhas secundárias

Agendamentos ativos: domínio e WhatsApp a cada 5 minutos; Bling webhook e
Mercado Pago a cada 10 minutos; Bling incremental a cada hora; reconciliação
completa de produtos diária. Bling webhook e Mercado Pago têm condição de
fila/pagamento pendente no SQL: cada tick não significa uma chamada HTTP.

De 18/10 00:00 UTC até aproximadamente 09/11 11:30 UTC, `cron.job_run_details`
registrou **19.989 execuções** desses agendamentos. Status SQL `succeeded`
pode significar somente checagem/enfileiramento, não sucesso do worker HTTP.

- `sync_jobs`: **503 sincronizações de produtos e 503 de estoque do Bling
  terminaram em erro** no ciclo consultado. Em produtos, 502 registram o
  código seguro `token_refresh_already_attempted`; estoque registra
  `bling_inventory_sync_failed`. Evitar insistência horária indefinida em
  falha de autenticação e tratar reconexão/backoff. Nenhum token foi lido.
- A reconciliação diária falhou 23 vezes com
  `zalen_internal_job_path_not_allowed`. A migration de WhatsApp substitui a
  função privada e omite `/api/jobs/bling/products/reconcile` da allowlist
  adicionada pela migration anterior. Corrigir com nova migration, sem
  ampliar livremente os caminhos permitidos. Um erro por dia não explica
  sozinho os gigabytes observados.
- O worker WhatsApp tenta recuperar locks antigos com PATCH antes de listar
  a fila. Na última janela de 24h, foram 288 PATCHs mesmo com o serviço
  bloqueado. Preservar recuperação de mensagens/idempotência ao otimizar.

Na janela **08/11 11:29:22–09/11 11:29:22 UTC**, todos os 1.801 eventos de
gateway retornam HTTP 402: 1.211 leituras de domínio, 288 PATCHs de WhatsApp,
175 leituras de integrações, 14 leituras de lojas e 113 pedidos de imagens.
Esses números descrevem a atividade após a restrição; não explicam sozinhos
o consumo anterior. Dos 2.351 eventos Postgres, somente um era ERROR.

Configuração Postgres: `log_statement=ddl`, `log_connections=off`,
`log_disconnections=off`, `log_duration=off`, `log_min_duration_statement=-1`.
Não há evidência de `log_statement=all` ou de log de todas as consultas SELECT.
Remover `console.log` do Next.js não ataca a principal fonte observada aqui.

## Próxima correção proposta — ainda não implementada

1. Reduzir o carregamento público: DTO enxuto para cards/busca, somente capa
   na listagem, paginação/filtros no servidor, sem catálogo completo em toda
   página de categoria/modelo. Agrupar leituras quando isso reduzir chamadas.
2. Adicionar cache público com chave e invalidação por `store_id`, mantendo
   isolamento de lojas/hosts. Medir a deduplicação de resolução/metadata por
   requisição e complementar somente onde a memoização automática não atende.
   Preservar leituras privadas sem cache compartilhado e recalcular preço,
   estoque e total no servidor ao criar pedido.
3. Invalidar o cache nas alterações manuais e sincronizações/webhooks do ERP.
   Ler os guias do Next instalado antes de escolher a API de cache.
4. Tratar a falha recorrente de autenticação do Bling com reconexão e backoff;
   corrigir a allowlist diária; evitar chamadas de fila vazia onde seguro.
   Não desligar indiscriminadamente webhooks, pagamentos ou WhatsApp.
5. Medir antes/depois com requisições controladas e logs/uso por serviço.
   Testar isolamento entre lojas, publicação, atualização de estoque/preço,
   invalidação e número/volume de leituras. Só então publicar a correção.

O dashboard oferece upgrade para restaurar o atendimento imediatamente ou
aguardar o próximo ciclo em **18/11**, com possível atraso na liberação.
Isso é recuperação da franquia, não correção do padrão de consultas.
Nenhum upgrade ou alteração de cobrança foi realizado.

## Referências e limites

- [Uso filtrado do projeto](https://supabase.com/dashboard/org/mpfbfxthveiysywzptwy/usage?projectRef=xtwobxfepsdfjrtducqb).
- [Billing da organização](https://supabase.com/dashboard/org/mpfbfxthveiysywzptwy/billing).
- [Documentação oficial de egress](https://supabase.com/docs/guides/platform/manage-your-usage/egress).
- [Documentação oficial de Log Ingestion](https://supabase.com/docs/guides/platform/manage-your-usage/logs-ingest).

Consultados logs/advisors (health sem achados), schemas, agregações SQL e
fontes locais. Contadores `pg_stat_statements` têm reset em 01/06/2026;
não foram usados como contagem deste ciclo. A API de logs não fornece bytes
de resposta por endpoint; a atribuição exata de egress requer instrumentação
adicional. Não foram exportados payloads comerciais, IPs ou credenciais.
Não houve teste de carga nem disparo manual de jobs/integrações.
