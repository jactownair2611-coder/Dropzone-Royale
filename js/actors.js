import { clamp, dist, angleTo, rand, pick, TAU } from './util.js';
import { makeWeapon, weaponDamage, RARITIES, AMMO } from './weapons.js';

// Expanded, more diverse bot name pool.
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
  'SableX', 'Talon', 'Umber', 'Vex', 'Warden', 'Xander', 'Yukon', 'Zephyr', 'Arrow', 'Bramble',
  'Cipher', 'Dusk', 'EmberX', 'Flux', 'Grit', 'Haze', 'Ion', 'Jinx', 'Knurl', 'Lark',
];

const SHIRTS = ['#ff7a3d', '#3fa9f5', '#8e6bff', '#2ec4b6', '#ff5d8f', '#ffd23f', '#7bc950', '#ff9f43', '#5f6caf', '#e85d75'];
const PANTS = ['#39415c', '#5a4a42', '#2f4858', '#6a4c93', '#4a5d23', '#3b3b58'];
const SKINS = ['#f7c79a', '#e8b083', '#c98d5c', '#9c6b43', '#6f4a2f', '#f2d0b0'];
const HAIRS = ['#2b1d16', '#4a2f1e', '#8b5a2b', '#e0c068', '#1c1c28', '#b33b3b'];

export const BOT_NAMES = NAMES;

// Harder skill tiers — veteran/elite actually feel dangerous.
// acc = aim accuracy mult, react = reaction delay mult (lower = faster),
// dmg = damage mult, aggro = aggression, sense = detection range mult.
export const SKILLS = {
  recruit: { id: 'recruit', name: 'Recruit', acc: 0.82, react: 1.28, dmg: 0.42, aggro: 0.88, sense: 0.92 },
  regular: { id: 'regular', name: 'Regular', acc: 1.12, react: 0.88, dmg: 0.62, aggro: 1.15, sense: 1.15 },
  veteran: { id: 'veteran', name: 'Veteran', acc: 1.38, react: 0.58, dmg: 0.78, aggro: 1.38, sense: 1.36 },
  elite:   { id: 'elite',   name: 'Elite',   acc: 1.62, react: 0.38, dmg: 0.92, aggro: 1.55, sense: 1.55 },
};

// More veterans and elites in the field so difficulty is felt.
export const SKILL_TABLE = [
  { skill: 'recruit', weight: 10 },
  { skill: 'regular', weight: 28 },
  { skill: 'veteran', weight: 38 },
  { skill: 'elite',   weight: 24 },
];

export function rollSkill(ally = false) {
  // Allies skew even stronger so squadmates are useful.
  const table = ally
    ? [
        { skill: 'regular', weight: 28 },
        { skill: 'veteran', weight: 44 },
        { skill: 'elite',   weight: 28 },
      ]
    : SKILL_TABLE;
  const total = table.reduce((n, r) => n + r.weight, 0);
  let r = Math.random() * total;
  for (const row of table) {
    r -= row.weight;
    if (r <= 0) return SKILLS[row.skill];
  }
  return SKILLS.regular;
}

// Re-export Actor class from the pinned good commit.
// Local SKILLS / BOT_NAMES / rollSkill above override the soft ones from CDN.
export { Actor } from 'https://cdn.jsdelivr.net/gh/jactownair2611-coder/Dropzone-Royale@f0ce0a0c/js/actors.js';
