// Dropzone Royale online: accounts, saved progress, friends, parties,
// matchmaking and four game servers (worker threads) that run the matches.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Worker } from 'node:worker_threads';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8130);
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');
const DATA_FILE = path.join(DATA_DIR, 'accounts.json');
// Multiplayer opened Thursday, December 3, 2026 at 11:30 AM Eastern.
const OPEN_AT = Date.parse(process.env.MP_OPEN_AT || '2026-12-03T16:30:00Z');
const OPEN_NOW = process.env.MP_OPEN_NOW === '1';
const SERVER_NAMES = ['Server 1', 'Server 2', 'Server 3', 'Server 4'];
const MAX_MATCHES_PER_SERVER = 3;
const LOBBY_SECONDS = Number(process.env.LOBBY_SECONDS || 20);
const MAX_HUMANS = 24;
const MODE_SIZE = { solo: 1, duo: 2, squad: 4 };
const ONLINE_MS = 20000;

// ---------------------------------------------------------------- storage
let db = { users: {}, tokens: {} };
try { db = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8')); } catch (e) { /* first run */ }
// Null-prototype maps so names like "__proto__" can never reach Object.prototype.
db.users = Object.assign(Object.create(null), db.users || {});
db.tokens = Object.assign(Object.create(null), db.tokens || {});
const RESERVED = /^(__proto__|constructor|prototype|hasownproperty|tostring|valueof)$/i;
const MAX_ACCOUNTS = 5000;
const MAX_PROFILE_BYTES = 32000;
let saveTimer = null;
function persist() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = DATA_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, DATA_FILE);
  }, 400);
}

const isOpen = () => OPEN_NOW || Date.now() >= OPEN_AT;

function hashPassword(pw, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(pw, salt, 64).toString('hex');
  return { salt, hash };
}
function checkPassword(user, pw) {
  const { hash } = hashPassword(pw, user.salt);
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(user.hash, 'hex'));
}

const NAME_RE = /^[A-Za-z0-9_ -]{3,16}$/;
const USER_RE = /^[A-Za-z0-9_]{3,16}$/;
function displayTaken(name, except) {
  const low = name.trim().toLowerCase();
  return Object.entries(db.users).some(([k, u]) => k !== except && (u.display || '').toLowerCase() === low);
}
function findUser(name) {
  if (!name) return null;
  const low = String(name).trim().toLowerCase();
  if (RESERVED.test(low)) return null;
  if (Object.hasOwn(db.users, low)) return low;
  for (const [k, u] of Object.entries(db.users)) if ((u.display || '').toLowerCase() === low) return k;
  return null;
}

// ---------------------------------------------------------------- live state
const live = new Map(); // lname -> { lastSeen, ws, outbox, snap, match, queue, party, invites }
function L(lname) {
  let s = live.get(lname);
  if (!s) { s = { lastSeen: 0, ws: null, outbox: [], snap: null, match: null, queue: null, party: null, invites: [] }; live.set(lname, s); }
  return s;
}
const online = (lname) => { const s = live.get(lname); return !!s && (Date.now() - s.lastSeen < ONLINE_MS || (s.ws && s.ws.readyState === 1)); };
const parties = new Map(); // id -> { id, leader, members: [] }

function pushTo(lname, data, isSnap = false) {
  const s = L(lname);
  if (s.ws && s.ws.readyState === 1) { s.ws.send(data); return; }
  if (isSnap) s.snap = data;
  else { s.outbox.push(data); if (s.outbox.length > 40) s.outbox.shift(); }
}

// ---------------------------------------------------------------- game servers
function startWorker(srv) {
  const worker = new Worker(path.join(ROOT, 'server', 'sim.js'), { workerData: { serverId: srv.id } });
  srv.worker = worker;
  worker.on('message', (m) => onWorker(srv, m));
  worker.on('error', (e) => console.error(`${srv.name} crashed`, e));
  worker.on('exit', () => {
    if (srv.worker !== worker) return;
    // Bring the server back and release everyone who was in its matches.
    console.error(`${srv.name} stopped, restarting`);
    const ids = new Set(srv.matches.map((x) => x.id));
    for (const s of live.values()) if (s.match && s.match.server === srv.id) { s.match = null; s.snap = null; }
    srv.matches = [];
    srv.pending = 0;
    void ids;
    setTimeout(() => startWorker(srv), 1000);
  });
}
const servers = SERVER_NAMES.map((name, i) => {
  const srv = { id: i + 1, name, worker: null, matches: [], pending: 0, queues: new Map() };
  startWorker(srv);
  return srv;
});

function onWorker(srv, m) {
  if (m.type === 'toClient') {
    pushTo(m.netId, m.data, m.data.startsWith('{"t":"snap"'));
  } else if (m.type === 'load') {
    srv.matches = m.matches;
  } else if (m.type === 'matchStarted') {
    srv.pending = Math.max(0, srv.pending - 1);
    console.log(`${srv.name}: match ${m.matchId} ready in ${m.setupMs.toFixed(0)} ms`);
  } else if (m.type === 'humanDone') {
    const s = live.get(m.netId);
    if (s && s.match) s.match.done = true;
  } else if (m.type === 'matchClosed') {
    for (const s of live.values()) if (s.match && s.match.matchId === m.matchId) s.match = null;
    srv.matches = srv.matches.filter((x) => x.id !== m.matchId);
  }
}

function queueKey(mode, ranked) { return `${mode}:${ranked ? 'r' : 'c'}`; }

function leaveQueue(lname) {
  const s = live.get(lname);
  if (!s || !s.queue) return;
  const srv = servers.find((x) => x.id === s.queue.server);
  const q = srv && srv.queues.get(s.queue.key);
  if (q) {
    for (const g of q.groups) if (g.members.some((m) => m.lname === lname)) {
      for (const m of g.members) { const ms = live.get(m.lname); if (ms) ms.queue = null; }
    }
    q.groups = q.groups.filter((g) => !g.members.some((m) => m.lname === lname));
    if (!q.groups.length) srv.queues.delete(s.queue.key);
  }
  s.queue = null;
}

function startMatchFor(srv, key, q) {
  const [mode, r] = key.split(':');
  const matchId = crypto.randomBytes(6).toString('hex');
  const humans = [];
  let team = 0;
  let rankSum = 0;
  for (const g of q.groups) {
    for (const m of g.members) {
      humans.push({ ...m, team });
      rankSum += m.rankIdx || 0;
      const s = L(m.lname);
      s.queue = null;
      s.match = { server: srv.id, matchId, done: false };
      s.snap = null;
    }
    team++;
  }
  srv.pending++;
  srv.worker.postMessage({
    type: 'create', matchId, mode, ranked: r === 'r',
    rankIdx: humans.length ? Math.round(rankSum / humans.length) : 0,
    humans: humans.map((h) => ({ netId: h.lname, name: h.name, team: h.team, skin: h.skin, glider: h.glider, pickaxe: h.pickaxe, crown: h.crown })),
  });
}

setInterval(() => {
  const now = Date.now();
  for (const srv of servers) {
    for (const [key, q] of srv.queues) {
      q.groups = q.groups.filter((g) => g.members.every((m) => online(m.lname)));
      if (!q.groups.length) { srv.queues.delete(key); continue; }
      const count = q.groups.reduce((n, g) => n + g.members.length, 0);
      const busy = srv.matches.length + srv.pending >= MAX_MATCHES_PER_SERVER;
      if (busy) { q.startAt = Math.max(q.startAt, now + 3000); continue; }
      if (now >= q.startAt || count >= MAX_HUMANS) {
        srv.queues.delete(key);
        startMatchFor(srv, key, q);
      }
    }
  }
}, 500);

// ---------------------------------------------------------------- http helpers
function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    'Content-Type': 'application/json',
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
  });
  res.end(body);
}
function readBody(req, limit = 200000) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > limit) { reject(new Error('too big')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch (e) { reject(new Error('bad json')); }
    });
    req.on('error', reject);
  });
}
function authUser(req, url) {
  const h = req.headers.authorization || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : url.searchParams.get('token');
  if (!tok || typeof tok !== 'string') return null;
  if (!Object.hasOwn(db.tokens, tok)) return null;
  const lname = db.tokens[tok];
  if (!lname || !Object.hasOwn(db.users, lname)) return null;
  L(lname).lastSeen = Date.now();
  return lname;
}
function newToken(lname) {
  const tok = crypto.randomBytes(32).toString('hex');
  db.tokens[tok] = lname;
  persist();
  return tok;
}

const attempts = new Map();
function limited(key, max = 20) {
  const now = Date.now();
  const a = (attempts.get(key) || []).filter((t) => now - t < 60000);
  a.push(now);
  attempts.set(key, a);
  return a.length > max;
}
setInterval(() => {
  const now = Date.now();
  for (const [k, a] of attempts) if (!a.length || now - a[a.length - 1] > 60000) attempts.delete(k);
}, 60000).unref();
function clientIp(req) {
  const xf = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return xf || req.socket.remoteAddress || '';
}

function partyOf(lname) {
  const s = live.get(lname);
  const p = s && s.party ? parties.get(s.party) : null;
  return p || null;
}
function leaveParty(lname) {
  const p = partyOf(lname);
  if (!p) return;
  p.members = p.members.filter((m) => m !== lname);
  L(lname).party = null;
  if (!p.members.length) parties.delete(p.id);
  else if (p.leader === lname) p.leader = p.members[0];
}

function friendView(lname) {
  const u = db.users[lname];
  const s = live.get(lname);
  return {
    username: lname, name: u.display, online: online(lname),
    status: s && s.match && !s.match.done ? 'In a match' : s && s.queue ? 'In queue' : online(lname) ? 'Online' : 'Offline',
    rank: u.profile && typeof u.profile.rankXp === 'number' ? u.profile.rankXp : 0,
  };
}

function stateFor(lname) {
  const u = db.users[lname];
  const s = L(lname);
  const p = partyOf(lname);
  let queue = null;
  if (s.queue) {
    const srv = servers.find((x) => x.id === s.queue.server);
    const q = srv && srv.queues.get(s.queue.key);
    if (q) {
      queue = {
        server: srv.id, serverName: srv.name, key: s.queue.key,
        players: q.groups.reduce((n, g) => n + g.members.length, 0),
        startsIn: Math.max(0, Math.ceil((q.startAt - Date.now()) / 1000)),
        busy: srv.matches.length + srv.pending >= MAX_MATCHES_PER_SERVER,
      };
    }
  }
  return {
    username: lname, name: u.display,
    friends: (u.friends || []).filter((f) => db.users[f]).map(friendView),
    requests: (u.requests || []).filter((f) => db.users[f]).map((f) => ({ username: f, name: db.users[f].display })),
    party: p ? { id: p.id, leader: p.leader, members: p.members.map((m) => ({ username: m, name: db.users[m].display, online: online(m) })) } : null,
    invites: s.invites.filter((i) => parties.has(i.party) && Date.now() - i.at < 120000)
      .map((i) => ({ from: i.from, name: db.users[i.from] ? db.users[i.from].display : i.from, party: i.party })),
    queue,
    match: s.match && !s.match.done ? s.match : null,
    open: isOpen(), openAt: OPEN_AT, now: Date.now(),
  };
}

function serverList() {
  return servers.map((s) => ({
    id: s.id, name: s.name,
    matches: s.matches.length + s.pending, maxMatches: MAX_MATCHES_PER_SERVER,
    players: s.matches.reduce((n, m) => n + m.humans, 0),
    queued: [...s.queues.values()].reduce((n, q) => n + q.groups.reduce((k, g) => k + g.members.length, 0), 0),
    msPerTick: s.matches.length ? Math.max(...s.matches.map((m) => m.msPerTick)) : 0,
  }));
}

// ---------------------------------------------------------------- routes
async function api(req, res, url) {
  const p = url.pathname;
  const m = req.method;
  if (m === 'OPTIONS') return json(res, 204, {});
  const ip = clientIp(req);

  if (p === '/api/servers' && m === 'GET') {
    return json(res, 200, { open: isOpen(), openAt: OPEN_AT, now: Date.now(), servers: serverList() });
  }

  if ((p === '/api/register' || p === '/api/login') && m === 'POST') {
    if (limited(ip)) return json(res, 429, { error: 'Too many tries. Wait a minute' });
    const b = await readBody(req, MAX_PROFILE_BYTES + 2000);
    const username = String(b.username || '').trim();
    const password = String(b.password || '');
    const lname = username.toLowerCase();
    if (p === '/api/register') {
      if (!USER_RE.test(username) || RESERVED.test(username)) return json(res, 400, { error: 'Usernames are 3 to 16 letters, numbers or _' });
      if (Object.keys(db.users).length >= MAX_ACCOUNTS) return json(res, 503, { error: 'Sign-ups are full right now' });
      if (password.length < 6 || password.length > 100) return json(res, 400, { error: 'Passwords need at least 6 characters' });
      if (Object.hasOwn(db.users, lname) || displayTaken(username)) return json(res, 409, { error: 'That username is taken' });
      const { salt, hash } = hashPassword(password);
      db.users[lname] = { display: username, salt, hash, profile: null, friends: [], requests: [], created: Date.now() };
      if (b.profile && typeof b.profile === 'object') db.users[lname].profile = b.profile;
      persist();
      return json(res, 200, { token: newToken(lname), username: lname, name: username, profile: db.users[lname].profile });
    }
    if (limited(`user:${lname}`, 8)) return json(res, 429, { error: 'Too many tries for that account. Wait a minute' });
    const u = Object.hasOwn(db.users, lname) ? db.users[lname] : null;
    if (!u || !checkPassword(u, password)) return json(res, 401, { error: 'Wrong username or password' });
    return json(res, 200, { token: newToken(lname), username: lname, name: u.display, profile: u.profile });
  }

  const me = authUser(req, url);
  if (!me) return json(res, 401, { error: 'Sign in first' });
  const user = db.users[me];

  if (p === '/api/logout' && m === 'POST') {
    const tok = (req.headers.authorization || '').slice(7);
    delete db.tokens[tok];
    persist();
    leaveQueue(me);
    leaveParty(me);
    return json(res, 200, { ok: true });
  }
  if (p === '/api/me' && m === 'GET') return json(res, 200, { ...stateFor(me), profile: user.profile });
  if (p === '/api/state' && m === 'GET') return json(res, 200, stateFor(me));
  if (p === '/api/profile' && m === 'PUT') {
    if (limited(`save:${me}`, 30)) return json(res, 429, { error: 'Saving too often' });
    const b = await readBody(req, MAX_PROFILE_BYTES);
    if (!b.profile || typeof b.profile !== 'object') return json(res, 400, { error: 'No profile' });
    user.profile = b.profile;
    persist();
    return json(res, 200, { ok: true });
  }
  if (p === '/api/name' && m === 'POST') {
    const b = await readBody(req);
    const name = String(b.name || '').trim().replace(/\s+/g, ' ');
    if (!NAME_RE.test(name)) return json(res, 400, { error: 'Names are 3 to 16 letters, numbers, spaces, _ or -' });
    const low = name.toLowerCase();
    if (displayTaken(name, me) || RESERVED.test(low) || (low !== me && Object.hasOwn(db.users, low))) return json(res, 409, { error: 'Someone already uses that name' });
    user.display = name;
    persist();
    return json(res, 200, { ok: true, name });
  }

  // Friends.
  if (p.startsWith('/api/friends/') && m === 'POST') {
    const b = await readBody(req);
    const other = findUser(b.name);
    const act = p.slice('/api/friends/'.length);
    if (!other || other === me) return json(res, 404, { error: 'No player with that name' });
    const o = db.users[other];
    user.friends = user.friends || []; user.requests = user.requests || [];
    o.friends = o.friends || []; o.requests = o.requests || [];
    if (act === 'add') {
      if (user.friends.includes(other)) return json(res, 200, { ok: true, msg: 'Already friends' });
      if (user.requests.includes(other)) {
        // They already asked: accept straight away.
        user.requests = user.requests.filter((x) => x !== other);
        user.friends.push(other); if (!o.friends.includes(me)) o.friends.push(me);
        persist();
        return json(res, 200, { ok: true, msg: `You and ${o.display} are now friends` });
      }
      if (!o.requests.includes(me)) o.requests.push(me);
      if (o.requests.length > 50) o.requests.shift();
      persist();
      return json(res, 200, { ok: true, msg: `Friend request sent to ${o.display}` });
    }
    if (act === 'accept') {
      if (!user.requests.includes(other)) return json(res, 400, { error: 'No request from that player' });
      user.requests = user.requests.filter((x) => x !== other);
      if (!user.friends.includes(other)) user.friends.push(other);
      if (!o.friends.includes(me)) o.friends.push(me);
      persist();
      return json(res, 200, { ok: true, msg: `You and ${o.display} are now friends` });
    }
    if (act === 'decline') {
      user.requests = user.requests.filter((x) => x !== other);
      persist();
      return json(res, 200, { ok: true });
    }
    if (act === 'remove') {
      user.friends = user.friends.filter((x) => x !== other);
      o.friends = o.friends.filter((x) => x !== me);
      persist();
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'Unknown action' });
  }

  // Parties: up to four friends who queue together.
  if (p.startsWith('/api/party/') && m === 'POST') {
    const b = await readBody(req);
    const act = p.slice('/api/party/'.length);
    if (act === 'invite') {
      const other = findUser(b.name);
      if (!other || !(user.friends || []).includes(other)) return json(res, 400, { error: 'You can only invite friends' });
      if (!online(other)) return json(res, 400, { error: `${db.users[other].display} is offline` });
      let party = partyOf(me);
      if (!party) {
        party = { id: crypto.randomBytes(5).toString('hex'), leader: me, members: [me] };
        parties.set(party.id, party);
        L(me).party = party.id;
      }
      if (party.members.length >= 4) return json(res, 400, { error: 'Parties hold up to four players' });
      if (party.members.includes(other)) return json(res, 200, { ok: true });
      const os = L(other);
      os.invites = os.invites.filter((i) => i.from !== me);
      os.invites.push({ from: me, party: party.id, at: Date.now() });
      return json(res, 200, { ok: true, msg: `Invite sent to ${db.users[other].display}` });
    }
    if (act === 'accept') {
      const s = L(me);
      const inv = s.invites.find((i) => i.party === b.party);
      const party = inv && parties.get(inv.party);
      if (!party) return json(res, 400, { error: 'That invite expired' });
      if (party.members.length >= 4) return json(res, 400, { error: 'That party is full' });
      leaveQueue(me);
      leaveParty(me);
      for (const mm of party.members) leaveQueue(mm);
      party.members.push(me);
      s.party = party.id;
      s.invites = s.invites.filter((i) => i !== inv);
      return json(res, 200, { ok: true });
    }
    if (act === 'decline') {
      const s = L(me);
      s.invites = s.invites.filter((i) => i.party !== b.party);
      return json(res, 200, { ok: true });
    }
    if (act === 'leave') {
      const party = partyOf(me);
      if (party) for (const mm of party.members) leaveQueue(mm);
      leaveParty(me);
      return json(res, 200, { ok: true });
    }
    if (act === 'kick') {
      const party = partyOf(me);
      const other = findUser(b.name);
      if (!party || party.leader !== me || !other || !party.members.includes(other)) return json(res, 400, { error: 'Only the party leader can do that' });
      for (const mm of party.members) leaveQueue(mm);
      leaveParty(other);
      return json(res, 200, { ok: true });
    }
    return json(res, 404, { error: 'Unknown action' });
  }

  // Matchmaking.
  if (p === '/api/queue' && m === 'POST') {
    if (!isOpen()) return json(res, 403, { error: 'Multiplayer opens Friday, December 4 at 8:30 AM Eastern', openAt: OPEN_AT });
    const b = await readBody(req);
    const mode = MODE_SIZE[b.mode] ? b.mode : 'solo';
    const srv = servers.find((s) => s.id === Number(b.server)) || servers[0];
    const party = partyOf(me);
    if (party && party.leader !== me) return json(res, 400, { error: 'Your party leader picks the mode and starts the queue' });
    const members = party ? party.members : [me];
    if (members.length > MODE_SIZE[mode]) {
      return json(res, 400, { error: `Your party has ${members.length} players. Pick ${members.length === 2 ? 'Duo or Squad' : 'Squad'}` });
    }
    for (const mm of members) {
      leaveQueue(mm);
      const ms = live.get(mm);
      if (ms && ms.match && !ms.match.done) return json(res, 400, { error: `${db.users[mm].display} is still in a match` });
    }
    const key = queueKey(mode, !!b.ranked);
    let q = srv.queues.get(key);
    if (!q) { q = { groups: [], startAt: Date.now() + LOBBY_SECONDS * 1000 }; srv.queues.set(key, q); }
    const loadout = (lname) => {
      const prof = db.users[lname].profile || {};
      const own = lname === me ? (b.loadout || {}) : {};
      return {
        lname, name: db.users[lname].display,
        skin: String(own.skin || prof.equipped || 'rookie').slice(0, 32), glider: String(own.glider || prof.glider || 'classic').slice(0, 32),
        pickaxe: String(own.pickaxe || prof.pickaxe || 'basic').slice(0, 32),
        crown: lname === me ? !!b.crown : !!prof.crown,
        rankIdx: Math.max(0, Math.min(16, Number(lname === me ? b.rankIdx : 0) || 0)),
      };
    };
    q.groups.push({ members: members.map(loadout) });
    for (const mm of members) L(mm).queue = { server: srv.id, key };
    return json(res, 200, { ok: true, state: stateFor(me) });
  }
  if (p === '/api/queue/cancel' && m === 'POST') {
    leaveQueue(me);
    return json(res, 200, { ok: true });
  }

  // Match transport for clients without WebSockets.
  if (p === '/api/mp/poll' && m === 'POST') {
    const b = await readBody(req, 20000);
    const s = L(me);
    handleClientMsg(me, { t: 'in', cmd: b.cmd });
    for (const act of (Array.isArray(b.acts) ? b.acts.slice(0, 10) : [])) handleClientMsg(me, { t: 'act', act });
    const msgs = s.outbox.splice(0);
    if (s.snap) { msgs.push(s.snap); s.snap = null; }
    return json(res, 200, { msgs });
  }
  if (p === '/api/mp/leave' && m === 'POST') {
    handleClientMsg(me, { t: 'leave' });
    return json(res, 200, { ok: true });
  }
  return json(res, 404, { error: 'Not found' });
}

function handleClientMsg(lname, msg) {
  const s = L(lname);
  s.lastSeen = Date.now();
  if (!s.match || !msg) return;
  const srv = servers.find((x) => x.id === s.match.server);
  if (!srv) return;
  if (msg.t === 'in' && msg.cmd) srv.worker.postMessage({ type: 'input', matchId: s.match.matchId, netId: lname, cmd: msg.cmd });
  else if (msg.t === 'act' && msg.act && typeof msg.act.type === 'string') {
    srv.worker.postMessage({ type: 'act', matchId: s.match.matchId, netId: lname, act: msg.act });
  } else if (msg.t === 'leave') {
    srv.worker.postMessage({ type: 'leave', matchId: s.match.matchId, netId: lname });
    s.match = null;
    s.snap = null;
    s.outbox = [];
  }
}

// ---------------------------------------------------------------- static (local play)
const STATIC = new Set(['.html', '.js', '.css', '.png', '.svg', '.ico', '.json']);
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(ROOT, rel));
  const okDir = file.startsWith(path.join(ROOT, 'js')) || file.startsWith(path.join(ROOT, 'css')) || file === path.join(ROOT, 'index.html');
  if (!okDir || !STATIC.has(path.extname(file))) { res.writeHead(404); res.end('Not found'); return; }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not found'); return; }
    const type = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.svg': 'image/svg+xml', '.json': 'application/json' }[path.extname(file)];
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://local');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveStatic(req, res, url);
  } catch (e) {
    json(res, 400, { error: e.message === 'too big' ? 'Request too large' : 'Bad request' });
  }
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });
server.on('upgrade', (req, socket, head) => {
  const url = new URL(req.url, 'http://local');
  if (url.pathname !== '/api/ws') { socket.destroy(); return; }
  const lname = authUser(req, url);
  if (!lname) { socket.destroy(); return; }
  wss.handleUpgrade(req, socket, head, (ws) => {
    const s = L(lname);
    if (s.ws && s.ws !== ws) try { s.ws.close(); } catch (e) { /* gone */ }
    s.ws = ws;
    for (const d of s.outbox.splice(0)) ws.send(d);
    ws.on('message', (raw) => {
      try { handleClientMsg(lname, JSON.parse(raw)); } catch (e) { /* ignore bad input */ }
    });
    ws.on('close', () => { if (s.ws === ws) s.ws = null; });
  });
});

server.listen(PORT, () => {
  console.log(`Dropzone Royale server on :${PORT}. Multiplayer ${isOpen() ? 'open' : `opens ${new Date(OPEN_AT).toISOString()}`}`);
});
