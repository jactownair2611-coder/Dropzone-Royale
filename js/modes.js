// Extra offline modes + multiplayer start reliability.
// Modes:
//   survival — wave defense with your squad vs zombie rushes (hard rewards)
//   wildcard — contest map objectives for score, XP, rank XP
//
// Hooks Game after main.js exposes window.__game. Menu cards are injected
// into #modeRow so Deploy works offline.

import { profile } from './meta.js';

const SURVIVAL = {
  id: 'survival',
  name: 'Survival',
  teamSize: 4,
  blurb: 'Squad up. Survive zombie waves for tough rewards',
  casual: true,
  waves: 12,
  waveBase: 6,
  waveScale: 1.35,
};

const WILDCARD = {
  id: 'wildcard',
  name: 'Wildcard',
  teamSize: 4,
  blurb: 'Battle for map objectives. Rewards + XP + rank XP',
  casual: true,
  objectives: 5,
  holdSeconds: 18,
  matchSeconds: 480,
};

function el(id) { return document.getElementById(id); }

function ensureModeCards() {
  const row = el('modeRow');
  if (!row || row._modesInjected) return;
  row._modesInjected = true;

  const mk = (mode, sub, tag) => {
    const b = document.createElement('button');
    b.className = 'mode-card';
    b.dataset.mode = mode;
    b.innerHTML = `<span class="mode-name">${mode === 'survival' ? 'Survival' : 'Wildcard'}</span>
      <span class="mode-sub">${sub}</span>
      <span class="mode-tag">${tag}</span>`;
    return b;
  };

  row.appendChild(mk('survival', SURVIVAL.blurb, 'Squad waves'));
  row.appendChild(mk('wildcard', WILDCARD.blurb, 'Objectives'));

  row.addEventListener('click', (e) => {
    const card = e.target.closest('.mode-card');
    if (!card || !card.dataset.mode) return;
    const mode = card.dataset.mode;
    if (mode !== 'survival' && mode !== 'wildcard') return;
    for (const c of row.querySelectorAll('.mode-card')) c.classList.toggle('active', c === card);
    window.__dzSelectedMode = mode;
    const bots = el('menuBots');
    if (bots) bots.textContent = mode === 'survival' ? 'waves' : 'objectives';
  }, true);
}

function wireDeployBridge() {
  const btn = el('playBtn');
  if (!btn || btn._modesWired) return;
  btn._modesWired = true;
  btn.addEventListener('click', () => {
    const mode = window.__dzSelectedMode;
    if (mode !== 'survival' && mode !== 'wildcard') return;
    setTimeout(() => {
      const g = window.__game;
      if (!g) return;
      if (g.mode === mode && g._modeExtra) return;
      forceLocalMode(mode);
    }, 0);
  }, true);
}

function forceLocalMode(mode) {
  const g = window.__game;
  if (!g || typeof g.newMatch !== 'function') return;
  const skin = profile && typeof profile.skin === 'function' ? profile.skin() : null;
  const opts = {
    glider: profile && profile.gliderDef ? profile.gliderDef() : null,
    tool: profile && profile.pickaxeDef ? profile.pickaxeDef() : null,
    ranked: false,
    rankIdx: profile && profile.rankIdx ? profile.rankIdx() : 0,
    crown: !!(profile && profile.crown),
  };
  const base = mode === 'survival' || mode === 'wildcard' ? 'squad' : mode;
  g.newMatch(base, skin, opts);
  g.mode = mode;
  initModeRuntime(g, mode);
  if (window.__renderer && typeof window.__renderer.buildWorld === 'function') {
    window.__renderer.buildWorld(g.world);
  }
  el('menu')?.classList.add('hidden');
  el('hud')?.classList.remove('hidden');
  el('endScreen')?.classList.add('hidden');
}

function initModeRuntime(game, mode) {
  game._modeExtra = { id: mode, t: 0, wave: 0, score: 0, objs: [], done: false };

  if (mode === 'survival') {
    game._modeExtra.wave = 0;
    game._modeExtra.nextWaveAt = game.time + 8;
    game._modeExtra.zombies = [];
    game.toast?.('Survival: hold out against zombie waves with your squad');
  }

  if (mode === 'wildcard') {
    const pois = (game.world && game.world.pois) || [];
    const picks = [];
    const pool = pois.length ? pois.slice() : [
      { x: game.world.size * 0.3, y: game.world.size * 0.3 },
      { x: game.world.size * 0.7, y: game.world.size * 0.3 },
      { x: game.world.size * 0.5, y: game.world.size * 0.5 },
      { x: game.world.size * 0.3, y: game.world.size * 0.7 },
      { x: game.world.size * 0.7, y: game.world.size * 0.7 },
    ];
    while (picks.length < WILDCARD.objectives && pool.length) {
      const i = Math.floor(Math.random() * pool.length);
      picks.push(pool.splice(i, 1)[0]);
    }
    game._modeExtra.objs = picks.map((p, i) => ({
      id: i, x: p.x, y: p.y, r: 220, owner: -1, hold: 0, score: 0,
    }));
    game._modeExtra.endsAt = game.time + WILDCARD.matchSeconds;
    game.toast?.('Wildcard: capture and hold the marked zones');
  }
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function tickSurvival(game, dt) {
  const ex = game._modeExtra;
  if (!ex || ex.done) return;
  ex.t += dt;

  const zeds = (game.actors || []).filter((a) => a && a.isBot && a._zombie && a.alive && !a.downed);
  ex.zombies = zeds;

  if (ex.wave >= SURVIVAL.waves && zeds.length === 0) {
    ex.done = true;
    game.over = true;
    game.won = true;
    grantSurvivalRewards(ex.wave);
    game.toast?.('Survival cleared — rewards granted');
    return;
  }

  if (game.time >= ex.nextWaveAt && zeds.length === 0 && ex.wave < SURVIVAL.waves) {
    ex.wave += 1;
    const count = Math.round(SURVIVAL.waveBase * Math.pow(SURVIVAL.waveScale, ex.wave - 1));
    spawnZombieWave(game, count, ex.wave);
    ex.nextWaveAt = game.time + 14 + ex.wave * 1.5;
    game.toast?.(`Wave ${ex.wave} / ${SURVIVAL.waves} — ${count} incoming`);
  }

  const p = game.player;
  const mates = (game.actors || []).filter((a) => a && a.team === p?.team && (a.alive || a.downed));
  const living = mates.filter((a) => a.alive && !a.downed);
  if (p && !p.alive && living.length === 0) {
    ex.done = true;
    game.over = true;
    game.won = false;
    grantSurvivalRewards(Math.max(0, ex.wave - 1));
  }
}

function spawnZombieWave(game, count, wave) {
  const p = game.player;
  if (!p || !game.world) return;
  const Actor = p.constructor;
  const S = game.world.size;
  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const rad = 900 + Math.random() * 700 + wave * 20;
    let x = p.x + Math.cos(ang) * rad;
    let y = p.y + Math.sin(ang) * rad;
    x = Math.max(80, Math.min(S - 80, x));
    y = Math.max(80, Math.min(S - 80, y));
    try {
      const z = new Actor({
        id: 8000 + wave * 100 + i,
        name: `Zed-${wave}-${i + 1}`,
        isBot: true,
        x, y,
        team: 777,
        preset: null,
      });
      z._zombie = true;
      z.state = 'ground';
      z.alt = 0;
      z.hp = 70 + wave * 8;
      z.maxHp = z.hp;
      z.shield = 0;
      z.alive = true;
      z.goal = { x: p.x, y: p.y, sprint: true };
      z.goalT = 30;
      z.aiRole = 'roam';
      if (z.skill) {
        z.skill = { ...z.skill, aggro: 2.2, acc: 0.7 + wave * 0.03, react: 0.5 };
      }
      game.actors.push(z);
    } catch (_) { /* Actor shape may differ */ }
  }
}

function grantSurvivalRewards(wavesCleared) {
  if (!profile) return;
  const coins = Math.max(0, Math.round(wavesCleared * 6 + (wavesCleared >= SURVIVAL.waves ? 40 : 0)));
  const xp = Math.round(wavesCleared * 55 + (wavesCleared >= SURVIVAL.waves ? 280 : 0));
  profile.coins = (profile.coins || 0) + coins;
  profile.xp = (profile.xp || 0) + xp;
  if (typeof profile.grantUpToTier === 'function') profile.grantUpToTier(profile.tier());
  if (typeof profile.save === 'function') profile.save();
  const c = el('coinCount');
  if (c) c.textContent = String(profile.coins || 0);
}

function tickWildcard(game, dt) {
  const ex = game._modeExtra;
  if (!ex || ex.done) return;
  ex.t += dt;

  const actors = game.actors || [];
  for (const o of ex.objs) {
    let bestTeam = -1;
    let bestN = 0;
    const counts = new Map();
    for (const a of actors) {
      if (!a || !a.alive || a.downed || a.state === 'bus' || a.state === 'fall') continue;
      if (dist(a.x, a.y, o.x, o.y) > o.r) continue;
      const n = (counts.get(a.team) || 0) + 1;
      counts.set(a.team, n);
      if (n > bestN) { bestN = n; bestTeam = a.team; }
    }
    let contested = false;
    if (bestTeam >= 0) {
      let ties = 0;
      for (const n of counts.values()) if (n === bestN) ties++;
      contested = ties > 1;
    }
    if (bestTeam >= 0 && !contested) {
      if (o.owner === bestTeam) {
        o.hold += dt;
        if (o.hold >= WILDCARD.holdSeconds) {
          o.score += 1;
          o.hold = 0;
          if (bestTeam === game.player?.team) {
            ex.score += 1;
            game.toast?.(`Objective held · team score ${ex.score}`);
          }
        }
      } else {
        o.owner = bestTeam;
        o.hold = 0;
      }
    } else {
      o.hold = Math.max(0, o.hold - dt * 0.5);
    }
  }

  if (!ex._hudT || game.time > ex._hudT) {
    ex._hudT = game.time + 2.5;
    const owned = ex.objs.filter((o) => o.owner === game.player?.team).length;
    const storm = el('stormLabel');
    if (storm) storm.textContent = `Wildcard · score ${ex.score} · zones ${owned}/${ex.objs.length}`;
  }

  if (game.time >= ex.endsAt) {
    ex.done = true;
    game.over = true;
    const teamScores = new Map();
    for (const o of ex.objs) {
      if (o.owner >= 0) teamScores.set(o.owner, (teamScores.get(o.owner) || 0) + o.score);
    }
    let top = -1, topScore = -1;
    for (const [t, s] of teamScores) if (s > topScore) { topScore = s; top = t; }
    game.won = top === game.player?.team && topScore > 0;
    grantWildcardRewards(ex.score, !!game.won);
    game.toast?.(game.won ? 'Wildcard victory' : 'Wildcard over');
  }
}

function grantWildcardRewards(score, won) {
  if (!profile) return;
  const coins = Math.max(0, Math.round(score * 4 + (won ? 18 : 0)));
  const xp = Math.round(score * 40 + (won ? 160 : 40));
  const rankXp = Math.round(score * 12 + (won ? 60 : 10));
  profile.coins = (profile.coins || 0) + coins;
  profile.xp = (profile.xp || 0) + xp;
  if (typeof profile.addRankXp === 'function') profile.addRankXp(rankXp);
  else profile.rankXp = (profile.rankXp || 0) + rankXp;
  if (typeof profile.grantUpToTier === 'function') profile.grantUpToTier(profile.tier());
  if (typeof profile.save === 'function') profile.save();
  const c = el('coinCount');
  if (c) c.textContent = String(profile.coins || 0);
}

function patchGameLoop(game) {
  if (!game || game._modesPatched) return;
  game._modesPatched = true;
  const origUpdate = game.update?.bind(game);
  if (!origUpdate) return;
  game.update = function (dt) {
    const r = origUpdate(dt);
    const ex = this._modeExtra;
    if (ex && !ex.done && !this.netMode) {
      if (ex.id === 'survival') tickSurvival(this, dt);
      if (ex.id === 'wildcard') tickWildcard(this, dt);
    }
    if (ex && ex.id === 'survival' && this.player) {
      for (const a of this.actors || []) {
        if (a && a._zombie && a.alive) {
          a.goal = { x: this.player.x, y: this.player.y, sprint: true };
          a.goalT = 5;
          a.target = this.player;
        }
      }
    }
    return r;
  };
}

function patchMultiplayer() {
  if (window._dzMpPatch) return;
  window._dzMpPatch = true;

  const findBtn = el('findBtn');
  if (findBtn && !findBtn._dzMp) {
    findBtn._dzMp = true;
    findBtn.addEventListener('click', () => {
      setTimeout(async () => {
        try {
          const net = (await import('./net.js')).net;
          if (!net) return;
          if (net.state && (net.state.queue || net.state.match) && !net.active) {
            if (!net.ws && !net.polling) {
              const msg = el('onlineMsg');
              if (msg) msg.textContent = 'Connecting to match servers…';
            }
          }
          const r = await net.api('/api/servers');
          if (!r.ok) {
            const msg = el('onlineMsg');
            if (msg) {
              msg.textContent = r.offline
                ? 'Online servers are unreachable. Party queue needs the live API — try again later, or play offline Deploy.'
                : (r.error || 'Could not reach multiplayer servers');
              msg.classList.add('warn');
            }
          }
        } catch (_) { /* ignore */ }
      }, 400);
    });
  }

  setInterval(async () => {
    try {
      const netMod = await import('./net.js');
      const net = netMod.net;
      if (!net || !net.account || net.active) return;
      const st = net.state;
      if (st && st.match && !net.ws && !net.polling) {
        window.dispatchEvent(new CustomEvent('dz-need-join'));
      }
    } catch (_) { /* ignore */ }
  }, 3000);
}

function boot() {
  ensureModeCards();
  wireDeployBridge();
  patchMultiplayer();

  const tryPatch = () => {
    if (window.__game) patchGameLoop(window.__game);
  };
  tryPatch();
  let n = 0;
  const id = setInterval(() => {
    n++;
    tryPatch();
    if (n > 100) clearInterval(id);
  }, 50);

  window.__dzForceMode = forceLocalMode;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
