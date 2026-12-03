import { clamp, dist, angleTo, rand, formatTime, TAU } from './util.js';
import { Game, MODES, REVIVE_TIME, HENCHMEN } from './game.js';
import { Renderer } from './render.js';
import { Sfx } from './audio.js';
import { RARITIES, weaponLabel, AMMO } from './weapons.js';
import {
  profile, SKINS, GLIDERS, PICKAXES, SHOP_SKINS, SHOP_GLIDERS, SHOP_PICKAXES,
  ITEM_POOLS, itemById, PASS, MAX_TIER,
} from './meta.js';

const canvas = document.getElementById('game');
const mini = document.getElementById('minimap');
const renderer = new Renderer(canvas, mini);
const sfx = new Sfx();
const game = new Game(sfx);

const el = (id) => document.getElementById(id);
const ui = {
  hud: el('hud'), menu: el('menu'), end: el('endScreen'), pause: el('pauseScreen'),
  pass: el('shopScreen'),
  stormLabel: el('stormLabel'), stormPill: el('stormPill'), aliveCount: el('aliveCount'),
  killfeed: el('killfeed'), shieldFill: el('shieldFill'), shieldText: el('shieldText'),
  healthFill: el('healthFill'), healthText: el('healthText'), stormTag: el('stormTag'),
  slots: [...document.querySelectorAll('#weaponbar .slot[data-slot]')].filter((n) => n.dataset.slot !== 'tool'),
  toolSlot: document.querySelector('#weaponbar .slot.tool'),
  toolName: el('toolName'),
  medkit: el('medkitCount'), wood: el('woodCount'),
  dropHint: el('dropHint'), prompt: el('prompt'), promptText: el('promptText'), promptFill: el('promptFill'),
  toast: el('toast'), crosshair: el('crosshair'), debug: el('debug'),
  endTitle: el('endTitle'), endSub: el('endSub'), endKills: el('endKills'),
  endPlace: el('endPlace'), endDamage: el('endDamage'), endCard: el('endCard'),
  endCoins: el('endCoins'), endXp: el('endXp'), tierUp: el('tierUp'), bossBonus: el('bossBonus'),
  bossBar: el('bossBar'), bossHpFill: el('bossHpFill'), bossShieldFill: el('bossShieldFill'), bossGuards: el('bossGuards'),
  buildPill: el('buildPill'), supplyPill: el('supplyPill'), supplyDist: el('supplyDist'), seasonReset: el('seasonReset'),
  menuBots: el('menuBots'), hintbar: el('hintbar'), killCount: el('killCount'),
  mates: el('matesPanel'), downBanner: el('downBanner'), downFill: el('downFill'),
  downSub: el('downSub'),
  coinCount: el('coinCount'), tierNum: el('tierNum'), passPct: el('passPct'),
  menuPassFill: el('menuPassFill'), passXp: el('passXp'),
  careerMatches: el('careerMatches'), careerWins: el('careerWins'),
  careerKills: el('careerKills'), careerBest: el('careerBest'),
  passTier: el('passTier'), passXpBig: el('passXpBig'), passCoins: el('passCoins'),
  passFill: el('passFill'), passTrack: el('passTrack'), locker: el('locker'),
  modeRow: el('modeRow'), shopGrid: el('shopGrid'), shopTabs: el('shopTabs'),
  shopTitle: el('shopTitle'), shopSub: el('shopSub'), shopMsg: el('shopMsg'),
  shopCats: el('shopCats'), lockerCats: el('lockerCats'),
  panelShop: el('panelShop'), panelLocker: el('panelLocker'), panelPass: el('panelPass'),
  bigmap: el('bigmap'), bigmapCanvas: el('bigmapCanvas'),
  carPanel: el('carPanel'), carName: el('carName'), carSpeed: el('carSpeed'),
  carHpFill: el('carHpFill'), carSeats: el('carSeats'),
};

const input = {
  keys: new Set(),
  mouse: { x: 0, y: 0, down: false },
  touchMove: null,
  touchAim: null,
};

let phase = 'menu';
let paused = false;
let selectedMode = 'solo';
let shopCat = 'skin';
let lockerCat = 'skin';
let last = performance.now();
let acc = 0;
let fps = 60;
let fpsAcc = 0, fpsFrames = 0;

// ---------------------------------------------------------------- meta screens
function refreshMeta() {
  const t = profile.tier();
  const prog = profile.tierProgress();
  ui.coinCount.textContent = String(profile.coins);
  ui.passCoins.textContent = String(profile.coins);
  ui.tierNum.textContent = String(Math.min(MAX_TIER, t + 1));
  ui.passPct.textContent = `${Math.round(prog.pct * 100)}%`;
  ui.menuPassFill.style.width = `${Math.round(((t + prog.pct) / MAX_TIER) * 100)}%`;
  ui.passXp.textContent = t >= MAX_TIER ? 'Season pass complete' : `${prog.into} / ${prog.need} xp`;
  if (ui.seasonReset) ui.seasonReset.classList.toggle('hidden', !profile.seasonReset);
  ui.careerMatches.textContent = String(profile.matches);
  ui.careerWins.textContent = String(profile.wins);
  ui.careerKills.textContent = String(profile.kills);
  ui.careerBest.textContent = profile.bestPlace >= 100 ? '-' : `#${profile.bestPlace}`;
}

function itemSwatch(kind, item) {
  if (kind === 'skin') {
    return `<span class="shop-swatch"><i style="background:${item.shirt}"></i><i style="background:${item.pants}"></i><i style="background:${item.hatColor}"></i></span>`;
  }
  if (kind === 'glider') {
    return `<span class="shop-swatch glider"><i style="background:${item.primary}"></i><i style="background:${item.secondary}"></i><i style="background:${item.accent}"></i></span>`;
  }
  return `<span class="shop-swatch pick"><i style="background:${item.head}"></i><i style="background:${item.handle}"></i><i style="background:${item.glow}"></i></span>`;
}

function itemCard(kind, item, mode) {
  const owned = profile.ownItem(kind, item.id);
  const equipped = profile.equippedFor(kind) === item.id;
  const swatch = itemSwatch(kind, item);
  if (mode === 'shop') {
    const act = equipped ? 'Equipped' : owned ? 'Equip' : 'Buy';
    const price = item.price
      ? `<span class="price"><span class="coin" aria-hidden="true"></span>${item.price}</span>`
      : '<span class="price">pass</span>';
    return `<div class="shop-item ${equipped ? 'equipped' : ''} ${owned ? 'owned' : ''}" data-kind="${kind}" data-id="${item.id}">
      ${swatch}<span class="shop-name">${item.name}</span>
      <span class="shop-foot">${price}<button class="act" data-act="${equipped ? 'equipped' : owned ? 'equip' : 'buy'}" ${equipped || (!owned && profile.coins < (item.price || 0)) ? 'disabled' : ''}>${act}</button></span>
    </div>`;
  }
  const tag = owned ? (equipped ? 'equipped' : 'tap to equip') : item.price ? `shop ${item.price}` : `tier ${item.tier}`;
  return `<button class="skin-card ${equipped ? 'equipped' : ''} ${owned ? '' : 'locked'}" data-kind="${kind}" data-id="${item.id}">
    ${swatch}<span>${item.name}</span><small>${tag}</small>
  </button>`;
}

function renderPass() {
  const t = profile.tier();
  const prog = profile.tierProgress();
  ui.passTier.textContent = String(Math.min(MAX_TIER, t + 1));
  ui.passXpBig.textContent = t >= MAX_TIER ? 'max tier' : `${prog.into} / ${prog.need} xp to tier ${t + 2}`;
  ui.passCoins.textContent = String(profile.coins);
  ui.passFill.style.width = `${((t + prog.pct) / MAX_TIER) * 100}%`;
  ui.passTrack.innerHTML = PASS.map((r) => {
    const done = t >= r.tier;
    const next = !done && t + 1 === r.tier;
    return `<div class="tier-card ${done ? 'done' : ''} ${next ? 'next' : ''} ${r.tier === MAX_TIER ? 'lava' : ''}">
      <b>Tier ${r.tier}</b><span>${r.label}</span><em>${done ? 'claimed' : 'locked'}</em>
    </div>`;
  }).join('');
}

const SHOP_POOLS = { skin: SHOP_SKINS, glider: SHOP_GLIDERS, pickaxe: SHOP_PICKAXES };

function markCats(row, cat) {
  if (!row) return;
  for (const b of row.querySelectorAll('.cat')) b.classList.toggle('active', b.dataset.cat === cat);
}

function renderShop() {
  ui.passCoins.textContent = String(profile.coins);
  markCats(ui.shopCats, shopCat);
  ui.shopGrid.innerHTML = (SHOP_POOLS[shopCat] || []).map((s) => itemCard(shopCat, s, 'shop')).join('');
}

function renderLocker() {
  ui.passCoins.textContent = String(profile.coins);
  markCats(ui.lockerCats, lockerCat);
  ui.locker.innerHTML = (ITEM_POOLS[lockerCat] || []).map((s) => itemCard(lockerCat, s, 'locker')).join('');
}

function setTab(tab) {
  for (const t of ui.shopTabs.querySelectorAll('.tab')) t.classList.toggle('active', t.dataset.tab === tab);
  ui.panelShop.classList.toggle('hidden', tab !== 'shop');
  ui.panelLocker.classList.toggle('hidden', tab !== 'locker');
  ui.panelPass.classList.toggle('hidden', tab !== 'pass');
  ui.shopTitle.textContent = tab === 'shop' ? 'Shop' : tab === 'locker' ? 'Locker' : 'Battle Pass';
  ui.shopSub.textContent = tab === 'shop' ? 'Spend coins on outfits, gliders and pickaxes'
    : tab === 'locker' ? 'Equip anything you own from the shop or the pass'
      : `Season 1: Lava Flows. Earn xp in matches to climb ${MAX_TIER} tiers`;
  if (tab === 'shop') renderShop();
  if (tab === 'locker') renderLocker();
  if (tab === 'pass') renderPass();
}

function openCustomize(tab) {
  ui.shopMsg.textContent = '';
  ui.shopMsg.classList.remove('warn');
  setTab(tab);
  ui.pass.classList.remove('hidden');
}
function showPass() { openCustomize('pass'); }
function showShop() { openCustomize('shop'); }
function showLocker() { openCustomize('locker'); }

function shopMessage(text, warn = false) {
  ui.shopMsg.textContent = text;
  ui.shopMsg.classList.toggle('warn', warn);
}

ui.shopTabs.addEventListener('click', (e) => {
  const tab = e.target.closest('.tab');
  if (tab) setTab(tab.dataset.tab);
});

ui.shopCats.addEventListener('click', (e) => {
  const b = e.target.closest('.cat');
  if (!b) return;
  shopCat = b.dataset.cat;
  renderShop();
});
ui.lockerCats.addEventListener('click', (e) => {
  const b = e.target.closest('.cat');
  if (!b) return;
  lockerCat = b.dataset.cat;
  renderLocker();
});

ui.shopGrid.addEventListener('click', (e) => {
  const card = e.target.closest('[data-kind]');
  if (!card) return;
  const kind = card.dataset.kind;
  const id = card.dataset.id;
  const item = itemById(kind, id);
  if (!item) return;
  if (!profile.ownItem(kind, id)) {
    const res = profile.buyItem(kind, id);
    if (!res.ok) {
      if (res.reason === 'coins') shopMessage(`Need ${res.missing} more coins`, true);
      return;
    }
    profile.equipItem(kind, id);
    refreshMeta();
    renderShop();
    shopMessage(`${item.name} bought and equipped`);
    return;
  }
  profile.equipItem(kind, id);
  refreshMeta();
  renderShop();
  shopMessage(`${item.name} equipped`);
});

ui.locker.addEventListener('click', (e) => {
  const card = e.target.closest('[data-kind]');
  if (!card) return;
  const kind = card.dataset.kind;
  const id = card.dataset.id;
  const item = itemById(kind, id);
  if (!item) return;
  if (!profile.ownItem(kind, id)) {
    shopMessage(item.price ? `${item.name} is ${item.price} coins in the shop` : `${item.name} unlocks at tier ${item.tier}`, true);
    return;
  }
  profile.equipItem(kind, id);
  renderLocker();
  refreshMeta();
  shopMessage(`${item.name} equipped`);
});

// ---------------------------------------------------------------- match flow
function startMatch() {
  game.newMatch(selectedMode, profile.skin(), { glider: profile.gliderDef(), tool: profile.pickaxeDef() });
  renderer.buildWorld(game.world);
  phase = 'playing';
  paused = false;
  ui.menu.classList.add('hidden');
  ui.end.classList.add('hidden');
  ui.pause.classList.add('hidden');
  ui.pass.classList.add('hidden');
  ui.hud.classList.remove('hidden');
  ui.killfeed.innerHTML = '';
  ui.mates.innerHTML = '';
  setBuildMode(false);
  sfx.init();
  sfx.resume();
  sfx.bus();
  game.toastT = 0;
  last = performance.now();
}

function endMatch() {
  if (phase === 'end') return;
  showBigMap(false);
  phase = 'end';
  const res = game.finishMatch(game.won ? 1 : game.aliveTeams() + 1);
  const earned = profile.addMatch(res);
  refreshMeta();
  ui.endTitle.textContent = res.won ? 'Victory' : 'Eliminated';
  ui.endSub.textContent = res.won
    ? `Last team standing in ${MODES[res.mode].name}`
    : `Placed #${res.place} of ${res.teams} ${res.mode === 'solo' ? 'players' : 'teams'}`;
  ui.endKills.textContent = String(res.kills);
  ui.endPlace.textContent = `#${res.place}`;
  ui.endDamage.textContent = String(res.damage);
  ui.endCoins.textContent = `+${earned.coins}`;
  ui.endXp.textContent = `+${earned.xp}`;
  ui.tierUp.classList.toggle('hidden', earned.tierAfter === earned.tierBefore);
  if (ui.bossBonus) {
    ui.bossBonus.classList.toggle('hidden', !res.bossKill && !res.guards);
    ui.bossBonus.textContent = res.bossKill ? 'Lava defeated' : `${res.guards} guards down`;
  }
  if (profile.seasonReset) { profile.seasonReset = false; }
  if (earned.tierAfter > earned.tierBefore) ui.tierUp.textContent = `Tier ${earned.tierAfter} unlocked`;
  ui.endCard.classList.toggle('lose', !res.won);
  ui.endCard.classList.toggle('win', res.won);
  ui.end.classList.remove('hidden');
  ui.crosshair.style.display = 'none';
}

function toMenu() {
  phase = 'menu';
  paused = false;
  ui.menu.classList.remove('hidden');
  ui.end.classList.add('hidden');
  ui.pause.classList.add('hidden');
  ui.pass.classList.add('hidden');
  ui.hud.classList.add('hidden');
  ui.crosshair.style.display = 'none';
  ui.downBanner.classList.add('hidden');
  sfx.setStorm(0);
  refreshMeta();
}

function togglePause() {
  showBigMap(false);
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
    if (phase === 'menu' && !ui.pass.classList.contains('hidden')) ui.pass.classList.add('hidden');
    return;
  }
  if (k === 'm') { sfx.setMuted(!sfx.muted); game.toast(sfx.muted ? 'Muted' : 'Sound on'); return; }
  if (k === 'tab') {
    e.preventDefault();
    if (phase === 'playing' && !paused) showBigMap(true);
    return;
  }
  if (k === 'g' && phase === 'playing' && !paused) {
    const p = game.player;
    if (p.state === 'ground' && p.alive && !p.downed) {
      const wx = game.cam.x + (input.mouse.x - renderer.w / 2) / renderer.zoom;
      const wy = game.cam.y + (input.mouse.y - renderer.h / 2) / renderer.zoom;
      game.addPing(wx, wy, 'move');
      game.toast('Squad ping set');
      game.sfx.pickup(0);
    }
    return;
  }
  if (phase !== 'playing' || paused) return;
  input.keys.add(k);
  const p = game.player;
  if (k === ' ') {
    if (p.state === 'bus') {
      game.dropFromBus(p);
      game.toast('Parachute out');
    }
  }
  if (k === 'r') p.startReload();
  if (k >= '1' && k <= '6' && p.buildMode) setBuildMode(false);
  if (k >= '1' && k <= '5') p.switchTo(Number(k) - 1);
  if (k === '6') { if (p.equipTool()) game.toast(profile.pickaxeDef().name); }
  if (k === 'h') { if (p.startHeal()) game.toast('Using med kit'); }
  if (k === 'q') {
    const w = game.dropWeapon(p);
    if (w) game.toast(`Dropped ${RARITIES[w.rarity].name} ${w.def.name}`);
  }
  if (k === 'f') {
    if (p.state !== 'ground' || p.downed || p.car) return;
    setBuildMode(!p.buildMode);
    if (p.buildMode && p.wood < 25) game.toast('Build mode. You need 25 wood per wall');
  }
  if (k === 'e') {
    if (p.car) { game.exitCar(p); return; }
    if (!p.downed && p.state === 'ground') {
      const car = game.nearestCar(p.x, p.y, 96);
      if (car) { game.enterCar(p, car); return; }
    }
    if (!p.downed && !downedAllyNear()) {
      const label = game.playerPickup();
      if (label) { game.toast(label); return; }
    }
    const c = game.nearestChest(p.x, p.y, 56);
    if (c) game.openChest(c, p);
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  input.keys.delete(k);
  if (k === 'tab') showBigMap(false);
});

function showBigMap(on) {
  if (!ui.bigmap) return;
  ui.bigmap.classList.toggle('hidden', !on);
  if (on) {
    renderer.resize();
    renderer.drawBigMap(game);
  }
}

canvas.addEventListener('mousemove', (e) => {
  input.mouse.x = e.clientX;
  input.mouse.y = e.clientY;
});

canvas.addEventListener('mousedown', (e) => {
  if (phase !== 'playing' || paused) return;
  sfx.resume();
  input.mouse.down = true;
  input.mouse.clicked = true;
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
      input.mouse.clicked = true;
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

function downedAllyNear() {
  const p = game.player;
  let best = null, bestD = 66;
  for (const a of game.actors) {
    if (a === p || !a.alive || !a.downed || a.team !== p.team) continue;
    const d = dist(p.x, p.y, a.x, a.y);
    if (d < bestD) { bestD = d; best = a; }
  }
  return best;
}

// ---------------------------------------------------------------- player step
function stepPlayer(dt) {
  const clicked = input.mouse.clicked;
  input.mouse.clicked = false;
  const p = game.player;
  if (!p.alive) return;

  if (p.car) {
    const car = p.car;
    let th = 0, st = 0;
    if (input.keys.has('w') || input.keys.has('arrowup')) th += 1;
    if (input.keys.has('s') || input.keys.has('arrowdown')) th -= 1;
    if (input.keys.has('a') || input.keys.has('arrowleft')) st -= 1;
    if (input.keys.has('d') || input.keys.has('arrowright')) st += 1;
    if (input.touchMove) { th += -input.touchMove.dy; st += input.touchMove.dx; }
    if (p.carSeat === 0) car.drive(dt, game, th, st);
    p.moving = Math.abs(car.speed) > 30;
    p.walk += Math.abs(car.speed) * dt * 0.02;
    const wx = game.cam.x + (input.mouse.x - renderer.w / 2) / renderer.zoom;
    const wy = game.cam.y + (input.mouse.y - renderer.h / 2) / renderer.zoom;
    p.aim = angleTo(p.x, p.y, wx, wy);
    if (input.mouse.down && !p.toolActive && p.canFire()) p.fire(game, p.aim, 0.86);
    const w = p.weapon;
    if (w && w.mag <= 0 && p.reloadT <= 0 && p.ammoFor(w) > 0) p.startReload();
    return;
  }
  let ix = 0, iy = 0;
  if (input.keys.has('a') || input.keys.has('arrowleft')) ix -= 1;
  if (input.keys.has('d') || input.keys.has('arrowright')) ix += 1;
  if (input.keys.has('w') || input.keys.has('arrowup')) iy -= 1;
  if (input.keys.has('s') || input.keys.has('arrowdown')) iy += 1;
  if (input.touchMove) { ix += input.touchMove.dx; iy += input.touchMove.dy; }

  const m = Math.hypot(ix, iy);
  if (m > 0) { ix /= m; iy /= m; }

  const base = p.downed ? 62 : p.speed;
  const speed = base * (p.healT > 0 ? 0.42 : 1);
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
  if (p.state === 'ground') { game.world.collide(p, p.r); game.collideCars(p, p.r); }
  else {
    p.x = clamp(p.x, 20, game.world.size - 20);
    p.y = clamp(p.y, 20, game.world.size - 20);
  }
  p.walk += Math.hypot(p.vx, p.vy) * dt * 0.035;

  const wx = game.cam.x + (input.mouse.x - renderer.w / 2) / renderer.zoom;
  const wy = game.cam.y + (input.mouse.y - renderer.h / 2) / renderer.zoom;
  if (p.state !== 'bus') p.aim = angleTo(p.x, p.y, wx, wy);

  if (p.downed) {
    const mate = downedAllyNear();
    if (mate && input.keys.has('e')) game.tryRevive(p, dt, mate);
    return;
  }

  if (p.buildMode && (p.state !== 'ground' || p.car)) setBuildMode(false);
  if (p.buildMode) {
    // In build mode a click places a wall at the cursor, facing the way you look.
    if (clicked) {
      if (game.buildWall(p, wx, wy)) game.sfx.pickup(1);
      else game.toast(p.wood < 25 ? 'Need 25 wood' : 'No room for a wall there');
    }
  } else if (p.state === 'ground' && input.mouse.down) {
    if (p.toolActive) game.swingTool(p);
    else if (p.canFire()) p.fire(game, p.aim, 1);
  }
  const w = p.weapon;
  if (w && w.mag <= 0 && p.reloadT <= 0 && p.ammoFor(w) > 0) p.startReload();

  // Hold E to revive a downed teammate.
  const rev = downedAllyNear();
  if (rev && input.keys.has('e')) game.tryRevive(p, dt, rev);
  else if (p.reviving) { p.reviving = null; p.reviveT = 0; }
}

// ---------------------------------------------------------------- HUD
let lastFeedKey = '';
function setBuildMode(on) {
  const p = game.player;
  p.buildMode = !!on;
  if (ui.buildPill) ui.buildPill.classList.toggle('hidden', !p.buildMode);
  ui.crosshair.classList.toggle('build', p.buildMode);
}

function updateSeasonHud(p) {
  const boss = game.boss;
  const near = boss && boss.alive && p && dist(p.x, p.y, boss.x, boss.y) < 1300;
  ui.bossBar.classList.toggle('hidden', !near);
  if (near) {
    ui.bossHpFill.style.width = `${clamp(boss.hp / boss.maxHp, 0, 1) * 100}%`;
    ui.bossShieldFill.style.width = `${clamp(boss.shield / boss.maxShield, 0, 1) * 100}%`;
    const guards = (game.npcs || []).filter((n) => n.alive && n !== boss).length;
    ui.bossGuards.textContent = guards ? `${guards} of ${HENCHMEN} guards left` : 'All guards down';
  }
  let best = null, bd = Infinity;
  for (const c of game.chests || []) {
    if (!c.supply || c.opened) continue;
    const d = dist(p.x, p.y, c.x, c.y);
    if (d < bd) { bd = d; best = c; }
  }
  ui.supplyPill.classList.toggle('hidden', !best);
  if (best) ui.supplyDist.textContent = `${Math.round(bd / 10)} m${best.alt > 0 ? ' · falling' : ''}`;
}

function updateHud() {
  const p = game.player;
  const s = game.storm;
  ui.healthFill.style.width = `${clamp(p.hp, 0, 100)}%`;
  ui.healthText.textContent = String(Math.ceil(p.hp));
  ui.shieldFill.style.width = `${clamp(p.shield, 0, 100)}%`;
  ui.shieldText.textContent = String(Math.ceil(p.shield));
  ui.aliveCount.textContent = String(game.aliveCount());
  updateSeasonHud(p);
  ui.killCount.textContent = String(p.kills);
  ui.medkit.textContent = String(p.heals);
  ui.wood.textContent = String(p.wood);
  for (const node of document.querySelectorAll('.heal')) {
    const kind = node.dataset.heal;
    const usable = kind === 'wood' ? p.wood >= 25 : p.heals > 0;
    node.classList.toggle('usable', usable && p.healT <= 0 && !p.downed);
  }

  if (ui.carPanel) {
    const car = p.car;
    ui.carPanel.classList.toggle('hidden', !car);
    if (car) {
      ui.carName.textContent = car.name;
      ui.carSpeed.textContent = String(Math.round(Math.abs(car.speed) * 0.22));
      ui.carHpFill.style.width = `${clamp(car.hp / car.maxHp, 0, 1) * 100}%`;
      ui.carSeats.textContent = `${car.occupantCount()}/${car.seats.length}`;
    }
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
    slot.classList.toggle('active', p.slot === i && !p.toolActive);
  });
  if (ui.toolSlot) {
    const tool = p.tool || profile.pickaxeDef();
    ui.toolName.textContent = tool.name;
    ui.toolSlot.style.setProperty('--rar', tool.glow || '#a7b0bf');
    ui.toolSlot.classList.add('has');
    ui.toolSlot.classList.toggle('active', !!p.toolActive);
  }

  // Squad panel.
  const mates = game.actors.filter((a) => a.team === p.team && a !== p);
  if (mates.length) {
    ui.mates.innerHTML = mates.map((a) => {
      const hp = a.downed ? clamp(a.bleed / 45, 0, 1) * 100 : clamp(a.hp, 0, 100);
      const rank = a.skill ? a.skill.name : '';
      const lead = typeof game.leaderFor === 'function' && game.leaderFor(p.team) === a;
      return `<div class="mate-row ${a.alive ? '' : 'dead'} ${a.downed ? 'down' : ''}">
        <b>${a.alive ? escapeHtml(a.name) : 'out'}<em>${rank}</em>${lead ? '<i class="lead">Lead</i>' : ''}</b>
        <i><span style="width:${a.alive ? hp : 0}%"></span></i>
      </div>`;
    }).join('');
  } else ui.mates.innerHTML = '';

  ui.dropHint.classList.toggle('hidden', !(p.state === 'bus' && phase === 'playing'));
  const chest = p.alive && !p.downed ? game.nearestChest(p.x, p.y, 56) : null;
  const revTarget = p.alive && !p.downed ? downedAllyNear() : null;
  const loot = p.alive && !p.downed && !revTarget ? game.nearestItem(p.x, p.y, 58) : null;
  const nearCar = p.alive && !p.downed && !p.car && p.state === 'ground' ? game.nearestCar(p.x, p.y, 96) : null;
  ui.prompt.classList.toggle('hidden', !chest && !revTarget && !loot && !nearCar && !p.car);
  if (p.car) {
    ui.promptText.textContent = 'E · leave the car';
    ui.promptFill.style.width = '0%';
  } else if (nearCar) {
    const seat = nearCar.seats[0] ? 'ride' : 'drive';
    ui.promptText.textContent = `E · ${seat} the ${nearCar.name.toLowerCase()}`;
    ui.promptFill.style.width = '0%';
  } else if (revTarget) {
    ui.promptText.textContent = `Hold to revive ${revTarget.name}`;
    ui.promptFill.style.width = `${clamp(p.reviveT / REVIVE_TIME, 0, 1) * 100}%`;
  } else if (loot) {
    const name = loot.kind === 'weapon' ? weaponLabel(loot.weap)
      : loot.kind === 'ammo' ? `+${loot.amount} ${AMMO[loot.ammo].name}`
        : `Med kit x${loot.amount || 1}`;
    ui.promptText.textContent = `E · take ${name}`;
    ui.promptFill.style.width = '0%';
  } else if (chest) {
    ui.promptText.textContent = 'E · open chest';
    ui.promptFill.style.width = '0%';
  }

  ui.downBanner.classList.toggle('hidden', !p.downed);
  if (p.downed) {
    ui.downFill.style.width = `${clamp(p.bleed / 45, 0, 1) * 100}%`;
    const rescuer = game.actors.find((a) => a.reviving === p && a.reviveT > 0);
    ui.downSub.textContent = rescuer
      ? `${rescuer.name} is reviving you`
      : mates.some((a) => a.alive && !a.downed) ? `Crawl to a teammate · ${Math.ceil(p.bleed)}s` : `No one left · ${Math.ceil(p.bleed)}s`;
  }

  if (p.reloadT > 0) ui.toast.textContent = 'Reloading…';
  if (game.toastT > 0 && game.toastText) {
    ui.toast.textContent = game.toastText;
    ui.toast.classList.add('show');
  } else if (p.reloadT <= 0) {
    ui.toast.classList.remove('show');
  }

  const feed = game.killfeed.map((k) => `${k.killer}|${k.victim}|${k.knock ? 'k' : 'e'}`).join(',');
  if (feed !== lastFeedKey) {
    lastFeedKey = feed;
    ui.killfeed.innerHTML = game.killfeed.slice(-4).map((k) => (
      `<div class="kill-row ${k.mine ? 'mine' : ''}"><b>${escapeHtml(k.killer)}</b> ${k.knock ? 'knocked' : 'eliminated'} <span class="victim">${escapeHtml(k.victim)}</span></div>`
    )).join('');
  }

  if (p.state === 'fall') ui.dropHint.classList.add('hidden');
  if (p.healT > 0) {
    ui.toast.textContent = 'Using med kit';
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
  if (ui.bigmap && !ui.bigmap.classList.contains('hidden')) {
    const now = performance.now();
    if (now - (ui.bigmapT || 0) > 90) {
      ui.bigmapT = now;
      renderer.drawBigMap(game);
    }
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
el('passBtn').addEventListener('click', showPass);
el('shopBtn').addEventListener('click', showShop);
el('lockerBtn').addEventListener('click', showLocker);
el('passClose').addEventListener('click', () => ui.pass.classList.add('hidden'));
el('againBtn').addEventListener('click', startMatch);
el('endMenuBtn').addEventListener('click', toMenu);
el('resumeBtn').addEventListener('click', togglePause);
el('quitBtn').addEventListener('click', toMenu);
ui.modeRow.addEventListener('click', (e) => {
  const card = e.target.closest('.mode-card');
  if (!card) return;
  selectedMode = card.dataset.mode;
  for (const c of ui.modeRow.querySelectorAll('.mode-card')) c.classList.toggle('active', c === card);
  ui.menuBots.textContent = String(selectedMode === 'solo' ? 99 : selectedMode === 'duo' ? 98 : 96);
});
window.addEventListener('resize', () => renderer.resize());

// Debug hooks used by automated play-testing.
if (ui.bigmapCanvas) renderer.bigmap = ui.bigmapCanvas;

window.__game = game;
window.__renderer = renderer;
window.__profile = profile;
window.showBigMap = showBigMap;
window.__input = input;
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
  mode: game.mode,
  busT: +game.bus.t.toFixed(2),
  player: {
    x: Math.round(game.player.x), y: Math.round(game.player.y),
    hp: Math.round(game.player.hp), shield: Math.round(game.player.shield),
    state: game.player.state, alive: game.player.alive, alt: Math.round(game.player.alt),
    slot: game.player.slot, downed: game.player.downed, bleed: Math.round(game.player.bleed),
    team: game.player.team,
    mates: game.actors.filter((a) => a.team === game.player.team && a !== game.player).map((a) => ({ name: a.name, hp: Math.round(a.hp), downed: a.downed, alive: a.alive, dist: Math.round(dist(a.x, a.y, game.player.x, game.player.y)) })),
    weapons: game.player.weapons.map((w) => (w ? `${RARITIES[w.rarity].name}_${w.def.id}` : null)),
    mags: game.player.weapons.map((w) => (w ? w.mag : null)),
    ammo: game.player.ammo,
    heals: game.player.heals,
    wood: game.player.wood,
    tool: game.player.tool ? game.player.tool.name : null,
    glider: game.player.glider ? game.player.glider.name : null,
    toolActive: !!game.player.toolActive,
    kills: game.player.kills,
    damage: Math.round(game.player.damage),
    place: game.player.place,
  },
  alive: game.aliveCount(),
  teams: game.teams,
  shots: game.shots || 0,
  profile: { coins: profile.coins, xp: profile.xp, tier: profile.tier(), equipped: profile.equipped, matches: profile.matches },
  storm: { cx: Math.round(game.storm.cx), cy: Math.round(game.storm.cy), radius: Math.round(game.storm.radius), state: game.storm.state, timer: +game.storm.timer.toFixed(1), dps: game.storm.dps },
  bus: { x: Math.round(game.bus.x), y: Math.round(game.bus.y) },
  world: { size: game.world ? game.world.size : 0, buildings: game.world ? game.world.buildings.length : 0, trees: game.world ? game.world.trees.length : 0, pois: game.world ? game.world.pois.length : 0 },
  loot: game.items.slice(0, 6).map((i) => ({ kind: i.kind, x: Math.round(i.x), y: Math.round(i.y) })),
  nearbyItems: game.items.filter((i) => dist(i.x, i.y, game.player.x, game.player.y) < 220).length,
  chestsOpen: game.chests.filter((c) => c.opened).length,
  killfeed: game.killfeed.map((k) => `${k.killer} > ${k.victim}`),
});

// Seed a world for the menu backdrop.
import('./world.js').then(({ World }) => {
  game.world = new World(12345);
  renderer.buildWorld(game.world);
  const mid = game.world.size / 2;
  game.player = { x: mid, y: mid, aim: 0, state: 'menu', alive: false, weapons: [null, null, null, null, null], hp: 100, shield: 0, heals: 0, wood: 0, name: 'You', team: 0, downed: false, skill: null };
  game.actors = [];
  game.cam.x = mid;
  game.cam.y = mid;
  game.storm = { cx: mid, cy: mid, radius: game.world.size * 0.4, state: 'wait', timer: 30, dps: 1 };
  refreshMeta();
  requestAnimationFrame(frame);
});
