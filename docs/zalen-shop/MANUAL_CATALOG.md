# Cadastro manual de produtos no admin

Incremento de 19/10/2026, solicitado ao preparar os livros reais da Editora
Rochedo. O fluxo pertence ao catálogo comum da Zalen Shop.

## Uso

1. No admin geral, abrir o painel da loja desejada.
2. Em **Produtos**, escolher **Novo produto**.
3. Preencher nome, preço e estoque. SKU, descrição em texto, autor, ISBN,
   categoria, link HTTPS da capa e medidas de envio são opcionais.
4. Salvar. O padrão é **Rascunho**, sem exposição na vitrine.
5. Abrir o produto na lista e escolher **Editar cadastro** para corrigir os
   campos. **Publicado** só aparece publicamente quando a loja está ativa.

Para a Rochedo:
`https://editora-rochedo.zalenshop.com.br/admin/produtos/novo`.

Cada cadastro contém uma variante. A categoria é criada ou reutilizada por
slug dentro da mesma loja. SKU preenchido não pode repetir outro produto da
loja, inclusive um produto recebido de ERP. O editor de produtos nativos
gerencia uma capa e uma categoria por produto.

Formato digital desativa envio físico e limpa medidas. A entrega de e-books é
organizada fora do editor. A capa de um produto nativo usa URL HTTPS permanente
PNG, JPG, WebP ou AVIF. Autor e ISBN ficam nos atributos da variante.

## Produtos importados da Brasil Drones

Com a integração Bling pausada, abra **Produtos → Editar → Editar cadastro**.
O formulário salva no cadastro original e permite editar nome, descrição,
preços, SKU, estoque, publicação e medidas da embalagem. O endereço na vitrine,
as categorias, os vínculos do ERP e o histórico dos pedidos são preservados.

Na galeria, envie arquivos ou adicione links HTTPS permanentes. A primeira foto
é a capa. Limites de 20 fotos por produto e 4 MB por salvamento. Arquivos aceitos
são JPG, PNG, WebP e AVIF, convertidos para WebP. Alterar preço ou medidas
preserva a galeria atual. Ao salvar uma galeria editada, a remoção afeta a
referência no catálogo e as fotos mantidas preservam seus registros.

A edição vale para os produtos Bling de uma única variante da Brasil Drones.
O servidor revalida a sessão, a loja e a integração. A RPC
`save_imported_catalog_product` valida os mesmos limites de acesso e controla
gravações concorrentes pelo horário da última atualização. Alterações no
cadastro e na galeria são gravadas juntas e invalidam o cache da vitrine da loja.
Se a loja voltar a usar o Bling, revisar as alterações locais antes da reconexão,
pois o ERP volta a fornecer os dados do catálogo.

## Acesso e persistência

- Owner/admin global e owner/admin/operator da loja podem escrever. Viewer
  continua somente leitura. A loja vem do host, e o ator vem do Auth verificado.
- Lojas `planned` têm acesso operacional privado pelo subdomínio Zalen para
  preparar catálogo. Resolver público continua aceitando somente `active`.
  Lojas `inactive` continuam sem link/painel operacional.
- Server Action → service com guard e Zod → RPC `save_manual_product`.
  Wrapper público invoker e implementação privada definer com `search_path=''`,
  ambos executáveis apenas por `service_role`. A função reconfere os papéis.
- Produto, variante, capa e categoria salvam na mesma transação. A loja é
  bloqueada durante a escrita para serializar cadastro manual e mudança de
  status. A criação usa UUID estável e ledger privado para retry sem duplicar.
- Não há novos grants de escrita para clientes nem alteração de RLS público.
  Categorias ganham SELECT para os membros/globais que já leem o catálogo.

Migrations: `20261019184654_manual_catalog_management.sql` e
`20261217202350_edit_paused_bling_catalog.sql`.

## Verificação

`npm run test:ci` e `npm run test:catalog:db`. O teste SQL usa PostgreSQL
descartável e valida atomicidade, retry, SKU duplicado, produto de outra loja,
ERP, viewer, leitura privada e bloqueio de RPC para anon/authenticated. O teste
dos importados também valida a preservação da galeria e de vínculos, o bloqueio
com Bling ativo e a recusa de edições obsoletas.

Para conferir pela UI, usar
`CATALOG_FIXTURE=1 node scripts/dev-platform-stores-fixture.mjs`, seguindo a
URL e os papéis fictícios impressos. Nenhum `.env` ou dado cloud é utilizado.
Ao encerrar, o script remove app temporário e contêiner. A rota de sessão existe
exclusivamente nessa cópia descartável e não deve ser levada ao aplicativo.
