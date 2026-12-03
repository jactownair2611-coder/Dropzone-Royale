// One game server. Runs as a worker thread and simulates every match on it:
// bots, bullets, storm and all, with humans steered by their clients' input.
import { parentPort, workerData } from 'node:worker_threads';
import { Game } from '../js/game.js';
import { stepHuman, humanAction } from '../js/control.js';
import { SKINS, GLIDERS, PICKAXES } from '../js/meta.js';
import { SKILLS } from '../js/actors.js';

const TICK_MS = 1000 / 30;
const SNAP_EVERY = 2; // 15 snapshots a second
const AOI = 1700; // how far around a player we send actors and loot
const AOI_FAR = 2600; // bullets and effects
const IDLE_TO_BOT = 25000; // no input for this long and a bot takes over
const serverId = workerData && workerData.serverId;

const matches = new Map();
const r1 = (n) => Math.round(n * 10) / 10;
const r0 = Math.round;

function byId(list, id) { return list.find((x) => x.id === id) || list[0]; }

function send(netId, msg) {
  parentPort.postMessage({ type: 'toClient', netId, data: JSON.stringify(msg) });
}

function createMatch(m) {
  const game = new Game(null);
  const seed = (Math.random() * 1e9) | 0;
  const humans = m.humans.map((h) => ({
    name: h.name, team: h.team, netId: h.netId, crown: h.crown,
    skin: byId(SKINS, h.skin), glider: byId(GLIDERS, h.glider), tool: byId(PICKAXES, h.pickaxe),
  }));
  const t0 = performance.now();
  game.newMatch(m.mode, null, { headless: true, seed, ranked: m.ranked, rankIdx: m.rankIdx || 0, humans });
  const setupMs = performance.now() - t0;
  const match = {
    id: m.matchId, game, mode: m.mode, ranked: m.ranked, tick: 0, ended: false, endAt: 0,
    humans: new Map(), treeIndex: new Map(game.world.trees.map((t, i) => [t, i])), cpu: 0, cpuN: 0, setupMs,
  };
  for (const a of game.humans) {
    match.humans.set(a.netId, {
      actor: a, cmd: { ix: 0, iy: 0, fire: false, click: false, use: false },
      lastInput: Date.now(), done: false, known: new Set(), treeSent: 0, fxFrom: 0, chestsKey: '',
    });
  }
  matches.set(m.matchId, match);
  const start = {
    t: 'start', matchId: m.matchId, seed, mode: m.mode, ranked: !!m.ranked, teams: game.teams,
    bus: { path: game.bus.path, dur: game.bus.dur },
    chests: game.chests.filter((c) => !c.supply).map((c) => [r0(c.x), r0(c.y)]),
    cars: game.cars.map((c, i) => [i, c.type, c.color]),
    quest: game.questNpcs.map((n) => [n.questNpc, r0(n.x), r0(n.y), r1(n.aim)]),
    server: serverId,
  };
  for (const [netId, h] of match.humans) {
    send(netId, { ...start, myId: h.actor.id, team: h.actor.team,
      mates: game.actors.filter((a) => a.team === h.actor.team).map((a) => a.id),
      players: game.actors.filter((a) => a.netId).map((a) => a.id) });
  }
  parentPort.postMessage({ type: 'matchStarted', matchId: m.matchId, setupMs });
}

function weap(w) { return w ? [w.def.id, w.rarity, w.mag] : 0; }

function actorRow(a) {
  const skinId = a.skin && a.skin.id ? a.skin.id : 0;
  const w = a.weapon;
  return [
    a.id, r0(a.x), r0(a.y), r0(a.vx), r0(a.vy), r1(a.aim), a.state[0], r0(a.alt),
    r0(a.hp), r0(a.shield), a.team, skinId, a.glider ? a.glider.id : 0, a.tool ? a.tool.id : 0,
    w ? w.def.id : 0, w ? w.rarity : 0, a.toolActive ? 1 : 0, r1(a.swingT || 0), r1(a.muzzle || 0),
    r1(a.hitFlash || 0), (a.downed ? 1 : 0) | (a.boss ? 2 : 0) | (a.npc ? 4 : 0) | (a.crown ? 8 : 0) | (a.isHuman ? 16 : 0),
    r0(a.bleed || 0), r1(a.reviveT || 0), a.car ? a.game_carIdx : -1, r1(a.walk % 1000), a.maxHp, a.maxShield,
  ];
}

function snapshotFor(match, h) {
  const g = match.game;
  const me = h.actor;
  let focus = me;
  if (!me.alive) {
    if (!h.spec || !h.spec.alive) {
      let best = null, bd = Infinity;
      for (const a of g.actors) {
        if (!a.alive || a.npc) continue;
        const d = (a.x - me.x) ** 2 + (a.y - me.y) ** 2;
        if (d < bd) { bd = d; best = a; }
      }
      h.spec = best;
    }
    if (h.spec) focus = h.spec;
  }
  const fx0 = focus.state === 'bus' ? g.bus.x : focus.x;
  const fy0 = focus.state === 'bus' ? g.bus.y : focus.y;
  const near = (x, y, r) => Math.abs(x - fx0) < r && Math.abs(y - fy0) < r;
  const carIdx = new Map(g.cars.map((c, i) => [c, i]));
  const actors = [];
  const names = {};
  for (const a of g.actors) {
    if (!a.alive && a !== me) continue;
    if (a.state === 'bus' && a !== me) continue;
    const mate = a.team === me.team;
    if (a !== me && !mate && !near(a.x, a.y, AOI)) continue;
    a.game_carIdx = a.car ? carIdx.get(a.car) : -1;
    actors.push(actorRow(a));
    if (!h.known.has(a.id)) { h.known.add(a.id); names[a.id] = a.name; }
  }
  const items = [];
  for (const it of g.items) {
    if (it.taken || !near(it.x, it.y, AOI)) continue;
    if (it.kind === 'weapon') items.push([r0(it.x), r0(it.y), 'w', it.weap.def.id, it.weap.rarity, it.weap.mag]);
    else if (it.kind === 'ammo') items.push([r0(it.x), r0(it.y), 'a', it.ammo, it.amount]);
    else items.push([r0(it.x), r0(it.y), 'h', it.amount || 1]);
  }
  const bullets = [];
  for (const b of g.bullets) {
    if (b.dead || !near(b.x, b.y, AOI_FAR)) continue;
    bullets.push([r0(b.x), r0(b.y), r0(b.vx), r0(b.vy), r1(b.life), b.trail[0]]);
  }
  const cars = [];
  for (let i = 0; i < g.cars.length; i++) {
    const c = g.cars[i];
    if (!near(c.x, c.y, AOI) && !c.seats.includes(me)) continue;
    cars.push([i, r0(c.x), r0(c.y), r1(c.angle), r0(c.hp), c.dead ? 1 : 0, r0(c.speed), r1(c.hitFlash || 0),
      c.seats.map((s) => (s ? s.id : 0))]);
  }
  const builds = [];
  for (const b of g.world.builds) {
    if (!near(b.x, b.y, AOI)) continue;
    builds.push([b.nid, r0(b.x), r0(b.y), +b.angle.toFixed(3), r0(b.hp), r0(b.maxHp), r0(b.hl * 2), r0(b.ht * 2)]);
  }
  const supply = g.chests.filter((c) => c.supply).map((c) => [r0(c.x), r0(c.y), r0(c.alt || 0), c.opened ? 1 : 0]);
  const deaths = g.treeDeaths || [];
  const trees = deaths.slice(h.treeSent).map((t) => match.treeIndex.get(t));
  h.treeSent = deaths.length;
  const fx = [];
  for (let i = h.fxFrom; i < g.fx.length; i++) {
    const f = g.fx[i];
    if (near(f[1], f[2], AOI_FAR)) fx.push(f);
  }
  const opened = [];
  g.chests.forEach((c, i) => { if (c.opened && !c.supply && near(c.x, c.y, AOI)) opened.push(i); });
  const s = g.storm;
  const boss = g.boss;
  const msgs = me.msgs || [];
  me.msgs = [];
  return {
    t: 'snap', time: r1(g.time), alive: g.aliveCount(), teamsLeft: g.aliveTeams(),
    bus: [r0(g.bus.x), r0(g.bus.y), r1(g.bus.t)],
    storm: [r0(s.cx), r0(s.cy), r0(s.radius), s.state, r1(s.timer), s.phase, s.dps, r0(s.tx || s.cx), r0(s.ty || s.cy), r0(s.tr || s.radius)],
    me: {
      id: me.id, alive: me.alive, weapons: me.weapons.map(weap), slot: me.slot, ammo: me.ammo, heals: me.heals,
      wood: me.wood, kills: me.kills, damage: r0(me.damage), healT: r1(me.healT), reloadT: r1(me.reloadT),
      reloadTotal: r1(me.reloadTotal || 0), buildMode: !!me.buildMode, place: me.place || 0, carSeat: me.carSeat ?? -1,
      ev: me.ev, spec: focus !== me ? focus.id : 0, reviving: me.reviving ? me.reviving.id : 0,
    },
    names, actors, items, bullets, cars, builds, supply, trees, fx, opened, msgs,
    pings: g.pings.filter((p) => p.team === me.team).map((p) => [r0(p.x), r0(p.y), p.kind, r1(p.t), p.life]),
    feed: g.killfeed.slice(-5).map((k) => [k.killer, k.victim, k.knock ? 1 : 0, k.boss ? 1 : 0, r1(k.life)]),
    boss: boss ? [boss.alive ? 1 : 0, r0(boss.x), r0(boss.y), r0(boss.hp), boss.maxHp, r0(boss.shield), boss.maxShield,
      (g.npcs || []).filter((n) => n.alive && n !== boss).length] : null,
  };
}

function endFor(match, h) {
  if (h.done) return;
  h.done = true;
  const res = match.game.resultFor(h.actor);
  send(h.actor.netId, { t: 'end', result: res });
  parentPort.postMessage({ type: 'humanDone', matchId: match.id, netId: h.actor.netId, result: res });
}

// Hand a quiet player's character to the bot brain.
function toBot(a) {
  if (a.isBot) return;
  a.isBot = true;
  a.skill = SKILLS.regular;
  a.thinkT = 0.2;
  a.strafeDir = 1;
  a.goalT = 0;
  a.loadoutT = 0.5;
  a.buildMode = false;
  a.dmgMult = a.skill.dmg || 1;
}

function step() {
  const now = Date.now();
  const dt = TICK_MS / 1000;
  for (const match of matches.values()) {
    const g = match.game;
    const t0 = performance.now();
    if (!g.over) {
      for (const h of match.humans.values()) {
        const a = h.actor;
        if (a.isBot) continue;
        if (now - h.lastInput > IDLE_TO_BOT) { toBot(a); continue; }
        stepHuman(g, a, h.cmd, dt);
        h.cmd.click = false;
      }
      g.update(dt);
    }
    match.tick++;
    match.cpu += performance.now() - t0;
    match.cpuN++;
    for (const h of match.humans.values()) {
      if (!h.done && !h.actor.alive) endFor(match, h);
    }
    if (g.over && !match.ended) {
      match.ended = true;
      match.endAt = now + 8000;
      for (const h of match.humans.values()) endFor(match, h);
    }
    if (match.tick % SNAP_EVERY === 0) {
      for (const h of match.humans.values()) {
        if (h.left) continue;
        send(h.actor.netId, snapshotFor(match, h));
      }
      // Effects already sent can go.
      g.fx.length = 0;
    }
    if (match.ended && now > match.endAt) {
      matches.delete(match.id);
      parentPort.postMessage({ type: 'matchClosed', matchId: match.id });
    }
  }
}

let ticking = false;
setInterval(() => {
  if (ticking) return;
  ticking = true;
  try { step(); } catch (e) { console.error('sim error', e); }
  ticking = false;
}, TICK_MS);

// Report load every few seconds so the lobby can show it.
setInterval(() => {
  const list = [...matches.values()].map((m) => ({
    id: m.id, mode: m.mode, ranked: m.ranked, time: Math.round(m.game.time),
    humans: [...m.humans.values()].filter((h) => !h.left && !h.done).length,
    alive: m.game.aliveCount(), msPerTick: m.cpuN ? +(m.cpu / m.cpuN).toFixed(2) : 0,
  }));
  for (const m of matches.values()) { m.cpu = 0; m.cpuN = 0; }
  parentPort.postMessage({ type: 'load', matches: list });
}, 3000);

parentPort.on('message', (msg) => {
  if (msg.type === 'create') { createMatch(msg); return; }
  const match = matches.get(msg.matchId);
  if (!match) return;
  const h = match.humans.get(msg.netId);
  if (!h) return;
  if (msg.type === 'input') {
    const c = msg.cmd || {};
    h.cmd.ix = +c.ix || 0; h.cmd.iy = +c.iy || 0;
    h.cmd.wx = +c.wx; h.cmd.wy = +c.wy;
    h.cmd.fire = !!c.fire; h.cmd.use = !!c.use;
    if (c.click) h.cmd.click = true;
    h.lastInput = Date.now();
    if (h.actor.isBot && h.actor.alive && !h.left) h.actor.isBot = false;
  } else if (msg.type === 'act') {
    h.lastInput = Date.now();
    // Test-only shortcuts, never enabled on a live server.
    if (process.env.MP_DEBUG === '1' && msg.act.type === 'debugWin') {
      for (const a of match.game.actors) if (a.team !== h.actor.team && a.alive && !a.npc && !a.boss) { a.hp = 0; a.alive = false; a.state = 'dead'; }
      return;
    }
    const res = humanAction(match.game, h.actor, msg.act);
    if (res && res.quest != null) send(h.actor.netId, { t: 'quest', npc: res.quest });
  } else if (msg.type === 'leave') {
    h.left = true;
    toBot(h.actor);
  }
});
