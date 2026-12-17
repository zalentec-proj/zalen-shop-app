# Indisponibilidade dos subdomínios — 17/12/2026

## Objetivo e conclusão

Pedido: verificar por que o site não está funcionando. Na continuação, o
usuário confirmou por captura da conversa do cliente que o acesso afetado é
`https://app.zalenshop.com.br/login`, para o cliente entrar no painel da loja.
Foram conferidos também os subdomínios das duas lojas e o domínio comercial.

**Falha confirmada de DNS nos subdomínios de `zalenshop.com.br`.** Os endereços
não resolvem publicamente, antes de qualquer conexão HTTPS ou execução do app.
Não atribuir esta indisponibilidade ao bloqueio de egress observado em novembro.

Somente diagnóstico: nenhum registro DNS, nameserver, deployment, plano,
credencial, dado ou job foi alterado nesta sessão.

## Evidências atuais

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

## Acesso obtido e publicação aguardando autorização

O connector Hostinger disponível recusou a leitura da zona com HTTP 403 e
`[DNS:4002] Customer does not own zalenshop.com.br domain`. Não é ausência de
registro do domínio nem prova de perda de propriedade: esta conexão não tem
acesso à zona. O usuário então disponibilizou a sessão correta no navegador;
a leitura pela UI funcionou. Nenhuma credencial foi copiada entre ferramentas.

No Chrome, ficaram **três registros preenchidos, não publicados**, mantendo
`@`, `www`, nameservers e demais configurações atuais:

1. CNAME `app` → `f5b70cdd052111de.vercel-dns-017.com`, TTL 300.
2. A `brasil-drones` → `76.76.21.21`, TTL 300.
3. A `*` → `76.76.21.21`, TTL 300.

Os destinos constavam antes da redefinição e seguem entre as recomendações
atuais da Vercel. A revisão automática recusou o clique de publicar por
falta de autorização explícita para esses registros DNS em produção.
Foi solicitada aprovação específica ao usuário. Não repetir o clique ou
usar outra ferramenta para contornar a rejeição antes de receber o sim.

Evidência temporária: `/private/tmp/zalen-shop-dns-preparado-2026-12-17.jpg`.
Aba do usuário `2036594199`, Chrome `3`, em
`https://hpanel.hostinger.com/domain/zalenshop.com.br/dns?tab=dns_records`,
marcada como handoff. Três formulários preenchidos; o texto traduzido do
botão ainda dizia “Adicionar 2 registros”. Antes de publicar após aprovação,
reconferir formulário, validações e quantidade efetiva, sem assumir sucesso.

Para restaurar:

1. Aguardar o sim do usuário à publicação dos três registros acima.
2. Revalidar os campos e a contagem do botão; publicar somente o aprovado.
3. Conferir a tabela salva e resolver DNS externamente. Depois verificar
   HTTPS do login e dos painéis/lojas, incluindo o certificado do wildcard.
4. Não resetar a zona, trocar nameservers ou restaurar o snapshot inteiro.
5. Verificar eventuais falhas adicionais de login após o DNS voltar; não
   pedir, redefinir ou registrar a senha do cliente nesta intervenção.

## Continuidade

Branch de diagnóstico `codex/platform-store-customization`, limpa e
sincronizada antes das alterações somente de documentação. Não promover esta
branch nem a revisão de cache para resolver o DNS. A auditoria de novembro é
histórica: `SUPABASE_USAGE_AUDIT_2026-11-09.md`.
