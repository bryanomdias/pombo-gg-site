/* POMBO.GG Companion — configurações, timers do mapa, itens de alerta e voz. */
'use strict';

/* ---------- configurações (compartilhadas entre as janelas pelo localStorage) ---------- */
const SETTINGS_KEY = 'pombo.settings';
const SETTINGS_DEFAULT = {
  voice: true, volume: 0.9, voiceTimers: true, cues: {},          // avisos de voz
  timers: true, timersPos: 'minimap', timersCustom: null,          // faixa de timers no jogo
  mapTimers: true,                                                 // timer dos buffs em cima do minimapa
  alerts: true, alertsPos: 'left', alertsCustom: null, alertItems: {}, // compras dos inimigos
  buildAssistant: true, counterItems: true, autoPanel: false,      // painel Alt+P
  sync: true, steamPath: '',                                       // envio das partidas
};
function getSettings() {
  try { return { ...SETTINGS_DEFAULT, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; } catch { return { ...SETTINGS_DEFAULT }; }
}
function setSettings(patch) {
  const next = { ...getSettings(), ...patch };
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
  window.dispatchEvent(new CustomEvent('pombo-settings'));   // a mesma janela também fica sabendo
  return next;
}
// as outras janelas recebem o evento "storage" do navegador; a mesma janela recebe o nosso
function onSettings(fn) {
  window.addEventListener('storage', e => { if (e.key === SETTINGS_KEY) fn(getSettings()); });
  window.addEventListener('pombo-settings', () => fn(getSettings()));
}

/* ---------- posição das janelas no jogo ----------
 * Valores em fração da tela do jogo, para funcionar em qualquer resolução.
 * O minimapa do Deadlock fica no canto inferior direito e ocupa cerca de um terço da altura;
 * o placar fica no topo, no centro; o lado esquerdo, no meio da tela, fica livre. */
/* Onde o minimapa do Deadlock fica na tela. Em 1920x1080 o mapa visível ocupa 370x392 px (os marcadores das bases
 * passam um pouco em cima e embaixo), a 38 px da direita e 48 px de baixo. O HUD escala a partir do canto inferior
 * direito e, em telas mais largas que 16:9, fica preso à largura 16:9 centralizada (medição do HUD vanilla, projeto DeadTune).
 * Buffs das pontes em coordenadas do mapa (0–1), da referência de mapa do POMBO.GG (entities.bridge_buffs). */
function minimapRectFor(W, H) {
  const s = Math.min(W / 1920, H / 1080);
  const right = W / 2 + Math.min(W, (16 / 9) * H) / 2;      // borda direita da área do HUD
  const side = 370 * s;                                     // o mapa é quadrado; a caixa de 392 inclui os marcadores
  const bottom = H - 48 * s - (392 - 370) / 2 * s;
  return { left: right - 38 * s - side, top: bottom - side, width: side, height: side };
}
const BRIDGE_BUFFS = [{ x: 0.317, y: 0.494 }, { x: 0.683, y: 0.506 }];
const OVERLAY_SIZES = {
  timers: { v: { w: 236, h: 176 }, h: { w: 600, h: 60 } },
  alerts: { w: 320, h: 230 },
};
const TIMER_POSITIONS = {
  minimap: { label: () => L3('Acima do minimapa', 'Above the minimap', 'Encima del minimapa'), layout: 'v', place: (W, H, sz) => ({ left: W - sz.w - W * 0.012, top: H * 0.6 - sz.h }) },
  left:    { label: () => L3('Lado esquerdo', 'Left side', 'Lado izquierdo'), layout: 'v', place: (W, H, sz) => ({ left: W * 0.012, top: H * 0.58 - sz.h }) },
  top:     { label: () => L3('Abaixo do placar', 'Below the scoreboard', 'Debajo del marcador'), layout: 'h', place: (W, H, sz) => ({ left: (W - sz.w) / 2, top: H * 0.125 }) },
};
const ALERT_POSITIONS = {
  left:   { label: () => L3('Lado esquerdo', 'Left side', 'Lado izquierdo'), place: (W, H, sz) => ({ left: W * 0.012, top: H * 0.25 }) },
  top:    { label: () => L3('Abaixo do placar', 'Below the scoreboard', 'Debajo del marcador'), place: (W, H, sz) => ({ left: (W - sz.w) / 2, top: H * 0.17 }) },
  right:  { label: () => L3('Lado direito', 'Right side', 'Lado derecho'), place: (W, H, sz) => ({ left: W - sz.w - W * 0.012, top: H * 0.25 }) },
};
const L3 = (pt, en, es) => [pt, en, es][POMBO_LANGS.indexOf(POMBO_LANG)] ?? pt;

/* ---------- timers do mapa (tempo do relógio da partida, em segundos) ----------
 * Fontes: deadlock.wiki e guias atualizados (out–nov/2026). Valve muda isso com frequência:
 * edite aqui depois de patches grandes.
 * first = primeiro nascimento; every = repete em intervalo fixo; respawn = volta X s depois de limpo
 * (isso depende de quando alguém limpa, então só mostramos como informação). */
const MAP_TIMERS = [
  { id: 'small',   first: 120, respawn: 85,  voice: true, name: () => L3('Acampamentos pequenos', 'Small camps', 'Campamentos pequeños') },
  { id: 'crates',  first: 180, respawn: 180, voice: true,  name: () => L3('Caixas e estátuas', 'Crates and statues', 'Cajas y estatuas') },
  { id: 'medium',  first: 300, respawn: 290, voice: true,  name: () => L3('Acampamentos médios', 'Medium camps', 'Campamentos medianos') },
  { id: 'buffs',   first: 300, every: 300,   voice: true,  name: () => L3('Buffs das pontes', 'Bridge buffs', 'Buffs de los puentes') },
  { id: 'large',   first: 480, respawn: 335, voice: true,  name: () => L3('Acampamentos grandes', 'Large camps', 'Campamentos grandes') },
  { id: 'sinners', first: 480, respawn: 300, voice: true,  name: () => "Sinner's Sacrifice" },
  { id: 'urn',     first: 600, every: 300,   voice: true,  approx: true, noClip: true, name: () => L3('Urna de almas', 'Soul Urn', 'Urna de almas') },
];
const TIMER_WARN_S = 30;
// avisos falados: 30 s antes, 10 s antes e na hora
const TIMER_CUES = [{ kind: '30', at: 30 }, { kind: '10', at: 10 }, { kind: 'now', at: 0 }];
// a pessoa escolhe, para cada timer, quais avisos tocam (padrão: todos)
function cueEnabled(timerId, kind) {
  const c = getSettings().cues?.[timerId];
  return c?.[kind] !== false;
}
function setCue(timerId, kind, on) {
  const cues = { ...(getSettings().cues ?? {}) };
  cues[timerId] = { ...(cues[timerId] ?? {}), [kind]: on };
  setSettings({ cues });
}
// próximos nascimentos a partir do tempo atual
function upcomingTimers(now, horizon = 360) {
  const out = [];
  for (const tm of MAP_TIMERS) {
    let at = tm.first;
    if (tm.every && now > at) at = tm.first + Math.ceil((now - tm.first) / tm.every) * tm.every;
    if (at < now || at - now > horizon) continue;
    out.push({ ...tm, at, left: at - now });
  }
  return out.sort((a, b) => a.at - b.at);
}
function parseClock(text) {
  if (typeof text === 'number') return text;
  const parts = String(text ?? '').trim().split(':').map(Number);
  if (!parts.length || parts.some(n => !Number.isFinite(n))) return null;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

/* ---------- itens dos inimigos que mudam a luta ----------
 * Comparação pelo nome em inglês (o GEP manda o nome do jogo) e pelo class_name. */
const ALERT_ITEMS = [
  { id: 'unstoppable', name: 'Unstoppable', match: ['unstoppable'],          tip: () => L3('imune a controle por alguns segundos', 'immune to crowd control for a few seconds', 'inmune al control por unos segundos') },
  { id: 'metal_skin', name: 'Metal Skin', match: ['metal skin'],           tip: () => L3('fica imune a balas por pouco tempo', 'becomes immune to bullets briefly', 'se vuelve inmune a las balas un momento') },
  { id: 'ethereal_shift', name: 'Ethereal Shift', match: ['ethereal shift'],       tip: () => L3('fica intocável por um tempo', 'becomes untargetable for a while', 'se vuelve intocable un tiempo') },
  { id: 'divine_barrier', name: 'Divine Barrier', match: ['divine barrier'],       tip: () => L3('dá escudo e velocidade a um aliado', 'gives an ally a shield and speed', 'da escudo y velocidad a un aliado') },
  { id: 'healbane', name: 'Healbane / Toxic Bullets', match: ['healbane', 'toxic bullets', 'decay'], tip: () => L3('corta a sua cura', 'cuts your healing', 'reduce tu curación') },
  { id: 'curse', name: 'Curse', match: ['curse'],                tip: () => L3('pode te silenciar e travar seus itens', 'can silence you and lock your items', 'puede silenciarte y bloquear tus objetos') },
  { id: 'knockdown', name: 'Knockdown', match: ['knockdown'],            tip: () => L3('stun com atraso na cabeça do alvo', 'delayed stun on the target', 'aturdimiento con retraso sobre el objetivo') },
  { id: 'silence_wave', name: 'Silence Wave', match: ['silence wave', 'silencer'], tip: () => L3('silencia suas habilidades', 'silences your abilities', 'silencia tus habilidades') },
  { id: 'phantom_strike', name: 'Phantom Strike', match: ['phantom strike'],       tip: () => L3('salta em você e desarma', 'leaps onto you and disarms', 'salta sobre ti y desarma') },
  { id: 'refresher', name: 'Refresher', match: ['refresher'],            tip: () => L3('pode usar o ultimate duas vezes', 'can use the ultimate twice', 'puede usar la definitiva dos veces') },
  { id: 'escalating_exposure', name: 'Escalating Exposure', match: ['escalating exposure', 'mystic vulnerability'], tip: () => L3('você recebe mais dano espiritual', 'you take more spirit damage', 'recibes más daño espiritual') },
  { id: 'inhibitor', name: 'Inhibitor', match: ['inhibitor'],            tip: () => L3('reduz o seu dano', 'reduces your damage', 'reduce tu daño') },
  { id: 'leech', name: 'Leech', match: ['leech'],                tip: () => L3('rouba muita vida', 'heavy lifesteal', 'mucho robo de vida') },
  { id: 'debuff_remover', name: 'Debuff Remover', match: ['debuff remover', 'debuff reducer'], tip: () => L3('limpa os efeitos que você aplica', 'cleanses the effects you apply', 'limpia los efectos que aplicas') },
  { id: 'rescue_beam', name: 'Rescue Beam', match: ['rescue beam'],          tip: () => L3('puxa e cura aliados', 'pulls and heals allies', 'atrae y cura aliados') },
];
function alertFor(item, { ignoreSettings = false } = {}) {
  const off = ignoreSettings ? {} : (getSettings().alertItems ?? {});
  const hay = [item?.name, item?.class_name?.replace(/^upgrade_/, '').replace(/_/g, ' ')].filter(Boolean).join(' | ').toLowerCase();
  const rule = ALERT_ITEMS.find(a => a.match.some(m => hay.includes(m))) ?? null;
  return rule && off[rule.id] !== false ? rule : null;
}

/* ---------- voz ---------- */
let voiceCache = null;
function pickVoice() {
  if (!('speechSynthesis' in window)) return null;
  const voices = speechSynthesis.getVoices();
  if (!voices.length) return null;
  const want = POMBO_LOCALE.toLowerCase();
  return voices.find(v => v.lang.toLowerCase() === want) ?? voices.find(v => v.lang.toLowerCase().startsWith(want.slice(0, 2))) ?? null;
}
if ('speechSynthesis' in window) speechSynthesis.addEventListener?.('voiceschanged', () => { voiceCache = pickVoice(); });
// toca um "ding" curto antes da fala, para o aviso não se perder no som do jogo
let audioCtx = null;
function ding(volume) {
  try {
    audioCtx ??= new AudioContext();
    const o = audioCtx.createOscillator(), g = audioCtx.createGain();
    o.type = 'sine'; o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25 * volume, audioCtx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + 0.25);
    o.connect(g).connect(audioCtx.destination); o.start(); o.stop(audioCtx.currentTime + 0.3);
  } catch { /* sem áudio */ }
}
/* áudios gravados do POMBO (PT e EN). Em espanhol, ou para a urna, que não tem áudio, usamos a voz do sistema. */
const CLIP_LANGS = ['pt', 'en'];
const clipQueue = [];
let clipPlaying = false;
function clipUrl(kind, id) {
  if (!CLIP_LANGS.includes(POMBO_LANG)) return null;
  const base = location.href.replace(/\/windows\/[^/]*$/, '');
  return `${base}/audio/${POMBO_LANG}/${kind}/${id}.mp3`;
}
function playNextClip() {
  if (clipPlaying || !clipQueue.length) return;
  clipPlaying = true;
  const { url, volume } = clipQueue.shift();
  const a = new Audio(url);
  a.volume = volume;
  const done = () => { clipPlaying = false; setTimeout(playNextClip, 250); };
  a.addEventListener('ended', done);
  a.addEventListener('error', done);
  a.play().catch(done);
}
// toca o aviso de um timer; devolve false se não houver áudio para ele
function playCue(timer, kind, { force = false } = {}) {
  const s = getSettings();
  if (!force && !s.voice) return false;
  const url = timer.noClip ? null : clipUrl(kind, timer.id);
  if (!url) return false;
  clipQueue.push({ url, volume: Math.max(0, Math.min(1, Number(s.volume) || 0.9)) });
  playNextClip();
  return true;
}
function speak(text, { force = false } = {}) {
  const s = getSettings();
  if (!force && !s.voice) return false;
  ding(s.volume);
  if (!('speechSynthesis' in window)) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = POMBO_LOCALE;
  u.volume = Math.max(0, Math.min(1, Number(s.volume) || 0.9));
  u.rate = 1.05;
  voiceCache ??= pickVoice();
  if (voiceCache) u.voice = voiceCache;
  setTimeout(() => speechSynthesis.speak(u), 220);
  return true;
}
