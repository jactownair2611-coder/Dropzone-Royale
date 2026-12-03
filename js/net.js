// Online play: account calls, menu polling and the match mirror. The server
// runs the real match; this file copies its snapshots into a local Game so
// the normal renderer and HUD can draw it.
import { World } from './world.js';
import { Actor } from './actors.js';
import { Car, CAR_TYPES } from './cars.js';
import { makeWeapon } from './weapons.js';
import { SKINS, GLIDERS, PICKAXES } from './meta.js';
import { QUEST_NPCS } from './challenges.js';
import { clamp, lerp, rand, TAU } from './util.js';

// Set by index.html. On the published site it points at the bundled server.
// When the game runs from a local server (npm start) the API is on the same
// origin; anywhere else (GitHub Pages, opening the file directly) it uses the
// live servers at dropzoneroyale.pplx.app.
const LIVE_API = 'https://dropzoneroyale.pplx.app/port/8130';
function fallbackApi() {
  if (typeof location === 'undefined') return '';
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  return local && location.protocol.startsWith('http') ? '' : LIVE_API;
}
function apiBase() {
  const b = typeof window !== 'undefined' ? window.__API_BASE__ : '';
  if (!b || b.startsWith('__PORT_')) return fallbackApi();
  return b.replace(/\/$/, '');
}
const TOKEN_KEY = 'dzr-token';
const STATES = { b: 'bus', f: 'fall', g: 'ground', d: 'dead' };
const TRAILS = { b: 'bullet', r: 'rocket', f: 'flame', s: 'sniper' };

function readToken() {
  try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return net._memToken || ''; }
}
function writeToken(t) {
  net._memToken = t;
  try { if (t) localStorage.setItem(TOKEN_KEY, t); else localStorage.removeItem(TOKEN_KEY); } catch (e) { /* memory only */ }
}

const weapCache = new Map();
function weapOf(id, rarity) {
  if (!id) return null;
  const k = `${id}:${rarity}`;
  let w = weapCache.get(k);
  if (!w) { w = makeWeapon(id, rarity); weapCache.set(k, w); }
  return w;
}
const byId = (list, id) => list.find((x) => x.id === id) || null;

export const net = {
  active: false, // in an online match
  account: null,
  state: null,
  token: '',
  ws: null,
  pollBusy: false,
  acts: [],
  inbox: [],
  lastSend: 0,

  base: apiBase,
  async api(path, method = 'GET', body = null) {
    const headers = { 'Content-Type': 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    let res;
    try {
      res = await fetch(`${apiBase()}${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
    } catch (e) {
      return { ok: false, offline: true, error: 'Online servers are not reachable right now' };
    }
    let data = {};
    try { data = await res.json(); } catch (e) { /* empty */ }
    if (!res.ok) return { ok: false, status: res.status, ...data, error: data.error || `Error ${res.status}` };
    return { ok: true, ...data };
  },

  // ---- accounts
  async restore() {
    this.token = readToken();
    if (!this.token) return null;
    const r = await this.api('/api/me');
    if (!r.ok) { if (r.status === 401) { writeToken(''); this.token = ''; } return null; }
    this.account = { username: r.username, name: r.name };
    this.state = r;
    return r;
  },
  async auth(kind, username, password, profileData) {
    const r = await this.api(`/api/${kind}`, 'POST', { username, password, profile: profileData });
    if (!r.ok) return r;
    this.token = r.token;
    writeToken(r.token);
    this.account = { username: r.username, name: r.name };
    return r;
  },
  async logout() {
    await this.api('/api/logout', 'POST');
    writeToken('');
    this.token = '';
    this.account = null;
    this.state = null;
  },
  pushProfile(data) {
    if (!this.token) return;
    clearTimeout(this._pushT);
    this._pushT = setTimeout(() => { this.api('/api/profile', 'PUT', { profile: data }); }, 1200);
  },
  async refresh() {
    if (!this.token) return null;
    const r = await this.api('/api/state');
    if (r.ok) { this.state = r; if (this.account) this.account.name = r.name; }
    return r;
  },

  // ---- match transport
  connect(onMessage) {
    this.onMessage = onMessage;
    if (this.ws || this.polling) return;
    const base = apiBase() || location.origin;
    let wsUrl = null;
    try {
      const u = new URL(base, location.href);
      u.protocol = u.protocol === 'https:' ? 'wss:' : 'ws:';
      u.pathname = `${u.pathname.replace(/\/$/, '')}/api/ws`;
      u.searchParams.set('token', this.token);
      wsUrl = u.toString();
    } catch (e) { wsUrl = null; }
    const fallback = () => { if (!this.ws || this.ws.readyState !== 1) { this.ws = null; this.startPolling(); } };
    if (!wsUrl || typeof WebSocket === 'undefined') { fallback(); return; }
    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;
      const timer = setTimeout(fallback, 3500);
      ws.onopen = () => clearTimeout(timer);
      ws.onmessage = (e) => { try { this.onMessage(JSON.parse(e.data)); } catch (err) { /* bad frame */ } };
      ws.onclose = () => { clearTimeout(timer); if (this.ws === ws) { this.ws = null; if (this.wantLink) this.startPolling(); } };
      ws.onerror = () => {};
    } catch (e) { fallback(); }
    this.wantLink = true;
  },
  startPolling() {
    if (this.polling) return;
    this.polling = true;
    const loop = async () => {
      if (!this.polling) return;
      const acts = this.acts.splice(0);
      const r = await this.api('/api/mp/poll', 'POST', { cmd: this.lastCmd || null, acts });
      if (this.lastCmd) this.lastCmd.click = false;
      if (r.ok && r.msgs) for (const m of r.msgs) { try { this.onMessage(JSON.parse(m)); } catch (e) { /* skip */ } }
      setTimeout(loop, 55);
    };
    loop();
  },
  disconnect() {
    this.wantLink = false;
    this.polling = false;
    if (this.ws) { try { this.ws.close(); } catch (e) { /* closed */ } this.ws = null; }
  },
  send(msg) {
    if (msg.t === 'act') {
      if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg));
      else this.acts.push(msg.act);
      return;
    }
    if (msg.t === 'in') {
      const prevClick = this.lastCmd && this.lastCmd.click;
      this.lastCmd = { ...msg.cmd, click: !!(msg.cmd.click || prevClick) };
      if (this.ws && this.ws.readyState === 1) { this.ws.send(JSON.stringify({ t: 'in', cmd: this.lastCmd })); this.lastCmd.click = false; }
      return;
    }
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(msg));
  },
  async leave() {
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify({ t: 'leave' }));
    else await this.api('/api/mp/leave', 'POST');
    this.active = false;
    this.disconnect();
  },

  // ---- mirror
  setup(game, start, me) {
    this.cache = new Map();
    this.myId = start.myId;
    this.match = start;
    this.age = 0;
    const g = game;
    g.netMode = true;
    g.world = new World(start.seed);
    g.mode = start.mode;
    g.ranked = start.ranked;
    g.teams = start.teams;
    g.time = 0;
    g.over = false; g.won = false; g.playerDead = false; g.spectate = null;
    g.items = []; g.bullets = []; g.particles = []; g.damageNums = []; g.killfeed = []; g.pings = [];
    g.result = null; g.teamLeaders = {}; g.boss = null; g.npcs = [];
    g.netAlive = 100; g.netTeams = start.teams;
    g.staticChests = start.chests.map(([x, y]) => ({ x, y, opened: false, bob: rand(TAU) }));
    g.chests = g.staticChests.slice();
    g.cars = start.cars.map(([, type, color]) => {
      const c = new Car(CAR_TYPES[type] || Object.values(CAR_TYPES)[0], -9999, -9999, 0);
      c.color = color;
      return c;
    });
    g.bus.path = start.bus.path;
    g.bus.dur = start.bus.dur;
    g.bus.t = 0;
    g.bus.angle = start.bus.path.angle;
    g.bus.x = start.bus.path.sx; g.bus.y = start.bus.path.sy;
    const S = g.world.size;
    g.storm = { cx: S / 2, cy: S / 2, radius: S * 0.6, phase: -1, state: 'wait', timer: 84, dps: 1, tx: S / 2, ty: S / 2, r0: S * 0.6 };
    g.questNpcs = start.quest.map(([i, x, y, aim]) => {
      const def = QUEST_NPCS[i];
      const a = new Actor({ id: 5000 + i, name: def.name, isBot: true, x, y, team: -2, preset: def.skin });
      a.questNpc = i; a.quest = def; a.state = 'ground'; a.alt = 0; a.aim = aim;
      a.weapons = [null, null, null, null, null];
      return a;
    });
    const p = new Actor({ id: start.myId, name: me.name, isBot: false, x: g.bus.x, y: g.bus.y, team: start.team, preset: me.skin, glider: me.glider, tool: me.tool });
    p.isHuman = true;
    p.ev = {};
    p.crown = !!me.crown;
    g.player = p;
    g.humans = [p];
    this.humanIds = new Set(start.players || []);
    g.actors = [p];
    this.cache.set(p.id, p);
    g.cam.x = g.bus.x; g.cam.y = g.bus.y;
    g.toastT = 0;
  },

  actorFor(row) {
    let a = this.cache.get(row[0]);
    if (!a) {
      const skin = byId(SKINS, row[11]);
      a = new Actor({ id: row[0], name: '', isBot: true, x: row[1], y: row[2], team: row[10], preset: skin || null,
        glider: byId(GLIDERS, row[12]) || GLIDERS[0], tool: byId(PICKAXES, row[13]) || PICKAXES[0] });
      a.tx = row[1]; a.ty = row[2];
      this.cache.set(row[0], a);
    }
    return a;
  },

  applySnap(game, s, names) {
    const g = game;
    const p = g.player;
    this.age = 0;
    g.time = s.time;
    g.netAlive = s.alive;
    g.netTeams = s.teamsLeft;
    g.bus.x = s.bus[0]; g.bus.y = s.bus[1]; g.bus.t = s.bus[2];
    const st = s.storm;
    Object.assign(g.storm, { cx: st[0], cy: st[1], radius: st[2], state: st[3], timer: st[4], phase: st[5], dps: st[6], tx: st[7], ty: st[8], tr: st[9] });
    const list = [];
    for (const row of s.actors) {
      const a = this.actorFor(row);
      a.tx = row[1]; a.ty = row[2];
      if (a !== p) {
        const far = Math.abs(a.x - row[1]) > 400 || Math.abs(a.y - row[2]) > 400;
        if (far) { a.x = row[1]; a.y = row[2]; }
      }
      a.vx = row[3]; a.vy = row[4];
      if (a !== p) a.aim = row[5];
      a.state = STATES[row[6]] || 'ground';
      a.alt = row[7]; a.hp = row[8]; a.shield = row[9]; a.team = row[10];
      if (a !== p) {
        const w = weapOf(row[14], row[15]);
        a.weapons = [w, null, null, null, null];
        a.slot = 0;
      }
      a.toolActive = !!row[16]; a.swingT = row[17];
      if (row[18] > (a.muzzle || 0) + 0.01 && a !== p) a._shotFx = true;
      a.muzzle = row[18]; a.hitFlash = row[19];
      const f = row[20];
      a.downed = !!(f & 1); a.boss = !!(f & 2); a.npc = !!(f & 4); a.crown = !!(f & 8); a.isHuman = !!(f & 16);
      a.bleed = row[21]; a.reviveT = row[22];
      a.car = row[23] >= 0 ? g.cars[row[23]] : null;
      a.walk = row[24]; a.maxHp = row[25]; a.maxShield = row[26];
      a.alive = a.state !== 'dead';
      if (names && names[a.id]) a.name = names[a.id];
      list.push(a);
    }
    if (!list.includes(p)) list.unshift(p);
    g.actors = list;

    const m = s.me;
    p.alive = m.alive;
    if (!m.alive) p.state = 'dead';
    p.weapons = m.weapons.map((w) => {
      if (!w) return null;
      const o = makeWeapon(w[0], w[1]);
      o.mag = w[2];
      return o;
    });
    p.slot = m.slot; p.ammo = m.ammo; p.heals = m.heals; p.wood = m.wood; p.kills = m.kills; p.damage = m.damage;
    p.healT = m.healT; p.reloadT = m.reloadT; p.reloadTotal = m.reloadTotal; p.place = m.place;
    p.carSeat = m.carSeat >= 0 ? m.carSeat : undefined;
    p.ev = m.ev || {};
    p.serverBuild = m.buildMode;
    p.reviving = m.reviving ? this.cache.get(m.reviving) || null : null;
    g.spectate = m.spec ? this.cache.get(m.spec) || null : null;

    // Loot near you.
    const bobs = this.bobs || (this.bobs = new Map());
    g.items = s.items.map((it) => {
      const key = `${it[0]}:${it[1]}`;
      let bob = bobs.get(key);
      if (bob == null) { bob = rand(TAU); bobs.set(key, bob); if (bobs.size > 3000) bobs.clear(); }
      if (it[2] === 'w') {
        const w = weapOf(it[3], it[4]);
        return { kind: 'weapon', x: it[0], y: it[1], weap: w, bob };
      }
      if (it[2] === 'a') return { kind: 'ammo', x: it[0], y: it[1], ammo: it[3], amount: it[4], bob };
      return { kind: 'heal', x: it[0], y: it[1], amount: it[3], bob };
    });
    g.bullets = s.bullets.map((b) => ({ x: b[0], y: b[1], vx: b[2], vy: b[3], angle: Math.atan2(b[3], b[2]), life: b[4], trail: TRAILS[b[5]] || 'bullet', dead: false }));

    for (const c of s.cars) {
      const car = g.cars[c[0]];
      if (!car) continue;
      if (Math.abs(car.x - c[1]) > 400 || Math.abs(car.y - c[2]) > 400) { car.x = c[1]; car.y = c[2]; car.angle = c[3]; }
      car.tx = c[1]; car.ty = c[2]; car.ta = c[3];
      car.hp = c[4]; car.dead = !!c[5]; car.speed = c[6]; car.hitFlash = c[7];
      car.seats = c[8].map((id) => (id ? this.cache.get(id) || null : null));
    }

    // Player walls in view.
    const w = g.world;
    const seen = new Set();
    for (const b of s.builds) {
      seen.add(b[0]);
      let cur = w.builds.find((x) => x.nid === b[0]);
      if (!cur) cur = w.addBuild(b[1], b[2], b[3], { nid: b[0], hp: b[5], len: b[6], thick: b[7] });
      cur.hp = b[4];
    }
    const vx = g.cam.x, vy = g.cam.y;
    for (const b of w.builds.slice()) {
      if (!seen.has(b.nid) && Math.abs(b.x - vx) < 1500 && Math.abs(b.y - vy) < 1500) w.removeBuild(b);
    }
    for (const i of s.trees) { const t = w.trees[i]; if (t && !t.dead) { t.dead = true; t.hitT = 0; } }
    for (const i of s.opened) { const c = g.staticChests[i]; if (c) c.opened = true; }
    const sup = this.supply || (this.supply = []);
    s.supply.forEach((c, i) => {
      if (!sup[i]) sup[i] = { x: c[0], y: c[1], supply: true, bob: rand(TAU), opened: false, alt: c[2] };
      Object.assign(sup[i], { x: c[0], y: c[1], alt: c[2], opened: !!c[3] });
    });
    g.chests = g.staticChests.concat(sup);

    for (const f of s.fx) {
      if (f[0] === 'b') g.burst(f[1], f[2], f[3], f[4], f[5], f[6], f[7]);
      else if (f[0] === 'r') g.ring(f[1], f[2], f[3], f[4]);
      else if (f[0] === 'd') g.damageNums.push({ x: f[1] + rand(14, -14), y: f[2] - 18, vy: -46, life: 0.85, text: String(f[3]), mine: f[4] === p.id });
    }
    g.pings = s.pings.map((q) => ({ x: q[0], y: q[1], kind: q[2], t: q[3], life: q[4] }));
    g.killfeed = s.feed.map((k) => ({ killer: k[0], victim: k[1], knock: !!k[2], boss: !!k[3], life: k[4], mine: k[0] === p.name || k[1] === p.name }));
    if (s.boss) {
      const [alive, x, y, hp, maxHp, shield, maxShield, guards] = s.boss;
      g.boss = { alive: !!alive, x, y, hp, maxHp, shield, maxShield, boss: true };
      g.npcs = [g.boss, ...Array.from({ length: guards }, () => ({ alive: true }))];
    }
    if (s.msgs && s.msgs.length) g.toast(s.msgs[s.msgs.length - 1]);
  },

  // Between snapshots: glide everyone toward where the server says they are.
  frame(game, dt, cmd) {
    const g = game;
    const p = g.player;
    this.age += dt;
    const k = 1 - Math.exp(-12 * dt);
    for (const a of g.actors) {
      if (a === p || a.tx == null) continue;
      a.x = lerp(a.x + a.vx * dt, a.tx + a.vx * this.age, k);
      a.y = lerp(a.y + a.vy * dt, a.ty + a.vy * this.age, k);
    }
    for (const c of g.cars) {
      if (c.tx == null) continue;
      c.x = lerp(c.x, c.tx, k); c.y = lerp(c.y, c.ty, k);
      let da = c.ta - c.angle;
      while (da > Math.PI) da -= TAU;
      while (da < -Math.PI) da += TAU;
      c.angle += da * k;
    }
    // Your own character: move right away from your keys, then settle onto
    // the server's position so you never drift far from the truth.
    if (p.alive && p.tx != null) {
      if (p.state === 'ground' && !p.car && !p.downed) {
        const sp = p.healT > 0 ? 88 : 210;
        p.x += clamp(cmd.ix, -1, 1) * sp * dt;
        p.y += clamp(cmd.iy, -1, 1) * sp * dt;
        g.world.collide(p, p.r);
        p.vx = cmd.ix * sp; p.vy = cmd.iy * sp;
        p.moving = Math.hypot(cmd.ix, cmd.iy) > 0.1;
        p.walk += Math.hypot(p.vx, p.vy) * dt * 0.035;
      }
      const ex = p.tx - p.x, ey = p.ty - p.y;
      if (Math.abs(ex) > 260 || Math.abs(ey) > 260 || p.state !== 'ground' || p.car) { p.x = lerp(p.x, p.tx, p.car ? 0.5 : 0.35); p.y = lerp(p.y, p.ty, p.car ? 0.5 : 0.35); } else {
        p.x += ex * Math.min(1, dt * 5);
        p.y += ey * Math.min(1, dt * 5);
      }
      if (Number.isFinite(cmd.wx)) p.aim = Math.atan2(cmd.wy - p.y, cmd.wx - p.x);
    }
    if (p.car) { p.x = p.tx; p.y = p.ty; }
    for (const b of g.bullets) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
      if (b.life <= 0) b.dead = true;
    }
    g.bullets = g.bullets.filter((b) => !b.dead);
    if (g.bus.t < g.bus.dur) {
      g.bus.t += dt;
      const f = clamp(g.bus.t / g.bus.dur, 0, 1);
      g.bus.x = lerp(g.bus.path.sx, g.bus.path.ex, f);
      g.bus.y = lerp(g.bus.path.sy, g.bus.path.ey, f);
    }
    if (p.state === 'bus') { p.x = g.bus.x; p.y = g.bus.y; }
    for (const n of g.questNpcs || []) n.walk += dt * 0.6;
    g.updateEffects(dt);
    const target = !p.alive && g.spectate ? g.spectate : p;
    const camX = target.state === 'bus' ? g.bus.x : target.x;
    const camY = target.state === 'bus' ? g.bus.y : target.y;
    const kc = 1 - Math.exp(-8 * dt);
    g.cam.x = lerp(g.cam.x || camX, camX, kc);
    g.cam.y = lerp(g.cam.y || camY, camY, kc);
    g.cam.shake *= Math.pow(0.02, dt);
    if (g.toastT > 0) g.toastT -= dt;
    g.crosshairPulse *= Math.pow(0.001, dt);
  },
};
