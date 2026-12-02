import {
  clamp, dist, angleTo, rand, pick, randInt, TAU, formatTime, lerp,
} from './util.js';
import { World } from './world.js';
import { Actor, BOT_NAMES } from './actors.js';
import { updateBot } from './bots.js';
import { makeWeapon, rollRarity, WEAPONS, WEAPON_IDS, RARITIES, AMMO, weaponLabel, weaponDamage } from './weapons.js';

const STORM_PHASES = [
  { wait: 50, shrink: 30, radius: 1240, dps: 1 },
  { wait: 26, shrink: 24, radius: 840, dps: 2 },
  { wait: 22, shrink: 20, radius: 540, dps: 4 },
  { wait: 20, shrink: 16, radius: 320, dps: 7 },
  { wait: 18, shrink: 14, radius: 160, dps: 10 },
  { wait: 15, shrink: 12, radius: 50, dps: 14 },
];

const LOOT_BY_WEAPON = {
  pistol: 22, smg: 22, ar: 20, shotgun: 18, sniper: 9, rpg: 6,
};

export class Game {
  constructor(sfx) {
    this.sfx = sfx;
    this.world = null;
    this.actors = [];
    this.player = null;
    this.items = [];
    this.chests = [];
    this.bullets = [];
    this.particles = [];
    this.damageNums = [];
    this.killfeed = [];
    this.time = 0;
    this.over = false;
    this.won = false;
    this.playerDead = false;
    this.spectate = null;
    this.cam = { x: 0, y: 0, shake: 0, zoom: 1 };
    this.crosshairPulse = 0;
    this.lastHudTick = 0;
    this.bus = { x: 0, y: 0, angle: 0, t: 0, dur: 40, speed: 130, path: null };
    this.storm = { cx: 1600, cy: 1600, radius: 2350, target: 2350, phase: -1, state: 'wait', timer: 26, dps: 1, tx: 1600, ty: 1600, r0: 1750 };
    this.zoneTicks = 0;
    this.botCount = 39;
  }

  newMatch(botCount = 39) {
    this.botCount = botCount;
    this.world = new World();
    this.time = 0;
    this.over = false;
    this.won = false;
    this.playerDead = false;
    this.spectate = null;
    this.items = [];
    this.chests = [];
    this.bullets = [];
    this.particles = [];
    this.damageNums = [];
    this.killfeed = [];
    this.actors = [];
    this.cam.shake = 0;
    this.cam.zoom = 1;

    const S = this.world.size;
    // The bus always crosses the whole island from one edge to the other.
    const horiz = Math.random() < 0.5;
    const off = 150;
    let path;
    if (horiz) {
      const y = rand(S * 0.82, S * 0.18);
      path = { sx: -off, sy: y, ex: S + off, ey: clamp(y + rand(420, -420), 200, S - 200), angle: 0 };
    } else {
      const x = rand(S * 0.82, S * 0.18);
      path = { sx: x, sy: -off, ex: clamp(x + rand(420, -420), 200, S - 200), ey: S + off, angle: Math.PI / 2 };
    }
    path.angle = angleTo(path.sx, path.sy, path.ex, path.ey);
    this.bus.path = path;
    this.bus.angle = path.angle;
    this.bus.t = 0;
    this.bus.dur = 42;
    this.bus.x = this.bus.path.sx;
    this.bus.y = this.bus.path.sy;

    // Player.
    const p = new Actor({ id: 0, name: 'You', isBot: false, x: this.bus.x, y: this.bus.y });
    this.player = p;
    this.actors.push(p);

    // Bots.
    const used = new Set();
    const busDur = this.bus.dur;
    for (let i = 0; i < botCount; i++) {
      let name = pick(BOT_NAMES);
      let guard = 0;
      while (used.has(name) && guard++ < 40) name = pick(BOT_NAMES) + randInt(2, 99);
      used.add(name);
      const jt = rand(busDur - 6, 3);
      const b = new Actor({
        id: i + 1, name, isBot: true,
        x: this.bus.path.sx, y: this.bus.path.sy,
      });
      b.jumpAt = jt;
      b.landX = clamp(this.bus.path.sx + (this.bus.path.ex - this.bus.path.sx) * (jt / this.bus.dur) + rand(600, -600), 150, S - 150);
      b.landY = clamp(this.bus.path.sy + (this.bus.path.ey - this.bus.path.sy) * (jt / this.bus.dur) + rand(600, -600), 150, S - 150);
      b.thinkT = rand(0.5);
      b.strafeDir = Math.random() < 0.5 ? 1 : -1;
      b.goalT = rand(4);
      this.actors.push(b);
    }

    // Storm starts centred on the island.
    this.storm = {
      cx: S / 2, cy: S / 2, radius: 2350, target: 2350, phase: -1,
      state: 'wait', timer: STORM_PHASES[0].wait, dps: 1,
      tx: S / 2, ty: S / 2, r0: 2350,
    };

    this.cam.x = this.bus.x;
    this.cam.y = this.bus.y;

    this.spawnLoot();
  }

  spawnLoot() {
    const world = this.world;
    const spots = world.lootSpots.slice();
    for (const spot of spots) {
      if (Math.random() < 0.34) continue;
      const r = Math.random();
      const rarity = rollRarity(0, spot.indoor ? 0.05 : 0);
      if (r < 0.62) {
        const id = weightedWeapon();
        this.items.push({ kind: 'weapon', x: spot.x, y: spot.y, weap: makeWeapon(id, rarity), bob: rand(TAU) });
      } else if (r < 0.84) {
        const type = pick(['light', 'heavy', 'heavy', 'shells']);
        const amount = type === 'shells' ? randInt(8, 16) : type === 'heavy' ? randInt(20, 36) : randInt(24, 42);
        this.items.push({ kind: 'ammo', x: spot.x, y: spot.y, ammo: type, amount, bob: rand(TAU) });
      } else if (r < 0.93) {
        this.items.push({ kind: 'heal', x: spot.x, y: spot.y, heal: pick(['bandage', 'bandage', 'potion', 'medkit']), bob: rand(TAU) });
      } else {
        this.items.push({ kind: 'weapon', x: spot.x, y: spot.y, weap: makeWeapon(weightedWeapon(), 3), bob: rand(TAU) });
      }
    }

    for (const c of world.chestSpots) {
      if (Math.random() < 0.72) this.chests.push({ x: c.x, y: c.y, opened: false, bob: rand(TAU) });
    }

    // Guaranteed starter loot near each town so drops are not empty.
    for (const poi of world.pois) {
      for (let i = 0; i < 4; i++) {
        const a = rand(TAU), r = rand(poi.r * 0.7, 40);
        const x = clamp(poi.x + Math.cos(a) * r, 100, world.size - 100);
        const y = clamp(poi.y + Math.sin(a) * r, 100, world.size - 100);
        this.items.push({ kind: 'weapon', x, y, weap: makeWeapon(weightedWeapon(), rollRarity(0, 0.15)), bob: rand(TAU) });
      }
    }
  }

  startDrop() {
    this.bus.t = 0;
  }

  dropFromBus(actor) {
    if (actor.state !== 'bus') return;
    actor.state = 'fall';
    actor.alt = 400;
    actor.x = this.bus.x + rand(20, -20);
    actor.y = this.bus.y + rand(20, -20);
    if (actor.isBot) {
      actor.landX = actor.landX ?? actor.x;
      actor.landY = actor.landY ?? actor.y;
    } else {
      actor.landX = actor.x;
      actor.landY = actor.y;
    }
  }

  spawnBullet(opts) {
    this.bullets.push({
      x: opts.x, y: opts.y,
      vx: Math.cos(opts.angle) * opts.speed,
      vy: Math.sin(opts.angle) * opts.speed,
      angle: opts.angle,
      damage: opts.damage,
      owner: opts.owner,
      life: (opts.range || 900) / opts.speed,
      maxLife: (opts.range || 900) / opts.speed,
      weapon: opts.weapon,
      explosive: !!opts.explosive,
      blast: opts.blast || 0,
      dead: false,
      trail: opts.explosive ? 'rocket' : opts.weapon?.id === 'sniper' ? 'sniper' : 'bullet',
    });
  }

  shake(n) {
    this.cam.shake = Math.min(18, this.cam.shake + n);
  }

  crosshairKick(k) {
    this.crosshairPulse = Math.min(18, this.crosshairPulse + k * 2);
  }

  toast(text) {
    this.toastText = text;
    this.toastT = 1.8;
  }

  damageNumber(x, y, n, mine) {
    this.damageNums.push({ x: x + rand(14, -14), y: y - 18, vy: -46, life: 0.85, text: String(n), mine });
  }

  burst(x, y, color, count = 8, speed = 180, life = 0.45, size = 4) {
    for (let i = 0; i < count; i++) {
      const a = rand(TAU);
      const sp = rand(speed, speed * 0.2);
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp,
        life: rand(life, life * 0.5), maxLife: life, color, size: rand(size, size * 0.5), kind: 'spark',
      });
    }
  }

  ring(x, y, color = '#ffe9a8', r = 40) {
    this.particles.push({ x, y, vx: 0, vy: 0, life: 0.3, maxLife: 0.3, color, size: r, kind: 'ring' });
  }

  update(dt) {
    this.time += dt;
    if (this.over) {
      this.updateEffects(dt);
      return;
    }

    // Bus ride.
    if (this.bus.t < this.bus.dur) {
      this.bus.t += dt;
      const f = clamp(this.bus.t / this.bus.dur, 0, 1);
      const p = this.bus.path;
      this.bus.x = lerp(p.sx, p.ex, f);
      this.bus.y = lerp(p.sy, p.ey, f);
      if (this.player.state === 'bus') {
        this.player.x = this.bus.x;
        this.player.y = this.bus.y;
      }
    } else if (this.player.state === 'bus') {
      this.dropFromBus(this.player);
    }

    // Actors.
    for (const a of this.actors) {
      if (!a.alive) continue;
      if (a.state === 'bus') {
        a.x = this.bus.x;
        a.y = this.bus.y;
        if (a.isBot) updateBot(a, this, dt);
        continue;
      }
      if (a.state === 'fall') {
        a.alt -= (a.alt > 120 ? 150 : 95) * dt;
        if (a.alt <= 0) {
          a.alt = 0;
          a.state = 'ground';
          this.world.collide(a, a.r);
          if (a === this.player) this.sfx.pickup(1);
        }
        if (a.isBot) updateBot(a, this, dt);
        continue;
      }
      if (a.isBot) {
        updateBot(a, this, dt);
      } else {
        a.updateTimers(dt, this);
      }
      this.pickupFor(a);
      this.openChestFor(a);
      a.walk += Math.hypot(a.vx, a.vy) * dt * 0.035;
    }

    this.updateBullets(dt);
    this.updateStorm(dt);
    this.updateEffects(dt);

    // Camera target.
    let target = this.player;
    if (!this.player.alive || this.playerDead) {
      if (!this.spectate || !this.spectate.alive) this.spectate = this.pickSpectate();
      target = this.spectate || this.player;
    }
    const camX = target.state === 'bus' ? this.bus.x : target.x;
    const camY = target.state === 'bus' ? this.bus.y : target.y;
    const k = 1 - Math.exp(-8 * dt);
    this.cam.x = lerp(this.cam.x || camX, camX, k);
    this.cam.y = lerp(this.cam.y || camY, camY, k);
    this.cam.shake *= Math.pow(0.02, dt);

    // End-of-match checks.
    const alive = this.actors.filter((a) => a.alive).length;
    if (this.player.alive && alive === 1) {
      this.over = true;
      this.won = true;
      this.player.place = 1;
      this.sfx.win();
    }
    if (!this.player.alive && !this.playerDead) {
      this.playerDead = true;
      this.playerDeathT = 1.4;
    }
    if (this.playerDead && this.playerDeathT > 0) {
      this.playerDeathT -= dt;
    }

    if (this.toastT > 0) {
      this.toastT -= dt;
    }
    this.crosshairPulse *= Math.pow(0.001, dt);
  }

  updateBullets(dt) {
    const world = this.world;
    for (const b of this.bullets) {
      if (b.dead) continue;
      b.life -= dt;
      if (b.life <= 0) { b.dead = true; continue; }
      const travel = Math.hypot(b.vx, b.vy) * dt;
      const steps = Math.max(1, Math.ceil(travel / 18));
      const stepT = dt / steps;
      let hit = null;
      for (let s = 0; s < steps && !hit; s++) {
        const nx = b.x + b.vx * stepT;
        const ny = b.y + b.vy * stepT;
        if (world.blocksShot(b.x, b.y, nx, ny)) {
          hit = { x: nx, y: ny, wall: true };
          break;
        }
        for (const a of this.actors) {
          if (a === b.owner || !a.alive || a.state !== 'ground') continue;
          // distance from segment to actor centre
          const dx = nx - b.x, dy = ny - b.y;
          const len2 = dx * dx + dy * dy || 1;
          const t = clamp(((a.x - b.x) * dx + (a.y - b.y) * dy) / len2, 0, 1);
          const px = b.x + dx * t, py = b.y + dy * t;
          if ((a.x - px) ** 2 + (a.y - py) ** 2 <= (a.r + 3) ** 2) {
            hit = { x: px, y: py, actor: a };
            break;
          }
        }
        b.x = nx;
        b.y = ny;
      }
      if (hit) {
        b.dead = true;
        if (b.explosive) {
          this.explode(hit.x, hit.y, b.blast, b.damage, b.owner);
        } else if (hit.actor) {
          const falloff = b.weapon?.id === 'shotgun' ? clamp(1 - dist(b.x, b.y, hit.actor.x, hit.actor.y) / 700, 0.5, 1) : 1;
          hit.actor.takeDamage(b.damage * falloff, b.owner, this);
          this.burst(hit.x, hit.y, '#ffd9a0', 5, 150, 0.3, 3);
          if (b.owner === this.player) this.sfx.hit();
        } else {
          this.burst(hit.x, hit.y, '#d8c9a8', 4, 110, 0.25, 2.5);
        }
      }
    }
    this.bullets = this.bullets.filter((b) => !b.dead);
  }

  explode(x, y, blast = 100, damage = 100, owner = null) {
    this.ring(x, y, '#ffb347', blast);
    this.burst(x, y, '#ffb347', 26, 380, 0.6, 6);
    this.burst(x, y, '#6b6b6b', 14, 200, 0.8, 9);
    this.sfx.shot('rpg', 1);
    this.shake(10);
    for (const a of this.actors) {
      if (!a.alive || a.state !== 'ground') continue;
      const d = dist(x, y, a.x, a.y);
      if (d < blast) {
        const dmg = damage * (1 - d / blast) * 0.9;
        if (dmg > 1) a.takeDamage(dmg, owner, this);
      }
    }
  }

  updateStorm(dt) {
    const s = this.storm;
    const phase = STORM_PHASES[s.phase + 1];
    s.timer -= dt;
    if (s.state === 'wait' && phase) {
      if (s.timer <= 0) {
        s.state = 'shrink';
        s.timer = phase.shrink;
        s.r0 = s.radius;
        // New centre stays inside the old circle.
        const maxOff = Math.max(0, s.radius - phase.radius);
        const a = rand(TAU);
        s.tx = clamp(s.cx + Math.cos(a) * rand(maxOff, maxOff * 0.2), 200, this.world.size - 200);
        s.ty = clamp(s.cy + Math.sin(a) * rand(maxOff, maxOff * 0.2), 200, this.world.size - 200);
      }
    } else if (s.state === 'shrink' && phase) {
      const k = 1 - clamp(s.timer / phase.shrink, 0, 1);
      s.radius = lerp(s.r0, phase.radius, k);
      s.cx = lerp(s.cx, s.tx, dt * 1.2);
      s.cy = lerp(s.cy, s.ty, dt * 1.2);
      if (s.timer <= 0) {
        s.phase++;
        s.state = 'wait';
        const next = STORM_PHASES[s.phase + 1];
        s.timer = next ? next.wait : 9999;
        s.dps = STORM_PHASES[s.phase].dps;
        s.radius = STORM_PHASES[s.phase].radius;
        s.cx = s.tx;
        s.cy = s.ty;
      }
    }

    // Damage outside.
    this.zoneTicks += dt;
    if (this.zoneTicks >= 0.5) {
      this.zoneTicks = 0;
      for (const a of this.actors) {
        if (!a.alive || a.state !== 'ground') continue;
        if (dist(a.x, a.y, s.cx, s.cy) > s.radius) {
          a.hp -= s.dps * 0.5;
          a.shield = Math.max(0, a.shield - s.dps * 0.25);
          if (a === this.player) this.shake(2);
          if (a.hp <= 0) {
            a.hp = 0;
            this.eliminate(a, null, 'storm');
          }
        }
      }
    }
    this.sfx.setStorm(this.player.alive && dist(this.player.x, this.player.y, s.cx, s.cy) > s.radius ? 1 : 0.25);
  }

  updateEffects(dt) {
    for (const p of this.particles) {
      p.life -= dt;
      if (p.kind === 'spark') {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.92;
        p.vy *= 0.92;
      }
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const d of this.damageNums) {
      d.life -= dt;
      d.y += d.vy * dt;
      d.vy *= 0.94;
    }
    this.damageNums = this.damageNums.filter((d) => d.life > 0);
    for (const k of this.killfeed) k.life -= dt;
    this.killfeed = this.killfeed.filter((k) => k.life > 0).slice(-5);
  }

  pickupFor(a) {
    if (a.state !== 'ground' || !a.alive) return;
    for (const it of this.items) {
      if (it.taken) continue;
      if (dist(a.x, a.y, it.x, it.y) > (a.isBot ? 30 : 34)) continue;
      if (it.kind === 'weapon') {
        const empty = a.weapons.indexOf(null);
        if (empty < 0) {
          const cur = a.weapon;
          if (cur && RARITIES[it.weap.rarity].mult <= RARITIES[cur.rarity].mult && a.isBot) continue;
          a.weapons[a.slot] = it.weap;
          a.giveAmmo(it.weap.def.ammo, it.weap.def.mag);
        } else {
          a.weapons[empty] = it.weap;
          a.slot = empty;
          a.giveAmmo(it.weap.def.ammo, it.weap.def.mag);
        }
        it.taken = true;
        if (!a.isBot) { this.sfx.pickup(it.weap.rarity); this.toast(weaponLabel(it.weap)); }
      } else if (it.kind === 'ammo') {
        a.giveAmmo(it.ammo, it.amount);
        it.taken = true;
        if (!a.isBot) { this.sfx.pickup(0); this.toast(`+${it.amount} ${AMMO[it.ammo].name}`); }
      } else if (it.kind === 'heal') {
        if ((a.heals[it.heal] || 0) >= 5) continue;
        a.heals[it.heal] = (a.heals[it.heal] || 0) + 1;
        it.taken = true;
        if (!a.isBot) {
          this.sfx.pickup(1);
          this.toast(it.heal === 'potion' ? 'Shield potion' : it.heal === 'medkit' ? 'Medkit' : 'Bandages');
        }
      }
    }
    this.items = this.items.filter((i) => !i.taken);
  }

  nearestChest(x, y, maxD) {
    let best = null, bestD = maxD * maxD;
    for (const c of this.chests) {
      if (c.opened) continue;
      const d2 = (c.x - x) ** 2 + (c.y - y) ** 2;
      if (d2 < bestD) { bestD = d2; best = c; }
    }
    return best;
  }

  openChestFor(a) {
    if (a.state !== 'ground' || !a.alive) return;
    const c = this.nearestChest(a.x, a.y, 44);
    if (!c) return;
    if (!a.isBot) return; // the player opens chests with E
    this.openChest(c, a);
  }

  openChest(c, a) {
    if (c.opened) return;
    c.opened = true;
    this.sfx.chest();
    const n = 3;
    for (let i = 0; i < n; i++) {
      const ang = (i / n) * TAU + rand(0.6);
      const x = c.x + Math.cos(ang) * 40;
      const y = c.y + Math.sin(ang) * 40;
      const r = Math.random();
      if (r < 0.55) {
        this.items.push({ kind: 'weapon', x, y, weap: makeWeapon(weightedWeapon(), rollRarity(1, 0.25)), bob: rand(TAU) });
      } else if (r < 0.8) {
        this.items.push({ kind: 'heal', x, y, heal: pick(['potion', 'medkit', 'potion']), bob: rand(TAU) });
      } else {
        const type = pick(['heavy', 'light', 'shells', 'rockets']);
        this.items.push({ kind: 'ammo', x, y, ammo: type, amount: type === 'rockets' ? 2 : type === 'shells' ? 12 : 34, bob: rand(TAU) });
      }
    }
    this.burst(c.x, c.y, '#ffd23f', 14, 210, 0.5, 4);
    if (a === this.player) this.toast('Chest opened');
  }

  eliminate(victim, killer, cause = 'shot') {
    if (!victim.alive) return;
    victim.alive = false;
    victim.state = 'dead';
    const aliveBefore = this.actors.filter((a) => a.alive).length + 1;
    victim.place = aliveBefore;
    this.burst(victim.x, victim.y, '#ff4d6d', 18, 260, 0.6, 5);
    this.ring(victim.x, victim.y, '#ffd23f', 34);
    if (killer && killer !== victim) killer.kills++;
    if (victim === this.player) {
      this.sfx.lose();
      this.shake(14);
    } else if (killer === this.player) {
      this.sfx.kill();
      this.toast(`Eliminated ${victim.name}`);
    }

    // Drop the kit on the floor.
    for (const w of victim.weapons) {
      if (!w) continue;
      this.items.push({ kind: 'weapon', x: victim.x + rand(26, -26), y: victim.y + rand(26, -26), weap: w, bob: rand(TAU) });
    }
    const ammoType = pick(['light', 'heavy', 'shells']);
    this.items.push({ kind: 'ammo', x: victim.x, y: victim.y + 20, ammo: ammoType, amount: 30, bob: rand(TAU) });
    if (victim.heals.potion > 0) this.items.push({ kind: 'heal', x: victim.x + 22, y: victim.y, heal: 'potion', bob: rand(TAU) });

    const causeText = cause === 'storm' ? 'the storm' : killer ? killer.name : 'the storm';
    this.killfeed.push({ killer: killer ? killer.name : 'Storm', victim: victim.name, life: 6, mine: killer === this.player || victim === this.player });
    if (victim === this.player) {
      this.spectate = killer && killer.alive ? killer : this.pickSpectate();
    }
  }

  pickSpectate() {
    let best = null, bestD = Infinity;
    for (const a of this.actors) {
      if (!a.alive || !a.isBot) continue;
      const d = dist(this.player.x, this.player.y, a.x, a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  aliveCount() {
    return this.actors.filter((a) => a.alive).length;
  }

  stormLabel() {
    return formatTime(this.storm.timer);
  }
}

function weightedWeapon() {
  const entries = Object.entries(LOOT_BY_WEAPON);
  const total = entries.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [id, w] of entries) {
    r -= w;
    if (r <= 0) return id;
  }
  return 'pistol';
}
