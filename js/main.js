import { clamp, dist, angleTo, rand, formatTime, TAU } from './util.js';
import { Game } from './game.js';
import { Renderer } from './render.js';
import { Sfx } from './audio.js';
import { RARITIES, weaponLabel, AMMO } from './weapons.js';

const canvas = document.getElementById('game');
const mini = document.getElementById('minimap');
const renderer = new Renderer(canvas, mini);
const sfx = new Sfx();
const game = new Game(sfx);

const el = (id) => document.getElementById(id);
const ui = {
  hud: el('hud'), menu: el('menu'), end: el('endScreen'), pause: el('pauseScreen'),
  stormLabel: el('stormLabel'), stormPill: el('stormPill'), aliveCount: el('aliveCount'),
  killfeed: el('killfeed'), shieldFill: el('shieldFill'), shieldText: el('shieldText'),
  healthFill: el('healthFill'), healthText: el('healthText'), stormTag: el('stormTag'),
  slots: [...document.querySelectorAll('#weaponbar .slot')],
  bandage: el('bandageCount'), potion: el('potionCount'), medkit: el('medkitCount'),
  dropHint: el('dropHint'), prompt: el('prompt'), promptText: el('promptText'),
  toast: el('toast'), crosshair: el('crosshair'), debug: el('debug'),
  endTitle: el('endTitle'), endSub: el('endSub'), endKills: el('endKills'),
  endPlace: el('endPlace'), endDamage: el('endDamage'), endCard: el('endCard'),
  menuBots: el('menuBots'), hintbar: el('hintbar'), killCount: el('killCount'),
};

const input = {
  keys: new Set(),
  mouse: { x: 0, y: 0, down: false },
  touchMove: null,
  touchAim: null,
};

let phase = 'menu';
let paused = false;
let last = performance.now();
let acc = 0;
let fps = 60;
let fpsAcc = 0, fpsFrames = 0;

// ---------------------------------------------------------------- match flow
function startMatch() {
  game.newMatch(39);
  renderer.buildWorld(game.world);
  phase = 'playing';
  paused = false;
  ui.menu.classList.add('hidden');
  ui.end.classList.add('hidden');
  ui.pause.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  ui.killfeed.innerHTML = '';
  sfx.init();
  sfx.resume();
  sfx.bus();
  game.toastT = 0;
  last = performance.now();
}

function endMatch() {
  if (phase === 'end') return;
  phase = 'end';
  const p = game.player;
  const won = game.won;
  ui.endTitle.textContent = won ? 'Victory' : 'Eliminated';
  ui.endSub.textContent = won
    ? 'You outlasted every bot on the island'
    : `Placed #${p.place || game.aliveCount() + 1} of 40`;
  ui.endKills.textContent = String(p.kills);
  ui.endPlace.textContent = `#${p.place || game.aliveCount() + 1}`;
  ui.endDamage.textContent = String(Math.round(p.damage));
  ui.endCard.classList.toggle('lose', !won);
  ui.endCard.classList.toggle('win', won);
  ui.end.classList.remove('hidden');
  ui.crosshair.style.display = 'none';
}

function toMenu() {
  phase = 'menu';
  paused = false;
  ui.menu.classList.remove('hidden');
  ui.end.classList.add('hidden');
  ui.pause.classList.add('hidden');
  ui.hud.classList.add('hidden');
  ui.crosshair.style.display = 'none';
  sfx.setStorm(0);
}

function togglePause() {
  if (phase !== 'playing') return;
  paused = !paused;
  ui.pause.classList.toggle('hidden', !paused);
  ui.crosshair.style.display = paused ? 'none' : 'block';
  if (!paused) last = performance.now();
}

// ---------------------------------------------------------------- input
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
  if (phase === 'menu' && (k === 'enter' || k === ' ')) { startMatch(); return; }
  if (k === 'escape') {
    if (phase === 'end') return;
    if (phase === 'playing') togglePause();
    return;
  }
  if (k === 'm') { sfx.setMuted(!sfx.muted); game.toast(sfx.muted ? 'Muted' : 'Sound on'); return; }
  if (phase !== 'playing' || paused) return;
  input.keys.add(k);
  const p = game.player;
  if (k === ' ') {
    if (p.state === 'bus') {
      game.dropFromBus(p);
      game.bus.t = game.bus.t;
      game.toast('Parachute out');
    }
  }
  if (k === 'r') p.startReload();
  if (k === '1') p.switchTo(0);
  if (k === '2') p.switchTo(1);
  if (k === 'h') p.startHeal('bandage', game);
  if (k === 'j') p.startHeal('potion', game);
  if (k === 'k') p.startHeal('medkit', game);
  if (k === 'e') {
    const c = game.nearestChest(p.x, p.y, 56);
    if (c) game.openChest(c, p);
  }
});

window.addEventListener('keyup', (e) => {
  input.keys.delete(e.key.toLowerCase());
});

canvas.addEventListener('mousemove', (e) => {
  input.mouse.x = e.clientX;
  input.mouse.y = e.clientY;
});

canvas.addEventListener('mousedown', (e) => {
  if (phase !== 'playing' || paused) return;
  sfx.resume();
  input.mouse.down = true;
  input.mouse.x = e.clientX;
  input.mouse.y = e.clientY;
});

window.addEventListener('mouseup', () => { input.mouse.down = false; });
window.addEventListener('blur', () => { input.mouse.down = false; input.keys.clear(); });
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// Touch: left half drags a stick for movement, right half aims and fires.
canvas.addEventListener('touchstart', (e) => {
  if (phase !== 'playing' || paused) return;
  sfx.resume();
  for (const t of e.changedTouches) {
    if (t.clientX < window.innerWidth * 0.45) {
      input.touchMove = { id: t.identifier, ox: t.clientX, oy: t.clientY, dx: 0, dy: 0 };
    } else {
      input.touchAim = { id: t.identifier, x: t.clientX, y: t.clientY };
      input.mouse.x = t.clientX;
      input.mouse.y = t.clientY;
      input.mouse.down = true;
    }
  }
}, { passive: true });

canvas.addEventListener('touchmove', (e) => {
  for (const t of e.changedTouches) {
    if (input.touchMove && t.identifier === input.touchMove.id) {
      const dx = t.clientX - input.touchMove.ox;
      const dy = t.clientY - input.touchMove.oy;
      const m = Math.hypot(dx, dy) || 1;
      const cap = Math.min(1, m / 60);
      input.touchMove.dx = (dx / m) * cap;
      input.touchMove.dy = (dy / m) * cap;
    }
    if (input.touchAim && t.identifier === input.touchAim.id) {
      input.mouse.x = t.clientX;
      input.mouse.y = t.clientY;
    }
  }
}, { passive: true });

const endTouch = (e) => {
  for (const t of e.changedTouches) {
    if (input.touchMove && t.identifier === input.touchMove.id) input.touchMove = null;
    if (input.touchAim && t.identifier === input.touchAim.id) { input.touchAim = null; input.mouse.down = false; }
  }
};
canvas.addEventListener('touchend', endTouch, { passive: true });
canvas.addEventListener('touchcancel', endTouch, { passive: true });

// ---------------------------------------------------------------- player step
function stepPlayer(dt) {
  const p = game.player;
  if (!p.alive) return;
  let ix = 0, iy = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) ix -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) ix += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) iy -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) iy += 1;
  if (input.touchMove) { ix += input.touchMove.dx; iy += input.touchMove.dy; }

  const m = Math.hypot(ix, iy);
  if (m > 0) { ix /= m; iy /= m; }

  const speed = p.speed * (p.healT > 0 ? 0.42 : 1);
  const tx = ix * speed, ty = iy * speed;
  const accel = 1 - Math.exp(-14 * dt);
  p.vx += (tx - p.vx) * accel;
  p.vy += (ty - p.vy) * accel;
  p.moving = Math.hypot(p.vx, p.vy) > 20;

  if (p.state === 'fall') {
    const chute = 172;
    p.vx = ix * chute;
    p.vy = iy * chute;
  }

  p.x += p.vx * dt;
  p.y += p.vy * dt;
  if (p.state === 'ground') game.world.collide(p, p.r);
  else {
    p.x = clamp(p.x, 20, game.world.size - 20);
    p.y = clamp(p.y, 20, game.world.size - 20);
  }
  p.walk += Math.hypot(p.vx, p.vy) * dt * 0.035;

  // Aim from cursor.
  const wx = game.cam.x + (input.mouse.x - renderer.w / 2) / renderer.zoom;
  const wy = game.cam.y + (input.mouse.y - renderer.h / 2) / renderer.zoom;
  if (p.state !== 'bus') p.aim = angleTo(p.x, p.y, wx, wy);

  if (p.state === 'ground' && input.mouse.down && p.canFire()) {
    p.fire(game, p.aim, 1);
  }
  // Auto reload on empty.
  const w = p.weapon;
  if (w && w.mag <= 0 && p.reloadT <= 0 && p.ammoFor(w) > 0) p.startReload();
}

// ---------------------------------------------------------------- HUD
let lastFeedKey = '';
function updateHud() {
  const p = game.player;
  const s = game.storm;
  ui.healthFill.style.width = `${clamp(p.hp, 0, 100)}%`;
  ui.healthText.textContent = String(Math.ceil(p.hp));
  ui.shieldFill.style.width = `${clamp(p.shield, 0, 100)}%`;
  ui.shieldText.textContent = String(Math.ceil(p.shield));
  ui.aliveCount.textContent = String(game.aliveCount());
  ui.killCount.textContent = String(p.kills);
  ui.bandage.textContent = String(p.heals.bandage);
  ui.potion.textContent = String(p.heals.potion);
  ui.medkit.textContent = String(p.heals.medkit);
  for (const node of document.querySelectorAll('.heal')) {
    const kind = node.dataset.heal;
    node.classList.toggle('usable', (p.heals[kind] || 0) > 0 && p.healT <= 0);
  }

  if (s.state === 'wait') {
    ui.stormLabel.textContent = `Storm shrinks in ${formatTime(s.timer)}`;
    ui.stormPill.classList.remove('danger');
  } else {
    ui.stormLabel.textContent = `Storm closing ${formatTime(s.timer)}`;
    ui.stormPill.classList.add('danger');
  }
  const zoneD = dist(p.x, p.y, s.cx, s.cy);
  const outside = zoneD > s.radius;
  ui.stormTag.textContent = outside ? 'In storm' : 'Safe';
  ui.stormTag.classList.toggle('danger', outside);

  ui.slots.forEach((slot, i) => {
    const w = p.weapons[i];
    const nameEl = slot.querySelector('.gun');
    const ammoEl = slot.querySelector('.ammo');
    if (!w) {
      nameEl.textContent = 'Empty';
      ammoEl.textContent = '-';
      slot.style.setProperty('--rar', 'rgba(255,255,255,0.2)');
      slot.classList.remove('has');
    } else {
      nameEl.textContent = `${RARITIES[w.rarity].name} ${w.def.name}`;
      nameEl.style.color = RARITIES[w.rarity].color;
      ammoEl.textContent = `${w.mag} / ${p.ammoFor(w)}`;
      slot.style.setProperty('--rar', RARITIES[w.rarity].color);
      slot.classList.add('has');
    }
    slot.classList.toggle('active', p.slot === i);
  });

  ui.dropHint.classList.toggle('hidden', !(p.state === 'bus' && phase === 'playing'));
  const chest = p.alive ? game.nearestChest(p.x, p.y, 56) : null;
  ui.prompt.classList.toggle('hidden', !chest);
  if (chest) ui.promptText.textContent = 'Open chest';

  if (p.reloadT > 0) ui.toast.textContent = 'Reloading…';
  if (game.toastT > 0 && game.toastText) {
    ui.toast.textContent = game.toastText;
    ui.toast.classList.add('show');
  } else if (p.reloadT <= 0) {
    ui.toast.classList.remove('show');
  }

  const feed = game.killfeed.map((k) => `${k.killer}|${k.victim}`).join(',');
  if (feed !== lastFeedKey) {
    lastFeedKey = feed;
    ui.killfeed.innerHTML = game.killfeed.slice(-4).map((k) => (
      `<div class="kill-row ${k.mine ? 'mine' : ''}"><b>${escapeHtml(k.killer)}</b> eliminated <span class="victim">${escapeHtml(k.victim)}</span></div>`
    )).join('');
  }

  if (p.state === 'fall') ui.dropHint.classList.add('hidden');
  if (p.healT > 0) {
    ui.toast.textContent = p.healKind === 'potion' ? 'Drinking shield' : p.healKind === 'medkit' ? 'Using medkit' : 'Bandaging';
    ui.toast.classList.add('show');
  }
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// ---------------------------------------------------------------- loop
function update(dt) {
  if (phase === 'playing' && !paused) {
    stepPlayer(dt);
    game.update(dt);
    if (game.playerDead && game.playerDeathT <= 0 && !game.player.alive && !game.over) endMatch();
    if (game.over && phase === 'playing') endMatch();
  }
}

function frame(now) {
  const raw = Math.min(50, now - last);
  last = now;
  if (phase !== 'paused') {
    acc += raw;
    let guard = 0;
    while (acc >= 1000 / 60 && guard++ < 6) {
      update(1 / 60);
      acc -= 1000 / 60;
    }
  }
  fpsAcc += raw;
  fpsFrames++;
  if (fpsAcc >= 500) {
    fps = Math.round((fpsFrames * 1000) / fpsAcc);
    fpsAcc = 0;
    fpsFrames = 0;
  }

  renderer.resize();
  renderer.draw(game, input.mouse);

  if (phase === 'playing' || phase === 'paused') {
    updateHud();
    positionCrosshair();
  }
  ui.debug.textContent = `FPS ${fps} · ${game.aliveCount()} alive · ${game.bullets.length} bullets · ${game.items.length} loot`;

  requestAnimationFrame(frame);
}

function positionCrosshair() {
  const c = ui.crosshair;
  if (phase !== 'playing' || paused) { c.style.display = 'none'; return; }
  c.style.display = 'block';
  c.style.left = `${input.mouse.x}px`;
  c.style.top = `${input.mouse.y}px`;
  c.style.transform = `translate(-50%, -50%) scale(${1 + game.crosshairPulse * 0.02})`;
}

// ---------------------------------------------------------------- wiring
el('playBtn').addEventListener('click', startMatch);
el('howBtn').addEventListener('click', () => el('howCard').classList.toggle('hidden'));
el('howClose').addEventListener('click', () => el('howCard').classList.add('hidden'));
el('againBtn').addEventListener('click', startMatch);
el('resumeBtn').addEventListener('click', togglePause);
el('quitBtn').addEventListener('click', toMenu);
window.addEventListener('resize', () => renderer.resize());

// Debug hooks used by automated play-testing.
window.__game = game;
window.__renderer = renderer;
window.advanceTime = (ms) => {
  let left = ms;
  while (left > 0) {
    update(1 / 60);
    left -= 1000 / 60;
  }
  renderer.resize();
  renderer.draw(game, input.mouse);
  updateHud();
};
window.render_game_to_text = () => JSON.stringify({
  phase,
  paused,
  busT: +game.bus.t.toFixed(2),
  player: {
    x: Math.round(game.player.x), y: Math.round(game.player.y),
    hp: Math.round(game.player.hp), shield: Math.round(game.player.shield),
    state: game.player.state, alive: game.player.alive, alt: Math.round(game.player.alt),
    slot: game.player.slot,
    weapons: game.player.weapons.map((w) => (w ? `${RARITIES[w.rarity].name}_${w.def.id}` : null)),
    mags: game.player.weapons.map((w) => (w ? w.mag : null)),
    ammo: game.player.ammo,
    heals: game.player.heals,
    kills: game.player.kills,
    damage: Math.round(game.player.damage),
    place: game.player.place,
  },
  alive: game.aliveCount(),
  storm: { cx: Math.round(game.storm.cx), cy: Math.round(game.storm.cy), radius: Math.round(game.storm.radius), state: game.storm.state, timer: +game.storm.timer.toFixed(1), dps: game.storm.dps },
  bus: { x: Math.round(game.bus.x), y: Math.round(game.bus.y) },
  loot: game.items.slice(0, 6).map((i) => ({ kind: i.kind, x: Math.round(i.x), y: Math.round(i.y) })),
  nearbyItems: game.items.filter((i) => dist(i.x, i.y, game.player.x, game.player.y) < 220).length,
  chestsOpen: game.chests.filter((c) => c.opened).length,
  killfeed: game.killfeed.map((k) => `${k.killer} > ${k.victim}`),
});

// Seed a world for the menu backdrop.
import('./world.js').then(({ World }) => {
  game.world = new World(12345);
  renderer.buildWorld(game.world);
  game.player = { x: 1600, y: 1600, aim: 0, state: 'menu', alive: false, weapons: [null, null], hp: 100, shield: 0, heals: {}, name: 'You' };
  game.actors = [];
  game.cam.x = 1600;
  game.cam.y = 1600;
  game.storm = { cx: 1600, cy: 1600, radius: 2350, state: 'wait', timer: 30, dps: 1 };
  requestAnimationFrame(frame);
});
