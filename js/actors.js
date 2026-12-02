import { clamp, dist, angleTo, rand, pick, TAU } from './util.js';
import { makeWeapon, weaponDamage, RARITIES, AMMO } from './weapons.js';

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
    this.alive = true;
    this.state = 'bus';
    this.alt = 0;
    this.landX = 0;
    this.landY = 0;
    this.weapons = [null, null];
    this.slot = 0;
    this.ammo = { light: 0, heavy: 0, shells: 0, rockets: 0 };
    this.heals = { bandage: 0, potion: 0, medkit: 0 };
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
    const empty = this.weapons.indexOf(null);
    if (empty >= 0) {
      this.weapons[empty] = w;
      this.slot = empty;
    } else {
      this.weapons[this.slot] = w;
    }
    this.giveAmmo(w.def.ammo, w.def.mag * 2);
    if (game && !this.isBot) game.toast(`${RARITIES[w.rarity].name} ${w.def.name}`);
  }

  switchTo(i) {
    if (i === this.slot) return;
    if (!this.weapons[i]) return;
    this.slot = i;
    this.reloadT = 0;
    this.healT = 0;
  }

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
          damage: weaponDamage(w) * (this.isBot ? 0.45 : 1), owner: this, range: d.range, weapon: d,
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
      game.damageNumber(this.x, this.y, Math.round(amount * 0.35), from === game.player);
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
    game.damageNumber(this.x, this.y, Math.round(amount), from === game.player);
    if (this.hp <= 0) {
      this.hp = 0;
      game.knockOrEliminate(this, from);
    }
    return amount;
  }

  startHeal(kind, game) {
    if (this.downed) return false;
    if (this.healT > 0 || this.heals[kind] <= 0) return false;
    if (kind === 'bandage' && this.hp >= 75) return false;
    if (kind === 'medkit' && this.hp >= 100) return false;
    if (kind === 'potion' && this.shield >= 100) return false;
    this.healKind = kind;
    this.healT = kind === 'bandage' ? 2.4 : kind === 'medkit' ? 5.0 : 2.8;
    this.reloadT = 0;
    return true;
  }

  applyHeal() {
    const k = this.healKind;
    this.heals[k]--;
    if (k === 'bandage') this.hp = Math.min(75, this.hp + 15);
    else if (k === 'medkit') this.hp = Math.min(100, this.hp + 60);
    else this.shield = Math.min(100, this.shield + 50);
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
