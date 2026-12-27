/* POMBO.GG Companion — janela de fundo.
 * Detecta o Deadlock, assina os eventos oficiais do Overwolf (GEP) e guarda o estado da partida.
 * Nada aqui lê a memória do jogo nem toca nos arquivos do Deadlock. */
'use strict';
const FEATURES = ['gep_internal', 'game_info', 'match_info'];
const STORE_MATCHES = 'pombo.matches';
const STORE_STEAM = 'pombo.steamId';

const state = {
  gameRunning: false,
  gep: 'idle',            // idle | connecting | ok | down
  phase: null,
  mode: null,
  steamId: localStorage.getItem(STORE_STEAM) || null,
  matchId: null,
  clock: null,
  inMatch: false,
  roster: {},             // chave roster_N -> jogador
  items: {},              // steam_id ou nome -> itens
  outcome: null,
  history: [],            // match_history do GEP
  alerts: [],             // compras relevantes dos inimigos nesta partida
  clockS: null,
  saved: loadMatches(),
};
const listeners = new Set();
function emit(type, payload) { for (const fn of [...listeners]) { try { fn(type, payload, state); } catch (e) { console.error(e); } } }

function loadMatches() {
  try { return JSON.parse(localStorage.getItem(STORE_MATCHES) || '[]'); } catch { return []; }
}
function storeMatches() {
  state.saved = state.saved.slice(0, 200);
  localStorage.setItem(STORE_MATCHES, JSON.stringify(state.saved));
}
function parse(value) {
  if (typeof value !== 'string') return value;
  try { return JSON.parse(value); } catch { return value; }
}
const truthy = v => v === true || v === 'true' || v === 1 || v === '1';

/* ---------- leitura dos dados do GEP ---------- */
function players() { return Object.values(state.roster).filter(p => p && (p.hero_id || p.player_name)); }
function localPlayer() { return players().find(p => truthy(p.is_local)) ?? players().find(p => state.steamId && String(p.steam_id) === String(state.steamId)) ?? null; }
function itemsOf(player) {
  if (!player) return [];
  return state.items[String(player.steam_id)] ?? state.items[player.player_name] ?? [];
}
function handleInfo(info) {
  const gi = info.game_info ?? {};
  if ('phase' in gi) {
    const before = state.phase;
    state.phase = gi.phase;
    if (gi.phase === 'GameInProgress' && !state.inMatch) startMatch();
    if (gi.phase === 'PostGame' && before !== 'PostGame') finishMatch('phase');
  }
  if ('game_mode' in gi) state.mode = parse(gi.game_mode);
  if ('steam_id' in gi && gi.steam_id) { state.steamId = String(gi.steam_id); localStorage.setItem(STORE_STEAM, state.steamId); }
  if ('match_history' in gi) { const h = parse(gi.match_history); if (Array.isArray(h)) state.history = h; }

  const mi = info.match_info ?? {};
  for (const [key, raw] of Object.entries(mi)) {
    const value = parse(raw);
    if (key.startsWith('roster')) {
      if (value && typeof value === 'object' && Object.keys(value).length) state.roster[key] = value;
      else delete state.roster[key];
    } else if (key.startsWith('items')) {
      if (value && typeof value === 'object') {
        const who = String(value.steam_id && value.steam_id !== '0' ? value.steam_id : value.player_name);
        const list = Array.isArray(value.items) ? value.items : [];
        checkEnemyItems(who, value.player_name, state.items[who], list);
        state.items[who] = list;
      }
    } else if (key === 'match_id' && value) {
      state.matchId = String(value);
    } else if (key === 'match_outcome') {
      state.outcome = value?.winning_team ?? null;
    }
  }
  emit('state');
}
function handleEvents(events) {
  for (const ev of events ?? []) {
    switch (ev.name) {
      case 'match_start': startMatch(); break;
      case 'match_end': finishMatch('event'); break;
      case 'match_clock': state.clock = ev.data; state.clockS = parseClock(ev.data); tickTimers(); emit('clock'); continue;
      case 'match_outcome': state.outcome = parse(ev.data)?.winning_team ?? state.outcome; break;
      default: break;
    }
    emit('event', ev);
  }
}
function startMatch() {
  state.inMatch = true;
  state.roster = {}; state.items = {}; state.outcome = null; state.clock = null; state.clockS = null;
  state.alerts = []; firedTimers.clear(); itemsPrimed = false;
  setTimeout(() => { itemsPrimed = true; }, 15000);   // ignora a carga inicial de itens ao entrar no meio da partida
  if (getSettings().timers) showTimers();
  state.startedAt = Date.now();
  state.finished = false;
  emit('match-start');
}
// salva a partida uma vez só, mesmo que o fim chegue por mais de um caminho
function finishMatch(source) {
  if (!state.inMatch || state.finished) return;
  state.finished = true;
  setTimeout(() => {           // espera o match_outcome, que costuma chegar logo depois
    const me = localPlayer();
    const record = {
      match_id: state.matchId,
      hero_id: me ? Number(me.hero_id) || null : null,
      hero_name: me?.hero_name ?? null,
      kills: me ? Number(me.kills) || 0 : null,
      deaths: me ? Number(me.deaths) || 0 : null,
      assists: me ? Number(me.assist ?? me.assists) || 0 : null,
      souls: me ? Number(me.souls) || 0 : null,
      team: me?.team_name ?? null,
      result: state.outcome && me?.team_name ? (String(state.outcome).toUpperCase() === String(me.team_name).toUpperCase() ? 'win' : 'loss') : null,
      mode: state.mode,
      duration_s: state.startedAt ? Math.round((Date.now() - state.startedAt) / 1000) : null,
      ended_at: Date.now(),
      source,
    };
    if (record.match_id || record.hero_id) {
      state.saved = [record, ...state.saved.filter(m => !record.match_id || m.match_id !== record.match_id)];
      storeMatches();
      emit('match-saved', record);
    }
    state.inMatch = false;
    windowCall('timers', 'hide');
    emit('state');
    setTimeout(() => runSync(accountIdFromSteam64(state.steamId), 'match'), 90e3);
  }, 2500);
}

/* ---------- alertas: itens relevantes dos inimigos ---------- */
let heroNames = new Map();
heroCatalog().then(m => { heroNames = m; }).catch(() => {});
let itemsPrimed = false;
function heroLabel(p) {
  const h = heroNames.get(Number(p?.hero_id));
  if (h?.name) return h.name;
  const n = String(p?.hero_name ?? '');
  return n ? n.charAt(0) + n.slice(1).toLowerCase() : '';
}
function checkEnemyItems(who, playerName, before, after) {
  const me = localPlayer();
  const player = players().find(p => String(p.steam_id) === who || p.player_name === playerName);
  if (!me || !player || !player.team_name || player.team_name === me.team_name) return;
  if (!itemsPrimed || !before) return;            // primeira leitura: só registra
  const had = new Set(before.map(i => i.class_name));
  for (const item of after) {
    if (had.has(item.class_name)) continue;
    const rule = alertFor(item);
    if (!rule) continue;
    const alert = { at: Date.now(), clock: state.clock, hero_id: Number(player.hero_id) || null, hero: heroLabel(player), item, tip: rule.tip() };
    state.alerts = [alert, ...state.alerts].slice(0, 12);
    emit('enemy-item', alert);
  }
}

/* ---------- timers: avisos falados 30 s antes e na hora ---------- */
const firedTimers = new Set();
function tickTimers() {
  const now = state.clockS;
  if (now == null || /street/i.test(state.mode?.game_mode ?? '')) return;
  const s = getSettings();
  // inclui o que acabou de nascer (left 0 a -4) para o aviso "disponível"
  for (const tm of upcomingTimers(Math.max(0, now - 4), TIMER_WARN_S + 6)) {
    if (!tm.voice) continue;
    const left = tm.at - now;
    for (const cue of TIMER_CUES) {
      const key = tm.id + ':' + tm.at + ':' + cue.kind;
      if (firedTimers.has(key) || left > cue.at || left <= cue.at - 5) continue;
      firedTimers.add(key);
      // ao entrar no meio da partida, não dispara avisos que já passaram
      TIMER_CUES.filter(c => c.at > cue.at).forEach(c => firedTimers.add(tm.id + ':' + tm.at + ':' + c.kind));
      if (s.voiceTimers && cueEnabled(tm.id, cue.kind) && !playCue(tm, cue.kind)) {
        const n = tm.name();
        const text = { '30': L3(`${n} em 30 segundos`, `${n} in 30 seconds`, `${n} en 30 segundos`), '10': L3(`${n} em 10 segundos`, `${n} in 10 seconds`, `${n} en 10 segundos`), now: L3(`${n} disponível`, `${n} available`, `${n} disponible`) }[cue.kind];
        if (cue.kind !== '10' || !tm.noClip) speak(text);
      }
      emit('timer', { ...tm, kind: cue.kind });
    }
  }
}

/* ---------- GEP ---------- */
let gepTries = 0;
function setFeatures() {
  state.gep = 'connecting'; emit('state');
  overwolf.games.events.setRequiredFeatures(FEATURES, res => {
    if (res.success) {
      state.gep = 'ok'; gepTries = 0; emit('state');
      overwolf.games.events.getInfo(r => { if (r?.res) handleInfo(r.res); });
      return;
    }
    gepTries += 1;
    if (gepTries < 12 && state.gameRunning) setTimeout(setFeatures, 3000);
    else { state.gep = 'down'; emit('state'); }
  });
}
overwolf.games.events.onInfoUpdates2.addListener(e => { if (e?.info) handleInfo(e.info); });
overwolf.games.events.onNewEvents.addListener(e => handleEvents(e?.events));
overwolf.games.events.onError.addListener(e => console.warn('GEP error', e));

/* ---------- janelas ---------- */
function windowCall(name, action) {
  return new Promise(resolve => overwolf.windows.obtainDeclaredWindow(name, r => {
    if (!r.success) return resolve(null);
    if (action === 'show') overwolf.windows.restore(r.window.id, () => resolve(r.window));
    else if (action === 'hide') overwolf.windows.hide(r.window.id, () => resolve(r.window));
    else if (action === 'close') overwolf.windows.close(r.window.id, () => resolve(r.window));
    else resolve(r.window);
  }));
}
async function toggleOverlay() {
  const w = await windowCall('overlay');
  if (!w) return;
  overwolf.windows.getWindowState(w.id, s => {
    if (s.window_state_ex === 'normal' || s.window_state === 'normal') windowCall('overlay', 'hide');
    else windowCall('overlay', 'show');
  });
}
// a faixa de timers fica centralizada logo abaixo do placar do topo do Deadlock
const TIMERS_W = 600;
let gameSize = null;
function placeTimers(win) {
  if (!win || !gameSize?.w) return;
  const left = Math.round((gameSize.w - TIMERS_W) / 2);
  const top = Math.round(gameSize.h * 0.125) + (Number(getSettings().timersOffset) || 0);
  overwolf.windows.changePosition(win.id, Math.max(0, left), Math.max(0, top));
}
async function showTimers() { placeTimers(await windowCall('timers', 'show')); }
function openDesktop() { return windowCall('desktop', 'show'); }
function quitApp() { windowCall('timers', 'close'); windowCall('overlay', 'close'); windowCall('desktop', 'close'); overwolf.windows.getCurrentWindow(r => overwolf.windows.close(r.window.id)); }

/* ---------- detecção do jogo ---------- */
const isDeadlock = info => info && Math.floor(Number(info.id) / 10) === POMBO.GAME_ID;
function onGame(info) {
  if (isDeadlock(info)) {
    rememberGamePath(info);
    const w = info.logicalWidth || info.width, h = info.logicalHeight || info.height;
    if (w && h) gameSize = { w, h };
  }
  const running = !!(isDeadlock(info) && info.isRunning);
  if (running === state.gameRunning) return;
  state.gameRunning = running;
  if (running) { setFeatures(); windowCall('overlay', 'show'); }
  else { state.gep = 'idle'; state.inMatch = false; windowCall('overlay', 'close'); windowCall('timers', 'close'); setTimeout(() => runSync(accountIdFromSteam64(state.steamId), 'closed'), 30e3); }
  emit('state');
}
overwolf.games.onGameInfoUpdated.addListener(e => {
  if (e?.resolutionChanged && isDeadlock(e.gameInfo)) {
    gameSize = { w: e.gameInfo.logicalWidth || e.gameInfo.width, h: e.gameInfo.logicalHeight || e.gameInfo.height };
    if (state.inMatch && getSettings().timers) showTimers();
  }
  if (e?.gameInfo && (e.runningChanged || e.gameChanged)) onGame(e.gameInfo);
});
overwolf.settings.hotkeys.onPressed.addListener(e => { if (e.name === 'pombo_toggle') toggleOverlay(); });

// Aberto pela pessoa (não pelo jogo): mostra a janela do desktop.
function launchedByGame() { return /gamelaunchevent/i.test(location.search); }
overwolf.extensions.onAppLaunchTriggered.addListener(e => { if (!/gamelaunchevent/i.test(e?.origin ?? '')) openDesktop(); });
overwolf.games.getRunningGameInfo(info => {
  onGame(info);
  if (!launchedByGame() && !state.gameRunning) openDesktop();
});

/* API usada pelas outras janelas via overwolf.windows.getMainWindow() */
window.pombo = {
  state,
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  localPlayer, players, itemsOf,
  toggleOverlay, openDesktop, quitApp,
  hideOverlay: () => windowCall('overlay', 'hide'),
  clearMatches() { state.saved = []; storeMatches(); emit('state'); },
  sync, runSync: () => runSync(accountIdFromSteam64(state.steamId), 'manual'),
  setTimersVisible(on) { setSettings({ timers: on }); if (state.inMatch) (on ? showTimers() : windowCall('timers', 'hide')); },
  setTimersOffset(px) { setSettings({ timersOffset: px }); if (state.inMatch && getSettings().timers) showTimers(); },
  testVoice() {
    const buffs = MAP_TIMERS.find(x => x.id === 'buffs');
    return playCue(buffs, '30', { force: true }) || speak(L3('Buffs das pontes em 30 segundos', 'Bridge buffs in 30 seconds', 'Buffs de los puentes en 30 segundos'), { force: true });
  },
};
sync.onChange = () => emit('sync');
// envio das partidas: ao abrir o app e a cada 30 minutos
setTimeout(() => runSync(accountIdFromSteam64(state.steamId), 'start'), 20e3);
setInterval(() => runSync(accountIdFromSteam64(state.steamId), 'interval'), 30 * 60e3);
