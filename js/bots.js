import { clamp, dist, angleTo, rand, pick, TAU, approachAngle } from './util.js';
import { RARITIES } from './weapons.js';
import { WALL_COST } from './game.js';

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
    const wantRevive = mateD < 70 ? !underFire : (!threat && bot.hp > 35);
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

  if (maybeTakeCar(bot, game, dt)) return;

  // --- Perception.
  if (bot.thinkT <= 0) {
    bot.thinkT = rand(0.18, 0.34) / skill.sense;
    const sight = (game.time < 30 ? 430 : game.time < 65 ? 620 : 800) * skill.sense;
    const seen = findVisibleEnemy(bot, game, sight);
    if (seen) {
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
      if (focus && dist(bot.x, bot.y, focus.x, focus.y) < 1150 && los(game, bot, focus)) {
        bot.target = focus;
        bot.lastSeen = { x: focus.x, y: focus.y };
      }
    }

    if (!bot.target && (!bot.lastWeaponT || game.time - bot.lastWeaponT > 1.4)) {
      const unarmed = bot.weaponCount() === 0;
  const item = nearestWeaponItem(bot, game, weaponValue(bot), unarmed ? 1500 : 640);
      if (item) { bot.lootGoal = item; bot.goalT = 0; }
    }
    if (!bot.target && !bot.healT && !bot.reviving) {
      // Allies save kits for a mate who is worse off.
      const hurtMate = bot.heals > 0 && standingMates(bot, game)
        .some((m) => m !== bot && m.heals === 0 && m.hp < 62 && dist(bot.x, bot.y, m.x, m.y) < 460);
      if (!hurtMate && wantHeal(bot)) bot.startHeal();
    }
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
  if (bot.healT > 0 && bot.wood >= WALL_COST && bot.buildCd <= 0 && bot.lastSeen) {
    bot.buildCd = rand(6, 10);
    bot.aim = angleTo(bot.x, bot.y, bot.lastSeen.x, bot.lastSeen.y);
    game.buildWall(bot);
  }

  // --- Squad support: hand off guns and heals, then regroup.
  if (!bot.target && !bot.reviving && !bot.healT) {
    if (handleGift(bot, game, dt)) return;
    if (shareHeal(bot, game, dt)) return;
    // A thin loadout is worth a short detour before falling back in.
    bot.hungryT = (bot.hungryT || 0) - dt;
    if (bot.hungryT <= 0) {
      bot.hungryT = rand(0.5, 0.9);
      bot.hungry = bot.weaponCount() < 3 && !!nearestWeaponItem(bot, game, weaponValue(bot), 620);
    }
    const coh = cohesionGoal(bot, game);
    const regroup = coh && (coh.guard || !bot.hungry) ? coh : null;
    if (regroup) {
      if (dist(bot.x, bot.y, regroup.x, regroup.y) > 22) {
        moveTo(bot, game, regroup.x, regroup.y, dt, 1.06);
        const sp = bot.speedNow || bot.speed;
        bot.vx = Math.cos(bot.moveAngle) * sp;
        bot.vy = Math.sin(bot.moveAngle) * sp;
      } else { bot.vx *= 0.6; bot.vy *= 0.6; }
      applyMove(bot, game, dt);
      separate(bot, game, dt);
      guardAim(bot, game, dt);
      return;
    }
  }

  const tgt = bot.target;
  let moving = false;

  if (tgt && tgt.alive) {
    if (bot.toolActive) bot.toolActive = false;
    const d = dist(bot.x, bot.y, tgt.x, tgt.y);
    const vis = los(game, bot, tgt);
    if (vis) { bot.lastSeen = { x: tgt.x, y: tgt.y }; bot.targetSeen = 0; }
    const aim = angleTo(bot.x, bot.y, tgt.x, tgt.y);
    bot.aim = approachAngle(bot.aim, aim, dt * 7.5);
    bot.angle = bot.aim;

    maybeSwitchWeapon(bot, game, d);
    if (bot.reactT <= 0 && vis) tryShoot(bot, game, { a: tgt, d }, dt);

    const pref = PREF_RANGE[bot.weapon?.def.id] || 300;
    const hurt = bot.hp < 46 || (bot.shield <= 0 && bot.hp < 32);
    const lowAmmo = bot.weapon && bot.weapon.mag <= 0 && (bot.ammo[bot.weapon.def.ammo] || 0) <= 0;
    if (bot.weapon && bot.weapon.mag <= 0 && !bot.reloadT && (bot.ammo[bot.weapon.def.ammo] || 0) > 0) {
      bot.startReload(game);
    }

    // Put a wall between us and the shooter when the fight drags.
    if (bot.wood >= WALL_COST && bot.hp < 92 && bot.buildCd <= 0 && vis && d > 170 && d < 620) {
      bot.buildCd = rand(4, 8);
      game.buildWall(bot);
    }

    if (hurt && d < 460 && !bot.healT) {
      const retreat = angleTo(tgt.x, tgt.y, bot.x, bot.y);
      bot.moveAngle = retreat;
      moving = true;
      if (wantHeal(bot) && !vis) bot.startHeal();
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
      if (d > 26) { moveTo(bot, game, bot.goal.x, bot.goal.y, dt, bot.goal.sprint || 1); moving = true; }
      else bot.goalT = 0;
    }
  }

  // Chop trees for wood when the area is quiet.
  if (!tgt && !bot.toolActive) bot.toolActive = maybeChop(bot, game, dt);

  // Storm avoidance overrides everything but a close fight.
  const s = game.storm;
  const sd = dist(bot.x, bot.y, s.cx, s.cy);
  if (sd > s.radius - 130) {
    const inFight = tgt && dist(bot.x, bot.y, tgt.x, tgt.y) < 280;
    if (!inFight) {
      bot.toolActive = false;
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

  // Bots with no leader still drift toward their own side.
  if (!tgt && !teamLeader(bot, game)) keepNearOwnSquad(bot, game, dt);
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
  const stormRun = dist(bot.x, bot.y, storm.cx, storm.cy) > storm.radius - 260;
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
    const a = angleTo(bot.x, bot.y, tgt.x, tgt.y);
    bot.aim = approachAngle(bot.aim, a, dt * 7);
    if (los(game, bot, tgt) && bot.reactT <= 0) tryShoot(bot, game, { a: tgt, d }, dt);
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

  // Look down the bonnet so they steer around buildings and the shoreline.
  const look = 100 + Math.abs(car.speed) * 0.28;
  const ax = car.x + Math.cos(car.angle) * look;
  const ay = car.y + Math.sin(car.angle) * look;
  let carAhead = false;
  for (const o of game.cars) {
    if (o === car || o.dead) continue;
    if (dist(ax, ay, o.x, o.y) < o.radius + car.radius + 24) { carAhead = true; break; }
  }
  const blocked = !game.world.isLand(ax, ay, -40) || !!game.world.buildingAt(ax, ay);

  // Commit to a detour for a moment instead of nudging into the obstacle.
  bot.carAvoidT = Math.max(0, (bot.carAvoidT || 0) - dt);
  if (blocked && bot.carAvoidT <= 0) {
    let best = null;
    for (const side of [1, -1]) {
      for (const turn of [0.8, 1.2, 1.6]) {
        const h = car.angle + side * turn;
        const px = car.x + Math.cos(h) * 150, py = car.y + Math.sin(h) * 150;
        if (!game.world.isLand(px, py, -40) || game.world.buildingAt(px, py)) continue;
        if (game.cars.some((o) => o !== car && !o.dead && dist(px, py, o.x, o.y) < o.radius + car.radius + 30)) continue;
        const score = turn + (side === Math.sign(diff) ? 0 : 0.9);
        if (!best || score < best.score) best = { h, score };
      }
    }
    if (best) { bot.carAvoidH = best.h; bot.carAvoidT = 1.6; }
    else bot.carAvoidT = 0.6;
  }

  let ad = 0;
  if (bot.carAvoidH != null) {
    ad = bot.carAvoidH - car.angle;
    while (ad > Math.PI) ad -= TAU;
    while (ad < -Math.PI) ad += TAU;
  }

  let thrOut = throttle, steerOut = steer, mode = 'cruise';
  if (carAhead && !blocked) {
    // Squeeze past traffic rather than stopping for it.
    thrOut = Math.max(thrOut, 0.8);
    steerOut = steerOut >= 0 ? 0.55 : -0.55;
    mode = 'traffic';
  }
  if ((bot.carStuck || 0) >= 1) {
    // Back out of whatever stopped us, then pick a new line.
    thrOut = -1; steerOut = -clamp(diff * 1.4, -1, 1); mode = 'reverse';
    bot.carAvoidH = null;
    bot.carAvoidT = 0;
  } else if (bot.carAvoidT > 0 && bot.carAvoidH != null) {
    thrOut = 0.7; steerOut = clamp(ad * 2.4, -1, 1); mode = 'avoid';
  } else if (blocked) {
    thrOut = 0.35; steerOut = (diff >= 0 ? 1 : -1) * 0.8; mode = 'blocked';
  }
  car.drive(dt, game, thrOut, steerOut);
  car.dbg = { thr: thrOut, steer: steerOut, mode, blocked, stuck: bot.carStuck || 0, avoidT: bot.carAvoidT };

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

// Where an escort should stand: close behind the anchor, or between the
// anchor and the nearest threat while they heal or revive.
function cohesionGoal(bot, game) {
  const leader = teamLeader(bot, game);
  if (!leader) return null;
  const p = game.player;
  const playerUp = p && p !== bot && p.team === bot.team && p.alive && !p.downed;
  // A bot leading the player's squad shadows the player instead of roaming.
  const anchor = (leader === bot && playerUp) ? p : leader;
  if (anchor === bot) return null;

  const idx = bot.squadIndex || 1;
  const inTrouble = (a) => !!a && (a.healT > 0 || a.reviving || a.hp < 45);
  let ward = anchor;
  if (playerUp && p !== anchor && inTrouble(p) && dist(bot.x, bot.y, p.x, p.y) < 620) ward = p;
  if (inTrouble(ward)) {
    const threat = findVisibleEnemy(ward, game, 620);
    const a = threat ? angleTo(ward.x, ward.y, threat.a.x, threat.a.y) : ward.aim + Math.PI;
    const off = threat ? 58 : 74;
    return { x: ward.x + Math.cos(a) * off, y: ward.y + Math.sin(a) * off, guard: true };
  }

  const ring = bot.team === (p ? p.team : -1) ? 190 : 230;
  const d = dist(bot.x, bot.y, anchor.x, anchor.y);
  if (d < ring) return null;
  const back = anchor.aim + Math.PI;
  const side = (bot.team === (p ? p.team : -1) ? 1 : 1.3) * (idx % 2 ? 1 : -1) * (48 + idx * 22);
  return {
    x: anchor.x + Math.cos(back) * 80 + Math.cos(back + Math.PI / 2) * side,
    y: anchor.y + Math.sin(back) * 80 + Math.sin(back + Math.PI / 2) * side,
  };
}

function guardAim(bot, game, dt) {
  const threat = findVisibleEnemy(bot, game, 620);
  if (threat) {
    const a = angleTo(bot.x, bot.y, threat.a.x, threat.a.y);
    bot.aim = approachAngle(bot.aim, a, dt * 6);
    if (bot.reactT <= 0) tryShoot(bot, game, threat, dt);
  }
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
  if (bot.wood >= WALL_COST * 2) return false;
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
  bot.aim = angleTo(bot.x, bot.y, t.x, t.y);
  if (bot.swingT <= 0) game.swingTool(bot);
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
  if (bot.reloadT > 0 || bot.healT > 0) return;
  if (w.mag <= 0) {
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
  const a = angleTo(bot.x, bot.y, px, py);
  bot.aim = a;
  bot.angle = a;

  const early = game.time < 26;
  const acc = (early ? 0.55 : 0.82) * (bot.skill?.acc || 1) * (bot.hp < 40 ? 0.8 : 1) * clamp(1.15 - threat.d / 1200, 0.55, 1.1);
  if (bot.fire(game, a, acc)) {
    const sniper = w.def.id === 'sniper' || w.def.id === 'dmr';
    const lmg = w.def.id === 'lmg' || w.def.id === 'minigun';
    bot.firePause = w.def.burst
      ? rand(0.5, 0.9)
      : sniper ? rand(1.7, 3.0)
        : lmg ? rand(0.9, 1.7)
          : rand(0.85, 1.8);
    bot.firePause *= 1.1 - (bot.skill?.aggro || 1) * 0.12;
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
  decideGoalRaw(bot, game);
  leashToPlayer(bot, game);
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
  let item = nearestWeaponItem(bot, game, weaponValue(bot), unarmed ? 1500 : 640);
  if (item && leader && dist(leader.x, leader.y, item.x, item.y) > 620) item = null;
  if (item) {
    bot.lootGoal = item;
    bot.goal = item;
    bot.goalT = 2.5;
    return;
  }

  // Stock up on wood for walls when nothing else is pressing.
  if (bot.wood < WALL_COST) {
    const tree = bot.chopTree && !bot.chopTree.dead ? bot.chopTree : game.nearestTree(bot.x, bot.y, 300);
    if (tree && (!leader || dist(leader.x, leader.y, tree.x, tree.y) < 560)) {
      bot.chopTree = tree;
      bot.goal = tree;
      bot.goalT = rand(3, 5);
      return;
    }
  }

  const chest = nearestChestForBot(bot, game);
  if (chest && bot.weaponCount() < 4 && (!leader || dist(leader.x, leader.y, chest.x, chest.y) < 560)) {
    bot.goal = chest;
    bot.goalT = 3;
    return;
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

  // Hunt the closest enemy once the early loot phase is over. In a small
  // final circle bots sweep the whole zone so matches cannot stall.
  const shrinking = game.storm.radius < 700;
  const aggro = bot.skill?.aggro || 1;
  if ((game.time > 35 / aggro || shrinking) && bot.weapon) {
    const prey = nearestEnemyAny(bot, game, shrinking ? 3200 : 1050 * aggro);
    if (prey) {
      bot.goal = { x: prey.x + rand(90, -90), y: prey.y + rand(90, -90) };
      bot.goalT = rand(2.4, 4.5);
      return;
    }
  }

  const s = game.storm;
  if (leader) {
    const back = leader.aim + Math.PI;
    bot.goal = {
      x: clamp(leader.x + Math.cos(back) * 80, 200, game.world.size - 200),
      y: clamp(leader.y + Math.sin(back) * 80, 200, game.world.size - 200),
    };
    bot.goalT = rand(3, 6);
    return;
  }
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

function nearestWeaponItem(bot, game, curValue, radius = 640) {
  let best = null, bestScore = -Infinity;
  const want = bot.hp < 88 || bot.shield < 70 || bot.heals < 3;
  for (const it of game.items) {
    if (it.taken) continue;
    const d = dist(bot.x, bot.y, it.x, it.y);
    if (d > radius) continue;
    let score = -d * 0.012;
    if (it.kind === 'weapon') {
      const v = weaponValueOf(it.weap);
      if (v <= curValue && bot.weapon) continue;
      score += v * 2.2;
    } else if (it.kind === 'heal') {
      if (!want) continue;
      score += 2.4;
    } else if (it.kind === 'ammo') {
      if (bot.weapon && it.ammo !== bot.weapon.def.ammo && !bot.weapons.some((w) => w && w.def.ammo === it.ammo)) continue;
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
