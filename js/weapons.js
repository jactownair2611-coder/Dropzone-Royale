export const RARITIES = [
  { id: 'common', name: 'Common', color: '#a7b0bf', dark: '#6b7484', glow: 'rgba(167,176,191,0.28)', mult: 1.0 },
  { id: 'rare', name: 'Rare', color: '#4c9aff', dark: '#2a63b8', glow: 'rgba(76,154,255,0.3)', mult: 1.12 },
  { id: 'epic', name: 'Epic', color: '#b26bff', dark: '#7434c9', glow: 'rgba(178,107,255,0.32)', mult: 1.26 },
  { id: 'legendary', name: 'Legendary', color: '#ffb830', dark: '#c07d00', glow: 'rgba(255,184,48,0.36)', mult: 1.42 },
  // Season 1: only Lava carries these.
  { id: 'mythic', name: 'Mythic', color: '#ff4d2e', dark: '#a8200c', glow: 'rgba(255,77,46,0.45)', mult: 1.62 },
];

export const MAX_RARITY = RARITIES.length - 1;
export const LEGENDARY = 3;
export const MYTHIC = 4;

export const AMMO = {
  light: { name: 'Light', color: '#ffd23f', max: 220 },
  heavy: { name: 'Heavy', color: '#7ee8fa', max: 220 },
  shells: { name: 'Shells', color: '#ff9f43', max: 60 },
  rockets: { name: 'Rockets', color: '#ff6b6b', max: 12 },
};

export const WEAPONS = {
  pistol: {
    id: 'pistol', name: 'Pistol', ammo: 'light', damage: 20, rpm: 330, mag: 12,
    spread: 0.035, speed: 1600, reload: 1.25, auto: false, len: 26, kick: 1.5,
    pellets: 1, rarityBase: 0, range: 620, sound: 'pistol',
  },
  smg: {
    id: 'smg', name: 'SMG', ammo: 'light', damage: 12, rpm: 760, mag: 32,
    spread: 0.062, speed: 1750, reload: 1.7, auto: true, len: 34, kick: 0.9,
    pellets: 1, rarityBase: 0, range: 560, sound: 'smg',
  },
  ar: {
    id: 'ar', name: 'Assault Rifle', ammo: 'heavy', damage: 23, rpm: 420, mag: 30,
    spread: 0.032, speed: 2350, reload: 2.0, auto: true, len: 46, kick: 1.3,
    pellets: 1, rarityBase: 1, range: 900, sound: 'ar',
  },
  shotgun: {
    id: 'shotgun', name: 'Shotgun', ammo: 'shells', damage: 10, rpm: 80, mag: 6,
    spread: 0.17, speed: 1500, reload: 2.2, auto: false, len: 44, kick: 3.4,
    pellets: 8, rarityBase: 0, range: 320, sound: 'shotgun',
  },
  sniper: {
    id: 'sniper', name: 'Sniper', ammo: 'heavy', damage: 82, rpm: 42, mag: 5,
    spread: 0.004, speed: 3400, reload: 2.6, auto: false, len: 58, kick: 4.2,
    pellets: 1, rarityBase: 2, range: 1400, sound: 'sniper',
  },
  rpg: {
    id: 'rpg', name: 'RPG', ammo: 'rockets', damage: 105, rpm: 32, mag: 1,
    spread: 0.01, speed: 760, reload: 2.8, auto: false, len: 52, kick: 5,
    pellets: 1, rarityBase: 3, range: 1200, sound: 'rpg', explosive: true, blast: 130,
  },
  uzi: {
    id: 'uzi', name: 'Uzi', ammo: 'light', damage: 10, rpm: 900, mag: 25,
    spread: 0.082, speed: 1700, reload: 1.45, auto: true, len: 28, kick: 0.7,
    pellets: 1, rarityBase: 0, range: 480, sound: 'smg',
  },
  burst: {
    id: 'burst', name: 'Burst Rifle', ammo: 'heavy', damage: 24, rpm: 420, mag: 30,
    spread: 0.026, speed: 2400, reload: 2.1, auto: true, len: 46, kick: 1.1,
    pellets: 1, rarityBase: 1, range: 880, sound: 'ar', burst: 3,
  },
  dmr: {
    id: 'dmr', name: 'Marksman', ammo: 'heavy', damage: 46, rpm: 170, mag: 10,
    spread: 0.012, speed: 2900, reload: 2.2, auto: false, len: 54, kick: 2.6,
    pellets: 1, rarityBase: 1, range: 1250, sound: 'sniper',
  },
  lmg: {
    id: 'lmg', name: 'LMG', ammo: 'heavy', damage: 19, rpm: 600, mag: 75,
    spread: 0.075, speed: 2200, reload: 4.2, auto: true, len: 56, kick: 2,
    pellets: 1, rarityBase: 2, range: 900, sound: 'ar',
  },
  deagle: {
    id: 'deagle', name: 'Hand Cannon', ammo: 'heavy', damage: 52, rpm: 160, mag: 7,
    spread: 0.018, speed: 2000, reload: 1.9, auto: false, len: 30, kick: 3,
    pellets: 1, rarityBase: 1, range: 720, sound: 'pistol',
  },
  tactical: {
    id: 'tactical', name: 'Tactical Shotgun', ammo: 'shells', damage: 9, rpm: 110, mag: 8,
    spread: 0.15, speed: 1500, reload: 2.4, auto: false, len: 42, kick: 2.8,
    pellets: 6, rarityBase: 1, range: 340, sound: 'shotgun',
  },
  minigun: {
    id: 'minigun', name: 'Minigun', ammo: 'heavy', damage: 14, rpm: 1100, mag: 120,
    spread: 0.095, speed: 1800, reload: 5.5, auto: true, len: 60, kick: 1.6,
    pellets: 1, rarityBase: 3, range: 820, sound: 'smg',
  },
  // ---- Season 1: Lava Flows
  flamer: {
    id: 'flamer', name: 'Flamethrower', ammo: 'light', damage: 5, rpm: 840, mag: 60,
    spread: 0.16, speed: 620, reload: 2.6, auto: true, len: 48, kick: 0.5,
    pellets: 2, rarityBase: 1, range: 300, sound: 'smg', flame: true, season: 1,
  },
  hsniper: {
    id: 'hsniper', name: 'Heavy Sniper', ammo: 'heavy', damage: 118, rpm: 26, mag: 1,
    spread: 0.003, speed: 3800, reload: 2.9, auto: false, len: 64, kick: 5.2,
    pellets: 1, rarityBase: 2, range: 1650, sound: 'sniper', season: 1,
  },
  drum: {
    id: 'drum', name: 'Drum Shotgun', ammo: 'shells', damage: 7, rpm: 230, mag: 12,
    spread: 0.16, speed: 1450, reload: 3.0, auto: true, len: 40, kick: 2.1,
    pellets: 5, rarityBase: 1, range: 300, sound: 'shotgun', season: 1,
  },
  cinder: {
    id: 'cinder', name: 'Cinder SMG', ammo: 'light', damage: 14, rpm: 820, mag: 36,
    spread: 0.05, speed: 1900, reload: 1.9, auto: true, len: 36, kick: 0.9,
    pellets: 1, rarityBase: 1, range: 600, sound: 'smg', season: 1,
  },
  // ---- Season 2: Agents
  crossbow: {
    id: 'crossbow', name: 'Crossbow', ammo: 'heavy', damage: 92, rpm: 52, mag: 1,
    spread: 0.006, speed: 2500, reload: 2.3, auto: false, len: 52, kick: 3.6,
    pellets: 1, rarityBase: 2, range: 1300, sound: 'sniper', season: 2, bolt: true,
  },
  hypershot: {
    id: 'hypershot', name: 'Hyper Shotgun', ammo: 'shells', damage: 9, rpm: 95, mag: 8,
    spread: 0.14, speed: 1620, reload: 2.1, auto: false, len: 44, kick: 3.1,
    pellets: 10, rarityBase: 1, range: 360, sound: 'shotgun', season: 2,
  },
  car: {
    id: 'car', name: 'Compact Assault Rifle', ammo: 'light', damage: 18, rpm: 640, mag: 24,
    spread: 0.045, speed: 2100, reload: 1.8, auto: true, len: 40, kick: 1.1,
    pellets: 1, rarityBase: 1, range: 720, sound: 'ar', season: 2,
  },
  dhsmg: {
    id: 'dhsmg', name: 'Dual Hyper SMGs', ammo: 'light', damage: 11, rpm: 1260, mag: 60,
    spread: 0.072, speed: 1900, reload: 2.4, auto: true, len: 36, kick: 0.8,
    pellets: 1, rarityBase: 2, range: 580, sound: 'smg', season: 2, dual: true,
  },
  vsniper: {
    id: 'vsniper', name: 'Vector Sniper', ammo: 'heavy', damage: 88, rpm: 38, mag: 4,
    spread: 0.005, speed: 3600, reload: 2.7, auto: false, len: 60, kick: 4.4,
    pellets: 1, rarityBase: 2, range: 1500, sound: 'sniper', season: 2,
  },
  launcher: {
    id: 'launcher', name: 'Grenade Launcher', ammo: 'rockets', damage: 85, rpm: 45, mag: 4,
    spread: 0.02, speed: 820, reload: 3.0, auto: false, len: 46, kick: 3.6,
    pellets: 1, rarityBase: 3, range: 1000, sound: 'rpg', explosive: true, blast: 110,
  },
};

export const WEAPON_IDS = Object.keys(WEAPONS);

// Higher tiers are much harder to find: about 64% common, 25% rare,
// 9% epic and 2% legendary before any boost. Mythic never rolls.
export function rollRarity(base = 0, boost = 0) {
  const r = Math.random() + boost;
  let idx = 0;
  if (r > 0.98) idx = 3;
  else if (r > 0.89) idx = 2;
  else if (r > 0.64) idx = 1;
  return Math.min(LEGENDARY, Math.max(base, idx));
}

export function makeWeapon(id, rarity) {
  const def = WEAPONS[id];
  return { id, def, rarity: Math.min(MAX_RARITY, rarity ?? rollRarity(def.rarityBase)), mag: def.mag };
}

export function weaponDamage(w, dmgMult = 1) {
  return w.def.damage * RARITIES[w.rarity].mult * dmgMult;
}

export function weaponLabel(w) {
  return `${RARITIES[w.rarity].name} ${w.def.name}`;
}

// Draws a top-down gun with the muzzle pointing along +x, grip at the origin.
export function drawGun(ctx, w, scale = 1, flash = 0) {
  const d = w.def;
  const rar = RARITIES[w.rarity];
  ctx.save();
  ctx.scale(scale, scale);
  const dark = '#2a2b35';
  const metal = '#4a4e5c';
  const wood = '#7a4a2b';

  const body = (x, y, wd, ht, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, wd, ht);
  };

  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(0,0,0,0.35)';

  if (d.id === 'pistol') {
    body(0, -3, 18, 6, metal);
    body(2, -5, 12, 2.5, dark);
    body(0, -2, 6, 6, dark);
    body(-1, -2.5, 2, 5, rar.color);
  } else if (d.id === 'smg') {
    body(0, -4, 22, 8, metal);
    body(20, -2, 14, 4, dark);
    body(6, 2, 6, 9, dark);
    body(-6, -3, 8, 6, rar.color);
    body(24, -6, 3, 3, dark);
  } else if (d.id === 'ar') {
    body(0, -4.5, 28, 9, metal);
    body(26, -2, 20, 4, dark);
    body(10, 3, 7, 10, dark);
    body(-10, -4, 12, 8, rar.color);
    body(4, -7, 10, 3, dark);
  } else if (d.id === 'shotgun') {
    body(0, -4, 26, 9, wood);
    body(24, -3, 20, 6, dark);
    body(28, 2, 14, 4, metal);
    body(-9, -4, 9, 8, rar.color);
  } else if (d.id === 'sniper') {
    body(0, -3.5, 30, 7, dark);
    body(28, -1.5, 30, 3, metal);
    body(6, -8, 14, 5, rar.color);
    body(-12, -4, 12, 8, metal);
    body(14, -6, 4, 2, dark);
  } else if (d.id === 'uzi') {
    body(0, -4, 20, 8, metal);
    body(18, -2, 8, 4, dark);
    body(4, 2, 6, 10, dark);
    body(-8, -3, 8, 6, rar.color);
    body(6, -7, 3, 3, dark);
  } else if (d.id === 'burst') {
    body(0, -4, 28, 8, metal);
    body(26, -2, 17, 4, dark);
    body(6, -8, 12, 4, rar.color);
    body(10, 3, 6, 11, dark);
    body(-10, -4, 11, 8, wood);
  } else if (d.id === 'dmr') {
    body(0, -3.5, 34, 7, wood);
    body(32, -1.5, 24, 3, metal);
    body(8, -9, 15, 5, rar.color);
    body(-12, -4, 12, 8, dark);
    body(2, 3, 7, 9, dark);
  } else if (d.id === 'lmg') {
    body(0, -5, 34, 10, metal);
    body(32, -3, 22, 6, dark);
    body(4, 4, 12, 12, dark);
    body(-12, -5, 12, 10, rar.color);
    body(16, -9, 14, 4, dark);
  } else if (d.id === 'deagle') {
    body(0, -3, 20, 7, metal);
    body(2, -6, 12, 3, dark);
    body(-2, 2, 7, 9, dark);
    body(-2, -3.5, 4, 6, rar.color);
  } else if (d.id === 'tactical') {
    body(0, -4, 28, 9, '#3f4a5c');
    body(26, -3, 18, 6, dark);
    body(8, 3, 8, 11, dark);
    body(-10, -4, 10, 8, rar.color);
  } else if (d.id === 'minigun') {
    body(0, -7, 34, 14, metal);
    body(32, -8, 26, 4, dark);
    body(32, -2, 26, 4, dark);
    body(32, 4, 26, 4, dark);
    body(-10, -8, 12, 16, rar.color);
    body(8, 5, 8, 10, dark);
  } else if (d.id === 'launcher') {
    body(0, -6, 34, 12, '#5d6b3f');
    body(32, -7, 10, 14, dark);
    body(6, -10, 14, 5, rar.color);
    body(-8, -5, 10, 10, dark);
  } else if (d.id === 'flamer') {
    body(0, -5, 30, 10, '#5a3a2a');
    body(28, -3, 14, 6, dark);
    body(42, -4, 5, 8, '#ff7a1a');
    body(4, 5, 14, 8, '#c9562a');
    body(-8, -4, 9, 8, rar.color);
    body(14, -9, 8, 4, metal);
  } else if (d.id === 'hsniper') {
    body(0, -4.5, 34, 9, '#2b2228');
    body(32, -2, 32, 4, metal);
    body(58, -3.5, 6, 7, dark);
    body(6, -10, 18, 6, rar.color);
    body(-14, -5, 14, 10, '#4a2a22');
    body(10, 4, 6, 9, dark);
  } else if (d.id === 'drum') {
    body(0, -5, 26, 10, '#4a3f3a');
    body(24, -3, 16, 6, dark);
    ctx.fillStyle = '#6b5148';
    ctx.beginPath();
    ctx.arc(12, 7, 7, 0, Math.PI * 2);
    ctx.fill();
    body(-9, -4, 9, 8, rar.color);
  } else if (d.id === 'cinder') {
    body(0, -4, 24, 8, '#3a2e2e');
    body(22, -2, 14, 4, dark);
    body(6, 2, 6, 10, '#ff6a2a');
    body(-7, -3, 8, 6, rar.color);
    body(10, -7, 8, 3, '#ff9f43');
  } else if (d.id === 'crossbow') {
    body(0, -3, 34, 6, '#6b4a2f');
    body(30, -1, 24, 2, metal);
    body(-2, -16, 4, 32, '#3a2a20');
    body(8, -15, 3, 30, metal);
    body(-6, -3, 8, 6, rar.color);
    body(4, 2, 6, 8, dark);
  } else if (d.id === 'hypershot') {
    body(0, -4.5, 28, 9, '#3f4a5c');
    body(26, -3, 18, 6, dark);
    body(4, -7, 14, 3, rar.color);
    body(8, 3, 8, 11, dark);
    body(30, -6, 8, 3, '#7ee8fa');
  } else if (d.id === 'car') {
    body(0, -4, 24, 8, '#4a4e5c');
    body(22, -2, 18, 4, dark);
    body(8, 2, 6, 10, dark);
    body(-8, -4, 10, 8, rar.color);
    body(2, -7, 9, 3, dark);
  } else if (d.id === 'dhsmg') {
    body(0, -9, 18, 7, metal);
    body(0, 2, 18, 7, metal);
    body(16, -7, 12, 4, dark);
    body(16, 3, 12, 4, dark);
    body(-6, -8, 7, 16, rar.color);
    body(4, -1, 5, 4, dark);
  } else if (d.id === 'vsniper') {
    body(0, -4, 34, 8, '#2b2f3a');
    body(32, -1.5, 28, 3, metal);
    body(6, -9, 16, 5, rar.color);
    body(-12, -4, 12, 8, dark);
    body(20, -6, 8, 2, '#7ee8fa');
  } else if (d.id === 'rpg') {
    body(0, -6, 46, 12, '#5d6b3f');
    body(40, -7, 6, 14, dark);
    body(-10, -5, 10, 10, dark);
    body(10, -10, 16, 5, rar.color);
  }

  if (flash > 0) {
    ctx.globalAlpha = flash;
    ctx.fillStyle = '#ffe9a8';
    const fx = (d.len || 40) + 4;
    ctx.beginPath();
    ctx.moveTo(fx, 0);
    ctx.lineTo(fx + 12 + Math.random() * 6, -6);
    ctx.lineTo(fx + 8, 0);
    ctx.lineTo(fx + 12 + Math.random() * 6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  ctx.restore();
}
