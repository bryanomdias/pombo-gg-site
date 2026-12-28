/* Timers do mapa no jogo: lista vertical (minimapa / lado esquerdo) ou faixa horizontal (abaixo do placar). */
'use strict';
const P = main();
const strip = document.getElementById('strip');
let editing = false;

function layout() { return P.timersLayout ? P.timersLayout() : 'v'; }
function render() {
  const s = P.state;
  document.body.dataset.layout = layout();
  let now = s.clockS;
  if (editing && (now == null || !s.inMatch)) now = 271;           // prévia enquanto posiciona
  if (now == null || (!s.inMatch && !editing)) { strip.replaceChildren(); return; }
  const list = upcomingTimers(now, 300).slice(0, layout() === 'h' ? 3 : 4);
  strip.replaceChildren(...list.map(tm => {
    const row = el('div', 'tm');
    row.dataset.id = tm.id;
    row.dataset.soon = String(tm.left <= TIMER_WARN_S);
    const name = el('span', 'tm-name', tm.name());
    if (tm.approx) name.append(el('small', '', ' ~'));
    row.append(el('i', 'tm-dot'), name, el('b', 'tm-time', fmtClock(tm.left)));
    return row;
  }));
}
setupHud('timers', on => { editing = on; render(); });
subscribe(type => { if (['clock', 'state', 'match-start', 'timer', 'settings', 'edit'].includes(type)) render(); });
onSettings(render);
render();
