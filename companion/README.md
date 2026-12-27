# POMBO.GG Companion (Overwolf)

App do POMBO.GG para Deadlock, feito para o Overwolf (Native, HTML/JS, sem etapa de build).

## O que faz nesta versão (0.2.0)
- **Janela no jogo** (atalho `Alt+P`):
  - você (herói, KDA, Souls);
  - **Build Assistant**: descobre o guia que você está seguindo pelos itens que já comprou (entre os guias
    mais usados da semana do herói), mostra o próximo item e os seguintes; dá para trocar, fixar ou colar o ID do guia;
  - time inimigo, com as compras importantes dele;
  - itens que mais ganham contra esse time (Deadlock API, últimos 30 dias).
- **Faixa de timers no jogo**, centralizada logo abaixo do placar do topo (não recebe cliques; a distância ajusta no desktop): próximos nascimentos de acampamentos pequenos, caixas e estátuas,
  acampamentos médios, buffs das pontes, acampamentos grandes, Sinner's Sacrifice e urna, pelo relógio da partida.
  Também mostra por 20 s quando um inimigo compra um item que muda a luta.
- **Voice Assistant**: áudios gravados do POMBO (PT e EN, em `audio/<idioma>/<30|10|now>/<timer>.mp3`) 30 s antes, 10 s antes e no nascimento de acampamentos T1/T2/T3, caixas e estátuas, buffs das pontes e Sinner's Sacrifice. Em espanhol e para a urna, usa a voz do sistema. Os alertas de itens são só visuais.
- **Envio das partidas**: lê o cache de downloads do Steam (`appcache/httpcache`), tira o número da partida e o salt dos
  endereços de replay e manda para a Deadlock API (`POST /v1/matches/salts`). Roda ao abrir o app, depois de cada
  partida e a cada 30 minutos.
- **Partidas salvas** e **janela do desktop** com status, conta, configurações e atalho.

Timers e itens de alerta ficam em `js/features.js`. A Valve muda tempos com frequência: revise depois de patches grandes.
Os renascimentos de acampamentos dependem de quando alguém limpa, e o jogo não informa isso; por isso só os
primeiros nascimentos e os eventos de intervalo fixo (buffs das pontes, urna aproximada) são contados.

## Segurança
Só usa os eventos oficiais do Overwolf (GEP) para o Deadlock (game ID `24482`), dados públicos da Deadlock API e,
para o envio das partidas, o cache de downloads do Steam (só leitura). Não lê a memória do jogo, não abre o processo
do Deadlock, não usa a sessão Steam e não altera arquivos. A janela no jogo só mostra
o que o placar do Deadlock já mostra (heróis do outro time) mais estatísticas públicas.

## Como testar (Windows)
1. No Overwolf, abra **Settings → About → Development options** (precisa da conta de desenvolvedor liberada).
2. Clique em **Load unpacked extension** e escolha esta pasta `companion/`.
3. Abra o Deadlock e ative o overlay do Overwolf para ele. A janela no jogo abre sozinha; `Alt+P` mostra/esconde.
4. Para depurar: no Development options, clique em **Inspect** em cada janela (background, desktop, overlay).

## Estrutura
- `manifest.json` — janelas, atalho, game ID e eventos.
- `windows/background.html` + `js/background.js` — detecta o jogo, assina os eventos e salva as partidas.
- `windows/overlay.html` + `js/overlay.js` — janela no jogo.
- `windows/desktop.html` + `js/desktop.js` — janela do desktop.
- `windows/timers.html` + `js/timers.js` — faixa de timers e alertas no jogo.
- `js/features.js` — configurações, timers, itens de alerta e voz. `js/sync.js` — envio das partidas.
- `js/shared.js` — idioma, chamadas à Deadlock API e utilidades. `js/window.js` — arrastar/minimizar/fechar.

## Publicar
Compacte o conteúdo desta pasta (com o `manifest.json` na raiz) em `.zip`, renomeie para `.opk` e envie no
console de desenvolvedor do Overwolf para revisão.
