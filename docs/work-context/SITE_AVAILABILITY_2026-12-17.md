# Indisponibilidade dos subdomínios — 17/12/2026

## Objetivo e conclusão

Pedido: verificar por que o site não está funcionando. Na continuação, o
usuário confirmou por captura da conversa do cliente que o acesso afetado é
`https://app.zalenshop.com.br/login`, para o cliente entrar no painel da loja.
Foram conferidos também os subdomínios das duas lojas e o domínio comercial.

**Falha confirmada de DNS nos subdomínios de `zalenshop.com.br`.** Os endereços
não resolvem publicamente, antes de qualquer conexão HTTPS ou execução do app.
Não atribuir esta indisponibilidade ao bloqueio de egress observado em novembro.

Após o diagnóstico, o usuário autorizou expressamente publicar os três
registros propostos e testar o painel. **Restauração concluída e conferida**:
CNAME `app`, A `brasil-drones` e A `*`, todos com TTL 300. Nameservers,
`@`, `www`, deployment, plano, credenciais, dados e jobs foram preservados.

## Resultado após a publicação autorizada

- Hostinger: os três registros foram adicionados individualmente e relidos
  após recarregar a página. A zona agora tem cinco registros, incluindo
  `@` e `www` preexistentes. Não houve reset ou restauração integral de snapshot.
- Google Public DNS: `app` resolve como CNAME
  `f5b70cdd052111de.vercel-dns-017.com.`; Brasil Drones e Editora Rochedo
  resolvem para `76.76.21.21`, TTL 300. Resposta Status 0 nas três consultas.
- Vercel: `misconfigured=false` para `app` e `brasil-drones`; o IP aprovado
  segue aceito (`optional-change` apenas recomenda outro valor, sem bloqueio).
- Login sem sessão: HTTPS 200, título “Login — Zalen Shop”, campos e-mail e
  senha presentes, `private, no-cache, no-store`. Sem uso de `--insecure`.
- `/admin` da Brasil Drones sem sessão: HTTPS 307, `private, no-store`, para
  o login central com `next=https://brasil-drones.zalenshop.com.br/admin`.
- A vitrine da Editora Rochedo também respondeu HTTPS 200, validando o
  atendimento de outra loja via wildcard sem ignorar a validação TLS.
- Chrome com sessão global já existente: abrir `/login` levou a
  `/platform/lojas`, e abrir o painel da Brasil Drones carregou a visão geral
  com 685 produtos, 16 pedidos e 12 clientes. Nenhuma ação comercial realizada.
- Conta do cliente informada na captura: consulta somente leitura confirmou
  e-mail verificado, ausência de bloqueio no Auth e vínculo `store_admin`
  na loja `brasil-drones`, ativa. Nenhuma alteração de conta/permissão/senha.

Limite da validação: o painel foi exercitado com a sessão global aberta,
não com a senha do cliente. Não foi criada sessão por impersonação, enviado
link de login, solicitada ou redefinida senha. O cliente pode repetir o acesso
com suas credenciais atuais; eventual erro específico de autenticação deve
ser investigado pelo texto exibido, sem compartilhar senha.

Evidências temporárias:

- `/private/tmp/zalen-shop-dns-publicado-2026-12-17.jpg`.
- `/private/tmp/brasil-drones-painel-restaurado-2026-12-17.jpg`, recorte sem
  nomes/detalhes individuais de pedidos/clientes.

Abas Hostinger e painel Brasil Drones marcadas como resultado. A aba adicional
de teste que abriu a listagem global foi fechada. Nenhuma sessão foi encerrada.

## Evidências do diagnóstico antes da correção

| Endereço | Resultado |
| --- | --- |
| `app.zalenshop.com.br` | Google Public DNS: Status 3 (NXDOMAIN); curl não resolve o host |
| `brasil-drones.zalenshop.com.br` | Google Public DNS: Status 3 (NXDOMAIN); curl não resolve o host |
| `editora-rochedo.zalenshop.com.br` | Google Public DNS: Status 3 (NXDOMAIN); curl não resolve o host |
| `brasildroneseparts.com.br` | HTTPS 308 para `www.brasildroneseparts.com.br` |
| `www.brasildroneseparts.com.br` | HTTPS 200, servido pela Vercel; HTML da Brasil Drones com produtos/preços |

O controle `https://vercel.com` retornou HTTP 200 no mesmo ambiente de rede.
Os testes dos hosts afetados foram repetidos fora do sandbox e corroborados
por consulta a um resolvedor público; não é apenas restrição de rede local.
HTTP 200 da home não comprova login, checkout, pagamentos ou todos os fluxos.
Não houve compra, autenticação ou disparo de integração.

Zona autoritativa observada:

- `aurora.dns-parking.com` e `nebula.dns-parking.com` (Hostinger).
- O apex `zalenshop.com.br` aponta para `2.57.91.91`, segundo a inspeção Vercel.
- Vercel `get_domain_config` devolve `misconfigured=true`, `cnames=[]` e
  `aValues=[]` para os três subdomínios afetados.
- `app.zalenshop.com.br` continua vinculado/verificado no projeto Vercel
  `prj_ZGRLLGDuoW0yOIAd5D2mBgtP4UMe`. Verificação de propriedade não garante DNS.
- CNAME recomendado atualmente pela Vercel para os três hosts:
  `f5b70cdd052111de.vercel-dns-017.com.`. Consultar novamente antes de aplicar.

Na continuação, o usuário abriu no Chrome a conta correta da Hostinger.
A zona completa contém somente CNAME `www` para `zalenshop.com.br` (TTL 300)
e A `@` para `2.57.91.91` (TTL 50); nenhum registro de e-mail está presente.
O histórico mostra **redefinição da zona em 14/12/2026**, snapshot
`204622751`, resumida como dois registros adicionados e nove removidos.
A comparação detalhada mostra duas modificações (`@` e `www`) e sete
remoções, incluindo os apontamentos de `app`, `brasil-drones` e `*`.
O painel atribui a ação à própria conta; não identifica qual pessoa operou.
Não afirmar que a redefinição ocorreu em 17/12 nem atribuir autoria pessoal.

Apontamentos anteriores confirmados no histórico:

| Tipo | Nome | Destino anterior | TTL anterior |
| --- | --- | --- | ---: |
| CNAME | `app` | `f5b70cdd052111de.vercel-dns-017.com` | 14400 |
| A | `brasil-drones` | `76.76.21.21` | 60 |
| A | `*` | `76.76.21.21` | 60 |

Também foram removidos TXT `resend._domainkey`, TXT/MX `send` e TXT `_dmarc`.
Isso pode afetar e-mails transacionais. Nenhum desses registros foi recriado
nesta etapa; não copiar chaves ou valores para este handoff. Antes de corrigir
o envio, conferir o provedor e os valores vigentes.

## Aplicação e banco

- Projeto Supabase correto: `zalen.shop` / `xtwobxfepsdfjrtducqb`, connector
  Zalen Tech, estado `ACTIVE_HEALTHY`.
- `/auth/v1/health` sem API key retorna HTTP 401; não retornou o HTTP 402
  generalizado da auditoria de novembro. Isso não equivale a testar todas
  as APIs autenticadas nem a comprovar a franquia atual da organização.
- Vercel mantém o projeto e deployments READY. O deployment histórico
  `dpl_CVNPGBZQBrzGcvGMcbGthMVRUQu1` corresponde a `37f4aea`, target production;
  o deployment mais recente do projeto é `dpl_8bwin1o9SYG2h7vEZqQyEwB2gyJ4`,
  READY, target null. Nenhuma promoção ou alteração de alias foi feita.
- Após fetch, `origin/refactor/migrate-to-next` está em `f137321`, com cache
  da vitrine/cron WhatsApp de 11/12. O handoff dessa revisão ainda descreve
  promoção/migration como próximos passos. Não inferir publicação/aplicação
  pelo fato de o commit existir na branch; conferir cloud separadamente.

## Acesso obtido, autorização e execução

O connector Hostinger disponível recusou a leitura da zona com HTTP 403 e
`[DNS:4002] Customer does not own zalenshop.com.br domain`. Não é ausência de
registro do domínio nem prova de perda de propriedade: esta conexão não tem
acesso à zona. O usuário então disponibilizou a sessão correta no navegador;
a leitura pela UI funcionou. Nenhuma credencial foi copiada entre ferramentas.

No Chrome, foram preparados e depois **publicados após o sim do usuário**,
mantendo `@`, `www`, nameservers e demais configurações atuais:

1. CNAME `app` → `f5b70cdd052111de.vercel-dns-017.com`, TTL 300.
2. A `brasil-drones` → `76.76.21.21`, TTL 300.
3. A `*` → `76.76.21.21`, TTL 300.

Os destinos constavam antes da redefinição e seguem entre as recomendações
atuais da Vercel. A revisão automática inicialmente recusou a publicação por
falta de autorização específica; o usuário depois respondeu: “Sim, pode
publicar os três registros e testar se o cliente consegue acessar o painel
da Brasil Drones.” Não solicitar a mesma autorização novamente.

Evidência temporária: `/private/tmp/zalen-shop-dns-preparado-2026-12-17.jpg`.
Aba do usuário `2036594199`, Chrome `3`, em
`https://hpanel.hostinger.com/domain/zalenshop.com.br/dns?tab=dns_records`,
foi usada para a alteração. O formulário agrupado mostrava três entradas,
mas o botão traduzido dizia “Adicionar 2 registros”, e a revisão recusou
essa submissão ambígua mesmo após autorização. A página foi recarregada,
descartando somente os rascunhos. Cada registro foi então preenchido,
conferido e criado isoladamente pelo botão “Adicionar registro”.
Após recarregar, a tabela persistida confirmou os cinco registros. A tradução
automática do Chrome exibia `app` como “aplicativo” e podia manter texto antigo
em linhas reutilizadas; o DNS público e a inspeção Vercel confirmaram os
nomes/valores reais. Não publicar novamente nem criar duplicatas.

Próximos passos:

1. Cliente repetir o login com suas credenciais. Se houver falha, investigar
   a mensagem e o horário; não atribuir automaticamente ao DNS já corrigido.
2. Os registros de e-mail removidos pelo reset continuam fora deste incremento.
   Conferir o provedor e obter autorização própria antes de corrigir o envio.
3. Não resetar a zona, trocar nameservers, recriar os registros restaurados
   ou publicar a revisão de cache como parte desta intervenção.

## Continuidade

Branch de diagnóstico `codex/platform-store-customization`, limpa e
sincronizada antes das alterações somente de documentação. Não promover esta
branch nem a revisão de cache para resolver o DNS. A auditoria de novembro é
histórica: `SUPABASE_USAGE_AUDIT_2026-11-09.md`.
