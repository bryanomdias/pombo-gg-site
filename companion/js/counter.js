/* POMBO.GG Companion — Build Assistant: quem do outro time está forte e o que comprar contra ele.
 * Ameaça = Souls acima da média do time inimigo + saldo de abates. Para cada ameaça olhamos
 * os itens dela (dano de arma, espírito, cura, controle, resistência) e somamos duas coisas:
 *  1. regras: o item responde ao que a ameaça montou (ex.: muita cura → corte de cura);
 *  2. dados: quanto o item aumenta a vitória do seu herói contra aquele herói (Deadlock API, 30 dias). */
'use strict';
const lc = s => String(s ?? '').toLowerCase();
const hasAny = (name, list) => list.some(x => name.includes(x));
// sinais que os itens do inimigo dão (pelo nome em inglês)
const SIGNAL_ITEMS = {
  heal: ['leech', 'lifestrike', 'siphon bullets', 'vampiric', 'healing rite', 'rejuvenat', 'lifesteal', 'restorative', 'healing booster', 'healing nova', 'healing tempo', 'rescue beam', 'divine barrier', 'fortitude'],
  cc: ['curse', 'knockdown', 'silence', 'slowing hex', 'cold front', 'disarm', 'phantom strike', 'mystic slow', 'suppressor', 'stun'],
};
// itens que respondem a cada sinal
const ANSWERS = [
  { id: 'heal', names: ['healbane', 'toxic bullets', 'decay'], reason: h => L3(`corta a cura de ${h}`, `cuts ${h}'s healing`, `corta la curación de ${h}`) },
  { id: 'weapon', names: ['bullet resilience', 'bullet armor', 'metal skin', 'return fire', 'reactive barrier'], reason: h => L3(`${h} bate com arma`, `${h} deals gun damage`, `${h} pega con arma`) },
  { id: 'spirit', names: ['spirit armor', 'spirit resilience', 'reactive barrier'], reason: h => L3(`${h} bate com espírito`, `${h} deals spirit damage`, `${h} pega con espíritu`) },
  { id: 'cc', names: ['debuff remover', 'debuff reducer', 'unstoppable', 'ethereal shift'], reason: h => L3(`${h} tem muito controle`, `${h} has lots of crowd control`, `${h} tiene mucho control`) },
  { id: 'tank', names: ['spirit shredder', 'escalating exposure', 'mystic vulnerability', 'crippling headshot', 'armor piercing', 'inhibitor'], reason: h => L3(`${h} está tanque`, `${h} is tanky`, `${h} está tanque`) },
];
const TAG = {
  weapon: () => L3('Arma', 'Gun', 'Arma'), spirit: () => L3('Espírito', 'Spirit', 'Espíritu'),
  tank: () => L3('Tanque', 'Tank', 'Tanque'), heal: () => L3('Cura', 'Healing', 'Curación'), cc: () => L3('Controle', 'Control', 'Control'),
};

// perfil de um inimigo a partir dos itens que ele tem
function enemyProfile(list, byClass, enNames) {
  const spend = { weapon: 0, spirit: 0, vitality: 0 };
  let heal = 0, cc = 0;
  for (const it of list ?? []) {
    const c = byClass.get(it.class_name);
    const name = lc(enNames.get(c?.id) ?? it.name ?? it.class_name);
    if (c?.item_slot_type in spend) spend[c.item_slot_type] += Number(c.cost) || 0;
    if (hasAny(name, SIGNAL_ITEMS.heal)) heal += 1;
    if (hasAny(name, SIGNAL_ITEMS.cc)) cc += 1;
  }
  const total = spend.weapon + spend.spirit + spend.vitality || 1;
  return {
    weapon: spend.weapon / total, spirit: spend.spirit / total, tank: spend.vitality / total,
    heal: Math.min(1, heal / 2), cc: Math.min(1, cc / 2), spent: total,
  };
}
// quem está forte: Souls acima da média do time e saldo de abates
function rankThreats(enemies) {
  const souls = enemies.map(p => Number(p.souls) || 0);
  const avg = souls.reduce((a, b) => a + b, 0) / (souls.length || 1) || 1;
  return enemies.map(p => {
    const k = Number(p.kills) || 0, d = Number(p.deaths) || 0;
    return { p, score: (Number(p.souls) || 0) / avg + 0.08 * (k - d) };
  }).sort((a, b) => b.score - a.score);
}
// pontua os itens da loja contra as ameaças
function recommend({ threats, profiles, lifts, catalog, enNames, owned, heroName }) {
  const out = [];
  const wsum = threats.reduce((a, t) => a + t.w, 0) || 1;
  for (const item of catalog.values()) {
    if (owned.has(item.id) || item.shopable === false || item.disabled) continue;
    const name = lc(enNames.get(item.id) ?? item.name);
    let score = 0, best = null;
    for (const t of threats) {
      const prof = profiles.get(t.key);
      const w = t.w / wsum;
      let rule = 0, ruleWhy = null;
      for (const a of ANSWERS) {
        if (!hasAny(name, a.names)) continue;
        const need = a.id === 'weapon' ? prof.weapon : a.id === 'spirit' ? prof.spirit : a.id === 'tank' ? prof.tank : prof[a.id];
        if (need > 0.34 && need * 0.05 > rule) { rule = need * 0.05; ruleWhy = a.reason(heroName(t.p)); }
      }
      const lift = lifts.get(t.heroId)?.get(item.id) ?? 0;
      const part = w * (rule + Math.max(-0.02, lift));
      score += part;
      const why = rule >= Math.max(lift, 0) && ruleWhy ? ruleWhy : lift > 0.004 ? L3(`+${fmt(lift * 100, 1)}% contra ${heroName(t.p)}`, `+${fmt(lift * 100, 1)}% vs ${heroName(t.p)}`, `+${fmt(lift * 100, 1)}% contra ${heroName(t.p)}`) : null;
      if (why && (!best || part > best.part)) best = { part, why };
    }
    if (score > 0.006 && best) out.push({ item, score, why: best.why });
  }
  return out.sort((a, b) => b.score - a.score);
}
// diferença de vitória do seu herói com cada item quando o inimigo é um herói específico
function liftsFrom(vs, all) {
  const overall = new Map((all ?? []).map(r => [r.item_id, r]));
  const m = new Map();
  for (const r of vs ?? []) {
    const o = overall.get(r.item_id);
    if (!o || r.matches < 30 || o.matches < 80) continue;
    const lift = r.wins / r.matches - o.wins / o.matches;
    m.set(r.item_id, lift * (r.matches / (r.matches + 200)));
  }
  return m;
}
