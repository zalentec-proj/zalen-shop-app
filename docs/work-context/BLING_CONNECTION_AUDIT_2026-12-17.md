# Bling — verificação da conexão Brasil Drones em 17/12/2026

## Pausa da integração às 17:05 BRT

O lojista informou que deixou de usar o Bling e prefere operar no admin da
Zalen. A integração de produção da Brasil Drones foi marcada como
`disconnected`, preservando configuração, credencial criptografada e histórico.
Catálogo conferido após a pausa: 685 produtos, 532 publicados. Mercado Pago de
produção conectado e método SuperFrete ativo. Nenhum job Bling pendente ou em
execução. As rotinas agendadas filtram por integração `connected` com
credencial e passam a ignorar essa loja. A rota de recebimento de webhooks
assinados continua disponível e pode registrar eventos até a reconexão.

O painel permite ajustar estoque e publicação dos importados e cadastrar novos
itens na Zalen. O editor completo ainda exige um produto nativo com uma
variante. O checkout verifica a disponibilidade, e o lojista ajusta o saldo
após a venda. A emissão de nota fiscal depende de uma ferramenta externa.

## Resultado do diagnóstico anterior à pausa

O cadastro da Zalen informava `connected`, embora a API recusasse o acesso.
GET de produto com o acesso armazenado retornou **401**. A renovação OAuth,
com o client configurado e o refresh token da mesma loja, retornou
**403 FORBIDDEN**. A resposta do provedor indica **empresa vinculada inativa**.
O teste não revelou o motivo administrativo dessa inatividade; não concluir
inadimplência, cancelamento, identidade da empresa ou problema de escopo.

Client ID/secret presentes; nenhuma credencial foi impressa ou alterada. A
data de atualização das credenciais no cadastro é 01/10/2026. Esse registro
histórico e o status `connected` não substituem uma verificação atual da API.

Também foi conferido o ajuste de vendas: `settings.orderSend.enabled` está
ausente, portanto o repository resolve **false**. O serviço não envia vendas
automaticamente nessa configuração. Não foi ligado o envio, criado pedido
no ERP, emitida nota, alterado estoque ou realizado teste de venda real.

O Mercado Pago opera separadamente. O pagamento aprovado do pedido auditado
não comprova envio da venda ao ERP. A pendência local desse pedido decorre
da validação do total com frete, documentada em `PAYMENT_AMOUNT_AUDIT_2026-12-17.md`.

## Evidência e limites

O teste foi executado dentro do ambiente protegido de produção da Vercel,
reproduzindo uma única tentativa de renovação do cliente existente. Saída
restrita a status HTTP, código permitido e classificação booleana de erro.
Não foram registrados corpo bruto, token, dados de comprador ou da empresa.

- Inicial: 401; renovação: 403; código: FORBIDDEN.
- Menção a empresa inativa: true.
- Menção a bloqueio, validação cadastral, pagamento ou escopo: false.
- Credenciais alteradas: false; envio automático de pedidos: false.
- [Diagnóstico sanitizado, 16:21 BRT](https://vercel.com/zalentec-8411s-projects/zalen-shop-app/H5cA3FTRRRkpSR3EjHHYcvfkNZ8n).

O build foi encerrado intencionalmente sem artefato publicável ou alteração
de aliases. O resultado ERROR desse diagnóstico é esperado e não significa
uma nova falha do site.

## Se a loja voltar a usar o Bling

1. O responsável pela conta Bling deve conferir a situação da empresa vinculada
   à autorização e regularizá-la. A API não identifica aqui a causa administrativa.
2. Validar novamente GET e renovação; reconectar a loja se necessário, sem
   compartilhar tokens ou senhas. Conferir a empresa selecionada na autorização.
3. Conferir medidas e unidade do SKU 877 no ERP antes de sincronizar novamente:
   a Zalen já foi reparada para 12 × 7 × 16 cm após confirmação do usuário.
4. Revisar a fila de webhooks, as alterações feitas localmente e a configuração
   de envio de pedidos antes de retomar a sincronização.

## Documentação oficial

- [Bling — erros comuns e empresa inativa na renovação](https://developer.bling.com.br/erros-comuns).
- [Bling — autorização e renovação OAuth](https://developer.bling.com.br/aplicativos).

Consultadas em 17/12/2026. A documentação afirma que empresas em situação
diferente de ativa não podem obter novos tokens pelo refresh token.
