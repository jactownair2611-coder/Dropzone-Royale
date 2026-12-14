import { clamp, dist, angleTo, rand, pick, TAU } from '../util.js';
import { makeWeapon, weaponDamage, RARITIES, AMMO } from '../weapons.js';

const NAMES = [
  'Pebble', 'Mango', 'Scooter', 'Nova', 'Biscuit', 'Turbo', 'Waffle', 'Juno', 'Bandit', 'Pickle',
  'Echo', 'Rocket', 'Sprout', 'Domino', 'Cosmo', 'Pixel', 'Bubbles', 'Tango', 'Fizz', 'Comet',
  'Dizzy', 'Gizmo', 'Moose', 'Noodle', 'Panda', 'Quill', 'Rumble', 'Socks', 'Tofu', 'Velvet',
  'Yoshi', 'Ziggy', 'Ace', 'Blaze', 'Cocoa', 'Dash', 'Ember', 'Flint', 'Ghost', 'Honey',
];

const SHIRTS = ['#ff7a3d', '#3fa9f5', '#8e6bff', '#2ec4b6', '#ff5d8f', '#ffd23f', '#7bc950', '#ff9f43', '#5f6caf', '#e85d75'];
const PANTS = ['#39415c', '#5a4a42', '#2f4858', '#6a4c93', '#4a5d23', '#3b3b58'];
const SKINS = ['#f7c79a', '#e8b083', '#c98d5c', '#9c6b43', '#6f4a2f', '#f2d0b0'];
const HAIRS = ['#2b1d16', '#4a2f1e', '#8b5a2b', '#e0c068', '#1c1c28', '#b33b3b'];

export const BOT_NAMES = NAMES;

export const SKILLS = {
  recruit: { id: 'recruit', name: 'Recruit', acc: 0.74, react: 1.4, dmg: 0.34, aggro: 0.8, sense: 0.9 },
  regular: { id: 'regular', name: 'Regular', acc: 0.95, react: 1, dmg: 0.44, aggro: 1, sense: 1 },
  veteran: { id: 'veteran', name: 'Veteran', acc: 1.12, react: 0.8, dmg: 0.5, aggro: 1.16, sense: 1.12 },
  elite: { id: 'elite', name: 'Elite', acc: 1.3, react: 0.62, dmg: 0.56, aggro: 1.32, sense: 1.25 },
};

export const SKILL_TABLE = [
  { skill: 'recruit', weight: 30 },
  { skill: 'regular', weight: 40 },
  { skill: 'veteran', weight: 22 },
  { skill: 'elite', weight: 8 },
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
    this.hp = 100;
    this.shield = 0;
    this.maxHp = 100;
    this.maxShield = 100;
    this.alive = true;
    this.state = 'bus';
    this.alt = 0;
    this.landX = 0;
    this.landY = 0;
    this.weapons = [null, null, null, null, null];
    this.slot = 0;
    this.toolActive = false;
    this.tool = opts.tool || null;
    this.glider = opts.glider || null;
    this.wood = 0;
    this.swingT = 0;
    this.switchCd = 0;
    this.skill = opts.skill || SKILLS.regular;
    this.dmgMult = opts.isBot ? this.skill.dmg : 1;
    this.ammo = { light: 0, heavy: 0, shells: 0, rockets: 0 };
    this.heals = 0;
    // Season 2 consumables.
    this.bandages = 0;
    this.smallPots = 0;
    this.bigPots = 0;
    this.fireCd = 0;
    this.reloadT = 0;
    this.reloadTotal = 0;
    this.healT = 0;
    this.healKind = null;
    this.kills = 0;
    this.damage = 0;
    this.hitFlash = 0;
    this.muzzle = 0;
    this.walk = rand(TAU);
    this.moving = false;
    this.airborne = false;
    const preset = opts.preset || null;
    this.skin = preset ? { ...preset } : {
      shirt: opts.shirt || pick(SHIRTS),
      pants: opts.pants || pick(PANTS),
      skin: opts.skin || pick(SKINS),
      hair: opts.hair || pick(HAIRS),
      hat: opts.hat ?? (Math.random() < 0.45 ? pick(['cap', 'beanie', 'helmet', 'none']) : 'none'),
      hatColor: pick(SHIRTS),
    };
    this.place = 0;
    this.lastAttacker = null;
    this.lastHitT = 0;
    this.crouch = false;
    this.thinkT = rand(0.4);
    this.stuckT = 0;
    this.lookAround = rand(TAU);
  }

  get weapon() { return this.weapons[this.slot]; }

  hasWeapon() { return !!this.weapon && !this.downed; }

  isStanding() { return this.alive && !this.downed && this.state === 'ground'; }

  ammoFor(w) { return w ? this.ammo[w.def.ammo] : 0; }

  giveAmmo(type, n) {
    const max = AMMO[type]?.max ?? 200;
    this.ammo[type] = clamp((this.ammo[type] || 0) + n, 0, max);
  }

  pickWeapon(w, game) {
    if (!w) return;
    const empty = this.weapons.indexOf(null);
    if (empty >= 0) {
      this.weapons[empty] = w;
      this.slot = empty;
    } else {
      this.weapons[this.slot] = w;
    }
    this.toolActive = false;
    this.giveAmmo(w.def.ammo, w.def.mag * 2);
    if (game && !this.isBot) game.toastFor(this, `${RARITIES[w.rarity].name} ${w.def.name}`);
  }

  switchTo(i) {
    if (i === this.slot && !this.toolActive) return;
    if (!this.weapons[i]) return;
    this.slot = i;
    this.toolActive = false;
    this.reloadT = 0;
    this.healT = 0;
  }

  equipTool() {
    if (!this.tool) return false;
    this.toolActive = true;
    this.reloadT = 0;
    this.healT = 0;
    return true;
  }

  weaponAt(i) { return this.weapons[i] || null; }

  weaponCount() { return this.weapons.filter(Boolean).length; }

  startReload() {
    const w = this.weapon;
    if (!w || this.reloadT > 0) return;
    if (w.mag >= w.def.mag) return;
    if (this.ammoFor(w) <= 0) return;
    this.reloadTotal = w.def.reload;
    this.reloadT = w.def.reload;
    this.healT = 0;
  }

  finishReload() {
    const w = this.weapon;
    if (!w) return;
    const need = w.def.mag - w.mag;
    const have = this.ammoFor(w);
    const take = Math.min(need, have);
    w.mag += take;
    this.ammo[w.def.ammo] -= take;
  }

  canFire() {
    const w = this.weapon;
    if (!w || this.downed) return false;
    if (this.fireCd > 0 || this.reloadT > 0 || this.healT > 0) return false;
    if (w.mag <= 0) return false;
    return true;
  }

  fire(game, aimAngle = this.aim, accuracy = 1) {
    const w = this.weapon;
    if (!w || !this.canFire() || this.state !== 'ground' || this.downed) return false;
    const d = w.def;
    const shots = d.burst || 1;
    w.mag--;
    game.shots = (game.shots || 0) + 1;
    this.fireCd = (60 / d.rpm) * shots;
    this.muzzle = 0.06;
    this.aim = aimAngle;
    this.angle = aimAngle;

    const muzzleDist = 36;
    const spread = d.spread * (this.isBot ? 3.2 : 1.15) / Math.max(0.35, accuracy);

    for (let s = 0; s < shots; s++) {
      const burstJitter = s === 0 ? 0 : (s % 2 === 1 ? 1 : -1) * spread * 0.9 * s;
      const mx = this.x + Math.cos(aimAngle) * (muzzleDist + s * 6);
      const my = this.y + Math.sin(aimAngle) * (muzzleDist + s * 6);
      for (let p = 0; p < (d.pellets || 1); p++) {
        const a = aimAngle + burstJitter + rand(spread, -spread) * (p === 0 ? 1 : 1.4);
        game.spawnBullet({
          x: mx, y: my, angle: a, speed: d.speed * rand(1.04, 0.96),
          damage: weaponDamage(w) * this.dmgMult, owner: this, range: d.range, weapon: d,
          explosive: !!d.explosive, blast: d.blast || 0,
        });
      }
    }
    game.sfx.shot(d.sound, this.isBot ? 0.5 : 1);
    game.shake(this.isBot ? 0 : (d.kick || 1) * 1.2);
    if (this === game.player) game.crosshairKick(d.kick || 1);
    return true;
  }

  takeDamage(amount, from, game) {
    if (!this.alive) return 0;
    if (this.downed) {
      this.bleed -= amount * 0.35;
      this.hitFlash = 0.16;
      if (from && from !== this) from.damage += amount;
      game.damageNumber(this.x, this.y, Math.round(amount * 0.35), from === game.player, from);
      if (this.bleed <= 0) game.eliminate(this, from, 'bleed');
      return amount;
    }
    if (this.state !== 'ground') return 0;
    this.hitFlash = 0.16;
    this.lastAttacker = from || this.lastAttacker;
    this.lastHitT = 0;
    let left = amount;
    if (this.shield > 0) {
      const absorbed = Math.min(this.shield, left);
      this.shield -= absorbed;
      left -= absorbed;
    }
    if (left > 0) this.hp -= left;
    if (from && from !== this) from.damage += amount;
    game.damageNumber(this.x, this.y, Math.round(amount), from === game.player, from);
    if (this.hp <= 0) {
      this.hp = 0;
      game.knockOrEliminate(this, from);
    }
    return amount;
  }

  // Med kits, bandages and shield potions all channel for a moment, then pay
  // out. Each kind has its own stack and its own time.
  static HEAL_TIME = { medkit: 2.8, bandage: 1.9, small: 2.2, big: 3.6 };

  healCountFor(kind) {
    if (kind === 'bandage') return this.bandages;
    if (kind === 'small') return this.smallPots;
    if (kind === 'big') return this.bigPots;
    return this.heals;
  }

  canHealKind(kind) {
    if (this.downed || this.healT > 0) return false;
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
