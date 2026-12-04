import { clamp, lerp, TAU, hash2, dist, rand } from './util.js';
import { drawGun, RARITIES } from './weapons.js';
import { TEAM_COLORS } from './game.js';
import { BIOMES } from './world.js';

const QUEST_COLORS = ['#ffd23f', '#4cc9f0', '#7bc950', '#c79bff'];

export class Renderer {
  constructor(canvas, mini) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mini = mini;
    this.miniCtx = mini ? mini.getContext('2d') : null;
    this.miniTerrain = null;
    this.chunks = new Map();
    this.world = null;
    this.dpr = 1;
    this.w = 1;
    this.h = 1;
    this.t = 0;
  }

  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.dpr = dpr;
    this.w = w;
    this.h = h;
    if (this.canvas.width !== Math.round(w * dpr) || this.canvas.height !== Math.round(h * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.zoom = clamp(Math.min(w / 1420, h / 845), 0.5, 1.35);
  }

  polyPath(ctx, pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();
  }

  buildWorld(world) {
    if (this.world === world && this.miniTerrain) return;
    this.world = world;
    this.chunks.clear();
    const M = 640;
    const c = document.createElement('canvas');
    c.width = M;
    c.height = M;
    const x = c.getContext('2d');
    const k = M / world.size;
    x.fillStyle = '#17618a';
    x.fillRect(0, 0, M, M);
    if (world.coast) {
      const mini = (pts) => {
        x.beginPath();
        x.moveTo(pts[0].x * k, pts[0].y * k);
        for (let i = 1; i < pts.length; i++) x.lineTo(pts[i].x * k, pts[i].y * k);
        x.closePath();
      };
      mini(world.coastShallow);
      x.fillStyle = '#2b8fb2';
      x.fill();
      mini(world.coast);
      x.fillStyle = '#e7d7a8';
      x.fill();
      mini(world.coastGrass);
      x.fillStyle = '#6fb84c';
      x.fill();
      if (world.biomeIdAt) {
        // Paint each map pixel with its biome color, then keep only the land.
        const layer = document.createElement('canvas');
        layer.width = M; layer.height = M;
        const lx = layer.getContext('2d');
        const img = lx.createImageData(M, M);
        const rgb = {};
        for (const b of Object.values(BIOMES)) {
          const hex = b.mini.slice(1);
          rgb[b.id] = [parseInt(hex.slice(0, 2), 16), parseInt(hex.slice(2, 4), 16), parseInt(hex.slice(4, 6), 16)];
        }
        for (let py = 0; py < M; py++) {
          for (let px = 0; px < M; px++) {
            const c = rgb[world.biomeIdAt((px + 0.5) / k, (py + 0.5) / k)];
            const o = (py * M + px) * 4;
            img.data[o] = c[0]; img.data[o + 1] = c[1]; img.data[o + 2] = c[2]; img.data[o + 3] = 255;
          }
        }
        lx.putImageData(img, 0, 0);
        x.save();
        mini(world.coastGrass);
        x.clip();
        x.drawImage(layer, 0, 0);
        x.restore();
      }
      x.save();
      mini(world.coastGrass);
      x.clip();
    }
    for (const p of world.pois) {
      x.fillStyle = 'rgba(206,178,126,0.55)';
      x.beginPath();
      x.arc(p.x * k, p.y * k, p.r * 0.9 * k, 0, TAU);
      x.fill();
    }
    for (const l of world.lakes) {
      x.fillStyle = l.kind === 'ice' ? '#bfe3f2' : l.kind === 'bog' ? '#4f6b4a' : '#3fb9d8';
      x.beginPath();
      x.arc(l.x * k, l.y * k, l.r * k, 0, TAU);
      x.fill();
    }
    for (const l of world.lavaPools || []) {
      x.fillStyle = '#ff6a1a';
      x.beginPath();
      x.arc(l.x * k, l.y * k, Math.max(2, l.r * k), 0, TAU);
      x.fill();
    }
    for (const r of world.roads) {
      x.fillStyle = '#cbb289';
      x.fillRect(r.x * k, r.y * k, Math.max(2, r.w * k), Math.max(2, r.h * k));
    }
    if (world.fortress) {
      const f = world.fortress;
      x.fillStyle = 'rgba(42,34,51,0.55)';
      x.fillRect((f.x - f.half) * k, (f.y - f.half) * k, f.half * 2 * k, f.half * 2 * k);
      x.strokeStyle = '#2a2233';
      x.lineWidth = 2;
      x.strokeRect((f.x - f.half) * k, (f.y - f.half) * k, f.half * 2 * k, f.half * 2 * k);
    }
    for (const t of world.trees) {
      x.fillStyle = t.kind === 'charred' ? 'rgba(30,22,22,0.55)' : t.kind === 'snowpine' ? 'rgba(60,96,80,0.45)' : t.kind === 'autumn' ? 'rgba(170,70,30,0.55)' : t.kind === 'cactus' ? 'rgba(70,120,60,0.55)' : 'rgba(38,96,42,0.5)';
      x.fillRect(t.x * k - 1, t.y * k - 1, 2, 2);
    }
    for (const b of world.buildings) {
      x.fillStyle = b.roofColor;
      x.fillRect(b.x * k, b.y * k, Math.max(2, b.w * k), Math.max(2, b.h * k));
    }
    if (world.coast) x.restore();
    this.miniTerrain = c;
  }

  drawTerrain(ctx, world, view) {
    const CH = 512;
    const cx0 = Math.floor(view.x / CH), cx1 = Math.floor((view.x + view.w) / CH);
    const cy0 = Math.floor(view.y / CH), cy1 = Math.floor((view.y + view.h) / CH);
    for (let cy = cy0; cy <= cy1; cy++) {
      for (let cx = cx0; cx <= cx1; cx++) {
        const img = this.getChunk(world, cx, cy);
        ctx.drawImage(img, cx * CH, cy * CH);
      }
    }
    ctx.textAlign = 'center';
    ctx.font = '700 34px "Baloo 2", system-ui, sans-serif';
    for (const p of world.pois) {
      if (p.x < view.x - 200 || p.x > view.x + view.w + 200 || p.y < view.y - 200 || p.y > view.y + view.h + 200) continue;
      ctx.fillStyle = 'rgba(40,30,60,0.14)';
      ctx.fillText(p.name.toUpperCase(), p.x, p.y - p.r * 0.55);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillText(p.name.toUpperCase(), p.x, p.y - p.r * 0.55 - 3);
    }
  }

  getChunk(world, cx, cy) {
    const key = cx + ':' + cy;
    let c = this.chunks.get(key);
    if (c) return c;
    const CH = 512;
    c = document.createElement('canvas');
    c.width = CH;
    c.height = CH;
    const g = c.getContext('2d');
    g.translate(-cx * CH, -cy * CH);
    this.paintTerrain(g, world, { x: cx * CH, y: cy * CH, w: CH, h: CH });
    if (this.chunks.size > 72) {
      const first = this.chunks.keys().next().value;
      this.chunks.delete(first);
    }
    this.chunks.set(key, c);
    return c;
  }

  // Small ground details that sell each biome.
  paintDecal(ctx, biome, tx, ty, n, m) {
    if (biome === 'volcano') {
      if (n > 0.9) {
        // Glowing lava cracks.
        ctx.strokeStyle = 'rgba(255,106,26,0.75)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(tx + 6, ty + 20 + m * 20);
        ctx.lineTo(tx + 24, ty + 30);
        ctx.lineTo(tx + 36, ty + 18 + m * 10);
        ctx.lineTo(tx + 58, ty + 34);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,210,63,0.6)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else if (n < 0.07) {
        ctx.fillStyle = 'rgba(30,22,22,0.4)';
        ctx.beginPath();
        ctx.ellipse(tx + 32, ty + 32, 22, 12, m * 6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(140,130,125,0.35)';
        ctx.beginPath();
        ctx.arc(tx + 26, ty + 28, 4, 0, TAU);
        ctx.arc(tx + 40, ty + 34, 3, 0, TAU);
        ctx.fill();
      }
      return;
    }
    if (biome === 'meadow') {
      if (n > 0.94) {
        ctx.fillStyle = 'rgba(46,140,60,0.28)';
        ctx.beginPath();
        ctx.ellipse(tx + 22, ty + 36, 20, 11, n * 6, 0, TAU);
        ctx.fill();
      } else if (n < 0.05) {
        const cols = ['#fff6d0', '#ffd23f', '#ff8fb1', '#c9a7ff'];
        for (let i = 0; i < 5; i++) {
          ctx.fillStyle = cols[(i + ((m * 10) | 0)) % 4];
          ctx.beginPath();
          ctx.arc(tx + 10 + ((m * 97 * (i + 1)) % 44), ty + 10 + ((m * 53 * (i + 2)) % 44), 3, 0, TAU);
          ctx.fill();
        }
      }
    } else if (biome === 'forest') {
      if (n > 0.8) {
        ctx.fillStyle = 'rgba(40,90,40,0.3)';
        ctx.beginPath();
        ctx.ellipse(tx + 32, ty + 32, 28, 16, m * 6, 0, TAU);
        ctx.fill();
      } else if (n < 0.08) {
        ctx.fillStyle = 'rgba(120,80,40,0.35)';
        ctx.beginPath();
        ctx.ellipse(tx + 30, ty + 30, 14, 9, m * 6, 0, TAU);
        ctx.fill();
      }
    } else if (biome === 'snow') {
      if (n > 0.86) {
        ctx.fillStyle = 'rgba(160,190,215,0.35)';
        ctx.beginPath();
        ctx.ellipse(tx + 34, ty + 38, 30, 12, 0, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.9)';
        ctx.beginPath();
        ctx.ellipse(tx + 30, ty + 33, 28, 11, 0, 0, TAU);
        ctx.fill();
      } else if (n < 0.06) {
        ctx.strokeStyle = 'rgba(150,180,205,0.5)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(tx + 12, ty + 20);
        ctx.lineTo(tx + 30, ty + 30);
        ctx.lineTo(tx + 50, ty + 26);
        ctx.stroke();
      }
    } else if (biome === 'desert') {
      if (n > 0.7) {
        ctx.strokeStyle = 'rgba(190,150,90,0.35)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(tx + 32, ty + 70, 44, -2.2, -0.9);
        ctx.stroke();
      } else if (n < 0.05) {
        ctx.fillStyle = 'rgba(150,110,70,0.45)';
        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.arc(tx + 14 + i * 15, ty + 22 + ((m * 40 * (i + 1)) % 22), 3, 0, TAU);
          ctx.fill();
        }
      }
    } else if (biome === 'swamp') {
      if (n > 0.88) {
        ctx.fillStyle = 'rgba(60,85,60,0.75)';
        ctx.beginPath();
        ctx.ellipse(tx + 32, ty + 32, 26, 15, m * 3, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(140,190,90,0.7)';
        ctx.beginPath();
        ctx.arc(tx + 24, ty + 30, 5, 0, TAU);
        ctx.arc(tx + 40, ty + 36, 4, 0, TAU);
        ctx.fill();
      } else if (n < 0.1) {
        ctx.strokeStyle = 'rgba(70,95,40,0.6)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        for (let i = 0; i < 4; i++) {
          ctx.moveTo(tx + 20 + i * 6, ty + 44);
          ctx.lineTo(tx + 18 + i * 7, ty + 26 - (i % 2) * 6);
        }
        ctx.stroke();
      }
    } else if (biome === 'autumn') {
      if (n > 0.8 || n < 0.08) {
        const cols = ['#d9662b', '#e8a33a', '#b8412c', '#f0c14a'];
        for (let i = 0; i < 6; i++) {
          ctx.fillStyle = cols[(i + ((m * 10) | 0)) % 4];
          ctx.beginPath();
          ctx.ellipse(tx + 8 + ((m * 89 * (i + 1)) % 48), ty + 8 + ((m * 61 * (i + 3)) % 48), 4, 2.5, i, 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  paintTerrain(ctx, world, view) {
    const tile = 48;
    const x0 = Math.floor(view.x / tile) * tile;
    const y0 = Math.floor(view.y / tile) * tile;
    const x1 = view.x + view.w;
    const y1 = view.y + view.h;

    ctx.fillStyle = '#17618a';
    ctx.fillRect(view.x, view.y, view.w, view.h);
    if (world.coast) {
      this.polyPath(ctx, world.coastShallow);
      ctx.fillStyle = '#2b8fb2';
      ctx.fill();
      this.polyPath(ctx, world.coast);
      ctx.fillStyle = '#e7d7a8';
      ctx.fill();
      if (world.biomeAt) {
        // Beaches pick up the biome tint: grey shingle up north, pale dunes down south.
        ctx.save();
        this.polyPath(ctx, world.coast);
        ctx.clip();
        const st = 64;
        for (let ty = Math.floor(view.y / st) * st; ty <= y1; ty += st) {
          for (let tx = Math.floor(view.x / st) * st; tx <= x1; tx += st) {
            if (world.isLand(tx + st / 2, ty + st / 2, 600)) continue;
            ctx.fillStyle = world.biomeAt(tx + st / 2, ty + st / 2).sand;
            ctx.fillRect(tx, ty, st + 1, st + 1);
          }
        }
        ctx.restore();
      }
      this.polyPath(ctx, world.coast);
      ctx.strokeStyle = 'rgba(255,255,255,0.42)';
      ctx.lineWidth = 7;
      ctx.stroke();
      this.polyPath(ctx, world.coastGrass);
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.save();
    if (world.coastGrass) {
      this.polyPath(ctx, world.coastGrass);
      ctx.clip();
    }
    for (let ty = y0; ty <= y1; ty += tile) {
      for (let tx = x0; tx <= x1; tx += tile) {
        const n = hash2(tx / tile, ty / tile);
        const shade = n * 0.5 + 0.5;
        const bio = world.biomeAt ? world.biomeAt(tx + tile / 2, ty + tile / 2) : BIOMES.meadow;
        const gp = bio.ground;
        ctx.fillStyle = shade > 0.56 ? gp[0] : shade > 0.53 ? gp[1] : gp[2];
        ctx.fillRect(tx, ty, tile + 1, tile + 1);
      }
    }
    if (world.biomeAt) {
      const dt = 64;
      for (let ty = Math.floor(view.y / dt) * dt - dt; ty <= y1; ty += dt) {
        for (let tx = Math.floor(view.x / dt) * dt - dt; tx <= x1; tx += dt) {
          const n = hash2(tx / dt, ty / dt);
          if (n > 0.12 && n < 0.7) continue;
          this.paintDecal(ctx, world.biomeIdAt(tx + dt / 2, ty + dt / 2), tx, ty, n, hash2(tx / dt + 31, ty / dt - 17));
        }
      }
    }

    for (const p of world.pois) {
      if (p.x + p.r < view.x || p.x - p.r > x1 || p.y + p.r < view.y || p.y - p.r > y1) continue;
      const g = ctx.createRadialGradient(p.x, p.y, p.r * 0.2, p.x, p.y, p.r);
      g.addColorStop(0, 'rgba(206,178,126,0.46)');
      g.addColorStop(0.7, 'rgba(206,178,126,0.24)');
      g.addColorStop(1, 'rgba(206,178,126,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, TAU);
      ctx.fill();
    }

    for (const l of world.lakes) {
      if (l.x + l.r < view.x || l.x - l.r > x1 || l.y + l.r < view.y || l.y - l.r > y1) continue;
      const kind = l.kind || 'water';
      ctx.fillStyle = kind === 'ice' ? '#d7e6ee' : kind === 'bog' ? '#7d7a52' : kind === 'oasis' ? '#f3e1b0' : '#e8d7a8';
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r + 18, 0, TAU);
      ctx.fill();
      ctx.fillStyle = kind === 'ice' ? '#b9def0' : kind === 'bog' ? '#4f6b4a' : kind === 'oasis' ? '#3fc4d8' : '#4cc2dc';
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, TAU);
      ctx.fill();
      if (kind === 'ice') {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 3;
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + 0.3;
          ctx.beginPath();
          ctx.moveTo(l.x + Math.cos(a) * l.r * 0.15, l.y + Math.sin(a) * l.r * 0.15);
          ctx.lineTo(l.x + Math.cos(a + 0.2) * l.r * 0.55, l.y + Math.sin(a + 0.2) * l.r * 0.55);
          ctx.lineTo(l.x + Math.cos(a - 0.1) * l.r * 0.9, l.y + Math.sin(a - 0.1) * l.r * 0.9);
          ctx.stroke();
        }
        continue;
      }
      if (kind === 'bog') {
        ctx.fillStyle = 'rgba(130,180,80,0.8)';
        for (let i = 0; i < 14; i++) {
          const a = i * 2.39996, rr = l.r * Math.sqrt((i + 0.5) / 14) * 0.85;
          ctx.beginPath();
          ctx.arc(l.x + Math.cos(a) * rr, l.y + Math.sin(a) * rr, 9 + (i % 3) * 3, 0.4, TAU - 0.2);
          ctx.lineTo(l.x + Math.cos(a) * rr, l.y + Math.sin(a) * rr);
          ctx.fill();
        }
        continue;
      }
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.beginPath();
      ctx.arc(l.x - l.r * 0.2, l.y - l.r * 0.24, l.r * 0.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.3)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.4;
        const r = l.r * (0.4 + (i % 4) * 0.16);
        ctx.beginPath();
        ctx.arc(l.x + Math.cos(a) * r, l.y + Math.sin(a) * r, 16, a, a + 1.3);
        ctx.stroke();
      }
    }

    if (world.fortress) {
      const f = world.fortress;
      if (f.x + f.half > view.x && f.x - f.half < x1 && f.y + f.half > view.y && f.y - f.half < y1) {
        ctx.fillStyle = '#5a4a44';
        ctx.fillRect(f.x - f.half, f.y - f.half, f.half * 2, f.half * 2);
        ctx.strokeStyle = 'rgba(30,22,22,0.35)';
        ctx.lineWidth = 2;
        for (let gx = f.x - f.half; gx < f.x + f.half; gx += 80) {
          if (gx < view.x - 80 || gx > x1 + 80) continue;
          ctx.beginPath(); ctx.moveTo(gx, f.y - f.half); ctx.lineTo(gx, f.y + f.half); ctx.stroke();
        }
        for (let gy = f.y - f.half; gy < f.y + f.half; gy += 80) {
          if (gy < view.y - 80 || gy > y1 + 80) continue;
          ctx.beginPath(); ctx.moveTo(f.x - f.half, gy); ctx.lineTo(f.x + f.half, gy); ctx.stroke();
        }
        // A molten channel runs around the keep.
        ctx.strokeStyle = 'rgba(255,106,26,0.85)';
        ctx.lineWidth = 10;
        ctx.strokeRect(f.x - 330, f.y - 300, 660, 520);
      }
    }
    for (const l of world.lavaPools || []) {
      if (l.x + l.r + 30 < view.x || l.x - l.r - 30 > x1 || l.y + l.r + 30 < view.y || l.y - l.r - 30 > y1) continue;
      ctx.fillStyle = '#2a2020';
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r + 24, 0, TAU);
      ctx.fill();
      const lg = ctx.createRadialGradient(l.x, l.y, l.r * 0.1, l.x, l.y, l.r);
      lg.addColorStop(0, '#ffd23f');
      lg.addColorStop(0.45, '#ff8a1a');
      lg.addColorStop(1, '#d9361a');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(60,30,20,0.45)';
      for (let i = 0; i < 9; i++) {
        const a = i * 2.39996, rr = l.r * Math.sqrt((i + 0.5) / 9) * 0.8;
        ctx.beginPath();
        ctx.ellipse(l.x + Math.cos(a) * rr, l.y + Math.sin(a) * rr, 16 + (i % 3) * 6, 9, a, 0, TAU);
        ctx.fill();
      }
    }

    for (const r of world.roads) {
      if (r.x + r.w < view.x || r.x > x1 || r.y + r.h < view.y || r.y > y1) continue;
      ctx.fillStyle = '#b99b6d';
      ctx.fillRect(r.x, r.y, r.w, r.h);
      ctx.fillStyle = '#e3cfa4';
      ctx.fillRect(r.x + 7, r.y + 7, r.w - 14, r.h - 14);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 4;
      ctx.setLineDash([26, 24]);
      ctx.beginPath();
      if (r.w > r.h) {
        ctx.moveTo(Math.max(r.x + 10, view.x - 40), r.y + r.h / 2);
        ctx.lineTo(Math.min(r.x + r.w - 10, x1 + 40), r.y + r.h / 2);
      } else {
        ctx.moveTo(r.x + r.w / 2, Math.max(r.y + 10, view.y - 40));
        ctx.lineTo(r.x + r.w / 2, Math.min(r.y + r.h - 10, y1 + 40));
      }
      ctx.stroke();
      ctx.setLineDash([]);
    }

    for (const b of world.buildings) {
      if (b.x + b.w < view.x || b.x > x1 || b.y + b.h < view.y || b.y > y1) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.12)';
      ctx.fillRect(b.x + 6, b.y + 8, b.w, b.h);
      ctx.fillStyle = b.floorColor;
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeStyle = 'rgba(120,90,50,0.25)';
      ctx.lineWidth = 2;
      for (let px = b.x + 24; px < b.x + b.w - 4; px += 28) {
        ctx.beginPath();
        ctx.moveTo(px, b.y + 5);
        ctx.lineTo(px, b.y + b.h - 5);
        ctx.stroke();
      }
    }

    for (const b of world.bushes) {
      if (b.x + b.r < view.x || b.x - b.r > x1 || b.y + b.r < view.y || b.y - b.r > y1) continue;
      const bc = (BIOMES[b.biome] || BIOMES.meadow).bush;
      ctx.fillStyle = bc[0];
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = bc[1];
      ctx.beginPath();
      ctx.arc(b.x - b.r * 0.25, b.y - b.r * 0.3, b.r * 0.6, 0, TAU);
      ctx.fill();
    }
    for (const r of world.rocks) {
      if (r.x + r.r < view.x || r.x - r.r > x1 || r.y + r.r < view.y || r.y - r.r > y1) continue;
      const rc = (BIOMES[r.biome] || BIOMES.meadow).rock;
      ctx.fillStyle = rc[0];
      ctx.beginPath();
      ctx.ellipse(r.x, r.y, r.r, r.r * 0.82, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = rc[1];
      ctx.beginPath();
      ctx.ellipse(r.x - r.r * 0.2, r.y - r.r * 0.25, r.r * 0.55, r.r * 0.4, 0, 0, TAU);
      ctx.fill();
    }

    ctx.restore();

    ctx.textAlign = 'center';
    ctx.font = '700 34px "Baloo 2", system-ui, sans-serif';
    for (const p of world.pois) {
      if (p.x < view.x - 200 || p.x > x1 + 200 || p.y < view.y - 200 || p.y > y1 + 200) continue;
      ctx.fillStyle = 'rgba(40,30,60,0.14)';
      ctx.fillText(p.name.toUpperCase(), p.x, p.y - p.r * 0.55);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.fillText(p.name.toUpperCase(), p.x, p.y - p.r * 0.55 - 3);
    }
  }

  draw(game, mouse) {
    const ctx = this.ctx;
    const { w, h, dpr, zoom } = this;
    this.t += 0.016;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#17618a';
    ctx.fillRect(0, 0, w, h);

    const cam = game.cam;
    const sx = cam.x + rand(cam.shake, -cam.shake) * 0.35;
    const sy = cam.y + rand(cam.shake, -cam.shake) * 0.35;
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-sx, -sy);

    const vw = w / zoom, vh = h / zoom;
    const view = { x: sx - vw / 2, y: sy - vh / 2, w: vw, h: vh };

    this.drawTerrain(ctx, game.world, view);
    this.drawPings(ctx, game, view);

    this.drawItems(ctx, game, view);
    this.drawSolids(ctx, game, view);
    this.drawBuilds(ctx, game, view);
    this.drawCars(ctx, game, view);
    this.drawActors(ctx, game, view);
    if (game.player && game.player.buildMode && mouse) {
      this.drawBuildGhost(ctx, game, sx + (mouse.x - w / 2) / zoom, sy + (mouse.y - h / 2) / zoom);
    }
    this.drawBullets(ctx, game);
    this.drawParticles(ctx, game);
    this.drawDamage(ctx, game);

    ctx.restore();
    this.drawStorm(ctx, game, sx, sy, zoom);
    this.drawMinimap(game);
  }

  // Wooden panels placed by players and bots, at any angle.
  drawBuilds(ctx, game, view) {
    const list = game.world.builds;
    if (!list || !list.length) return;
    for (const b of list) {
      if (b.x2 < view.x - 40 || b.x1 > view.x + view.w + 40 || b.y2 < view.y - 40 || b.y1 > view.y + view.h + 40) continue;
      const L = b.hl * 2, T = b.ht * 2;
      const k = clamp(b.hp / b.maxHp, 0, 1);
      const flash = b.hitAt !== undefined && game.time - b.hitAt < 0.08;
      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.rotate(b.angle);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(-b.hl + 3, -b.ht + 5, L, T);
      ctx.fillStyle = flash ? '#f3dfb6' : k > 0.6 ? '#c89b62' : k > 0.3 ? '#b08250' : '#94683c';
      ctx.fillRect(-b.hl, -b.ht, L, T);
      // Plank seams and a lighter top edge.
      ctx.fillStyle = 'rgba(80,50,25,0.45)';
      for (let x = -b.hl + L / 4; x < b.hl - 2; x += L / 4) ctx.fillRect(x - 1, -b.ht, 2, T);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      ctx.fillRect(-b.hl, -b.ht, L, 3);
      if (k < 0.6) {
        ctx.strokeStyle = 'rgba(60,35,18,0.7)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(-b.hl * 0.4, -b.ht); ctx.lineTo(-b.hl * 0.2, 0); ctx.lineTo(-b.hl * 0.35, b.ht);
        if (k < 0.3) { ctx.moveTo(b.hl * 0.3, -b.ht); ctx.lineTo(b.hl * 0.5, b.ht); }
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawBuildGhost(ctx, game, wx, wy) {
    const p = game.player;
    const pv = game.buildPreview(p, wx, wy);
    ctx.save();
    ctx.translate(pv.x, pv.y);
    ctx.rotate(pv.angle);
    ctx.globalAlpha = 0.55 + Math.sin(game.time * 6) * 0.08;
    ctx.fillStyle = pv.ok ? 'rgba(76,201,240,0.45)' : 'rgba(255,77,109,0.42)';
    ctx.strokeStyle = pv.ok ? '#4cc9f0' : '#ff4d6d';
    ctx.lineWidth = 3;
    ctx.fillRect(-pv.len / 2, -pv.thick / 2, pv.len, pv.thick);
    ctx.strokeRect(-pv.len / 2, -pv.thick / 2, pv.len, pv.thick);
    ctx.restore();
  }

  drawPings(ctx, game, view) {
    for (const pg of game.pings) {
      if (pg.x < view.x - 120 || pg.x > view.x + view.w + 120) continue;
      if (pg.y < view.y - 120 || pg.y > view.y + view.h + 120) continue;
      const col = pg.kind === 'danger' ? '#ff4d6d' : '#ffd23f';
      const k = pg.t / pg.life;
      ctx.save();
      ctx.globalAlpha = 1 - k * 0.45;
      const ring = 26 + Math.sin(pg.t * 4) * 4 + k * 16;
      ctx.strokeStyle = col;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(pg.x, pg.y, ring, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 0.35 * (1 - k);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pg.x, pg.y, ring, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1 - k * 0.45;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(pg.x, pg.y - 16);
      ctx.lineTo(pg.x + 12, pg.y + 8);
      ctx.lineTo(pg.x, pg.y + 3);
      ctx.lineTo(pg.x - 12, pg.y + 8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  drawItems(ctx, game, view) {
    const t = this.t;
    for (const it of game.items) {
      if (it.x < view.x - 60 || it.x > view.x + view.w + 60 || it.y < view.y - 60 || it.y > view.y + view.h + 60) continue;
      const bob = Math.sin(t * 2.4 + (it.bob || 0)) * 2;
      ctx.save();
      ctx.translate(it.x, it.y + bob);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.beginPath();
      ctx.ellipse(0, 12 - bob, 16, 6, 0, 0, TAU);
      ctx.fill();
      if (it.kind === 'weapon') {
        const r = RARITIES[it.weap.rarity];
        ctx.fillStyle = r.glow;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, TAU);
        ctx.fill();
        ctx.fillStyle = r.color;
        ctx.globalAlpha = 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.save();
        ctx.rotate(-0.35);
        ctx.translate(-13, 0);
        ctx.scale(0.62, 0.62);
        drawGun(ctx, it.weap, 1, 0);
        ctx.restore();
      } else if (it.kind === 'ammo') {
        ctx.fillStyle = '#6b5335';
        this.roundRect(ctx, -11, -9, 22, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#e3c27a';
        ctx.fillRect(-8, -4, 16, 3);
        ctx.fillStyle = '#ffd23f';
        ctx.beginPath();
        ctx.arc(0, 5, 3, 0, TAU);
        ctx.fill();
      } else if (it.kind === 'consumable') {
        if (it.type === 'bandage') {
          ctx.fillStyle = '#f2e6cf';
          this.roundRect(ctx, -11, -8, 22, 16, 4);
          ctx.fill();
          ctx.fillStyle = '#d8c39a';
          ctx.fillRect(-7, -1, 14, 2);
          ctx.fillRect(-2, -5, 3, 10);
        } else {
          // Shield potions: small is blue, big is deep violet.
          const big = it.type === 'big';
          ctx.fillStyle = big ? '#6a3fd0' : '#3d8bf0';
          this.roundRect(ctx, -8, -10, 16, 20, 5);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.85)';
          this.roundRect(ctx, -5, -7, 5, 12, 2);
          ctx.fill();
          ctx.fillStyle = big ? '#c9a8ff' : '#9fd0ff';
          this.roundRect(ctx, -4, -13, 8, 5, 2);
          ctx.fill();
        }
        if ((it.amount || 1) > 1) {
          ctx.fillStyle = 'rgba(20,14,34,0.7)';
          this.roundRect(ctx, 5, 4, 15, 12, 4);
          ctx.fill();
          ctx.fillStyle = '#fff8e8';
          ctx.font = '800 9px "Nunito", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(it.amount), 12, 13);
        }
      } else if (it.kind === 'heal') {
        ctx.fillStyle = '#f7f3e8';
        this.roundRect(ctx, -12, -9, 24, 18, 4);
        ctx.fill();
        ctx.fillStyle = '#ff4d6d';
        ctx.fillRect(-3, -6, 6, 12);
        ctx.fillRect(-7, -2, 14, 5);
        if ((it.amount || 1) > 1) {
          ctx.fillStyle = 'rgba(20,14,34,0.7)';
          this.roundRect(ctx, 6, 4, 14, 12, 4);
          ctx.fill();
          ctx.fillStyle = '#fff8e8';
          ctx.font = '800 9px "Nunito", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(String(it.amount), 13, 13);
        }
      }
      ctx.restore();
    }

    // Lava pools shimmer on top of the cached ground.
    for (const l of game.world.lavaPools || []) {
      if (l.x + l.r < view.x || l.x - l.r > view.x + view.w || l.y + l.r < view.y || l.y - l.r > view.y + view.h) continue;
      ctx.fillStyle = `rgba(255,210,63,${0.12 + Math.sin(this.t * 2.2 + l.x) * 0.08})`;
      ctx.beginPath();
      ctx.arc(l.x, l.y, l.r * 0.75, 0, TAU);
      ctx.fill();
    }

    for (const c of game.chests) {
      if (c.supply) { this.drawSupply(ctx, c, view); continue; }
      if (c.x < view.x - 60 || c.x > view.x + view.w + 60 || c.y < view.y - 60 || c.y > view.y + view.h + 60) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(0, 13, 20, 7, 0, 0, TAU);
      ctx.fill();
      if (c.opened) {
        ctx.globalAlpha = 0.55;
        ctx.fillStyle = '#8a6a3a';
        this.roundRect(ctx, -16, -8, 32, 22, 4);
        ctx.fill();
        ctx.fillStyle = '#6d5129';
        this.roundRect(ctx, -18, -18, 36, 10, 4);
        ctx.fill();
        ctx.globalAlpha = 1;
      } else {
        const glow = 0.35 + Math.sin(this.t * 3) * 0.1;
        ctx.fillStyle = `rgba(255,210,63,${glow})`;
        ctx.beginPath();
        ctx.arc(0, 0, 28, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#c98a2e';
        this.roundRect(ctx, -17, -13, 34, 26, 5);
        ctx.fill();
        ctx.fillStyle = '#f0b64f';
        this.roundRect(ctx, -17, -13, 34, 11, 5);
        ctx.fill();
        ctx.fillStyle = '#ffe6a0';
        ctx.fillRect(-17, -8, 34, 3);
        ctx.fillStyle = '#7a5320';
        ctx.fillRect(-4, -4, 8, 10);
        ctx.fillStyle = '#ffe6a0';
        ctx.beginPath();
        ctx.arc(0, 1, 2.4, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Supply drop: a crate under a parachute, with a beacon once it lands.
  drawSupply(ctx, c, view) {
    const alt = c.alt || 0;
    const lift = alt * 0.55;
    if (c.x < view.x - 120 || c.x > view.x + view.w + 120 || c.y - lift < view.y - 200 || c.y > view.y + view.h + 120) return;
    ctx.save();
    ctx.translate(c.x, c.y);
    if (!c.opened) {
      // Beacon column.
      const g = ctx.createLinearGradient(0, -360, 0, 0);
      g.addColorStop(0, 'rgba(255,184,48,0)');
      g.addColorStop(1, `rgba(255,184,48,${0.35 + Math.sin(this.t * 4) * 0.12})`);
      ctx.fillStyle = g;
      ctx.fillRect(-9, -360, 18, 360);
    }
    const sh = clamp(1 - alt / 700, 0.3, 1);
    ctx.fillStyle = `rgba(0,0,0,${0.25 * sh})`;
    ctx.beginPath();
    ctx.ellipse(0, 14, 26 * sh + 6, 9 * sh + 3, 0, 0, TAU);
    ctx.fill();
    if (alt > 0) {
      ctx.strokeStyle = 'rgba(255,184,48,0.8)';
      ctx.lineWidth = 3;
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 46, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.translate(0, -lift);
    if (alt > 0) {
      ctx.rotate(Math.sin(this.t * 1.6 + c.x) * 0.08);
      ctx.strokeStyle = 'rgba(60,40,30,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-18, -10); ctx.lineTo(-40, -62);
      ctx.moveTo(18, -10); ctx.lineTo(40, -62);
      ctx.moveTo(0, -12); ctx.lineTo(0, -70);
      ctx.stroke();
      ctx.fillStyle = '#ff6a2a';
      ctx.beginPath();
      ctx.ellipse(0, -66, 50, 24, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.ellipse(0, -66, 50, 24, 0, Math.PI * 1.33, Math.PI * 1.66);
      ctx.lineTo(0, -66);
      ctx.fill();
    }
    ctx.globalAlpha = c.opened ? 0.5 : 1;
    ctx.fillStyle = '#3a6ea8';
    this.roundRect(ctx, -22, -16, 44, 32, 5);
    ctx.fill();
    ctx.fillStyle = '#ffb830';
    ctx.fillRect(-22, -4, 44, 8);
    ctx.fillRect(-4, -16, 8, 32);
    ctx.strokeStyle = 'rgba(20,14,34,0.5)';
    ctx.lineWidth = 2;
    this.roundRect(ctx, -22, -16, 44, 32, 5);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  drawSolids(ctx, game, view) {
    const world = game.world;
    const playerB = game.player.state === 'ground' || game.player.state === 'dead' ? world.buildingAt(game.player.x, game.player.y) : null;

    // Crates.
    for (const c of world.crates) {
      if (c.x < view.x - 80 || c.x > view.x + view.w + 80 || c.y < view.y - 80 || c.y > view.y + view.h + 80) continue;
      ctx.save();
      ctx.translate(c.x, c.y);
      if (c.rot) ctx.rotate(Math.PI / 2);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(-c.w / 2 + 4, -c.h / 2 + 6, c.w, c.h);
      ctx.fillStyle = c.color || '#b07a3f';
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(-c.w / 2, -c.h / 2, c.w, 4);
      ctx.strokeStyle = 'rgba(90,58,24,0.55)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-c.w / 2, -c.h / 2, c.w, c.h);
      ctx.beginPath();
      ctx.moveTo(-c.w / 2, -c.h / 2);
      ctx.lineTo(c.w / 2, c.h / 2);
      ctx.stroke();
      ctx.restore();
    }

    // Building roofs first (under trees but over floors).
    for (const b of world.buildings) {
      if (b.x > view.x + view.w + 200 || b.x + b.w < view.x - 200 || b.y > view.y + view.h + 200 || b.y + b.h < view.y - 200) continue;
      const hide = b === playerB;
      b._roofA = lerp(b._roofA ?? 1, hide ? 0 : 1, 0.18);
      if (b._roofA > 0.02) {
        ctx.save();
        ctx.globalAlpha = b._roofA;
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        this.roundRect(ctx, b.x + 8, b.y + 10, b.w, b.h, 8);
        ctx.fill();
        ctx.fillStyle = b.roofColor;
        this.roundRect(ctx, b.x - 6, b.y - 6, b.w + 12, b.h + 12, 8);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.16)';
        this.roundRect(ctx, b.x - 2, b.y - 2, b.w + 4, (b.h + 4) * 0.45, 6);
        ctx.fill();
        ctx.strokeStyle = 'rgba(0,0,0,0.16)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(b.x - 4, b.y + b.h / 2);
        ctx.lineTo(b.x + b.w + 4, b.y + b.h / 2);
        ctx.stroke();
        if (b.biome === 'snow') {
          ctx.fillStyle = 'rgba(250,253,255,0.88)';
          this.roundRect(ctx, b.x - 2, b.y - 2, b.w + 4, (b.h + 4) * 0.46, 6);
          ctx.fill();
          this.roundRect(ctx, b.x + b.w * 0.1, b.y + b.h * 0.56, b.w * 0.8, b.h * 0.3, 6);
          ctx.fill();
        }
        // Chimney.
        ctx.fillStyle = '#8d5a3c';
        ctx.fillRect(b.x + b.w * 0.68, b.y + b.h * 0.2, 14, 14);
        ctx.restore();
      }
    }

    // Walls (drawn after roofs so interiors read when roof is hidden).
    for (const w of world.walls) {
      if (w.x > view.x + view.w + 120 || w.x + w.w < view.x - 120 || w.y > view.y + view.h + 120 || w.y + w.h < view.y - 120) continue;
      const b = w.b;
      if (b && (b._roofA ?? 1) > 0.55) continue;
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(w.x + 3, w.y + 5, w.w, w.h);
      ctx.fillStyle = w.b ? w.b.wallColor : (w.color || '#c89b62');
      ctx.fillRect(w.x, w.y, w.w, w.h);
      if (w.stone) {
        ctx.fillStyle = 'rgba(255,106,26,0.35)';
        if (w.w > w.h) { for (let i = 8; i < w.w - 8; i += 46) ctx.fillRect(w.x + i, w.y + w.h / 2 - 2, 20, 4); }
        else { for (let i = 8; i < w.h - 8; i += 46) ctx.fillRect(w.x + w.w / 2 - 2, w.y + i, 4, 20); }
      }
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      if (w.w > w.h) ctx.fillRect(w.x, w.y, w.w, 3);
      else ctx.fillRect(w.x, w.y, 3, w.h);
    }
  }

  drawCars(ctx, game, view) {
    for (const car of game.cars) {
      if (car.x < view.x - 180 || car.x > view.x + view.w + 180) continue;
      if (car.y < view.y - 180 || car.y > view.y + view.h + 180) continue;
      const { w, h } = car.def;
      ctx.save();
      ctx.translate(car.x, car.y);

      // Shadow stays on the ground while the body tilts.
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath();
      ctx.ellipse(4, 8, w * 0.58, h * 0.52, car.angle + Math.PI / 2, 0, TAU);
      ctx.fill();

      // The body art has its nose at local -y, while car.angle points along +x.
      ctx.rotate(car.angle + Math.PI / 2);
      const body = car.dead ? '#3b3630' : car.color;
      const dark = car.dead ? '#241f1c' : 'rgba(0,0,0,0.35)';

      // Wheels.
      ctx.fillStyle = '#221d1a';
      const wheelY = h * 0.29;
      for (const [wx, wy] of [[-w * 0.52, -wheelY], [w * 0.52, -wheelY], [-w * 0.52, wheelY], [w * 0.52, wheelY]]) {
        this.roundRect(ctx, wx - 7, wy - 13, 14, 26, 5);
        ctx.fill();
      }

      // Body.
      ctx.fillStyle = body;
      this.roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(16, w * 0.34));
      ctx.fill();
      if (car.hitFlash > 0) {
        ctx.globalAlpha = car.hitFlash * 4;
        ctx.fillStyle = '#fff6d0';
        this.roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(16, w * 0.34));
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = 'rgba(24,18,34,0.45)';
      ctx.lineWidth = 2.5;
      this.roundRect(ctx, -w / 2, -h / 2, w, h, Math.min(16, w * 0.34));
      ctx.stroke();

      if (!car.dead) {
        // Cabin, hood and tail.
        ctx.fillStyle = 'rgba(255,255,255,0.2)';
        this.roundRect(ctx, -w / 2 + 4, -h * 0.22, w - 8, h * 0.42, 7);
        ctx.fill();
        ctx.fillStyle = 'rgba(30,44,62,0.85)';
        this.roundRect(ctx, -w / 2 + 6, -h * 0.18, w - 12, h * 0.16, 5);
        ctx.fill();
        this.roundRect(ctx, -w / 2 + 6, h * 0.05, w - 12, h * 0.12, 5);
        ctx.fill();
        // Headlights and tail lights.
        ctx.fillStyle = '#ffe9a8';
        ctx.fillRect(-w * 0.36, -h / 2 + 2, w * 0.22, 4);
        ctx.fillRect(w * 0.14, -h / 2 + 2, w * 0.22, 4);
        ctx.fillStyle = '#ff5d5d';
        ctx.fillRect(-w * 0.36, h / 2 - 6, w * 0.22, 4);
        ctx.fillRect(w * 0.14, h / 2 - 6, w * 0.22, 4);
        // Roof stripe.
        ctx.fillStyle = dark;
        ctx.fillRect(-2.5, -h * 0.46, 5, h * 0.2);
      } else {
        ctx.strokeStyle = 'rgba(255,120,40,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-w * 0.3, -h * 0.2);
        ctx.lineTo(w * 0.2, h * 0.18);
        ctx.moveTo(w * 0.28, -h * 0.26);
        ctx.lineTo(-w * 0.22, h * 0.3);
        ctx.stroke();
      }
      ctx.restore();

      // Occupant heads.
      for (let i = 0; i < car.seats.length; i++) {
        const a = car.seats[i];
        if (!a || !a.alive) continue;
        const p = car.seatPos(i);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.arc(1, 2, 6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = a.skin ? a.skin.skin : '#f7c79a';
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, TAU);
        ctx.fill();
        ctx.fillStyle = a === game.player ? '#ffffff' : TEAM_COLORS[a.team % TEAM_COLORS.length];
        ctx.beginPath();
        ctx.arc(0, 0, 6, 0, TAU);
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 2;
        ctx.stroke();
        if (a.hitFlash > 0) {
          ctx.fillStyle = 'rgba(255,80,80,0.6)';
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, TAU);
          ctx.fill();
        }
        ctx.restore();
      }

      // Damage bar once the body has taken hits.
      if (car.hp < car.maxHp && !car.dead) {
        const wBar = Math.max(40, car.def.w);
        ctx.fillStyle = 'rgba(20,14,32,0.6)';
        ctx.fillRect(car.x - wBar / 2, car.y - car.def.h / 2 - 26, wBar, 6);
        ctx.fillStyle = car.hp < car.maxHp * 0.3 ? '#ff4d6d' : '#ffd23f';
        ctx.fillRect(car.x - wBar / 2, car.y - car.def.h / 2 - 26, wBar * (car.hp / car.maxHp), 6);
      }
    }
  }

  drawActors(ctx, game, view) {
    const list = [];
    if (game.player.state === 'bus' && game.bus.t < game.bus.dur) {
      this.drawBus(ctx, game);
      const p = game.player;
      const ox = p.x, oy = p.y, ostate = p.state, oaim = p.aim;
      p.x = game.bus.x;
      p.y = game.bus.y - 12;
      p.state = 'busRide';
      p.aim = game.bus.angle + Math.PI;
      this.drawActor(ctx, p, game);
      p.x = ox; p.y = oy; p.state = ostate; p.aim = oaim;
    }
    for (const a of game.actors) {
      if (!a.alive) continue;
      if (a.state === 'bus' || a.car) continue;
      if (a.x < view.x - 120 || a.x > view.x + view.w + 120 || a.y < view.y - 120 || a.y > view.y + view.h + 120) continue;
      list.push(a);
    }
    for (const n of game.questNpcs || []) {
      if (n.x < view.x - 120 || n.x > view.x + view.w + 120 || n.y < view.y - 120 || n.y > view.y + view.h + 120) continue;
      list.push(n);
    }
    for (const t of game.world.trees) {
      if (t.dead) continue;
      if (t.x < view.x - 90 || t.x > view.x + view.w + 90 || t.y < view.y - 90 || t.y > view.y + view.h + 90) continue;
      list.push(t);
    }
    list.sort((a, b) => a.y - b.y);
    for (const item of list) {
      if (item.skin) this.drawActor(ctx, item, game);
      else this.drawTree(ctx, item);
    }
  }

  drawBus(ctx, game) {
    const b = game.bus;
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    ctx.scale(1.55, 1.55);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    this.roundRect(ctx, -62, -22, 130, 54, 14);
    ctx.fill();
    // wheels
    ctx.fillStyle = '#2a2233';
    this.roundRect(ctx, -44, -30, 22, 12, 5);
    ctx.fill();
    this.roundRect(ctx, 18, -30, 22, 12, 5);
    ctx.fill();
    this.roundRect(ctx, -44, 18, 22, 12, 5);
    ctx.fill();
    this.roundRect(ctx, 18, 18, 22, 12, 5);
    ctx.fill();
    // body
    ctx.fillStyle = '#ffd23f';
    this.roundRect(ctx, -64, -26, 128, 52, 12);
    ctx.fill();
    ctx.fillStyle = '#ffb02e';
    this.roundRect(ctx, -64, 8, 128, 18, 10);
    ctx.fill();
    // windows
    ctx.fillStyle = '#bfe9ff';
    for (let i = 0; i < 5; i++) {
      this.roundRect(ctx, -46 + i * 20, -21, 15, 10, 3);
      ctx.fill();
      this.roundRect(ctx, -46 + i * 20, 5, 15, 9, 3);
      ctx.fill();
    }
    // front windscreen
    ctx.fillStyle = '#d8f2ff';
    this.roundRect(ctx, 44, -14, 16, 28, 5);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)';
    this.roundRect(ctx, -60, -24, 116, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#ff7a3d';
    ctx.beginPath();
    ctx.arc(-58, -20, 3.5, 0, TAU);
    ctx.arc(-58, 20, 3.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawTree(ctx, t) {
    const kind = t.kind || 'oak';
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(5, 12, t.r * 0.9, t.r * 0.45, 0, 0, TAU);
    ctx.fill();
    if (kind === 'pine' || kind === 'snowpine') {
      ctx.fillStyle = '#6b4a2b';
      ctx.fillRect(-3, 4, 6, 12);
      const tiers = [[1.15, '#2f6b35'], [0.85, '#3c8040'], [0.55, '#4d9a4c']];
      for (let i = 0; i < tiers.length; i++) {
        const [k, col] = tiers[i];
        const R = t.r * k, yy = -4 - i * t.r * 0.32;
        ctx.fillStyle = kind === 'snowpine' && i === 2 ? '#f4f9fc' : col;
        ctx.beginPath();
        for (let j = 0; j < 16; j++) {
          const a = (j / 16) * TAU + t.tone;
          const rr = j % 2 ? R * 0.68 : R;
          ctx.lineTo(Math.cos(a) * rr, yy + Math.sin(a) * rr * 0.92);
        }
        ctx.closePath();
        ctx.fill();
        if (kind === 'snowpine' && i < 2) {
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          for (let j = 0; j < 8; j++) {
            const a = (j / 8) * TAU + t.tone;
            ctx.beginPath();
            ctx.arc(Math.cos(a) * R * 0.78, yy + Math.sin(a) * R * 0.72 - 2, R * 0.13, 0, TAU);
            ctx.fill();
          }
        }
      }
    } else if (kind === 'cactus') {
      const R = t.r;
      ctx.fillStyle = '#3f8a45';
      this.roundRect(ctx, -R * 1.25, -R * 0.55, R * 0.7, R * 0.42, R * 0.2);
      ctx.fill();
      this.roundRect(ctx, R * 0.55, -R * 0.85, R * 0.7, R * 0.42, R * 0.2);
      ctx.fill();
      this.roundRect(ctx, -R * 1.25, -R * 1.2, R * 0.42, R * 0.9, R * 0.2);
      ctx.fill();
      this.roundRect(ctx, R * 0.85, -R * 1.5, R * 0.42, R * 0.9, R * 0.2);
      ctx.fill();
      ctx.fillStyle = '#4fa452';
      this.roundRect(ctx, -R * 0.45, -R * 1.7, R * 0.9, R * 2.3, R * 0.45);
      ctx.fill();
      ctx.strokeStyle = 'rgba(30,80,40,0.55)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-R * 0.15, -R * 1.5); ctx.lineTo(-R * 0.15, R * 0.4);
      ctx.moveTo(R * 0.15, -R * 1.5); ctx.lineTo(R * 0.15, R * 0.4);
      ctx.stroke();
      if (t.tone > 0.6) {
        ctx.fillStyle = '#ff7aa8';
        ctx.beginPath();
        ctx.arc(0, -R * 1.65, R * 0.22, 0, TAU);
        ctx.fill();
      }
    } else if (kind === 'charred') {
      ctx.strokeStyle = '#1e1818';
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(0, 6); ctx.lineTo(0, -t.r * 0.9);
      ctx.moveTo(0, -t.r * 0.3); ctx.lineTo(t.r * 0.55, -t.r * 0.8);
      ctx.moveTo(0, -t.r * 0.5); ctx.lineTo(-t.r * 0.5, -t.r * 1.0);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,106,26,0.7)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, 2); ctx.lineTo(0, -t.r * 0.5);
      ctx.stroke();
      ctx.fillStyle = 'rgba(60,50,48,0.5)';
      ctx.beginPath();
      ctx.arc(t.r * 0.2, -t.r * 1.05, t.r * 0.32, 0, TAU);
      ctx.fill();
    } else if (kind === 'deadtree') {
      ctx.strokeStyle = '#6d5440';
      ctx.lineCap = 'round';
      ctx.lineWidth = 7;
      ctx.beginPath();
      ctx.moveTo(0, 12); ctx.lineTo(0, -t.r * 0.8);
      ctx.stroke();
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i - 2) * 0.55 + t.tone * 0.3;
        const y0 = -t.r * (0.1 + (i % 3) * 0.25);
        ctx.moveTo(0, y0);
        ctx.lineTo(Math.cos(a) * t.r * 1.05, y0 + Math.sin(a) * t.r * 0.8);
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
    } else if (kind === 'palm') {
      ctx.strokeStyle = '#9a6b3f';
      ctx.lineWidth = 7;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 14);
      ctx.quadraticCurveTo(t.r * 0.3, 0, t.r * 0.15, -t.r * 0.6);
      ctx.stroke();
      ctx.lineCap = 'butt';
      const cx = t.r * 0.15, cy = -t.r * 0.6;
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * TAU + t.tone * 2;
        ctx.fillStyle = i % 2 ? '#3f9a4a' : '#57b55a';
        ctx.beginPath();
        ctx.ellipse(cx + Math.cos(a) * t.r * 0.62, cy + Math.sin(a) * t.r * 0.5, t.r * 0.62, t.r * 0.2, a, 0, TAU);
        ctx.fill();
      }
      ctx.fillStyle = '#7a5230';
      ctx.beginPath();
      ctx.arc(cx, cy, 5, 0, TAU);
      ctx.fill();
    } else if (kind === 'willow') {
      ctx.fillStyle = '#5d4630';
      ctx.fillRect(-4, -2, 8, 18);
      ctx.fillStyle = '#4f6a2f';
      ctx.beginPath();
      ctx.arc(0, -6, t.r * 1.1, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(150,180,90,0.7)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + t.tone;
        ctx.moveTo(Math.cos(a) * t.r * 0.3, -6 + Math.sin(a) * t.r * 0.3);
        ctx.quadraticCurveTo(Math.cos(a) * t.r * 0.9, -6 + Math.sin(a) * t.r * 0.6, Math.cos(a) * t.r * 1.05, -6 + Math.sin(a) * t.r * 1.05 + 6);
      }
      ctx.stroke();
      ctx.fillStyle = 'rgba(200,220,140,0.18)';
      ctx.beginPath();
      ctx.arc(-t.r * 0.3, -t.r * 0.45, t.r * 0.45, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(-4, -2, 8, 18);
      let c0 = '#5fbb45', c1 = '#2f7a2c';
      if (kind === 'autumn') {
        const pal = [['#ffb347', '#d9662b'], ['#ff7a4a', '#b8412c'], ['#ffd65a', '#d9902b'], ['#e8743a', '#9a3a26']];
        [c0, c1] = pal[Math.floor(t.tone * pal.length) % pal.length];
      }
      const g = ctx.createRadialGradient(-t.r * 0.3, -t.r * 0.4, t.r * 0.2, 0, 0, t.r * 1.15);
      g.addColorStop(0, c0);
      g.addColorStop(1, c1);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -6, t.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.14)';
      ctx.beginPath();
      ctx.arc(-t.r * 0.3, -t.r * 0.45, t.r * 0.5, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  drawPickaxe(ctx, tool) {
    const head = tool.head || '#a7b0bf';
    const handle = tool.handle || '#7a4a2b';
    ctx.save();
    ctx.strokeStyle = handle;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, 4);
    ctx.lineTo(20, -10);
    ctx.stroke();
    ctx.fillStyle = head;
    if (tool.shape === 'axe') {
      ctx.beginPath();
      ctx.moveTo(16, -14);
      ctx.lineTo(28, -8);
      ctx.lineTo(20, -2);
      ctx.closePath();
      ctx.fill();
    } else if (tool.shape === 'crystal') {
      ctx.beginPath();
      ctx.moveTo(10, -10);
      ctx.lineTo(18, -24);
      ctx.lineTo(30, -16);
      ctx.lineTo(26, -2);
      ctx.lineTo(18, -6);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(18, -24);
      ctx.lineTo(22, -12);
      ctx.lineTo(30, -16);
      ctx.closePath();
      ctx.fill();
    } else if (tool.shape === 'hammer') {
      ctx.fillRect(15, -18, 12, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(15, -18, 12, 4);
    } else {
      ctx.beginPath();
      ctx.moveTo(12, -18);
      ctx.quadraticCurveTo(28, -14, 24, -2);
      ctx.quadraticCurveTo(20, -10, 10, -8);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = tool.glow || '#ffffff';
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(22, -10, 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawCrownShape(ctx, x, y, k, color, gem) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.fillStyle = color;
    ctx.strokeStyle = 'rgba(36,27,58,0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-10, 4);
    ctx.lineTo(-11, -6);
    ctx.lineTo(-5, -1);
    ctx.lineTo(0, -9);
    ctx.lineTo(5, -1);
    ctx.lineTo(11, -6);
    ctx.lineTo(10, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = gem;
    ctx.beginPath();
    ctx.arc(0, 0, 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawActor(ctx, a, game) {
    if (a.downed) { this.drawDowned(ctx, a, game); return; }
    const falling = a.state === 'fall';
    const st = a.skin;
    const speed = Math.hypot(a.vx, a.vy);
    const bob = Math.sin(a.walk * 1.4) * Math.min(2, speed * 0.01);
    const altScale = falling ? clamp(1 + a.alt / 260, 1, 2.4) : 1;

    ctx.save();
    ctx.translate(a.x, a.y);
    if (a.boss) {
      const pulse = 0.28 + Math.sin(this.t * 3) * 0.08;
      const glow = a.auraColor || '255,106,26';
      const ag = ctx.createRadialGradient(0, 0, 8, 0, 0, 52);
      ag.addColorStop(0, `rgba(${glow},${pulse})`);
      ag.addColorStop(1, `rgba(${glow},0)`);
      ctx.fillStyle = ag;
      ctx.beginPath();
      ctx.arc(0, 0, 52, 0, TAU);
      ctx.fill();
      ctx.scale(1.4, 1.4);
    }

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 12 * altScale, 20 / altScale + 6, 8 / altScale + 3, 0, 0, TAU);
    ctx.fill();

    if (falling) {
      // Glider canopy, coloured by the equipped glider.
      const gl = a.glider || { primary: st.shirt, secondary: st.hatColor, accent: '#241b3a', pattern: 'stripes' };
      ctx.save();
      ctx.translate(0, -6);
      ctx.rotate(Math.sin(this.t * 2 + a.id) * 0.06);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, -26, 42, 22, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = gl.primary;
      ctx.beginPath();
      ctx.ellipse(0, -26, 37, 18, 0, Math.PI, TAU);
      ctx.fill();
      if (gl.pattern === 'split') {
        ctx.fillStyle = gl.secondary;
        ctx.beginPath();
        ctx.ellipse(0, -26, 37, 18, 0, Math.PI, Math.PI * 1.5);
        ctx.fill();
      } else if (gl.pattern === 'dots') {
        ctx.fillStyle = gl.secondary;
        for (const dx of [-20, 0, 20]) {
          ctx.beginPath();
          ctx.arc(dx, -32, 4.5, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = gl.accent;
        ctx.beginPath();
        ctx.arc(0, -28, 5, 0, TAU);
        ctx.fill();
      } else if (gl.pattern === 'prism') {
        ctx.fillStyle = gl.secondary;
        ctx.globalAlpha = 0.75;
        for (const dx of [-26, -9, 9, 26]) {
          ctx.beginPath();
          ctx.moveTo(dx, -40);
          ctx.lineTo(dx + 7, -28);
          ctx.lineTo(dx, -18);
          ctx.lineTo(dx - 7, -28);
          ctx.closePath();
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = gl.accent;
        ctx.fillRect(-2, -42, 4, 26);
      } else if (gl.pattern === 'star') {
        ctx.fillStyle = gl.accent;
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 ? 5 : 12;
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = Math.cos(ang) * r;
          const py = -30 + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = gl.secondary;
        for (const dx of [-24, -8, 8, 24]) {
          ctx.beginPath();
          ctx.ellipse(dx, -28, 4, 12, 0, 0, TAU);
          ctx.fill();
        }
        ctx.fillStyle = gl.accent;
        ctx.beginPath();
        ctx.ellipse(0, -26, 8, 16, 0, Math.PI, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.6;
      for (const dx of [-30, -10, 10, 30]) {
        ctx.beginPath();
        ctx.moveTo(dx, -26);
        ctx.lineTo(0, -4);
        ctx.stroke();
      }
      ctx.restore();
    }

    const scale = falling ? altScale : 1;
    ctx.scale(scale, scale);
    ctx.globalAlpha = falling ? 0.95 : 1;

    // Legs.
    ctx.fillStyle = st.pants;
    this.roundRect(ctx, -9, 4 + bob, 8, 12, 3);
    ctx.fill();
    this.roundRect(ctx, 1, 4 - bob, 8, 12, 3);
    ctx.fill();
    ctx.fillStyle = '#2a2233';
    this.roundRect(ctx, -9, 12 + bob, 8, 5, 2);
    ctx.fill();
    this.roundRect(ctx, 1, 12 - bob, 8, 5, 2);
    ctx.fill();

    // Aim-relative body.
    ctx.save();
    ctx.rotate(a.aim);

    // Backpack.
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    this.roundRect(ctx, -14, -9, 9, 18, 4);
    ctx.fill();
    ctx.fillStyle = st.pants;
    this.roundRect(ctx, -15, -10, 9, 20, 4);
    ctx.fill();

    // Torso.
    ctx.fillStyle = st.shirt;
    this.roundRect(ctx, -10, -12, 21, 24, 8);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    this.roundRect(ctx, -8, -11, 17, 7, 4);
    ctx.fill();
    if (a.hitFlash > 0) {
      ctx.fillStyle = `rgba(255,90,110,${a.hitFlash * 4})`;
      this.roundRect(ctx, -10, -12, 21, 24, 8);
      ctx.fill();
    }

    // Arms + gun.
    const w = a.weapon;
    ctx.strokeStyle = st.skin;
    ctx.lineWidth = 6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(4, -8);
    ctx.lineTo(15, -3);
    ctx.moveTo(4, 8);
    ctx.lineTo(16, 2);
    ctx.stroke();

    if (a.toolActive && a.tool) {
      ctx.save();
      ctx.translate(13, 0);
      const swing = a.swingT > 0 ? Math.sin((1 - a.swingT / 0.42) * Math.PI) * 0.9 - 0.4 : -0.35;
      ctx.rotate(swing);
      ctx.scale(0.9, 0.9);
      this.drawPickaxe(ctx, a.tool);
      ctx.restore();
    } else if (w) {
      ctx.save();
      ctx.translate(13, 0);
      ctx.rotate(-0.06);
      ctx.scale(0.82, 0.82);
      drawGun(ctx, w, 1, a.muzzle > 0 ? a.muzzle * 12 : 0);
      ctx.restore();
    }
    ctx.restore(); // end aim rotation

    // Head (faces the camera, eyes look toward aim).
    const hx = Math.cos(a.aim) * 2.2;
    const hy = Math.sin(a.aim) * 2.2 - 6;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.arc(2, -3, 12.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = st.skin;
    ctx.beginPath();
    ctx.arc(hx, hy, 12.5, 0, TAU);
    ctx.fill();
    // Hair / hat.
    if (st.hat === 'cap') {
      ctx.fillStyle = st.hatColor;
      ctx.beginPath();
      ctx.arc(hx, hy, 12.8, Math.PI * 0.85, Math.PI * 2.15);
      ctx.fill();
      ctx.fillRect(hx - 13, hy - 10, 26, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.25)';
      ctx.fillRect(hx - 2, hy - 12, 4, 5);
    } else if (st.hat === 'beanie') {
      ctx.fillStyle = st.hatColor;
      ctx.beginPath();
      ctx.arc(hx, hy, 13, Math.PI * 0.9, Math.PI * 2.1);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.3)';
      ctx.fillRect(hx - 13, hy - 5, 26, 3);
      ctx.fillStyle = st.hatColor;
      ctx.beginPath();
      ctx.arc(hx, hy - 12, 4, 0, TAU);
      ctx.fill();
    } else if (st.hat === 'horns') {
      // Lava: molten hair with two obsidian horns.
      ctx.fillStyle = st.hair;
      ctx.beginPath();
      ctx.arc(hx, hy, 13.2, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      ctx.fillStyle = st.hatColor;
      for (const sx of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(hx + sx * 6, hy - 9);
        ctx.quadraticCurveTo(hx + sx * 16, hy - 16, hx + sx * 15, hy - 26);
        ctx.lineTo(hx + sx * 10, hy - 11);
        ctx.closePath();
        ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,210,63,0.75)';
      ctx.fillRect(hx - 9, hy - 2, 18, 2);
    } else if (st.hat === 'tiara' || st.hat === 'crown') {
      ctx.fillStyle = st.hair;
      ctx.beginPath();
      ctx.arc(hx, hy, 12.9, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
      this.drawCrownShape(ctx, hx, hy - 9, st.hat === 'crown' ? 1.15 : 0.8, st.hatColor, st.gem || '#ffffff');
    } else if (st.hat === 'helmet') {
      ctx.fillStyle = st.hatColor || '#5d6b4a';
      ctx.beginPath();
      ctx.arc(hx, hy, 14, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#7d8c63';
      ctx.beginPath();
      ctx.arc(hx - 2, hy - 3, 10, 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = st.hair;
      ctx.beginPath();
      ctx.arc(hx, hy, 12.9, Math.PI * 0.95, Math.PI * 2.05);
      ctx.fill();
    }

    // Face.
    const fx = hx + Math.cos(a.aim) * 4;
    const fy = hy + Math.sin(a.aim) * 4;
    ctx.fillStyle = '#241b3a';
    ctx.beginPath();
    ctx.arc(fx - 3.4, fy, 1.7, 0, TAU);
    ctx.arc(fx + 3.4, fy, 1.7, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(36,27,58,0.5)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(fx, fy + 3.2, 2.6, 0.2, Math.PI - 0.2);
    ctx.stroke();

    if (a === game.player) {
      ctx.strokeStyle = 'rgba(255,248,232,0.38)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 13, 21, 9, 0, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.moveTo(-5, -48);
      ctx.lineTo(5, -48);
      ctx.lineTo(0, -42);
      ctx.closePath();
      ctx.fill();
    }

    if (st.crystal) {
      const t = (game.time || 0) * 3 + (a.id || 0);
      ctx.fillStyle = st.gem || '#ffffff';
      for (let i = 0; i < 3; i++) {
        const ang = t * 0.6 + (i * TAU) / 3;
        const k = 0.5 + 0.5 * Math.sin(t * 2 + i * 2);
        ctx.globalAlpha = 0.35 + 0.55 * k;
        const px = Math.cos(ang) * 18, py = -6 + Math.sin(ang) * 14;
        ctx.beginPath();
        ctx.moveTo(px, py - 4); ctx.lineTo(px + 1.5, py); ctx.lineTo(px, py + 4); ctx.lineTo(px - 1.5, py);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (a.crown && !falling) this.drawCrownShape(ctx, 0, a === game.player ? -58 : -66, 1, '#ffd23f', '#ff5a7a');
    if (a.questNpc !== undefined) {
      const bounce = Math.sin((game.time || 0) * 4) * 3;
      ctx.fillStyle = QUEST_COLORS[a.questNpc % QUEST_COLORS.length];
      ctx.beginPath();
      ctx.arc(0, -78 + bounce, 11, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#241b3a';
      ctx.font = '900 15px "Nunito", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', 0, -73 + bounce);
    }

    // Name + health.
    if (a.team === game.player.team && a !== game.player) {
      ctx.strokeStyle = TEAM_COLORS[a.team % TEAM_COLORS.length];
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(0, 13, 23, 10, 0, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (a !== game.player) {
      const label = a.boss ? (a.bossName || 'LAVA') : a.name;
      ctx.font = a.boss ? '900 12px "Nunito", system-ui, sans-serif' : '600 11px "Nunito", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,14,34,0.55)';
      const tw = ctx.measureText(label).width;
      this.roundRect(ctx, -tw / 2 - 5, -56, tw + 10, 15, 7);
      ctx.fill();
      ctx.fillStyle = a.boss ? (a.bossHex || '#ff8a3d') : a.npc ? '#ffb4a0' : a.team === game.player.team ? TEAM_COLORS[a.team % TEAM_COLORS.length] : '#fff6df';
      ctx.fillText(label, 0, -45);
    }
    const maxHp = a.maxHp || 100, maxSh = a.maxShield || 100;
    if (a.hp < maxHp || a.shield > 0 || a === game.player) {
      const bw = 36;
      const y = -38;
      ctx.fillStyle = 'rgba(20,14,34,0.55)';
      this.roundRect(ctx, -bw / 2 - 1, y - 1, bw + 2, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#3ddc84';
      this.roundRect(ctx, -bw / 2, y, bw * clamp(a.hp / maxHp, 0, 1), 4, 2);
      ctx.fill();
      if (a.shield > 0) {
        ctx.fillStyle = '#4cc9f0';
        this.roundRect(ctx, -bw / 2, y - 5, bw * clamp(a.shield / maxSh, 0, 1), 3, 1.5);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawDowned(ctx, a, game) {
    const st = a.skin;
    const ally = a.team === game.player.team && a !== game.player;
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.fillStyle = 'rgba(150,20,40,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 30, 13, 0, 0, TAU);
    ctx.fill();
    ctx.rotate(1.35);
    ctx.fillStyle = st.pants;
    this.roundRect(ctx, -9, 2, 8, 14, 3);
    ctx.fill();
    this.roundRect(ctx, 1, 2, 8, 14, 3);
    ctx.fill();
    ctx.fillStyle = st.shirt;
    this.roundRect(ctx, -11, -10, 22, 20, 8);
    ctx.fill();
    ctx.fillStyle = st.skin;
    ctx.beginPath();
    ctx.arc(0, -16, 11, 0, TAU);
    ctx.fill();
    ctx.fillStyle = st.hat === 'cap' || st.hat === 'beanie' ? st.hatColor : st.hair;
    ctx.beginPath();
    ctx.arc(0, -17, 11.4, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(a.x, a.y);
    if (ally) {
      ctx.strokeStyle = TEAM_COLORS[a.team % TEAM_COLORS.length];
      ctx.globalAlpha = 0.75;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.ellipse(0, 12, 24, 11, 0, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }
    ctx.font = '700 11px "Nunito", system-ui, sans-serif';
    ctx.textAlign = 'center';
    const label = `${a.name} DOWN`;
    const tw = ctx.measureText(label).width;
    ctx.fillStyle = 'rgba(20,14,34,0.6)';
    this.roundRect(ctx, -tw / 2 - 5, -46, tw + 10, 15, 7);
    ctx.fill();
    ctx.fillStyle = ally ? '#3ddc84' : '#ff8d9f';
    ctx.fillText(label, 0, -35);
    const bw = 40;
    ctx.fillStyle = 'rgba(20,14,34,0.55)';
    this.roundRect(ctx, -bw / 2 - 1, -29, bw + 2, 6, 3);
    ctx.fill();
    ctx.fillStyle = '#ff4d6d';
    this.roundRect(ctx, -bw / 2, -28, bw * clamp(a.bleed / 45, 0, 1), 4, 2);
    ctx.fill();

    if (a.reviveT > 0) {
      const p = clamp(a.reviveT / 3.6, 0, 1);
      ctx.strokeStyle = 'rgba(20,14,34,0.45)';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 6, 26, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#3ddc84';
      ctx.beginPath();
      ctx.arc(0, 6, 26, -Math.PI / 2, -Math.PI / 2 + TAU * p);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawBullets(ctx, game) {
    for (const b of game.bullets) {
      if (b.trail === 'flame') {
        const life = clamp(b.life * 2.2, 0, 1);
        const r = 6 + (1 - life) * 10;
        ctx.fillStyle = `rgba(255,${120 + life * 90 | 0},40,${0.35 + life * 0.45})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = `rgba(255,230,120,${life * 0.7})`;
        ctx.beginPath();
        ctx.arc(b.x, b.y, r * 0.45, 0, TAU);
        ctx.fill();
        continue;
      }
      const len = b.trail === 'sniper' ? 46 : b.trail === 'rocket' ? 20 : 26;
      const tx = b.x - Math.cos(b.angle) * len;
      const ty = b.y - Math.sin(b.angle) * len;
      const grad = ctx.createLinearGradient(tx, ty, b.x, b.y);
      grad.addColorStop(0, 'rgba(255,230,150,0)');
      grad.addColorStop(1, b.trail === 'rocket' ? 'rgba(255,140,60,0.95)' : 'rgba(255,248,200,0.95)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = b.trail === 'sniper' ? 3 : 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.fillStyle = b.trail === 'rocket' ? '#ff9f43' : '#fff9d6';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.trail === 'rocket' ? 5 : 2.6, 0, TAU);
      ctx.fill();
    }
  }

  drawParticles(ctx, game) {
    for (const p of game.particles) {
      const a = clamp(p.life / p.maxLife, 0, 1);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.globalAlpha = a * 0.8;
        ctx.lineWidth = 4 * a + 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.1 - a * 0.6), 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * a + 0.6, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }
    }
  }

  drawDamage(ctx, game) {
    ctx.textAlign = 'center';
    for (const d of game.damageNums) {
      const a = clamp(d.life / 0.85, 0, 1);
      ctx.globalAlpha = a;
      ctx.font = `800 ${d.mine ? 19 : 15}px "Baloo 2", system-ui, sans-serif`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(30,20,50,0.55)';
      ctx.strokeText(d.text, d.x, d.y);
      ctx.fillStyle = d.mine ? '#ffd23f' : '#ffffff';
      ctx.fillText(d.text, d.x, d.y);
      ctx.globalAlpha = 1;
    }
  }

  drawStorm(ctx, game, camX, camY, zoom) {
    const s = game.storm;
    const w = this.w, h = this.h;
    const sx = (s.cx - camX) * zoom + w / 2;
    const sy = (s.cy - camY) * zoom + h / 2;
    const sr = s.radius * zoom;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, h);
    ctx.arc(sx, sy, sr, 0, TAU, true);
    ctx.fillStyle = 'rgba(92,44,150,0.42)';
    ctx.fill('evenodd');

    // Rim.
    ctx.beginPath();
    ctx.arc(sx, sy, sr, 0, TAU);
    ctx.strokeStyle = 'rgba(196,140,255,0.85)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(sx, sy, sr + 5, 0, TAU);
    ctx.strokeStyle = 'rgba(120,70,190,0.45)';
    ctx.lineWidth = 10;
    ctx.stroke();

    // Next circle preview.
    const next = s.state === 'shrink' ? null : null;
    ctx.setLineDash([10, 10]);
    ctx.beginPath();
    ctx.arc(sx, sy, Math.max(6, sr * 0.995), 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  drawBigMap(game) {
    const cv = this.bigmap;
    if (!cv || !this.miniTerrain) return;
    const ctx = cv.getContext('2d');
    const W = cv.width, H = cv.height;
    const scale = W / game.world.size;
    if (!this.bigBase) {
      const base = document.createElement('canvas');
      base.width = W; base.height = H;
      const bx = base.getContext('2d');
      bx.drawImage(this.miniTerrain, 0, 0, W, H);
      bx.textAlign = 'center';
      bx.font = '700 15px "Baloo 2", system-ui, sans-serif';
      for (const poi of game.world.pois) {
        bx.fillStyle = 'rgba(24,16,34,0.6)';
        bx.fillText(poi.name, poi.x * scale, poi.y * scale - 3);
        bx.fillStyle = 'rgba(255,248,232,0.9)';
        bx.fillText(poi.name, poi.x * scale, poi.y * scale - 5);
      }
      this.bigBase = base;
    }
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this.bigBase, 0, 0);

    const s = game.storm;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(s.cx * scale, s.cy * scale, s.radius * scale, 0, TAU, true);
    ctx.fillStyle = 'rgba(92,44,150,0.42)';
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.arc(s.cx * scale, s.cy * scale, s.radius * scale, 0, TAU);
    ctx.strokeStyle = 'rgba(210,160,255,0.95)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();

    if (game.bus.path && game.bus.t < game.bus.dur) {
      const b = game.bus;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,210,63,0.9)';
      ctx.lineWidth = 3;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(b.path.sx * scale, b.path.sy * scale);
      ctx.lineTo(b.path.ex * scale, b.path.ey * scale);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(b.x * scale, b.y * scale, 6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    for (const pg of game.pings || []) {
      const col = pg.kind === 'danger' ? '#ff4d6d' : '#ffd23f';
      const k = pg.t / pg.life;
      ctx.save();
      ctx.globalAlpha = 1 - k * 0.4;
      ctx.strokeStyle = col;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pg.x * scale, pg.y * scale, 6 + k * 10, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pg.x * scale, pg.y * scale, 4, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    for (const a of game.actors) {
      if (!a.alive || a === game.player || a.state === 'bus' || a.team !== game.player.team) continue;
      ctx.fillStyle = a.downed ? '#ff4d6d' : TEAM_COLORS[a.team % TEAM_COLORS.length];
      ctx.beginPath();
      ctx.arc(a.x * scale, a.y * scale, 6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,14,34,0.7)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    this.drawSeasonMarkers(ctx, game, scale, true);

    const p = game.player;
    if (p.alive && p.state !== 'bus') {
      ctx.save();
      ctx.translate(p.x * scale, p.y * scale);
      ctx.rotate(p.aim);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(11, 0);
      ctx.lineTo(-7, -7);
      ctx.lineTo(-7, 7);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#241b3a';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Supply drops and the boss on both maps.
  drawSeasonMarkers(ctx, game, scale, big) {
    const k = big ? 1 : 0.55;
    for (const c of game.chests) {
      if (!c.supply || c.opened) continue;
      ctx.save();
      ctx.translate(c.x * scale, c.y * scale);
      ctx.fillStyle = c.alt > 0 ? '#ffd23f' : '#ffb830';
      ctx.strokeStyle = '#241b3a';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-6 * k, -5 * k, 12 * k, 10 * k);
      ctx.strokeRect(-6 * k, -5 * k, 12 * k, 10 * k);
      if (c.alt > 0) {
        ctx.strokeStyle = '#ffd23f';
        ctx.beginPath();
        ctx.arc(0, 0, (9 + Math.sin(this.t * 5) * 2) * k, 0, TAU);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const n of game.questNpcs || []) {
      ctx.save();
      ctx.translate(n.x * scale, n.y * scale);
      ctx.fillStyle = QUEST_COLORS[n.questNpc % QUEST_COLORS.length];
      ctx.strokeStyle = '#241b3a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, 7 * k, 0, TAU);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#241b3a';
      ctx.font = `900 ${Math.round(11 * k)}px "Nunito", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('!', 0, 0.5);
      ctx.restore();
    }
    const bosses = (game.bosses && game.bosses.length ? game.bosses : [game.boss]).filter((b) => b && b.alive);
    for (const boss of bosses) {
      if (!boss.alive) continue;
      ctx.save();
      ctx.translate(boss.x * scale, boss.y * scale);
      ctx.fillStyle = boss.bossHex || '#ff4d2e';
      ctx.strokeStyle = '#241b3a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -8 * k); ctx.lineTo(7 * k, 6 * k); ctx.lineTo(-7 * k, 6 * k);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  drawMinimap(game) {
    const ctx = this.miniCtx;
    if (!ctx || !this.miniTerrain) return;
    const W = this.mini.width, H = this.mini.height;
    const scale = W / game.world.size;
    ctx.clearRect(0, 0, W, H);
    ctx.drawImage(this.miniTerrain, 0, 0, W, H);
    const s = game.storm;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, H);
    ctx.arc(s.cx * scale, s.cy * scale, s.radius * scale, 0, TAU, true);
    ctx.fillStyle = 'rgba(92,44,150,0.45)';
    ctx.fill('evenodd');
    ctx.beginPath();
    ctx.arc(s.cx * scale, s.cy * scale, s.radius * scale, 0, TAU);
    ctx.strokeStyle = 'rgba(210,160,255,0.9)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();

    // Bus route on the map.
    if (game.bus.path && game.bus.t < game.bus.dur) {
      const b = game.bus;
      ctx.save();
      ctx.strokeStyle = 'rgba(255,210,63,0.85)';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(b.path.sx * scale, b.path.sy * scale);
      ctx.lineTo(b.path.ex * scale, b.path.ey * scale);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(b.x * scale, b.y * scale, 3.2, 0, TAU);
      ctx.fill();
      ctx.restore();
    }

    for (const a of game.actors) {
      if (!a.alive || a === game.player || a.state === 'bus' || a.team !== game.player.team) continue;
      ctx.fillStyle = a.downed ? '#ff4d6d' : TEAM_COLORS[a.team % TEAM_COLORS.length];
      ctx.beginPath();
      ctx.arc(a.x * scale, a.y * scale, 2.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(20,14,34,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    for (const pg of game.pings || []) {
      const age = pg.t / pg.life;
      const col = pg.kind === 'danger' ? '#ff4d6d' : '#ffd23f';
      ctx.save();
      ctx.globalAlpha = 1 - age * 0.5;
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(pg.x * scale, pg.y * scale, 3 + age * 5, 0, TAU);
      ctx.stroke();
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pg.x * scale, pg.y * scale, 1.6, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    this.drawSeasonMarkers(ctx, game, scale, false);

    const p = game.player;
    if (p.alive && p.state !== 'bus') {
      ctx.save();
      ctx.translate(p.x * scale, p.y * scale);
      ctx.rotate(p.aim);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.moveTo(6, 0);
      ctx.lineTo(-4, -4);
      ctx.lineTo(-4, 4);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#241b3a';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }

  roundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }
}
