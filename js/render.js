import { clamp, lerp, TAU, hash2, dist, rand } from './util.js';
import { drawGun, RARITIES } from './weapons.js';

const SKIN_SHADOW = 'rgba(0,0,0,0.16)';

export class Renderer {
  constructor(canvas, mini) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.mini = mini;
    this.miniCtx = mini ? mini.getContext('2d') : null;
    this.worldCanvas = null;
    this.miniTerrain = null;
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
    this.zoom = clamp(Math.min(w / 1500, h / 880), 0.62, 1.18);
  }

  buildWorld(world) {
    if (this.world === world && this.worldCanvas) return;
    this.world = world;
    const S = world.size;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const x = c.getContext('2d');
    this.paintGround(x, world);
    this.worldCanvas = c;

    const m = document.createElement('canvas');
    m.width = 232;
    m.height = 232;
    const mx = m.getContext('2d');
    mx.drawImage(c, 0, 0, 232, 232);
    this.miniTerrain = m;
  }

  paintGround(x, world) {
    const S = world.size;
    // Base grass with soft checker variation.
    x.fillStyle = '#79c455';
    x.fillRect(0, 0, S, S);
    const tile = 64;
    for (let ty = 0; ty < S / tile; ty++) {
      for (let tx = 0; tx < S / tile; tx++) {
        const n = hash2(tx, ty, 7);
        const shade = n * 0.5 + 0.5;
        x.fillStyle = `rgba(${shade > 0.5 ? '255,255,255' : '0,90,20'},${Math.abs(shade - 0.5) * 0.13})`;
        x.fillRect(tx * tile, ty * tile, tile, tile);
        if (n > 0.93) {
          x.fillStyle = 'rgba(46,140,60,0.35)';
          x.beginPath();
          x.ellipse(tx * tile + 20, ty * tile + 34, 20, 12, n * 6, 0, TAU);
          x.fill();
        }
      }
    }

    // Dirt clearings around towns.
    for (const p of world.pois) {
      const g = x.createRadialGradient(p.x, p.y, 20, p.x, p.y, p.r * 0.95);
      g.addColorStop(0, 'rgba(206,178,126,0.34)');
      g.addColorStop(1, 'rgba(206,178,126,0)');
      x.fillStyle = g;
      x.beginPath();
      x.arc(p.x, p.y, p.r * 0.95, 0, TAU);
      x.fill();
    }

    // Lake shore then water.
    const L = world.lake;
    x.fillStyle = '#e8d7a8';
    x.beginPath();
    x.arc(L.x, L.y, L.r + 16, 0, TAU);
    x.fill();
    const wg = x.createRadialGradient(L.x - 40, L.y - 40, 30, L.x, L.y, L.r);
    wg.addColorStop(0, '#63d3e8');
    wg.addColorStop(0.7, '#3fb9d8');
    wg.addColorStop(1, '#2f9fc4');
    x.fillStyle = wg;
    x.beginPath();
    x.arc(L.x, L.y, L.r, 0, TAU);
    x.fill();
    x.strokeStyle = 'rgba(255,255,255,0.35)';
    x.lineWidth = 3;
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * TAU + 0.3;
      const r = L.r * (0.25 + (i % 5) * 0.14);
      const px = L.x + Math.cos(a) * r;
      const py = L.y + Math.sin(a) * r;
      x.beginPath();
      x.arc(px, py, 14, a, a + 1.4);
      x.stroke();
    }

    // Roads.
    for (const r of world.roads) {
      x.fillStyle = '#b99b6d';
      x.fillRect(r.x, r.y, r.w, r.h);
      x.fillStyle = '#e3cfa4';
      x.fillRect(r.x + 6, r.y + 6, r.w - 12, r.h - 12);
      x.strokeStyle = 'rgba(255,255,255,0.5)';
      x.lineWidth = 4;
      x.setLineDash([26, 24]);
      if (r.w > r.h) {
        x.beginPath();
        x.moveTo(r.x + 10, r.y + r.h / 2);
        x.lineTo(r.x + r.w - 10, r.y + r.h / 2);
        x.stroke();
      } else {
        x.beginPath();
        x.moveTo(r.x + r.w / 2, r.y + 10);
        x.lineTo(r.x + r.w / 2, r.y + r.h - 10);
        x.stroke();
      }
      x.setLineDash([]);
    }

    // Bushes and rocks baked into the ground layer.
    for (const b of world.bushes) {
      x.fillStyle = '#4fa83c';
      x.beginPath();
      x.arc(b.x, b.y, b.r, 0, TAU);
      x.fill();
      x.fillStyle = '#67c451';
      x.beginPath();
      x.arc(b.x - b.r * 0.25, b.y - b.r * 0.3, b.r * 0.62, 0, TAU);
      x.fill();
    }
    for (const r of world.rocks) {
      x.fillStyle = '#9aa3a8';
      x.beginPath();
      x.ellipse(r.x, r.y, r.r, r.r * 0.82, 0, 0, TAU);
      x.fill();
      x.fillStyle = '#c2c9cd';
      x.beginPath();
      x.ellipse(r.x - r.r * 0.2, r.y - r.r * 0.25, r.r * 0.55, r.r * 0.4, 0, 0, TAU);
      x.fill();
    }

    // Building floors.
    for (const b of world.buildings) {
      x.fillStyle = 'rgba(0,0,0,0.12)';
      x.fillRect(b.x + 6, b.y + 8, b.w, b.h);
      x.fillStyle = b.floorColor;
      x.fillRect(b.x, b.y, b.w, b.h);
      x.strokeStyle = 'rgba(120,90,50,0.28)';
      x.lineWidth = 2;
      for (let px = b.x + 22; px < b.x + b.w; px += 26) {
        x.beginPath();
        x.moveTo(px, b.y + 4);
        x.lineTo(px, b.y + b.h - 4);
        x.stroke();
      }
    }

    // Town name decals.
    x.textAlign = 'center';
    x.font = '700 40px "Baloo 2", system-ui, sans-serif';
    for (const p of world.pois) {
      x.fillStyle = 'rgba(40,30,60,0.16)';
      x.fillText(p.name.toUpperCase(), p.x, p.y - p.r * 0.62);
      x.fillStyle = 'rgba(255,255,255,0.55)';
      x.fillText(p.name.toUpperCase(), p.x, p.y - p.r * 0.62 - 3);
    }
  }

  draw(game, mouse) {
    const ctx = this.ctx;
    const { w, h, dpr, zoom } = this;
    this.t += 0.016;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#3f7a35';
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

    if (this.worldCanvas) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.worldCanvas, 0, 0);
      ctx.imageSmoothingEnabled = true;
    }

    this.drawItems(ctx, game, view);
    this.drawSolids(ctx, game, view);
    this.drawActors(ctx, game, view);
    this.drawBullets(ctx, game);
    this.drawParticles(ctx, game);
    this.drawDamage(ctx, game);

    ctx.restore();
    this.drawStorm(ctx, game, sx, sy, zoom);
    this.drawMinimap(game);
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
      } else if (it.kind === 'heal') {
        if (it.heal === 'bandage') {
          ctx.fillStyle = '#fdf6e3';
          this.roundRect(ctx, -10, -8, 20, 16, 4);
          ctx.fill();
          ctx.fillStyle = '#ff7a3d';
          ctx.fillRect(-2, -8, 4, 16);
        } else if (it.heal === 'potion') {
          ctx.fillStyle = '#4cc9f0';
          this.roundRect(ctx, -8, -6, 16, 16, 5);
          ctx.fill();
          ctx.fillStyle = '#d9f6ff';
          this.roundRect(ctx, -4, -12, 8, 7, 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#f7f3e8';
          this.roundRect(ctx, -12, -9, 24, 18, 4);
          ctx.fill();
          ctx.fillStyle = '#ff4d6d';
          ctx.fillRect(-3, -6, 6, 12);
          ctx.fillRect(-7, -2, 14, 5);
        }
      }
      ctx.restore();
    }

    for (const c of game.chests) {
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
      ctx.fillStyle = w.b.wallColor;
      ctx.fillRect(w.x, w.y, w.w, w.h);
      ctx.fillStyle = 'rgba(255,255,255,0.22)';
      if (w.w > w.h) ctx.fillRect(w.x, w.y, w.w, 3);
      else ctx.fillRect(w.x, w.y, 3, w.h);
    }
  }

  drawActors(ctx, game, view) {
    const list = [];
    if (game.player.state === 'bus' && game.bus.t < game.bus.dur) {
      this.drawBus(ctx, game);
      const p = game.player;
      const ox = p.x, oy = p.y, ostate = p.state, oaim = p.aim;
      p.x = game.bus.x;
      p.y = game.bus.y - 6;
      p.state = 'busRide';
      p.aim = game.bus.angle + Math.PI;
      this.drawActor(ctx, p, game);
      p.x = ox; p.y = oy; p.state = ostate; p.aim = oaim;
    }
    for (const a of game.actors) {
      if (!a.alive) continue;
      if (a.state === 'bus') continue;
      if (a.x < view.x - 120 || a.x > view.x + view.w + 120 || a.y < view.y - 120 || a.y > view.y + view.h + 120) continue;
      list.push(a);
    }
    for (const t of game.world.trees) {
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
    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(5, 12, t.r * 0.9, t.r * 0.45, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7a5230';
    ctx.fillRect(-4, -2, 8, 18);
    const g = ctx.createRadialGradient(-t.r * 0.3, -t.r * 0.4, t.r * 0.2, 0, 0, t.r * 1.15);
    g.addColorStop(0, '#5fbb45');
    g.addColorStop(1, '#2f7a2c');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, -6, t.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.arc(-t.r * 0.3, -t.r * 0.45, t.r * 0.5, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawActor(ctx, a, game) {
    const falling = a.state === 'fall';
    const st = a.skin;
    const speed = Math.hypot(a.vx, a.vy);
    const bob = Math.sin(a.walk * 1.4) * Math.min(2, speed * 0.01);
    const altScale = falling ? clamp(1 + a.alt / 260, 1, 2.4) : 1;

    ctx.save();
    ctx.translate(a.x, a.y);

    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, 12 * altScale, 20 / altScale + 6, 8 / altScale + 3, 0, 0, TAU);
    ctx.fill();

    if (falling) {
      // Parachute canopy.
      ctx.save();
      ctx.translate(0, -6);
      ctx.rotate(Math.sin(this.t * 2 + a.id) * 0.06);
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.beginPath();
      ctx.ellipse(0, -26, 40, 21, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = st.shirt;
      ctx.beginPath();
      ctx.ellipse(0, -26, 36, 18, 0, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = st.hatColor;
      ctx.beginPath();
      ctx.ellipse(0, -26, 12, 18, 0, Math.PI, TAU);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.7)';
      ctx.lineWidth = 1.6;
      for (const dx of [-28, -10, 10, 28]) {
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

    if (w) {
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
    } else if (st.hat === 'helmet') {
      ctx.fillStyle = '#5d6b4a';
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

    // Name + health.
    if (a !== game.player) {
      const label = a.name;
      ctx.font = '600 11px "Nunito", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(20,14,34,0.55)';
      const tw = ctx.measureText(label).width;
      this.roundRect(ctx, -tw / 2 - 5, -56, tw + 10, 15, 7);
      ctx.fill();
      ctx.fillStyle = '#fff6df';
      ctx.fillText(label, 0, -45);
    }
    if (a.hp < 100 || a.shield > 0 || a === game.player) {
      const bw = 36;
      const y = -38;
      ctx.fillStyle = 'rgba(20,14,34,0.55)';
      this.roundRect(ctx, -bw / 2 - 1, y - 1, bw + 2, 6, 3);
      ctx.fill();
      ctx.fillStyle = '#3ddc84';
      this.roundRect(ctx, -bw / 2, y, bw * clamp(a.hp / 100, 0, 1), 4, 2);
      ctx.fill();
      if (a.shield > 0) {
        ctx.fillStyle = '#4cc9f0';
        this.roundRect(ctx, -bw / 2, y - 5, bw * clamp(a.shield / 100, 0, 1), 3, 1.5);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  drawBullets(ctx, game) {
    for (const b of game.bullets) {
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
