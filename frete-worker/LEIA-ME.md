# Frete pelos Correios (Melhor Envio)

O site pergunta o frete pra esta função, e ela pergunta pro Melhor Envio.
A chave do Melhor Envio fica guardada só no Cloudflare. Quem abre o site não vê a chave.

Sai da loja (CEP 04431-160) num envelope de 25 × 18 × 2 cm com 300 g e mostra o preço do PAC e do SEDEX.
Pra mudar o pacote ou o CEP, edite `PACOTE` e `ORIGEM` no `worker.js`.

## Colocar no ar (uma vez só)

1. **Melhor Envio:** crie uma conta grátis em melhorenvio.com.br.
   No painel, vá em **Gerenciar › Tokens › Novo token**, marque a permissão **shipping-calculate** e copie o token.
2. **Cloudflare:** crie uma conta grátis em dash.cloudflare.com.
3. Neste computador, dentro da pasta `frete-worker`:
   ```
   npx wrangler login
   npx wrangler secret put MELHOR_ENVIO_TOKEN   (cole o token quando ele pedir)
   npx wrangler deploy
   ```
   No fim, ele mostra um endereço parecido com `https://johen-frete.SEU-NOME.workers.dev`.
4. Cole esse endereço em `FRETE_API`, no `build.py` (na raiz do repositório), rode `python build.py` e publique o site.

Enquanto o `FRETE_API` estiver vazio, o pedido continua funcionando: o cliente escolhe "Receber pelos Correios",
digita o CEP, o endereço aparece sozinho e o valor do frete vai combinado no WhatsApp.

## Testar
`https://johen-frete.SEU-NOME.workers.dev/?cep=01310100` aberto no navegador responde "Origem não permitida".
Isso é normal: só o site da Johen pode usar a função.
