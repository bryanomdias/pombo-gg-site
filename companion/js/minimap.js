/* Timer dos buffs das pontes desenhado em cima do minimapa do Deadlock.
 * A janela cobre o minimapa; no modo mover, mostramos o mapa por transparência para alinhar,
 * arrastamos para mover e puxamos o canto para mudar o tamanho. */
'use strict';
const P = main();
const map = document.getElementById('map');
const ghost = document.getElementById('ghost');
let winId = null, editing = false, spots = BRIDGE_BUFFS;
if (window.overwolf) overwolf.windows.getCurrentWindow(r => { winId = r.window.id; });
document.getElementById('edit-tag').textContent = L3('Alinhe com o minimapa: arraste para mover, puxe o canto para o tamanho', 'Line it up with the minimap: drag to move, pull the corner to resize', 'Alinéalo con el minimapa: arrastra para mover, tira de la esquina para el tamaño');

const buffs = () => MAP_TIMERS.find(t => t.id === 'buffs');
function badges() {
  const now = P.state.clockS;
  let label = '', soon = false, show = false;
  if (editing && now == null) { label = '0:42'; soon = false; show = true; }
  else if (now != null && P.state.inMatch) {
    const tm = buffs();
    const next = now < tm.first ? tm.first : tm.first + Math.ceil((now - tm.first) / tm.every) * tm.every;
    const left = next - now;
    const since = now >= tm.first ? (now - tm.first) % tm.every : null;
    show = true;
    if (since != null && since < 20) { label = L3('Nasceu', 'Up', 'Apareció'); soon = true; }
    else { label = fmtClock(left); soon = left <= TIMER_WARN_S; }
  }
  for (const b of map.querySelectorAll('.buff')) b.remove();
  if (!show) return;
  for (const p of spots) {
    const b = el('div', 'buff');
    b.style.left = p.x * 100 + '%'; b.style.top = p.y * 100 + '%';
    b.dataset.soon = String(soon);
    b.append(el('i'), el('b', '', label));
    map.append(b);
  }
}
function setEditing(on) {
  editing = !!on;
  document.body.classList.toggle('editing', editing);
  badges();
}
map.addEventListener('mousedown', e => {
  if (!editing || e.button !== 0 || !window.overwolf || !winId) return;
  const save = () => overwolf.windows.getCurrentWindow(r => { if (r?.window) P.saveOverlaySpot('minimap', r.window.left, r.window.top, r.window.width, r.window.height); });
  if (e.target.id === 'grip') overwolf.windows.dragResize(winId, overwolf.windows.enums?.WindowDragEdge?.TopLeft ?? 'TopLeft', null, save);
  else overwolf.windows.dragMove(winId, save);
});
// imagem do minimapa só para alinhar no modo mover
apiJson('/assets/map').then(m => {
  ghost.src = m?.images?.minimap ?? m?.images?.plain ?? '';
  const live = (m?.entities?.bridge_buffs ?? []).filter(p => Number.isFinite(p?.left_relative) && Number.isFinite(p?.top_relative));
  if (live.length) spots = live.map(p => ({ x: p.left_relative, y: p.top_relative }));
  badges();
}).catch(() => {});
subscribe(type => {
  if (type === 'edit') setEditing(P.editMode);
  if (['clock', 'state', 'match-start', 'timer'].includes(type)) badges();
});
setEditing(P.editMode);
