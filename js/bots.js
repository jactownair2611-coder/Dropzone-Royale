// Local bot AI upgrades layered on the last good full bot module.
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

function assignRole(bot, game) {
  const bigTeam = game.mode === 'brawl' || (game.teamSize && game.teamSize > 4);
  if (!bigTeam) {
    bot.aiRole = 'bodyguard';
    return;
  }
  if (bot.aiRole && game.time < (bot.roleUntil || 0)) return;
  const roll = Math.random();
  // Only a minority of 50v50 allies bodyguard the player.
  if (bot.team === game.player?.team) {
    bot.aiRole = roll < 0.16 ? 'bodyguard'
      : roll < 0.38 ? 'flank'
      : roll < 0.62 ? 'loot'
      : roll < 0.82 ? 'hold'
      : 'roam';
  } else {
    bot.aiRole = roll < 0.25 ? 'flank'
      : roll < 0.55 ? 'loot'
      : roll < 0.78 ? 'hold'
      : 'roam';
  }
  bot.roleUntil = game.time + (12 + Math.random() * 28);
}

function applyFollowSpacing(bot, game) {
  const p = game.player;
  if (!p || bot === p || bot.team !== p.team || !bot.isBot) return;
  if (bot.aiRole && bot.aiRole !== 'bodyguard') return;

  // Preferred spacing around the player.
  if (!bot.follow || game.time > bot.follow.until) {
    bot.follow = {
      ang: (Math.random() - 0.5) * 2.2,
      r: 150 + Math.random() * 70,
      slack: 40 + Math.random() * 50,
      stopAt: 115 + Math.random() * 35,
      until: game.time + 5 + Math.random() * 6,
    };
  }

  const d = dist(bot.x, bot.y, p.x, p.y);
  const sp = Math.hypot(p.vx || 0, p.vy || 0);
  // If player is nearly still and bot is close enough, stop crowding.
  if (sp < 40 && d < bot.follow.stopAt) {
    bot.vx *= 0.35;
    bot.vy *= 0.35;
    bot.following = false;
    bot.moveScale = 0;
  }
}

function applyStormDriving(bot, game) {
  const car = bot.car;
  const s = game.storm;
  if (!car || !s) return;
  const cd = dist(car.x, car.y, s.cx, s.cy);
  // If deep in the storm, force a goal toward the safe zone and prevent reverse thrashing.
  if (cd > s.radius - 90) {
    const zcx = (s.state === 'shrink' && s.tx != null) ? s.tx : s.cx;
    const zcy = (s.state === 'shrink' && s.ty != null) ? s.ty : s.cy;
    bot.goal = { x: zcx + (Math.random() - 0.5) * 80, y: zcy + (Math.random() - 0.5) * 80, drive: true };
    bot.goalT = Math.max(bot.goalT || 0, 4);
    // Discourage prolonged reverse while storm-exposed.
    if ((bot.carStuck || 0) >= 1) bot.carStuck = 0;
  }
}

function applyRoleGoals(bot, game) {
  if (!bot.aiRole || bot.aiRole === 'bodyguard') return;
  if (bot.target && bot.target.alive) return; // combat first
  if (bot.goalT > 0 && bot.goal) return;

  const w = game.world;
  if (!w) return;
  if (bot.aiRole === 'loot') {
    const chest = game.nearestChest?.(bot.x, bot.y, 900);
    if (chest) {
      bot.goal = { x: chest.x, y: chest.y };
      bot.goalT = 8;
      return;
    }
  }
  if (bot.aiRole === 'hold' || bot.aiRole === 'roam' || bot.aiRole === 'flank') {
    const poi = w.pois && w.pois.length ? w.pois[(bot.id + (bot._poiPick || 0)) % w.pois.length] : null;
    if (poi) {
      bot._poiPick = (bot._poiPick || 0) + 1;
      const spread = bot.aiRole === 'hold' ? 120 : 320;
      bot.goal = {
        x: poi.x + (Math.random() - 0.5) * spread,
        y: poi.y + (Math.random() - 0.5) * spread,
      };
      bot.goalT = bot.aiRole === 'hold' ? 14 : 10;
    }
  }
}

export function updateBot(bot, game, dt) {
  if (!bot || !game) return baseUpdateBot(bot, game, dt);
  ensureLeaderHook(game);
  if (bot.isBot && bot.alive && !bot.downed) {
    assignRole(bot, game);
    applyStormDriving(bot, game);
    applyRoleGoals(bot, game);
  }
  baseUpdateBot(bot, game, dt);
  if (bot.isBot && bot.alive && !bot.downed) {
    applyFollowSpacing(bot, game);
  }
}

export function updateNpc(bot, game, dt) {
  return baseUpdateNpc(bot, game, dt);
}
