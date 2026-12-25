/* POMBO.GG Companion — código comum às janelas (idioma, API e utilidades). */
'use strict';
const POMBO = {
  GAME_ID: 24482,
  SITE: 'https://pombo-gg-site.bryanoites.workers.dev',
  API: 'https://api.deadlock-api.com/v1',
  STEAM64_BASE: 76561197960265728n,
};

/* ---------- idioma ---------- */
// "Companion" e "POMBO" nunca são traduzidos.
const POMBO_COPY = {
  ready:            ['Pronto', 'Ready', 'Listo'],
  waitingGame:      ['Abra o Deadlock para começar', 'Open Deadlock to get started', 'Abre Deadlock para empezar'],
  gameOpen:         ['Deadlock aberto', 'Deadlock is open', 'Deadlock abierto'],
  gameClosed:       ['Deadlock fechado', 'Deadlock is closed', 'Deadlock cerrado'],
  eventsOk:         ['Eventos do jogo funcionando', 'Game events working', 'Eventos del juego funcionando'],
  eventsWait:       ['Conectando aos eventos do jogo…', 'Connecting to game events…', 'Conectando a los eventos del juego…'],
  eventsDown:       ['Os eventos do Deadlock estão fora do ar no Overwolf agora. O resto continua funcionando.', 'Deadlock game events are down on Overwolf right now. Everything else still works.', 'Los eventos de Deadlock están caídos en Overwolf ahora. Lo demás sigue funcionando.'],
  account:          ['Sua conta', 'Your account', 'Tu cuenta'],
  accountUnknown:   ['Abra o Deadlock uma vez para o Companion reconhecer sua conta Steam.', 'Open Deadlock once so the Companion can recognize your Steam account.', 'Abre Deadlock una vez para que el Companion reconozca tu cuenta de Steam.'],
  openTracker:      ['Abrir meu Tracker', 'Open my Tracker', 'Abrir mi Tracker'],
  openSite:         ['Abrir o POMBO.GG', 'Open POMBO.GG', 'Abrir POMBO.GG'],
  savedMatches:     ['Partidas salvas', 'Saved matches', 'Partidas guardadas'],
  noMatches:        ['Suas partidas aparecem aqui assim que terminarem.', 'Your matches show up here as soon as they end.', 'Tus partidas aparecen aquí en cuanto terminan.'],
  win:              ['Vitória', 'Win', 'Victoria'],
  loss:             ['Derrota', 'Loss', 'Derrota'],
  unknownResult:    ['Sem resultado', 'No result', 'Sin resultado'],
  details:          ['Ver no POMBO.GG', 'View on POMBO.GG', 'Ver en POMBO.GG'],
  hotkey:           ['Atalho no jogo', 'In-game hotkey', 'Atajo en el juego'],
  hotkeyHint:       ['mostra e esconde o Companion durante a partida. Dá para trocar nas configurações do Overwolf.', 'shows and hides the Companion during a match. You can change it in Overwolf settings.', 'muestra y oculta el Companion durante la partida. Puedes cambiarlo en la configuración de Overwolf.'],
  language:         ['Idioma', 'Language', 'Idioma'],
  safety:           ['O Companion usa só os eventos oficiais do Overwolf. Ele não lê a memória do jogo e não mexe em arquivos do Deadlock.', 'The Companion only uses official Overwolf game events. It never reads game memory or touches Deadlock files.', 'El Companion solo usa los eventos oficiales de Overwolf. No lee la memoria del juego ni toca archivos de Deadlock.'],
  waitingMatch:     ['Esperando a partida começar', 'Waiting for the match to start', 'Esperando que empiece la partida'],
  waitingMatchHint: ['Quando a partida começar, aparecem aqui os itens que mais ganham contra o time inimigo.', 'When the match starts, the items that win the most against the enemy team show up here.', 'Cuando empiece la partida, aquí aparecen los objetos que más ganan contra el equipo enemigo.'],
  you:              ['Você', 'You', 'Tú'],
  enemies:          ['Time inimigo', 'Enemy team', 'Equipo enemigo'],
  counterItems:     ['Itens contra esse time', 'Items against this team', 'Objetos contra este equipo'],
  counterHint:      ['Quanto a vitória do seu herói sobe com o item quando esses inimigos estão no outro time, nos últimos 30 dias.', 'How much your hero\'s win rate rises with the item when these enemies are on the other team, last 30 days.', 'Cuánto sube la victoria de tu héroe con el objeto cuando estos enemigos están en el otro equipo, últimos 30 días.'],
  loadingItems:     ['Calculando os itens…', 'Working out the items…', 'Calculando los objetos…'],
  noItems:          ['Ainda não há partidas suficientes para esse confronto.', 'There aren\'t enough matches for this matchup yet.', 'Todavía no hay suficientes partidas para este enfrentamiento.'],
  itemsError:       ['A Deadlock API não respondeu. Tentamos de novo em 1 minuto.', 'The Deadlock API didn\'t respond. We\'ll try again in 1 minute.', 'La Deadlock API no respondió. Lo intentamos de nuevo en 1 minuto.'],
  owned:            ['comprado', 'owned', 'comprado'],
  around:           ['por volta de', 'around', 'alrededor de'],
  matchSaved:       ['Partida salva', 'Match saved', 'Partida guardada'],
  hide:             ['Esconder', 'Hide', 'Ocultar'],
  minimize:         ['Minimizar', 'Minimize', 'Minimizar'],
  close:            ['Fechar', 'Close', 'Cerrar'],
  souls:            ['Souls', 'Souls', 'Souls'],
  ranked:           ['Ranqueada', 'Ranked', 'Clasificatoria'],
  unranked:         ['Normal', 'Unranked', 'Normal'],
  privateLobby:     ['Sala privada', 'Private lobby', 'Sala privada'],
  streetBrawl:      ['Street Brawl', 'Street Brawl', 'Street Brawl'],
};
const POMBO_LANGS = ['pt', 'en', 'es'];
function pomboLang() {
  try {
    const saved = localStorage.getItem('pombo.lang');
    if (POMBO_LANGS.includes(saved)) return saved;
  } catch { /* sem storage */ }
  const nav = (navigator.language || 'pt').slice(0, 2).toLowerCase();
  return POMBO_LANGS.includes(nav) ? nav : 'en';
}
const POMBO_LANG = pomboLang();
const POMBO_LOCALE = { pt: 'pt-BR', en: 'en-US', es: 'es-ES' }[POMBO_LANG];
const POMBO_API_LANG = { pt: 'brazilian', en: 'english', es: 'spanish' }[POMBO_LANG];
function t(key) {
  const row = POMBO_COPY[key];
  if (!row) return key;
  return row[POMBO_LANGS.indexOf(POMBO_LANG)] ?? row[0];
}
function applyCopy(root = document) {
  document.documentElement.lang = POMBO_LOCALE;
  for (const el of root.querySelectorAll('[data-t]')) el.textContent = t(el.dataset.t);
  for (const el of root.querySelectorAll('[data-t-title]')) { el.title = t(el.dataset.tTitle); el.setAttribute('aria-label', el.title); }
}

/* ---------- utilidades ---------- */
function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}
function fmt(n, digits = 0) { return Number(n).toLocaleString(POMBO_LOCALE, { maximumFractionDigits: digits, minimumFractionDigits: digits }); }
function fmtClock(seconds) {
  const s = Math.max(0, Math.round(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
function accountIdFromSteam64(steamId) {
  try {
    const id = BigInt(String(steamId)) - POMBO.STEAM64_BASE;
    return id > 0n ? String(id) : null;
  } catch { return null; }
}
function openExternal(url) {
  if (window.overwolf?.utils?.openUrlInDefaultBrowser) overwolf.utils.openUrlInDefaultBrowser(url);
  else window.open(url, '_blank', 'noopener');
}
function img(sources, cls, alt = '') {
  const list = sources.filter(Boolean);
  const node = el('img', cls);
  node.alt = alt;
  node.decoding = 'async';
  node.loading = 'lazy';
  let i = 0;
  node.addEventListener('error', () => { i += 1; if (i < list.length) node.src = list[i]; else node.hidden = true; });
  if (list.length) node.src = list[0]; else node.hidden = true;
  return node;
}

/* ---------- Deadlock API (com cache em memória e no storage) ---------- */
const apiCache = new Map();
async function apiJson(path, { ttl = 6 * 3600e3 } = {}) {
  const url = path.startsWith('http') ? path : POMBO.API + path;
  if (apiCache.has(url)) return apiCache.get(url);
  const key = 'pombo.cache.' + url;
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (saved && Date.now() - saved.at < ttl) { const p = Promise.resolve(saved.data); apiCache.set(url, p); return p; }
  } catch { /* cache corrompido: ignora */ }
  const request = fetch(url, { headers: { Accept: 'application/json' } }).then(r => {
    if (!r.ok) throw new Error('HTTP ' + r.status);
    return r.json();
  }).then(data => {
    try { localStorage.setItem(key, JSON.stringify({ at: Date.now(), data })); } catch { /* storage cheio */ }
    return data;
  });
  apiCache.set(url, request);
  request.catch(() => apiCache.delete(url));
  return request;
}
async function heroCatalog() {
  const list = await apiJson('/assets/heroes?language=' + POMBO_API_LANG).catch(() => apiJson('/assets/heroes'));
  return new Map((Array.isArray(list) ? list : []).map(h => [h.id, h]));
}
async function itemCatalog() {
  const list = await apiJson('/assets/items/by-type/upgrade?language=' + POMBO_API_LANG).catch(() => apiJson('/assets/items/by-type/upgrade'));
  return new Map((Array.isArray(list) ? list : []).map(i => [i.id, i]));
}
function heroArt(hero) {
  const im = hero?.images ?? {};
  return [im.icon_image_small_webp, im.icon_image_small, im.icon_hero_card_webp, im.icon_hero_card];
}
// ícone do herói com as iniciais por baixo, caso a imagem não carregue
function heroBadge(hero, fallbackName, cls = 'hero-icon') {
  const box = el('span', cls);
  const name = hero?.name ?? fallbackName ?? '';
  box.textContent = name.replace(/[^\p{L}\p{N} ]/gu, '').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
  box.title = name;
  box.setAttribute('aria-label', name);
  box.append(img(heroArt(hero), ''));
  return box;
}
function itemArt(item) { return [item?.shop_image_small_webp, item?.shop_image_small, item?.image_webp, item?.image]; }
function modeLabel(mode) {
  if (!mode) return '';
  if (/street/i.test(mode.game_mode ?? '')) return t('streetBrawl');
  return { Ranked: t('ranked'), Unranked: t('unranked'), PrivateLobby: t('privateLobby') }[mode.match_mode] ?? mode.match_mode ?? '';
}
