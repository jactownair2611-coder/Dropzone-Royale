import { clamp, dist, angleTo, rand, pick, lerp, TAU, norm } from './util.js';

const PREF_RANGE = { pistol: 240, smg: 210, ar: 360, shotgun: 120, sniper: 620, rpg: 420 };

export function updateBot(bot, game, dt) {
  if (!bot.alive) return;
  bot.updateTimers(dt, game);

  if (bot.state === 'bus') {
    if (game.bus.t > bot.jumpAt) game.dropFromBus(bot);
    return;
  }
  if (bot.state === 'fall') {
    steerFall(bot, game, dt);
    return;
  }
  if (bot.state !== 'ground') return;

  bot.thinkT -= dt;
  const w = bot.weapon;
  const foes = game.actors;

  // Keep the current target briefly so bots do not flicker between enemies.
  let target = bot.target;
  if (target && (!target.alive || target.state !== 'ground' || dist(bot.x, bot.y, target.x, target.y) > 1000)) target = null;
  if (!target || bot.thinkT <= 0) {
    const seen = findVisibleEnemy(bot, foes, game);
    if (seen) target = seen;
    bot.target = target;
    if (bot.thinkT <= 0) bot.thinkT = rand(0.5, 0.2);
  }

  const early = game.time < 26;
  if (target && early && dist(bot.x, bot.y, target.x, target.y) > 320) target = null;
  if (target && !w && dist(bot.x, bot.y, target.x, target.y) > 240) target = null;

  const zone = game.storm;
  const outside = dist(bot.x, bot.y, zone.cx, zone.cy) > zone.radius - 40;

  // Healing when hurt and safe.
  if (bot.hp < 62 && bot.healT <= 0 && !target && bot.heals.medkit > 0) bot.startHeal('medkit', game);
  else if (bot.hp < 70 && bot.healT <= 0 && !target && bot.heals.bandage > 0) bot.startHeal('bandage', game);
  else if (bot.shield < 45 && bot.healT <= 0 && !target && bot.heals.potion > 0) bot.startHeal('potion', game);

  let moveX = 0, moveY = 0;
  let aimA = bot.aim;
  let firing = false;

  if (outside) {
    const a = angleTo(bot.x, bot.y, zone.cx, zone.cy);
    moveX = Math.cos(a);
    moveY = Math.sin(a);
    aimA = a;
  } else if (target) {
    const d = dist(bot.x, bot.y, target.x, target.y);
    const pref = PREF_RANGE[w?.def.id] || 300;
    const toT = angleTo(bot.x, bot.y, target.x, target.y);
    aimA = toT;
    let radial = d > pref + 70 ? 1 : d < pref - 70 ? -1 : 0;
    if (!w) radial = -1;
    const strafe = bot.strafeDir || 1;
    const strafeAmt = w?.def.id === 'sniper' ? 0.2 : 0.75;
    moveX = Math.cos(toT) * radial + Math.cos(toT + Math.PI / 2) * strafe * strafeAmt;
    moveY = Math.sin(toT) * radial + Math.sin(toT + Math.PI / 2) * strafe * strafeAmt;
    if (Math.random() < dt * 0.55) bot.strafeDir = bot.strafeDir === 1 ? -1 : 1;
    // Lead the shot a little at long range.
    if (w && d > 220) {
      const flight = d / w.def.speed;
      const px = target.x + (target.vx || 0) * flight * 0.7;
      const py = target.y + (target.vy || 0) * flight * 0.7;
      aimA = angleTo(bot.x, bot.y, px, py);
    }
    const los = !game.world.blocksShot(bot.x, bot.y, target.x, target.y);
    const inRange = w && d < Math.min(w.def.range || 700, 580);
    bot.reaction = Math.max(0, (bot.reaction || 0) - dt);
    bot.firePause = Math.max(0, (bot.firePause || 0) - dt);
    if (los && inRange && bot.reaction <= 0 && bot.firePause <= 0) {
      const accuracy = clamp(1.05 - d / 820, 0.3, 1) * (bot.moving ? 0.8 : 1) * (early ? 0.72 : 1);
      firing = true;
      bot.fire(game, aimA, accuracy);
      bot.shots = (bot.shots || 0) + 1;
      const burst = w.def.id === 'smg' ? 7 : w.def.id === 'ar' ? 5 : w.def.id === 'pistol' ? 4 : 1;
      if (bot.shots >= burst) {
        bot.shots = 0;
        bot.firePause = w.def.id === 'sniper' ? rand(2.6, 1.3) : rand(1.7, 0.7);
      }
    }
    if (bot.targetT !== target) {
      bot.targetT = target;
      bot.reaction = rand(1.4, 0.5);
    }
    if (!w) {
      // No gun: run at the nearest weapon or away.
      const item = nearestWeaponItem(bot, game);
      if (item) {
        const a = angleTo(bot.x, bot.y, item.x, item.y);
        moveX = Math.cos(a);
        moveY = Math.sin(a);
      }
    }
  } else {
    // Wander / loot route.
    let goal = bot.goal;
    if (!goal || bot.goalT <= 0 || dist(bot.x, bot.y, goal.x, goal.y) < 46) {
      goal = chooseGoal(bot, game);
      bot.goal = goal;
      bot.goalT = rand(9, 4);
    }
    bot.goalT -= dt;
    const a = angleTo(bot.x, bot.y, goal.x, goal.y);
    moveX = Math.cos(a);
    moveY = Math.sin(a);
    aimA = a;

    const item = nearestItem(bot, game, 340);
    if (item) {
      const ia = angleTo(bot.x, bot.y, item.x, item.y);
      moveX = Math.cos(ia);
      moveY = Math.sin(ia);
      aimA = ia;
    }
    const chest = game.nearestChest(bot.x, bot.y, 300);
    if (chest) {
      const ca = angleTo(bot.x, bot.y, chest.x, chest.y);
      moveX = Math.cos(ca);
      moveY = Math.sin(ca);
      aimA = ca;
    }
  }

  // Avoid walking into water.
  if (game.world.inLake(bot.x + moveX * 40, bot.y + moveY * 40)) {
    const a = angleTo(game.world.lake.x, game.world.lake.y, bot.x, bot.y);
    moveX = Math.cos(a);
    moveY = Math.sin(a);
  }

  // Separation so squads do not stack into one blob.
  for (const o of game.actors) {
    if (o === bot || !o.alive || o.state !== 'ground') continue;
    const dx = bot.x - o.x, dy = bot.y - o.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 46 * 46 && d2 > 0.01) {
      const d = Math.sqrt(d2);
      moveX += (dx / d) * 0.55;
      moveY += (dy / d) * 0.55;
    }
  }

  const m = Math.hypot(moveX, moveY) || 1;
  const speed = bot.speed * (bot.healT > 0 ? 0.45 : 1) * (bot.crouch ? 0.6 : 1) * (firing ? 0.72 : 1);
  const tx = (moveX / m) * speed;
  const ty = (moveY / m) * speed;
  const accel = 12 * dt;
  bot.vx = lerp(bot.vx, tx, accel);
  bot.vy = lerp(bot.vy, ty, accel);
  bot.moving = Math.hypot(bot.vx, bot.vy) > 18;
  bot.x += bot.vx * dt;
  bot.y += bot.vy * dt;
  bot.angle = aimA;
  bot.aim = aimA;
  if (bot.moving) bot.walk += dt * 10;

  game.world.collide(bot, bot.r);
  if (bot.moving && Math.hypot(bot.vx, bot.vy) < 25) bot.stuckT += dt;
  else bot.stuckT = 0;
  if (bot.stuckT > 0.8) {
    bot.goal = chooseGoal(bot, game);
    bot.goalT = rand(7, 3);
    bot.stuckT = 0;
  }
}

function steerFall(bot, game, dt) {
  const dx = bot.landX - bot.x, dy = bot.landY - bot.y;
  const d = Math.hypot(dx, dy);
  if (d > 24) {
    const sp = 190;
    bot.x += (dx / d) * Math.min(sp, d * 3) * dt;
    bot.y += (dy / d) * Math.min(sp, d * 3) * dt;
    bot.angle = Math.atan2(dy, dx);
  }
}

function findVisibleEnemy(bot, actors, game) {
  let best = null;
  let bestScore = Infinity;
  for (const o of actors) {
    if (o === bot || !o.alive || o.state !== 'ground') continue;
    const d = dist(bot.x, bot.y, o.x, o.y);
    if (d > 760) continue;
    if (game.world.blocksShot(bot.x, bot.y, o.x, o.y)) continue;
    const score = d + (o === game.player ? -60 : 0) + (o.hp + o.shield) * 0.25;
    if (score < bestScore) {
      bestScore = score;
      best = o;
    }
  }
  return best;
}

function nearestItem(bot, game, maxD) {
  let best = null, bestD = maxD * maxD;
  for (const it of game.items) {
    if (it.taken) continue;
    if (it.kind === 'weapon' && bot.weapons[0] && bot.weapons[1]) continue;
    const dx = it.x - bot.x, dy = it.y - bot.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) { bestD = d2; best = it; }
  }
  return best;
}

function nearestWeaponItem(bot, game) {
  let best = null, bestD = 500 * 500;
  for (const it of game.items) {
    if (it.taken || it.kind !== 'weapon') continue;
    const dx = it.x - bot.x, dy = it.y - bot.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < bestD) { bestD = d2; best = it; }
  }
  return best;
}

function chooseGoal(bot, game) {
  const s = game.storm;
  const inZone = Math.max(30, s.radius * 0.72);
  for (let i = 0; i < 12; i++) {
    const a = rand(TAU);
    const r = Math.sqrt(Math.random()) * inZone;
    const x = clamp(s.cx + Math.cos(a) * r, 80, game.world.size - 80);
    const y = clamp(s.cy + Math.sin(a) * r, 80, game.world.size - 80);
    if (!game.world.inLake(x, y)) return { x, y };
  }
  return { x: s.cx, y: s.cy };
}
