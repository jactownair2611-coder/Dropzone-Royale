import { mulberry32, randInt, pick, TAU, dist } from './util.js';

export const WORLD_SIZE = 3200;

const HOUSE_COLORS = ['#e9d8a6', '#f2c6a0', '#cfe3c0', '#efc9d2', '#cfe0f2', '#f4e3b2'];
const ROOF_COLORS = ['#c9563f', '#3f7fc9', '#5d9e58', '#a05fb8', '#d99a3a', '#4a8f8b'];

export class World {
  constructor(seed = (Math.random() * 1e9) | 0) {
    this.seed = seed;
    this.rng = mulberry32(seed);
    this.size = WORLD_SIZE;
    this.buildings = [];
    this.walls = [];
    this.trees = [];
    this.rocks = [];
    this.crates = [];
    this.bushes = [];
    this.lootSpots = [];
    this.chestSpots = [];
    this.pois = [];
    this.lake = { x: 2450, y: 620, r: 330 };
    this.roads = [
      { x: 0, y: 1510, w: this.size, h: 180 },
      { x: 1510, y: 0, w: 180, h: this.size },
      { x: 300, y: 620, w: 1050, h: 120 },
      { x: 2050, y: 900, w: 850, h: 120 },
      { x: 700, y: 2050, w: 120, h: 800 },
    ];
    this.generate();
  }

  rr(a, b) { return a + this.rng() * (b - a); }

  // A building is a ring of wall rects with a door gap in the middle of one side.
  addBuilding(cx, cy, w, h, opts = {}) {
    const t = 12;
    const door = 54;
    const side = opts.door ?? (this.rng() < 0.5 ? 's' : 'e');
    const wallColor = opts.wallColor || '#d9c7a3';
    const floorColor = opts.floorColor || '#c9a978';
    const roofColor = opts.roofColor || pick(ROOF_COLORS);
    const b = {
      x: cx - w / 2, y: cy - h / 2, w, h, t, side, door, wallColor, floorColor, roofColor,
      kind: opts.kind || 'house', label: opts.label || '',
    };
    this.buildings.push(b);

    const add = (x, y, ww, hh) => this.walls.push({ x, y, w: ww, h: hh, b });

    // north & south walls with a gap on the door side
    if (side === 's') {
      add(b.x, b.y, w, t);
      add(b.x, b.y + h - t, (w - door) / 2, t);
      add(b.x + (w + door) / 2, b.y + h - t, (w - door) / 2, t);
    } else {
      add(b.x, b.y, w, t);
      add(b.x, b.y + h - t, w, t);
    }
    if (side === 'e') {
      add(b.x + w - t, b.y, t, (h - door) / 2);
      add(b.x + w - t, b.y + (h + door) / 2, t, (h - door) / 2);
      add(b.x, b.y, t, h);
    } else {
      add(b.x, b.y, t, h);
      add(b.x + w - t, b.y, t, h);
    }

    // Interior loot spots.
    const cols = Math.max(1, Math.floor((w - 70) / 62));
    const rows = Math.max(1, Math.floor((h - 70) / 62));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (this.rng() < 0.34) continue;
        this.lootSpots.push({
          x: b.x + 44 + i * ((w - 88) / Math.max(1, cols - 1 || 1)),
          y: b.y + 44 + j * ((h - 88) / Math.max(1, rows - 1 || 1)),
          indoor: true,
        });
      }
    }
    if (this.rng() < 0.55) {
      this.chestSpots.push({
        x: b.x + w / 2 + this.rr(-w * 0.24, w * 0.24),
        y: b.y + h / 2 + this.rr(-h * 0.24, h * 0.24),
      });
    }
    return b;
  }

  addHouse(cx, cy, w, h, opts) {
    const roof = pick(ROOF_COLORS);
    return this.addBuilding(cx, cy, w, h, {
      roofColor: roof,
      floorColor: '#c8a273',
      ...opts,
    });
  }

  generate() {
    // Main towns.
    const towns = [
      { name: 'Sunny Springs', x: 780, y: 780, n: 9, spread: 300 },
      { name: 'Brick Bay', x: 2380, y: 760, n: 7, spread: 260 },
      { name: 'Pine Point', x: 760, y: 2390, n: 8, spread: 280 },
      { name: 'Dusty Depot', x: 2380, y: 2400, n: 8, spread: 280 },
      { name: 'Mid Town', x: 1600, y: 1600, n: 10, spread: 250 },
    ];

    for (const town of towns) {
      this.pois.push({ name: town.name, x: town.x, y: town.y, r: town.spread + 130 });
      let placed = 0;
      let attempts = 0;
      while (placed < town.n && attempts < 160) {
        attempts++;
        const bx = town.x + this.rr(-town.spread, town.spread);
        const bz = town.y + this.rr(-town.spread, town.spread);
        const big = this.rng() < 0.2;
        const w = big ? this.rr(150, 210) : this.rr(96, 140);
        const h = big ? this.rr(120, 170) : this.rr(90, 130);
        if (Math.hypot(bx - this.lake.x, bz - this.lake.y) < this.lake.r + 90) continue;
        if (this.overlapsBuilding(bx - w / 2 - 34, bz - h / 2 - 34, w + 68, h + 68)) continue;
        if (this.overlapsRoad(bx - w / 2 - 20, bz - h / 2 - 20, w + 40, h + 40)) continue;
        this.addHouse(bx, bz, w, h, {
          kind: big ? 'hall' : 'house',
          wallColor: pick(HOUSE_COLORS),
          floorColor: '#c9a978',
        });
        placed++;
      }
    }

    // A few lone farmhouses between towns.
    for (let i = 0; i < 8; i++) {
      let tries = 0;
      while (tries++ < 40) {
        const bx = this.rr(260, this.size - 260);
        const bz = this.rr(260, this.size - 260);
        if (Math.hypot(bx - this.lake.x, bz - this.lake.y) < this.lake.r + 130) continue;
        if (this.overlapsBuilding(bx - 130, bz - 110, 260, 220)) continue;
        if (this.overlapsRoad(bx - 110, bz - 100, 220, 200)) continue;
        this.addHouse(bx, bz, this.rr(100, 150), this.rr(90, 120), { wallColor: pick(HOUSE_COLORS) });
        break;
      }
    }

    // Containers and sheds at the depot.
    for (let i = 0; i < 14; i++) {
      const x = 2380 + this.rr(-380, 380);
      const z = 2400 + this.rr(-380, 380);
      if (this.overlapsBuilding(x - 60, z - 40, 120, 80)) continue;
      const w = 74, h = 38;
      this.crates.push({ x, y: z, w, h, rot: this.rng() < 0.5 ? 0 : Math.PI / 2, color: pick(['#c9563f', '#3f7fc9', '#5d9e58', '#d99a3a']) });
      if (this.rng() < 0.5) this.lootSpots.push({ x: x + this.rr(-30, 30), y: z + this.rr(50, 70), indoor: false });
    }

    // Trees, bushes, rocks.
    for (let i = 0; i < 260; i++) {
      const x = this.rr(90, this.size - 90);
      const y = this.rr(90, this.size - 90);
      if (Math.hypot(x - this.lake.x, y - this.lake.y) < this.lake.r + 60) continue;
      if (this.overlapsBuilding(x - 40, y - 40, 80, 80)) continue;
      if (this.overlapsRoad(x - 30, y - 30, 60, 60)) continue;
      this.trees.push({ x, y, r: this.rr(20, 30), tone: this.rng() });
    }
    for (let i = 0; i < 120; i++) {
      const x = this.rr(60, this.size - 60);
      const y = this.rr(60, this.size - 60);
      if (this.overlapsBuilding(x - 20, y - 20, 40, 40)) continue;
      this.bushes.push({ x, y, r: this.rr(14, 24), tone: this.rng() });
    }
    for (let i = 0; i < 70; i++) {
      const x = this.rr(80, this.size - 80);
      const y = this.rr(80, this.size - 80);
      if (this.overlapsBuilding(x - 30, y - 30, 60, 60)) continue;
      if (this.overlapsRoad(x - 30, y - 30, 60, 60)) continue;
      this.rocks.push({ x, y, r: this.rr(14, 26), tone: this.rng() });
    }

    // Ground loot in the open.
    for (let i = 0; i < 90; i++) {
      const x = this.rr(160, this.size - 160);
      const y = this.rr(160, this.size - 160);
      if (this.overlapsBuilding(x - 20, y - 20, 40, 40)) continue;
      if (Math.hypot(x - this.lake.x, y - this.lake.y) < this.lake.r + 30) continue;
      this.lootSpots.push({ x, y, indoor: false });
    }

    // Edge fences of trees make the island feel bounded.
    for (let i = 0; i < 90; i++) {
      const t = i / 90;
      const side = i % 4;
      const pad = this.rr(20, 90);
      const along = t * this.size;
      const p = side === 0 ? { x: along, y: pad } : side === 1 ? { x: this.size - pad, y: along }
        : side === 2 ? { x: along, y: this.size - pad } : { x: pad, y: along };
      this.trees.push({ x: p.x, y: p.y, r: this.rr(22, 30), tone: this.rng() });
    }
  }

  overlapsBuilding(x, y, w, h) {
    for (const b of this.buildings) {
      if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return true;
    }
    return false;
  }

  overlapsRoad(x, y, w, h) {
    for (const r of this.roads) {
      if (x < r.x + r.w + 24 && x + w > r.x - 24 && y < r.y + r.h + 24 && y + h > r.y - 24) return true;
    }
    return false;
  }

  buildingAt(x, y) {
    for (const b of this.buildings) {
      if (x > b.x - 6 && x < b.x + b.w + 6 && y > b.y - 6 && y < b.y + b.h + 6) return b;
    }
    return null;
  }

  inLake(x, y) {
    return dist(x, y, this.lake.x, this.lake.y) < this.lake.r;
  }

  // Push a circular actor out of walls, crates, rocks and trees.
  collide(actor, radius) {
    const solids = this.walls;
    for (const w of solids) {
      const nx = Math.max(w.x, Math.min(actor.x, w.x + w.w));
      const ny = Math.max(w.y, Math.min(actor.y, w.y + w.h));
      let dx = actor.x - nx, dy = actor.y - ny;
      let d2 = dx * dx + dy * dy;
      if (d2 < radius * radius) {
        if (d2 === 0) {
          // Deep inside: push out along the shortest axis.
          const left = actor.x - w.x, right = w.x + w.w - actor.x;
          const top = actor.y - w.y, bottom = w.y + w.h - actor.y;
          const m = Math.min(left, right, top, bottom);
          if (m === left) actor.x = w.x - radius;
          else if (m === right) actor.x = w.x + w.w + radius;
          else if (m === top) actor.y = w.y - radius;
          else actor.y = w.y + w.h + radius;
        } else {
          const d = Math.sqrt(d2);
          actor.x = nx + (dx / d) * radius;
          actor.y = ny + (dy / d) * radius;
        }
      }
    }
    for (const c of this.crates) {
      const rx = c.rot ? c.y - c.h / 2 : c.x - c.w / 2;
      const ry = c.rot ? c.y - c.w / 2 : c.y - c.h / 2;
      const rw = c.rot ? c.h : c.w;
      const rh = c.rot ? c.w : c.h;
      const nx = Math.max(rx, Math.min(actor.x, rx + rw));
      const ny = Math.max(ry, Math.min(actor.y, ry + rh));
      const dx = actor.x - nx, dy = actor.y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius && d2 > 0) {
        const d = Math.sqrt(d2);
        actor.x = nx + (dx / d) * radius;
        actor.y = ny + (dy / d) * radius;
      }
    }
    for (const t of this.trees) {
      const dx = actor.x - t.x, dy = actor.y - t.y;
      const rr = t.r * 0.55 + radius;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0) {
        const d = Math.sqrt(d2);
        actor.x = t.x + (dx / d) * rr;
        actor.y = t.y + (dy / d) * rr;
      }
    }
    for (const r of this.rocks) {
      const dx = actor.x - r.x, dy = actor.y - r.y;
      const rr = r.r * 0.8 + radius;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0) {
        const d = Math.sqrt(d2);
        actor.x = r.x + (dx / d) * rr;
        actor.y = r.y + (dy / d) * rr;
      }
    }
    actor.x = Math.max(radius + 10, Math.min(this.size - radius - 10, actor.x));
    actor.y = Math.max(radius + 10, Math.min(this.size - radius - 10, actor.y));
  }

  // True when a bullet path is stopped by geometry.
  blocksShot(x1, y1, x2, y2) {
    for (const w of this.walls) {
      const nx = Math.max(w.x, Math.min(x2, w.x + w.w));
      const ny = Math.max(w.y, Math.min(y2, w.y + w.h));
      const dx = x2 - nx, dy = y2 - ny;
      if (dx * dx + dy * dy < 64) {
        // inside the expanded wall: check the segment passes through the rect
        const steps = 8;
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
          if (px > w.x && px < w.x + w.w && py > w.y && py < w.y + w.h) return true;
        }
      }
    }
    for (const c of this.crates) {
      const rx = c.rot ? c.y - c.h / 2 : c.x - c.w / 2;
      const ry = c.rot ? c.y - c.w / 2 : c.y - c.h / 2;
      const rw = c.rot ? c.h : c.w;
      const rh = c.rot ? c.w : c.h;
      const steps = 6;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
        if (px > rx && px < rx + rw && py > ry && py < ry + rh) return true;
      }
    }
    return false;
  }
}
