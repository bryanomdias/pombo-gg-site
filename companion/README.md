# POMBO.GG Companion (Overwolf)

App do POMBO.GG para Deadlock, feito para o Overwolf (Native, HTML/JS, sem etapa de build).

## O que faz nesta versão (0.7.1)
O timer dos buffs no minimapa se alinha sozinho: a posição sai do layout do HUD vanilla do Deadlock
(mapa de 370x370 a 38 px da direita e ~59 px de baixo em 1080p, escalando pela tela e preso à área 16:9), sem calibrar.
Só o número aparece, sem fundo nem contorno.

### Antes (0.7.0)
**Buffs das pontes no minimapa** (`windows/minimap.html`, `js/minimap.js`): janela transparente em cima do minimapa com a
contagem em cima de cada ponte (posições de `entities.bridge_buffs` da Deadlock API, com reserva fixa). Começa numa
estimativa (canto inferior direito, 36% da altura) e é alinhada no modo "Ajustar posições", com o mapa por transparência.

### Antes (0.6.0)
**Janela do desktop**: Visão geral (4 blocos liga/desliga), Timers e voz (posição com miniatura da tela + tabela de avisos),
Alertas (posição + itens em chips) e Configurações. **Anúncios**: contêiner Overwolf 400x600 à direita (`js/ads.js`,
containerId `pombo_companion_400x600_dt_right`); só aparece depois que o Overwolf liberar anúncios para o app.
O envio das partidas continua automático em segundo plano, sem tela.

### Antes (0.5.0)
**Build Assistant** (painel Alt+P, `js/counter.js`): acha quem do outro time está mais forte (Souls acima da média + saldo
de abates), lê os itens dele (arma, espírito, tanque, cura, controle) e recomenda 4 itens contra ele, somando regras
(ex.: muita cura → corte de cura) e dados da Deadlock API (quanto cada item aumenta a vitória do seu herói contra aquele herói).
A interface foi enxugada: só títulos curtos e controles.

### Antes (0.4.0)
**Janela do desktop** (menu lateral):
- **Início**: status do jogo, dos eventos e do envio; os quatro recursos da partida liga/desliga; sua conta; última partida.
- **Timers e voz**: mostrar timers e a posição (acima do minimapa, lado esquerdo, abaixo do placar ou arrastado);
  tabela de cada timer com quando nasce e quais avisos tocam (30 s, 10 s, na hora); volume e exemplo.
- **Itens**: Build Assistant, itens contra o time inimigo, abrir o painel sozinho, guias fixados; alertas de compras
  dos inimigos com posição e a lista de itens que avisam.
- **Partidas**: envio pelo cache do Steam (status, enviar agora, automático) e partidas salvas.
- **Configurações**: idioma, atalho, pasta do Steam, sobre.

**No jogo**:
- **Painel Alt+P**: você, seu guia (Build Assistant), time inimigo com as compras importantes, itens contra esse time;
  botões "Posicionar timers e alertas" e "Configurações".
- **Timers** (janela própria, não recebe cliques): vertical acima do minimapa por padrão; horizontal abaixo do placar.
- **Alertas de compras dos inimigos** (janela própria, não recebe cliques): lado esquerdo por padrão; 12 s cada, até 3.
- **Modo posicionar**: timers e alertas passam a aceitar o mouse e podem ser arrastados; a posição fica salva em
  fração da tela, então vale para qualquer resolução.
- **Voice Assistant**: áudios gravados (PT/EN) em `audio/<idioma>/<30|10|now>/<timer>.mp3`; espanhol e urna usam a voz do sistema.

Timers e itens de alerta ficam em `js/features.js`. A Valve muda tempos com frequência: revise depois de patches grandes.
Renascimentos de acampamentos dependem de quando alguém limpa, e o jogo não informa isso; só os primeiros nascimentos e
os eventos de intervalo fixo (buffs das pontes, urna aproximada) são contados.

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
- `windows/timers.html` + `js/timers.js` — timers no jogo. `windows/alerts.html` + `js/alerts.js` — compras dos inimigos.
- `js/hud.js` + `css/hud.css` — comum às duas janelas do HUD (modo posicionar).
- `js/features.js` — configurações, timers, itens de alerta e voz. `js/sync.js` — envio das partidas.
- `js/shared.js` — idioma, chamadas à Deadlock API e utilidades. `js/window.js` — arrastar/minimizar/fechar.

## Publicar
Compacte o conteúdo desta pasta (com o `manifest.json` na raiz) em `.zip`, renomeie para `.opk` e envie no
console de desenvolvedor do Overwolf para revisão.
