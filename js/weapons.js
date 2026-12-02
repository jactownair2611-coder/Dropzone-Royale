export const RARITIES = [
  { id: 'common', name: 'Common', color: '#a7b0bf', dark: '#6b7484', mult: 1.0 },
  { id: 'rare', name: 'Rare', color: '#4c9aff', dark: '#2a63b8', mult: 1.12 },
  { id: 'epic', name: 'Epic', color: '#b26bff', dark: '#7434c9', mult: 1.26 },
  { id: 'legendary', name: 'Legendary', color: '#ffb830', dark: '#c07d00', mult: 1.42 },
];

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
};

export const WEAPON_IDS = Object.keys(WEAPONS);

export function rollRarity(base = 0, boost = 0) {
  const r = Math.random() + boost;
  let idx = 0;
  if (r > 0.94) idx = 3;
  else if (r > 0.78) idx = 2;
  else if (r > 0.5) idx = 1;
  return Math.max(base, idx);
}

export function makeWeapon(id, rarity) {
  const def = WEAPONS[id];
  return { id, def, rarity: Math.min(3, rarity ?? rollRarity(def.rarityBase)), mag: def.mag };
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
