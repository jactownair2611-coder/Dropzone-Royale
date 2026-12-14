// Local bot AI upgrades layered on the last good full bot module (f0ce0a0c).
// Goals: squadmates keep distance & stop when close; follow the player;
// 50v50 independent adaptive roles; smarter storm/driving (no reverse thrash);
// non-predictable priority; harder overall combat feel.
import {
  updateBot as baseUpdateBot,
  updateNpc as baseUpdateNpc,
} from 'https://cdn.jsdelivr.net/gh/jactownair2611-coder/Dropzone-Royale@f0ce0a0c/js/bots.js';

function dist(ax, ay, bx, by) {
  const dx = ax - bx, dy = ay - by;
  return Math.hypot(dx, dy);
}

function ensureLeaderHook(game) {
  if (game._dzLeaderHook) return;
  game._dzLeaderHook = true;
  const prev = typeof game.leaderFor === 'function' ? game.leaderFor.bind(game) : null;
  // Human is always the squad/duo leader so teammates follow the player, not another bot.
  game.leaderFor = (team) => {
    const p = game.player;
    if (p && p.alive && !p.downed && p.team === team) return p;
    return prev ? prev(team) : null;
  };
}

// ---- Roles (independent for 50v50 / large teams) ----
function assignRole(bot, game) {
  const bigTeam = game.mode === 'brawl' || (game.teamSize && game.teamSize > 4);
  if (!bigTeam) {
    // Duo / Squad: everyone bodyguards the player (or their team leader).
    bot.aiRole = 'bodyguard';
    return;
  }
  if (bot.aiRole && game.time < (bot.roleUntil || 0)) return;

  const roll = Math.random();
  const isAlly = bot.team === game.player?.team;

  if (isAlly) {
    // Only a minority of 50v50 allies stick to the player.
    bot.aiRole = roll < 0.14 ? 'bodyguard'
      : roll < 0.34 ? 'flank'
      : roll < 0.58 ? 'loot'
      : roll < 0.78 ? 'hold'
      : 'roam';
  } else {
    // Enemy big-team bots are fully independent.
    bot.aiRole = roll < 0.22 ? 'flank'
      : roll < 0.48 ? 'loot'
      : roll < 0.72 ? 'hold'
      : 'roam';
  }
  // Roles re-roll on staggered timers so the squad does not all change at once.
  bot.roleUntil = game.time + (14 + Math.random() * 32 + (bot.id % 7));
}

// ---- Non-predictable priority (combat / loot / storm / squad) ----
function rollPriority(bot, game) {
  if (bot._prioUntil && game.time < bot._prioUntil) return bot._prio;
  // Weighted random that shifts over time. Storm urgency overrides.
  const s = game.storm;
  let stormUrgency = 0;
  if (s) {
    const d = dist(bot.x, bot.y, s.cx, s.cy);
    if (d > s.radius - 120) stormUrgency = 3;
    else if (d > s.radius - 280) stormUrgency = 1.4;
  }
  const underFire = !!(bot.target && bot.target.alive);
  const lowHp = (bot.hp || 100) < 40;

  const weights = {
    combat: underFire ? 3.2 : 1.0 + (bot.skill?.aggro || 1) * 0.4,
    loot: underFire ? 0.3 : 1.5,
    storm: stormUrgency,
    squad: lowHp ? 1.8 : 0.9,
    heal: lowHp ? 2.4 : 0.2,
  };
  // Jitter so two bots in the same situation do not always pick the same thing.
  const keys = Object.keys(weights);
  let total = 0;
  const scored = keys.map((k) => {
    const j = 0.55 + Math.random() * 0.9;
    const v = weights[k] * j;
    total += v;
    return { k, v };
  });
  let r = Math.random() * total;
  let pick = 'loot';
  for (const row of scored) {
    r -= row.v;
    if (r <= 0) { pick = row.k; break; }
  }
  bot._prio = pick;
  bot._prioUntil = game.time + (2.5 + Math.random() * 4.5);
  return pick;
}

// ---- Follow spacing: keep distance, stop when close ----
function applyFollowSpacing(bot, game) {
  const p = game.player;
  if (!p || bot === p || bot.team !== p.team || !bot.isBot) return;
  // Only bodyguards (or duo/squad mates) stick tightly.
  if (bot.aiRole && bot.aiRole !== 'bodyguard') return;

  if (!bot.follow || game.time > bot.follow.until) {
    bot.follow = {
      ang: (Math.random() - 0.5) * 2.4,
      r: 155 + Math.random() * 75,       // preferred orbit radius
      slack: 45 + Math.random() * 55,
      stopAt: 118 + Math.random() * 40,  // hard stop distance
      until: game.time + 5 + Math.random() * 7,
    };
  }

  const d = dist(bot.x, bot.y, p.x, p.y);
  const sp = Math.hypot(p.vx || 0, p.vy || 0);

  // Player nearly still and bot already close → fully stop crowding.
  if (sp < 42 && d < bot.follow.stopAt) {
    bot.vx *= 0.22;
    bot.vy *= 0.22;
    bot.following = false;
    bot.moveScale = 0;
    // Clear any cohesion / follow goal that would path into the player.
    if (bot.goal && !bot.goal.storm && !bot.goal.drive) {
      const gd = dist(bot.goal.x, bot.goal.y, p.x, p.y);
      if (gd < bot.follow.stopAt + 30) {
        bot.goal = null;
        bot.goalT = 0;
      }
    }
    return;
  }

  // Soft damp when inside the preferred ring so they ease off instead of orbiting.
  if (d < bot.follow.r * 0.72 && sp < 70) {
    bot.vx *= 0.55;
    bot.vy *= 0.55;
    if (bot.moveScale == null || bot.moveScale > 0.45) bot.moveScale = 0.45;
  }
}

// ---- Storm + driving: never reverse into the storm, force safe-zone goals ----
function applyStormDriving(bot, game) {
  const car = bot.car;
  const s = game.storm;
  if (!s) return;

  const px = bot.x, py = bot.y;
  const cd = dist(px, py, s.cx, s.cy);
  const deep = cd > s.radius - 90;
  const edge = cd > s.radius - 220;

  if (car) {
    // Deep in storm while driving: force a goal toward the *next* safe center and
    // kill reverse thrashing.
    if (deep || edge) {
      const zcx = (s.state === 'shrink' && s.tx != null) ? s.tx : s.cx;
      const zcy = (s.state === 'shrink' && s.ty != null) ? s.ty : s.cy;
      const jitter = 60 + Math.random() * 90;
      bot.goal = {
        x: zcx + (Math.random() - 0.5) * jitter,
        y: zcy + (Math.random() - 0.5) * jitter,
        drive: true,
        storm: true,
      };
      bot.goalT = Math.max(bot.goalT || 0, 5);
      // Prevent the base AI from flipping into reverse while storm-exposed.
      if ((bot.carStuck || 0) >= 1) bot.carStuck = 0;
      // If we have been stuck for a long time inside the storm, bail out of the car.
      bot._stormCarStuck = (bot._stormCarStuck || 0) + 0.016;
      if (bot._stormCarStuck > 3.5 && typeof game.exitCar === 'function') {
        game.exitCar(bot);
        bot.carCd = 5;
        bot._stormCarStuck = 0;
      }
    } else {
      bot._stormCarStuck = 0;
    }
  } else if (deep) {
    // On foot deep in storm: override goal toward safe zone.
    const zcx = (s.state === 'shrink' && s.tx != null) ? s.tx : s.cx;
    const zcy = (s.state === 'shrink' && s.ty != null) ? s.ty : s.cy;
    bot.goal = {
      x: zcx + (Math.random() - 0.5) * 100,
      y: zcy + (Math.random() - 0.5) * 100,
      storm: true,
      sprint: true,
    };
    bot.goalT = Math.max(bot.goalT || 0, 3.5);
  }
}

// ---- Role goals for non-bodyguard bots (50v50 independence) ----
function applyRoleGoals(bot, game) {
  if (!bot.aiRole || bot.aiRole === 'bodyguard') return;
  if (bot.target && bot.target.alive) return; // combat always wins
  if (bot.goalT > 0 && bot.goal && (bot.goal.storm || bot.goal.drive)) return;

  const prio = rollPriority(bot, game);
  // If priority says combat or heal, leave goal alone so base AI can handle it.
  if (prio === 'combat' || prio === 'heal') return;

  const w = game.world;
  if (!w) return;

  if (bot.aiRole === 'loot' || prio === 'loot') {
    const chest = game.nearestChest?.(bot.x, bot.y, 1000);
    if (chest) {
      bot.goal = { x: chest.x, y: chest.y };
      bot.goalT = 7 + Math.random() * 4;
      return;
    }
    // Fall through to POI if no chest nearby.
  }

  if (bot.aiRole === 'hold' || bot.aiRole === 'roam' || bot.aiRole === 'flank' || prio === 'squad') {
    const pois = w.pois;
    if (pois && pois.length) {
      // Sticky POI pick so they do not thrash between points every frame.
      if (bot._poiIdx == null || game.time > (bot._poiUntil || 0)) {
        bot._poiIdx = (bot.id + Math.floor(Math.random() * pois.length)) % pois.length;
        bot._poiUntil = game.time + 10 + Math.random() * 16;
      }
      const poi = pois[bot._poiIdx % pois.length];
      const spread = bot.aiRole === 'hold' ? 140 : bot.aiRole === 'flank' ? 380 : 280;
      bot.goal = {
        x: poi.x + (Math.random() - 0.5) * spread,
        y: poi.y + (Math.random() - 0.5) * spread,
      };
      bot.goalT = bot.aiRole === 'hold' ? 12 + Math.random() * 6 : 8 + Math.random() * 5;
    }
  }
}

// ---- Slight aggression / reaction boost so skill tiers matter more ----
function applyDifficultyTweaks(bot, game) {
  if (!bot.isBot || !bot.skill) return;
  // Veterans and elites react a bit faster and hold aggro longer.
  const id = bot.skill.id;
  if (id === 'veteran' || id === 'elite') {
    if (bot.reactT > 0) bot.reactT *= id === 'elite' ? 0.72 : 0.85;
  }
  // Recruits are a bit more hesitant so the tier spread is noticeable.
  if (id === 'recruit' && bot.reactT != null && bot.reactT < 0.12) {
    bot.reactT = 0.12 + Math.random() * 0.08;
  }
}

export function updateBot(bot, game, dt) {
  if (!bot || !game) return baseUpdateBot(bot, game, dt);
  ensureLeaderHook(game);

  if (bot.isBot && bot.alive && !bot.downed) {
    assignRole(bot, game);
    applyStormDriving(bot, game);
    applyRoleGoals(bot, game);
    applyDifficultyTweaks(bot, game);
  }

  baseUpdateBot(bot, game, dt);

  if (bot.isBot && bot.alive && !bot.downed) {
    applyFollowSpacing(bot, game);
  }
}

export function updateNpc(bot, game, dt) {
  return baseUpdateNpc(bot, game, dt);
}
