import { mulberry32, pick, TAU } from './util.js';

export const WORLD_SIZE = 13000;
const DESIGN = 8000;

const HOUSE_COLORS = ['#e9d8a6', '#f2c6a0', '#cfe3c0', '#efc9d2', '#cfe0f2', '#f4e3b2'];
const ROOF_COLORS = ['#c9563f', '#3f7fc9', '#5d9e58', '#a05fb8', '#d99a3a', '#4a8f8b'];

export const TOWNS = [
  { name: 'Sunny Springs', x: 1840, y: 1893, n: 11, spread: 560 },
  { name: 'Brick Bay', x: 6027, y: 1813, n: 10, spread: 530 },
  { name: 'Pine Point', x: 1813, y: 6053, n: 10, spread: 530 },
  { name: 'Dusty Depot', x: 6027, y: 6133, n: 11, spread: 560 },
  { name: 'Mid Town', x: 4000, y: 4000, n: 13, spread: 500 },
  { name: 'Harbor', x: 6867, y: 4027, n: 8, spread: 430 },
  { name: 'Quarry', x: 1307, y: 4067, n: 8, spread: 450 },
  { name: 'Airfield', x: 3813, y: 6867, n: 9, spread: 480 },
  { name: 'Orchard', x: 4827, y: 2733, n: 7, spread: 400 },
  { name: 'Cedar Camp', x: 2230, y: 3040, n: 8, spread: 430 },
  { name: 'Salt Flats', x: 5700, y: 5330, n: 7, spread: 460 },
  { name: 'North Ridge', x: 4000, y: 1450, n: 9, spread: 520 },
  { name: 'Old Mill', x: 2650, y: 5150, n: 8, spread: 460 },
  { name: 'Radio Tower', x: 5350, y: 2900, n: 8, spread: 470 },
  { name: 'South Quay', x: 4300, y: 6480, n: 9, spread: 520 },
  { name: 'Trailer Park', x: 1750, y: 5250, n: 8, spread: 480 },
  { name: 'Lakeview', x: 5680, y: 6300, n: 7, spread: 430 },
];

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
    const K = this.size / DESIGN;
    this.lakes = [
      { x: 6267, y: 1200, r: 690 },
      { x: 1133, y: 7000, r: 333 },
      { x: 2450, y: 6600, r: 210 },
    ].map((l) => ({ x: l.x * K, y: l.y * K, r: l.r * K }));
    this.lake = this.lakes[0];
    this.roads = [
      { x: 0, y: 3840, w: this.size, h: 320 },
      { x: 3840, y: 0, w: 320, h: this.size },
      { x: 533, y: 1533, w: 1733, h: 200 },
      { x: 2933, y: 1533, w: 2667, h: 200 },
      { x: 533, y: 5800, w: 1733, h: 200 },
      { x: 2933, y: 5800, w: 2533, h: 200 },
      { x: 1533, y: 2000, w: 200, h: 3067 },
      { x: 5867, y: 2000, w: 200, h: 2933 },
      { x: 2933, y: 6733, w: 2000, h: 253 },
      { x: 6667, y: 2933, w: 200, h: 1067 },
      { x: 5400, y: 2533, w: 200, h: 1333 },
      { x: 2000, y: 2200, w: 200, h: 1200 },
      { x: 4700, y: 4700, w: 1400, h: 200 },
    ].map((r) => ({ x: r.x * K, y: r.y * K, w: r.w * K, h: r.h * K }));
    this.grid = { walls: new Map(), crates: new Map(), trees: new Map(), rocks: new Map() };
    this.cell = 200;
    this._stamp = 0;
    this.buildCoast();
    this.generate();
    this.buildGrid();
  }

  // The island is a star-shaped blob: one radius per angle, so the outline
  // bends, bulges and cuts in without ever folding over itself.
  buildCoast() {
    const N = 320;
    this.coastN = N;
    this.coastBase = this.size * 0.40;
    const ph = [this.rr(0, TAU), this.rr(0, TAU), this.rr(0, TAU), this.rr(0, TAU)];
    this.coastPhase = ph;
    const table = new Float32Array(N);
    const wrap = (v) => Math.atan2(Math.sin(v), Math.cos(v));
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      let k = 1
        + 0.065 * Math.sin(3 * a + ph[0])
        + 0.05 * Math.sin(5 * a + ph[1])
        + 0.035 * Math.sin(8 * a + ph[2])
        + 0.022 * Math.sin(13 * a + ph[3]);
      const pen = wrap(a - ph[0] * 0.41);
      k += 0.055 * Math.exp(-(pen * pen) / 0.05);
      const bay = wrap(a - (ph[1] * 0.63 + 1.9));
      k -= 0.095 * Math.exp(-(bay * bay) / 0.09);
      table[i] = this.coastBase * Math.max(0.62, k);
    }
    this.coastTable = table;
    this.coast = this.coastPoly(0);
    this.coastShallow = this.coastPoly(-190);
    this.coastGrass = this.coastPoly(210);
    this.coastSand = this.coast;
  }

  coastPoly(pad) {
    const N = this.coastN, c = this.size / 2, out = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU;
      const r = Math.max(90, this.coastTable[i] - pad);
      out.push({ x: c + Math.cos(a) * r, y: c + Math.sin(a) * r });
    }
    return out;
  }

  radiusAt(a) {
    const N = this.coastN;
    let f = (a / TAU) * N;
    f = ((f % N) + N) % N;
    const i = Math.floor(f), j = (i + 1) % N;
    return this.coastTable[i] + (this.coastTable[j] - this.coastTable[i]) * (f - i);
  }

  isLand(x, y, margin = 0) {
    const c = this.size / 2;
    const dx = x - c, dy = y - c;
    return Math.sqrt(dx * dx + dy * dy) <= this.radiusAt(Math.atan2(dy, dx)) - margin;
  }

  landClamp(x, y, margin = 0) {
    const c = this.size / 2;
    const dx = x - c, dy = y - c;
    const d = Math.sqrt(dx * dx + dy * dy) || 1;
    const max = Math.max(140, this.radiusAt(Math.atan2(dy, dx)) - margin);
    if (d <= max) return { x, y };
    return { x: c + (dx / d) * max, y: c + (dy / d) * max };
  }

  rr(a, b) { return a + this.rng() * (b - a); }

  addBuilding(cx, cy, w, h, opts = {}) {
    const t = 14;
    const door = 64;
    const side = opts.door ?? (this.rng() < 0.5 ? 's' : 'e');
    const wallColor = opts.wallColor || '#d9c7a3';
    const floorColor = opts.floorColor || '#c9a978';
    const roofColor = opts.roofColor || pick(ROOF_COLORS);
    const b = {
      x: cx - w / 2, y: cy - h / 2, w, h, t, side, door, wallColor, floorColor, roofColor,
      kind: opts.kind || 'house', label: opts.label || '',
    };
    this.buildings.push(b);

    const add = (x, y, ww, hh) => this.walls.push({ x, y, w: ww, h: hh, b, x1: x, y1: y, x2: x + ww, y2: y + hh });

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

    const cols = Math.max(2, Math.floor((w - 70) / 52));
    const rows = Math.max(2, Math.floor((h - 70) / 52));
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (this.rng() < 0.3) continue;
        this.lootSpots.push({
          x: b.x + 50 + i * ((w - 100) / Math.max(1, cols - 1 || 1)),
          y: b.y + 50 + j * ((h - 100) / Math.max(1, rows - 1 || 1)),
          indoor: true,
        });
      }
    }
    if (this.rng() < 0.7) {
      this.chestSpots.push({
        x: b.x + w / 2 + this.rr(-w * 0.24, w * 0.24),
        y: b.y + h / 2 + this.rr(-h * 0.24, h * 0.24),
      });
    }
    return b;
  }

  addHouse(cx, cy, w, h, opts) {
    return this.addBuilding(cx, cy, w, h, {
      roofColor: pick(ROOF_COLORS),
      floorColor: '#c8a273',
      ...opts,
    });
  }

  inAnyLake(x, y) {
    for (const l of this.lakes) {
      const dx = x - l.x, dy = y - l.y;
      if (dx * dx + dy * dy < l.r * l.r) return true;
    }
    return false;
  }

  nearLake(x, y, pad = 0) {
    for (const l of this.lakes) {
      const dx = x - l.x, dy = y - l.y;
      const r = l.r + pad;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  generate() {
    const K = this.size / DESIGN;
    for (const town of TOWNS) {
      const spot = this.landClamp(town.x * K, town.y * K, 620);
      const spread = town.spread * K;
      this.pois.push({ name: town.name, x: spot.x, y: spot.y, r: spread + 150, spread });
      let placed = 0;
      let attempts = 0;
      while (placed < town.n && attempts < 260) {
        attempts++;
        const bx = spot.x + this.rr(-spread, spread);
        const bz = spot.y + this.rr(-spread, spread);
        if (!this.isLand(bx, bz, 240)) continue;
        const big = this.rng() < 0.22;
        const w = big ? this.rr(180, 250) : this.rr(110, 160);
        const h = big ? this.rr(140, 200) : this.rr(100, 150);
        if (this.nearLake(bx, bz, 120)) continue;
        if (this.overlapsBuilding(bx - w / 2 - 40, bz - h / 2 - 40, w + 80, h + 80)) continue;
        if (this.overlapsRoad(bx - w / 2 - 24, bz - h / 2 - 24, w + 48, h + 48)) continue;
        this.addHouse(bx, bz, w, h, {
          kind: big ? 'hall' : 'house',
          wallColor: pick(HOUSE_COLORS),
          floorColor: '#c9a978',
        });
        placed++;
      }
    }

    // Lone farmhouses and roadside stops between towns.
    for (let i = 0; i < 34; i++) {
      let tries = 0;
      while (tries++ < 60) {
        const raw = this.landClamp(this.rr(200, this.size - 200), this.rr(200, this.size - 200), 340);
        const bx = raw.x, bz = raw.y;
        if (this.nearLake(bx, bz, 160)) continue;
        if (this.overlapsBuilding(bx - 170, bz - 150, 340, 300)) continue;
        if (this.overlapsRoad(bx - 130, bz - 120, 260, 240)) continue;
        this.addHouse(bx, bz, this.rr(110, 170), this.rr(100, 140), { wallColor: pick(HOUSE_COLORS) });
        break;
      }
    }

    // Shipping containers around the depot and the harbor.
    for (const raw of [{ x: 6027, y: 6133, n: 32, s: 600 }, { x: 6867, y: 4027, n: 24, s: 450 }]) {
      const hub = { x: raw.x * K, y: raw.y * K, n: raw.n, s: raw.s * K };
      for (let i = 0; i < hub.n; i++) {
        const x = hub.x + this.rr(-hub.s, hub.s);
        const z = hub.y + this.rr(-hub.s, hub.s);
        if (!this.isLand(x, z, 200)) continue;
        if (this.overlapsBuilding(x - 70, z - 50, 140, 100)) continue;
        if (this.nearLake(x, z, 20)) continue;
        const w = 84, h = 44;
        this.crates.push({
          x, y: z, w, h, rot: this.rng() < 0.5 ? 0 : Math.PI / 2,
          color: pick(['#c9563f', '#3f7fc9', '#5d9e58', '#d99a3a']),
          x1: x - w / 2, y1: z - h / 2, x2: x + w / 2, y2: z + h / 2,
        });
        if (this.rng() < 0.55) this.lootSpots.push({ x: x + this.rr(-40, 40), y: z + this.rr(60, 80), indoor: false });
      }
    }

    for (let i = 0; i < 1500; i++) {
      const x = this.rr(110, this.size - 110);
      const y = this.rr(110, this.size - 110);
      if (!this.isLand(x, y, 170)) continue;
      if (this.nearLake(x, y, 70)) continue;
      if (this.overlapsBuilding(x - 44, y - 44, 88, 88)) continue;
      if (this.overlapsRoad(x - 34, y - 34, 68, 68)) continue;
      this.trees.push({ x, y, r: this.rr(20, 32), tone: this.rng() });
    }
    for (let i = 0; i < 800; i++) {
      const x = this.rr(70, this.size - 70);
      const y = this.rr(70, this.size - 70);
      if (!this.isLand(x, y, 120)) continue;
      if (this.overlapsBuilding(x - 24, y - 24, 48, 48)) continue;
      if (this.nearLake(x, y, 40)) continue;
      this.bushes.push({ x, y, r: this.rr(14, 26), tone: this.rng() });
    }
    for (let i = 0; i < 520; i++) {
      const x = this.rr(90, this.size - 90);
      const y = this.rr(90, this.size - 90);
      if (!this.isLand(x, y, 80)) continue;
      if (this.overlapsBuilding(x - 34, y - 34, 68, 68)) continue;
      if (this.overlapsRoad(x - 34, y - 34, 68, 68)) continue;
      if (this.nearLake(x, y, 30)) continue;
      this.rocks.push({ x, y, r: this.rr(14, 28), tone: this.rng() });
    }

    for (let i = 0; i < 1400; i++) {
      const x = this.rr(220, this.size - 220);
      const y = this.rr(220, this.size - 220);
      if (!this.isLand(x, y, 170)) continue;
      if (this.overlapsBuilding(x - 24, y - 24, 48, 48)) continue;
      if (this.nearLake(x, y, 40)) continue;
      this.lootSpots.push({ x, y, indoor: false });
    }

    // Dense tree line that follows the coastline.
    const c = this.size / 2;
    const ringN = 620;
    for (let i = 0; i < ringN; i++) {
      const a = (i / ringN) * TAU + this.rr(-0.005, 0.005);
      const r = this.radiusAt(a) - this.rr(150, 320);
      this.trees.push({ x: c + Math.cos(a) * r, y: c + Math.sin(a) * r, r: this.rr(22, 32), tone: this.rng() });
    }
  }

  addWall(x, y, w, h, opts = {}) {
    const wall = {
      x, y, w, h, b: null, built: true, hp: opts.hp ?? 320, owner: opts.owner || null,
      color: opts.color || '#c89b62', x1: x, y1: y, x2: x + w, y2: y + h,
    };
    this.walls.push(wall);
    const c = this.cell;
    for (let cx = Math.floor(wall.x1 / c); cx <= Math.floor(wall.x2 / c); cx++) {
      for (let cy = Math.floor(wall.y1 / c); cy <= Math.floor(wall.y2 / c); cy++) {
        const k = cx + ':' + cy;
        if (!this.grid.walls.has(k)) this.grid.walls.set(k, []);
        this.grid.walls.get(k).push(wall);
      }
    }
    return wall;
  }

  wallFree(x, y, w, h) {
    const margin = 6;
    if (x < 30 || y < 30 || x + w > this.size - 30 || y + h > this.size - 30) return false;
    for (const b of this.buildings) {
      if (x < b.x + b.w + margin && x + w > b.x - margin && y < b.y + b.h + margin && y + h > b.y - margin) return false;
    }
    for (const o of this.walls) {
      if (x < o.x + o.w + margin && x + w > o.x - margin && y < o.y + o.h + margin && y + h > o.y - margin) return false;
    }
    for (const o of this.crates) {
      const rx = o.rot ? o.y - o.h / 2 : o.x - o.w / 2;
      const ry = o.rot ? o.y - o.w / 2 : o.y - o.h / 2;
      const rw = o.rot ? o.h : o.w;
      const rh = o.rot ? o.w : o.h;
      if (x < rx + rw + margin && x + w > rx - margin && y < ry + rh + margin && y + h > ry - margin) return false;
    }
    return true;
  }

  buildGrid() {
    const c = this.cell;
    const put = (kind, obj) => {
      const x1 = obj.x1 ?? obj.x - (obj.w || 0) / 2;
      const y1 = obj.y1 ?? obj.y - (obj.h || 0) / 2;
      const x2 = obj.x2 ?? obj.x + (obj.w || 0) / 2;
      const y2 = obj.y2 ?? obj.y + (obj.h || 0) / 2;
      if (kind === 'trees' || kind === 'rocks') {
        obj.x1 = obj.x - obj.r; obj.x2 = obj.x + obj.r;
        obj.y1 = obj.y - obj.r; obj.y2 = obj.y + obj.r;
      }
      for (let cx = Math.floor(x1 / c); cx <= Math.floor(x2 / c); cx++) {
        for (let cy = Math.floor(y1 / c); cy <= Math.floor(y2 / c); cy++) {
          const k = cx + ':' + cy;
          if (!this.grid[kind].has(k)) this.grid[kind].set(k, []);
          this.grid[kind].get(k).push(obj);
        }
      }
    };
    for (const w of this.walls) put('walls', w);
    for (const o of this.crates) put('crates', o);
    for (const t of this.trees) put('trees', t);
    for (const r of this.rocks) put('rocks', r);
  }

  // Collect objects that share a cell with the query box.
  nearby(kind, x1, y1, x2, y2, out = []) {
    out.length = 0;
    const c = this.cell;
    const stamp = ++this._stamp;
    const map = this.grid[kind];
    if (!map) return out;
    for (let cx = Math.floor(x1 / c); cx <= Math.floor(x2 / c); cx++) {
      for (let cy = Math.floor(y1 / c); cy <= Math.floor(y2 / c); cy++) {
        const arr = map.get(cx + ':' + cy);
        if (!arr) continue;
        for (const o of arr) {
          if (o._stamp === stamp) continue;
          o._stamp = stamp;
          if (o.x1 > x2 || o.x2 < x1 || o.y1 > y2 || o.y2 < y1) continue;
          out.push(o);
        }
      }
    }
    return out;
  }

  overlapsBuilding(x, y, w, h) {
    for (const b of this.buildings) {
      if (x < b.x + b.w && x + w > b.x && y < b.y + b.h && y + h > b.y) return true;
    }
    return false;
  }

  overlapsRoad(x, y, w, h) {
    for (const r of this.roads) {
      if (x < r.x + r.w + 26 && x + w > r.x - 26 && y < r.y + r.h + 26 && y + h > r.y - 26) return true;
    }
    return false;
  }

  buildingAt(x, y) {
    for (const b of this.buildings) {
      if (x > b.x - 8 && x < b.x + b.w + 8 && y > b.y - 8 && y < b.y + b.h + 8) return b;
    }
    return null;
  }

  inLake(x, y) {
    return this.inAnyLake(x, y);
  }

  collide(actor, radius) {
    const pad = radius + 4;
    const seg = this._nearWalls || [];
    const walls = this.nearby('walls', actor.x - pad, actor.y - pad, actor.x + pad, actor.y + pad, seg);
    for (const w of walls) {
      const nx = Math.max(w.x, Math.min(actor.x, w.x + w.w));
      const ny = Math.max(w.y, Math.min(actor.y, w.y + w.h));
      let dx = actor.x - nx, dy = actor.y - ny;
      const d2 = dx * dx + dy * dy;
      if (d2 < radius * radius) {
        if (d2 === 0) {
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

    const crates = this.nearby('crates', actor.x - pad, actor.y - pad, actor.x + pad, actor.y + pad, this._nearCrates || (this._nearCrates = []));
    for (const c of crates) {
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

    const trees = this.nearby('trees', actor.x - pad - 40, actor.y - pad - 40, actor.x + pad + 40, actor.y + pad + 40, this._nearTrees || (this._nearTrees = []));
    for (const t of trees) {
      const dx = actor.x - t.x, dy = actor.y - t.y;
      const rr = t.r * 0.55 + radius;
      const d2 = dx * dx + dy * dy;
      if (d2 < rr * rr && d2 > 0) {
        const d = Math.sqrt(d2);
        actor.x = t.x + (dx / d) * rr;
        actor.y = t.y + (dy / d) * rr;
      }
    }

    const rocks = this.nearby('rocks', actor.x - pad, actor.y - pad, actor.x + pad, actor.y + pad, this._nearRocks || (this._nearRocks = []));
    for (const r of rocks) {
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

    // Nobody swims: the shoreline pushes actors back and lets them slide along it.
    const cx = this.size / 2, cy = this.size / 2;
    const dx = actor.x - cx, dy = actor.y - cy;
    const d = Math.sqrt(dx * dx + dy * dy);
    const limit = this.radiusAt(Math.atan2(dy, dx)) - Math.max(radius, 14);
    if (d > limit) {
      actor.x = cx + (dx / d) * limit;
      actor.y = cy + (dy / d) * limit;
    }
  }

  blocksShot(x1, y1, x2, y2) {
    const minX = Math.min(x1, x2) - 6, maxX = Math.max(x1, x2) + 6;
    const minY = Math.min(y1, y2) - 6, maxY = Math.max(y1, y2) + 6;
    const walls = this.nearby('walls', minX, minY, maxX, maxY, this._shotWalls || (this._shotWalls = []));
    for (const w of walls) {
      for (let i = 1; i <= 6; i++) {
        const t = i / 6;
        const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
        if (px > w.x && px < w.x + w.w && py > w.y && py < w.y + w.h) return true;
      }
    }
    const crates = this.nearby('crates', minX, minY, maxX, maxY, this._shotCrates || (this._shotCrates = []));
    for (const c of crates) {
      const rx = c.rot ? c.y - c.h / 2 : c.x - c.w / 2;
      const ry = c.rot ? c.y - c.w / 2 : c.y - c.h / 2;
      const rw = c.rot ? c.h : c.w;
      const rh = c.rot ? c.w : c.h;
      for (let i = 1; i <= 5; i++) {
        const t = i / 5;
        const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
        if (px > rx && px < rx + rw && py > ry && py < ry + rh) return true;
      }
    }
    return false;
  }
}
