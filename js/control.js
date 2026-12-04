// Human control, shared by single player (keyboard and mouse) and the online
// server (inputs sent by each client). Nothing here touches the DOM.
import { clamp, dist, angleTo } from './util.js';
import { RARITIES } from './weapons.js';

export function downedAllyNear(game, p) {
  let best = null, bestD = 66;
  for (const a of game.actors) {
    if (a === p || !a.alive || !a.downed || a.team !== p.team) continue;
    const d = dist(p.x, p.y, a.x, a.y);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

// One frame of held input.
// cmd: { ix, iy (move, -1..1), wx, wy (aim point in world), fire, click, use }
export function stepHuman(game, p, cmd, dt) {
  if (!p || !p.alive) return;
  const ix0 = clamp(cmd.ix || 0, -1, 1), iy0 = clamp(cmd.iy || 0, -1, 1);
  const wx = Number.isFinite(cmd.wx) ? cmd.wx : p.x + Math.cos(p.aim);
  const wy = Number.isFinite(cmd.wy) ? cmd.wy : p.y + Math.sin(p.aim);

  if (p.car) {
    const car = p.car;
    if (p.carSeat === 0) car.drive(dt, game, clamp(-iy0, -1, 1), clamp(ix0, -1, 1));
    p.moving = Math.abs(car.speed) > 30;
    p.walk += Math.abs(car.speed) * dt * 0.02;
    p.aim = angleTo(p.x, p.y, wx, wy);
    if (cmd.fire && !p.toolActive && p.canFire()) p.fire(game, p.aim, 0.86);
    const w = p.weapon;
    if (w && w.mag <= 0 && p.reloadT <= 0 && p.ammoFor(w) > 0) p.startReload();
    return;
  }
  let ix = ix0, iy = iy0;
  const m = Math.hypot(ix, iy);
  if (m > 1) { ix /= m; iy /= m; }

  const base = p.downed ? 62 : p.speed;
  const speed = base * (p.healT > 0 ? 0.42 : 1);
  const tx = ix * speed, ty = iy * speed;
  const accel = 1 - Math.exp(-14 * dt);
  p.vx += (tx - p.vx) * accel;
  p.vy += (ty - p.vy) * accel;
  p.moving = Math.hypot(p.vx, p.vy) > 20;

  if (p.state === 'bus') { p.vx = 0; p.vy = 0; return; }
  if (p.state === 'fall') {
    const chute = 172;
    p.vx = ix * chute;
    p.vy = iy * chute;
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (p.state === 'ground') { game.world.collide(p, p.r); game.collideCars(p, p.r); } else {
    p.x = clamp(p.x, 20, game.world.size - 20);
    p.y = clamp(p.y, 20, game.world.size - 20);
  }
  p.walk += Math.hypot(p.vx, p.vy) * dt * 0.035;
  p.aim = angleTo(p.x, p.y, wx, wy);

  if (p.downed) {
    const mate = downedAllyNear(game, p);
    if (mate && cmd.use) game.tryRevive(p, dt, mate);
    return;
  }

  if (p.buildMode && (p.state !== 'ground' || p.car)) p.buildMode = false;
  if (p.buildMode) {
    // In build mode a click places a wall at the cursor, facing the way you look.
    if (cmd.click) {
      if (game.buildWall(p, wx, wy)) game.sfx.pickup(1);
      else game.toastFor(p, p.wood < 25 ? 'Need 25 wood' : 'No room for a wall there');
    }
  } else if (p.state === 'ground' && cmd.fire) {
    if (p.toolActive) game.swingTool(p);
    else if (p.canFire()) p.fire(game, p.aim, 1);
  }
  const w = p.weapon;
  if (w && w.mag <= 0 && p.reloadT <= 0 && p.ammoFor(w) > 0) p.startReload();

  // Hold E to revive a downed teammate.
  const rev = downedAllyNear(game, p);
  if (rev && cmd.use) game.tryRevive(p, dt, rev);
  else if (p.reviving) { p.reviving = null; p.reviveT = 0; }
}

// A single key press. Returns an object describing what happened, if anything
// the client needs to react to (a quest giver opened, build mode changed).
export function humanAction(game, p, act) {
  if (!p || !act) return null;
  const k = act.type;
  if (k === 'ping') {
    if (p.state === 'ground' && p.alive && !p.downed && Number.isFinite(act.wx) && Number.isFinite(act.wy)) {
      game.addPing(act.wx, act.wy, 'move', p.team);
      game.toastFor(p, 'Squad ping set');
    }
    return null;
  }
  if (!p.alive) return null;
  if (k === 'jump') {
    if (p.state === 'bus') { game.dropFromBus(p); game.toastFor(p, 'Parachute out'); }
    return null;
  }
  if (k === 'reload') { p.startReload(); return null; }
  if (k === 'slot') {
    p.buildMode = false;
    p.switchTo(clamp(act.n | 0, 0, 4));
    return null;
  }
  if (k === 'tool') {
    p.buildMode = false;
    if (p.equipTool() && p.tool) game.toastFor(p, p.tool.name);
    return null;
  }
  if (k === 'heal') { if (p.startHeal('medkit')) game.toastFor(p, 'Using med kit'); return null; }
  if (k === 'bandage') {
    if (p.startHeal('bandage')) game.toastFor(p, 'Wrapping bandages');
    else if (p.bandages <= 0) game.toastFor(p, 'No bandages');
    return null;
  }
  if (k === 'smallpot') {
    if (p.startHeal('small')) game.toastFor(p, 'Sipping a small shield');
    else if (p.smallPots <= 0) game.toastFor(p, 'No small shield pots');
    return null;
  }
  if (k === 'bigpot') {
    if (p.startHeal('big')) game.toastFor(p, 'Sipping a big shield');
    else if (p.bigPots <= 0) game.toastFor(p, 'No big shield pots');
    return null;
  }
  if (k === 'drop') {
    const w = game.dropWeapon(p);
    if (w) game.toastFor(p, `Dropped ${RARITIES[w.rarity].name} ${w.def.name}`);
    return null;
  }
  if (k === 'build') {
    if (p.state !== 'ground' || p.downed || p.car) return null;
    p.buildMode = !p.buildMode;
    if (p.buildMode && p.wood < 25) game.toastFor(p, 'Build mode. You need 25 wood per wall');
    return { build: p.buildMode };
  }
  if (k === 'use') {
    if (p.car) { game.exitCar(p); return null; }
    if (!p.downed && p.state === 'ground') {
      const car = game.nearestCar(p.x, p.y, 96);
      if (car) { game.enterCar(p, car); return null; }
      const npc = game.nearestQuestNpc(p, 90);
      if (npc) return { quest: npc.questNpc };
    }
    if (!p.downed && !downedAllyNear(game, p)) {
      const label = game.pickupBy(p);
      if (label) { game.toastFor(p, label); return null; }
    }
    const c = game.nearestChest(p.x, p.y, 56);
    if (c) game.openChest(c, p);
  }
  return null;
}
