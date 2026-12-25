/* Janela do desktop: status, conta, atalho e partidas salvas. */
'use strict';
const P = main();
let heroes = new Map();
let profile = null;

function statusRow(on, warn, label, sub) {
  const row = el('div', 'status-row');
  const d = el('span', 'dot'); d.dataset.on = String(!!on); d.dataset.warn = String(!!warn);
  row.append(d, el('span', '', label));
  if (sub) row.append(el('span', 'sub', sub));
  return row;
}
function renderStatus() {
  const s = P.state;
  document.getElementById('headline').textContent = s.gameRunning ? t('gameOpen') : t('waitingGame');
  const box = document.getElementById('status');
  const rows = [statusRow(s.gameRunning, false, s.gameRunning ? t('gameOpen') : t('gameClosed'))];
  if (s.gameRunning) rows.push(statusRow(s.gep === 'ok', s.gep !== 'ok', s.gep === 'ok' ? t('eventsOk') : s.gep === 'down' ? t('eventsDown') : t('eventsWait')));
  box.replaceChildren(...rows);
}
async function loadProfile(accountId) {
  try {
    const list = await apiJson('/players/steam?account_ids=' + accountId, { ttl: 24 * 3600e3 });
    profile = Array.isArray(list) ? list[0] : null;
    renderAccount();
  } catch { /* sem perfil: mostramos só o número da conta */ }
}
function renderAccount() {
  const box = document.getElementById('account');
  const accountId = accountIdFromSteam64(P.state.steamId);
  if (!accountId) { box.replaceChildren(el('p', 'muted', t('accountUnknown'))); return; }
  if (!profile || String(profile.account_id) !== accountId) { if (profile !== false) { profile = false; loadProfile(accountId); } }
  const head = el('div', 'account');
  head.append(img([profile?.avatarfull, profile?.avatarmedium, profile?.avatar], 'avatar'));
  const who = el('div');
  who.append(el('strong', '', profile?.personaname || 'Steam ' + accountId), el('span', '', 'ID ' + accountId));
  head.append(who);
  const actions = el('div', 'actions');
  const tracker = el('button', 'btn primary', t('openTracker')); tracker.type = 'button';
  tracker.addEventListener('click', () => openExternal(POMBO.SITE + '/#tracker/' + accountId));
  const site = el('button', 'btn', t('openSite')); site.type = 'button';
  site.addEventListener('click', () => openExternal(POMBO.SITE + '/'));
  actions.append(tracker, site);
  box.replaceChildren(head, actions);
}
function renderMatches() {
  const box = document.getElementById('matches');
  const list = P.state.saved;
  if (!list.length) { box.replaceChildren(el('div', 'empty', t('noMatches'))); return; }
  const accountId = accountIdFromSteam64(P.state.steamId);
  box.replaceChildren(...list.slice(0, 30).map(m => {
    const row = el('div', 'match');
    const h = heroes.get(Number(m.hero_id));
    row.append(heroBadge(h, m.hero_name));
    const who = el('div', 'who');
    const when = new Date(m.ended_at).toLocaleString(POMBO_LOCALE, { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
    who.append(el('strong', '', h?.name ?? m.hero_name ?? '—'), el('span', '', [modeLabel(m.mode), when, m.duration_s ? fmtClock(m.duration_s) : ''].filter(Boolean).join(' · ')));
    const kda = el('div', 'kda');
    if (m.kills != null) { kda.append(`${m.kills} / ${m.deaths} / ${m.assists}`); kda.append(el('span', '', ' KDA')); }
    const res = el('div', 'res');
    res.append(el('div', m.result === 'win' ? 'result-win' : m.result === 'loss' ? 'result-loss' : 'muted', m.result === 'win' ? t('win') : m.result === 'loss' ? t('loss') : t('unknownResult')));
    if (m.match_id) {
      const a = el('a', '', t('details'));
      a.tabIndex = 0;
      const url = POMBO.SITE + '/#partida/' + m.match_id + (accountId ? '?de=' + accountId : '');
      a.addEventListener('click', () => openExternal(url));
      a.addEventListener('keydown', e => { if (e.key === 'Enter') openExternal(url); });
      res.append(a);
    }
    row.append(who, kda, res);
    return row;
  }));
}
function renderAll() { renderStatus(); renderAccount(); renderMatches(); }

applyCopy();
setupWindowChrome({
  // sem o jogo aberto, fechar a janela encerra o app; com o jogo aberto, o app continua para a janela no jogo
  onClose: () => (P.state.gameRunning ? overwolf.windows.close(currentWindowId) : P.quitApp()),
});
const langSel = document.getElementById('lang');
langSel.value = POMBO_LANG;
langSel.setAttribute('aria-label', t('language'));
langSel.addEventListener('change', () => { localStorage.setItem('pombo.lang', langSel.value); location.reload(); });
if (window.overwolf) overwolf.settings.hotkeys.get(r => {
  const hk = r?.games?.[POMBO.GAME_ID]?.find(h => h.name === 'pombo_toggle') ?? r?.globals?.find(h => h.name === 'pombo_toggle');
  if (hk?.binding) document.getElementById('hotkey').textContent = hk.binding;
});
subscribe(() => renderAll());
heroCatalog().then(h => { heroes = h; renderMatches(); }).catch(() => {});
renderAll();
