# POMBO.GG Companion (Overwolf)

App do POMBO.GG para Deadlock, feito para o Overwolf (Native, HTML/JS, sem etapa de build).

## O que faz nesta versão (0.1.0)
- **Janela no jogo** (atalho `Alt+P`): seu herói, KDA e Souls, os heróis do time inimigo e os
  itens que mais aumentam a vitória do seu herói contra esse time (Deadlock API, últimos 30 dias).
  Os itens que você já comprou aparecem marcados.
- **Partidas salvas**: quando a partida acaba, o Companion guarda herói, KDA, resultado, modo e duração,
  com link para a partida no POMBO.GG.
- **Janela do desktop**: status do jogo e dos eventos, sua conta Steam (reconhecida pelo próprio jogo),
  atalho, idioma (PT/EN/ES) e as partidas salvas.

## Segurança
Só usa os eventos oficiais do Overwolf (GEP) para o Deadlock (game ID `24482`) e dados públicos da
Deadlock API. Não lê memória, não injeta nada e não altera arquivos do jogo. A janela no jogo só mostra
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
- `js/shared.js` — idioma, chamadas à Deadlock API e utilidades. `js/window.js` — arrastar/minimizar/fechar.

## Publicar
Compacte o conteúdo desta pasta (com o `manifest.json` na raiz) em `.zip`, renomeie para `.opk` e envie no
console de desenvolvedor do Overwolf para revisão.
