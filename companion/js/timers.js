/* Faixa no jogo: próximos nascimentos do mapa e compras importantes dos inimigos. */
'use strict';
const P = main();
const strip = document.getElementById('strip'), alertsEl = document.getElementById('alerts');
let heroes = new Map(), items = new Map(), itemsByClass = new Map();

function renderTimers() {
  const s = P.state;
  const now = s.clockS;
  if (now == null || !s.inMatch) { strip.replaceChildren(); return; }
  const list = upcomingTimers(now, 300).slice(0, 3);
  strip.replaceChildren(...list.map(tm => {
    const row = el('div', 'tm');
    row.dataset.id = tm.id;
    row.dataset.soon = String(tm.left <= TIMER_WARN_S);
    const name = el('span', '', tm.name());
    if (tm.approx) name.append(el('small', '', '~'));
    row.append(el('i'), name, el('b', '', fmtClock(tm.left)));
    return row;
  }));
}
function renderAlerts() {
  const recent = (P.state.alerts ?? []).filter(a => Date.now() - a.at < 20e3).slice(0, 3);
  alertsEl.replaceChildren(...recent.map(a => {
    const row = el('div', 'al');
    row.append(heroBadge(heroes.get(a.hero_id), a.hero));
    const it = itemsByClass.get(a.item.class_name);
    const icon = el('span', 'item-icon'); icon.dataset.slot = it?.item_slot_type ?? '';
    icon.append(img(itemArt(it), ''));
    const txt = el('div');
    txt.append(el('strong', '', L3(`${a.hero} comprou ${it?.name ?? a.item.name}`, `${a.hero} bought ${it?.name ?? a.item.name}`, `${a.hero} compró ${it?.name ?? a.item.name}`)), el('span', '', a.tip));
    row.append(icon, txt);
    return row;
  }));
}
subscribe(type => {
  if (type === 'clock' || type === 'state' || type === 'match-start' || type === 'timer') renderTimers();
  if (type === 'enemy-item' || type === 'match-start') renderAlerts();
});
setInterval(renderAlerts, 2000);
Promise.all([heroCatalog().catch(() => new Map()), itemCatalog().catch(() => new Map())]).then(([h, i]) => {
  heroes = h; items = i; itemsByClass = new Map([...i.values()].map(x => [x.class_name, x])); renderAlerts();
});
renderTimers();
