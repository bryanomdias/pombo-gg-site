/* Contagem dos buffs das pontes escrita em cima de cada ponte do minimapa. A janela é posicionada
 * sozinha sobre o minimapa (ver minimapRectFor) e nunca recebe cliques. */
'use strict';
const P = main();
const map = document.getElementById('map');
let spots = BRIDGE_BUFFS;
const buffs = MAP_TIMERS.find(t => t.id === 'buffs');

function render() {
  const now = P.state.clockS;
  if (now == null || !P.state.inMatch) { map.replaceChildren(); return; }
  const next = now < buffs.first ? buffs.first : buffs.first + Math.ceil((now - buffs.first) / buffs.every) * buffs.every;
  const left = Math.max(0, next - now);
  const label = fmtClock(left === 0 ? buffs.every : left);
  const soon = left > 0 && left <= TIMER_WARN_S;
  map.replaceChildren(...spots.map(p => {
    const b = el('b', 'buff', label);
    b.style.left = p.x * 100 + '%'; b.style.top = p.y * 100 + '%';
    b.dataset.soon = String(soon);
    return b;
  }));
}
apiJson('/assets/map').then(m => {
  const live = (m?.entities?.bridge_buffs ?? []).filter(p => Number.isFinite(p?.left_relative) && Number.isFinite(p?.top_relative));
  if (live.length) { spots = live.map(p => ({ x: p.left_relative, y: p.top_relative })); render(); }
}).catch(() => {});
subscribe(type => { if (['clock', 'state', 'match-start'].includes(type)) render(); });
render();
