# Indisponibilidade dos subdomínios — 17/12/2026

## Objetivo e conclusão

Pedido: verificar por que o site não está funcionando. O usuário ainda não
indicou a URL exata; foram conferidos o login central, os subdomínios das duas
lojas e o domínio comercial da Brasil Drones.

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

Não há histórico de zona acessível nesta sessão para afirmar quem alterou
os registros/nameservers ou quando isso ocorreu. O serial SOA observado
não prova a causa ou a autoria de uma alteração.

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

## Bloqueio de acesso e próximo passo

O connector Hostinger disponível recusou a leitura da zona com HTTP 403 e
`[DNS:4002] Customer does not own zalenshop.com.br domain`. Não é ausência de
registro do domínio nem prova de perda de propriedade: esta conexão não tem
acesso à zona. Nenhuma tentativa de contornar a autorização foi realizada.

Para restaurar:

1. Usar a conta Hostinger que administra efetivamente `zalenshop.com.br`.
2. Ler a zona completa e o snapshot mais recente; identificar os registros
   de e-mail/validação que devem ser preservados.
3. Restaurar os registros dos hosts necessários com os destinos recomendados
   pela Vercel. Validar aliases e certificados para cada loja. A Rochedo vinha
   sendo atendida pelo wildcard do projeto: não assumir que criar um CNAME
   wildcard externo resolve sozinho a emissão/renovação de TLS da Vercel.
4. Não resetar a zona ou trocar nameservers indiscriminadamente. Preparar
   a mudança concreta e obter autorização para a correção do DNS.
5. Verificar DNS externo, HTTPS, login central e abertura das duas lojas.
   Só depois investigar eventual falha adicional na aplicação.

Se o endereço relatado pelo usuário for `www.brasildroneseparts.com.br`, pedir
o caminho e o sintoma exatos, porque a home respondeu nesta sessão.

## Continuidade

Branch de diagnóstico `codex/platform-store-customization`, limpa e
sincronizada antes das alterações somente de documentação. Não promover esta
branch nem a revisão de cache para resolver o DNS. A auditoria de novembro é
histórica: `SUPABASE_USAGE_AUDIT_2026-11-09.md`.
