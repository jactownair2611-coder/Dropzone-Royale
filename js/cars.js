import { clamp, dist, angleTo, rand, pick, randInt, TAU } from './util.js';

export const CAR_TYPES = {
  sedan: {
    id: 'sedan', name: 'Sedan', maxSpeed: 520, accel: 250, turn: 2.1, hp: 620, seats: 4,
    w: 46, h: 92, weight: 30, colors: ['#4cc9f0', '#ff5d8f', '#f2f0e6', '#2ec4b6', '#8e6bff'],
  },
  pickup: {
    id: 'pickup', name: 'Pickup', maxSpeed: 468, accel: 225, turn: 1.9, hp: 780, seats: 4,
    w: 52, h: 106, weight: 24, colors: ['#a9744f', '#5f6caf', '#7bc950', '#e85d75'],
  },
  buggy: {
    id: 'buggy', name: 'Buggy', maxSpeed: 596, accel: 300, turn: 2.6, hp: 430, seats: 2,
    w: 44, h: 78, weight: 16, colors: ['#ffd23f', '#ff7a3d', '#8e6bff'],
  },
  van: {
    id: 'van', name: 'Van', maxSpeed: 432, accel: 195, turn: 1.7, hp: 900, seats: 4,
    w: 56, h: 118, weight: 14, colors: ['#f2f0e6', '#3fa9f5', '#e85d75', '#7bc950'],
  },
  sport: {
    id: 'sport', name: 'Sport', maxSpeed: 660, accel: 335, turn: 2.35, hp: 470, seats: 2,
    w: 46, h: 96, weight: 10, colors: ['#ff4d6d', '#ffd23f', '#241b3a', '#2ec4b6'],
  },
};

const TYPE_LIST = Object.values(CAR_TYPES);

export function rollCarType() {
  const total = TYPE_LIST.reduce((n, t) => n + t.weight, 0);
  let r = Math.random() * total;
  for (const t of TYPE_LIST) {
    r -= t.weight;
    if (r <= 0) return t;
  }
  return CAR_TYPES.sedan;
}

const SEATS = {
  2: [{ x: -9, y: -18 }, { x: 9, y: -18 }],
  4: [{ x: -11, y: -26 }, { x: 11, y: -26 }, { x: -11, y: 22 }, { x: 11, y: 22 }],
};

export class Car {
  constructor(def, x, y, angle) {
    this.def = def;
    this.type = def.id;
    this.name = def.name;
    this.x = x;
    this.y = y;
    this.angle = angle;
    this.speed = 0;
    this.steer = 0;
    this.maxHp = def.hp;
    this.hp = def.hp;
    this.radius = Math.max(def.w, def.h) * 0.46;
    this.color = pick(def.colors);
    this.seats = new Array(def.seats).fill(null);
    this.dead = false;
    this.burnT = 0;
    this.smokeT = 0;
    this.hitFlash = 0;
    this.wheel = 0;
    this.rumble = 0;
    this.badT = 0;
    this.offsets = SEATS[def.seats] || SEATS[2];
  }

  get driver() { return this.seats[0] || null; }

  occupantCount() { return this.seats.filter(Boolean).length; }

  freeSeat() { return this.seats.indexOf(null); }

  seatPos(i) {
    const o = this.offsets[i] || { x: 0, y: 0 };
    // Seat offsets use the same local frame as the body art (nose at -y).
    const r = this.angle + Math.PI / 2;
    const c = Math.cos(r), s = Math.sin(r);
    return { x: this.x + o.x * c - o.y * s, y: this.y + o.x * s + o.y * c };
  }

  // Anyone in the car can slide into the empty driver seat.
  promoteDriver(actor) {
    const i = this.seats.indexOf(actor);
    if (i <= 0 || this.seats[0]) return false;
    this.seats[0] = actor;
    this.seats[i] = null;
    actor.carSeat = 0;
    return true;
  }

  enter(actor, game, seat = null) {
    if (this.dead || actor.car || actor.downed) return false;
    if (actor.state !== 'ground') return false;
    let i = seat;
    if (i == null || this.seats[i]) i = this.freeSeat();
    if (i < 0) return false;
    this.seats[i] = actor;
    actor.car = this;
    actor.carSeat = i;
    actor.vx = 0;
    actor.vy = 0;
    actor.reviving = null;
    actor.reviveT = 0;
    actor.healT = 0;
    actor.toolActive = false;
    const sp = this.seatPos(i);
    actor.x = sp.x;
    actor.y = sp.y;
    actor.angle = this.angle;
    if (actor.isHuman && actor !== game.player) game.toastFor(actor, i === 0 ? `Driving the ${this.name.toLowerCase()}` : `Riding the ${this.name.toLowerCase()}`);
    if (actor === game.player) {
      game.toast(i === 0 ? `Driving the ${this.name.toLowerCase()}` : `Riding the ${this.name.toLowerCase()}`);
      game.sfx.pickup(0);
    }
    return true;
  }

  exit(actor, game, shove = 0) {
    const i = this.seats.indexOf(actor);
    if (i < 0) return false;
    this.seats[i] = null;
    actor.car = null;
    actor.carSeat = -1;
    const side = this.angle + (i % 2 ? Math.PI / 2 : -Math.PI / 2);
    const out = Math.max(this.def.w, this.def.h) * 0.5 + 34;
    const spot = game.world.landClamp(this.x + Math.cos(side) * out, this.y + Math.sin(side) * out, 40);
    actor.x = spot.x;
    actor.y = spot.y;
    actor.vx = Math.cos(side) * (40 + shove);
    actor.vy = Math.sin(side) * (40 + shove);
    actor.angle = this.angle;
    game.world.collide(actor, actor.r);
    return true;
  }

  takeDamage(amount, from, game) {
    if (this.dead) return 0;
    this.hp -= amount;
    this.hitFlash = 0.14;
    if (from && from.car !== this) this.rumble = 0.1;
    if (this.hp <= 0) {
      this.hp = 0;
      this.destroy(game, from);
    }
    return amount;
  }

  destroy(game, from) {
    if (this.dead) return;
    this.dead = true;
    this.burnT = 26;
    this.speed = 0;
    const riders = this.seats.slice();
    for (const a of riders) {
      if (!a) continue;
      this.exit(a, game, 120);
      if (a.alive) a.takeDamage(26, from, game);
    }
    game.explode(this.x, this.y, 180, 100, from && from.car !== this ? from : null);
    game.burst(this.x, this.y, '#3d3d3d', 24, 260, 1.2, 10);
    game.ring(this.x, this.y, '#ffb347', 90);
    game.sfx.shot('rpg', 0.9);
    const close = game.player && dist(this.x, this.y, game.player.x, game.player.y) < 900;
    if (close) game.shake(9);
    for (const a of game.actors) {
      if (!a.isBot || !a.alive) continue;
      if (dist(a.x, a.y, this.x, this.y) < 700) a.carAlert = 3;
    }
  }

  // Throttle is -1 to 1, steer is -1 to 1.
  drive(dt, game, throttle, steer) {
    if (this.dead) return;
    const maxF = this.def.maxSpeed;
    const maxR = maxF * 0.42;
    if (throttle > 0.02) {
      const head = clamp(this.speed / maxF, 0, 1);
      this.speed += this.def.accel * throttle * (1 - head * 0.72) * dt;
    } else if (throttle < -0.02) {
      if (this.speed > 24) this.speed -= this.def.accel * 1.7 * dt;
      else this.speed += this.def.accel * 0.62 * throttle * dt;
    } else {
      this.speed *= Math.exp(-0.85 * dt);
      if (Math.abs(this.speed) < 3) this.speed = 0;
    }
    this.speed = clamp(this.speed, -maxR, maxF);
    this.steer += (clamp(steer, -1, 1) - this.steer) * (1 - Math.exp(-9 * dt));

    const grip = clamp(Math.abs(this.speed) / 150, 0, 1);
    const dir = this.speed < 0 ? -1 : 1;
    this.angle += this.steer * this.def.turn * grip * dir * dt * (this.speed / maxF + 0.35);
    this.angle = (this.angle + TAU) % TAU;

    const travel = this.speed * dt;
    if (travel !== 0) this.advance(travel, dt, game);
    this.wheel += travel * 0.05;
    this.rumble = Math.max(0, this.rumble - dt);
  }

  advance(travel, dt, game) {
    const world = game.world;
    this.odo = (this.odo || 0) + Math.abs(travel);
    const drv = this.seats[0];
    if (drv && drv.ev) drv.ev.drive = (drv.ev.drive || 0) + Math.abs(travel) / 10;
    const hard = Math.abs(this.speed) > 160;
    let nx = this.x + Math.cos(this.angle) * travel;
    let ny = this.y + Math.sin(this.angle) * travel;
    const margin = -60;
    if (!world.isLand(nx, ny, margin)) {
      this.crashes = (this.crashes || 0) + 1; if (hard) this.hardCrashes = (this.hardCrashes || 0) + 1;
      this.speed *= -0.22;
      this.rumble = 0.16;
      game.burst(this.x + Math.cos(this.angle) * 40, this.y + Math.sin(this.angle) * 40, '#e7d7a8', 6, 130, 0.4, 4);
      return;
    }
    const b = world.buildingAt(nx, ny);
    if (b) {
      this.speed *= -0.15;
      this.rumble = 0.2;
      this.crashes = (this.crashes || 0) + 1; if (hard) this.hardCrashes = (this.hardCrashes || 0) + 1;
      game.burst(nx, ny, '#d8c9a8', 8, 150, 0.4, 4);
      return;
    }
    // Fortress walls, built walls and shipping containers stop cars too.
    const wp = this.radius * 0.7;
    const near = world.nearby('walls', nx - wp, ny - wp, nx + wp, ny + wp, this._walls || (this._walls = []));
    for (const w of near) {
      if (w.b) continue;
      if (nx > w.x - wp && nx < w.x + w.w + wp && ny > w.y - wp && ny < w.y + w.h + wp) {
        this.speed *= -0.18;
        this.rumble = 0.2;
        this.crashes = (this.crashes || 0) + 1; if (hard) this.hardCrashes = (this.hardCrashes || 0) + 1;
        game.burst(nx, ny, w.stone ? '#6b5a52' : '#c89b62', 8, 150, 0.4, 4);
        return;
      }
    }
    if (world.builds && world.builds.length) {
      const bl = world.nearby('builds', nx - wp, ny - wp, nx + wp, ny + wp, this._builds || (this._builds = []));
      for (const bw of bl) {
        const lx = (nx - bw.x) * bw.c + (ny - bw.y) * bw.s, ly = -(nx - bw.x) * bw.s + (ny - bw.y) * bw.c;
        if (Math.abs(lx) < bw.hl + wp && Math.abs(ly) < bw.ht + wp) {
          // Ramming a wall at speed splinters it.
          if (game.damageBuild) game.damageBuild(bw, Math.abs(this.speed) * 0.45);
          this.speed *= -0.18;
          this.rumble = 0.2;
          this.crashes = (this.crashes || 0) + 1; if (hard) this.hardCrashes = (this.hardCrashes || 0) + 1;
          game.burst(nx, ny, '#c89b62', 8, 150, 0.4, 4);
          return;
        }
      }
    }
    const boxes = world.nearby('crates', nx - wp - 50, ny - wp - 50, nx + wp + 50, ny + wp + 50, this._boxes || (this._boxes = []));
    for (const c of boxes) {
      if (dist(nx, ny, c.x, c.y) < wp + 40) {
        this.speed *= -0.18;
        this.rumble = 0.2;
        this.crashes = (this.crashes || 0) + 1; if (hard) this.hardCrashes = (this.hardCrashes || 0) + 1;
        return;
      }
    }
    // Cars jostle and scrape past each other instead of locking together.
    for (const other of game.cars) {
      if (other === this || other.dead) continue;
      const need = other.radius + this.radius * 0.8;
      if (Math.abs(other.x - nx) > need || Math.abs(other.y - ny) > need) continue;
      const gap = dist(nx, ny, other.x, other.y);
      if (gap >= need) continue;
      const d = gap || 1;
      nx = other.x + ((nx - other.x) / d) * need;
      ny = other.y + ((ny - other.y) / d) * need;
      this.speed *= 0.6;
      this.rumble = 0.22;
      other.rumble = Math.max(other.rumble, 0.14);
    }

    const pad = this.radius + 14;
    const trees = world.nearby('trees', nx - pad, ny - pad, nx + pad, ny + pad, this._trees || (this._trees = []));
    for (const t of trees) {
      if (t.dead) continue;
      const need = this.radius * 0.8 + (t.r || 20) * 0.4;
      const gap = dist(nx, ny, t.x, t.y);
      if (gap >= need) continue;
      if (Math.abs(this.speed) > 300) {
        t.dead = true;
        t.fallAngle = rand(TAU);
        game.burst(t.x, t.y, '#7bc950', 16, 220, 0.7, 6);
        this.speed *= 0.74;
      } else {
        // Slow cars slide around the trunk instead of pinning on it.
        const d = gap || 1;
        nx = t.x + ((nx - t.x) / d) * need;
        ny = t.y + ((ny - t.y) / d) * need;
        this.speed *= 0.55;
      }
      this.rumble = 0.2;
    }
    const rocks = world.nearby('rocks', nx - pad, ny - pad, nx + pad, ny + pad, this._rocks || (this._rocks = []));
    for (const r of rocks) {
      const need = this.radius * 0.85 + (r.r || 18);
      const gap = dist(nx, ny, r.x, r.y);
      if (gap < need) {
        const d = gap || 1;
        nx = r.x + ((nx - r.x) / d) * need;
        ny = r.y + ((ny - r.y) / d) * need;
        this.speed *= 0.45;
        this.rumble = 0.24;
        game.burst(nx, ny, '#b9b1a4', 6, 130, 0.4, 4);
      }
    }

    // Running people over.
    if (Math.abs(this.speed) > 130) {
      for (const a of game.actors) {
        if (!a.alive || a.state !== 'ground' || a.car || this.seats.includes(a)) continue;
        if (dist(nx, ny, a.x, a.y) < this.radius + a.r * 0.8) {
          const hit = 18 + Math.abs(this.speed) * 0.11;
          a.takeDamage(hit, this.driver, game);
          const away = angleTo(this.x, this.y, a.x, a.y);
          a.vx += Math.cos(away) * 220;
          a.vy += Math.sin(away) * 220;
          this.speed *= 0.92;
        }
      }
    }

    this.x = nx;
    this.y = ny;
  }

  update(dt, game) {
    this.hitFlash = Math.max(0, this.hitFlash - dt);
    this.badT = Math.max(0, this.badT - dt);
    if (this.dead) {
      this.burnT = Math.max(0, this.burnT - dt);
      this.smokeT -= dt;
      if (this.burnT > 0 && this.smokeT <= 0) {
        this.smokeT = 0.1;
        game.particles.push({
          x: this.x + rand(14, -14), y: this.y + rand(14, -14), vx: rand(18, -18), vy: -rand(60, 30),
          life: 1.5, maxLife: 1.5, color: '#4b4b4b', size: rand(16, 8), kind: 'smoke',
        });
      }
      return;
    }
    if (!this.driver) {
      this.speed *= Math.exp(-2.6 * dt);
      if (Math.abs(this.speed) < 2) this.speed = 0;
    }
    if (this.hp < this.maxHp * 0.45) {
      this.smokeT -= dt;
      if (this.smokeT <= 0) {
        this.smokeT = 0.16;
        game.particles.push({
          x: this.x + Math.cos(this.angle + Math.PI) * 26 + rand(8, -8),
          y: this.y + Math.sin(this.angle + Math.PI) * 26 + rand(8, -8),
          vx: rand(20, -20), vy: -rand(70, 34), life: 0.9, maxLife: 0.9,
          color: this.hp < this.maxHp * 0.2 ? '#3a3a3a' : '#8d8d8d', size: rand(13, 6), kind: 'smoke',
        });
      }
    }
    // Occupants ride along with the body.
    for (let i = 0; i < this.seats.length; i++) {
      const a = this.seats[i];
      if (!a) continue;
      if (!a.alive || a.downed) { this.seats[i] = null; a.car = null; a.carSeat = -1; continue; }
      const sp = this.seatPos(i);
      a.x = sp.x;
      a.y = sp.y;
      a.angle = this.angle;
      a.state = 'ground';
    }
  }
}
