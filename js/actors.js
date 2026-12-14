import { clamp, dist, angleTo, rand, pick, TAU } from './util.js';
import { makeWeapon, weaponDamage, RARITIES, AMMO } from './weapons.js';

const NAMES = [
  'Pebble', 'Mango', 'Scooter', 'Nova', 'Biscuit', 'Turbo', 'Waffle', 'Juno', 'Bandit', 'Pickle',
  'Echo', 'Rocket', 'Sprout', 'Domino', 'Cosmo', 'Pixel', 'Bubbles', 'Tango', 'Fizz', 'Comet',
  'Dizzy', 'Gizmo', 'Moose', 'Noodle', 'Panda', 'Quill', 'Rumble', 'Socks', 'Tofu', 'Velvet',
  'Yoshi', 'Ziggy', 'Ace', 'Blaze', 'Cocoa', 'Dash', 'Ember', 'Flint', 'Ghost', 'Honey',
  'Raven', 'Storm', 'Viper', 'Orbit', 'Kite', 'Drift', 'Sable', 'Onyx', 'Quartz', 'Maple',
  'Cedar', 'Ash', 'River', 'Lake', 'Summit', 'Ridge', 'Cliff', 'Dune', 'Mirage', 'Frost',
  'Glitch', 'Static', 'Circuit', 'Bolt', 'Spark', 'NovaX', 'CometX', 'Lumen', 'Shade',
  'Brick', 'Mortar', 'Plank', 'Spike', 'Ramp', 'Tower', 'Vault', 'Cache', 'Loot', 'Crown',
  'Rex', 'Kai', 'Mira', 'Zoe', 'Ivy', 'Finn', 'Jade', 'Knox', 'Lux', 'Nyx',
  'Orion', 'Phoenix', 'Quest', 'Rune', 'Thorn', 'Umbra', 'Vale', 'Wisp', 'Xen',
  'Yara', 'Zane', 'Atlas', 'Blade', 'Cinder', 'Drake', 'EchoX', 'Fang', 'Gage', 'Hawk',
  'Indigo', 'Jett', 'Kade', 'Lance', 'Moss', 'Nash', 'OnyxX', 'Pike', 'Quinn', 'Rook',
];

const SHIRTS = ['#ff7a3d', '#3fa9f5', '#8e6bff', '#2ec4b6', '#ff5d8f', '#ffd23f', '#7bc950', '#ff9f43', '#5f6caf', '#e85d75'];
const PANTS = ['#39415c', '#5a4a42', '#2f4858', '#6a4c93', '#4a5d23', '#3b3b58'];
const SKINS = ['#f7c79a', '#e8b083', '#c98d5c', '#9c6b43', '#6f4a2f', '#f2d0b0'];
const HAIRS = ['#2b1d16', '#4a2f1e', '#8b5a2b', '#e0c068', '#1c1c28', '#b33b3b'];

export const BOT_NAMES = NAMES;

export const SKILLS = {
  recruit: { id: 'recruit', name: 'Recruit', acc: 0.88, react: 1.15, dmg: 0.48, aggro: 0.95, sense: 1.0 },
  regular: { id: 'regular', name: 'Regular', acc: 1.08, react: 0.9, dmg: 0.58, aggro: 1.12, sense: 1.12 },
  veteran: { id: 'veteran', name: 'Veteran', acc: 1.28, react: 0.68, dmg: 0.7, aggro: 1.28, sense: 1.28 },
  elite: { id: 'elite', name: 'Elite', acc: 1.48, react: 0.5, dmg: 0.82, aggro: 1.42, sense: 1.42 },
};

export const SKILL_TABLE = [
  { skill: 'recruit', weight: 14 },
  { skill: 'regular', weight: 34 },
  { skill: 'veteran', weight: 34 },
  { skill: 'elite', weight: 18 },
];

export function rollSkill(ally = false) {
  const table = ally
    ? [{ skill: 'regular', weight: 38 }, { skill: 'veteran', weight: 42 }, { skill: 'elite', weight: 20 }]
    : SKILL_TABLE;
  const total = table.reduce((n, r) => n + r.weight, 0);
  let r = Math.random() * total;
  for (const row of table) {
    r -= row.weight;
    if (r <= 0) return SKILLS[row.skill];
  }
  return SKILLS.regular;
}

// Re-export full Actor implementation from last good commit, then callers get harder SKILLS/NAMES above.
// NOTE: CDN export * would override our SKILLS. Instead load Actor class body from pinned commit via import rename.
export { Actor } from 'https://cdn.jsdelivr.net/gh/jactownair2611-coder/Dropzone-Royale@f0ce0a0c/js/actors.js';
