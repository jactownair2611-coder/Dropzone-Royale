import { clamp, dist, angleTo, rand, randInt, pick, TAU } from '../util.js';
import { RARITIES } from '../weapons.js';
import { WALL_COST } from '../game.js';

const PREF_RANGE = {
  pistol: 260, smg: 230, uzi: 210, ar: 380, burst: 340, dmr: 520, lmg: 420,
  shotgun: 130, tactical: 165, sniper: 660, deagle: 300, minigun: 300, rpg: 460, launcher: 420,
  flamer: 150, hsniper: 720, drum: 150, cinder: 240,
};

const LOOT_VALUE = {
  pistol: 1, smg: 3, uzi: 2, ar: 5, burst: 4, dmr: 5, lmg: 5,
  shotgun: 3, tactical: 4, sniper: 6, deagle: 4, minigun: 7, rpg: 6, launcher: 6,
  flamer: 4, hsniper: 7, drum: 4, cinder: 4,
};

// Fully automatic guns are held down in long bursts instead of tapped.
const AUTO_BURST = {
  ar: [10, 22], smg: [12, 25], uzi: [12, 25], cinder: [12, 25],
  lmg: [30, 60], minigun: [40, 70], flamer: [25, 50], drum: [5, 10],
};

function los(game, a, b) {
  return !game.world.blocksShot(a.x, a.y, b.x, b.y);
}

function weaponValueOf(w) {
  if (!w) return 0;
  return (LOOT_VALUE[w.def.id] || 1) + w.rarity * 0.8;
}

function weaponValue(a) {
  if (!a.weapon) return 0;
  return LOOT_VALUE[a.weapon.def.id] || 1;
}

function standingMates(bot, game) {
  return game.actors.filter((m) => m !== bot && m.team === bot.team && m.alive && !m.downed);
}

function nearestDownedMate(bot, game) {
  let best = null, bestD = 620;
  for (const m of game.actors) {
    if (m === bot || !m.alive || !m.downed || m.team !== bot.team) continue;
    const d = dist(bot.x, bot.y, m.x, m.y);
    if (d < bestD) { bestD = d; best = m; }
  }
  return best;
}

// The squad leader is a random member of the team, promoted again if they fall.
function teamLeader(bot, game) {
  const lead = game.leaderFor ? game.leaderFor(bot.team) : null;
  if (lead) return lead;
  const mates = standingMates(bot, game);
  return mates.length ? mates[0] : null;
}


// ---------------------------------------------------------------- AI helpers
function wrapA(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

// Aim like a hand on a mouse: a damped spring with a turn-rate cap and a
// touch of feed-forward so moving targets can still be tracked. Only the
// first call each frame moves the crosshair; later calls just report error.
function aimAt(bot, game, target, dt, rate = 1) {
  const diff = wrapA(target - bot.aim);
  if (bot._aimStamp === game.time) return Math.abs(diff);
  bot._aimStamp = game.time;
  const sk = bot.skill?.acc || 1;
  const stiff = 32 * rate * (0.7 + sk * 0.3);
  const damp = 2 * Math.sqrt(stiff) * 0.9;
  let v = bot.aimVel || 0;
  v += (diff * stiff - v * damp) * dt;
  const cap = 8 * Math.sqrt(rate) * (0.8 + sk * 0.2);
  v = clamp(v, -cap, cap);
  bot.aimVel = v;
  // Feed-forward on how fast the target angle itself is sweeping.
  let ff = 0;
  if (rate >= 0.9 && bot._aimTgt !== undefined) {
    const tr = clamp(wrapA(target - bot._aimTgt) / Math.max(dt, 1e-3), -5, 5);
    bot.aimFF = (bot.aimFF || 0) + (tr - (bot.aimFF || 0)) * Math.min(1, dt * 5);
    ff = bot.aimFF * (0.55 + sk * 0.3);
  } else bot.aimFF = 0;
  bot._aimTgt = target;
  bot.aim = wrapA(bot.aim + (v + ff) * dt);
  bot.angle = bot.aim;
  return Math.abs(wrapA(target - bot.aim));
}

// Small hand sway so bots never hold a pixel-perfect line.
function sway(bot, game) {
  const sk = bot.skill?.acc || 1;
  return Math.sin(game.time * 1.7 + (bot.id || 0) * 1.3) * 0.03 * (1.8 - sk * 0.6)
    + Math.sin(game.time * 4.1 + (bot.id || 0)) * 0.012;
}

// With nothing to shoot, look where you're going and check around now and then.
function idleLook(bot, game, dt) {
  bot.lookT = (bot.lookT || 0) - dt;
  const sp = Math.hypot(bot.vx || 0, bot.vy || 0);
  if (bot.lookT <= 0) {
    bot.lookT = rand(0.9, 2.6);
    bot.lookOff = sp > 60
      ? rand(-0.4, 0.4) * (Math.random() < 0.22 ? 3 : 1)
      : rand(-1.9, 1.9);
    bot.lookBase = bot.aim;
  }
  const base = sp > 40 ? Math.atan2(bot.vy, bot.vx) : (bot.lookBase ?? bot.aim);
  aimAt(bot, game, base + (bot.lookOff || 0), dt, 0.3);
}

// "Do I have a real loadout yet?" Real players loot first, then go fight.
function isGeared(bot, game) {
  if (bot.gearT !== undefined && game.time < bot.gearT) return bot.geared;
  bot.gearT = game.time + 0.8;
  let g = false;
  const n = bot.weaponCount();
  if (game.time > 240 || game.storm.radius < game.world.size * 0.22) g = n > 0;
  else if (n) {
    const best = bestWeaponValue(bot);
    let ammo = 0;
    for (const w of bot.weapons) if (w) ammo += (bot.ammo[w.def.ammo] || 0) + w.mag;
    g = (n >= 2 && best >= 5.4 && ammo >= 50) || (best >= 7.4 && ammo >= 30) || (n >= 3 && best >= 4.4 && ammo >= 40);
  }
  bot.geared = g;
  return g;
}

function bossAlive(game) {
  const list = game.bosses && game.bosses.length ? game.bosses : [game.boss];
  return list.some((b) => b && b.alive && !b.downed);
}

// The boss worth rushing: the closest one still standing to this bot.
function bossNearest(bot, game) {
  const list = game.bosses && game.bosses.length ? game.bosses : [game.boss];
  let best = null, bd = Infinity;
  for (const b of list) {
    if (!b || !b.alive || b.downed) continue;
    const d = dist(bot.x, bot.y, b.x, b.y);
    if (d < bd) { bd = d; best = b; }
  }
  return best;
}

// The safe zone a bot should plan around: the next circle while it shrinks.
function zoneOf(game) {
  const s = game.storm;
  if (s.state === 'shrink' && s.tr) return { cx: s.tx, cy: s.ty, R: s.tr };
  return { cx: s.cx, cy: s.cy, R: s.radius };
}

function zoneOk(game, x, y, pad = 60) {
  const z = zoneOf(game);
  const s = game.storm;
  return dist(x, y, z.cx, z.cy) < z.R - pad && dist(x, y, s.cx, s.cy) < s.radius - 20;
}

// Rotate early: compare walking time with the time left, like a player
// glancing at the map, instead of waiting for the storm to touch you.
function stormPlan(bot, game) {
  const s = game.storm;
  const z = zoneOf(game);
  const d = dist(bot.x, bot.y, z.cx, z.cy);
  const curD = dist(bot.x, bot.y, s.cx, s.cy);
  if (bot.stormPad === undefined) bot.stormPad = rand(0, 170);
  const safeR = Math.max(z.R * 0.4, z.R - Math.min(360, z.R * 0.2) - bot.stormPad);
  const inStorm = curD > s.radius - 25;
  if (d <= safeR && !inStorm) return null;
  const spd = bot.speed || 200;
  const travel = Math.max(0, d - safeR) / spd;
  let urgent = inStorm;
  if (s.state === 'shrink') urgent = urgent || travel > s.timer * 0.6 - 3 || curD > s.radius - 260;
  else urgent = urgent || s.timer < 14 + travel;
  if (bot.stormSpin === undefined) bot.stormSpin = rand(-0.35, 0.35);
  const a = Math.atan2(bot.y - z.cy, bot.x - z.cx) + bot.stormSpin;
  const rr = safeR * 0.7;
  return {
    x: clamp(z.cx + Math.cos(a) * rr, 200, game.world.size - 200),
    y: clamp(z.cy + Math.sin(a) * rr, 200, game.world.size - 200),
    urgent, storm: true, sprint: urgent ? 1.3 : 1.06,
  };
}

// ---------------------------------------------------------------- routing
function insideBuilding(world, x, y) {
  for (const b of world.buildings) {
    if (x > b.x + 2 && x < b.x + b.w - 2 && y > b.y + 2 && y < b.y + b.h - 2) return b;
  }
  return null;
}

function doorOf(b) {
  const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
  if (b.side === 'e') {
    return { ix: b.x + b.w - 40, iy: cy, ox: b.x + b.w + 52, oy: cy, axis: 'y', c: cy, edge: b.x + b.w, dir: 1 };
  }
  return { ix: cx, iy: b.y + b.h - 40, ox: cx, oy: b.y + b.h + 52, axis: 'x', c: cx, edge: b.y + b.h, dir: 1 };
}

// True when standing in the doorway lane, lined up to walk straight through.
function inDoorLane(bot, door, outside) {
  const across = door.axis === 'x' ? bot.x : bot.y;
  const along = door.axis === 'x' ? bot.y : bot.x;
  if (Math.abs(across - door.c) > 20) return false;
  return outside ? along > door.edge - 4 && along < door.edge + 80 : along > door.edge - 70;
}

function gatesOf(f) {
  const h = f.half;
  return [
    { nx: 0, ny: 1 }, { nx: 0, ny: -1 }, { nx: 1, ny: 0 }, { nx: -1, ny: 0 },
  ].map((g) => ({
    ...g,
    ix: f.x + g.nx * (h - 90), iy: f.y + g.ny * (h - 90),
    ox: f.x + g.nx * (h + 100), oy: f.y + g.ny * (h + 100),
  }));
}

function inGateLane(bot, f, g) {
  const across = g.nx ? bot.y - f.y : bot.x - f.x;
  const along = g.nx ? (bot.x - f.x) * g.nx : (bot.y - f.y) * g.ny;
  return Math.abs(across) < f.gate / 2 - 26 && along > f.half - 150 && along < f.half + 150;
}

// A waypoint so bots leave and enter houses by the door and the fortress
// by a gate, instead of pressing into a wall until the storm gets them.
function routeWaypoint(bot, game, tx, ty) {
  const w = game.world;
  if (bot.routeAt !== undefined && game.time < bot.routeAt && bot.routeKey === ((tx >> 5) * 4099 + (ty >> 5))) return bot.route;
  bot.routeAt = game.time + 0.2;
  bot.routeKey = (tx >> 5) * 4099 + (ty >> 5);
  let wp = null;
  const bi = insideBuilding(w, bot.x, bot.y);
  const gi = insideBuilding(w, tx, ty);
  if (bi && bi !== gi) {
    const dr = doorOf(bi);
    wp = inDoorLane(bot, dr, false) ? { x: dr.ox, y: dr.oy } : { x: dr.ix, y: dr.iy };
  }
  const f = w.fortress;
  if (!wp && f) {
    const bIn = w.inFortress(bot.x, bot.y, -30), gIn = w.inFortress(tx, ty, -30);
    if (bIn !== gIn) {
      let best = null, bestC = Infinity;
      for (const g of gatesOf(f)) {
        const c = bIn
          ? dist(bot.x, bot.y, g.ix, g.iy) + dist(g.ox, g.oy, tx, ty)
          : dist(bot.x, bot.y, g.ox, g.oy) + dist(g.ix, g.iy, tx, ty);
        if (c < bestC) { bestC = c; best = g; }
      }
      const lane = inGateLane(bot, f, best);
      wp = bIn ? (lane ? { x: best.ox, y: best.oy } : { x: best.ix, y: best.iy })
        : (lane ? { x: best.ix, y: best.iy } : { x: best.ox, y: best.oy });
    }
  }
  if (!wp && gi && gi !== bi) {
    const dr = doorOf(gi);
    wp = inDoorLane(bot, dr, true) ? { x: dr.ix, y: dr.iy } : { x: dr.ox, y: dr.oy };
  }
  bot.route = wp;
  return wp;
}

// ---------------------------------------------------------------- cover
// Look for a nearby spot we can walk to directly that a wall, house,
// container or built panel hides from the shooter.
function findCover(bot, game, from) {
  const w = game.world;
  const s = game.storm;
  const base = angleTo(from.x, from.y, bot.x, bot.y);
  let best = null, bestS = -Infinity;
  for (let i = 0; i < 12; i++) {
    const a = base + (i / 12) * TAU;
    for (const r of [60, 120, 190]) {
      const x = bot.x + Math.cos(a) * r, y = bot.y + Math.sin(a) * r;
      if (!w.isLand(x, y, 24) || w.inAnyLake(x, y)) continue;
      if (w.inLava && w.lavaPools && w.lavaPools.length && w.inLava(x, y)) continue;
      if (dist(x, y, s.cx, s.cy) > s.radius - 40) continue;
      if (w.blocksShot(bot.x, bot.y, x, y)) continue;
      if (w.builds && w.builds.length && w.pointInBuild(x, y, bot.r)) continue;
      if (!w.blocksShot(from.x, from.y, x, y)) continue;
      const fd = dist(x, y, from.x, from.y);
      const score = -r * 0.7 + Math.min(fd, 520) * 0.15 - Math.abs(wrapA(a - base)) * 14 + rand(0, 10);
      if (score > bestS) { bestS = score; best = { x, y }; }
    }
  }
  return best;
}

function tryBuildCover(bot, game, from) {
  const a = angleTo(bot.x, bot.y, from.x, from.y);
  if (Math.abs(wrapA(a - bot.aim)) > 0.35) return false;
  bot.buildCd = rand(2.2, 4);
  return !!game.buildWall(bot);
}

function setCState(bot, s, t) {
  bot.cstate = s;
  bot.cstateT = t;
  if (s === 'hide') { bot.cover = null; bot.coverAt = 0; bot.hideFor = 0; }
}

// Best consumable for the damage taken: shield pots first, then health.
function useBestHeal(bot) {
  if (bot.shield < bot.maxShield * 0.85 && (bot.bigPots || 0) > 0) return bot.startHeal('big');
  if (bot.shield < bot.maxShield * 0.85 && (bot.smallPots || 0) > 0) return bot.startHeal('small');
  if (bot.hp < bot.maxHp * 0.8 && bot.heals > 0) return bot.startHeal('medkit');
  if (bot.hp < bot.maxHp * 0.8 && (bot.bandages || 0) > 0) return bot.startHeal('bandage');
  if (wantHeal(bot)) {
    if (bot.heals > 0) return bot.startHeal('medkit');
    if ((bot.bandages || 0) > 0) return bot.startHeal('bandage');
  }
  return false;
}

// Fight -> hide (reload, heal, after a peek) -> peek back out -> fight.
// Flee when hurt with no heals or out of ammo.
function combatState(bot, game, tgt, d, vis, dt) {
  const w = bot.weapon;
  const hpTot = bot.hp + bot.shield;
  const spare = bot.weapons.some((x) => x && x !== w && (x.mag > 0 || (bot.ammo[x.def.ammo] || 0) > 0));
  const dry = !w || (w.mag <= 0 && (bot.ammo[w.def.ammo] || 0) <= 0 && !spare);
  bot.cstateT = (bot.cstateT || 0) - dt;
  if (!bot.cstate) setCState(bot, 'fight', 0);
  const needHeal = bot.heals > 0 && (bot.hp < 62 || hpTot < 95);
  if ((hpTot < 42 && bot.heals === 0 && d < 560) || dry) {
    if (bot.cstate !== 'flee') setCState(bot, 'flee', rand(2.5, 4.5));
    return;
  }
  if (bot.cstate === 'flee') {
    if (bot.cstateT <= 0) setCState(bot, needHeal ? 'hide' : 'fight', rand(0.8, 1.4));
    return;
  }
  if (bot.cstate === 'fight') {
    bot.peekT = (bot.peekT ?? rand(1.4, 3)) - dt;
    if (d < 150 && hpTot > 70) return; // in their face: finish it
    const reloading = bot.reloadT > 0;
    const hurtNow = needHeal && bot.lastHitT < 1.2;
    const peekOver = bot.peekT <= 0 && d > 170 && vis;
    if (reloading || hurtNow || peekOver || (needHeal && !vis)) setCState(bot, 'hide', rand(0.9, 1.8));
    return;
  }
  if (bot.cstate === 'hide') {
    bot.hideFor = (bot.hideFor || 0) + dt;
    const busy = bot.reloadT > 0 || bot.healT > 0 || (needHeal && bot.hidden);
    if (busy && bot.hideFor < 7) { bot.cstateT = Math.max(bot.cstateT, 0.3); return; }
    if (bot.cstateT <= 0) {
      setCState(bot, 'fight', 0);
      bot.peekT = rand(1.3, 2.8) * (bot.skill?.aggro || 1);
    }
  }
}

function combatMove(bot, game, tgt, d, vis, dt) {
  const w = bot.weapon;
  const pref = PREF_RANGE[w?.def.id] || 300;
  const toT = angleTo(bot.x, bot.y, tgt.x, tgt.y);
  const from = bot.lastSeen || tgt;
  if (bot.cstate === 'flee') {
    if (vis && bot.wood >= WALL_COST && bot.buildCd <= 0 && d > 80 && d < 700) tryBuildCover(bot, game, tgt);
    bot.moveAngle = obstacleAvoid(bot, game, toT + Math.PI + 0.45 * bot.strafeDir);
    bot.moveScale = 1.15;
    return true;
  }
  if (bot.cstate === 'hide') {
    if (!bot.cover || game.time > bot.coverAt) {
      bot.cover = findCover(bot, game, from);
      bot.coverAt = game.time + 1.1;
    }
    bot.hidden = !vis;
    if (!vis) {
      // Out of sight: patch up and top off the mag.
      if (!bot.healT && wantHeal(bot)) useBestHeal(bot);

      else if (w && w.mag < w.def.mag && !bot.reloadT && (bot.ammo[w.def.ammo] || 0) > 0) bot.startReload(game);
    }
    if (bot.cover) {
      if (vis && dist(bot.x, bot.y, bot.cover.x, bot.cover.y) > 14) {
        moveTo(bot, game, bot.cover.x, bot.cover.y, dt, 1.12);
        return true;
      }
      return false;
    }
    if (vis) {
      // Nowhere to hide: throw up a wall, or back off at an angle.
      if (bot.wood >= WALL_COST && bot.buildCd <= 0 && d > 70 && tryBuildCover(bot, game, tgt)) return false;
      bot.moveAngle = obstacleAvoid(bot, game, toT + Math.PI + 0.7 * bot.strafeDir);
      bot.moveScale = 1.05;
      return true;
    }
    return false;
  }
  // Fighting: peek around the corner where they were last seen, otherwise
  // hold the gun's best range and strafe.
  if (!vis && bot.lastSeen) {
    moveTo(bot, game, bot.lastSeen.x, bot.lastSeen.y, dt, 0.9);
    return true;
  }
  if (d > pref * 1.18) { moveTo(bot, game, tgt.x, tgt.y, dt, 1); return true; }
  if (d < pref * 0.66) {
    bot.moveAngle = obstacleAvoid(bot, game, toT + Math.PI + 0.35 * bot.strafeDir);
    return true;
  }
  if (Math.random() < dt * 0.9) bot.strafeDir *= -1;
  bot.moveAngle = obstacleAvoid(bot, game, toT + (Math.PI / 2) * bot.strafeDir);
  bot.moveScale = 0.9;
  return true;
}

// Should this bot take the fight, or keep looting and stay out of it?
function wantsFight(bot, game, seen) {
  const e = seen.a;
  if (isGeared(bot, game)) return true;
  if (!bot.weapon) return false;
  if (seen.d < 330) return true;
  if (bot.lastAttacker && bot.lastHitT < 4) return true;
  if (e.target && e.target.team === bot.team) return true;
  if (bot.bossRush && e.npc) return true;
  for (const m of game.actors) {
    if (m === bot || m.team !== bot.team || !m.alive) continue;
    if (m.lastAttacker && m.lastHitT < 3 && dist(m.x, m.y, bot.x, bot.y) < 700) return true;
    if (m === game.player && m.target && m.target.alive) return true;
  }
  return false;
}

// Somewhere near the anchor worth a look: a tree, or just a random spot.
function curiousSpot(bot, game, anc) {
  if (Math.random() < 0.3) {
    const t = game.nearestTree(anc.x + rand(-200, 200), anc.y + rand(-200, 200), 280);
    if (t) {
      const a = angleTo(t.x, t.y, bot.x, bot.y);
      return { x: t.x + Math.cos(a) * (t.r + 30), y: t.y + Math.sin(a) * (t.r + 30) };
    }
  }
  const sp = Math.hypot(anc.vx || 0, anc.vy || 0);
  const head = sp > 50 ? Math.atan2(anc.vy, anc.vx) : rand(TAU);
  const a = head + rand(-1.6, 1.6);
  const r = rand(110, 300);
  return { x: anc.x + Math.cos(a) * r, y: anc.y + Math.sin(a) * r };
}

function anchorOf(bot, game) {
  const leader = teamLeader(bot, game);
  if (!leader) return null;
  const p = game.player;
  const playerUp = p && p !== bot && p.team === bot.team && p.alive && !p.downed;
  const anchor = (leader === bot && playerUp) ? p : leader;
  return anchor === bot ? null : anchor;
}

export function updateBot(bot, game, dt) {
  if (!bot.alive) return;
  bot.thinkT = (bot.thinkT || 0) - dt;

  if (bot.downed) {
    updateDowned(bot, game, dt);
    return;
  }
  if (bot.car) {
    updateRider(bot, game, dt);
    return;
  }

  const world = game.world;
  const skill = bot.skill || { acc: 1, react: 1, sense: 1, aggro: 1 };

  if (bot.state === 'bus') {
    // Allies wait for the player, then jump beside them.
    const ready = game.bus.t >= (bot.jumpAt || 6);
    if (ready && (!bot.isAlly || game.player.state !== 'bus')) game.dropFromBus(bot);
    return;
  }
  if (bot.state === 'fall') {
    const tx = bot.landX - bot.x, ty = bot.landY - bot.y;
    const d = Math.hypot(tx, ty);
    if (d > 60) {
      const sp = (bot.bossRush ? 270 : 118) * dt;
      bot.x += (tx / d) * sp;
      bot.y += (ty / d) * sp;
      bot.aim = Math.atan2(ty, tx);
      bot.angle = bot.aim;
    }
    return;
  }
  if (bot.state !== 'ground') return;

  bot.updateTimers(dt, game);
  bot.reviveT = bot.reviving ? bot.reviveT : 0;
  bot.giftCd = Math.max(0, (bot.giftCd || 0) - dt);
  bot.healShareCd = Math.max(0, (bot.healShareCd || 0) - dt);
  bot.buildCd = Math.max(0, (bot.buildCd || 0) - dt);

  // --- Revive a downed teammate (highest priority when safe).
  const downedMate = nearestDownedMate(bot, game);
  if (downedMate) {
    const threat = findVisibleEnemy(bot, game, 420);
    const mateD = dist(bot.x, bot.y, downedMate.x, downedMate.y);
    const underFire = threat && threat.d < 300;
    const s = game.storm;
    const stormy = dist(downedMate.x, downedMate.y, s.cx, s.cy) > s.radius - 40 && bot.hp < 60;
    const wantRevive = !stormy && (mateD < 70 ? !underFire : (!threat && bot.hp > 35));
    if (wantRevive) {
      bot.toolActive = false;
      const d = dist(bot.x, bot.y, downedMate.x, downedMate.y);
      if (d > 44) {
        moveTo(bot, game, downedMate.x, downedMate.y, dt, 1.18);
        const sp = (bot.speedNow || bot.speed) * 1.18;
        bot.vx = Math.cos(bot.moveAngle) * sp;
        bot.vy = Math.sin(bot.moveAngle) * sp;
        applyMove(bot, game, dt);
        separate(bot, game, dt);
      } else {
        bot.vx = 0; bot.vy = 0;
        aimAt(bot, game, angleTo(bot.x, bot.y, downedMate.x, downedMate.y), dt, 0.6);
        if (game.tryRevive(bot, dt, downedMate)) bot.revivesDone = (bot.revivesDone || 0) + 1;
        return;
      }
      if (threat && threat.d < 320) tryShoot(bot, game, threat, dt);
      else idleLook(bot, game, dt);
      return;
    }
  } else if (bot.reviving) {
    bot.reviving = null;
    bot.reviveT = 0;
  }

  if (maybeTakeCar(bot, game, dt)) return;

  // --- Perception.
  if (bot.thinkT <= 0) {
    bot.thinkT = rand(0.18, 0.34) / skill.sense;
    const sight = (game.time < 30 ? 430 : game.time < 65 ? 620 : 800) * skill.sense;
    const seen = findVisibleEnemy(bot, game, sight);
    bot.stormGoal = stormPlan(bot, game);
    if (seen && !wantsFight(bot, game, seen) && bot.target !== seen.a) {
      // Not kitted out yet: note them and keep looting unless they push us.
      bot.wary = seen.a;
    } else if (seen) {
      bot.target = seen.a;
      bot.targetSeen = 0;
      bot.lastSeen = { x: seen.a.x, y: seen.a.y };
      if (bot.reactT === undefined) bot.reactT = rand(0.4, 0.85) * skill.react;
      else bot.reactT = Math.min(bot.reactT, rand(0.3, 0.6) * skill.react);
      shareTarget(bot, game, seen.a);
    } else if (bot.target && (!bot.target.alive || bot.target.downed || dist(bot.x, bot.y, bot.target.x, bot.target.y) > 980)) {
      bot.target = null;
    } else if (bot.target) {
      bot.targetSeen = (bot.targetSeen || 0) + 0.28;
      if (bot.targetSeen > 2.6) { bot.target = null; bot.lastSeen = null; }
    }

    // Squad call-outs: help the leader or a mate with a fresh target.
    if (!bot.target) {
      const focus = squadFocus(bot, game);
      const helpOut = focus && (isGeared(bot, game) || (focus.target && focus.target.team === bot.team)
        || standingMates(bot, game).some((m) => m.lastAttacker && m.lastHitT < 3) || bot.team === game.player.team);
      if (helpOut && dist(bot.x, bot.y, focus.x, focus.y) < 1150 && los(game, bot, focus)) {
        bot.target = focus;
        bot.lastSeen = { x: focus.x, y: focus.y };
      }
    }

    if (!bot.target && (!bot.lastWeaponT || game.time - bot.lastWeaponT > 1.4)) {
      const unarmed = bot.weaponCount() === 0;
      const item = nearestWeaponItem(bot, game, weaponValue(bot), unarmed ? 1500 : 640);
      const anc = anchorOf(bot, game);
      const far = item && anc === game.player && !unarmed && dist(anc.x, anc.y, item.x, item.y) > 430;
      if (item && !far) { bot.lootGoal = item; bot.goalT = 0; }
    }
    if (!bot.target && !bot.healT && !bot.reviving) {
      // Allies save kits for a mate who is worse off.
      const hurtMate = bot.heals > 0 && standingMates(bot, game)
        .some((m) => m !== bot && m.heals === 0 && m.hp < 62 && dist(bot.x, bot.y, m.x, m.y) < 460);
      if (!hurtMate && wantHeal(bot)) useBestHeal(bot);
      const w = bot.weapon;
      if (!bot.healT && w && w.mag < w.def.mag * 0.7 && !bot.reloadT && (bot.ammo[w.def.ammo] || 0) > 0) bot.startReload(game);
    }
    if (!bot.target) bot.cstate = null;
  }
  if (bot.reactT > 0) bot.reactT -= dt;

  // Bots never chase a fight far from the squad.
  if (bot.target) {
    const lead = teamLeader(bot, game);
    let drop = false;
    if (lead && lead !== bot) {
      const away = dist(bot.x, bot.y, lead.x, lead.y);
      if (away > 620 && dist(lead.x, lead.y, bot.target.x, bot.target.y) > 460) drop = true;
    }
    // The player's squad fights near the player, whoever is leading it.
    const p = game.player;
    if (!drop && p && p !== bot && p.team === bot.team && p.alive && !p.downed) {
      const chase = dist(bot.target.x, bot.target.y, p.x, p.y);
      if (chase > 820 && dist(bot.x, bot.y, p.x, p.y) > 460) drop = true;
    }
    if (drop) {
      bot.target = null;
      bot.lastSeen = null;
      bot.targetSeen = 3;
      bot.goal = cohesionGoal(bot, game) || bot.goal;
      bot.goalT = 1.6;
    }
  }

  // Drop a wall for cover while patching up.
  if (bot.healT > 0 && bot.wood >= WALL_COST && bot.buildCd <= 0 && bot.lastSeen && bot.target) {
    aimAt(bot, game, angleTo(bot.x, bot.y, bot.lastSeen.x, bot.lastSeen.y), dt, 0.9);
    tryBuildCover(bot, game, bot.lastSeen);
  }

  // --- Squad support: hand off guns and heals, then regroup.
  const rotating = !!(bot.stormGoal && bot.stormGoal.urgent);
  if (!bot.target && !bot.reviving && !bot.healT && !rotating) {
    if (handleGift(bot, game, dt)) return;
    if (shareHeal(bot, game, dt)) return;
    // A thin loadout is worth a short detour before falling back in.
    bot.hungryT = (bot.hungryT || 0) - dt;
    if (bot.hungryT <= 0) {
      bot.hungryT = rand(0.5, 0.9);
      bot.hungry = bot.weaponCount() < 3 && !!nearestWeaponItem(bot, game, weaponValue(bot), 620);
    }
    const coh = cohesionGoal(bot, game);
    // A detour for loot is fine, but not when we're falling well behind.
    const regroup = coh && (coh.guard || !bot.hungry || (coh.catchup || 0) > 420) ? coh : null;
    if (regroup) {
      const d = dist(bot.x, bot.y, regroup.x, regroup.y);
      if (d > 18) {
        moveTo(bot, game, regroup.x, regroup.y, dt, 1);
        // Jog to catch up, then ease off as we arrive instead of snapping in.
        const gap = regroup.catchup || 0;
        const pace = gap > 650 ? 1.32 : gap > 380 ? 1.2 : 0.95;
        const ease = clamp(d / 130, 0.35, 1);
        const sp = (bot.speedNow || bot.speed) * pace * ease;
        bot.vx = Math.cos(bot.moveAngle) * sp;
        bot.vy = Math.sin(bot.moveAngle) * sp;
      } else { bot.vx = 0; bot.vy = 0; }
      applyMove(bot, game, dt);
      separate(bot, game, dt);
      guardAim(bot, game, dt);
      return;
    }
  }

  const tgt = bot.target;
  let moving = false;
  bot.moveScale = 1;

  if (tgt && tgt.alive) {
    if (bot.toolActive) bot.toolActive = false;
    const d = dist(bot.x, bot.y, tgt.x, tgt.y);
    const vis = los(game, bot, tgt);
    if (vis) { bot.lastSeen = { x: tgt.x, y: tgt.y }; bot.targetSeen = 0; }
    maybeSwitchWeapon(bot, game, d);
    combatState(bot, game, tgt, d, vis, dt);
    const ducking = bot.cstate === 'hide' || bot.cstate === 'flee';
    // Shoot when we can see them; cornered bots still shoot back.
    if (bot.reactT <= 0 && vis && (!ducking || d < 210 || bot.lastHitT < 0.4)) tryShoot(bot, game, { a: tgt, d }, dt);
    const look = vis ? tgt : (bot.lastSeen || tgt);
    aimAt(bot, game, angleTo(bot.x, bot.y, look.x, look.y) + sway(bot, game), dt, vis ? 1 : 0.7);
    const w = bot.weapon;
    if (w && w.mag <= 0 && !bot.reloadT && (bot.ammo[w.def.ammo] || 0) > 0) bot.startReload(game);
    moving = combatMove(bot, game, tgt, d, vis, dt);
  } else {
    if (bot.lingerT > 0) {
      bot.lingerT -= dt;
    } else {
      decideGoal(bot, game);
      if (bot.goal) {
        const d = dist(bot.x, bot.y, bot.goal.x, bot.goal.y);
        if (d > 26) { moveTo(bot, game, bot.goal.x, bot.goal.y, dt, bot.goal.sprint || 1); moving = true; }
        else {
          if (bot.goal.linger) bot.lingerT = bot.goal.linger;
          bot.goalT = 0;
          if (bot.goal.linger) bot.goal = null;
        }
      }
    }
  }

  // Chop trees for wood when the area is quiet.
  if (!tgt && !bot.toolActive) bot.toolActive = maybeChop(bot, game, dt);

  // Rotating ahead of the storm overrides everything but a close fight.
  const sg = bot.stormGoal;
  if (sg && sg.urgent) {
    const inFight = tgt && tgt.alive && dist(bot.x, bot.y, tgt.x, tgt.y) < 230 && los(game, bot, tgt);
    if (!inFight) {
      bot.toolActive = false;
      bot.lingerT = 0;
      moveTo(bot, game, sg.x, sg.y, dt, sg.sprint);
      moving = true;
    }
  }

  if (moving) {
    const sp = (bot.speedNow || bot.speed) * clamp(bot.moveScale || 1, 0.3, 1.35);
    bot.vx = Math.cos(bot.moveAngle) * sp;
    bot.vy = Math.sin(bot.moveAngle) * sp;
  } else {
    bot.vx *= 0.7; bot.vy *= 0.7;
  }
  if (!(tgt && tgt.alive) && !bot.toolActive) idleLook(bot, game, dt);

  applyMove(bot, game, dt);
  separate(bot, game, dt);

  // Bots with no leader still drift toward their own side.
  if (!tgt && !rotating && !teamLeader(bot, game)) keepNearOwnSquad(bot, game, dt);
}

// Squads use the roads too: they pile into a car for long runs and the
// storm, and shoot out of the windows while they ride.
function maybeTakeCar(bot, game, dt) {
  bot.carCd = Math.max(0, (bot.carCd || 0) - dt);
  if (bot.carCd > 0 || bot.healT > 0 || bot.reviving || bot.toolActive) return false;
  if (bot.state !== 'ground') return false;
  // The car scan is the expensive part, so only run it a few times a second.
  bot.carScanT = (bot.carScanT || 0) - dt;
  if (bot.carScanT > 0) return false;
  const scan = rand(0.3, 0.55);
  bot.carScanT = scan;

  // Now and then a squad picks a far landmark and drives there, which keeps
  // traffic on the roads and lets squads rotate together.
  if (bot.team !== game.player.team) {
    bot.tripT = (bot.tripT ?? rand(10, 26)) - scan;
    if (bot.tripT <= 0) {
      bot.tripT = rand(28, 62);
      if (!bot.target && !bot.downed) {
        const ride = game.nearestCar(bot.x, bot.y, 700);
        const poi = pick(game.world.pois);
        if (ride && dist(bot.x, bot.y, poi.x, poi.y) > 1800) {
          bot.goal = { x: poi.x + rand(240, -240), y: poi.y + rand(240, -240), drive: true };
          bot.goalT = 16;
          bot.lootGoal = null;
        }
      }
    }
  }

  // Ride along with any team mate who is already driving.
  for (const car of game.cars) {
    if (car.dead || car.badT > 0 || car.freeSeat() < 0) continue;
    if (!car.driver || car.driver.team !== bot.team || car.driver === bot) continue;
    if (car.occupantCount() >= car.seats.length) continue;
    if (dist(bot.x, bot.y, car.x, car.y) > 520) continue;
    if (game.enterCar(bot, car)) { bot.carCd = 3.5; bot.carAnchor = null; bot.carTick = 0; bot.carStuck = 0; return true; }
  }

  const goal = bot.goal;
  const wayOut = goal ? dist(bot.x, bot.y, goal.x, goal.y) : 0;
  const storm = game.storm;
  const stormRun = dist(bot.x, bot.y, storm.cx, storm.cy) > storm.radius - 260 || !!(bot.stormGoal && bot.stormGoal.urgent && dist(bot.x, bot.y, bot.stormGoal.x, bot.stormGoal.y) > 900);
  const followRun = !!goal && goal.drive;
  if (!(stormRun || wayOut > 700 || followRun)) return false;

  const car = game.nearestCar(bot.x, bot.y, 620);
  if (!car || car.badT > 0) return false;
  // Leaders and loners take the wheel, followers fill the free seats.
  if (game.enterCar(bot, car)) { bot.carCd = 4; bot.carAnchor = null; bot.carTick = 0; bot.carStuck = 0; return true; }
  return false;
}

function carGoalFor(bot, game) {
  const s = game.storm;
  if (dist(bot.x, bot.y, s.cx, s.cy) > s.radius - 340) return { x: s.cx, y: s.cy };
  if (bot.stormGoal && bot.stormGoal.urgent) return bot.stormGoal;
  if (bot.goal) return bot.goal;
  const lead = teamLeader(bot, game);
  if (lead && lead !== bot && lead.car !== bot.car) return { x: lead.x, y: lead.y };
  if (game.pings && game.pings.length) {
    const pg = game.pings[game.pings.length - 1];
    if (pg.kind === 'move') return pg;
  }
  const p = game.player;
  if (p && p.team === bot.team && p.alive && p !== bot) return { x: p.x, y: p.y };
  return null;
}

function updateRider(bot, game, dt) {
  const car = bot.car;
  if (!car || car.dead) { bot.car = null; bot.carCd = 2; return; }
  bot.updateTimers(dt, game);
  bot.reviving = null;
  bot.healT = 0;
  bot.thinkT = (bot.thinkT || 0) - dt;

  if (bot.thinkT <= 0) {
    bot.thinkT = rand(0.2, 0.4) / (bot.skill?.sense || 1);
    const sight = 840 * (bot.skill?.sense || 1);
    const seen = findVisibleEnemy(bot, game, sight);
    if (seen) {
      bot.target = seen.a;
      bot.targetSeen = 0;
      bot.lastSeen = { x: seen.a.x, y: seen.a.y };
      if (bot.reactT === undefined) bot.reactT = rand(0.25, 0.55);
      shareTarget(bot, game, seen.a);
    } else if (bot.target && (!bot.target.alive || bot.target.downed || dist(bot.x, bot.y, bot.target.x, bot.target.y) > 1200)) {
      bot.target = null;
    }
  }
  if (bot.reactT > 0) bot.reactT -= dt;

  // Everyone in the car can shoot out of it, driver included.
  const tgt = bot.target;
  if (tgt && tgt.alive && bot.weapon) {
    const d = dist(bot.x, bot.y, tgt.x, tgt.y);
    maybeSwitchWeapon(bot, game, d);
    if (los(game, bot, tgt) && bot.reactT <= 0) tryShoot(bot, game, { a: tgt, d }, dt);
    aimAt(bot, game, angleTo(bot.x, bot.y, tgt.x, tgt.y), dt, 0.9);
  }

  if (car.driver !== bot) {
    // No one at the wheel, so take it; if the driver is just parked, get out.
    if (!car.driver) {
      if (car.promoteDriver(bot)) return;
      game.exitCar(bot);
      bot.carCd = 4;
      return;
    }
    const still = Math.abs(car.speed) < 24;
    bot.rideT = still ? (bot.rideT || 0) + dt : 0;
    if (bot.rideT > 4) { game.exitCar(bot); bot.carCd = 6; }
    return;
  }

  const goal = carGoalFor(bot, game);
  if (!goal) { game.exitCar(bot); bot.carCd = 3; return; }
  const d = dist(car.x, car.y, goal.x, goal.y);
  if (d < 300 && Math.abs(car.speed) < 150) {
    game.exitCar(bot);
    bot.carCd = 4;
    bot.goalT = 0;
    return;
  }
  const want = angleTo(car.x, car.y, goal.x, goal.y);
  let diff = want - car.angle;
  while (diff > Math.PI) diff -= TAU;
  while (diff < -Math.PI) diff += TAU;
  const fast = Math.abs(car.speed) > 300;
  // Ease off when the nose points away from the goal, or they just circle.
  let throttle = 1;
  if (Math.abs(diff) > 0.45) throttle = Math.abs(diff) > 1.1 ? 0.32 : 0.72;
  if (fast && Math.abs(diff) > 1.9) throttle = -0.2;
  // Roll to a stop at the destination rather than orbiting it.
  if (d < 380 && Math.abs(car.speed) > 100) throttle = -1;
  let steer = clamp(diff * 1.8, -1, 1);

  // Stuck means "barely moved", not "slow", so bouncing off a wall counts.
  bot.carTick = (bot.carTick || 0) + dt;
  if (bot.carTick > 1) {
    const moved = bot.carAnchor ? dist(car.x, car.y, bot.carAnchor.x, bot.carAnchor.y) : 999;
    bot.carStuck = moved < 90 ? (bot.carStuck || 0) + bot.carTick : 0;
    bot.carAnchor = { x: car.x, y: car.y };
    bot.carTick = 0;
  }

  // Whiskers: probe several headings ahead of the car for land edges,
  // buildings, walls, rocks, trees, containers, lava and other cars.
  const speedAbs = Math.abs(car.speed);
  const look = 150 + speedAbs * 0.55;
  bot.whiskT = (bot.whiskT || 0) - dt;
  if (bot.whiskT <= 0 || !bot.whisk) {
    bot.whiskT = 0.09;
    bot.whisk = scanWhiskers(game, car, look, diff);
  }
  const ws = bot.whisk;
  const blocked = ws.front < look * 0.92;
  const carAhead = ws.frontCar;
  // Brake hard when something is closer than our stopping distance.
  const stopD = 60 + speedAbs * 0.42;
  const mustBrake = ws.front < stopD;

  bot.carAvoidT = Math.max(0, (bot.carAvoidT || 0) - dt);
  if (blocked && (bot.carAvoidT <= 0 || ws.front < stopD * 1.2)) {
    if (ws.bestH != null) { bot.carAvoidH = car.angle + ws.bestH; bot.carAvoidT = 0.7; }
    else bot.carAvoidT = 0.4;
  }

  let ad = 0;
  if (bot.carAvoidH != null) {
    ad = bot.carAvoidH - car.angle;
    while (ad > Math.PI) ad -= TAU;
    while (ad < -Math.PI) ad += TAU;
  }

  let thrOut = throttle, steerOut = steer, mode = 'cruise';
  // Slow down in proportion to how little room there is ahead.
  const room = clamp(ws.front / look, 0, 1);
  if (blocked) thrOut = Math.min(thrOut, 0.25 + room * 0.6);
  if ((bot.carStuck || 0) >= 1) {
    // Back out of whatever stopped us, then pick a new line.
    thrOut = -1; steerOut = -clamp((ws.bestH ?? diff) * 1.6, -1, 1); mode = 'reverse';
    bot.carAvoidH = null;
    bot.carAvoidT = 0;
  } else if (mustBrake) {
    thrOut = speedAbs > 90 ? -1 : (ws.bestH != null && Math.abs(ws.bestH) < 1.2 ? 0.35 : -0.6);
    steerOut = clamp((ws.bestH ?? (diff >= 0 ? 1 : -1)) * 2.2, -1, 1);
    mode = 'brake';
  } else if (bot.carAvoidT > 0 && bot.carAvoidH != null) {
    thrOut = Math.min(thrOut, 0.55 + room * 0.3); steerOut = clamp(ad * 2.6, -1, 1); mode = 'avoid';
  } else if (carAhead) {
    thrOut = Math.min(thrOut, 0.6);
    steerOut = clamp((ws.bestH ?? 0.5) * 2, -1, 1);
    mode = 'traffic';
  }
  car.drive(dt, game, thrOut, steerOut);
  car.dbg = { thr: thrOut, steer: steerOut, mode, blocked, front: Math.round(ws.front), stuck: bot.carStuck || 0, avoidT: bot.carAvoidT };

  if (bot.carStuck > 5) { car.badT = 10; game.exitCar(bot); bot.carCd = 6; }
  else if (car.hp < car.maxHp * 0.3 && Math.random() < dt * 0.9) { game.exitCar(bot); bot.carCd = 6; }
}

function updateDowned(bot, game, dt) {
  const mates = standingMates(bot, game);
  if (!mates.length) {
    if (bot.bleed > 0.6) bot.bleed = 0.6;
    bot.bleed -= dt;
    return;
  }
  let best = mates[0], bestD = Infinity;
  for (const m of mates) {
    const d = dist(bot.x, bot.y, m.x, m.y);
    if (d < bestD) { bestD = d; best = m; }
  }
  if (bestD > 90) {
    const a = angleTo(bot.x, bot.y, best.x, best.y);
    bot.vx = Math.cos(a) * 62;
    bot.vy = Math.sin(a) * 62;
    applyMove(bot, game, dt);
  } else {
    bot.vx = 0; bot.vy = 0;
  }
  bot.bleed -= dt;
  if (bot.bleed <= 0) game.eliminate(bot, bot.lastAttacker, 'bleed');
}

function shareTarget(bot, game, target) {
  for (const m of game.actors) {
    if (m.team === bot.team && m !== bot && m.alive) m.teamTarget = target;
  }
}

function squadFocus(bot, game) {
  const leader = game.player && game.player.team === bot.team ? game.player : null;
  if (leader && leader.target && leader.target.alive) return leader.target;
  if (bot.teamTarget && bot.teamTarget.alive) return bot.teamTarget;
  let best = null, bestT = -Infinity;
  for (const m of game.actors) {
    if (m === bot || m.team !== bot.team || !m.alive) continue;
    if (m.target && m.target.alive) {
      const t = m.lastSeen ? 1 : 0.5;
      if (t > bestT) { bestT = t; best = m.target; }
    }
  }
  return best;
}

// Where an escort should be heading, or null when it is close enough to do
// its own thing. Each bot keeps a loose personal spot near the anchor that
// drifts every few seconds, with a dead band so it doesn't snap into place.
function cohesionGoal(bot, game) {
  const leader = teamLeader(bot, game);
  if (!leader) return null;
  const p = game.player;
  const playerUp = p && p !== bot && p.team === bot.team && p.alive && !p.downed;
  // A bot leading the player's squad shadows the player instead of roaming.
  const anchor = (leader === bot && playerUp) ? p : leader;
  if (anchor === bot) return null;

  const inTrouble = (a) => !!a && (a.healT > 0 || a.reviving || a.hp < 45);
  let ward = anchor;
  if (playerUp && p !== anchor && inTrouble(p) && dist(bot.x, bot.y, p.x, p.y) < 620) ward = p;
  if (inTrouble(ward)) {
    const threat = findVisibleEnemy(ward, game, 620);
    if (threat || ward.reviving) {
      const a = threat ? angleTo(ward.x, ward.y, threat.a.x, threat.a.y) : (bot.guardA ?? (bot.guardA = rand(TAU)));
      const off = threat ? 62 : 90;
      const gx = ward.x + Math.cos(a) * off, gy = ward.y + Math.sin(a) * off;
      if (dist(bot.x, bot.y, gx, gy) > 40) return { x: gx, y: gy, guard: true, catchup: dist(bot.x, bot.y, ward.x, ward.y) };
      return null;
    }
  }

  // The anchor's travel heading, smoothed over a second or so. Aim is
  // ignored on purpose: flicking the mouse should not swing the squad.
  const sp = Math.hypot(anchor.vx || 0, anchor.vy || 0);
  const lastT = bot.headT ?? game.time;
  const k = 1 - Math.exp(-(game.time - lastT) * 1.2);
  bot.headT = game.time;
  if (sp > 40) {
    const h = Math.atan2(anchor.vy, anchor.vx);
    bot.anchorHead = bot.anchorHead === undefined ? h : wrapA(bot.anchorHead + wrapA(h - bot.anchorHead) * k);
  }
  if (!bot.follow || game.time > bot.follow.until) {
    const mine = bot.team === (p ? p.team : -1);
    bot.follow = {
      ang: rand(-1.9, 1.9),
      r: mine ? rand(110, 230) : rand(130, 260),
      slack: rand(90, 180),
      until: game.time + rand(4, 9),
    };
  }
  const f = bot.follow;
  const d = dist(bot.x, bot.y, anchor.x, anchor.y);
  const outer = Math.min(f.r + f.slack + (sp > 60 ? 0 : 60), 380);
  const head = bot.anchorHead ?? anchor.aim;
  const a = head + Math.PI + f.ang;
  const slot = { x: anchor.x + Math.cos(a) * f.r, y: anchor.y + Math.sin(a) * f.r, catchup: d };
  if (bot.following) {
    // Arrived, or the slot is somewhere we can't reach (inside a house):
    // close enough is close enough, and pick a new spot next time.
    const longChase = game.time - (bot.followSince || 0) > 5 && d < outer;
    if (d < f.r + 35 || dist(bot.x, bot.y, slot.x, slot.y) < 50 || longChase) {
      bot.following = false;
      if (longChase) f.until = 0;
    }
  } else if (d > outer) { bot.following = true; bot.followSince = game.time; }
  if (!bot.following) return null;
  return slot;
}

function guardAim(bot, game, dt) {
  const threat = findVisibleEnemy(bot, game, 620);
  if (threat && (threat.d < 360 || isGeared(bot, game) || threat.a.target?.team === bot.team)) {
    if (bot.reactT <= 0) tryShoot(bot, game, threat, dt);
    aimAt(bot, game, angleTo(bot.x, bot.y, threat.a.x, threat.a.y) + sway(bot, game), dt, 1);
  } else idleLook(bot, game, dt);
}

// Hand a spare gun to a teammate with an empty slot.
function handleGift(bot, game, dt) {
  if (!bot.gift) {
    if (bot.giftCd > 0) return false;
    if (bot.weapons.indexOf(null) >= 0) return false;
    if (bot.weaponCount() < 2) return false;
    const mate = mateNeedingWeapon(bot, game);
    if (!mate) return false;
    const spare = worstWeaponOf(bot);
    if (!spare) return false;
    bot.gift = { mate, weap: spare, t: 6 };
    bot.giftCd = 6;
  }
  const g = bot.gift;
  g.t -= dt;
  if (g.t <= 0 || !g.mate.alive || g.mate.downed || bot.weapons.indexOf(g.weap) < 0) {
    bot.gift = null;
    return false;
  }

  const gap = dist(bot.x, bot.y, g.mate.x, g.mate.y);
  if (gap > 52) {
    moveTo(bot, game, g.mate.x, g.mate.y, dt, 1.2);
    const sp = bot.speedNow || bot.speed;
    bot.vx = Math.cos(bot.moveAngle) * sp * 1.2;
    bot.vy = Math.sin(bot.moveAngle) * sp * 1.2;
    applyMove(bot, game, dt);
    separate(bot, game, dt);
    return true;
  }
  game.dropWeaponFrom(bot, g.weap, g.mate.x + rand(14, -14), g.mate.y + rand(14, -14), g.mate);
  bot.gift = null;
  bot.giftCd = 6;
  return true;
}

function worstWeaponOf(a) {
  let worst = null, val = Infinity;
  for (const w of a.weapons || []) {
    if (!w) continue;
    const v = weaponValueOf(w);
    if (v < val) { val = v; worst = w; }
  }
  return worst;
}

function shareHeal(bot, game, dt) {
  if (bot.heals < 1 || bot.healShareCd > 0) return false;
  let mate = null, bestD = 460;
  for (const m of standingMates(bot, game)) {
    if (m === bot) continue;
    if (m.heals > 0) continue;
    if (m.hp > 58 && bot.heals < 2) continue;
    if (m.hp > 58 && m.hp > bot.hp + 15) continue;
    const d = dist(bot.x, bot.y, m.x, m.y);
    if (d < bestD) { bestD = d; mate = m; }
  }
  if (!mate) return false;
  if (bestD > 46) {
    moveTo(bot, game, mate.x, mate.y, dt, 1.15);
    const sp = bot.speedNow || bot.speed;
    bot.vx = Math.cos(bot.moveAngle) * sp * 1.15;
    bot.vy = Math.sin(bot.moveAngle) * sp * 1.15;
    applyMove(bot, game, dt);
    separate(bot, game, dt);
    return true;
  }
  if (mate === game.player) {
    if (game.giveHeal(bot, mate, 1)) { bot.healShareCd = 7; return true; }
    return false;
  }
  game.dropHeal(bot, mate.x + rand(20, -20), mate.y + rand(20, -20), 1);
  bot.healShareCd = 7;
  return true;
}

function worstWeaponValue(a) {
  if (!a.weapons) return 0;
  let worst = Infinity;
  for (const w of a.weapons) worst = Math.min(worst, weaponValueOf(w));
  return worst === Infinity ? 0 : worst;
}

function bestWeaponValue(a) {
  let best = 0;
  for (const w of a.weapons || []) best = Math.max(best, weaponValueOf(w));
  return best;
}

function mateNeedingWeapon(bot, game) {
  let best = null, bestD = 460;
  for (const m of standingMates(bot, game)) {
    if (m === bot || m.downed || m.weapons.indexOf(null) < 0) continue;
    if (bestWeaponValue(m) >= 3.2) continue;
    const d = dist(bot.x, bot.y, m.x, m.y);
    if (d < bestD) { bestD = d; best = m; }
  }
  return best;
}

// Pick the gun that suits the current range, and hop to it mid-fight.
function maybeSwitchWeapon(bot, game, d) {
  if (bot.switchCd > 0) return;
  const cur = bot.weapon;
  let bestSlot = -1, bestScore = -Infinity;
  for (let i = 0; i < bot.weapons.length; i++) {
    const w = bot.weapons[i];
    if (!w) continue;
    const pref = PREF_RANGE[w.def.id] || 300;
    const fit = 1 / (1 + Math.abs(d - pref) / Math.max(110, pref));
    const ammo = (bot.ammo[w.def.ammo] || 0) + w.mag * 2;
    let score = fit * 5 + RARITIES[w.rarity].mult * 0.7 + (LOOT_VALUE[w.def.id] || 1) * 0.12;
    if (ammo <= 0) score -= 5;
    if (w === cur) score += 0.35;
    if (score > bestScore) { bestScore = score; bestSlot = i; }
  }
  if (bestSlot < 0) return;
  const curScore = cur ? (() => {
    const pref = PREF_RANGE[cur.def.id] || 300;
    const fit = 1 / (1 + Math.abs(d - pref) / Math.max(110, pref));
    const ammo = (bot.ammo[cur.def.ammo] || 0) + cur.mag * 2;
    return fit * 5 + RARITIES[cur.rarity].mult * 0.7 + (LOOT_VALUE[cur.def.id] || 1) * 0.12 + 0.35 - (ammo <= 0 ? 5 : 0);
  })() : -Infinity;
  if (bestSlot !== bot.slot && bestScore > curScore + 0.45) {
    bot.slot = bestSlot;
    bot.toolActive = false;
    bot.reloadT = 0;
    bot.switchCd = 1.1;
  }
}

function maybeChop(bot, game, dt) {
  if (bot.wood >= WALL_COST * (isGeared(bot, game) ? 4 : 3)) return false;
  if (bot.stormGoal) return false;
  if (bot.chopTree && bot.chopTree.dead) bot.chopTree = null;
  if (!bot.chopTree) {
    bot.chopTree = game.nearestTree(bot.x, bot.y, 420);
    if (!bot.chopTree) return false;
  }
  const t = bot.chopTree;
  const d = dist(bot.x, bot.y, t.x, t.y);
  if (d > t.r + 34) {
    moveTo(bot, game, t.x, t.y, dt, 1);
    const sp = (bot.speedNow || bot.speed) * 0.9;
    bot.vx = Math.cos(bot.moveAngle) * sp;
    bot.vy = Math.sin(bot.moveAngle) * sp;
    applyMove(bot, game, dt);
    separate(bot, game, dt);
    return false;
  }
  bot.vx *= 0.5; bot.vy *= 0.5;
  const err = aimAt(bot, game, angleTo(bot.x, bot.y, t.x, t.y), dt, 0.7);
  if (bot.swingT <= 0 && err < 0.4) game.swingTool(bot);
  return true;
}

function keepNearOwnSquad(bot, game, dt) {
  if (bot.team === 0) return;
  let cx = 0, cy = 0, n = 0;
  for (const m of game.actors) {
    if (m === bot || m.team !== bot.team || !m.alive) continue;
    cx += m.x; cy += m.y; n++;
  }
  if (!n) return;
  cx /= n; cy /= n;
  const d = dist(bot.x, bot.y, cx, cy);
  if (d < 460) return;
  moveTo(bot, game, cx, cy, dt, 1);
  const sp = bot.speedNow || bot.speed;
  bot.vx = lerpTo(bot.vx, Math.cos(bot.moveAngle) * sp, dt * 3);
  bot.vy = lerpTo(bot.vy, Math.sin(bot.moveAngle) * sp, dt * 3);
  applyMove(bot, game, dt);
  separate(bot, game, dt);
}

function lerpTo(v, target, k) { return v + (target - v) * clamp(k, 0, 1); }

function wantHeal(bot) {
  if (bot.heals <= 0) return false;
  if (bot.hp < 88) return true;
  return bot.shield < 70 && bot.hp > 55;
}

function findVisibleEnemy(bot, game, range) {
  let best = null, bestD = range * range;
  for (const a of game.actors) {
    if (a === bot || !a.alive || a.team === bot.team || a.downed || a.state !== 'ground') continue;
    const d2 = (a.x - bot.x) ** 2 + (a.y - bot.y) ** 2;
    if (d2 > bestD) continue;
    if (!los(game, bot, a)) continue;
    bestD = d2;
    best = a;
  }
  return best ? { a: best, d: Math.sqrt(bestD) } : null;
}

function tryShoot(bot, game, threat, dt) {
  const tgt = threat.a;
  if (bot.toolActive) bot.toolActive = false;
  const w = bot.weapon;
  if (!w) return;
  if (bot.burstGun !== w) { bot.burstGun = w; bot.burstLeft = 0; bot.burstShots = 0; }
  if (bot.reloadT > 0 || bot.healT > 0) { bot.burstLeft = 0; bot.burstShots = 0; return; }
  if (w.mag <= 0) {
    if (bot.burstShots && AUTO_BURST[w.def.id]) logBurst(game, w.def.id, bot.burstShots);
    bot.burstLeft = 0;
    bot.burstShots = 0;
    if ((bot.ammo[w.def.ammo] || 0) > 0) bot.startReload(game);
    else {
      const alt = bot.weapons.map((x, i) => (x && x !== w && x.mag > 0 ? i : -1)).filter((i) => i >= 0);
      if (alt.length) { bot.slot = alt[0]; bot.switchCd = 0.8; }
    }
    return;
  }
  const pref = PREF_RANGE[w.def.id] || 300;
  if (threat.d > pref * 1.9) return;
  if (bot.firePause > 0) { bot.firePause -= dt; return; }

  const lead = threat.d / (w.def.speed || 900);
  const px = tgt.x + (tgt.vx || 0) * lead * 0.85;
  const py = tgt.y + (tgt.vy || 0) * lead * 0.85;
  const want = angleTo(bot.x, bot.y, px, py) + sway(bot, game);
  const err = aimAt(bot, game, want, dt, 1.1);
  // Only pull the trigger once the crosshair has actually settled on them;
  // a burst already running keeps going through small drift.
  const tol = Math.atan2((tgt.r || 14) * 1.8, Math.max(40, threat.d)) + 0.07;
  if (err > (bot.burstLeft > 0 ? tol * 2.2 : tol)) return;
  const a = bot.aim;

  const early = game.time < 26;
  const auto = AUTO_BURST[w.def.id];
  // Holding the trigger blooms the spread, so long bursts stay fair.
  const bloom = auto ? clamp(1 - (bot.burstShots || 0) * 0.018, 0.55, 1) : 1;
  const acc = (early ? 0.55 : 0.82) * (bot.skill?.acc || 1) * (bot.hp < 40 ? 0.8 : 1)
    * clamp(1.15 - threat.d / 1200, 0.55, 1.1) * bloom;
  if (bot.fire(game, a, acc)) {
    if (auto) {
      if (!(bot.burstLeft > 0)) { bot.burstLeft = randInt(auto[0], auto[1]); bot.burstShots = 0; }
      bot.burstLeft--;
      bot.burstShots = (bot.burstShots || 0) + 1;
      if (bot.burstLeft > 0 && w.mag > 0) {
        bot.firePause = 0;
      } else {
        logBurst(game, w.def.id, bot.burstShots);
        bot.burstLeft = 0;
        bot.burstShots = 0;
        bot.firePause = rand(0.4, 0.9) * (1.1 - (bot.skill?.aggro || 1) * 0.12);
      }
      return;
    }
    const sniper = w.def.id === 'sniper' || w.def.id === 'dmr' || w.def.id === 'hsniper';
    bot.firePause = w.def.burst
      ? rand(0.5, 0.9)
      : sniper ? rand(1.7, 3.0)
        : rand(0.85, 1.8);
    bot.firePause *= 1.1 - (bot.skill?.aggro || 1) * 0.12;
    if (Math.random() < 0.45) bot.firePause += rand(0.5, 1.2);
  }
}

// Small rolling record of finished bot bursts, read by the debug hooks.
function logBurst(game, id, n) {
  if (!n) return;
  const stats = game.burstStats || (game.burstStats = {});
  const s = stats[id] || (stats[id] = { bursts: 0, shots: 0, max: 0 });
  s.bursts++; s.shots += n; if (n > s.max) s.max = n;
}

function nearestEnemyAny(bot, game, range) {
  let best = null, bestD = range * range;
  for (const a of game.actors) {
    if (a === bot || !a.alive || a.team === bot.team || a.downed || a.state !== 'ground' || a.npc) continue;
    const d2 = (a.x - bot.x) ** 2 + (a.y - bot.y) ** 2;
    if (d2 < bestD) { bestD = d2; best = a; }
  }
  return best;
}

function decideGoal(bot, game) {
  decideGoalRaw(bot, game);
  leashToPlayer(bot, game);
  // Never plan a walk that ends in the storm.
  const sg = bot.stormGoal;
  if (sg && bot.goal && !bot.goal.storm && !zoneOk(game, bot.goal.x, bot.goal.y, 80)) {
    bot.goal = sg;
    bot.lootGoal = null;
    bot.goalT = 2;
  }
}

// A bot in charge of the player's squad still plans around the player, so it
// cannot wander off and drag the whole squad away from them.
function leashToPlayer(bot, game) {
  const p = game.player;
  if (!p || !bot.goal || p === bot || p.team !== bot.team || !p.alive || p.downed) return;
  if (teamLeader(bot, game) !== bot) return;
  const dx = bot.goal.x - p.x, dy = bot.goal.y - p.y;
  const d = Math.hypot(dx, dy);
  if (d < 560) return;
  const here = dist(bot.x, bot.y, p.x, p.y);
  if (here > 430) {
    // Too far out: fall back to the player first instead of loitering at the edge.
    const back = cohesionGoal(bot, game);
    if (back) {
      bot.goal = { x: back.x, y: back.y };
      bot.lootGoal = null;
      bot.chopTree = null;
      return;
    }
  }
  bot.goal = {
    x: clamp(p.x + (dx / d) * 560, 200, game.world.size - 200),
    y: clamp(p.y + (dy / d) * 560, 200, game.world.size - 200),
  };
  bot.lootGoal = null;
  bot.chopTree = null;
}

function decideGoalRaw(bot, game) {
  bot.goalT = (bot.goalT || 0) - 0.18;
  if (bot.goal && bot.goalT > 0) return;

  const leader = teamLeader(bot, game);

  // Anyone stranded far from the squad walks back before anything else.
  if (leader && leader !== bot && dist(bot.x, bot.y, leader.x, leader.y) > 820) {
    const back = cohesionGoal(bot, game);
    if (back) {
      bot.goal = back;
      bot.goalT = rand(1.6, 2.6);
      return;
    }
  }

  // A squad ping outranks looting: walk to the mark and look around it.
  const ping = game.pings && game.pings.find((q) => q.kind === 'move' && q.t < 6);
  if (ping && bot.team === game.player.team && bot.weaponCount() > 0) {
    const d = dist(bot.x, bot.y, ping.x, ping.y);
    if (d > 110) {
      bot.goal = { x: ping.x + rand(70, -70), y: ping.y + rand(70, -70) };
      bot.goalT = rand(1.6, 2.6);
      return;
    }
  }

  if (bot.lootGoal && !bot.lootGoal.taken) {
    const d = dist(bot.x, bot.y, bot.lootGoal.x, bot.lootGoal.y);
    if (d < 34) { bot.lootGoal = null; bot.lastWeaponT = game.time; }
    else { bot.goal = bot.lootGoal; bot.goalT = 2.5; return; }
  }

  const unarmed = bot.weaponCount() === 0;
  const geared = isGeared(bot, game);
  const f = game.world.fortress;
  const bossUp = bossAlive(game);

  // Squads that see the fortress nearby with a decent kit may join the rush.
  if (!bot.bossRush && !bot.bossChecked && f && bossUp && geared && bot.team !== game.player.team
    && dist(bot.x, bot.y, f.x, f.y) < 2600) {
    const join = Math.random() < 0.45;
    for (const m of game.actors) if (m.team === bot.team) { m.bossChecked = true; if (join) m.bossRush = true; }
  }

  // Boss rush: grab a gun, then head straight for Lava.
  if (bot.bossRush && bossUp && !unarmed && bot.hp + bot.shield >= 70) {
    const quick = nearestWeaponItem(bot, game, weaponValue(bot), bot.weaponCount() < 2 ? 420 : 240);
    if (quick) { bot.lootGoal = quick; bot.goal = quick; bot.goalT = 2; return; }
    const b = bossNearest(bot, game) || game.boss;
    bot.goal = { x: b.x + rand(170, -170), y: b.y + rand(170, -170), sprint: 1.08 };
    bot.goalT = rand(2, 3.5);
    return;
  }
  if (bot.bossRush && !bossUp) bot.bossRush = false;

  // After Lava falls, his mythic guns are worth a sprint.
  if (!unarmed && !bossUp && game.boss) {
    const myth = mythicItemNear(bot, game, geared ? 2600 : 1400);
    if (myth) { bot.lootGoal = myth; bot.goal = myth; bot.goalT = 3; return; }
  }

  let item = nearestWeaponItem(bot, game, weaponValue(bot), unarmed ? 1500 : geared ? 640 : 900);
  const ancL = anchorOf(bot, game);
  // Your squad mates browse closer to you than a bot squad does to its leader.
  const leash = ancL && ancL === game.player ? 430 : 620;
  if (item && ancL && dist(ancL.x, ancL.y, item.x, item.y) > leash) item = null;
  if (item) {
    bot.lootGoal = item;
    bot.goal = item;
    bot.goalT = 2.5;
    return;
  }

  // Supply drops (gold guns) beat chests and wood, and geared bots will
  // walk a long way and even wait under one that is still falling.
  const drop = nearestSupplyForBot(bot, game, geared);
  if (drop && (!leader || leader === bot || dist(leader.x, leader.y, drop.x, drop.y) < 1400)) {
    bot.goal = { x: drop.x + rand(40, -40), y: drop.y + rand(40, -40), sprint: geared ? 1.1 : 1 };
    bot.goalT = drop.alt > 0 ? 2 : 4;
    return;
  }

  const chest = nearestChestForBot(bot, game);
  if (chest && bot.weaponCount() < 4 && (!ancL || dist(ancL.x, ancL.y, chest.x, chest.y) < leash - 60)) {
    bot.goal = chest;
    bot.goalT = 3;
    return;
  }

  // Stock up on wood for walls when nothing else is pressing.
  if (bot.wood < WALL_COST * 3) {
    const tree = bot.chopTree && !bot.chopTree.dead ? bot.chopTree : game.nearestTree(bot.x, bot.y, geared ? 300 : 420);
    if (tree && zoneOk(game, tree.x, tree.y) && (!ancL || dist(ancL.x, ancL.y, tree.x, tree.y) < leash - 60)) {
      bot.chopTree = tree;
      bot.goal = tree;
      bot.goalT = rand(3, 5);
      return;
    }
  }

  // Still under-geared: sweep the nearest landmark for more loot.
  if (!geared && (!leader || leader === bot) && bot.team !== game.player.team) {
    const poi = nearestLootPoi(bot, game);
    if (poi) {
      bot.goal = { x: poi.x + rand(poi.r * 0.5, -poi.r * 0.5), y: poi.y + rand(poi.r * 0.5, -poi.r * 0.5) };
      bot.goalT = rand(5, 9);
      return;
    }
  }

  // Allies regroup with the squad instead of roaming alone.
  if (bot.weaponCount() > 0) {
    const regroup = cohesionGoal(bot, game);
    if (regroup) {
      bot.goal = regroup;
      bot.goalT = rand(1.6, 2.6);
      return;
    }
  }

  // Hunt the closest enemy once kitted out. In a small final circle bots
  // sweep the whole zone so matches cannot stall.
  const shrinking = game.storm.radius < 700;
  const aggro = bot.skill?.aggro || 1;
  if ((geared || shrinking) && bot.weapon) {
    const prey = nearestEnemyAny(bot, game, shrinking ? 3200 : 1100 * aggro);
    if (prey && zoneOk(game, prey.x, prey.y, 0)) {
      bot.goal = { x: prey.x + rand(90, -90), y: prey.y + rand(90, -90) };
      bot.goalT = rand(2.4, 4.5);
      return;
    }
  }

  const s = game.storm;
  const anc = anchorOf(bot, game);
  if (anc) {
    // Poke around near the squad at a walk, then stop and look around.
    const spot = curiousSpot(bot, game, anc);
    bot.goal = {
      x: clamp(spot.x, 200, game.world.size - 200),
      y: clamp(spot.y, 200, game.world.size - 200),
      sprint: rand(0.55, 0.78),
      linger: Math.random() < 0.6 ? rand(0.6, 2.4) : 0,
    };
    bot.goalT = rand(3, 6);
    return;
  }
  const z = zoneOf(game);
  const a = rand(TAU);
  const r = rand(z.R * 0.55, 40);
  bot.goal = {
    x: clamp(z.cx + Math.cos(a) * r, 200, game.world.size - 200),
    y: clamp(z.cy + Math.sin(a) * r, 200, game.world.size - 200),
  };
  bot.goalT = rand(6, 11);
}

function mythicItemNear(bot, game, radius) {
  let best = null, bestD = radius;
  for (const it of game.items) {
    if (it.taken || it.kind !== 'weapon' || !it.weap || it.weap.rarity < 4) continue;
    if (weaponValueOf(it.weap) <= worstWeaponValue(bot) && bot.weapons.indexOf(null) < 0) continue;
    const d = dist(bot.x, bot.y, it.x, it.y);
    if (d < bestD) { bestD = d; best = it; }
  }
  return best;
}

function nearestLootPoi(bot, game) {
  if (bot.poiT !== undefined && game.time < bot.poiT) return bot.poi;
  bot.poiT = game.time + rand(14, 24);
  let best = null, bestS = Infinity;
  for (const q of game.world.pois) {
    if (!zoneOk(game, q.x, q.y, 200)) continue;
    if (bot.poi === q) continue; // done with that one, try the next
    const d = dist(bot.x, bot.y, q.x, q.y);
    if (d > 2600) continue;
    const s = d + rand(0, 500);
    if (s < bestS) { bestS = s; best = q; }
  }
  bot.poi = best ? { x: best.x, y: best.y, r: Math.min(600, best.r || 400) } : null;
  return bot.poi;
}

function nearestSupplyForBot(bot, game, geared = false) {
  let best = null, bestD = geared ? 4200 : 2400;
  for (const c of game.chests) {
    if (!c.supply || c.opened) continue;
    if (c.alt > 0 && (!geared || dist(bot.x, bot.y, c.x, c.y) > 2600)) continue;
    if (!zoneOk(game, c.x, c.y, 120)) continue;
    const d = dist(bot.x, bot.y, c.x, c.y);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function nearestChestForBot(bot, game) {
  let best = null, bestD = 700;
  for (const c of game.chests) {
    if (c.opened || c.alt > 0) continue;
    if (!zoneOk(game, c.x, c.y)) continue;
    const d = dist(bot.x, bot.y, c.x, c.y);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function nearestWeaponItem(bot, game, curValue, radius = 640) {
  let best = null, bestScore = -Infinity;
  const want = bot.hp < 88 || bot.shield < 70 || bot.heals < 3;
  for (const it of game.items) {
    if (it.taken) continue;
    const d = dist(bot.x, bot.y, it.x, it.y);
    if (d > radius) continue;
    if (!zoneOk(game, it.x, it.y)) continue;
    let score = -d * 0.012;
    if (it.kind === 'weapon') {
      const v = weaponValueOf(it.weap);
      if (v <= curValue && bot.weapon) continue;
      score += v * 2.2;
    } else if (it.kind === 'heal') {
      if (!want) continue;
      score += 2.4;
    } else if (it.kind === 'consumable') {
      const cap = it.type === 'big' ? 2 : it.type === 'small' ? 4 : 8;
      const have = bot[it.type === 'bandage' ? 'bandages' : it.type === 'small' ? 'smallPots' : 'bigPots'] || 0;
      if (have >= cap) continue;
      if (!want) continue;
      score += it.type === 'bandage' ? 1.9 : 2.1;
    } else if (it.kind === 'ammo') {
      if (bot.weapon && it.ammo !== bot.weapon.def.ammo && !bot.weapons.some((w) => w && w.def.ammo === it.ammo)) continue;
      score += 0.9;
    }
    if (score > bestScore) { bestScore = score; best = it; }
  }
  return best;
}

function moveTo(bot, game, tx, ty, dt, speedScale = 1) {
  const wp = routeWaypoint(bot, game, tx, ty);
  const gx = wp ? wp.x : tx, gy = wp ? wp.y : ty;
  const want = angleTo(bot.x, bot.y, gx, gy);
  bot.moveAngle = obstacleAvoid(bot, game, want);
  bot.moveScale = speedScale;
}

// Probe a fan of headings, trying the side we last slid along first so bots
// follow a wall instead of flip-flopping against it.
const AVOID_STEPS = [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35, 1.85, -1.85, 2.4, -2.4];
function obstacleAvoid(bot, game, want) {
  const side = bot.avoidSide || 1;
  for (const st of AVOID_STEPS) {
    const a = want + st * side;
    const c = Math.cos(a), sn = Math.sin(a);
    if (bumping(bot, game, bot.x + c * 26, bot.y + sn * 26)) continue;
    if (bumping(bot, game, bot.x + c * 54, bot.y + sn * 54)) continue;
    return a;
  }
  bot.avoidSide = -side;
  return want + Math.PI * 0.5 * side;
}

function bumping(bot, game, x, y) {
  const w = game.world;
  if (w.blocksShot(bot.x, bot.y, x, y)) return true;
  // Walk around lava pools unless already standing in one.
  return !!(w.lavaPools && w.lavaPools.length && w.inLava(x, y) && !w.inLava(bot.x, bot.y));
}

function applyMove(bot, game, dt) {
  // Stuck check: trying to walk but barely moving means we are pinned on
  // something, so break away at an angle for a moment.
  const wantSp = Math.hypot(bot.vx, bot.vy);
  const st = bot.stk || (bot.stk = { t: 0, x: bot.x, y: bot.y, n: 0, want: 0 });
  st.t += dt;
  st.want = Math.max(st.want, wantSp);
  if (st.t > 0.6) {
    const moved = dist(bot.x, bot.y, st.x, st.y);
    // Barely moving, or sliding along a wall at a fraction of our pace.
    if (st.want > 70 && (moved < 14 || moved < st.want * st.t * 0.22)) {
      st.n++;
      if (st.n >= 2) {
        st.n = 0;
        const base = Math.atan2(bot.vy, bot.vx);
        bot.escapeA = obstacleAvoid(bot, game, base + (Math.random() < 0.5 ? 1 : -1) * rand(1.4, 2.4));
        bot.escapeT = rand(0.5, 1);
        bot.avoidSide = -(bot.avoidSide || 1);
        bot.routeAt = 0;
      }
    } else st.n = 0;
    st.t = 0; st.x = bot.x; st.y = bot.y; st.want = 0;
  }
  if (bot.escapeT > 0) {
    bot.escapeT -= dt;
    const sp = Math.max(wantSp, 150);
    bot.vx = Math.cos(bot.escapeA) * sp;
    bot.vy = Math.sin(bot.escapeA) * sp;
  }
  // Ease the real velocity toward the wanted one: no instant turns or stops.
  const k = 1 - Math.exp(-dt * (bot.npc ? 9 : 7.5));
  bot.mvx = (bot.mvx ?? bot.vx) + (bot.vx - (bot.mvx ?? bot.vx)) * k;
  bot.mvy = (bot.mvy ?? bot.vy) + (bot.vy - (bot.mvy ?? bot.vy)) * k;
  bot.vx = bot.mvx;
  bot.vy = bot.mvy;
  bot.x += bot.vx * dt;
  bot.y += bot.vy * dt;
  game.world.collide(bot, bot.r);
  if (game.collideCars) game.collideCars(bot, bot.r);
  if (bot.x <= 18 || bot.y <= 18 || bot.x >= game.world.size - 18 || bot.y >= game.world.size - 18) {
    bot.stuck = (bot.stuck || 0) + dt;
  }
}

function separate(bot, game, dt) {
  for (const o of game.actors) {
    if (o === bot || !o.alive) continue;
    const dx = bot.x - o.x, dy = bot.y - o.y;
    const d2 = dx * dx + dy * dy;
    const min = bot.r + o.r;
    if (d2 < min * min && d2 > 0.01) {
      const d = Math.sqrt(d2);
      const push = (min - d) * 0.5;
      bot.x += (dx / d) * push;
      bot.y += (dy / d) * push;
    }
  }
}

// ---------------------------------------------------------------- driving
const WHISKERS = [0, 0.3, -0.3, 0.62, -0.62, 0.95, -0.95, 1.35, -1.35];
const _wq = [];

function carObstacleAt(game, car, x, y) {
  const w = game.world;
  const pad = car.radius * 0.7;
  if (!w.isLand(x, y, 30)) return 1;
  if (w.inAnyLake(x, y)) return 1;
  if (w.inLava && w.inLava(x, y)) return 1;
  if (w.buildingAt(x, y)) return 1;
  for (const o of w.nearby('walls', x - pad, y - pad, x + pad, y + pad, _wq)) {
    if (o.b) continue;
    if (x > o.x - pad && x < o.x + o.w + pad && y > o.y - pad && y < o.y + o.h + pad) return 1;
  }
  for (const o of w.nearby('crates', x - pad - 50, y - pad - 50, x + pad + 50, y + pad + 50, _wq)) {
    if (dist(x, y, o.x, o.y) < pad + 44) return 1;
  }
  if (w.builds && w.builds.length && w.pointInBuild(x, y, pad)) return 1;
  for (const o of w.nearby('rocks', x - pad - 40, y - pad - 40, x + pad + 40, y + pad + 40, _wq)) {
    if (dist(x, y, o.x, o.y) < o.r * 0.8 + pad) return 1;
  }
  for (const o of w.nearby('trees', x - pad - 40, y - pad - 40, x + pad + 40, y + pad + 40, _wq)) {
    if (!o.dead && dist(x, y, o.x, o.y) < o.r * 0.55 + pad) return 1;
  }
  for (const o of game.cars) {
    if (o === car || o.dead) continue;
    const dx = x - o.x, dy = y - o.y;
    const r = o.radius + pad;
    if (dx * dx + dy * dy < r * r) return 2;
  }
  return 0;
}

// Returns clear distance straight ahead and the best detour heading
// (relative to the car), preferring headings close to the goal.
function scanWhiskers(game, car, look, goalDiff) {
  const step = 34;
  let front = look, frontCar = false, bestH = null, bestScore = -Infinity, frontClear = true;
  for (const h of WHISKERS) {
    const ang = car.angle + h;
    const reach = h === 0 ? look : look * (1 - Math.abs(h) * 0.22);
    let clear = reach;
    for (let d = step; d <= reach; d += step) {
      const hit = carObstacleAt(game, car, car.x + Math.cos(ang) * d, car.y + Math.sin(ang) * d);
      if (hit) {
        clear = d - step;
        if (h === 0 && hit === 2) frontCar = true;
        break;
      }
    }
    if (h === 0) { front = clear; frontClear = clear >= reach; }
    let gd = goalDiff - h;
    while (gd > Math.PI) gd -= TAU;
    while (gd < -Math.PI) gd += TAU;
    const score = (clear / reach) * 3 - Math.abs(gd) * 0.9 - Math.abs(h) * 0.25;
    if (score > bestScore) { bestScore = score; bestH = h; }
  }
  if (frontClear && bestH === 0) bestH = 0;
  return { front, frontCar, bestH };
}

// ---------------------------------------------------------------- fortress NPCs
// Lava and his guards hold their posts, fight anyone who comes close and
// walk back once the threat is gone. They never leave the fortress area.
export function updateNpc(bot, game, dt) {
  if (!bot.alive) return;
  bot.updateTimers(dt, game);
  if (!bot.alive) return;
  // Agency leaders top themselves up: shield pots first, then health.
  if (bot.boss && bot.healT <= 0 && (!bot.target || !bot.target.alive || dist(bot.x, bot.y, bot.target.x, bot.target.y) > 700)) {
    if (bot.shield < bot.maxShield * 0.5 && (bot.bigPots > 0 || bot.smallPots > 0)) {
      bot.startHeal(bot.bigPots > 0 ? 'big' : 'small');
    } else if (bot.hp < bot.maxHp * 0.6 && bot.heals > 0) {
      bot.startHeal('medkit');
    }
  }
  bot.thinkT = (bot.thinkT || 0) - dt;
  const post = bot.post || { x: bot.x, y: bot.y };
  const leash = bot.leash || 700;
  if (bot.thinkT <= 0) {
    bot.thinkT = rand(0.18, 0.32);
    const sight = bot.boss ? 980 : 780;
    const seen = findVisibleEnemy(bot, game, sight);
    if (seen && dist(seen.a.x, seen.a.y, post.x, post.y) < leash + 450) {
      if (bot.target !== seen.a) bot.reactT = rand(0.35, 0.7) * (bot.boss ? 0.7 : 1);
      bot.target = seen.a;
      bot.lastSeen = { x: seen.a.x, y: seen.a.y };
      bot.targetSeen = 0;
      bot.alerted = 6;
    } else if (bot.target) {
      const t = bot.target;
      if (!t.alive || t.downed || t.state !== 'ground' || dist(t.x, t.y, post.x, post.y) > leash + 650) bot.target = null;
      else {
        bot.targetSeen = (bot.targetSeen || 0) + 0.25;
        if (bot.targetSeen > 4) bot.target = null;
      }
    }
    // Whoever shot us becomes the target, and guards call for help.
    const att = bot.lastAttacker;
    if (!bot.target && att && att.alive && !att.downed && att.team !== bot.team && bot.lastHitT < 2.5
      && dist(att.x, att.y, post.x, post.y) < leash + 700) {
      bot.target = att;
      bot.lastSeen = { x: att.x, y: att.y };
      bot.reactT = Math.min(bot.reactT || 0.4, 0.4);
    }
    if (!bot.target && game.npcs) {
      for (const o of game.npcs) {
        if (o === bot || !o.alive || !o.target || !o.target.alive || o.target.downed) continue;
        if (dist(o.x, o.y, bot.x, bot.y) > 950) continue;
        if (dist(o.target.x, o.target.y, post.x, post.y) > leash + 450) continue;
        bot.target = o.target;
        bot.lastSeen = { x: o.target.x, y: o.target.y };
        bot.reactT = rand(0.4, 0.8);
        break;
      }
    }
  }
  if (bot.reactT > 0) bot.reactT -= dt;

  let moving = false;
  const tgt = bot.target;
  const fromPost = dist(bot.x, bot.y, post.x, post.y);
  if (tgt && tgt.alive && !tgt.downed) {
    const d = dist(bot.x, bot.y, tgt.x, tgt.y);
    const vis = los(game, bot, tgt);
    if (vis) { bot.lastSeen = { x: tgt.x, y: tgt.y }; bot.targetSeen = 0; }
    if (bot.boss && bot.switchCd <= 0) {
      // Mythic sniper at range, mythic pistol up close.
      const want = d > 430 && bot.weapons[0] ? 0 : 1;
      if (bot.slot !== want && bot.weapons[want]) { bot.slot = want; bot.switchCd = 0.9; bot.reloadT = 0; }
    }
    if (bot.reactT <= 0 && vis) tryShoot(bot, game, { a: tgt, d }, dt);
    aimAt(bot, game, angleTo(bot.x, bot.y, tgt.x, tgt.y) + sway(bot, game), dt, 1.05);
    const pref = PREF_RANGE[bot.weapon?.def.id] || 300;
    if (fromPost > leash) {
      moveTo(bot, game, post.x, post.y, dt, 1);
      moving = true;
    } else if (!vis && bot.lastSeen && dist(bot.lastSeen.x, bot.lastSeen.y, post.x, post.y) < leash) {
      moveTo(bot, game, bot.lastSeen.x, bot.lastSeen.y, dt, 1);
      moving = true;
    } else if (d > pref * 1.25) {
      moveTo(bot, game, tgt.x, tgt.y, dt, 1);
      moving = true;
    } else if (d < pref * 0.6) {
      bot.moveAngle = angleTo(tgt.x, tgt.y, bot.x, bot.y) + 0.4 * (bot.strafeDir || 1);
      moving = true;
    } else {
      bot.moveAngle = angleTo(bot.x, bot.y, tgt.x, tgt.y) + (Math.PI / 2) * (bot.strafeDir || 1);
      moving = true;
      if (Math.random() < dt * 0.8) bot.strafeDir = -(bot.strafeDir || 1);
    }
  } else {
    bot.target = null;
    bot.burstLeft = 0;
    if (fromPost > 34) {
      moveTo(bot, game, post.x, post.y, dt, 0.8);
      moving = true;
    } else {
      bot.lookAround = (bot.lookAround || 0) + dt * 0.5;
      aimAt(bot, game, bot.lookAround, dt, 0.25);
    }
    const w = bot.weapon;
    if (w && w.mag < w.def.mag && bot.reloadT <= 0 && bot.ammoFor(w) > 0) bot.startReload(game);
    // Guards slowly recharge their shields while nobody is around.
    if (bot.lastHitT > 6) bot.shield = Math.min(bot.maxShield, bot.shield + dt * 6);
  }
  if (moving) {
    const sp = (bot.speed || 170) * (tgt ? 1 : 0.7);
    bot.vx = Math.cos(bot.moveAngle) * sp;
    bot.vy = Math.sin(bot.moveAngle) * sp;
  } else { bot.vx *= 0.6; bot.vy *= 0.6; }
  applyMove(bot, game, dt);
  separate(bot, game, dt);
  bot.walk += Math.hypot(bot.vx, bot.vy) * dt * 0.035;
}
