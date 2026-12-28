/* Compras importantes dos inimigos: aparecem por 12 s, no máximo 3 ao mesmo tempo. */
'use strict';
const P = main();
const box = document.getElementById('alerts');
const SHOW_MS = 12000;
let heroes = new Map(), itemsByClass = new Map(), editing = false;

function card(a) {
  const it = itemsByClass.get(a.item.class_name);
  const row = el('div', 'al');
  const icon = el('span', 'item-icon'); icon.dataset.slot = it?.item_slot_type ?? '';
  icon.append(img(itemArt(it), ''));
  const txt = el('div', 'al-text');
  const title = el('strong');
  title.append(el('em', '', a.hero), ' ' + L3('comprou', 'bought', 'compró') + ' ', el('b', '', it?.name ?? a.item.name));
  txt.append(title, el('span', '', a.tip));
  row.append(heroBadge(heroes.get(a.hero_id), a.hero), icon, txt);
  return row;
}
function render() {
  let list = (P.state.alerts ?? []).filter(a => Date.now() - a.at < SHOW_MS).slice(0, 3);
  if (editing && !list.length) {
    const rule = ALERT_ITEMS.find(r => r.id === 'metal_skin');
    list = [{ at: Date.now(), hero_id: 13, hero: 'Haze', item: { class_name: 'upgrade_metal_skin', name: 'Metal Skin' }, tip: rule.tip() }];
  }
  box.replaceChildren(...list.map(card));
}
setupHud('alerts', on => { editing = on; render(); });
subscribe(type => { if (type === 'enemy-item' || type === 'match-start' || type === 'edit') render(); });
setInterval(render, 1000);
Promise.all([heroCatalog().catch(() => new Map()), itemCatalog().catch(() => new Map())]).then(([h, i]) => {
  heroes = h; itemsByClass = new Map([...i.values()].map(x => [x.class_name, x])); render();
});
render();
