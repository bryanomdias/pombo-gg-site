/* POMBO.GG Companion — envio das partidas pelo cache do Steam.
 * Igual à primeira parte da ferramenta oficial da Deadlock API (deadlock-api-ingest): quando o jogo
 * abre o histórico, o Steam guarda em appcache/httpcache arquivos com o endereço do replay
 * (replayNNN.valve.net/1422450/<partida>_<salt>.meta.bz2). Lemos só o começo desses arquivos,
 * tiramos o número da partida e o salt e mandamos para a Deadlock API, que baixa a partida da Valve.
 * Não toca no processo do Deadlock, não lê memória e não usa a sessão Steam. */
'use strict';
const SYNC_SEEN = 'pombo.sync.seen';      // arquivos do cache já lidos
const SYNC_SENT = 'pombo.sync.sent';      // partidas já enviadas
const SYNC_STATUS = 'pombo.sync.status';
const REPLAY_RE = /replay(\d+)\.valve\.net\/1422450\/(\d+)_(\d+)\.(meta|dem)\.bz2/g;

const sync = {
  status: (() => { try { return JSON.parse(localStorage.getItem(SYNC_STATUS) || 'null'); } catch { return null; } })()
    ?? { state: 'idle', sent: 0, found: 0, lastRun: null, error: null, steamPath: null },
  running: false,
  onChange: null,
};
function saveSync(patch) {
  Object.assign(sync.status, patch);
  localStorage.setItem(SYNC_STATUS, JSON.stringify(sync.status));
  sync.onChange?.(sync.status);
}
const loadSet = key => { try { return new Set(JSON.parse(localStorage.getItem(key) || '[]')); } catch { return new Set(); } };
const saveSet = (key, set, cap) => localStorage.setItem(key, JSON.stringify([...set].slice(-cap)));

const io = {
  dir: path => new Promise(r => overwolf.io.dir(path, res => r(res?.success ? res.data ?? [] : null))),
  exist: path => new Promise(r => overwolf.io.exist(path, res => r(!!(res?.success && res.exist)))),
  head: path => new Promise(r => overwolf.io.readTextFile(path, { encoding: 'UTF8', maxBytesToRead: 400, offset: 0 }, res => {
    if (!res?.success) return r('');
    const c = res.content;
    r(Array.isArray(c) ? String.fromCharCode(...c) : String(c ?? ''));
  })),
};
// pasta do Steam: a configurada, a que o próprio jogo revela pelo caminho do executável, ou a padrão
let gameExecutable = null;
function rememberGamePath(info) { if (info?.executionPath) gameExecutable = String(info.executionPath).replace(/\\/g, '/'); }
async function steamRoots() {
  const s = getSettings();
  const list = [];
  if (s.steamPath) list.push(s.steamPath.replace(/\\/g, '/').replace(/\/+$/, ''));
  if (gameExecutable) {
    const i = gameExecutable.toLowerCase().indexOf('/steamapps/');
    if (i > 0) list.push(gameExecutable.slice(0, i));
  }
  list.push('C:/Program Files (x86)/Steam', 'C:/Program Files/Steam');
  return [...new Set(list)];
}
async function findCache() {
  for (const root of await steamRoots()) {
    const dir = root + '/appcache/httpcache';
    if (await io.exist(dir)) return { root, dir };
  }
  return null;
}
async function walk(dir, out, depth = 0) {
  const entries = await io.dir(dir);
  if (!entries || depth > 4) return;
  for (const e of entries) {
    const p = dir + '/' + e.name;
    if (e.type === 'dir') await walk(p, out, depth + 1);
    else out.push(p);
  }
}
async function pool(items, size, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: size }, async () => { while (i < items.length) { const k = i++; await fn(items[k]); } }));
}
async function postSalts(salts, accountId) {
  const body = salts.map(s => ({ ...s, username: 'pombo-companion:' + (accountId ?? '0') }));
  const res = await fetch(POMBO.API + '/matches/salts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  if (!res.ok) throw new Error('HTTP ' + res.status);
}
async function runSync(accountId, reason = 'manual') {
  if (sync.running || !window.overwolf?.io) return;
  if (!getSettings().sync && reason !== 'manual') return;
  sync.running = true;
  saveSync({ state: 'scanning', error: null });
  try {
    const cache = await findCache();
    if (!cache) { saveSync({ state: 'nosteam', steamPath: null }); return; }
    const files = [];
    await walk(cache.dir, files);
    const seen = loadSet(SYNC_SEEN), sent = loadSet(SYNC_SENT);
    const fresh = files.filter(f => !seen.has(f));
    const byMatch = new Map();
    await pool(fresh, 6, async f => {
      seen.add(f);
      const head = await io.head(f);
      for (const m of head.matchAll(REPLAY_RE)) {
        const [, cluster, match, salt, kind] = m;
        const cur = byMatch.get(match) ?? { match_id: Number(match), cluster_id: Number(cluster), metadata_salt: null, replay_salt: null };
        if (kind === 'meta') cur.metadata_salt = Number(salt); else cur.replay_salt = Number(salt);
        byMatch.set(match, cur);
      }
    });
    const toSend = [...byMatch.values()].filter(s => !sent.has(String(s.match_id)));
    for (let i = 0; i < toSend.length; i += 200) {
      const chunk = toSend.slice(i, i + 200);
      await postSalts(chunk, accountId);
      chunk.forEach(s => sent.add(String(s.match_id)));
    }
    saveSet(SYNC_SEEN, seen, 40000); saveSet(SYNC_SENT, sent, 5000);
    saveSync({ state: 'ok', steamPath: cache.root, found: byMatch.size, sent: sent.size, lastRun: Date.now(), lastNew: toSend.length });
  } catch (e) {
    console.warn('sync', e);
    saveSync({ state: 'error', error: String(e.message || e), lastRun: Date.now() });
  } finally {
    sync.running = false;
  }
}
