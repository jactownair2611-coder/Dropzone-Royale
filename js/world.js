import { mulberry32, pick, TAU, clamp } from './util.js';

export const WORLD_SIZE = 32000;
const DESIGN = 8000;
// Towns, roads and lakes keep the footprint they had on the old 13,000 map,
// so they stay dense while the island around them grows.
const TK = 13000 / DESIGN;

// Each biome sets the ground palette, which trees grow there and how thick
// the cover is. Seeds are in design coordinates so town names line up.
export const BIOMES = {
  meadow: {
    id: 'meadow', name: 'Meadows', ground: ['#7ec95c', '#79c455', '#73bd50'], sand: '#e7d7a8', mini: '#6fb84c',
    trees: ['oak'], treeDensity: 1.1, bushDensity: 1, rockDensity: 0.8, bush: ['#4fa83c', '#67c451'], rock: ['#9aa3a8', '#c2c9cd'],
  },
  forest: {
    id: 'forest', name: 'Deep Forest', ground: ['#5fa84a', '#5aa246', '#549c42'], sand: '#d9cfa0', mini: '#3f8a35',
    trees: ['pine', 'pine', 'oak'], treeDensity: 3, bushDensity: 1.6, rockDensity: 0.9, bush: ['#3c8a30', '#529f43'], rock: ['#8d968f', '#b1b9b2'],
  },
  snow: {
    id: 'snow', name: 'Frozen Peaks', ground: ['#eef4f7', '#e7eff4', '#dfe9ef'], sand: '#d5dee3', mini: '#e6eef3',
    trees: ['snowpine'], treeDensity: 1.3, bushDensity: 0.25, rockDensity: 1.6, bush: ['#9fb7a8', '#c9d9cf'], rock: ['#8f9ca8', '#f4f8fb'],
  },
  desert: {
    id: 'desert', name: 'Sunscorch Desert', ground: ['#ecd49a', '#e7cd91', '#e0c588'], sand: '#f0dca8', mini: '#e3c98b',
    trees: ['cactus', 'cactus', 'deadtree'], treeDensity: 0.5, bushDensity: 0.45, rockDensity: 1.9, bush: ['#a8a05a', '#c4bb72'], rock: ['#c98a56', '#e2ab78'],
  },
  swamp: {
    id: 'swamp', name: 'Murk Swamp', ground: ['#6f8f4a', '#688846', '#617f41'], sand: '#a8a07a', mini: '#5e7c43',
    trees: ['willow', 'willow', 'deadtree'], treeDensity: 1.7, bushDensity: 2, rockDensity: 0.5, bush: ['#4d6b33', '#6a8a45'], rock: ['#76806a', '#98a38a'],
  },
  autumn: {
    id: 'autumn', name: 'Amber Woods', ground: ['#b5c25c', '#adb954', '#a5b04e'], sand: '#e7d7a8', mini: '#b0b453',
    trees: ['autumn'], treeDensity: 1.8, bushDensity: 1.2, rockDensity: 0.8, bush: ['#c9762f', '#e09a3f'], rock: ['#9a9a94', '#c4c2ba'],
  },
  // Season 1: Lava Flows
  volcano: {
    id: 'volcano', name: 'The Volcano', ground: ['#4a3a36', '#463632', '#41322e'], sand: '#5a4740', mini: '#4f3a34',
    trees: ['charred', 'charred', 'deadtree'], treeDensity: 0.7, bushDensity: 0.3, rockDensity: 2.2, bush: ['#5a4a3a', '#6b4a32'], rock: ['#2a2233', '#3e3446'],
  },
};

const BIOME_SEEDS = [
  ['snow', 4000, 850], ['snow', 2850, 1150], ['snow', 5150, 1000], ['snow', 6150, 1450], ['snow', 3200, 1950],
  ['autumn', 1600, 1800], ['autumn', 950, 2700], ['autumn', 2250, 2400],
  ['forest', 1150, 3700], ['forest', 2200, 3200], ['forest', 1000, 4700], ['forest', 1900, 4300],
  ['swamp', 1800, 5500], ['swamp', 2750, 5450], ['swamp', 1500, 6400], ['swamp', 2650, 6650],
  ['desert', 6000, 6150], ['desert', 5700, 5300], ['desert', 7000, 5250], ['desert', 4300, 6750], ['desert', 5000, 5850], ['desert', 6500, 6800],
  ['meadow', 4000, 4000], ['meadow', 3100, 4050], ['meadow', 4950, 4150], ['meadow', 4000, 5100], ['meadow', 4850, 2800],
  ['meadow', 5300, 2700], ['meadow', 7000, 4750], ['meadow', 6800, 2250], ['meadow', 4000, 3000],
  ['volcano', 6050, 3550], ['volcano', 6500, 3400], ['volcano', 6350, 3900], ['volcano', 5750, 3250], ['volcano', 5700, 3850],
  ['volcano', 6700, 3700],
];

const HOUSE_COLORS = ['#e9d8a6', '#f2c6a0', '#cfe3c0', '#efc9d2', '#cfe0f2', '#f4e3b2'];
const ROOF_COLORS = ['#c9563f', '#3f7fc9', '#5d9e58', '#a05fb8', '#d99a3a', '#4a8f8b'];

export const TOWNS = [
  { name: 'Sunny Springs', x: 1840, y: 1893, n: 11, spread: 560 },
  { name: 'Brick Bay', x: 6027, y: 1813, n: 10, spread: 530 },
  { name: 'Pine Point', x: 1813, y: 6053, n: 10, spread: 530 },
  { name: 'Dusty Depot', x: 6027, y: 6133, n: 11, spread: 560 },
  { name: 'Mid Town', x: 4000, y: 4000, n: 13, spread: 500 },
  { name: 'Harbor', x: 6950, y: 4650, n: 8, spread: 430 },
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
  { name: 'Frostbite Peak', x: 2900, y: 1100, n: 9, spread: 480 },
  { name: 'Igloo Inn', x: 5100, y: 1000, n: 7, spread: 420 },
  { name: 'Glacier Gate', x: 3150, y: 2150, n: 8, spread: 440 },
  { name: 'Maple Hollow', x: 950, y: 2750, n: 8, spread: 440 },
  { name: 'Timberline', x: 1000, y: 4800, n: 7, spread: 420 },
  { name: 'Windmill Farm', x: 3150, y: 4050, n: 7, spread: 430 },
  { name: 'Daisy Fields', x: 4950, y: 4150, n: 7, spread: 430 },
  { name: 'Rolling Hills', x: 4050, y: 5150, n: 8, spread: 450 },
  { name: 'Lighthouse Point', x: 6750, y: 2250, n: 6, spread: 380 },
  { name: 'Cactus Canyon', x: 6950, y: 5250, n: 8, spread: 440 },
  { name: 'Mirage Mesa', x: 5000, y: 5850, n: 8, spread: 440 },
  { name: 'Bayou Bend', x: 2900, y: 6150, n: 8, spread: 450 },
  { name: 'Croaker Creek', x: 2350, y: 7000, n: 6, spread: 380 },
  // Season 1 towns that fill the bigger island.
  { name: 'Ashfall', x: 6300, y: 2900, n: 7, spread: 420, biomeHint: 'volcano' },
  { name: 'Ember Row', x: 5600, y: 4200, n: 7, spread: 420 },
  { name: 'Snowcap Lodge', x: 3550, y: 650, n: 7, spread: 420 },
  { name: 'Hollow Pines', x: 1500, y: 3250, n: 7, spread: 420 },
  { name: 'Red Leaf', x: 1900, y: 2350, n: 7, spread: 420 },
  { name: 'Mudflat', x: 1300, y: 5500, n: 7, spread: 420 },
  { name: 'Dune Market', x: 6350, y: 5900, n: 8, spread: 440 },
  { name: 'Clover Commons', x: 3500, y: 3450, n: 7, spread: 420 },
  { name: 'Sunset Strip', x: 4650, y: 4700, n: 7, spread: 420 },
  { name: 'Fern Gully', x: 2450, y: 4400, n: 7, spread: 420 },
  { name: 'Glass Sands', x: 5300, y: 6650, n: 7, spread: 420 },
  { name: 'Hilltop', x: 4500, y: 2150, n: 7, spread: 420 },
];

// The Season 1 landmark: a massive volcano town with a walled fortress.
export const MAGMA_KEEP = { name: 'Magma Keep', x: 6050, y: 3550 };

// Season 2: the two agencies sit at opposite corners of the island.
export const CHALO_KEEP = { name: "Chalo's Keep", x: 1180, y: 1220 };
export const FRENZY_FORT = { name: 'Frenzy Fortress', x: 6820, y: 6780 };

// Wall and roof palettes that suit each biome.
const BIOME_HOUSES = {
  meadow: { walls: ['#e8d3ab', '#dcc196', '#f0e0bd', '#d6b78d'], roofs: ['#a8503a', '#8a5a3a', '#5a6b8a', '#7a4a32'] },
  desert: { walls: ['#efd2a4', '#e8c18e', '#f3dcb6', '#e0b88a'], roofs: ['#c9693f', '#d98a4a', '#b8583a', '#d9a066'] },
  snow: { walls: ['#d9c2a0', '#c9a27c', '#e4d3b8', '#b98e6a'], roofs: ['#7a4a3a', '#5a6c8a', '#6b4f7a', '#8a3f3f'] },
  swamp: { walls: ['#a89a78', '#9c8f6c', '#b5a988', '#8f8466'], roofs: ['#5d6b3f', '#6b5338', '#4f5a3a', '#7a6a4a'] },
  autumn: { walls: ['#f2d6b0', '#e9c9a0', '#f4e1c0', '#e6c2a8'], roofs: ['#b5482f', '#c9702f', '#8f3f2f', '#a65a3a'] },
  forest: { walls: ['#c9a97c', '#b8936a', '#d4b68e', '#a8865e'], roofs: ['#4a7a45', '#6b4a32', '#3f6a5a', '#8a5a3a'] },
  volcano: { walls: ['#6b5a52', '#5e4e48', '#7a665c', '#54463f'], roofs: ['#2a2233', '#3b2a2a', '#8a2a1a', '#4a3a36'] },
};

export class World {
  constructor(seed = (Math.random() * 1e9) | 0, opts = {}) {
    this.seed = seed;
    this.season2 = !!opts.season2;
    this.bases = [];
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
    this.K = K;
    this.setupBiomes();
    this.lakes = [
      { x: 6267, y: 1200, r: 690 },
      { x: 1133, y: 7000, r: 333 },
      { x: 2450, y: 6600, r: 210 },
      // Frozen ponds up north, swamp pools, and desert oases.
      { x: 3700, y: 1500, r: 260 },
      { x: 4600, y: 700, r: 200 },
      { x: 1350, y: 5900, r: 190 },
      { x: 2250, y: 5750, r: 160 },
      { x: 1850, y: 6800, r: 150 },
      { x: 3200, y: 6500, r: 140 },
      { x: 6400, y: 5700, r: 170 },
      { x: 4550, y: 6300, r: 130 },
      { x: 1700, y: 3700, r: 220 },
      { x: 1500, y: 2300, r: 200 },
      { x: 2700, y: 3700, r: 170 },
      { x: 5200, y: 5100, r: 150 },
      // Lava pools around the volcano: they burn anyone who walks in.
      { x: 6600, y: 3150, r: 150, lava: true },
      { x: 6650, y: 3950, r: 120, lava: true },
      { x: 5600, y: 3150, r: 110, lava: true },
      { x: 5650, y: 3980, r: 95, lava: true },
      { x: 6400, y: 4150, r: 80, lava: true },
    ].map((l) => {
      const lake = { x: l.x * K, y: l.y * K, r: l.r * TK * 1.25 };
      lake.biome = this.biomeAt(lake.x, lake.y).id;
      lake.kind = l.lava ? 'lava' : lake.biome === 'snow' ? 'ice' : lake.biome === 'swamp' ? 'bog' : lake.biome === 'desert' ? 'oasis' : 'water';
      return lake;
    });
    // Lava pools are walkable (and painful), so they are kept apart from
    // the water lakes that block movement.
    this.lavaPools = this.lakes.filter((l) => l.kind === 'lava');
    this.lakes = this.lakes.filter((l) => l.kind !== 'lava');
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
      { x: 2900, y: 1000, w: 2300, h: 200 },
      { x: 3050, y: 2150, w: 200, h: 1800 },
      { x: 800, y: 2600, w: 1400, h: 200 },
      { x: 6650, y: 2600, w: 650, h: 200 },
      { x: 6900, y: 4000, w: 200, h: 1300 },
      { x: 2800, y: 6000, w: 200, h: 1100 },
      { x: 4900, y: 4900, w: 200, h: 1000 },
      { x: 850, y: 4750, w: 700, h: 200 },
      // Season 1 roads: into the volcano and across the new towns.
      { x: 4160, y: 3480, w: 1300, h: 200 },
      { x: 6950, y: 4000, w: 200, h: 700 },
      { x: 6300, y: 2600, w: 200, h: 500 },
      { x: 1300, y: 3200, w: 700, h: 200 },
      { x: 4400, y: 2100, w: 1000, h: 200 },
      { x: 5300, y: 6600, w: 1000, h: 200 },
    ].map((r) => (r.w > r.h
      ? { x: r.x * K, y: r.y * K + r.h * (K - TK) / 2, w: r.w * K, h: r.h * TK }
      : { x: r.x * K + r.w * (K - TK) / 2, y: r.y * K, w: r.w * TK, h: r.h * K }));
    this.grid = { walls: new Map(), crates: new Map(), trees: new Map(), rocks: new Map(), builds: new Map() };
    this.builds = [];
    this.cell = 200;
    this._stamp = 0;
    this.buildCoast();
    this.buildFortress();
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
  // Seeded pick, so every client builds the same island from one seed.
  pk(arr) { return arr[(this.rng() * arr.length) | 0]; }

  setupBiomes() {
    const r = mulberry32(this.seed ^ 0x9e3779b9);
    this.biomePh = [r() * TAU, r() * TAU, r() * TAU, r() * TAU];
    this.biomeSeeds = BIOME_SEEDS.map(([id, x, y]) => ({
      id, x: x + (r() - 0.5) * 260, y: y + (r() - 0.5) * 260,
    }));
  }

  // Nearest biome seed after a gentle domain warp, so borders wiggle
  // instead of running in straight Voronoi lines.
  biomeIdAt(x, y) {
    const K = this.K;
    const ph = this.biomePh;
    let dx = x / K, dy = y / K;
    const wx = dx + 330 * Math.sin(dy * 0.0017 + ph[0]) + 140 * Math.sin(dy * 0.0051 + dx * 0.002 + ph[1]);
    const wy = dy + 330 * Math.sin(dx * 0.0015 + ph[2]) + 140 * Math.sin(dx * 0.0047 - dy * 0.0022 + ph[3]);
    let best = 'meadow', bd = Infinity;
    for (const sd of this.biomeSeeds) {
      const ex = wx - sd.x, ey = wy - sd.y;
      const d = ex * ex + ey * ey;
      if (d < bd) { bd = d; best = sd.id; }
    }
    return best;
  }

  biomeAt(x, y) { return BIOMES[this.biomeIdAt(x, y)]; }

  addBuilding(cx, cy, w, h, opts = {}) {
    const t = 14;
    const door = 64;
    const side = opts.door ?? (this.rng() < 0.5 ? 's' : 'e');
    const wallColor = opts.wallColor || '#d9c7a3';
    const floorColor = opts.floorColor || '#c9a978';
    const roofColor = opts.roofColor || this.pk(ROOF_COLORS);
    const b = {
      x: cx - w / 2, y: cy - h / 2, w, h, t, side, door, wallColor, floorColor, roofColor,
      kind: opts.kind || 'house', label: opts.label || '', biome: opts.biome || 'meadow',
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
      roofColor: this.pk(ROOF_COLORS),
      floorColor: '#c8a273',
      ...opts,
    });
  }

  // Lava pools hurt actors who stand in them.
  inLava(x, y) {
    for (const l of this.lavaPools) {
      const dx = x - l.x, dy = y - l.y;
      if (dx * dx + dy * dy < l.r * l.r * 0.9) return l;
    }
    return null;
  }

  nearLava(x, y, pad = 0) {
    for (const l of this.lavaPools) {
      const dx = x - l.x, dy = y - l.y;
      const r = l.r + pad;
      if (dx * dx + dy * dy < r * r) return true;
    }
    return false;
  }

  inFortress(x, y, pad = 0) {
    for (const f of this.allFortresses()) {
      if (x > f.x - f.half - pad && x < f.x + f.half + pad && y > f.y - f.half - pad && y < f.y + f.half + pad) return true;
    }
    return false;
  }

  allFortresses() {
    const out = [];
    if (this.fortress) out.push(this.fortress);
    for (const b of this.bases) out.push(b);
    return out;
  }

  // A walled base: stone walls with gates, corner towers and buildings inside.
  buildWalled(spot, cfg) {
    const { half, gate, tower = 110, label, wallColor = '#3b2f33', towerColor = '#2a2233' } = cfg;
    const t = 34;
    const f = { x: spot.x, y: spot.y, half, gate, towers: [], posts: [], name: label, base: true };
    const x0 = spot.x - half, y0 = spot.y - half, L = half * 2;
    const seg = (L - gate) / 2;
    for (const y of [y0, y0 + L - t]) {
      this.addStone(x0, y, seg, t, wallColor);
      this.addStone(x0 + seg + gate, y, seg, t, wallColor);
    }
    for (const x of [x0, x0 + L - t]) {
      this.addStone(x, y0 + t, t, seg - t, wallColor);
      this.addStone(x, y0 + seg + gate, t, seg - t, wallColor);
    }
    for (const [cx, cy] of [[x0, y0], [x0 + L - tower, y0], [x0, y0 + L - tower], [x0 + L - tower, y0 + L - tower]]) {
      this.addStone(cx, cy, tower, tower, towerColor);
      f.towers.push({ x: cx + tower / 2, y: cy + tower / 2 });
    }
    return f;
  }

  // Season 2, west end: Chalo's Keep. A castle with four gates and a whole
  // town of houses packed inside the walls.
  buildChaloKeep() {
    const K = this.K;
    const spot = this.landClamp(CHALO_KEEP.x * K, CHALO_KEEP.y * K, 2200);
    const half = 1050;
    const f = this.buildWalled(spot, {
      half, gate: 210, label: CHALO_KEEP.name, wallColor: '#c9a227', towerColor: '#8a6a12',
    });
    // The castle: a tall hall with a south door, flanked by two towers.
    const keep = this.addBuilding(spot.x, spot.y - 80, 620, 470, {
      kind: 'keep', label: "Chalo's Castle", biome: 'meadow', door: 's',
      wallColor: '#d9b23a', roofColor: '#8a6a12', floorColor: '#c9a86a',
    });
    f.keep = keep;
    f.boss = { x: spot.x, y: spot.y - 60 };
    for (const [dx, dy] of [[-300, 300], [300, 300]]) {
      this.addBuilding(spot.x + dx, spot.y + dy, 150, 150, {
        kind: 'tower', biome: 'meadow', wallColor: '#c9a227', roofColor: '#7a5c10', floorColor: '#c9a86a',
      });
    }
    // The town inside the gates: houses all around the castle.
    const pal = BIOME_HOUSES.meadow;
    let placed = 0, attempts = 0;
    while (placed < 14 && attempts < 500) {
      attempts++;
      const a = this.rr(0, TAU), rr = this.rr(half * 0.45, half - 150);
      const bx = spot.x + Math.cos(a) * rr, by = spot.y + Math.sin(a) * rr;
      const w = this.rr(120, 190), h = this.rr(110, 160);
      if (bx - w / 2 < spot.x - half + 90 || bx + w / 2 > spot.x + half - 90) continue;
      if (by - h / 2 < spot.y - half + 90 || by + h / 2 > spot.y + half - 90) continue;
      if (this.overlapsBuilding(bx - w / 2 - 60, by - h / 2 - 60, w + 120, h + 120)) continue;
      this.addHouse(bx, by, w, h, { wallColor: this.pk(pal.walls), roofColor: this.pk(pal.roofs), floorColor: '#c9a86a', biome: 'meadow' });
      placed++;
    }
    const P = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      P.push([Math.cos(a) * (half * 0.62), Math.sin(a) * (half * 0.62)]);
    }
    for (const [dx, dy] of P) f.posts.push({ x: spot.x + dx, y: spot.y + dy });
    this.bases.push(f);
    this.pois.push({ name: CHALO_KEEP.name, x: spot.x, y: spot.y, r: half + 300, spread: half + 200, biome: 'meadow', fortress: true });
    return f;
  }

  // Season 2, east end: Frenzy Fortress. A huge walled compound whose central
  // building is cut into rooms by interior walls.
  buildFrenzyFort() {
    const K = this.K;
    const spot = this.landClamp(FRENZY_FORT.x * K, FRENZY_FORT.y * K, 2200);
    const half = 900;
    const f = this.buildWalled(spot, {
      half, gate: 240, label: FRENZY_FORT.name, wallColor: '#3a4a63', towerColor: '#1f2b45',
    });
    const hall = this.addBuilding(spot.x, spot.y, 900, 720, {
      kind: 'keep', label: 'The Command Hall', biome: 'meadow', door: 's',
      wallColor: '#3a4a63', roofColor: '#1f2b45', floorColor: '#5a6274',
    });
    f.keep = hall;
    f.boss = { x: spot.x, y: spot.y };
    // Interior walls: three corridors and four rooms either side of a spine.
    const x0 = spot.x - 450, y0 = spot.y - 360;
    for (const dy of [0.28, 0.5, 0.72]) {
      const y = y0 + dy * 720;
      this.addStone(x0 + 14, y, 380, 16, '#2b3a52');
      this.addStone(x0 + 506, y, 380, 16, '#2b3a52');
    }
    this.addStone(spot.x - 8, y0 + 14, 16, 250, '#2b3a52');
    this.addStone(spot.x - 8, y0 + 456, 16, 250, '#2b3a52');
    // Guard posts: the four room corners plus the courtyard.
    for (const [dx, dy] of [[-300, -240], [300, -240], [-300, 240], [300, 240], [0, -430], [0, 430], [-620, 0], [620, 0]]) {
      f.posts.push({ x: spot.x + dx, y: spot.y + dy });
    }
    // Barracks and a motor pool in the yard.
    for (const [dx, dy, w, h] of [[-620, -520, 200, 150], [620, -520, 200, 150], [-620, 540, 240, 160], [620, 540, 240, 160]]) {
      this.addBuilding(spot.x + dx, spot.y + dy, w, h, {
        kind: 'hall', biome: 'meadow', wallColor: '#3a4a63', roofColor: '#22304f', floorColor: '#5a6274',
      });
    }
    this.bases.push(f);
    this.pois.push({ name: FRENZY_FORT.name, x: spot.x, y: spot.y, r: half + 300, spread: half + 200, biome: 'meadow', fortress: true });
    return f;
  }

  // Static stone wall (cannot be destroyed). Added before buildGrid runs.
  addStone(x, y, w, h, color = '#3b2f33') {
    const wall = { x, y, w, h, b: null, built: false, stone: true, color, x1: x, y1: y, x2: x + w, y2: y + h };
    this.walls.push(wall);
    return wall;
  }

  // Magma Keep: a walled fortress (gates on all four sides, corner towers)
  // with a central keep where Lava waits, inside a huge volcano town.
  buildFortress() {
    const K = this.K;
    const spot = this.landClamp(MAGMA_KEEP.x * K, MAGMA_KEEP.y * K, 2600);
    const half = 820, t = 34, gate = 190;
    const f = { x: spot.x, y: spot.y, half, gate, towers: [], posts: [], name: MAGMA_KEEP.name };
    this.fortress = f;
    const x0 = spot.x - half, y0 = spot.y - half, L = half * 2;
    const seg = (L - gate) / 2;
    // North and south walls.
    for (const y of [y0, y0 + L - t]) {
      this.addStone(x0, y, seg, t);
      this.addStone(x0 + seg + gate, y, seg, t);
    }
    // West and east walls.
    for (const x of [x0, x0 + L - t]) {
      this.addStone(x, y0 + t, t, seg - t);
      this.addStone(x, y0 + seg + gate, t, seg - t);
    }
    // Corner towers and gate pillars.
    const tw = 110;
    for (const [cx, cy] of [[x0, y0], [x0 + L - tw, y0], [x0, y0 + L - tw], [x0 + L - tw, y0 + L - tw]]) {
      this.addStone(cx, cy, tw, tw, '#2a2233');
      f.towers.push({ x: cx + tw / 2, y: cy + tw / 2 });
    }
    // The keep: a big hall with a south door, plus two barracks.
    const keep = this.addBuilding(spot.x, spot.y - 60, 520, 400, {
      kind: 'keep', label: 'The Keep', biome: 'volcano', door: 's',
      wallColor: '#3b2f33', roofColor: '#8a2a1a', floorColor: '#5a4740',
    });
    f.keep = keep;
    f.boss = { x: spot.x, y: spot.y - 90 };
    for (const [dx, dy] of [[-520, 420], [520, 420], [-520, -470], [520, -470]]) {
      this.addBuilding(spot.x + dx, spot.y + dy, 220, 170, {
        kind: 'hall', biome: 'volcano', wallColor: '#54463f', roofColor: '#3b2a2a', floorColor: '#5a4740',
      });
    }
    // Guard posts: around the keep, at the gates and on the courtyard.
    const P = [
      [-150, 120], [150, 120], [0, 230], [-300, -60], [300, -60],
      [0, half - 120], [0, -half + 140], [-half + 140, 0], [half - 140, 0],
      [-560, 200], [560, 200], [-560, -220], [560, -220], [-220, -330], [220, -330],
    ];
    for (const [dx, dy] of P) f.posts.push({ x: spot.x + dx, y: spot.y + dy });
    this.pois.push({ name: MAGMA_KEEP.name, x: spot.x, y: spot.y, r: half + 1400, spread: half + 1200, biome: 'volcano', fortress: true });

    // The town around the walls: about 30 buildings.
    let placed = 0, attempts = 0;
    const pal = BIOME_HOUSES.volcano;
    while (placed < 30 && attempts < 900) {
      attempts++;
      const a = this.rr(0, TAU);
      const rr = this.rr(half + 260, half + 1500);
      const bx = spot.x + Math.cos(a) * rr;
      const by = spot.y + Math.sin(a) * rr;
      if (!this.isLand(bx, by, 300)) continue;
      const big = this.rng() < 0.3;
      const w = big ? this.rr(190, 260) : this.rr(120, 170);
      const h = big ? this.rr(150, 210) : this.rr(110, 150);
      if (this.inFortress(bx, by, 200)) continue;
      if (this.nearLava(bx, by, 140)) continue;
      if (this.overlapsBuilding(bx - w / 2 - 50, by - h / 2 - 50, w + 100, h + 100)) continue;
      this.addHouse(bx, by, w, h, {
        kind: big ? 'hall' : 'house', wallColor: this.pk(pal.walls), roofColor: this.pk(pal.roofs), floorColor: '#5a4740', biome: 'volcano',
      });
      placed++;
    }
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
    if (this.season2) {
      this.buildChaloKeep();
      this.buildFrenzyFort();
    }
    for (const town of TOWNS) {
      const spot = this.landClamp(town.x * K, town.y * K, 900);
      const spread = town.spread * TK;
      const biome = this.biomeIdAt(spot.x, spot.y);
      const pal = BIOME_HOUSES[biome];
      this.pois.push({ name: town.name, x: spot.x, y: spot.y, r: spread + 150, spread, biome });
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
        if (this.nearLake(bx, bz, 120) || this.nearLava(bx, bz, 120) || this.inFortress(bx, bz, 260)) continue;
        if (this.overlapsBuilding(bx - w / 2 - 40, bz - h / 2 - 40, w + 80, h + 80)) continue;
        if (this.overlapsRoad(bx - w / 2 - 24, bz - h / 2 - 24, w + 48, h + 48)) continue;
        this.addHouse(bx, bz, w, h, {
          kind: big ? 'hall' : 'house',
          wallColor: this.pk(pal ? pal.walls : HOUSE_COLORS),
          roofColor: this.pk(pal ? pal.roofs : ROOF_COLORS),
          floorColor: '#c9a978',
          biome,
        });
        placed++;
      }
    }

    // Lone farmhouses and roadside stops between towns.
    for (let i = 0; i < 80; i++) {
      let tries = 0;
      while (tries++ < 60) {
        const raw = this.landClamp(this.rr(200, this.size - 200), this.rr(200, this.size - 200), 340);
        const bx = raw.x, bz = raw.y;
        if (this.nearLake(bx, bz, 160) || this.nearLava(bx, bz, 160) || this.inFortress(bx, bz, 300)) continue;
        if (this.overlapsBuilding(bx - 170, bz - 150, 340, 300)) continue;
        if (this.overlapsRoad(bx - 130, bz - 120, 260, 240)) continue;
        const fb = this.biomeIdAt(bx, bz);
        const fp = BIOME_HOUSES[fb];
        this.addHouse(bx, bz, this.rr(110, 170), this.rr(100, 140), {
          wallColor: this.pk(fp ? fp.walls : HOUSE_COLORS), roofColor: this.pk(fp ? fp.roofs : ROOF_COLORS), biome: fb,
        });
        break;
      }
    }

    // Shipping containers around the depot and the harbor.
    for (const raw of [{ x: 6027, y: 6133, n: 32, s: 600 }, { x: 6950, y: 4650, n: 24, s: 450 }]) {
      const hub = { x: raw.x * K, y: raw.y * K, n: raw.n, s: raw.s * TK };
      for (let i = 0; i < hub.n; i++) {
        const x = hub.x + this.rr(-hub.s, hub.s);
        const z = hub.y + this.rr(-hub.s, hub.s);
        if (!this.isLand(x, z, 200)) continue;
        if (this.overlapsBuilding(x - 70, z - 50, 140, 100)) continue;
        if (this.nearLake(x, z, 20) || this.inFortress(x, z, 80)) continue;
        const w = 84, h = 44;
        this.crates.push({
          x, y: z, w, h, rot: this.rng() < 0.5 ? 0 : Math.PI / 2,
          color: this.pk(['#c9563f', '#3f7fc9', '#5d9e58', '#d99a3a']),
          x1: x - w / 2, y1: z - h / 2, x2: x + w / 2, y2: z + h / 2,
        });
        if (this.rng() < 0.55) this.lootSpots.push({ x: x + this.rr(-40, 40), y: z + this.rr(60, 80), indoor: false });
      }
    }

    // Vegetation and rocks: every attempt rolls against the local biome's density.
    const A = (this.size / 13000) ** 2;
    for (let i = 0; i < 1500 * A * 4.5; i++) {
      const x = this.rr(110, this.size - 110);
      const y = this.rr(110, this.size - 110);
      const bio = this.biomeAt(x, y);
      if (this.rng() > bio.treeDensity / 3) continue;
      if (!this.isLand(x, y, 170)) continue;
      if (this.nearLake(x, y, 70) || this.nearLava(x, y, 60) || this.inFortress(x, y, 60)) continue;
      if (this.overlapsBuilding(x - 44, y - 44, 88, 88)) continue;
      if (this.overlapsRoad(x - 34, y - 34, 68, 68)) continue;
      this.addTree(x, y, bio);
    }
    for (let i = 0; i < 800 * A * 2.6; i++) {
      const x = this.rr(70, this.size - 70);
      const y = this.rr(70, this.size - 70);
      const bio = this.biomeAt(x, y);
      if (this.rng() > bio.bushDensity / 2) continue;
      if (!this.isLand(x, y, 120)) continue;
      if (this.overlapsBuilding(x - 24, y - 24, 48, 48)) continue;
      if (this.nearLake(x, y, 40) || this.nearLava(x, y, 20)) continue;
      this.bushes.push({ x, y, r: this.rr(14, 26), tone: this.rng(), biome: bio.id });
    }
    for (let i = 0; i < 520 * A * 2.4; i++) {
      const x = this.rr(90, this.size - 90);
      const y = this.rr(90, this.size - 90);
      const bio = this.biomeAt(x, y);
      if (this.rng() > bio.rockDensity / 2) continue;
      if (!this.isLand(x, y, 80)) continue;
      if (this.overlapsBuilding(x - 34, y - 34, 68, 68)) continue;
      if (this.overlapsRoad(x - 34, y - 34, 68, 68)) continue;
      if (this.nearLake(x, y, 30) || this.nearLava(x, y, 30) || this.inFortress(x, y, 40)) continue;
      const big = bio.id === 'desert' || bio.id === 'snow' ? this.rng() < 0.2 : false;
      this.rocks.push({ x, y, r: big ? this.rr(30, 44) : this.rr(14, 28), tone: this.rng(), biome: bio.id });
    }

    // Palms ring the desert oases.
    for (const l of this.lakes) {
      if (l.kind !== 'oasis') continue;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + this.rr(-0.2, 0.2);
        const rr = l.r + this.rr(60, 140);
        this.trees.push({ x: l.x + Math.cos(a) * rr, y: l.y + Math.sin(a) * rr, r: this.rr(24, 32), tone: this.rng(), kind: 'palm', biome: 'desert' });
      }
    }

    // Season 1: far fewer outdoor loot spots per area.
    for (let i = 0; i < 700 * A; i++) {
      const x = this.rr(220, this.size - 220);
      const y = this.rr(220, this.size - 220);
      if (!this.isLand(x, y, 170)) continue;
      if (this.overlapsBuilding(x - 24, y - 24, 48, 48)) continue;
      if (this.nearLake(x, y, 40) || this.nearLava(x, y, 40)) continue;
      this.lootSpots.push({ x, y, indoor: false });
    }

    // Dense tree line that follows the coastline.
    const c = this.size / 2;
    const ringN = Math.round(620 * this.size / 13000);
    for (let i = 0; i < ringN; i++) {
      const a = (i / ringN) * TAU + this.rr(-0.005, 0.005);
      const r = this.radiusAt(a) - this.rr(150, 320);
      const x = c + Math.cos(a) * r, y = c + Math.sin(a) * r;
      const bio = this.biomeAt(x, y);
      if (this.inFortress(x, y, 100)) continue;
      if (bio.id === 'desert') {
        if (this.rng() < 0.55) continue;
        this.trees.push({ x, y, r: this.rr(24, 32), tone: this.rng(), kind: 'palm', biome: 'desert' });
      } else {
        this.addTree(x, y, bio, this.rr(22, 32));
      }
    }
  }

  addTree(x, y, bio, r) {
    const kind = bio.trees[(this.rng() * bio.trees.length) | 0];
    let size = r ?? this.rr(20, 32);
    if (kind === 'cactus') size = this.rr(15, 22);
    if (kind === 'deadtree') size = this.rr(16, 24);
    if (kind === 'charred') size = this.rr(17, 25);
    if (kind === 'pine' || kind === 'snowpine') size *= 1.08;
    this.trees.push({ x, y, r: size, tone: this.rng(), kind, biome: bio.id });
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

  // ---- Player and bot walls: wooden panels placed at any angle.
  // Each one is an oriented box centred on (x, y) with a half length and half
  // thickness, stored in its own grid so collision and shots can find it.
  addBuild(x, y, angle, opts = {}) {
    const hl = (opts.len || 148) / 2, ht = (opts.thick || 20) / 2;
    const c = Math.cos(angle), s = Math.sin(angle);
    const ex = Math.abs(c) * hl + Math.abs(s) * ht, ey = Math.abs(s) * hl + Math.abs(c) * ht;
    const b = {
      x, y, angle, c, s, hl, ht, hp: opts.hp ?? 320, maxHp: opts.hp ?? 320, owner: opts.owner || null,
      x1: x - ex, y1: y - ey, x2: x + ex, y2: y + ey, born: opts.time || 0,
    };
    b.nid = opts.nid ?? (this._bid = (this._bid || 0) + 1);
    this.builds.push(b);
    this._gridPut('builds', b);
    return b;
  }

  _gridPut(kind, o) {
    const c = this.cell;
    for (let cx = Math.floor(o.x1 / c); cx <= Math.floor(o.x2 / c); cx++) {
      for (let cy = Math.floor(o.y1 / c); cy <= Math.floor(o.y2 / c); cy++) {
        const k = cx + ':' + cy;
        if (!this.grid[kind].has(k)) this.grid[kind].set(k, []);
        this.grid[kind].get(k).push(o);
      }
    }
  }

  removeBuild(b) {
    if (b.dead) return;
    b.dead = true;
    const i = this.builds.indexOf(b);
    if (i >= 0) this.builds.splice(i, 1);
    const c = this.cell;
    for (let cx = Math.floor(b.x1 / c); cx <= Math.floor(b.x2 / c); cx++) {
      for (let cy = Math.floor(b.y1 / c); cy <= Math.floor(b.y2 / c); cy++) {
        const arr = this.grid.builds.get(cx + ':' + cy);
        if (!arr) continue;
        const j = arr.indexOf(b);
        if (j >= 0) arr.splice(j, 1);
      }
    }
  }

  // Segment against an oriented panel, using the slab test in its own frame.
  segHitsBuild(b, x1, y1, x2, y2) {
    const ax = (x1 - b.x) * b.c + (y1 - b.y) * b.s, ay = -(x1 - b.x) * b.s + (y1 - b.y) * b.c;
    const bx = (x2 - b.x) * b.c + (y2 - b.y) * b.s, by = -(x2 - b.x) * b.s + (y2 - b.y) * b.c;
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dy = by - ay;
    const clip = (p, q) => {
      if (Math.abs(p) < 1e-9) return q >= 0;
      const r = q / p;
      if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; }
      return true;
    };
    if (!clip(-dx, ax + b.hl) || !clip(dx, b.hl - ax) || !clip(-dy, ay + b.ht) || !clip(dy, b.ht - ay)) return -1;
    return t0;
  }

  // First panel a segment runs into, or null.
  buildOnSegment(x1, y1, x2, y2) {
    const list = this.nearby('builds', Math.min(x1, x2) - 4, Math.min(y1, y2) - 4, Math.max(x1, x2) + 4, Math.max(y1, y2) + 4, this._segBuilds || (this._segBuilds = []));
    let best = null, bt = Infinity;
    for (const b of list) {
      const t = this.segHitsBuild(b, x1, y1, x2, y2);
      if (t >= 0 && t < bt) { bt = t; best = b; }
    }
    return best;
  }

  // Push a circle out of a panel. Returns true if it touched.
  pushOutOfBuild(b, actor, radius) {
    const lx = (actor.x - b.x) * b.c + (actor.y - b.y) * b.s;
    const ly = -(actor.x - b.x) * b.s + (actor.y - b.y) * b.c;
    const qx = clamp(lx, -b.hl, b.hl), qy = clamp(ly, -b.ht, b.ht);
    let dx = lx - qx, dy = ly - qy;
    const d2 = dx * dx + dy * dy;
    if (d2 >= radius * radius) return false;
    let nx, ny;
    if (d2 < 1e-6) {
      // Centre is inside the panel: leave by the thin side it is closest to.
      ny = ly >= 0 ? b.ht + radius : -b.ht - radius;
      nx = lx;
    } else {
      const d = Math.sqrt(d2);
      nx = qx + (dx / d) * radius;
      ny = qy + (dy / d) * radius;
    }
    actor.x = b.x + nx * b.c - ny * b.s;
    actor.y = b.y + nx * b.s + ny * b.c;
    return true;
  }

  pointInBuild(x, y, pad = 0) {
    const list = this.nearby('builds', x - 90, y - 90, x + 90, y + 90, this._ptBuilds || (this._ptBuilds = []));
    for (const b of list) {
      const lx = (x - b.x) * b.c + (y - b.y) * b.s, ly = -(x - b.x) * b.s + (y - b.y) * b.c;
      if (Math.abs(lx) < b.hl + pad && Math.abs(ly) < b.ht + pad) return b;
    }
    return null;
  }

  // Can a panel go here? Sample along its length for walls, crates, water and other panels.
  buildFree(x, y, angle, len = 148) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const tmp = this._bfWalls || (this._bfWalls = []);
    for (let i = -3; i <= 3; i++) {
      const px = x + c * (len / 2) * (i / 3), py = y + s * (len / 2) * (i / 3);
      if (px < 40 || py < 40 || px > this.size - 40 || py > this.size - 40) return false;
      if (!this.isLand(px, py, 10) || this.inAnyLake(px, py)) return false;
      for (const w of this.nearby('walls', px - 8, py - 8, px + 8, py + 8, tmp)) {
        if (px > w.x - 6 && px < w.x + w.w + 6 && py > w.y - 6 && py < w.y + w.h + 6) return false;
      }
      for (const o of this.nearby('crates', px - 60, py - 60, px + 60, py + 60, tmp)) {
        const rx = o.rot ? o.y - o.h / 2 : o.x - o.w / 2, ry = o.rot ? o.y - o.w / 2 : o.y - o.h / 2;
        const rw = o.rot ? o.h : o.w, rh = o.rot ? o.w : o.h;
        if (px > rx - 4 && px < rx + rw + 4 && py > ry - 4 && py < ry + rh + 4) return false;
      }
      if (this.pointInBuild(px, py, 4)) return false;
    }
    return true;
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

    if (this.builds.length) {
      const bl = this.nearby('builds', actor.x - pad, actor.y - pad, actor.x + pad, actor.y + pad, this._nearBuilds || (this._nearBuilds = []));
      for (const b of bl) this.pushOutOfBuild(b, actor, radius);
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
    if (this.builds.length) {
      const bl = this.nearby('builds', minX, minY, maxX, maxY, this._shotBuilds || (this._shotBuilds = []));
      for (const b of bl) if (this.segHitsBuild(b, x1, y1, x2, y2) >= 0) return true;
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
