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

export class Actor {
  constructor(opts) {
    this.id = opts.id;
    this.name = opts.name;
    this.isBot = !!opts.isBot;
    this.isAlly = !!opts.isAlly;
    this.team = opts.team ?? (opts.isBot ? opts.id : 0);
    this.downed = false;
    this.bleed = 0;
    this.reviveT = 0;
    this.reviving = null;
    this.downT = 0;
    this.x = opts.x ?? 0;
    this.y = opts.y ?? 0;
    this.r = 17;
    this.angle = rand(TAU);
    this.aim = this.angle;
    this.vx = 0;
    this.vy = 0;
    this.speed = opts.isBot ? rand(196, 176) : 210;
    this.hp = opts.hp ?? 100;
    this.maxHp = opts.maxHp ?? 100;
    this.shield = opts.shield ?? 0;
    this.maxShield = 100;
    this.alive = true;
    this.state = opts.state ?? 'ground';
    this.weapon = opts.weapon ?? null;
    this.weapons = opts.weapons ?? [null, null, null, null, null];
    this.slot = 0;
    this.ammo = { light: 0, medium: 0, heavy: 0, shells: 0 };
    this.wood = 0;
    this.heals = 0;
    this.bandages = 0;
    this.smallPots = 0;
    this.bigPots = 0;
    this.fireCd = 0;
    this.reloadT = 0;
    this.healT = 0;
    this.healTotal = 0;
    this.healKind = null;
    this.swingT = 0;
    this.switchCd = 0;
    this.hitFlash = 0;
    this.muzzle = 0;
    this.lastHitT = 99;
    this.lastAttacker = null;
    this.kills = 0;
    this.damage = 0;
    this.skill = opts.skill || rollSkill(!!opts.isAlly);
    this.look = this.angle;
    this.shirt = opts.shirt || pick(SHIRTS);
    this.pants = opts.pants || pick(PANTS);
    this.skin = opts.skin || pick(SKINS);
    this.hair = opts.hair || pick(HAIRS);
    this.ev = opts.ev || {};
    this.car = null;
    this.buildMode = false;
    this.toolActive = false;
  }

  static HEAL_TIME = { medkit: 2.8, bandage: 1.6, small: 1.2, big: 2.2 };

  ammoFor(w) {
    if (!w) return 0;
    return this.ammo[w.ammo] || 0;
  }

  startReload() {
    const w = this.weapon;
    if (!w || this.reloadT > 0 || this.healT > 0) return false;
    if (w.mag >= w.magSize) return false;
    if (this.ammoFor(w) <= 0) return false;
    this.reloadT = w.reload || 1.6;
    return true;
  }

  finishReload() {
    const w = this.weapon;
    if (!w) return;
    const need = w.magSize - w.mag;
    const have = this.ammoFor(w);
    const take = Math.min(need, have);
    w.mag += take;
    this.ammo[w.ammo] = have - take;
    this.reloadT = 0;
  }

  healCountFor(kind) {
    if (kind === 'bandage') return this.bandages || 0;
    if (kind === 'small') return this.smallPots || 0;
    if (kind === 'big') return this.bigPots || 0;
    return this.heals || 0;
  }

  canHealKind(kind = 'medkit') {
    if (this.healT > 0 || this.reloadT > 0) return false;
    if (this.healCountFor(kind) <= 0) return false;
    if (kind === 'bandage' || kind === 'medkit') return this.hp < this.maxHp || this.shield < this.maxShield;
    return this.shield < this.maxShield;
  }

  startHeal(kind = 'medkit') {
    if (!this.canHealKind(kind)) return false;
    this.healKind = kind;
    this.healT = Actor.HEAL_TIME[kind] || 2.8;
    this.healTotal = this.healT;
    this.reloadT = 0;
    return true;
  }

  applyHeal() {
    const kind = this.healKind || 'medkit';
    if (this.ev) this.ev.heals = (this.ev.heals || 0) + 1;
    if (kind === 'bandage') {
      this.bandages = Math.max(0, this.bandages - 1);
      this.hp = Math.min(this.maxHp, this.hp + 20);
    } else if (kind === 'small') {
      this.smallPots = Math.max(0, this.smallPots - 1);
      this.shield = Math.min(this.maxShield, this.shield + 25);
    } else if (kind === 'big') {
      this.bigPots = Math.max(0, this.bigPots - 1);
      this.shield = Math.min(this.maxShield, this.shield + 50);
    } else {
      this.heals = Math.max(0, this.heals - 1);
      this.hp = Math.min(this.maxHp, this.hp + 45);
      this.shield = Math.min(this.maxShield, this.shield + 25);
    }
    this.healT = 0;
    this.healKind = null;
  }

  updateTimers(dt, game) {
    if (this.downed && this.alive) {
      this.bleed -= dt;
      this.downT += dt;
      if (this.bleed <= 0) {
        game.eliminate(this, this.lastAttacker, 'bleed');
        return;
      }
    }
    this.fireCd = Math.max(0, this.fireCd - dt);
    this.swingT = Math.max(0, this.swingT - dt);
    this.switchCd = Math.max(0, (this.switchCd || 0) - dt);
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.muzzle = Math.max(0, this.muzzle - dt);
    this.lastHitT += dt;
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (this.reloadT <= 0) this.finishReload();
    }
    if (this.healT > 0) {
      this.healT -= dt;
      if (this.healT <= 0) this.applyHeal();
    }
    const w = this.weapon;
    if (w && w.mag <= 0 && this.reloadT <= 0 && this.healT <= 0 && this.ammoFor(w) > 0) this.startReload();
  }

  nearestEnemy(actors, maxDist = 900) {
    let best = null;
    let bestD = maxDist * maxDist;
    for (const o of actors) {
      if (o === this || !o.alive || o.state !== 'ground' || o.team === this.team || o.downed) continue;
      const dx = o.x - this.x, dy = o.y - this.y;
      const d2 = dx * dx + dy * dy;
      if (d2 < bestD) {
        bestD = d2;
        best = o;
      }
    }
    return best;
  }
}
