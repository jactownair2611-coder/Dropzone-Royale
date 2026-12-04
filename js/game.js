import {
  clamp, dist, angleTo, rand, pick, randInt, TAU, formatTime, lerp,
} from './util.js';
import { World } from './world.js';
import { Actor, BOT_NAMES, rollSkill, SKILLS } from './actors.js';
import {
  SKINS, GLIDERS, PICKAXES, LAVA_SKIN, GUARD_SKIN,
  CHALO_SKIN, FRENZY_SKIN, ORDER_GUARD_SKIN, REGIME_GUARD_SKIN, season2Live, SEASON,
} from './meta.js';
import { updateBot, updateNpc } from './bots.js';
import { Car, rollCarType } from './cars.js';
import { makeWeapon, rollRarity, RARITIES, AMMO, weaponLabel, MYTHIC, LEGENDARY, WEAPONS } from './weapons.js';
import { QUEST_NPCS, WEAPON_CLASS, recordFind } from './challenges.js';
import { mulberry32 } from './util.js';

const NOOP_SFX = new Proxy({}, { get: () => () => {} });

// Season 1: every phase runs about 20% longer for the bigger island.
const STORM_PHASES = [
  { wait: 84, shrink: 48, radius: 0.431, dps: 1 },
  { wait: 52, shrink: 38, radius: 0.306, dps: 2 },
  { wait: 46, shrink: 32, radius: 0.206, dps: 4 },
  { wait: 38, shrink: 26, radius: 0.135, dps: 6 },
  { wait: 32, shrink: 23, radius: 0.06, dps: 9 },
  { wait: 28, shrink: 19, radius: 0.028, dps: 12 },
  { wait: 25, shrink: 17, radius: 0.012, dps: 16 },
  { wait: 22, shrink: 16, radius: 0.0045, dps: 20 },
];

// The Volcano boss and the guards in his fortress share a team that never
// counts toward players left, placement or the win check.
export const BOSS_TEAM = 999;
// Season 2: the two agencies hold their own bases and, technically, are at war
// with everyone, including each other.
export const ORDER_TEAM = 901;
export const REGIME_TEAM = 902;
export const HENCHMEN = 7;
// Supply drops: five crates per match, each carrying only legendary guns.
const SUPPLY_TIMES = [115, 190, 265, 345, 430];
const SUPPLY_ALT = 620;
const SUPPLY_FALL = 52;
const LAVA_DPS = 14;

export const MODES = {
  solo: { id: 'solo', name: 'Solo', teamSize: 1, blurb: '100 players, no help' },
  duo: { id: 'duo', name: 'Duo', teamSize: 2, blurb: '50 duos, one ally bot' },
  squad: { id: 'squad', name: 'Squad', teamSize: 4, blurb: '25 squads, three ally bots' },
  brawl: { id: 'brawl', name: 'Team Brawl', teamSize: 50, blurb: '50 v 50, last half standing', casual: true },
};

export const TEAM_COLORS = [
  '#ffd23f', '#4cc9f0', '#7bc950', '#ff7a3d', '#b26bff',
  '#ff5d8f', '#2ec4b6', '#ffb830', '#8ed1ff', '#a7b0bf',
];

const LOOT_BY_WEAPON = {
  pistol: 16, smg: 16, uzi: 13, ar: 15, burst: 11, dmr: 8, lmg: 6,
  shotgun: 12, tactical: 8, sniper: 6, deagle: 6, minigun: 2, rpg: 3, launcher: 3,
  flamer: 6, hsniper: 3, drum: 5, cinder: 10,
  // Season 2 arsenal.
  crossbow: 5, hypershot: 10, car: 12, dhsmg: 9, vsniper: 4,
};

export const REVIVE_TIME = 3.6;
export const HEAL_STACK = 8;
export const WALL_COST = 25;
export const WALL_HP = 320;
export const WALL_LEN = 148;
export const WALL_THICK = 20;
export const BUILD_REACH = 230;
export const WOOD_PER_TREE = 30;

export class Game {
  constructor(sfx) {
    this.sfx = sfx || NOOP_SFX;
    this.humans = [];
    this.questNpcs = [];
    this.fx = [];
    this.world = null;
    this.actors = [];
    this.player = null;
    this.items = [];
    this.chests = [];
    this.bullets = [];
    this.particles = [];
    this.damageNums = [];
    this.killfeed = [];
    this.time = 0;
    this.over = false;
    this.won = false;
    this.playerDead = false;
    this.spectate = null;
    this.mode = 'solo';
    this.cam = { x: 0, y: 0, shake: 0, zoom: 1 };
    this.crosshairPulse = 0;
    this.bus = { x: 0, y: 0, angle: 0, t: 0, dur: 55, path: null };
    this.storm = { cx: 4000, cy: 4000, radius: 4520, phase: -1, state: 'wait', timer: 48, dps: 1, tx: 4000, ty: 4000, r0: 4520 };
    this.zoneTicks = 0;
    this.toastT = 0;
    this.toastText = '';
    this.result = null;
    this.teams = [];
    this.reviveHint = null;
    this.pings = [];
    this.cars = [];
  }

  newMatch(mode = 'solo', presetSkin = null, opts = {}) {
    this.mode = mode;
    this.netMode = false;
    this.netAlive = null;
    const modeDef = MODES[mode] || MODES.solo;
    const teamSize = modeDef.teamSize;
    this.season2 = season2Live();
    this.world = new World(opts.seed, { season2: this.season2 });
    this.ranked = !!opts.ranked && !modeDef.casual;
    this.rankIdx = opts.rankIdx || 0;
    this.headless = !!opts.headless;
    this.time = 0;
    this.burstStats = {};
    this.over = false;
    this.won = false;
    this.playerDead = false;
    this.spectate = null;
    this.items = [];
    this.chests = [];
    this.bullets = [];
    this.particles = [];
    this.damageNums = [];
    this.killfeed = [];
    this.actors = [];
    this.result = null;
    this.reviveHint = null;
    this.playerBiome = null;
    this.biomeT = 0;
    this.cam.shake = 0;
    this.cam.zoom = 1;

    const S = this.world.size;
    const horiz = Math.random() < 0.5;
    const off = 180;
    let path;
    if (horiz) {
      const y = rand(S * 0.88, S * 0.12);
      path = { sx: -off, sy: y, ex: S + off, ey: clamp(y + rand(900, -900), 300, S - 300) };
    } else {
      const x = rand(S * 0.88, S * 0.12);
      path = { sx: x, sy: -off, ex: clamp(x + rand(900, -900), 300, S - 300), ey: S + off };
    }
    path.angle = angleTo(path.sx, path.sy, path.ex, path.ey);
    this.bus.path = path;
    this.bus.angle = path.angle;
    this.bus.t = 0;
    this.bus.dur = 150;
    this.bus.x = path.sx;
    this.bus.y = path.sy;

    const totalPlayers = 100;
    const teamCount = Math.ceil(totalPlayers / teamSize);
    const teamOf = (i) => Math.floor(i / teamSize);

    // Player.
    const p = new Actor({
      id: 0, name: 'You', isBot: false, x: this.bus.x, y: this.bus.y,
      team: 0, preset: presetSkin,
      glider: opts.glider || null, tool: opts.tool || null,
    });
    p.isHuman = true;
    p.ev = {};
    p.crown = !!opts.crown;
    this.player = p;
    this.humans = [p];
    let idx = 1;
    if (opts.headless) {
      // Server match: the local "player" is an observer that never plays.
      p.alive = false;
      p.state = 'dead';
      p.team = -1;
      p.isHuman = false;
      p.x = this.world.size / 2; p.y = this.world.size / 2;
      this.humans = [];
      (opts.humans || []).forEach((h, i) => {
        const a = new Actor({
          id: idx++, name: h.name, isBot: false, x: this.bus.x, y: this.bus.y,
          team: h.team ?? i, preset: h.skin, glider: h.glider || null, tool: h.tool || null,
        });
        a.isHuman = true;
        a.ev = {};
        a.crown = !!h.crown;
        a.netId = h.netId;
        this.humans.push(a);
        this.actors.push(a);
      });
    } else this.actors.push(p);

    // Allies fill the rest of the player's team, then enemy teams.
    const used = new Set();
    const nameFor = () => {
      let name = pick(BOT_NAMES);
      let guard = 0;
      while (used.has(name) && guard++ < 60) name = pick(BOT_NAMES) + randInt(2, 99);
      used.add(name);
      return name;
    };
    const spawnBot = (team, ally) => {
      const jt = rand(this.bus.dur - 15, 3);
      const presetSkin = pick(SKINS);
      const b = new Actor({
        id: idx++, name: nameFor(), isBot: true, isAlly: ally, team, x: this.bus.x, y: this.bus.y,
        preset: presetSkin, glider: pick(GLIDERS), tool: pick(PICKAXES), skill: rollSkill(ally),
      });
      // Ranked lobbies get tougher the higher your rank.
      if (this.ranked && !ally && Math.random() < 0.15 + this.rankIdx * 0.04) {
        const order = ['recruit', 'regular', 'veteran', 'elite'];
        const at = order.indexOf(b.skill && b.skill.id);
        if (at >= 0 && at < order.length - 1) b.skill = SKILLS[order[at + 1]];
      }
      // A few bots already won their last match and wear the crown.
      if (Math.random() < (this.ranked ? 0.05 : 0.03)) b.crown = true;
      b.squadIndex = this.actors.filter((x) => x.team === team).length + 1;
      b.loadoutT = rand(1.5);
      b.jumpAt = jt;
      const jx = path.sx + (path.ex - path.sx) * (jt / this.bus.dur);
      const jy = path.sy + (path.ey - path.sy) * (jt / this.bus.dur);
      // Most bots drop into a landmark; the rest scatter so the map still feels open.
      if (Math.random() < 0.55) {
        let poi = this.world.pois[0], bestD = Infinity;
        for (const q of this.world.pois) {
          const d = dist(jx, jy, q.x, q.y);
          if (d < bestD) { bestD = d; poi = q; }
        }
        const spot = this.world.landClamp(
          poi.x + rand(poi.spread ?? 300, -(poi.spread ?? 300)),
          poi.y + rand(poi.spread ?? 300, -(poi.spread ?? 300)), 260,
        );
        b.landX = spot.x;
        b.landY = spot.y;
      } else {
        const spot = this.world.landClamp(jx + rand(900, -900), jy + rand(900, -900), 260);
        b.landX = spot.x;
        b.landY = spot.y;
      }
      if (!ally) {
        // Squads drop together on one spot.
        const mate = this.actors.find((a) => a.team === team);
        if (mate && mate.landX != null) {
          const spot = this.world.landClamp(mate.landX + rand(280, -280), mate.landY + rand(280, -280), 240);
          b.landX = spot.x;
          b.landY = spot.y;
        }
      }
      if (ally) {
        const spot = this.world.landClamp(this.player.landX || b.landX, this.player.landY || b.landY, 260);
        b.landX = spot.x;
        b.landY = spot.y;
        // Squad mates hit the ground with a sidearm so they can cover you.
        b.weapons[0] = makeWeapon('pistol', rollRarity(0, 0.02));
        b.slot = 0;
        b.giveAmmo('light', 48);
      }
      b.heals = 2;
      b.thinkT = rand(0.5);
      b.strafeDir = Math.random() < 0.5 ? 1 : -1;
      b.goalT = rand(4);
      this.actors.push(b);
      return b;
    };
    if (opts.headless) {
      // Online: each human leads a team of bots; the rest are bot teams.
      for (let t = 0; t < teamCount; t++) {
        const have = this.actors.filter((a) => a.team === t).length;
        for (let m = have; m < teamSize; m++) spawnBot(t, false);
      }
    } else {
      for (let i = 1; i < teamSize; i++) spawnBot(0, true);
      for (let t = 1; t < teamCount; t++) {
        for (let m = 0; m < teamSize; m++) spawnBot(t, false);
      }
    }
    // Like real lobbies, a few squads hot-drop the fortress to rush Lava
    // for the mythic guns. They jump where the bus passes closest to it.
    const fort = this.world.fortress;
    if (fort) {
      // Jump where the bus passes closest to the fortress.
      let bestF = 0.5, bestFD = Infinity;
      for (let f = 0.02; f <= 0.9; f += 0.01) {
        const d = dist(path.sx + (path.ex - path.sx) * f, path.sy + (path.ey - path.sy) * f, fort.x, fort.y);
        if (d < bestFD) { bestFD = d; bestF = f; }
      }
      const enemyTeams = [];
      for (let t = 1; t < teamCount; t++) enemyTeams.push(t);
      for (let i = enemyTeams.length - 1; i > 0; i--) {
        const j = randInt(0, i);
        [enemyTeams[i], enemyTeams[j]] = [enemyTeams[j], enemyTeams[i]];
      }
      // A far-off fortress still draws a couple of squads; a close one draws a crowd.
      let rushN = Math.max(2, Math.round(enemyTeams.length * (teamSize === 1 ? 0.14 : 0.22)));
      if (bestFD > 9000) rushN = Math.min(rushN, 2);
      else if (bestFD > 6000) rushN = Math.max(2, Math.round(rushN * 0.6));
      let ri = 0;
      for (const t of enemyTeams.slice(0, rushN)) {
        ri++;
        const jt = clamp(bestF * this.bus.dur + rand(-4, 4), 3, this.bus.dur - 8);
        const jx = path.sx + (path.ex - path.sx) * (jt / this.bus.dur);
        const jy = path.sy + (path.ey - path.sy) * (jt / this.bus.dur);
        // Land in the town just outside the walls, on the bus side.
        const a = Math.atan2(jy - fort.y, jx - fort.x) + rand(-0.9, 0.9);
        const r = fort.half + rand(220, 600);
        let base = { x: fort.x + Math.cos(a) * r, y: fort.y + Math.sin(a) * r };
        // Too far to glide all the way: land as close as a long glide allows.
        const far = dist(jx, jy, base.x, base.y);
        if (far > 6500) {
          const k = 6500 / far;
          // Spread squads sideways so they don't all land on one roof.
          const side = (ri % 2 ? 1 : -1) * Math.ceil(ri / 2) * rand(700, 1100);
          const pa = Math.atan2(base.y - jy, base.x - jx) + Math.PI / 2;
          base = { x: jx + (base.x - jx) * k + Math.cos(pa) * side, y: jy + (base.y - jy) * k + Math.sin(pa) * side };
        }
        for (const b of this.actors) {
          if (b.team !== t) continue;
          b.bossRush = true;
          b.jumpAt = jt + rand(0, 1.2);
          const spot = this.world.landClamp(base.x + rand(160, -160), base.y + rand(160, -160), 200);
          b.landX = spot.x;
          b.landY = spot.y;
        }
      }
    }
    // Season 2: the same rush logic, but aimed at each agency base.
    if (this.world.bases && this.world.bases.length) {
      const rushers = [];
      for (let t = teamCount - 1; t >= 1 && rushers.length < this.world.bases.length * 2; t--) rushers.push(t);
      this.world.bases.forEach((base, bi) => {
        const team = rushers[bi * 2] ?? rushers[bi * 2 + 1];
        if (team == null) return;
        let bestF = 0.5, bestFD = Infinity;
        for (let f = 0.02; f <= 0.9; f += 0.01) {
          const d = dist(path.sx + (path.ex - path.sx) * f, path.sy + (path.ey - path.sy) * f, base.x, base.y);
          if (d < bestFD) { bestFD = d; bestF = f; }
        }
        const jt = clamp(bestF * this.bus.dur + rand(-4, 4), 3, this.bus.dur - 8);
        const jx = path.sx + (path.ex - path.sx) * (jt / this.bus.dur);
        const jy = path.sy + (path.ey - path.sy) * (jt / this.bus.dur);
        const a = Math.atan2(jy - base.y, jx - base.x) + rand(-0.9, 0.9);
        const r = base.half + rand(200, 600);
        const spot = this.world.landClamp(base.x + Math.cos(a) * r, base.y + Math.sin(a) * r, 200);
        for (const b of this.actors) {
          if (b.team !== team) continue;
          b.bossRush = true;
          b.jumpAt = jt + rand(0, 1.2);
          b.landX = spot.x;
          b.landY = spot.y;
        }
      });
    }
    this.teams = teamCount;
    this.pings = [];
    this.cars = [];

    // Every squad picks a leader at random; the player is only sometimes it.
    this.teamLeaders = {};
    for (let t = 0; t < teamCount; t++) {
      const squad = this.actors.filter((a) => a.team === t);
      if (squad.length) this.teamLeaders[t] = pick(squad).id;
    }

    this.storm = {
      cx: S / 2, cy: S / 2, radius: S * 0.6, phase: -1, state: 'wait',
      timer: STORM_PHASES[0].wait, dps: 1, tx: S / 2, ty: S / 2, r0: S * 0.6,
    };
    this.cam.x = this.bus.x;
    this.cam.y = this.bus.y;
    this.spawnLoot();
    this.spawnCars();
    this.spawnFortress(idx);
    this.spawnAgencies(idx);
    this.supply = SUPPLY_TIMES.map((t) => ({ at: t + rand(12, -12), done: false }));
    this.lavaT = 0;
    this.bossDown = false;
    this.spawnQuestNpcs();
    this.buildItemGrid();
    this.itemGridT = 0.25;
  }

  // Four quest givers stand at landmarks spread around the island.
  spawnQuestNpcs() {
    this.questNpcs = [];
    const r = mulberry32((this.world.seed ^ 0x51ed) >>> 0);
    const pois = this.world.pois.filter((q) => !q.fortress && q.biome !== 'volcano');
    const S = this.world.size;
    const corners = [[0.28, 0.28], [0.72, 0.28], [0.28, 0.72], [0.72, 0.72]];
    QUEST_NPCS.forEach((def, i) => {
      const [fx, fy] = corners[i];
      let best = null, bd = Infinity;
      for (const q of pois) {
        const d = dist(q.x, q.y, fx * S, fy * S) + r() * 400;
        if (d < bd && !this.questNpcs.some((n) => n.poi === q)) { bd = d; best = q; }
      }
      const base = best || { x: fx * S, y: fy * S };
      const spot = this.world.landClamp(base.x + (r() - 0.5) * 200, base.y + (r() - 0.5) * 200, 200);
      const a = new Actor({ id: 5000 + i, name: def.name, isBot: true, x: spot.x, y: spot.y, team: -2, preset: def.skin });
      a.questNpc = i;
      a.quest = def;
      a.poi = best;
      a.state = 'ground';
      a.alt = 0;
      a.aim = r() * TAU;
      a.weapons = [null, null, null, null, null];
      this.questNpcs.push(a);
    });
  }

  nearestQuestNpc(a, maxD = 90) {
    let best = null, bd = maxD;
    for (const n of this.questNpcs || []) {
      const d = dist(a.x, a.y, n.x, n.y);
      if (d < bd) { bd = d; best = n; }
    }
    return best;
  }

  updateQuestNpcs(dt) {
    for (const n of this.questNpcs || []) {
      n.walk += dt * 0.6;
      // Turn to face the nearest human who walks up.
      let near = null, bd = 260;
      for (const h of this.humans) {
        if (!h.alive) continue;
        const d = dist(h.x, h.y, n.x, n.y);
        if (d < bd) { bd = d; near = h; }
      }
      if (near) n.aim = angleTo(n.x, n.y, near.x, near.y);
    }
  }

  // Lava and his 7 guards hold Magma Keep from the start of the match.
  spawnFortress(startId) {
    const f = this.world.fortress;
    this.boss = null;
    this.npcs = [];
    if (!f) return;
    let id = startId + 1000;
    const boss = new Actor({
      id: id++, name: 'Lava', isBot: true, team: BOSS_TEAM, x: f.boss.x, y: f.boss.y,
      preset: LAVA_SKIN, skill: SKILLS.elite || SKILLS.veteran, glider: GLIDERS[0], tool: PICKAXES[0],
    });
    boss.npc = true;
    boss.boss = true;
    boss.state = 'ground';
    boss.maxHp = 200; boss.hp = 200;
    boss.maxShield = 100; boss.shield = 100;
    boss.r = 24;
    boss.speed = 165;
    boss.dmgMult = 0.62;
    boss.weapons[0] = makeWeapon('sniper', MYTHIC);
    boss.weapons[1] = makeWeapon('pistol', MYTHIC);
    boss.slot = 1;
    boss.ammo.heavy = 60; boss.ammo.light = 160;
    boss.heals = 0;
    boss.post = { x: f.boss.x, y: f.boss.y };
    boss.leash = 900;
    boss.thinkT = 0;
    this.boss = boss;
    this.actors.push(boss);
    this.npcs.push(boss);
    const guns = ['ar', 'ar', 'smg', 'cinder', 'shotgun', 'burst', 'drum'];
    // Spread the guards out: two at the keep, one at each gate, one in the yard.
    const order = [0, 1, 5, 6, 7, 8, 2, 3, 4, 9, 10, 11, 12, 13, 14];
    for (let i = 0; i < HENCHMEN; i++) {
      const post = f.posts[order[i % order.length] % f.posts.length];
      const g = new Actor({
        id: id++, name: `Guard ${i + 1}`, isBot: true, team: BOSS_TEAM, x: post.x, y: post.y,
        preset: GUARD_SKIN, skill: SKILLS.regular, glider: GLIDERS[0], tool: PICKAXES[0],
      });
      g.npc = true;
      g.henchman = true;
      g.state = 'ground';
      g.maxHp = 100; g.hp = 100;
      g.maxShield = 0; g.shield = 0;
      g.speed = 178;
      g.dmgMult = 0.4;
      const gun = makeWeapon(guns[i % guns.length], randInt(1, 2));
      g.weapons[0] = gun;
      g.slot = 0;
      g.giveAmmo(gun.def.ammo, 400);
      g.heals = 0;
      g.post = { x: post.x, y: post.y };
      g.leash = 760;
      g.thinkT = rand(0.5);
      g.strafeDir = Math.random() < 0.5 ? 1 : -1;
      this.actors.push(g);
      this.npcs.push(g);
    }
  }

  // Season 2: Chalo holds Chalo's Keep, Frenzy holds Frenzy Fortress. They are
  // separate teams, so the two agencies fight each other as well as you.
  spawnAgencies(startId) {
    this.bosses = [];
    if (!this.season2) return;
    const bases = this.world.bases || [];
    const plan = [
      {
        base: bases.find((b) => /Chalo/i.test(b.name)), name: 'Chalo', team: REGIME_TEAM,
        skin: CHALO_SKIN, guardSkin: REGIME_GUARD_SKIN, color: '255,205,60', hex: '#ffcd3c',
        guns: ['crossbow', 'hypershot', 'car', 'crossbow', 'dhsmg', 'hypershot', 'car'],
        load: (b) => {
          b.weapons[0] = makeWeapon('crossbow', MYTHIC);
          b.weapons[1] = makeWeapon('pistol', MYTHIC);
          b.slot = 0;
          b.ammo.heavy = 120; b.ammo.light = 120; b.ammo.shells = 60;
          b.heals = 2; b.bigPots = 3; b.smallPots = 2;
        },
      },
      {
        base: bases.find((b) => /Frenzy/i.test(b.name)), name: 'Frenzy', team: ORDER_TEAM,
        skin: FRENZY_SKIN, guardSkin: ORDER_GUARD_SKIN, color: '130,170,255', hex: '#82aaff',
        guns: ['dhsmg', 'dhsmg', 'car', 'hypershot', 'vsniper', 'car', 'dhsmg'],
        load: (b) => {
          b.weapons[0] = makeWeapon('dhsmg', MYTHIC);
          b.weapons[1] = makeWeapon('dhsmg', MYTHIC);
          b.slot = 0;
          b.ammo.light = 400; b.ammo.shells = 40; b.ammo.heavy = 30;
          b.heals = 4; b.bandages = 6;
        },
      },
    ];
    let id = startId + 2000;
    this.agencyNpcIds = [];
    for (const spec of plan) {
      const f = spec.base;
      if (!f || !f.boss) continue;
      const boss = new Actor({
        id: id++, name: spec.name, isBot: true, team: spec.team, x: f.boss.x, y: f.boss.y,
        preset: spec.skin || GUARD_SKIN, skill: SKILLS.elite || SKILLS.veteran,
        glider: GLIDERS[0], tool: PICKAXES[0],
      });
      boss.npc = true;
      boss.boss = true;
      boss.bossName = spec.name.toUpperCase();
      boss.auraColor = spec.color;
      boss.bossHex = spec.hex;
      boss.agency = spec.name;
      boss.state = 'ground';
      boss.maxHp = 200; boss.hp = 200;
      boss.maxShield = 100; boss.shield = 100;
      boss.r = 24;
      boss.speed = 168;
      boss.dmgMult = 0.62;
      spec.load(boss);
      boss.post = { x: f.boss.x, y: f.boss.y };
      boss.leash = 900;
      boss.thinkT = 0;
      this.actors.push(boss);
      this.npcs.push(boss);
      this.bosses.push(boss);
      this.agencyNpcIds.push(boss.id);
      if (!this.boss) this.boss = boss;
      for (let i = 0; i < HENCHMEN; i++) {
        const post = f.posts[i % f.posts.length] || { x: f.boss.x + rand(-200, 200), y: f.boss.y + rand(-200, 200) };
        const g = new Actor({
          id: id++, name: `${spec.name} Guard ${i + 1}`, isBot: true, team: spec.team,
          x: post.x, y: post.y, preset: spec.guardSkin, skill: SKILLS.regular,
          glider: GLIDERS[0], tool: PICKAXES[0],
        });
        g.npc = true;
        g.henchman = true;
        g.bossTeam = spec.team;
        g.state = 'ground';
        g.maxHp = 100; g.hp = 100;
        g.maxShield = 0; g.shield = 0;
        g.speed = 178;
        g.dmgMult = 0.4;
        const gun = makeWeapon(spec.guns[i % spec.guns.length], randInt(1, 2));
        g.weapons[0] = gun;
        g.slot = 0;
        g.giveAmmo(gun.def.ammo, 400);
        g.heals = 0;
        g.post = { x: post.x, y: post.y };
        g.leash = 760;
        g.thinkT = rand(0.5);
        g.strafeDir = Math.random() < 0.5 ? 1 : -1;
        this.actors.push(g);
        this.npcs.push(g);
        this.agencyNpcIds.push(g.id);
      }
    }
  }

  // The boss the HUD should show: whoever is closer, Lava or an agency leader.
  hudBoss() {
    const p = this.player;
    let best = null, bd = Infinity;
    for (const b of [this.boss, ...(this.bosses || [])]) {
      if (!b || !b.alive) continue;
      const d = p ? dist(p.x, p.y, b.x, b.y) : 0;
      if (d < bd) { bd = d; best = b; }
    }
    return best ? { boss: best, d: bd } : null;
  }

  // Five supply crates parachute in during the match, somewhere in the safe zone.
  updateSupply(dt) {
    if (!this.supply) return;
    for (const sd of this.supply) {
      if (sd.done || this.time < sd.at) continue;
      sd.done = true;
      const spot = this.supplySpot();
      if (!spot) continue;
      this.chests.push({ x: spot.x, y: spot.y, opened: false, bob: rand(TAU), supply: true, alt: SUPPLY_ALT });
      if (this.player.alive) this.toast('Supply drop incoming. Check the map');
      for (const h of this.humans) if (h !== this.player && h.alive) this.toastFor(h, 'Supply drop incoming. Check the map');
      this.sfx.chest();
    }
    for (const c of this.chests) {
      if (!c.supply || c.alt <= 0) continue;
      c.alt = Math.max(0, c.alt - SUPPLY_FALL * dt);
      if (c.alt === 0) {
        this.ring(c.x, c.y, '#ffb830', 70);
        this.burst(c.x, c.y, '#e3cfa4', 18, 220, 0.6, 5);
      }
    }
  }

  supplySpot() {
    const w = this.world, s = this.storm;
    const R = Math.max(300, Math.min(s.radius * 0.8, w.size * 0.36));
    for (let tries = 0; tries < 80; tries++) {
      const a = rand(TAU), r = Math.sqrt(Math.random()) * R;
      const x = s.cx + Math.cos(a) * r, y = s.cy + Math.sin(a) * r;
      if (!w.isLand(x, y, 300)) continue;
      if (w.inAnyLake(x, y) || w.nearLake(x, y, 80) || w.nearLava(x, y, 120)) continue;
      if (w.buildingAt(x, y) || w.overlapsBuilding(x - 60, y - 60, 120, 120)) continue;
      if (w.inFortress(x, y, 100)) continue;
      if (w.nearby('trees', x - 50, y - 50, x + 50, y + 50, []).length) continue;
      if (w.nearby('rocks', x - 50, y - 50, x + 50, y + 50, []).length) continue;
      if (this.chests.some((c) => c.supply && dist(c.x, c.y, x, y) < 1200)) continue;
      return { x, y };
    }
    return null;
  }

  // Lava pools burn anyone on foot, split between shield and health.
  updateLava(dt) {
    this.lavaT += dt;
    if (this.lavaT < 0.25) return;
    const step = this.lavaT;
    this.lavaT = 0;
    const w = this.world;
    if (!w.lavaPools || !w.lavaPools.length) return;
    for (const a of this.actors) {
      if (!a.alive || a.state !== 'ground' || a.car) continue;
      if (!w.inLava(a.x, a.y)) continue;
      const dmg = LAVA_DPS * step;
      if (a.downed) { a.bleed -= dmg; if (a.bleed <= 0) this.eliminate(a, null, 'lava'); continue; }
      const sh = Math.min(a.shield, dmg * 0.5);
      a.shield -= sh;
      a.hp -= dmg - sh;
      a.hitFlash = 0.12;
      if (Math.random() < 0.5) this.burst(a.x, a.y, '#ff7a1a', 3, 90, 0.35, 3);
      if (a === this.player && !this._lavaWarn) { this._lavaWarn = true; this.toast('The lava burns. Get out'); }
      if (a.hp <= 0) { a.hp = 0; this.knockOrEliminate(a, null, 'lava'); }
    }
    if (this.player && !w.inLava(this.player.x, this.player.y)) this._lavaWarn = false;
  }

  spawnCars() {
    const world = this.world;
    const spots = [];
    const S = world.size;
    for (const r of world.roads) {
      const horiz = r.w > r.h;
      const len = horiz ? r.w : r.h;
      const count = Math.max(2, Math.round(len / 900));
      for (let i = 0; i < count; i++) {
        const f = (i + rand(0.75, 0.2)) / count;
        const x = horiz ? r.x + r.w * f : r.x + r.w * rand(0.7, 0.3);
        const y = horiz ? r.y + r.h * rand(0.7, 0.3) : r.y + r.h * f;
        spots.push({ x, y, angle: horiz ? rand(0.25, -0.25) : Math.PI / 2 + rand(0.25, -0.25) });
      }
    }
    for (const poi of world.pois) {
      for (let i = 0; i < 6; i++) {
        const a = rand(TAU);
        const rad = rand((poi.spread || 300) * 0.85, 120);
        spots.push({
          x: poi.x + Math.cos(a) * rad, y: poi.y + Math.sin(a) * rad,
          angle: rand(TAU),
        });
      }
    }
    let made = 0;
    // Season 1: only 20 to 30 cars per match.
    const limit = randInt(20, 30);
    for (const spot of spots.sort(() => Math.random() - 0.5)) {
      if (made >= limit) break;
      if (!world.isLand(spot.x, spot.y, 260)) continue;
      const spot2 = world.landClamp(spot.x, spot.y, 260);
      if (world.buildingAt(spot2.x, spot2.y)) continue;
      if (world.inAnyLake(spot2.x, spot2.y)) continue;
      // Keep cars clear of trunks and boulders so they can pull away.
      if (world.nearby('trees', spot2.x - 120, spot2.y - 120, spot2.x + 120, spot2.y + 120, []).length) continue;
      if (world.nearby('rocks', spot2.x - 80, spot2.y - 80, spot2.x + 80, spot2.y + 80, []).length) continue;
      let clear = true;
      for (const c of this.cars) {
        if (dist(c.x, c.y, spot2.x, spot2.y) < 150) { clear = false; break; }
      }
      if (!clear) continue;
      this.cars.push(new Car(rollCarType(), spot2.x, spot2.y, spot.angle));
      made++;
    }
  }

  nearestCar(x, y, maxD = 90, needSeat = true) {
    let best = null, bestD = maxD;
    for (const c of this.cars) {
      if (c.dead) continue;
      if (needSeat && c.freeSeat() < 0) continue;
      const d = dist(x, y, c.x, c.y);
      if (d < bestD) { bestD = d; best = c; }
    }
    return best;
  }

  enterCar(actor, car) {
    if (!car || !actor) return false;
    if (actor.car) return false;
    if (!car.enter(actor, this)) {
      if (actor === this.player) this.toast('No free seat');
      return false;
    }
    return true;
  }

  exitCar(actor) {
    const car = actor && actor.car;
    if (!car) return false;
    car.exit(actor, this);
    if (actor === this.player) { this.toast('Out of the car'); this.sfx.pickup(1); }
    return true;
  }

  collideCars(actor, radius = actor.r) {
    for (const c of this.cars) {
      if (c.seats.includes(actor)) continue;
      const dx = actor.x - c.x, dy = actor.y - c.y;
      const d2 = dx * dx + dy * dy;
      const pad = c.radius * 0.82 + radius;
      if (d2 > pad * pad || d2 === 0) continue;
      const d = Math.sqrt(d2);
      actor.x = c.x + (dx / d) * pad;
      actor.y = c.y + (dy / d) * pad;
    }
  }

  updateCars(dt) {
    for (const car of this.cars) {
      // A knocked or dead driver is pulled out of the seat.
      for (let i = 0; i < car.seats.length; i++) {
        const a = car.seats[i];
        if (!a) continue;
        if (!a.alive || a.downed) {
          car.seats[i] = null;
          a.car = null;
          a.carSeat = -1;
          if (a.alive) this.world.collide(a, a.r);
        }
      }
      car.update(dt, this);
    }
  }

  // Season 1 loot is sparser, and better rarities are much rarer.
  spawnLoot() {
    const world = this.world;
    for (const spot of world.lootSpots) {
      if (Math.random() < 0.45) continue;
      const r = Math.random();
      const rarity = rollRarity(0, spot.indoor ? 0.02 : 0);
      if (r < 0.55) {
        this.items.push({ kind: 'weapon', x: spot.x, y: spot.y, weap: makeWeapon(weightedWeapon(), rarity), bob: rand(TAU) });
      } else if (r < 0.8) {
        const type = pick(['light', 'light', 'heavy', 'heavy', 'shells']);
        const amount = type === 'shells' ? randInt(8, 16) : type === 'heavy' ? randInt(24, 42) : randInt(26, 46);
        this.items.push({ kind: 'ammo', x: spot.x, y: spot.y, ammo: type, amount, bob: rand(TAU) });
      } else if (this.season2 && r < 0.9) {
        const type = pick(['bandage', 'bandage', 'small', 'big']);
        const amount = type === 'bandage' ? randInt(3, 5) : 1;
        this.items.push({ kind: 'consumable', type, x: spot.x, y: spot.y, amount, bob: rand(TAU) });
      } else {
        this.items.push({ kind: 'heal', x: spot.x, y: spot.y, amount: 1, bob: rand(TAU) });
      }
    }
    for (const c of world.chestSpots) {
      if (Math.random() < 0.6) this.chests.push({ x: c.x, y: c.y, opened: false, bob: rand(TAU) });
    }
    for (const poi of world.pois) {
      for (let i = 0; i < 2; i++) {
        const a = rand(TAU), r = rand(poi.r * 0.7, 50);
        const spot = world.landClamp(poi.x + Math.cos(a) * r, poi.y + Math.sin(a) * r, 150);
        this.items.push({ kind: 'weapon', x: spot.x, y: spot.y, weap: makeWeapon(weightedWeapon(), rollRarity(0, 0.04)), bob: rand(TAU) });
      }
    }
  }

  dropFromBus(actor) {
    if (actor.state !== 'bus') return;
    actor.state = 'fall';
    actor.alt = 460;
    actor.x = this.bus.x + rand(26, -26);
    actor.y = this.bus.y + rand(26, -26);
    actor.landX = actor.landX || actor.x;
    actor.landY = actor.landY || actor.y;
    // Rushers stretch the glide so they come down right at the fortress town.
    actor.glideK = 0;
    if (actor.bossRush) {
      const t = dist(actor.x, actor.y, actor.landX, actor.landY) / 270;
      actor.glideK = clamp(460 / Math.max(1, t) / 165, 0.1, 1);
    }
    if (!actor.isBot) {
      actor.landX = actor.x;
      actor.landY = actor.y;
      // Allies jump right behind the player so the squad forms up on landing.
      for (const a of this.actors) {
        if (!a.isAlly || a.state !== 'bus') continue;
        a.jumpAt = Math.min(a.jumpAt ?? 99, this.bus.t + rand(0.2, 1.4));
      }
    }
    if (actor.isAlly && this.player.state !== 'bus') {
      const spot = this.world.landClamp(this.player.x + rand(230, -230), this.player.y + rand(230, -230), 220);
      actor.landX = spot.x;
      actor.landY = spot.y;
    }
  }

  spawnBullet(opts) {
    this.bullets.push({
      x: opts.x, y: opts.y,
      vx: Math.cos(opts.angle) * opts.speed,
      vy: Math.sin(opts.angle) * opts.speed,
      angle: opts.angle,
      damage: opts.damage,
      owner: opts.owner,
      life: (opts.range || 900) / opts.speed,
      weapon: opts.weapon,
      explosive: !!opts.explosive,
      blast: opts.blast || 0,
      dead: false,
      trail: opts.explosive ? 'rocket' : opts.weapon?.flame ? 'flame'
        : opts.weapon?.id === 'sniper' || opts.weapon?.id === 'dmr' || opts.weapon?.id === 'hsniper' ? 'sniper' : 'bullet',
    });
  }

  // Squad marks: a move ping tells allies where to go, a danger ping warns
  // about a knocked team mate.
  addPing(x, y, kind = 'move', team = 0) {
    const ping = {
      team,
      x: clamp(x, 120, this.world.size - 120),
      y: clamp(y, 120, this.world.size - 120),
      kind, t: 0, life: kind === 'danger' ? 7 : 9,
    };
    this.pings.push(ping);
    if (this.pings.length > 6) this.pings.shift();
    return ping;
  }

  shake(n) { this.cam.shake = Math.min(18, this.cam.shake + n); }
  crosshairKick(k) { this.crosshairPulse = Math.min(18, this.crosshairPulse + k * 2); }
  toast(text) { this.toastText = text; this.toastT = 1.8; }
  // A message for one human: the local player sees a toast, online players
  // get it in their next snapshot.
  toastFor(a, text) {
    if (!a) return;
    if (a === this.player) this.toast(text);
    else if (a.isHuman) (a.msgs || (a.msgs = [])).push(text);
  }
  // Challenge counters, kept for every human in the match.
  track(a, key, n = 1) {
    if (!a || !a.ev || !n) return;
    a.ev[key] = (a.ev[key] || 0) + n;
  }

  damageNumber(x, y, n, mine, from = null) {
    if (this.headless) { this.fx.push(['d', Math.round(x), Math.round(y), n, from ? from.id : -1]); return; }
    this.damageNums.push({ x: x + rand(14, -14), y: y - 18, vy: -46, life: 0.85, text: String(n), mine });
  }

  burst(x, y, color, count = 8, speed = 180, life = 0.45, size = 4) {
    // The server only records effects; clients near them draw the sparks.
    if (this.headless) { this.fx.push(['b', Math.round(x), Math.round(y), color, count, speed, life, size]); return; }
    for (let i = 0; i < count; i++) {
      const a = rand(TAU);
      const sp = rand(speed, speed * 0.2);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(life, life * 0.5), maxLife: life, color, size: rand(size, size * 0.5), kind: 'spark',
      });
    }
  }

  ring(x, y, color = '#ffe9a8', r = 40) {
    if (this.headless) { this.fx.push(['r', Math.round(x), Math.round(y), color, r]); return; }
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.3, maxLife: 0.3, color, size: r, kind: 'ring' });
  }

  // Current squad leader, promoted at random when the old one goes down.
  leaderFor(team) {
    let id = this.teamLeaders ? this.teamLeaders[team] : null;
    let lead = this.actors.find((a) => a.id === id);
    if (lead && lead.alive && !lead.downed) return lead;
    const pool = this.actors.filter((a) => a.team === team && a.alive && !a.downed);
    if (!pool.length) return null;
    lead = pick(pool);
    if (this.teamLeaders) this.teamLeaders[team] = lead.id;
    return lead;
  }

  matesOf(actor) {
    if (actor.npc) return [];
    return this.actors.filter((a) => a !== actor && a.team === actor.team && a.alive);
  }

  teamHasStanding(team) {
    return this.actors.some((a) => a.team === team && a.alive && !a.downed);
  }

  aliveTeams() {
    if (this.netMode) return this.netTeams || 1;
    const teams = new Set();
    for (const a of this.actors) if (a.alive && !a.npc) teams.add(a.team);
    return teams.size;
  }

  update(dt) {
    this.time += dt;
    this.itemGridT = (this.itemGridT || 0) - dt;
    if (this.itemGridT <= 0) {
      this.itemGridT = 0.25;
      this.buildItemGrid();
    }
    if (this.pings.length) {
      let write = 0;
      for (let i = 0; i < this.pings.length; i++) {
        const pg = this.pings[i];
        pg.t += dt;
        if (pg.t < pg.life) this.pings[write++] = pg;
      }
      this.pings.length = write;
    }
    if (this.over) { this.updateEffects(dt); return; }

    // Let the player know when they cross into a new biome.
    this.biomeT = (this.biomeT || 0) - dt;
    if (this.biomeT <= 0 && this.player && this.world.biomeAt) {
      this.biomeT = 0.5;
      const p = this.player;
      if (p.alive && (p.state === 'ground' || p.state === 'fall' || p.state === 'glide')) {
        const b = this.world.biomeAt(p.x, p.y);
        if (this.playerBiome && b.id !== this.playerBiome) this.toast(`Entering ${b.name}`);
        this.playerBiome = b.id;
      }
    }

    if (this.bus.t < this.bus.dur) {
      this.bus.t += dt;
      const f = clamp(this.bus.t / this.bus.dur, 0, 1);
      const p = this.bus.path;
      this.bus.x = lerp(p.sx, p.ex, f);
      this.bus.y = lerp(p.sy, p.ey, f);
      for (const h of this.humans) if (h.state === 'bus') { h.x = this.bus.x; h.y = this.bus.y; }
    } else {
      for (const h of this.humans) if (h.state === 'bus' && h.alive) this.dropFromBus(h);
    }

    for (const a of this.actors) {
      if (!a.alive) continue;
      if (a.state === 'bus') {
        a.x = this.bus.x; a.y = this.bus.y;
        if (a.isBot) updateBot(a, this, dt);
        continue;
      }
      if (a.state === 'fall') {
        // Boss rushers glide long and flat to reach the fortress town.
        const glideLong = a.glideK && dist(a.x, a.y, a.landX, a.landY) > 250;
        a.alt -= (a.alt > 140 ? 165 : 105) * (glideLong ? a.glideK : 1) * dt;
        if (a.alt <= 0) {
          a.alt = 0;
          a.state = 'ground';
          this.world.collide(a, a.r);
          if (a === this.player) this.sfx.pickup(1);
          if (a.ev && !a.landedOnce) {
            a.landedOnce = true;
            const bio = this.world.biomeAt ? this.world.biomeAt(a.x, a.y) : null;
            if (bio) this.track(a, `land:${bio.id}`);
          }
        }
        if (a.isBot) updateBot(a, this, dt);
        continue;
      }
      if (a.npc) { updateNpc(a, this, dt); continue; }
      if (a.isBot) updateBot(a, this, dt);
      else a.updateTimers(dt, this);

      if (!a.downed && !a.car) {
        this.pickupFor(a);
        this.openChestFor(a);
      }
      a.walk += Math.hypot(a.vx, a.vy) * dt * 0.035;
    }
    this.items = this.items.filter((i) => !i.taken);

    this.updateCars(dt);
    this.updateBullets(dt);
    this.updateStorm(dt);
    this.updateLava(dt);
    this.updateSupply(dt);
    this.updateEffects(dt);
    this.updateQuestNpcs(dt);

    let target = this.player;
    if (!this.player.alive || this.playerDead) {
      if (!this.spectate || !this.spectate.alive) this.spectate = this.pickSpectate();
      target = this.spectate || this.player;
    }
    const camX = target.state === 'bus' ? this.bus.x : target.x;
    const camY = target.state === 'bus' ? this.bus.y : target.y;
    const k = 1 - Math.exp(-8 * dt);
    this.cam.x = lerp(this.cam.x || camX, camX, k);
    this.cam.y = lerp(this.cam.y || camY, camY, k);
    this.cam.shake *= Math.pow(0.02, dt);

    const teamsLeft = this.aliveTeams();
    if (this.headless) {
      if (teamsLeft <= 1 || !this.humans.some((h) => h.alive)) this.over = true;
      if (this.toastT > 0) this.toastT -= dt;
      return;
    }
    if (this.player.alive && teamsLeft === 1) {
      this.over = true;
      this.won = true;
      this.finishMatch(1);
    }
    if (!this.player.alive && !this.playerDead) {
      this.playerDead = true;
      this.playerDeathT = 1.5;
    }
    if (this.playerDead && this.playerDeathT > 0) this.playerDeathT -= dt;
    if (this.toastT > 0) this.toastT -= dt;
    this.crosshairPulse *= Math.pow(0.001, dt);
  }

  updateBullets(dt) {
    const world = this.world;
    for (const b of this.bullets) {
      if (b.dead) continue;
      b.life -= dt;
      if (b.life <= 0) { b.dead = true; continue; }
      const travel = Math.hypot(b.vx, b.vy) * dt;
      const steps = Math.max(1, Math.ceil(travel / 20));
      const stepT = dt / steps;
      let hit = null;
      for (let s = 0; s < steps && !hit; s++) {
        const nx = b.x + b.vx * stepT;
        const ny = b.y + b.vy * stepT;
        if (world.blocksShot(b.x, b.y, nx, ny)) {
          hit = { x: nx, y: ny, wall: true, build: world.builds.length ? world.buildOnSegment(b.x, b.y, nx, ny) : null };
          break;
        }
        for (const a of this.actors) {
          if (a === b.owner || !a.alive || a.state !== 'ground') continue;
          if (a.team === b.owner?.team && b.owner) continue;
          const dx = nx - b.x, dy = ny - b.y;
          const len2 = dx * dx + dy * dy || 1;
          const t = clamp(((a.x - b.x) * dx + (a.y - b.y) * dy) / len2, 0, 1);
          const px = b.x + dx * t, py = b.y + dy * t;
          if ((a.x - px) ** 2 + (a.y - py) ** 2 <= (a.r + 3) ** 2) { hit = { x: px, y: py, actor: a }; break; }
        }
        b.x = nx; b.y = ny;
      }
      if (!hit) {
        const car = this.carHitBy(b);
        if (car) hit = { x: b.x, y: b.y, car };
      }
      if (hit) {
        b.dead = true;
        if (hit.car) {
          hit.car.takeDamage(b.damage * 0.75, b.owner, this);
          this.burst(hit.x, hit.y, '#ffe9a8', 4, 120, 0.25, 3);
          if (b.owner === this.player) this.sfx.hit();
        } else if (b.explosive) {
          if (hit.build) this.damageBuild(hit.build, b.damage * 2);
          this.explode(hit.x, hit.y, b.blast, b.damage, b.owner);
        } else if (hit.actor) {
          const falloff = b.weapon?.pellets > 1 ? clamp(1 - dist(b.x, b.y, hit.actor.x, hit.actor.y) / 700, 0.5, 1) : 1;
          this.hitWith(hit.actor, b.damage * falloff, b.owner, b.weapon);
          this.burst(hit.x, hit.y, '#ffd9a0', 5, 150, 0.3, 3);
          if (b.owner === this.player) this.sfx.hit();
        } else {
          if (hit.build) this.damageBuild(hit.build, b.damage);
          this.burst(hit.x, hit.y, hit.build ? '#c89b62' : '#d8c9a8', 4, 110, 0.25, 2.5);
        }
      }
    }
    this.bullets = this.bullets.filter((b) => !b.dead);
  }

  // Damage from a gun, with challenge counters for the shooter.
  hitWith(victim, amount, owner, weaponDef) {
    const cls = weaponDef ? WEAPON_CLASS[weaponDef.id] : null;
    if (owner && owner.ev) {
      if (victim.boss) this.track(owner, 'bossDmg', Math.round(amount));
      else if (!victim.npc && victim.team !== owner.team && victim.alive) {
        if (cls) this.track(owner, `dmg:${cls}`, Math.round(amount));
      }
      owner._killCls = cls;
    }
    victim.takeDamage(amount, owner, this);
  }

  // Shots land on car bodies, which shields whoever is inside.
  carHitBy(bullet) {
    const px = bullet.x - bullet.vx * 0.016;
    const py = bullet.y - bullet.vy * 0.016;
    for (const car of this.cars) {
      if (car.dead) continue;
      if (bullet.owner && bullet.owner.car === car) continue;
      const dx = car.x - px, dy = car.y - py;
      if (dx * dx + dy * dy > 620 * 620) continue;
      const sx = bullet.x - px, sy = bullet.y - py;
      const len2 = sx * sx + sy * sy || 1;
      const t = clamp(((car.x - px) * sx + (car.y - py) * sy) / len2, 0, 1);
      const qx = px + sx * t, qy = py + sy * t;
      if ((car.x - qx) ** 2 + (car.y - qy) ** 2 <= car.radius * car.radius * 0.8) return car;
    }
    return null;
  }

  explode(x, y, blast = 100, damage = 100, owner = null) {
    this.ring(x, y, '#ffb347', blast);
    this.burst(x, y, '#ffb347', 26, 380, 0.6, 6);
    this.burst(x, y, '#6b6b6b', 14, 200, 0.8, 9);
    this.sfx.shot('rpg', 1);
    this.shake(10);
    for (const a of this.actors) {
      if (!a.alive || a.state !== 'ground') continue;
      if (owner && a.team === owner.team) continue;
      const d = dist(x, y, a.x, a.y);
      if (d < blast) {
        const dmg = damage * (1 - d / blast) * 0.9;
        if (dmg > 1) {
          if (owner && owner.ev) {
            if (a.boss) this.track(owner, 'bossDmg', Math.round(dmg));
            else if (!a.npc && a.team !== owner.team) this.track(owner, 'dmg:explosive', Math.round(dmg));
            owner._killCls = 'explosive';
          }
          a.takeDamage(dmg, owner, this);
        }
      }
    }
    for (const car of this.cars) {
      if (car.dead) continue;
      const d = dist(x, y, car.x, car.y);
      if (d < blast + car.radius) car.takeDamage(damage * (1 - d / (blast + car.radius)) * 1.6, owner, this);
    }
    for (const bw of this.world.nearby('builds', x - blast, y - blast, x + blast, y + blast, [])) {
      const d = dist(x, y, bw.x, bw.y);
      if (d < blast + bw.hl) this.damageBuild(bw, damage * 1.5 * (1 - d / (blast + bw.hl)));
    }
  }

  updateStorm(dt) {
    const s = this.storm;
    const phase = STORM_PHASES[s.phase + 1];
    s.timer -= dt;
    if (s.state === 'wait' && phase) {
      if (s.timer <= 0) {
        s.state = 'shrink';
        s.timer = phase.shrink;
        s.r0 = s.radius;
        const target = phase.radius * this.world.size;
        const maxOff = Math.max(0, s.radius - target);
        const a = rand(TAU);
        const spot = this.world.landClamp(
          s.cx + Math.cos(a) * rand(maxOff, maxOff * 0.25),
          s.cy + Math.sin(a) * rand(maxOff, maxOff * 0.25),
          Math.min(900, target * 0.4),
        );
        s.tx = spot.x;
        s.ty = spot.y;
        s.tr = target;
      }
    } else if (s.state === 'shrink' && phase) {
      const k = 1 - clamp(s.timer / phase.shrink, 0, 1);
      s.radius = lerp(s.r0, phase.radius * this.world.size, k);
      s.cx = lerp(s.cx, s.tx, Math.min(1, dt * 0.9));
      s.cy = lerp(s.cy, s.ty, Math.min(1, dt * 0.9));
      if (s.timer <= 0) {
        s.phase++;
        s.state = 'wait';
        for (const h of this.humans) if (h.alive) this.track(h, 'storms');
        const next = STORM_PHASES[s.phase + 1];
        s.timer = next ? next.wait : 9999;
        s.dps = STORM_PHASES[s.phase].dps;
        s.radius = STORM_PHASES[s.phase].radius * this.world.size;
        s.cx = s.tx;
        s.cy = s.ty;
      }
    }

    this.zoneTicks += dt;
    if (this.zoneTicks >= 0.5) {
      this.zoneTicks = 0;
      for (const a of this.actors) {
        if (!a.alive || a.state !== 'ground') continue;
        if (a.npc) continue;
        if (dist(a.x, a.y, s.cx, s.cy) > s.radius) {
          if (a.downed) { a.bleed -= s.dps * 0.5; if (a.bleed <= 0) this.eliminate(a, null, 'storm'); continue; }
          a.hp -= s.dps * 0.5;
          a.shield = Math.max(0, a.shield - s.dps * 0.25);
          if (a === this.player) this.shake(2);
          if (a.hp <= 0) {
            a.hp = 0;
            this.knockOrEliminate(a, null, 'storm');
          }
        }
      }
    }
    if (this.headless) return;
    const inStorm = this.player.alive && dist(this.player.x, this.player.y, s.cx, s.cy) > s.radius;
    this.sfx.setStorm(inStorm ? 1 : 0.25);
  }

  updateEffects(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      if (p.kind === 'spark') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
      }
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const d of this.damageNums) { d.life -= dt; d.y += d.vy * dt; d.vy *= 0.94; }
    this.damageNums = this.damageNums.filter((d) => d.life > 0);
    for (const k of this.killfeed) k.life -= dt;
    this.killfeed = this.killfeed.filter((k) => k.life > 0).slice(-5);
  }

  // Loot is bucketed by 220 px cells so a hundred bots do not scan a thousand
  // items each frame.
  buildItemGrid() {
    const cell = this.itemCell = 220;
    const g = this.itemGrid = new Map();
    for (const it of this.items) {
      if (it.taken) continue;
      const k = Math.floor(it.x / cell) + ':' + Math.floor(it.y / cell);
      const arr = g.get(k);
      if (arr) arr.push(it); else g.set(k, [it]);
    }
  }

  pickupFor(a) {
    if (a.isBot === false) return;
    if (a.state !== 'ground' || !a.alive || a.downed) return;
    if (!this.itemGrid) this.buildItemGrid();
    const cell = this.itemCell;
    const acx = Math.floor(a.x / cell), acy = Math.floor(a.y / cell);
    for (let gx = acx - 1; gx <= acx + 1; gx++) {
      for (let gy = acy - 1; gy <= acy + 1; gy++) {
        const bucket = this.itemGrid.get(gx + ':' + gy);
        if (!bucket) continue;
        this.pickupFromBucket(a, bucket);
      }
    }
  }

  pickupFromBucket(a, bucket) {
    for (const it of bucket) {
      if (it.taken) continue;
      const reach = it.giftTo ? (it.giftTo === a ? 90 : 32) : (a.isBot ? 32 : 36);
      if (dist(a.x, a.y, it.x, it.y) > reach) continue;
      if (it.kind === 'weapon') {
        if (a.isBot) {
          const empty = a.weapons.indexOf(null);
          if (empty >= 0) {
            a.weapons[empty] = it.weap;
          } else {
            let worst = -1, worstValue = Infinity;
            for (let i = 0; i < a.weapons.length; i++) {
              const v = weaponValueOf(a.weapons[i]);
              if (v < worstValue) { worstValue = v; worst = i; }
            }
            if (worst < 0 || weaponValueOf(it.weap) <= worstValue) continue;
            const old = a.weapons[worst];
            if (old) this.items.push({ kind: 'weapon', x: a.x + rand(26, -26), y: a.y + rand(26, -26), weap: old, bob: rand(TAU) });
            a.weapons[worst] = it.weap;
            a.slot = worst;
          }
        } else {
          const empty = a.weapons.indexOf(null);
          if (empty >= 0) {
            a.weapons[empty] = it.weap;
            a.slot = empty;
          } else {
            a.weapons[a.slot] = it.weap;
          }
        }
        a.toolActive = false;
        a.giveAmmo(it.weap.def.ammo, it.weap.def.mag * 2);
        it.taken = true;
        if (!a.isBot) { recordFind(a.ev, it.weap); this.sfx.pickup(it.weap.rarity); this.toastFor(a, weaponLabel(it.weap)); }
      } else if (it.kind === 'ammo') {
        a.giveAmmo(it.ammo, it.amount);
        it.taken = true;
        if (!a.isBot) { this.sfx.pickup(0); this.toastFor(a, `+${it.amount} ${AMMO[it.ammo].name}`); }
      } else if (it.kind === 'heal') {
        if (a.heals >= HEAL_STACK) continue;
        a.heals = Math.min(HEAL_STACK, a.heals + (it.amount || 1));
        it.taken = true;
        if (!a.isBot) {
          this.sfx.pickup(1);
          this.toastFor(a, `Med kit x${it.amount || 1}`);
        }
      } else if (it.kind === 'consumable') {
        const cap = it.type === 'bandage' ? 8 : it.type === 'small' ? 4 : 2;
        const field = it.type === 'bandage' ? 'bandages' : it.type === 'small' ? 'smallPots' : 'bigPots';
        const have = a[field] || 0;
        if (have >= cap) continue;
        a[field] = Math.min(cap, have + (it.amount || 1));
        it.taken = true;
        if (!a.isBot) {
          this.sfx.pickup(1);
          const label = it.type === 'bandage' ? 'Bandages' : it.type === 'small' ? 'Small shield pot' : 'Big shield pot';
          this.toastFor(a, `${label} x${it.amount || 1}`);
        }
      }
    }
  }

  nearestItem(x, y, maxD) {
    let best = null, bestD = maxD * maxD;
    for (const it of this.items) {
      if (it.taken) continue;
      const d2 = (it.x - x) ** 2 + (it.y - y) ** 2;
      if (d2 < bestD) { bestD = d2; best = it; }
    }
    return best;
  }

  // Press E to take one item. Returns a short label for the toast, or null.
  playerPickup() { return this.pickupBy(this.player); }

  pickupBy(p) {
    if (!p.alive || p.downed || p.state !== 'ground') return null;
    const it = this.nearestItem(p.x, p.y, 58);
    if (!it) return null;
    if (it.kind === 'weapon') {
      const empty = p.weapons.indexOf(null);
      if (empty >= 0) {
        p.weapons[empty] = it.weap;
        p.slot = empty;
      } else {
        const dropped = p.weapons[p.slot];
        if (dropped) this.items.push({ kind: 'weapon', x: p.x + rand(30, -30), y: p.y + rand(30, -30), weap: dropped, bob: rand(TAU) });
        p.weapons[p.slot] = it.weap;
      }
      p.giveAmmo(it.weap.def.ammo, it.weap.def.mag * 2);
      it.taken = true;
      recordFind(p.ev, it.weap);
      this.sfx.pickup(it.weap.rarity);
      return weaponLabel(it.weap);
    }
    if (it.kind === 'ammo') {
      p.giveAmmo(it.ammo, it.amount);
      it.taken = true;
      this.sfx.pickup(0);
      return `+${it.amount} ${AMMO[it.ammo].name}`;
    }
    if (it.kind === 'consumable') {
      const cap = it.type === 'bandage' ? 8 : it.type === 'small' ? 4 : 2;
      const field = it.type === 'bandage' ? 'bandages' : it.type === 'small' ? 'smallPots' : 'bigPots';
      const have = p[field] || 0;
      if (have >= cap) return null;
      p[field] = Math.min(cap, have + (it.amount || 1));
      it.taken = true;
      this.sfx.pickup(1);
      const label = it.type === 'bandage' ? 'Bandages' : it.type === 'small' ? 'Small shield pot' : 'Big shield pot';
      return `${label} x${it.amount || 1}`;
    }
    if (it.kind === 'heal') {
      if (p.heals >= HEAL_STACK) return null;
      p.heals = Math.min(HEAL_STACK, p.heals + (it.amount || 1));
      it.taken = true;
      this.sfx.pickup(1);
      return `Med kit x${it.amount || 1}`;
    }
    return null;
  }

  // Drop the equipped gun on the ground, keeping its ammo in the magazine.
  dropWeapon(a) {
    if (!a || !a.alive || a.downed) return null;
    const w = a.weapon;
    if (!w) return null;
    const x = a.x + Math.cos(a.aim) * 26;
    const y = a.y + Math.sin(a.aim) * 26;
    // A dropped gun is offered to the closest standing team mate.
    let giftTo = null, bestD = 150;
    for (const m of this.actors) {
      if (m === a || m.team !== a.team || !m.alive || m.downed) continue;
      const d = dist(a.x, a.y, m.x, m.y);
      if (d < bestD) { bestD = d; giftTo = m; }
    }
    this.items.push({ kind: 'weapon', x, y, weap: w, bob: rand(TAU), giftTo });
    a.weapons[a.slot] = null;
    a.toolActive = false;
    this.burst(x, y, '#ffd23f', 6, 90, 0.3, 3);
    return w;
  }

  dropWeaponFrom(a, w, x, y, giftTo = null) {
    const i = a.weapons.indexOf(w);
    if (i < 0) return false;
    a.weapons[i] = null;
    if (a.slot === i) a.slot = Math.max(0, a.weapons.findIndex(Boolean));
    this.items.push({ kind: 'weapon', x, y, weap: w, bob: rand(TAU), giftTo });
    return true;
  }

  dropHeal(a, x, y, amount = 1) {
    if (a.heals <= 0) return false;
    const n = Math.min(amount, a.heals);
    a.heals -= n;
    this.items.push({ kind: 'heal', x, y, amount: n, bob: rand(TAU) });
    return true;
  }

  // A teammate hands a med kit straight to the player.
  giveHeal(a, target, amount = 1) {
    if (a.heals <= 0) return false;
    if ((target.heals || 0) >= HEAL_STACK) return false;
    const n = Math.min(amount, a.heals, HEAL_STACK - (target.heals || 0));
    a.heals -= n;
    target.heals = (target.heals || 0) + n;
    this.toastFor(target, `Mate shared a med kit x${n}`);
    return true;
  }

  nearestTree(x, y, maxD) {
    let best = null, bestD = maxD * maxD;
    const near = this.world.nearby('trees', x - maxD, y - maxD, x + maxD, y + maxD, this._treeQ || (this._treeQ = []));
    for (const t of near) {
      if (t.dead) continue;
      const d2 = (t.x - x) ** 2 + (t.y - y) ** 2;
      if (d2 < bestD) { bestD = d2; best = t; }
    }
    return best;
  }

  // One pickaxe swing: fells a tree for wood, or chips an enemy in reach.
  swingTool(a) {
    if (!a || !a.alive || a.downed || a.swingT > 0) return false;
    a.swingT = 0.42;
    const reach = 54;
    const tx = a.x + Math.cos(a.aim) * 34;
    const ty = a.y + Math.sin(a.aim) * 34;
    let hit = false;
    const tree = this.world.trees.find((t) => !t.dead && dist(t.x, t.y, tx, ty) < t.r + 22);
    if (tree) {
      tree.hp = (tree.hp ?? 3) - 1;
      this.burst(tree.x, tree.y, '#7bc950', 8, 130, 0.4, 3);
      this.sfx.pickup(0);
      if (tree.hp <= 0) {
        tree.dead = true;
        tree.hitT = 0;
        (this.treeDeaths || (this.treeDeaths = [])).push(tree);
        a.wood = Math.min(100, a.wood + WOOD_PER_TREE);
        this.ring(tree.x, tree.y, '#7bc950', tree.r);
        this.burst(tree.x, tree.y, '#7a4a2b', 14, 190, 0.6, 4);
        this.burst(tree.x, tree.y, '#e3cfa4', 10, 160, 0.5, 3);
        this.toastFor(a, `+${WOOD_PER_TREE} wood`);
        this.track(a, 'trees');
      }
      hit = true;
    }
    for (const o of this.actors) {
      if (o === a || !o.alive || o.team === a.team || o.state !== 'ground') continue;
      if (dist(o.x, o.y, tx, ty) < o.r + 20) {
        o.takeDamage(16, a, this);
        this.burst(o.x, o.y, '#ffd9a0', 5, 140, 0.3, 3);
        hit = true;
      }
    }
    if (!hit) this.burst(tx, ty, '#d8c9a8', 3, 90, 0.2, 2);
    return true;
  }

  // Where a wall would go. Walls face the way the builder is looking, at any
  // angle. The player aims the spot with the cursor; bots build just ahead.
  buildPreview(a, tx, ty) {
    let cx, cy;
    if (tx === undefined) {
      cx = a.x + Math.cos(a.aim) * 56;
      cy = a.y + Math.sin(a.aim) * 56;
    } else {
      const d = clamp(dist(a.x, a.y, tx, ty), 46, BUILD_REACH);
      const ang = angleTo(a.x, a.y, tx, ty);
      cx = a.x + Math.cos(ang) * d;
      cy = a.y + Math.sin(ang) * d;
    }
    const angle = a.aim + Math.PI / 2;
    const ok = a.wood >= WALL_COST && this.world.buildFree(cx, cy, angle, WALL_LEN);
    return { x: cx, y: cy, angle, ok, len: WALL_LEN, thick: WALL_THICK };
  }

  // Place a plank wall, paid for with wood.
  buildWall(a, tx, ty) {
    if (!a || !a.alive || a.downed || a.car) return false;
    if (a.wood < WALL_COST) return false;
    const pv = this.buildPreview(a, tx, ty);
    if (!pv.ok) return false;
    a.wood -= WALL_COST;
    const wall = this.world.addBuild(pv.x, pv.y, pv.angle, { hp: WALL_HP, owner: a, len: WALL_LEN, thick: WALL_THICK, time: this.time });
    // Nudge anyone the panel landed on out of it.
    for (const o of this.actors) {
      if (o.alive && o.state === 'ground' && dist(o.x, o.y, pv.x, pv.y) < WALL_LEN) this.world.pushOutOfBuild(wall, o, o.r);
    }
    this.burst(pv.x, pv.y, '#c89b62', 10, 120, 0.4, 3);
    a.lastBuildT = this.time;
    this.track(a, 'walls');
    return wall;
  }

  damageBuild(b, amount) {
    if (!b || b.dead) return;
    b.hp -= amount;
    b.hitAt = this.time;
    if (b.hp <= 0) {
      this.world.removeBuild(b);
      this.burst(b.x, b.y, '#c89b62', 16, 200, 0.55, 4);
      this.burst(b.x, b.y, '#8a6a45', 10, 160, 0.5, 3);
    }
  }

  nearestChest(x, y, maxD) {
    let best = null, bestD = maxD * maxD;
    for (const c of this.chests) {
      if (c.opened || c.alt > 0) continue;
      const d2 = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d2 < bestD) { bestD = d2; best = c; }
    }
    return best;
  }

  openChestFor(a) {
    if (a.state !== 'ground' || !a.alive || a.downed || !a.isBot) return;
    const c = this.nearestChest(a.x, a.y, 46);
    if (!c) return;
    this.openChest(c, a);
  }

  openChest(c, a) {
    if (c.opened || c.alt > 0) return;
    c.opened = true;
    this.sfx.chest();
    if (c.supply) {
      // Supply crates hold nothing but gold (legendary) weapons.
      for (let i = 0; i < 3; i++) {
        const ang = (i / 3) * TAU + rand(0.6);
        this.items.push({
          kind: 'weapon', x: c.x + Math.cos(ang) * 50, y: c.y + Math.sin(ang) * 50,
          weap: makeWeapon(weightedWeapon(), LEGENDARY), bob: rand(TAU),
        });
      }
      this.burst(c.x, c.y, '#ffb830', 24, 260, 0.6, 5);
      this.ring(c.x, c.y, '#ffb830', 60);
      this.toastFor(a, 'Supply drop: legendary weapons');
      this.track(a, 'supply');
      return;
    }
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * TAU + rand(0.6);
      const x = c.x + Math.cos(ang) * 44;
      const y = c.y + Math.sin(ang) * 44;
      const r = Math.random();
      if (r < 0.58) {
        this.items.push({ kind: 'weapon', x, y, weap: makeWeapon(weightedWeapon(), rollRarity(1, 0.25)), bob: rand(TAU) });
      } else if (r < 0.82) {
        this.items.push({ kind: 'heal', x, y, amount: 2, bob: rand(TAU) });
      } else {
        const type = pick(['heavy', 'light', 'shells', 'rockets']);
        this.items.push({ kind: 'ammo', x, y, ammo: type, amount: type === 'rockets' ? 2 : type === 'shells' ? 12 : 36, bob: rand(TAU) });
      }
    }
    this.burst(c.x, c.y, '#ffd23f', 14, 210, 0.5, 4);
    this.toastFor(a, 'Chest opened');
    this.track(a, 'chests');
  }

  knockOrEliminate(victim, from, cause = 'shot') {
    if (!victim.alive) return;
    if (victim.npc) { this.eliminate(victim, from, cause); return; }
    const mates = this.matesOf(victim);
    const canBeSaved = this.mode !== 'solo' && mates.some((m) => !m.downed);
    if (!canBeSaved) {
      this.eliminate(victim, from, cause);
      return;
    }
    if (victim.car) this.exitCar(victim);
    victim.downed = true;
    if (!this.headless && victim.team === this.player.team && victim !== this.player) this.addPing(victim.x, victim.y, 'danger');
    victim.bleed = 45;
    victim.hp = 0;
    victim.healT = 0;
    victim.reloadT = 0;
    victim.reviveT = 0;
    victim.speedNow = 62;
    this.burst(victim.x, victim.y, '#4cc9f0', 14, 220, 0.5, 4);
    this.killfeed.push({
      killer: from ? from.name : 'Storm', victim: victim.name, life: 5,
      mine: from === this.player || victim === this.player, knock: true,
    });
    if (victim === this.player) {
      this.sfx.hit();
      this.toast('Knocked down. A teammate can revive you');
      this.shake(10);
    } else if (from === this.player) {
      this.toast(`Knocked down ${victim.name}`);
      this.sfx.hit();
    } else {
      this.toastFor(victim, 'Knocked down. A teammate can revive you');
      this.toastFor(from, `Knocked down ${victim.name}`);
    }
  }

  tryRevive(reviver, dt, target = reviver.reviving) {
    if (!target || !target.downed || !target.alive) { reviver.reviveT = 0; reviver.reviving = null; return false; }
    if (dist(reviver.x, reviver.y, target.x, target.y) > 64 || reviver.downed) {
      reviver.reviveT = 0; reviver.reviving = null; return false;
    }
    reviver.reviving = target;
    reviver.reviveT += dt;
    if (reviver.reviveT >= REVIVE_TIME) {
      target.downed = false;
      target.hp = 50;
      target.shield = 0;
      target.bleed = 0;
      target.reviveT = 0;
      target.speedNow = 0; // back to full speed, not the knocked-down crawl
      target.stk = null;
      target.lastAttacker = null;
      reviver.reviveT = 0;
      reviver.reviving = null;
      this.burst(target.x, target.y, '#3ddc84', 16, 200, 0.5, 4);
      if (target === this.player || reviver === this.player) this.sfx.heal();
      if (!reviver.isBot) { this.toastFor(reviver, `Revived ${target.name}`); reviver.revives = (reviver.revives || 0) + 1; this.track(reviver, 'revives'); }
      this.toastFor(target, 'Back on your feet');
      return true;
    }
    return false;
  }

  eliminationsInTeam(team) {
    return this.actors.filter((a) => a.team === team && a.alive).length;
  }

  eliminate(victim, killer, cause = 'shot') {
    if (!victim.alive) return;
    if (victim.car) this.exitCar(victim);
    victim.alive = false;
    victim.state = 'dead';
    victim.downed = false;
    victim.bleed = 0;
    this.burst(victim.x, victim.y, '#ff4d6d', 18, 260, 0.6, 5);
    this.ring(victim.x, victim.y, '#ffd23f', 34);
    if (victim.npc) {
      this.eliminateNpc(victim, killer);
      return;
    }
    if (killer && killer !== victim && killer.team !== victim.team) {
      killer.kills++;
      if (killer.ev) {
        this.track(killer, 'kills');
        if (killer._killCls && cause !== 'bleed') this.track(killer, `kill:${killer._killCls}`);
      }
    }
    if (victim === this.player) { this.sfx.lose(); this.shake(14); }
    else if (killer === this.player) { this.sfx.kill(); this.toast(`Eliminated ${victim.name}`); }
    else if (killer && killer.isHuman) this.toastFor(killer, `Eliminated ${victim.name}`);

    for (const w of victim.weapons) {
      if (!w) continue;
      this.items.push({ kind: 'weapon', x: victim.x + rand(28, -28), y: victim.y + rand(28, -28), weap: w, bob: rand(TAU) });
    }
    this.items.push({ kind: 'ammo', x: victim.x, y: victim.y + 22, ammo: pick(['light', 'heavy', 'shells']), amount: 30, bob: rand(TAU) });
    if (victim.heals > 0) this.items.push({ kind: 'heal', x: victim.x + 24, y: victim.y, amount: Math.min(3, victim.heals), bob: rand(TAU) });

    const causeText = cause === 'lava' ? 'the lava' : cause === 'storm' ? 'the storm' : cause === 'bleed' ? 'bleeding out' : killer ? killer.name : 'the storm';
    this.killfeed.push({
      killer: killer ? killer.name : cause === 'lava' ? 'Lava pool' : 'Storm', victim: victim.name, life: 6,
      mine: killer === this.player || victim === this.player, cause: causeText });
    if (victim === this.player) {
      this.spectate = killer && killer.alive ? killer : this.pickSpectate();
      if (!victim.place) victim.place = Math.max(1, this.aliveTeams());
    } else if (victim.isHuman && !victim.place) victim.place = Math.max(1, this.aliveTeams());

    // Team wipe and placement.
    const remaining = this.actors.filter((a) => a.team === victim.team && a.alive).length;
    if (remaining === 0) {
      const aliveTeams = this.aliveTeams();
      const place = aliveTeams + 1;
      for (const m of this.actors) {
        if (m.team === victim.team && !m.place) m.place = place;
      }
    }
  }

  // Boss and guards never count as players: no placement, no kill count.
  eliminateNpc(victim, killer) {
    if (victim.boss) {
      if (!victim.agency) this.bossDown = true;
      // Each leader drops the mythic kit he fights with.
      const agency = victim.agency;
      const guns = agency === 'Chalo' ? ['crossbow', 'crossbow']
        : agency === 'Frenzy' ? ['dhsmg', 'dhsmg']
          : ['sniper', 'pistol'];
      const drops = guns.map((id) => makeWeapon(id, MYTHIC));
      drops.forEach((w, i) => {
        const a = (i / drops.length) * TAU + 0.6;
        this.items.push({ kind: 'weapon', x: victim.x + Math.cos(a) * 40, y: victim.y + Math.sin(a) * 40, weap: w, bob: rand(TAU) });
      });
      if (agency === 'Chalo') {
        this.items.push({ kind: 'consumable', type: 'big', x: victim.x, y: victim.y + 40, amount: 1, bob: rand(TAU) });
        this.items.push({ kind: 'consumable', type: 'small', x: victim.x + 30, y: victim.y + 40, amount: 1, bob: rand(TAU) });
      } else if (agency === 'Frenzy') {
        this.items.push({ kind: 'heal', x: victim.x, y: victim.y + 40, amount: 2, bob: rand(TAU) });
        this.items.push({ kind: 'consumable', type: 'bandage', x: victim.x + 30, y: victim.y + 40, amount: 4, bob: rand(TAU) });
      } else {
        this.items.push({ kind: 'heal', x: victim.x, y: victim.y + 40, amount: 1, bob: rand(TAU) });
      }
      this.items.push({ kind: 'ammo', x: victim.x - 36, y: victim.y - 30, ammo: 'heavy', amount: 24, bob: rand(TAU) });
      this.items.push({ kind: 'ammo', x: victim.x + 36, y: victim.y - 30, ammo: 'light', amount: 60, bob: rand(TAU) });
      this.ring(victim.x, victim.y, '#ff4d2e', 90);
      this.burst(victim.x, victim.y, '#ff7a1a', 40, 320, 0.8, 6);
      if (killer) killer.bossKill = true;
      this.bossName = victim.bossName || 'Lava';
      if (killer === this.player) { this.sfx.kill(); this.shake(12); }
      this.toast(killer === this.player ? `You defeated ${this.bossName}. Mythic loot dropped` : `${killer ? killer.name : 'Someone'} defeated ${this.bossName}`);
    } else {
      const w = victim.weapon;
      if (w) this.items.push({ kind: 'weapon', x: victim.x + rand(20, -20), y: victim.y + rand(20, -20), weap: w, bob: rand(TAU) });
      this.items.push({ kind: 'ammo', x: victim.x, y: victim.y + 22, ammo: w ? w.def.ammo : 'light', amount: 30, bob: rand(TAU) });
      if (Math.random() < 0.35) this.items.push({ kind: 'heal', x: victim.x + 22, y: victim.y, amount: 1, bob: rand(TAU) });
      if (killer) killer.guardKills = (killer.guardKills || 0) + 1;
      this.track(killer, 'guards');
      if (killer === this.player) { this.sfx.kill(); this.toast(`Took down ${victim.name}`); }
      else this.toastFor(killer, `Took down ${victim.name}`);
    }
    victim.weapons = [null, null, null, null, null];
    this.killfeed.push({
      killer: killer ? killer.name : 'Lava pool', victim: victim.name, life: victim.boss ? 9 : 5,
      mine: killer === this.player, cause: killer ? killer.name : 'the lava', boss: !!victim.boss,
    });
  }

  // Match summary for one human (the local player by default).
  resultFor(p, place) {
    const won = p.alive && this.aliveTeams() <= 1;
    return {
      mode: this.mode,
      place: won ? 1 : (p.place || place || this.aliveTeams() + 1),
      teams: this.teams,
      kills: p.kills,
      damage: Math.round(p.damage),
      won,
      seconds: Math.round(this.time),
      revives: p.revives || 0,
      bossKill: !!p.bossKill,
      bossName: this.bossName || 'Lava',
      guards: p.guardKills || 0,
      ranked: this.ranked,
      crowned: !!p.crown,
      ev: { ...(p.ev || {}) },
    };
  }

  finishMatch(place) {
    if (this.result) return this.result;
    const p = this.player;
    const teams = this.teams;
    const playerPlace = p.place || place || this.aliveTeams() + 1;
    this.result = {
      mode: this.mode,
      place: playerPlace,
      teams,
      kills: p.kills,
      damage: Math.round(p.damage),
      won: this.won,
      seconds: Math.round(this.time),
      revives: p.revives || 0,
      bossKill: !!p.bossKill,
      bossName: this.bossName || 'Lava',
      guards: p.guardKills || 0,
      ranked: this.ranked,
      crowned: !!p.crown,
      ev: { ...(p.ev || {}) },
    };
    return this.result;
  }

  pickSpectate() {
    let best = null, bestD = Infinity;
    for (const a of this.actors) {
      if (!a.alive || !a.isBot || a.npc) continue;
      const d = dist(this.player.x, this.player.y, a.x, a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  // Players left: the boss and his guards are not counted.
  aliveCount() { return this.netMode ? this.netAlive : this.actors.filter((a) => a.alive && !a.npc).length; }
  stormLabel() { return formatTime(this.storm.timer); }
}

function weaponValueOf(w) {
  if (!w) return 0;
  const base = {
    pistol: 1, smg: 3, uzi: 2, ar: 5, burst: 4, dmr: 5, lmg: 5, shotgun: 3, tactical: 4, sniper: 6, deagle: 4, minigun: 7, rpg: 6, launcher: 6,
    flamer: 4, hsniper: 7, drum: 4, cinder: 4,
  }[w.def.id] || 1;
  return base + w.rarity * 0.8;
}

function weightedWeapon() {
  const s2 = season2Live();
  const entries = Object.entries(LOOT_BY_WEAPON)
    .filter(([id]) => s2 || (WEAPONS[id] && WEAPONS[id].season !== 2));
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [id, w] of entries) {
    r -= w;
    if (r <= 0) return id;
  }
  return 'pistol';
}
