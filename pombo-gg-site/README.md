# POMBO.GG no Cloudflare Pages

Esta pasta é o site pronto para publicar:

- `index.html`: o site inteiro.
- `functions/api/steam-verify.js`: confere o login da Steam no servidor (Cloudflare Pages Function).
- `_headers`: cabeçalhos de segurança e cache.

## Publicar (uma vez)

1. No GitHub, crie um repositório novo (por exemplo `pombo-gg-site`) e envie estes arquivos, mantendo as pastas.
2. Em dash.cloudflare.com, abra **Workers & Pages → Create → Pages → Connect to Git** e escolha o repositório.
3. Nas configurações do build, deixe **Framework preset: None**, **Build command** vazio e **Build output directory** `/`.
4. Clique em **Save and Deploy**. Em um ou dois minutos o site fica em `https://<nome>.pages.dev`.
5. (Opcional) Em **Custom domains**, adicione `pombo.gg` ou outro domínio seu.

Importante: publique pelo Git (passo 1 e 2). O envio arrastando arquivos no painel não roda a pasta `functions`, e aí o login com a Steam não é conferido.

## Atualizar

Troque o `index.html` no repositório pelo novo e faça o commit. O Cloudflare publica sozinho.

## Como o login funciona

1. "Entrar" leva para a página oficial de login da Steam. O POMBO.GG nunca vê a senha.
2. A Steam devolve o visitante ao site com uma assinatura.
3. O site manda essa assinatura para `/api/steam-verify`, que pergunta à própria Steam se ela é verdadeira.
4. Se for, o site guarda só o número da conta no navegador. Não há banco de dados nem cookies de sessão.
