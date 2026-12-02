import { clamp, dist, angleTo, rand, randInt, pick, TAU, approachAngle } from './util.js';

const PREF_RANGE = {
  pistol: 260, smg: 230, uzi: 210, ar: 380, burst: 340, dmr: 520, lmg: 420,
  shotgun: 130, tactical: 165, sniper: 660, deagle: 300, minigun: 300, rpg: 460, launcher: 420,
};

const LOOT_VALUE = {
  pistol: 1, smg: 3, uzi: 2, ar: 5, burst: 4, dmr: 5, lmg: 5,
  shotgun: 3, tactical: 4, sniper: 6, deagle: 4, minigun: 7, rpg: 6, launcher: 6,
};

function los(game, a, b) {
  return !game.world.blocksShot(a.x, a.y, b.x, b.y);
}

function weaponValue(a) {
  if (!a.weapon) return 0;
  return LOOT_VALUE[a.weapon.def.id] || 1;
}

export function updateBot(bot, game, dt) {
  if (!bot.alive) return;
  bot.thinkT = (bot.thinkT || 0) - dt;

  if (bot.downed) {
    updateDowned(bot, game, dt);
    return;
  }

  const p = game.player;
  const world = game.world;

  if (bot.state === 'bus') {
    if (game.bus.t >= (bot.jumpAt || 6)) game.dropFromBus(bot);
    return;
  }
  if (bot.state === 'fall') {
    const tx = bot.landX - bot.x, ty = bot.landY - bot.y;
    const d = Math.hypot(tx, ty);
    if (d > 60) {
      const sp = 118 * dt;
      bot.x += (tx / d) * sp;
      bot.y += (ty / d) * sp;
      bot.aim = Math.atan2(ty, tx);
      bot.angle = bot.aim;
    }
    return;
  }
  if (bot.state !== 'ground') return;

  bot.updateTimers(dt, game);
  bot.hpTimer = (bot.hpTimer || 0) - dt;
  bot.reviveT = bot.reviving ? bot.reviveT : 0;

  // --- Revive a downed teammate (highest priority when safe).
  const downedMate = nearestDownedMate(bot, game);
  if (downedMate) {
    const threat = findVisibleEnemy(bot, game, 420);
    const mateD = dist(bot.x, bot.y, downedMate.x, downedMate.y);
    const underFire = threat && threat.d < 300;
    const wantRevive = mateD < 70 ? !underFire : (!threat && bot.hp > 35);
    if (wantRevive) {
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
        bot.aim = angleTo(bot.x, bot.y, downedMate.x, downedMate.y);
        if (game.tryRevive(bot, dt, downedMate)) bot.revivesDone = (bot.revivesDone || 0) + 1;
        return;
      }
      if (threat && threat.d < 320) {
        bot.aim = angleTo(bot.x, bot.y, threat.a.x, threat.a.y);
        tryShoot(bot, game, threat, dt);
      }
      return;
    }
  } else if (bot.reviving) {
    bot.reviving = null;
    bot.reviveT = 0;
  }

  // --- Perception.
  if (bot.thinkT <= 0) {
    bot.thinkT = rand(0.18, 0.34);
    const sight = game.time < 30 ? 430 : game.time < 65 ? 620 : 800;
    const seen = findVisibleEnemy(bot, game, sight);
    if (seen) {
      bot.target = seen.a;
      bot.targetSeen = 0;
      bot.lastSeen = { x: seen.a.x, y: seen.a.y };
      bot.reactT = bot.reactT === undefined ? rand(0.4, 0.85) : Math.min(bot.reactT, rand(0.3, 0.6));
      shareTarget(bot, game, seen.a);
    } else if (bot.target && (!bot.target.alive || bot.target.downed || dist(bot.x, bot.y, bot.target.x, bot.target.y) > 980)) {
      bot.target = null;
    } else if (bot.target) {
      bot.targetSeen = (bot.targetSeen || 0) + 0.28;
      if (bot.targetSeen > 2.6) { bot.target = null; bot.lastSeen = null; }
    }
    // Teammate call-outs.
    if (!bot.target && bot.teamTarget && bot.teamTarget.alive) {
      const tt = bot.teamTarget;
      if (dist(bot.x, bot.y, tt.x, tt.y) < 1100 && los(game, bot, tt)) {
        bot.target = tt;
        bot.lastSeen = { x: tt.x, y: tt.y };
      }
    }

    if (!bot.target && (!bot.lastWeaponT || game.time - bot.lastWeaponT > 1.4)) {
      const item = nearestWeaponItem(bot, game, weaponValue(bot));
      if (item) { bot.lootGoal = item; bot.goalT = 0; }
    }
    if (!bot.target && !bot.healT && !bot.reviving) {
      const heal = pickHeal(bot, game);
      if (heal) bot.startHeal(heal, game);
    }
  }
  if (bot.reactT > 0) bot.reactT -= dt;

  const tgt = bot.target;
  let moving = false;

  if (tgt && tgt.alive) {
    const d = dist(bot.x, bot.y, tgt.x, tgt.y);
    const vis = los(game, bot, tgt);
    if (vis) { bot.lastSeen = { x: tgt.x, y: tgt.y }; bot.targetSeen = 0; }
    const aim = angleTo(bot.x, bot.y, tgt.x, tgt.y);
    bot.aim = approachAngle(bot.aim, aim, dt * 7.5);
    bot.angle = bot.aim;

    if (bot.reactT <= 0 && vis) tryShoot(bot, game, { a: tgt, d }, dt);

    const pref = PREF_RANGE[bot.weapon?.def.id] || 300;
    const hurt = bot.hp < 46 || (bot.shield <= 0 && bot.hp < 32);
    const lowAmmo = bot.weapon && bot.weapon.mag <= 0 && (bot.ammo[bot.weapon.def.ammo] || 0) <= 0;
    if (bot.weapon && bot.weapon.mag <= 0 && !bot.reloadT && (bot.ammo[bot.weapon.def.ammo] || 0) > 0) {
      bot.startReload(game);
    }

    if (hurt && d < 460 && !bot.healT) {
      // Break line of sight and heal.
      const retreat = angleTo(tgt.x, tgt.y, bot.x, bot.y);
      bot.moveAngle = retreat;
      moving = true;
      const heal = pickHeal(bot, game);
      if (heal && !vis) bot.startHeal(heal, game);
    } else if (!vis && bot.lastSeen) {
      moveTo(bot, game, bot.lastSeen.x, bot.lastSeen.y, dt, 1);
      moving = true;
    } else if (lowAmmo && d < 420) {
      const retreat = angleTo(tgt.x, tgt.y, bot.x, bot.y);
      bot.moveAngle = retreat + 0.4 * bot.strafeDir;
      moving = true;
    } else if (d > pref * 1.18) {
      moveTo(bot, game, tgt.x, tgt.y, dt, 1);
      moving = true;
    } else if (d < pref * 0.66) {
      const away = angleTo(tgt.x, tgt.y, bot.x, bot.y);
      bot.moveAngle = away + 0.35 * bot.strafeDir;
      moving = true;
    } else {
      bot.moveAngle = aim + (Math.PI / 2) * bot.strafeDir;
      moving = true;
      if (Math.random() < dt * 0.9) bot.strafeDir *= -1;
    }
  } else {
    decideGoal(bot, game);
    if (bot.goal) {
      const d = dist(bot.x, bot.y, bot.goal.x, bot.goal.y);
      if (d > 26) { moveTo(bot, game, bot.goal.x, bot.goal.y, dt, 1); moving = true; }
      else bot.goalT = 0;
    }
  }

  // Storm avoidance overrides everything but a close fight.
  const s = game.storm;
  const sd = dist(bot.x, bot.y, s.cx, s.cy);
  if (sd > s.radius - 130) {
    const inFight = tgt && dist(bot.x, bot.y, tgt.x, tgt.y) < 280;
    if (!inFight) {
      moveTo(bot, game, s.cx, s.cy, dt, 1.35);
      moving = true;
    }
  }

  if (moving) {
    const sp = bot.speedNow || bot.speed;
    const sprint = !tgt && sd > s.radius - 400 ? 1.28 : 1;
    bot.vx = Math.cos(bot.moveAngle) * sp * sprint;
    bot.vy = Math.sin(bot.moveAngle) * sp * sprint;
  } else {
    bot.vx *= 0.7; bot.vy *= 0.7;
  }

  applyMove(bot, game, dt);
  separate(bot, game, dt);
}

function updateDowned(bot, game, dt) {
  const mates = game.actors.filter((m) => m !== bot && m.team === bot.team && m.alive && !m.downed);
  if (!mates.length) {
    if (bot.bleed > 0.6) bot.bleed = 0.6;
    bot.bleed -= dt;
    return;
  }
  // Crawl toward the closest standing teammate.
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

function nearestDownedMate(bot, game) {
  let best = null, bestD = 620;
  for (const m of game.actors) {
    if (m === bot || !m.alive || !m.downed || m.team !== bot.team) continue;
    const d = dist(bot.x, bot.y, m.x, m.y);
    if (d < bestD) { bestD = d; best = m; }
  }
  return best;
}

function shareTarget(bot, game, target) {
  for (const m of game.actors) {
    if (m.team === bot.team && m !== bot && m.alive) m.teamTarget = target;
  }
}

function pickHeal(bot, game) {
  const safe = !bot.target || (bot.lastSeen && dist(bot.x, bot.y, bot.lastSeen.x, bot.lastSeen.y) > 520);
  if (bot.heals.medkit > 0 && bot.hp < 60) return 'medkit';
  if (bot.heals.potion > 0 && bot.shield < 78) return 'potion';
  if (bot.heals.bandage > 0 && bot.hp < 86) return 'bandage';
  if (bot.heals.potion > 0 && bot.shield < 100 && bot.hp > 70 && safe) return 'potion';
  return null;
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
  const w = bot.weapon;
  if (!w) {
    if (threat.d < 200) {
      const punch = bot.weapons.find((x) => x);
      if (punch) bot.slot = bot.weapons.indexOf(punch);
    }
    return;
  }
  if (bot.reloadT > 0 || bot.healT > 0) return;
  if (w.mag <= 0) {
    if ((bot.ammo[w.def.ammo] || 0) > 0) bot.startReload(game);
    else {
      const alt = bot.weapons.map((x, i) => (x && x !== w && x.mag > 0 ? i : -1)).filter((i) => i >= 0);
      if (alt.length) bot.slot = alt[0];
    }
    return;
  }
  const pref = PREF_RANGE[w.def.id] || 300;
  if (threat.d > pref * 1.9) return;
  if (bot.firePause > 0) { bot.firePause -= dt; return; }

  const lead = threat.d / (w.def.speed || 900);
  const px = tgt.x + (tgt.vx || 0) * lead * 0.85;
  const py = tgt.y + (tgt.vy || 0) * lead * 0.85;
  const a = angleTo(bot.x, bot.y, px, py);
  bot.aim = a;
  bot.angle = a;

  const early = game.time < 26;
  const acc = (early ? 0.55 : 0.82) * (bot.hp < 40 ? 0.8 : 1) * clamp(1.15 - threat.d / 1200, 0.55, 1.1);
  if (bot.fire(game, a, acc)) {
    const sniper = w.def.id === 'sniper' || w.def.id === 'dmr';
    const lmg = w.def.id === 'lmg' || w.def.id === 'minigun';
    bot.firePause = w.def.burst
      ? rand(0.5, 0.9)
      : sniper ? rand(1.7, 3.0)
        : lmg ? rand(0.9, 1.7)
          : rand(0.85, 1.8);
    if (Math.random() < 0.45) bot.firePause += rand(0.5, 1.2);
  }
}

function nearestEnemyAny(bot, game, range) {
  let best = null, bestD = range * range;
  for (const a of game.actors) {
    if (a === bot || !a.alive || a.team === bot.team || a.downed || a.state !== 'ground') continue;
    const d2 = (a.x - bot.x) ** 2 + (a.y - bot.y) ** 2;
    if (d2 < bestD) { bestD = d2; best = a; }
  }
  return best;
}

function decideGoal(bot, game) {
  bot.goalT = (bot.goalT || 0) - 0.18;
  if (bot.goal && bot.goalT > 0) return;

  if (bot.lootGoal && !bot.lootGoal.taken) {
    const d = dist(bot.x, bot.y, bot.lootGoal.x, bot.lootGoal.y);
    if (d < 34) { bot.lootGoal = null; bot.lastWeaponT = game.time; }
    else { bot.goal = bot.lootGoal; bot.goalT = 2.5; return; }
  }

  const item = nearestWeaponItem(bot, game, weaponValue(bot));
  if (item) {
    bot.lootGoal = item;
    bot.goal = item;
    bot.goalT = 2.5;
    return;
  }

  const chest = nearestChestForBot(bot, game);
  if (chest && bot.weapons.filter(Boolean).length < 2) {
    bot.goal = chest;
    bot.goalT = 3;
    return;
  }

  // Hunt the closest enemy once the early loot phase is over. In a small
  // final circle bots sweep the whole zone so matches cannot stall.
  const shrinking = game.storm.radius < 700;
  if ((game.time > 35 || shrinking) && bot.weapon) {
    const prey = nearestEnemyAny(bot, game, shrinking ? 3200 : 1050);
    if (prey) {
      bot.goal = { x: prey.x + rand(90, -90), y: prey.y + rand(90, -90) };
      bot.goalT = rand(2.4, 4.5);
      return;
    }
  }

  // Hold near the storm centre with a little scatter so squads spread out.
  const s = game.storm;
  const a = rand(TAU);
  const r = rand(s.radius * 0.55, 40);
  bot.goal = {
    x: clamp(s.cx + Math.cos(a) * r, 200, game.world.size - 200),
    y: clamp(s.cy + Math.sin(a) * r, 200, game.world.size - 200),
  };
  bot.goalT = rand(6, 11);
}

function nearestChestForBot(bot, game) {
  let best = null, bestD = 700;
  for (const c of game.chests) {
    if (c.opened) continue;
    const d = dist(bot.x, bot.y, c.x, c.y);
    if (d < bestD) { bestD = d; best = c; }
  }
  return best;
}

function nearestWeaponItem(bot, game, curValue) {
  let best = null, bestScore = -Infinity;
  const wantHeal = bot.hp < 85 || bot.shield < 60 || bot.heals.bandage + bot.heals.potion + bot.heals.medkit < 3;
  for (const it of game.items) {
    if (it.taken) continue;
    const d = dist(bot.x, bot.y, it.x, it.y);
    if (d > 640) continue;
    let score = -d * 0.02;
    if (it.kind === 'weapon') {
      const v = LOOT_VALUE[it.weap.def.id] || 1;
      if (v <= curValue && bot.weapon) continue;
      score += v * 2.2;
    } else if (it.kind === 'heal') {
      if (!wantHeal) continue;
      score += 2.4;
    } else if (it.kind === 'ammo') {
      if (bot.weapon && it.ammo !== bot.weapon.def.ammo) continue;
      score += 0.9;
    }
    if (score > bestScore) { bestScore = score; best = it; }
  }
  return best;
}

function moveTo(bot, game, tx, ty, dt, speedScale = 1) {
  const want = angleTo(bot.x, bot.y, tx, ty);
  const avoid = obstacleAvoid(bot, game, want);
  bot.moveAngle = avoid;
  bot.moveScale = speedScale;
}

function obstacleAvoid(bot, game, want) {
  const world = game.world;
  const probe = 52;
  for (let i = 0; i < 5; i++) {
    const a = want + (i === 0 ? 0 : i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.55;
    const px = bot.x + Math.cos(a) * probe;
    const py = bot.y + Math.sin(a) * probe;
    if (!world.blocksShot(bot.x, bot.y, px, py) && !bumping(bot, game, px, py)) return a;
  }
  return want + Math.PI * 0.5;
}

function bumping(bot, game, x, y) {
  const w = game.world;
  return w.blocksShot(bot.x, bot.y, x, y);
}

function applyMove(bot, game, dt) {
  bot.x += bot.vx * dt;
  bot.y += bot.vy * dt;
  game.world.collide(bot, bot.r);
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
