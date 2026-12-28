/* Comum às janelas do HUD (timers e alertas): modo "posicionar" com arrastar. */
'use strict';
let hudWindowId = null;
if (window.overwolf) overwolf.windows.getCurrentWindow(r => { hudWindowId = r.window.id; });
function setupHud(name, onEdit) {
  const P = main();
  const frame = document.getElementById('hud');
  const tag = el('div', 'hud-tag');
  tag.append(el('strong', '', name === 'timers' ? L3('Timers', 'Timers', 'Timers') : L3('Compras dos inimigos', 'Enemy purchases', 'Compras enemigas')),
    el('span', '', L3('Arraste para mover', 'Drag to move', 'Arrastra para mover')));
  frame.prepend(tag);
  const apply = on => { document.body.classList.toggle('editing', !!on); onEdit?.(!!on); };
  frame.addEventListener('mousedown', e => {
    if (!P.editMode || e.button !== 0 || !window.overwolf || !hudWindowId) return;
    overwolf.windows.dragMove(hudWindowId, () => {
      overwolf.windows.getCurrentWindow(r => { if (r?.window) P.saveOverlaySpot(name, r.window.left, r.window.top); });
    });
  });
  subscribe(type => { if (type === 'edit') apply(P.editMode); });
  apply(P.editMode);
}
