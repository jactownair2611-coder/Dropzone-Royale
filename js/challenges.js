// Daily challenges. Four quest givers stand around the island, three
// challenges each. The set re-rolls every day at local midnight and every
// completed challenge pays rank xp.
import { mulberry32 } from './util.js';
import { RARITIES } from './weapons.js';

export const QUEST_NPCS = [
  {
    id: 'flint', name: 'Sergeant Flint', role: 'Combat',
    line: 'Show me what you can do with a weapon.',
    skin: { shirt: '#5d6b4a', pants: '#2f3a26', skin: '#c98d5c', hair: '#2b1d16', hat: 'helmet', hatColor: '#4a5a36' },
    pool: ['killClass', 'killAny', 'dmgClass', 'top'],
  },
  {
    id: 'wren', name: 'Scout Wren', role: 'Loot',
    line: 'The island is full of treasure. Go find it.',
    skin: { shirt: '#3fa9f5', pants: '#2b2d42', skin: '#f2d0b0', hair: '#b33b3b', hat: 'cap', hatColor: '#ffd23f' },
    pool: ['find', 'chests', 'supply', 'land'],
  },
  {
    id: 'moss', name: 'Tinker Moss', role: 'Builder',
    line: 'Walls, wheels and wood. That is how you survive.',
    skin: { shirt: '#c98d5c', pants: '#4a3324', skin: '#9c6b43', hair: '#1c1c28', hat: 'beanie', hatColor: '#7bc950' },
    pool: ['walls', 'trees', 'drive', 'revive', 'heals'],
  },
  {
    id: 'sage', name: 'Ember Sage', role: 'Volcano',
    line: 'The volcano tests everyone. Pass the test.',
    skin: { shirt: '#ff6a2a', pants: '#3a1a10', skin: '#6f4a2f', hair: '#ffd23f', hat: 'none', hatColor: '#ff6a2a' },
    pool: ['guards', 'bossDmg', 'survive', 'landVolcano', 'supply'],
  },
];

// Weapon families used by challenges.
export const WEAPON_CLASS = {
  pistol: 'pistol', deagle: 'pistol',
  smg: 'smg', uzi: 'smg', cinder: 'smg',
  ar: 'ar', burst: 'ar', lmg: 'ar', minigun: 'ar',
  shotgun: 'shotgun', tactical: 'shotgun', drum: 'shotgun',
  sniper: 'sniper', dmr: 'sniper', hsniper: 'sniper',
  rpg: 'explosive', launcher: 'explosive', flamer: 'explosive',
};
const CLASS_NAME = {
  pistol: ['pistol', 'pistols'], smg: ['SMG', 'SMGs'], ar: ['assault rifle', 'assault rifles'],
  shotgun: ['shotgun', 'shotguns'], sniper: ['sniper', 'snipers'], explosive: ['explosive', 'explosives'],
};
const BIOME_NAMES = {
  meadow: 'the Meadows', forest: 'the Deep Forest', snow: 'the Frozen Peaks', desert: 'the Desert',
  swamp: 'the Swamp', autumn: 'the Autumn Woods', volcano: 'the Volcano',
};
const an = (w) => (/^[aeiouAEIOU]/.test(w) || /^SMG/.test(w) ? 'an' : 'a');

// Each maker returns { key, text, target, rp, max? } using the day's rng.
const MAKERS = {
  killClass(r) {
    const cls = ['smg', 'ar', 'shotgun', 'sniper', 'pistol'][Math.floor(r() * 5)];
    const n = 2 + Math.floor(r() * 3);
    return { key: `kill:${cls}`, text: `Eliminate ${n} players with ${an(CLASS_NAME[cls][0])} ${CLASS_NAME[cls][0]}`, target: n, rp: 160 + n * 30 };
  },
  killAny(r) {
    const n = 5 + Math.floor(r() * 6);
    return { key: 'kills', text: `Eliminate ${n} players`, target: n, rp: 120 + n * 18 };
  },
  dmgClass(r) {
    const cls = ['smg', 'ar', 'shotgun', 'sniper'][Math.floor(r() * 4)];
    const n = [300, 500, 800][Math.floor(r() * 3)];
    return { key: `dmg:${cls}`, text: `Deal ${n} damage with ${CLASS_NAME[cls][1]}`, target: n, rp: 120 + n / 5 };
  },
  top(r) {
    const n = r() < 0.5 ? 10 : 5;
    return { key: `top${n}`, text: `Finish in the top ${n}`, target: 1, rp: n === 5 ? 260 : 180 };
  },
  find(r) {
    const cls = ['sniper', 'shotgun', 'ar', 'smg'][Math.floor(r() * 4)];
    const rar = r() < 0.55 ? 3 : 2;
    const rn = RARITIES[rar].name.toLowerCase();
    return { key: `find:${cls}:${rar}`, text: `Find ${an(rn)} ${rn} ${CLASS_NAME[cls][0]}`, target: 1, rp: rar === 3 ? 240 : 150 };
  },
  chests(r) {
    const n = 3 + Math.floor(r() * 6);
    return { key: 'chests', text: `Open ${n} chests`, target: n, rp: 100 + n * 15 };
  },
  supply(r) {
    const n = r() < 0.7 ? 1 : 2;
    return { key: 'supply', text: n === 1 ? 'Search a supply drop' : 'Search 2 supply drops', target: n, rp: 180 + n * 60 };
  },
  land(r) {
    const b = ['meadow', 'forest', 'snow', 'desert', 'swamp', 'autumn'][Math.floor(r() * 6)];
    return { key: `land:${b}`, text: `Land in ${BIOME_NAMES[b]}`, target: 1, rp: 110 };
  },
  landVolcano() {
    return { key: 'land:volcano', text: 'Land in the Volcano', target: 1, rp: 130 };
  },
  walls(r) {
    const n = [5, 10, 15][Math.floor(r() * 3)];
    return { key: 'walls', text: `Build ${n} walls`, target: n, rp: 90 + n * 8 };
  },
  trees(r) {
    const n = 3 + Math.floor(r() * 5);
    return { key: 'trees', text: `Chop down ${n} trees`, target: n, rp: 90 + n * 12 };
  },
  drive(r) {
    const n = [1000, 2000, 3000][Math.floor(r() * 3)];
    return { key: 'drive', text: `Drive ${n.toLocaleString('en-US')} m in cars`, target: n, rp: 110 + n / 25 };
  },
  revive(r) {
    const n = r() < 0.6 ? 1 : 2;
    return { key: 'revives', text: `Revive ${n === 1 ? 'a teammate' : '2 teammates'} in Duo or Squad`, target: n, rp: 150 + n * 40 };
  },
  heals(r) {
    const n = 2 + Math.floor(r() * 4);
    return { key: 'heals', text: `Use ${n} med kits`, target: n, rp: 90 + n * 15 };
  },
  guards(r) {
    const n = 1 + Math.floor(r() * 3);
    return { key: 'guards', text: n === 1 ? 'Defeat a fortress guard' : `Defeat ${n} fortress guards`, target: n, rp: 170 + n * 45 };
  },
  bossDmg(r) {
    const n = [100, 150, 200][Math.floor(r() * 3)];
    return { key: 'bossDmg', text: `Deal ${n} damage to Lava`, target: n, rp: 200 + n / 2 };
  },
  survive(r) {
    const n = 3 + Math.floor(r() * 3);
    return { key: 'storms', text: `Survive ${n} storm circles`, target: n, rp: 100 + n * 25 };
  },
};

function seedFor(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// Local calendar day, so challenges roll over at 12:00 am where the player is.
export function dayKey(d = new Date()) {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

export function msToReset(d = new Date()) {
  const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1, 0, 0, 0, 0);
  return next - d;
}

const cache = new Map();
// The 12 challenges for a day: 3 per quest giver, same for every player.
export function dailyChallenges(day = dayKey()) {
  if (cache.has(day)) return cache.get(day);
  const out = [];
  const used = new Set(); // no repeats across the four quest givers
  QUEST_NPCS.forEach((npc, ni) => {
    const r = mulberry32(seedFor(`${day}:${npc.id}`));
    const pool = npc.pool.slice();
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    let k = 0;
    for (let n = 0; n < pool.length * 6 && k < 3; n++) {
      const c = MAKERS[pool[n % pool.length]](r);
      if (used.has(c.key)) continue;
      used.add(c.key);
      c.rp = Math.round(c.rp / 10) * 10;
      c.id = `${day}:${npc.id}:${k}`;
      c.npc = ni;
      out.push(c);
      k++;
    }
  });
  cache.set(day, out);
  return out;
}

// How far a match's event counters move a challenge.
export function evValue(ev, key) {
  if (!ev) return 0;
  if (key.startsWith('find:')) {
    const [, cls, rar] = key.split(':');
    return ev[`find:${cls}:${rar}`] || 0;
  }
  return ev[key] || 0;
}

// Record a weapon pickup in a match's event counters.
export function recordFind(ev, weap) {
  if (!ev || !weap) return;
  const cls = WEAPON_CLASS[weap.def.id];
  if (!cls) return;
  for (let r = 0; r <= weap.rarity; r++) ev[`find:${cls}:${r}`] = (ev[`find:${cls}:${r}`] || 0) + 1;
}
