// EMBER BANNER — canvas renderer: painted terrain, vector unit figures,
// highlights, particles, floating combat text and every screen. No images:
// everything is drawn, so the game is fully offline and self-contained.
import { TERRAIN, MAPS, SHOP, STORY } from './data.js';
import { W, H, key, terrainAt, activeUnit } from './engine.js';

export const TILE = 56, BX = 16, BY = 122;           // board origin + tile size
export const tileX = x => BX + x * TILE, tileY = y => BY + y * TILE;
export const cx = x => tileX(x) + TILE / 2, cy = y => tileY(y) + TILE / 2;

const hash = (x, y, n) => { let h = (x * 374761393 + y * 668265263 + n * 2246822519) >>> 0; h = (h ^ (h >> 13)) >>> 0; return ((h * 1274126177) >>> 0) / 4294967296; };
export const lerp = (a, b, t) => a + (b - a) * t;
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const easeInOut = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, fill) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  rr(ctx, x, y, w, h, 12); ctx.fillStyle = fill || 'rgba(24,20,32,.92)'; ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = 'rgba(255,209,102,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.restore();
}
function text(ctx, s, x, y, size, color, align, weight) {
  ctx.font = `${weight || 600} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function wrap(ctx, s, x, y, maxW, size, color, lh) {
  ctx.font = `500 ${size}px Georgia, serif`; ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (ctx.measureText(line + ' ' + w).width > maxW && line) { ctx.fillText(line, x, yy); yy += lh || size + 5; line = w; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) ctx.fillText(line, x, yy);
  return yy;
}

// ---- particles + floating text (juice) -----------------------------------
export class Juice {
  constructor() { this.parts = []; this.floats = []; this.shake = 0; this.flash = 0; this.flashColor = '255,255,255'; this.hitStop = 0; }
  burst(x, y, n, colors, speed, life, grav, size) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, v = (0.3 + Math.random() * 0.7) * (speed || 160);
      this.parts.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0, max: (life || 0.7) * (0.5 + Math.random()), grav: grav == null ? 320 : grav, size: (size || 4) * (0.5 + Math.random()), color: colors[(Math.random() * colors.length) | 0] });
    }
  }
  embers(x, y, w, h, n) {
    for (let i = 0; i < n; i++) this.parts.push({ x: x + Math.random() * w, y: y + Math.random() * h, vx: -12 + Math.random() * 24, vy: -26 - Math.random() * 40, life: 0, max: 2.4 + Math.random() * 2, grav: -14, size: 1.6 + Math.random() * 2.6, color: ['#ffb347', '#ff7a3c', '#ffd166'][(Math.random() * 3) | 0], glow: true });
  }
  float(x, y, s, color, size) { this.floats.push({ x, y, s, color, size: size || 26, life: 0, max: 1.25 }); }
  addShake(amt) { this.shake = Math.max(this.shake, amt); }
  addFlash(color, amt) { this.flashColor = color; this.flash = Math.max(this.flash, amt || 0.35); }
  update(dt) {
    if (this.hitStop > 0) { this.hitStop -= dt; dt *= 0.08; }   // hit-stop freeze
    this.shake = Math.max(0, this.shake - dt * 46);
    this.flash = Math.max(0, this.flash - dt * 2.4);
    for (const p of this.parts) { p.life += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.grav * dt; p.vx *= (1 - dt * 1.6); }
    this.parts = this.parts.filter(p => p.life < p.max);
    for (const f of this.floats) { f.life += dt; f.y -= dt * 44; }
    this.floats = this.floats.filter(f => f.life < f.max);
  }
  draw(ctx) {
    for (const p of this.parts) {
      const a = 1 - p.life / p.max;
      ctx.globalAlpha = a;
      if (p.glow) { ctx.shadowColor = p.color; ctx.shadowBlur = 9; }
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.4 + a * 0.6), 0, 7); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
    for (const f of this.floats) {
      const t = f.life / f.max, pop = f.life < 0.16 ? easeOut(f.life / 0.16) : 1;
      ctx.globalAlpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      ctx.font = `900 ${f.size * (0.6 + pop * 0.55)}px Georgia, serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(10,6,4,.9)';
      ctx.strokeText(f.s, f.x, f.y); ctx.fillStyle = f.color; ctx.fillText(f.s, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    if (this.flash > 0) { ctx.fillStyle = `rgba(${this.flashColor},${this.flash})`; ctx.fillRect(0, 0, 1280, 800); }
  }
  offset() {
    if (!this.shake) return [0, 0];
    return [(Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake];
  }
}

// ---- terrain --------------------------------------------------------------
const BASE = { '.': ['#93784a', '#82683f'], '=': ['#b59a68', '#a68a5c'], 'T': ['#3f6b34', '#355e2c'], 'R': ['#7a7264', '#6a6254'], '^': ['#a8905e', '#97804f'], 'F': ['#93784a', '#82683f'], 'S': ['#a3895a', '#93784a'], '~': ['#14506e', '#0f425c'], '#': ['#3c3a44', '#2e2c36'] };
function drawTile(ctx, b, x, y, t) {
  const px = tileX(x), py = tileY(y), ch = b.grid[y][x];
  const [c1, c2] = BASE[ch] || BASE['.'];
  const g = ctx.createLinearGradient(px, py, px, py + TILE);
  g.addColorStop(0, (x + y) % 2 ? c1 : c2); g.addColorStop(1, c2);
  ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
  // deterministic speckle texture
  for (let i = 0; i < 7; i++) {
    ctx.fillStyle = hash(x, y, i) > 0.5 ? 'rgba(255,240,200,.07)' : 'rgba(0,0,0,.09)';
    ctx.fillRect(px + hash(x, y, i + 20) * 50 + 2, py + hash(x, y, i + 40) * 50 + 2, 3, 2);
  }
  // deterministic ground detail: grass tufts, pebbles, dry cracks (per-tile hash)
  if (ch === '.' || ch === '=' || ch === 'S' || ch === '^') {
    ctx.strokeStyle = 'rgba(90,110,50,.55)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 5; i++) {
      const gx = px + 6 + hash(x, y, i + 80) * 44, gy = py + 12 + hash(x, y, i + 90) * 38;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2.5, gy - 6 - hash(x, y, i + 95) * 4);
      ctx.moveTo(gx + 3, gy); ctx.lineTo(gx + 5, gy - 5 - hash(x, y, i + 97) * 4); ctx.stroke();
    }
    ctx.fillStyle = 'rgba(120,105,85,.6)';
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(px + 8 + hash(x, y, i + 100) * 40, py + 8 + hash(x, y, i + 110) * 40, 3.4, 2.2, hash(x, y, i), 0, 7); ctx.fill(); }
    if (hash(x, y, 120) > 0.72) { ctx.fillStyle = '#e8b4d8'; ctx.beginPath(); ctx.arc(px + 10 + hash(x, y, 121) * 36, py + 10 + hash(x, y, 122) * 36, 2.4, 0, 7); ctx.fill(); }
  }
  if (b.mapIndex === 4 && (ch === '.' || ch === '=' || ch === 'R')) { // ember seams near the Pyre Throne
    ctx.strokeStyle = `rgba(255,${110 + Math.floor(Math.sin(t * 2.4 + x + y) * 40)},40,.75)`; ctx.lineWidth = 2;
    ctx.shadowColor = '#ff7a3c'; ctx.shadowBlur = 7;
    const sx = px + 8 + hash(x, y, 130) * 18, sy = py + 10 + hash(x, y, 131) * 30;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + 14, sy + 6 + hash(x, y, 132) * 8); ctx.lineTo(sx + 26, sy + 2); ctx.stroke();
    ctx.shadowBlur = 0;
  }
  ctx.strokeStyle = 'rgba(24,16,8,.42)'; ctx.lineWidth = 1.2; ctx.strokeRect(px + 0.6, py + 0.6, TILE - 1.2, TILE - 1.2);
  const mx = px + TILE / 2, my = py + TILE / 2;
  if (ch === '=') { // road stones
    ctx.fillStyle = 'rgba(210,190,150,.5)';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(px + 10 + hash(x, y, i + 60) * 36, py + 10 + i * 12, 7, 4, 0, 0, 7); ctx.fill(); }
  } else if (ch === 'T') { // emberwood: pines + round ember-oaks, sizes vary per tile
    const j1 = 0.85 + hash(x, y, 140) * 0.45, j2 = 0.85 + hash(x, y, 141) * 0.45;
    for (const [ox, oy, s] of [[-14, 6, j1], [12, 2, 1.15 * j2], [0, 14, 0.9]]) {
      if (hash(x, y, 142 + ox) > 0.62) { // round canopy variant
        ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(mx + ox, my + oy + 15 * s, 14 * s, 5 * s, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#5a3d22'; ctx.fillRect(mx + ox - 2.4, my + oy, 4.8, 15 * s);
        for (const [cxo, cyo, cr, cc] of [[-8, -6, 11, '#2e5230'], [8, -8, 12, '#38663a'], [0, -15, 13, '#43804a']]) {
          ctx.fillStyle = cc; ctx.beginPath(); ctx.arc(mx + ox + cxo * s, my + oy + cyo * s, cr * s, 0, 7); ctx.fill();
        }
        ctx.fillStyle = 'rgba(255,150,60,.95)';
        for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.arc(mx + ox + (hash(x, y, 150 + i + ox) * 20 - 10) * s, my + oy - (6 + hash(x, y, 160 + i + ox) * 14) * s, 2.3, 0, 7); ctx.fill(); }
        continue;
      }
      ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(mx + ox, my + oy + 14 * s, 13 * s, 5 * s, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#5a3d22'; ctx.fillRect(mx + ox - 2, my + oy + 4 * s, 4, 11 * s);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#2e5230', '#38663a', '#43804a'][i];
        const wdt = (17 - i * 4) * s, yy = my + oy + 8 * s - i * 10 * s;
        ctx.beginPath(); ctx.moveTo(mx + ox - wdt, yy); ctx.lineTo(mx + ox + wdt, yy); ctx.lineTo(mx + ox, yy - 15 * s); ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,150,60,.85)';
      ctx.beginPath(); ctx.arc(mx + ox + 5 * s, my + oy - 6 * s, 2.2, 0, 7); ctx.fill();
    }
  } else if (ch === 'R') { // broken ruin columns
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(mx, my + 17, 20, 6, 0, 0, 7); ctx.fill();
    for (const [ox, hgt] of [[-14, 30], [2, 18], [15, 24]]) {
      const grd = ctx.createLinearGradient(px + ox, py, px + ox + 12, py);
      grd.addColorStop(0, '#b8b0a0'); grd.addColorStop(1, '#8d8574');
      ctx.fillStyle = grd; ctx.fillRect(mx + ox - 6, my + 16 - hgt, 12, hgt);
      ctx.fillStyle = '#c9c1ae'; ctx.fillRect(mx + ox - 8, my + 13 - hgt, 16, 5);
      ctx.strokeStyle = 'rgba(60,52,40,.65)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(mx + ox - 2, my + 16 - hgt); ctx.lineTo(mx + ox + 3, my + 4 - hgt / 2); ctx.lineTo(mx + ox - 1, my + 12); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx + ox + 4, my + 10 - hgt); ctx.lineTo(mx + ox - 3, my + 2); ctx.stroke();
    }
    ctx.fillStyle = '#9a927e';
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.ellipse(px + 8 + hash(x, y, 170 + i) * 40, py + 42 + hash(x, y, 180 + i) * 9, 5, 3, hash(x, y, i), 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(90,140,70,.5)';
    ctx.beginPath(); ctx.ellipse(mx - 12, my + 14, 9, 3.6, 0, 0, 7); ctx.fill();
  } else if (ch === '^') { // high ground
    ctx.fillStyle = 'rgba(0,0,0,.22)';
    ctx.beginPath(); ctx.moveTo(px + 4, py + 48); ctx.lineTo(mx, py + 10); ctx.lineTo(px + 52, py + 48); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b3a077';
    ctx.beginPath(); ctx.moveTo(px + 10, py + 46); ctx.lineTo(mx, py + 14); ctx.lineTo(px + 46, py + 46); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,.55)'; ctx.lineWidth = 1.8;
    for (const [sy, sw] of [[38, 15], [31, 11]]) { ctx.beginPath(); ctx.moveTo(mx - sw, py + sy); ctx.lineTo(mx + sw, py + sy); ctx.stroke(); }
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath(); ctx.moveTo(mx - 8, py + 26); ctx.lineTo(mx, py + 14); ctx.lineTo(mx + 8, py + 26); ctx.lineTo(mx + 3, py + 22); ctx.lineTo(mx, py + 27); ctx.lineTo(mx - 4, py + 22); ctx.closePath(); ctx.fill();
  } else if (ch === '~') { // black water, animated, with sandy banks where it meets land
    const land = (dx, dy) => { const nx = x + dx, ny = y + dy; return nx < 0 || ny < 0 || nx >= W || ny >= H || b.grid[ny][nx] !== '~'; };
    ctx.fillStyle = '#c9b183';
    if (land(-1, 0)) ctx.fillRect(px, py, 5, TILE);
    if (land(1, 0)) ctx.fillRect(px + TILE - 5, py, 5, TILE);
    if (land(0, -1)) ctx.fillRect(px, py, TILE, 5);
    if (land(0, 1)) ctx.fillRect(px, py + TILE - 5, TILE, 5);
    ctx.strokeStyle = 'rgba(230,250,255,.75)'; ctx.lineWidth = 2;
    if (land(-1, 0)) { ctx.beginPath(); ctx.moveTo(px + 6, py + 4); ctx.lineTo(px + 6, py + TILE - 4); ctx.stroke(); }
    if (land(1, 0)) { ctx.beginPath(); ctx.moveTo(px + TILE - 6, py + 4); ctx.lineTo(px + TILE - 6, py + TILE - 4); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(140,220,240,.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const yy = py + 14 + i * 15, ph = Math.sin(t * 1.7 + x * 1.3 + y + i * 2) * 5;
      ctx.beginPath(); ctx.moveTo(px + 7 + ph, yy); ctx.quadraticCurveTo(px + 20 + ph, yy - 5, px + 33 + ph, yy); ctx.quadraticCurveTo(px + 42 + ph, yy + 4, px + 50, yy); ctx.stroke();
    }
  } else if (ch === '#') { // basalt wall
    const grd = ctx.createLinearGradient(px, py, px, py + TILE);
    grd.addColorStop(0, '#5a5766'); grd.addColorStop(1, '#2c2a34');
    ctx.fillStyle = grd; ctx.fillRect(px + 2, py + 6, TILE - 4, TILE - 8);
    ctx.fillStyle = '#6e6a7e'; ctx.fillRect(px + 2, py + 6, TILE - 4, 8);
    ctx.strokeStyle = 'rgba(0,0,0,.5)';
    for (let i = 1; i < 4; i++) { ctx.beginPath(); ctx.moveTo(px + 2, py + 6 + i * 12); ctx.lineTo(px + TILE - 2, py + 6 + i * 12); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(mx, py + 14); ctx.lineTo(mx, py + 30); ctx.moveTo(px + 15, py + 30); ctx.lineTo(px + 15, py + 50); ctx.moveTo(px + 41, py + 30); ctx.lineTo(px + 41, py + 50); ctx.stroke();
  } else if (ch === 'F') { // wayfort
    ctx.fillStyle = 'rgba(0,0,0,.3)'; ctx.beginPath(); ctx.ellipse(mx, my + 18, 19, 6, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#9a8f78'; ctx.fillRect(mx - 14, my - 12, 28, 30);
    ctx.fillStyle = '#7d7260'; for (let i = -1; i < 2; i++) ctx.fillRect(mx + i * 11 - 4, my - 19, 8, 8);
    ctx.fillStyle = '#4a3423'; rr(ctx, mx - 5, my + 2, 10, 16, 4); ctx.fill();
    ctx.fillStyle = '#ffd166'; ctx.fillRect(mx - 1.5, my - 8, 3, 7);
  } else if (ch === 'S') { // banner point: pole + waving ember banner
    ctx.strokeStyle = 'rgba(255,209,102,.8)'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(mx, my + 8, 19 + Math.sin(t * 3) * 2, 0, 7); ctx.stroke();
    ctx.fillStyle = '#4a3423'; ctx.fillRect(mx - 2, my - 24, 4, 42);
    const wav = Math.sin(t * 5 + x) * 3;
    const grd = ctx.createLinearGradient(mx, my - 24, mx + 26, my - 10);
    grd.addColorStop(0, '#e2583e'); grd.addColorStop(1, '#ffb347');
    ctx.fillStyle = grd;
    ctx.beginPath(); ctx.moveTo(mx + 2, my - 24); ctx.quadraticCurveTo(mx + 16, my - 22 + wav, mx + 27, my - 17 + wav);
    ctx.quadraticCurveTo(mx + 16, my - 12 + wav, mx + 2, my - 9); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(mx + 11, my - 16 + wav * 0.5, 3.4, 0, 7); ctx.fill();
  }
}

// ---- unit figures ---------------------------------------------------------
export function drawUnitFigure(ctx, u, px, py, scale, t, opts) {
  const o = opts || {};
  const s = scale || 1, f = u.facing || 1;
  const bob = o.still ? 0 : Math.sin(t * 2.6 + u.uid * 1.7) * 1.6;
  const squash = o.squash || 1;
  ctx.save();
  ctx.translate(px, py + bob);
  ctx.scale(f * s, s * squash);
  if (u.glyph === 'wraith') ctx.globalAlpha = 0.82;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.beginPath(); ctx.ellipse(0, 22, 19, 7, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5a4e';
  ctx.lineWidth = 3.6;
  ctx.beginPath(); ctx.ellipse(0, 21, 18, 7, 0, 0, 7); ctx.stroke();
  const big = u.glyph === 'tyrant' ? 1.45 : u.boss ? 1.3 : u.glyph === 'brute' ? 1.26 : 1;
  ctx.scale(big, big);
  // cloak / body
  const grd = ctx.createLinearGradient(0, -16, 0, 22);
  grd.addColorStop(0, u.color); grd.addColorStop(1, shade(u.color, -42));
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.moveTo(-11, 20); ctx.quadraticCurveTo(-14, -2, -8, -12); ctx.lineTo(8, -12);
  ctx.quadraticCurveTo(14, -2, 11, 20); ctx.quadraticCurveTo(0, 15, -11, 20); ctx.closePath(); ctx.fill();
  ctx.lineWidth = 4.4; ctx.strokeStyle = 'rgba(18,12,20,.9)'; ctx.stroke();      // dark rim
  ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(255,246,220,.95)'; ctx.stroke();   // bright outline: readable at thumbnail size
  ctx.fillStyle = u.accent; ctx.fillRect(-8, 2, 16, 3.4);           // sash
  ctx.fillStyle = 'rgba(255,255,255,.85)'; ctx.fillRect(-2.4, 1.4, 4.8, 4.6); // buckle
  // head
  ctx.fillStyle = u.glyph === 'wraith' ? '#cfe8ef' : u.glyph === 'brute' ? '#9a8a76' : '#f0c297';
  ctx.beginPath(); ctx.arc(0, -19, 8.6, 0, 7); ctx.fill();
  ctx.lineWidth = 1.8; ctx.strokeStyle = 'rgba(255,246,220,.9)'; ctx.stroke();
  ctx.fillStyle = '#26202a';
  ctx.beginPath(); ctx.arc(3.2, -19.5, 1.5, 0, 7); ctx.fill();      // eye
  if (u.glyph === 'wraith') { ctx.fillStyle = '#7ef0ff'; ctx.beginPath(); ctx.arc(3.2, -19.5, 2.1, 0, 7); ctx.fill(); }
  drawGear(ctx, u);
  // class badge: letter medallion so every class reads at thumbnail size
  if (s >= 0.85) {
    const BADGE = { knight: 'K', archer: 'A', mage: 'M', cleric: '+', lancer: 'L', rogue: 'R', raider: '!', brute: 'B', wraith: 'W', cultist: 'C', tyrant: '★' };
    ctx.save(); ctx.translate(17, 14); ctx.scale(f, 1); // un-flip so the letter is never mirrored
    ctx.beginPath(); ctx.arc(0, 0, 9.5, 0, 7);
    ctx.fillStyle = '#1c1626'; ctx.fill();
    ctx.lineWidth = 2.6; ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff5a4e'; ctx.stroke();
    ctx.font = '900 12px Georgia, serif'; ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(BADGE[u.glyph] || '?', 0, 0.5);
    ctx.restore();
  }
  ctx.restore();
  if (o.flash) { ctx.globalAlpha = o.flash; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(px, py - 4, 24 * s, 0, 7); ctx.fill(); ctx.globalAlpha = 1; }
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt)), g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt)), b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}
function drawGear(ctx, u) {
  ctx.lineCap = 'round';
  const g = u.glyph;
  if (g === 'knight' || g === 'tyrant') {
    ctx.fillStyle = g === 'tyrant' ? '#3a2028' : '#c8d2de';
    ctx.beginPath(); ctx.arc(0, -20, 9.4, Math.PI, 0); ctx.fill(); ctx.fillRect(-9.4, -21, 18.8, 4);
    if (g === 'tyrant') { // horns + crown
      ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3.4;
      ctx.beginPath(); ctx.moveTo(-8, -25); ctx.quadraticCurveTo(-16, -30, -15, -38); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(8, -25); ctx.quadraticCurveTo(16, -30, 15, -38); ctx.stroke();
      ctx.fillStyle = '#ffb347'; ctx.fillRect(-6, -31, 12, 5);
    } else { ctx.fillStyle = u.accent; ctx.beginPath(); ctx.moveTo(0, -30); ctx.quadraticCurveTo(9, -26, 7, -18); ctx.quadraticCurveTo(3, -23, 0, -24); ctx.closePath(); ctx.fill(); }
    // shield + sword
    ctx.fillStyle = shade(u.color, 26); rr(ctx, -22, -10, 16, 23, 6); ctx.fill();
    ctx.strokeStyle = u.accent; ctx.lineWidth = 2.6; rr(ctx, -22, -10, 16, 23, 6); ctx.stroke();
    ctx.fillStyle = u.accent; ctx.beginPath(); ctx.arc(-14, 1.5, 4.4, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8eef4'; ctx.lineWidth = 4.8;
    ctx.beginPath(); ctx.moveTo(11, 3); ctx.lineTo(26, -21); ctx.stroke();
    ctx.fillStyle = '#e8eef4'; ctx.beginPath(); ctx.moveTo(26, -21); ctx.lineTo(31, -27); ctx.lineTo(29, -18); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(8, 5); ctx.lineTo(12, 0); ctx.stroke();
  } else if (g === 'archer') {
    ctx.fillStyle = shade(u.color, -18);
    ctx.beginPath(); ctx.arc(-1, -20, 10, Math.PI * 0.9, Math.PI * 2.05); ctx.quadraticCurveTo(6, -13, 2, -12); ctx.lineTo(-7, -12); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(13, -4, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.2;
    const ex = 13 + Math.cos(1.25) * 19, ey = Math.sin(1.25) * 19;
    ctx.beginPath(); ctx.moveTo(ex, -4 - ey); ctx.lineTo(6, -4); ctx.lineTo(ex, -4 + ey); ctx.stroke();
    ctx.strokeStyle = '#d8c9a8'; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.moveTo(2, -4); ctx.lineTo(30, -4); ctx.stroke(); ctx.fillStyle = '#e8eef4'; ctx.beginPath(); ctx.moveTo(30, -4); ctx.lineTo(24, -8); ctx.lineTo(24, 0); ctx.closePath(); ctx.fill();
  } else if (g === 'mage' || g === 'cultist') {
    ctx.fillStyle = shade(u.color, -24);
    ctx.beginPath(); ctx.moveTo(-12, -24); ctx.lineTo(3, -42); ctx.lineTo(12, -24); ctx.closePath(); ctx.fill();
    ctx.fillStyle = u.accent; ctx.fillRect(-13, -26, 26, 4);
    ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(14, 17); ctx.lineTo(18, -26); ctx.stroke();
    ctx.shadowColor = u.accent; ctx.shadowBlur = 16; ctx.fillStyle = u.accent;
    ctx.beginPath(); ctx.arc(18.5, -31, 7.4, 0, 7); ctx.fill(); ctx.shadowBlur = 0;
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(16, -33.5, 2.4, 0, 7); ctx.fill();
  } else if (g === 'cleric') {
    ctx.fillStyle = 'rgba(240,246,250,.92)';
    ctx.beginPath(); ctx.arc(0, -20, 10.4, Math.PI, 0); ctx.quadraticCurveTo(11, -8, 8, -4); ctx.lineTo(-8, -4); ctx.quadraticCurveTo(-11, -8, -10.4, -20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#8a6a3a'; ctx.lineWidth = 4.2;
    ctx.beginPath(); ctx.moveTo(14, 17); ctx.lineTo(16, -20); ctx.stroke();
    ctx.strokeStyle = u.accent; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(16, -32); ctx.lineTo(16, -16); ctx.moveTo(8, -25); ctx.lineTo(24, -25); ctx.stroke();
  } else if (g === 'lancer') {
    ctx.fillStyle = '#d8dee8'; ctx.beginPath(); ctx.arc(0, -20, 9.4, Math.PI, 0); ctx.fill(); ctx.fillRect(-9.4, -21, 18.8, 4);
    ctx.strokeStyle = u.accent; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(-2, -29); ctx.quadraticCurveTo(-14, -30, -18, -20); ctx.stroke();
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(-10, 16); ctx.lineTo(29, -23); ctx.stroke();
    ctx.fillStyle = '#e8eef4'; ctx.beginPath(); ctx.moveTo(29, -23); ctx.lineTo(38, -32); ctx.lineTo(33, -18); ctx.closePath(); ctx.fill();
    ctx.fillStyle = u.color; ctx.beginPath(); ctx.moveTo(18, -12); ctx.lineTo(27, -17); ctx.lineTo(20, -6); ctx.closePath(); ctx.fill();
  } else if (g === 'rogue' || g === 'wraith') {
    ctx.fillStyle = shade(u.color, -16);
    ctx.beginPath(); ctx.arc(-1, -20, 10.4, Math.PI * 0.85, Math.PI * 2.1); ctx.quadraticCurveTo(7, -12, 3, -11); ctx.lineTo(-8, -11); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(16,14,22,.85)'; ctx.fillRect(-2, -16.5, 11, 4.6); // mask
    ctx.strokeStyle = '#dfe8ee'; ctx.lineWidth = 3.8;
    ctx.beginPath(); ctx.moveTo(10, 5); ctx.lineTo(25, -9); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-10, 7); ctx.lineTo(-23, -5); ctx.stroke();
  } else if (g === 'raider') {
    ctx.fillStyle = '#4a3423'; ctx.beginPath(); ctx.arc(0, -21, 9.6, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-8, -24); ctx.quadraticCurveTo(-14, -26, -14, -31); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, -24); ctx.quadraticCurveTo(14, -26, 14, -31); ctx.stroke();
    ctx.strokeStyle = '#6a4a2a'; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.moveTo(10, 9); ctx.lineTo(21, -17); ctx.stroke();
    ctx.fillStyle = '#c8d2de'; ctx.beginPath(); ctx.moveTo(21, -17); ctx.quadraticCurveTo(35, -15, 32, -1); ctx.quadraticCurveTo(25, -5, 20, -5); ctx.closePath(); ctx.fill();
  } else if (g === 'brute') {
    ctx.fillStyle = '#57504a'; rr(ctx, -15, -13, 30, 12, 6); ctx.fill(); // pauldrons
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 5.2;
    ctx.beginPath(); ctx.moveTo(12, 11); ctx.lineTo(24, -19); ctx.stroke();
    ctx.fillStyle = '#8d8574'; rr(ctx, 15, -33, 19, 17, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,.45)'; ctx.lineWidth = 2; rr(ctx, 15, -33, 19, 17, 3); ctx.stroke();
  }
}

function drawUnit(ctx, st, u, t) {
  const anim = st.animPos.get(u.uid);
  const px = anim ? anim.x : cx(u.x), py = anim ? anim.y : cy(u.y);
  const active = st.battle && st.battle.activeUid === u.uid;
  if (active && u.alive) {
    const pulse = 0.5 + Math.sin(t * 5) * 0.5;
    const glow = ctx.createRadialGradient(px, py, 6, px, py, 74);
    glow.addColorStop(0, `rgba(255,209,102,${0.34 + pulse * 0.14})`); glow.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(px, py, 74, 0, 7); ctx.fill();
    ctx.strokeStyle = `rgba(255,209,102,${0.65 + pulse * 0.35})`; ctx.lineWidth = 4.4;
    ctx.beginPath(); ctx.ellipse(px, py + 21, 23 + pulse * 3, 9 + pulse, 0, 0, 7); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    const ay = py - 66 + Math.sin(t * 5) * 4;
    ctx.beginPath(); ctx.moveTo(px - 9, ay); ctx.lineTo(px + 9, ay); ctx.lineTo(px, ay + 12); ctx.closePath(); ctx.fill();
  }
  if (st.inspectUid === u.uid) {
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.4; ctx.setLineDash([6, 5]);
    ctx.beginPath(); ctx.ellipse(px, py + 21, 24, 10, 0, 0, 7); ctx.stroke(); ctx.setLineDash([]);
  }
  drawUnitFigure(ctx, u, px, py - 2, 1.17, t, { flash: st.flashUnit.get(u.uid) || 0, squash: anim && anim.squash ? anim.squash : 1 });
  if (!u.alive) return;
  // HP bar + numbers: readable at thumbnail size
  const w = 50, pct = Math.max(0, u.hp / u.maxhp);
  ctx.fillStyle = 'rgba(8,6,10,.82)'; rr(ctx, px - w / 2 - 1.5, py - 44, w + 3, 10, 4); ctx.fill();
  ctx.fillStyle = pct > 0.5 ? '#5ee06e' : pct > 0.28 ? '#ffc93c' : '#ff5a4e';
  if (pct > 0) { rr(ctx, px - w / 2, py - 42.5, w * pct, 7, 3); ctx.fill(); }
  text(ctx, `${u.hp}`, px, py - 52, 16, '#ffffff', 'center', 900);
  if (u.poison > 0) text(ctx, '☠', px + 26, py - 38, 15, '#9dff57', 'center', 900);
  if (u.guard) text(ctx, '⛨', px - 26, py - 38, 15, '#9fd8ff', 'center', 900);
  if (u.boss) text(ctx, '★', px, py - 66, 17, '#ffd166', 'center', 900);
}

// ---- battle screen ---------------------------------------------------------
export function drawBattle(ctx, st, t) {
  const b = st.battle;
  bgGradient(ctx, t);
  drawTopBar(ctx, st, t);
  drawTurnOrder(ctx, st, t);
  const [sx, sy] = st.juice.offset();
  ctx.save(); ctx.translate(sx, sy);
  // board frame
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#241c2c'; rr(ctx, BX - 7, BY - 7, W * TILE + 14, H * TILE + 14, 14); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,209,102,.5)'; ctx.lineWidth = 2; rr(ctx, BX - 7, BY - 7, W * TILE + 14, H * TILE + 14, 14); ctx.stroke();
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(ctx, b, x, y, t);
  drawHighlights(ctx, st, t);
  const sorted = [...b.units].filter(u => u.alive).sort((a, c) => a.y - c.y);
  for (const u of sorted) drawUnit(ctx, st, u, t);
  drawCursor(ctx, st, t);
  ctx.restore();
  st.juice.draw(ctx);
  drawSidePanel(ctx, st, t);
  drawBottomBar(ctx, st, t);
  if (st.banner) drawBanner(ctx, st, t);
  if (st.screen === 'help') drawHelp(ctx, st);
  if (st.paused) drawPause(ctx, st);
  if (st.levelQueue && st.levelQueue.length && st.screen === 'battle') drawLevelChoice(ctx, st);
  if (b.over && st.showEnd) drawEnd(ctx, st, t);
}

function bgGradient(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#1c1626'); g.addColorStop(0.55, '#2a1e2e'); g.addColorStop(1, '#171020');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  const glow = ctx.createRadialGradient(460, 420, 60, 460, 420, 720);
  glow.addColorStop(0, 'rgba(255,140,60,.14)'); glow.addColorStop(1, 'rgba(255,140,60,0)');
  ctx.fillStyle = glow; ctx.fillRect(0, 0, 1280, 800);
}

function drawTopBar(ctx, st, t) {
  const b = st.battle;
  panel(ctx, 10, 8, 1260, 52, 'rgba(22,17,32,.94)');
  text(ctx, '⚑ EMBER BANNER', 24, 34, 30, '#ffd166', 'left', 900);
  text(ctx, b.map.title, 332, 25, 17, '#f3e9d2', 'left', 700);
  text(ctx, 'Objective: ' + b.map.objectiveText, 332, 46, 15, '#ffb98a', 'left', 600);
  const mins = Math.floor(st.battleTime / 60), secs = Math.floor(st.battleTime % 60);
  text(ctx, `Round ${b.round}   ⏱ ${mins}:${String(secs).padStart(2, '0')}   Par ${b.map.par}`, 880, 25, 16, '#cfe8ff', 'center', 700);
  text(ctx, `Score ${Math.round(st.displayScore)}    Gold ${st.campaign.gold + b.goldEarned}g`, 880, 46, 15, '#ffe9a8', 'center', 700);
  st.buttons = st.buttons.filter(btn => btn.zone !== 'top');
  topButton(ctx, st, 1096, '⏸', 'pause'); topButton(ctx, st, 1144, st.sound.muted ? '🔇' : '🔊', 'mute'); topButton(ctx, st, 1192, '?', 'help');
}
function topButton(ctx, st, x, label, id) {
  const hov = st.mouse.x >= x && st.mouse.x <= x + 40 && st.mouse.y >= 14 && st.mouse.y <= 54;
  rr(ctx, x, 14, 40, 40, 9); ctx.fillStyle = hov ? '#4a3860' : '#322748'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,.5)'; ctx.stroke();
  text(ctx, label, x + 20, 35, 19, '#fff3d6', 'center', 900);
  st.buttons.push({ id, x, y: 14, w: 40, h: 40, zone: 'top' });
}

function drawTurnOrder(ctx, st, t) {
  const b = st.battle;
  panel(ctx, 10, 66, 1260, 48, 'rgba(22,17,32,.9)');
  text(ctx, 'TURN ORDER', 22, 90, 15.5, '#ffd166', 'left', 900);
  const order = [];
  const seen = new Set();
  for (const uid of b.queue) { const u = b.units.find(x => x.uid === uid); if (u && u.alive && !seen.has(uid)) { order.push(u); seen.add(uid); } }
  for (const u of [...b.units].filter(u => u.alive && !seen.has(u.uid)).sort((a, c) => c.spd - a.spd)) order.push(u);
  let x = 128;
  order.slice(0, 17).forEach((u, i) => {
    const active = u.uid === b.activeUid;
    const wdt = active ? 126 : 56;
    if (x + wdt > 1258) return;
    rr(ctx, x, 72, wdt, 36, 9);
    ctx.fillStyle = active ? (u.side === 'hero' ? '#3574c8' : '#c03a30') : u.acted ? 'rgba(50,44,66,.55)' : '#322748';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : u.side === 'hero' ? 'rgba(87,182,255,.65)' : 'rgba(255,90,78,.65)';
    ctx.lineWidth = active ? 2.6 : 1.4; ctx.stroke();
    drawUnitFigure(ctx, u, x + 20, 94, u.glyph === 'tyrant' ? 0.36 : u.boss ? 0.42 : 0.52, t, { still: true });
    if (active) text(ctx, u.name.replace('Ser ','').replace('Sister ','').split(' ')[0], x + 40, 90, 16.5, '#ffffff', 'left', 800);
    else text(ctx, `${u.spd}`, x + 42, 90, 13, '#d8d2e8', 'center', 800);
    if (i === 0) text(ctx, '▶', x - 9, 90, 13, '#ffd166', 'center', 900);
    x += wdt + 7;
  });
}

function drawHighlights(ctx, st, t) {
  const b = st.battle, u = activeUnit(b);
  const pulse = 0.5 + Math.sin(t * 4.5) * 0.5;
  if (st.phase === 'deploy' && st.deployZone) {
    for (const k of st.deployZone) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = `rgba(60,220,120,${0.34 + pulse * 0.12})`;
      rr(ctx, tileX(x) + 2, tileY(y) + 2, TILE - 4, TILE - 4, 8); ctx.fill();
      ctx.strokeStyle = '#8dffab'; ctx.lineWidth = 2.4; ctx.stroke();
    }
    if (st.deploySel) {
      const sel = b.units.find(v => v.uid === st.deploySel);
      if (sel) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 3.6; ctx.beginPath(); ctx.ellipse(cx(sel.x), cy(sel.y) + 21, 25, 10, 0, 0, 7); ctx.stroke(); }
    }
  }
  if (st.showDanger && st.danger) {
    for (const k of st.danger) {
      const [x, y] = k.split(',').map(Number);
      ctx.fillStyle = 'rgba(255,47,150,.24)'; ctx.fillRect(tileX(x) + 1, tileY(y) + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(255,80,180,.65)'; ctx.lineWidth = 1.6; ctx.setLineDash([5, 4]);
      ctx.strokeRect(tileX(x) + 2.5, tileY(y) + 2.5, TILE - 5, TILE - 5); ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(255,120,205,.95)';
      ctx.beginPath(); ctx.arc(tileX(x) + 10, tileY(y) + 10, 3.4, 0, 7); ctx.fill();
    }
  }
  if (st.phase === 'move' && st.reach && u && u.side === 'hero') {
    for (const n of st.reach.values()) {
      ctx.fillStyle = `rgba(25,135,255,${0.66 + pulse * 0.14})`;
      rr(ctx, tileX(n.x) + 2, tileY(n.y) + 2, TILE - 4, TILE - 4, 8); ctx.fill();
      ctx.strokeStyle = 'rgba(220,242,255,.95)'; ctx.lineWidth = 2.4; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,.9)';
      ctx.beginPath(); ctx.arc(cx(n.x), cy(n.y), 3.2, 0, 7); ctx.fill();
    }
    // attack reach from anywhere reachable (red rim) — the classic tactics read
    if (st.threatTiles) for (const k of st.threatTiles) {
      const [x, y] = k.split(',').map(Number);
      if (st.reach.has(k)) continue;
      ctx.fillStyle = `rgba(255,45,35,${0.48 + pulse * 0.12})`; rr(ctx, tileX(x) + 3, tileY(y) + 3, TILE - 6, TILE - 6, 8); ctx.fill();
      ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 2;
      const px2 = tileX(x), py2 = tileY(y);
      ctx.beginPath(); ctx.moveTo(px2 + 5, py2 + 14); ctx.lineTo(px2 + 5, py2 + 5); ctx.lineTo(px2 + 14, py2 + 5); ctx.stroke();
    }
  }
  if ((st.phase === 'action' || st.phase === 'ability') && st.actionTiles) {
    for (const tile of st.actionTiles) {
      const foe = b.units.find(x => x.alive && x.x === tile.x && x.y === tile.y);
      const hot = foe && ((st.phase === 'action' && foe.side === 'enemy') || (st.phase === 'ability' && foe.side !== u.side) || (st.abilityMode === 'mend' && foe.side === 'hero'));
      ctx.fillStyle = hot ? `rgba(255,60,45,${0.55 + pulse * 0.2})` : 'rgba(255,140,60,.30)';
      rr(ctx, tileX(tile.x) + 2, tileY(tile.y) + 2, TILE - 4, TILE - 4, 8); ctx.fill();
      ctx.strokeStyle = hot ? '#ffb0a0' : 'rgba(255,190,120,.9)'; ctx.lineWidth = hot ? 3 : 2; ctx.stroke();
      if (hot) { // reticle
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.2;
        const mx = cx(tile.x), my = cy(tile.y), r = 21 + pulse * 3;
        for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
          ctx.beginPath(); ctx.moveTo(mx + dx * r, my + dy * r - dy * 9); ctx.lineTo(mx + dx * r, my + dy * r); ctx.lineTo(mx + dx * r - dx * 9, my + dy * r); ctx.stroke();
        }
      }
    }
  }
  if (st.forecastTarget && st.forecastTarget.alive) {
    const tx = cx(st.forecastTarget.x), ty = cy(st.forecastTarget.y), r = 30 + pulse * 4;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.6;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath(); ctx.moveTo(tx + dx * r, ty + dy * r - dy * 13); ctx.lineTo(tx + dx * r, ty + dy * r); ctx.lineTo(tx + dx * r - dx * 13, ty + dy * r); ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(255,80,64,.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath(); ctx.arc(tx, ty, r - 6, 0, 7); ctx.stroke();
  }
  if (st.hoverPath && st.hoverPath.length > 1) {
    ctx.fillStyle = '#ffffff';
    for (const p of st.hoverPath) { ctx.beginPath(); ctx.arc(cx(p.x), cy(p.y), 4.6, 0, 7); ctx.fill(); }
    ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 3; ctx.setLineDash([2, 8]);
    ctx.beginPath(); st.hoverPath.forEach((p, i) => i ? ctx.lineTo(cx(p.x), cy(p.y)) : ctx.moveTo(cx(p.x), cy(p.y))); ctx.stroke(); ctx.setLineDash([]);
  }
}

function drawCursor(ctx, st, t) {
  if (!st.cursor) return;
  const px = tileX(st.cursor.x), py = tileY(st.cursor.y), p = Math.sin(t * 6) * 2;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3;
  for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
    const x0 = px + dx * TILE, y0 = py + dy * TILE, ix = dx ? -1 : 1, iy = dy ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(x0 + ix * (4 - p), y0 + iy * 16); ctx.lineTo(x0 + ix * (4 - p), y0 + iy * (4 - p)); ctx.lineTo(x0 + ix * 16, y0 + iy * (4 - p));
    ctx.stroke();
  }
}

function unitCard(ctx, st, u, x, y, w, title) {
  panel(ctx, x, y, w, 148, u.side === 'hero' ? 'rgba(26,34,54,.94)' : 'rgba(54,26,30,.94)');
  text(ctx, title, x + 14, y + 17, 12.5, '#ffd166', 'left', 900);
  drawUnitFigure(ctx, u, x + 42, y + 74, u.glyph === 'tyrant' ? 0.7 : u.boss ? 0.82 : u.glyph === 'brute' ? 0.88 : 1.05, st.t, { still: true });
  text(ctx, u.name, x + 78, y + 42, 20, '#ffffff', 'left', 900);
  text(ctx, `${u.cls} · Lv ${u.level} · ${u.weapon}`, x + 78, y + 64, 13.5, '#d8d2e8', 'left', 600);
  const pct = Math.max(0, u.hp / u.maxhp);
  ctx.fillStyle = 'rgba(0,0,0,.6)'; rr(ctx, x + 78, y + 76, w - 94, 15, 6); ctx.fill();
  ctx.fillStyle = pct > 0.5 ? '#5ee06e' : pct > 0.28 ? '#ffc93c' : '#ff5a4e';
  if (pct > 0) { rr(ctx, x + 79.5, y + 77.5, (w - 97) * pct, 12, 5); ctx.fill(); }
  text(ctx, `HP ${u.hp}/${u.maxhp}`, x + 78 + (w - 94) / 2, y + 84, 13, '#ffffff', 'center', 900);
  text(ctx, `ATK ${u.atk}  DEF ${u.def}  SPD ${u.spd}  MOVE ${u.move}`, x + 14, y + 112, 14.5, '#f3e9d2', 'left', 700);
  text(ctx, `Range ${u.rMin}-${u.rMax}  HIT ${u.hit}  CRIT ${u.crit}%${u.poison ? '  ☠ poisoned' : ''}${u.guard ? '  ⛨ guarding' : ''}`, x + 14, y + 133, 13.5, '#bdb4d4', 'left', 600);
  if (u.side === 'hero') {
    ctx.fillStyle = 'rgba(0,0,0,.55)'; rr(ctx, x + w - 104, y + 122, 90, 8, 4); ctx.fill();
    ctx.fillStyle = '#57b6ff'; if (u.xp > 0) { rr(ctx, x + w - 103, y + 123, 88 * Math.min(1, u.xp / 100), 6, 3); ctx.fill(); }
    text(ctx, `XP ${u.xp}/100`, x + w - 59, y + 110, 12, '#9fd8ff', 'center', 700);
  }
}

function drawSidePanel(ctx, st, t) {
  const b = st.battle, x = 928, w = 336;
  st.buttons = st.buttons.filter(btn => btn.zone !== 'side');
  const u = activeUnit(b);
  const inspect = b.units.find(v => v.uid === st.inspectUid && v.alive);
  let y = BY;
  if (inspect && inspect.uid !== (u && u.uid)) { unitCard(ctx, st, inspect, x, y, w, inspect.side === 'hero' ? 'ALLY' : 'ENEMY — inspect'); y += 158; }
  else if (u) { unitCard(ctx, st, u, x, y, w, u.side === 'hero' ? '▶ YOUR TURN' : 'ENEMY TURN'); y += 158; }
  // forecast / ability / terrain box
  panel(ctx, x, y, w, 176);
  if (st.phase === 'deploy') {
    text(ctx, '⚑ DEPLOYMENT', x + 14, y + 22, 17, '#8dffab', 'left', 900);
    wrap(ctx, 'Green tiles are your deployment zone. Click a hero, then click a green tile to move or swap places. Arrange the banner, then begin!', x + 14, y + 52, w - 28, 14.5, '#f3e9d2', 20);
    text(ctx, 'Begin: button below, Space, or B', x + 14, y + 138, 14, '#ffd166', 'left', 800);
  } else if (st.forecast && st.forecastTarget) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.6; rr(ctx, x + 1.5, y + 1.5, w - 3, 173, 12); ctx.stroke();
    const f = st.forecast, d = st.forecastTarget;
    text(ctx, '⚔ COMBAT FORECAST', x + 14, y + 20, 15, '#ffd166', 'left', 900);
    text(ctx, `${u.name} → ${d.name}`, x + 14, y + 44, 15.5, '#ffffff', 'left', 800);
    text(ctx, `Damage ${f.dmg}${f.kill ? '  ☠ LETHAL' : ''}`, x + 14, y + 70, 29, f.kill ? '#ff8a75' : '#ffe9a8', 'left', 900);
    text(ctx, `Hit ${f.hit}%    Crit ${f.crit}%`, x + 14, y + 96, 16, '#cfe8ff', 'left', 700);
    if (f.counter) text(ctx, `Counter: ${f.counter.dmg} dmg · ${f.counter.hit}% hit${f.counterKill ? '  ☠ DANGER' : ''}`, x + 14, y + 120, 14.5, '#ff9d8a', 'left', 700);
    else text(ctx, 'No counterattack', x + 14, y + 120, 14.5, '#9fe8a8', 'left', 700);
    text(ctx, st.phase === 'move' ? 'Best-tile forecast — click a blue tile to move' : 'Click the target again (or Enter) to strike', x + 14, y + 144, 12.5, '#bdb4d4', 'left', 600);
    text(ctx, '■ blue = move    ■ red = attack reach    ■ pink = danger', x + 14, y + 163, 12.5, '#9fd8ff', 'left', 700);
  } else if (u && u.side === 'hero' && u.ability) {
    text(ctx, `★ ${u.ability.name}${u.cd > 0 ? `  (cooldown ${u.cd})` : '  READY'}`, x + 14, y + 20, 15, u.cd > 0 ? '#8d84a8' : '#ffd166', 'left', 900);
    wrap(ctx, u.ability.desc, x + 14, y + 44, w - 28, 14, '#f3e9d2', 19);
    const tile = st.cursor ? terrainAt(b, st.cursor.x, st.cursor.y) : null;
    if (tile) {
      text(ctx, `Terrain: ${tile.name}`, x + 14, y + 108, 14.5, '#9fe8a8', 'left', 800);
      text(ctx, tile.cost >= 99 ? 'Impassable' : `Move cost ${tile.cost} · Evade +${tile.evade} · DEF +${tile.def}${tile.range ? ' · +1 range' : ''}${tile.heal ? ' · heals 6' : ''}`, x + 14, y + 130, 13, '#bdb4d4', 'left', 600);
    }
    text(ctx, st.phase === 'move' ? 'Blue = move · Red rim = attack reach' : 'Choose a target, ability, or Wait', x + 14, y + 154, 13, '#8d84a8', 'left', 600);
  } else {
    text(ctx, 'The enemy is moving…', x + 14, y + 24, 16, '#ff9d8a', 'left', 800);
    wrap(ctx, 'Watch the turn order above. Pink tiles (G) show where enemies can strike next.', x + 14, y + 52, w - 28, 14, '#f3e9d2', 19);
  }
  y += 186;
  // battle log
  panel(ctx, x, y, w, BY + H * TILE - y);
  text(ctx, 'BATTLE LOG', x + 14, y + 17, 12.5, '#ffd166', 'left', 900);
  const lines = b.log.slice(-7);
  lines.forEach((s, i) => wrap(ctx, '· ' + s, x + 14, y + 40 + i * 21, w - 26, 13, i === lines.length - 1 ? '#ffffff' : '#a99fc2', 17));
}

function drawBottomBar(ctx, st, t) {
  const b = st.battle, u = activeUnit(b);
  panel(ctx, 10, 746, 1260, 46, 'rgba(22,17,32,.94)');
  st.buttons = st.buttons.filter(btn => btn.zone !== 'bottom');
  const heroTurn = u && u.side === 'hero' && !st.animating && !b.over;
  const defs = st.phase === 'deploy'
    ? [
        ['begin', '⚔ Begin battle [Space]', true],
        ['danger', st.showDanger ? '◉ Danger zone ON [G]' : '◎ Danger zone [G]', true],
      ]
    : [
        ['ability', u && u.ability ? `★ ${u.ability.name} [Q]` : '★ Ability [Q]', heroTurn && st.phase === 'action' && u.cd === 0],
        ['undo', '↩ Undo [U]', heroTurn && st.phase === 'action'],
        ['potion', `🧪 Draught ×${st.campaign.potions} [F]`, heroTurn && st.campaign.potions > 0 && u.hp < u.maxhp],
        ['danger', st.showDanger ? '◉ Danger ON [G]' : '◎ Danger [G]', true],
        ['ff', (st.ffToggle || st.ffHeld) ? '⏩ Enemy 2× ON' : '⏩ Enemy 2× [hold Space]', true],
        ['wait', '⏭ Wait [E]', heroTurn],
      ];
  let x = 22;
  for (const [id, label, enabled] of defs) {
    ctx.font = '700 15px Georgia, serif';
    const wdt = ctx.measureText(label).width + 34;
    const hov = enabled && st.mouse.x >= x && st.mouse.x <= x + wdt && st.mouse.y >= 754 && st.mouse.y <= 786;
    rr(ctx, x, 754, wdt, 32, 9);
    ctx.fillStyle = !enabled ? 'rgba(50,44,66,.5)' : hov ? '#6a4a8e' : id === 'wait' ? '#8e5a2e' : '#43335e';
    ctx.fill();
    ctx.strokeStyle = enabled ? 'rgba(255,209,102,.65)' : 'rgba(255,255,255,.12)'; ctx.stroke();
    text(ctx, label, x + wdt / 2, 771, 15, enabled ? '#fff3d6' : '#6e6488', 'center', 700);
    if (enabled) st.buttons.push({ id, x, y: 754, w: wdt, h: 32, zone: 'bottom' });
    x += wdt + 12;
  }
  text(ctx, st.phase === 'deploy' ? 'Click hero → green tile to swap' : 'WASD+Enter · Tab inspect · H help', 1252, 771, 13.5, '#8d84a8', 'right', 600);
}

function drawBanner(ctx, st, t) {
  const a = Math.min(1, st.banner.life * 4) * Math.min(1, (st.banner.max - st.banner.life) * 3);
  ctx.save(); ctx.globalAlpha = a;
  const g = ctx.createLinearGradient(0, 330, 1280, 330);
  g.addColorStop(0, 'rgba(20,12,28,0)'); g.addColorStop(0.22, 'rgba(20,12,28,.88)'); g.addColorStop(0.78, 'rgba(20,12,28,.88)'); g.addColorStop(1, 'rgba(20,12,28,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 322, 1280, 96);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(240, 330, 800, 2.5); ctx.fillRect(240, 408, 800, 2.5);
  text(ctx, st.banner.title, 640, 358, 44, '#fff3d6', 'center', 900);
  if (st.banner.sub) text(ctx, st.banner.sub, 640, 392, 18, '#ffb98a', 'center', 700);
  ctx.restore();
}

// ---- other screens ---------------------------------------------------------
export function drawTitle(ctx, st, t) {
  // painted dusk battlefield backdrop
  const g = ctx.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#241832'); g.addColorStop(0.45, '#5c2e3e'); g.addColorStop(0.72, '#c96a3a'); g.addColorStop(1, '#2a1a24');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1280, 800);
  ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(640, 470, 92, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,180,90,.35)'; ctx.beginPath(); ctx.arc(640, 470, 150, 0, 7); ctx.fill();
  ctx.fillStyle = '#33222e';
  ctx.beginPath(); ctx.moveTo(0, 520); ctx.lineTo(240, 400); ctx.lineTo(470, 500); ctx.lineTo(700, 420); ctx.lineTo(960, 510); ctx.lineTo(1280, 410); ctx.lineTo(1280, 800); ctx.lineTo(0, 800); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#1e1420';
  ctx.beginPath(); ctx.moveTo(0, 620); ctx.quadraticCurveTo(420, 540, 780, 610); ctx.quadraticCurveTo(1080, 660, 1280, 600); ctx.lineTo(1280, 800); ctx.lineTo(0, 800); ctx.closePath(); ctx.fill();
  // banner pole + heroes silhouettes
  ctx.fillStyle = '#120c16'; ctx.fillRect(636, 300, 7, 330);
  const wav = Math.sin(t * 3.2) * 7;
  const bg = ctx.createLinearGradient(643, 300, 830, 380);
  bg.addColorStop(0, '#e2583e'); bg.addColorStop(1, '#ffb347');
  ctx.fillStyle = bg;
  ctx.beginPath(); ctx.moveTo(643, 302); ctx.quadraticCurveTo(740, 292 + wav, 836, 322 + wav);
  ctx.quadraticCurveTo(740, 356 + wav, 643, 372); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(712, 334 + wav * 0.4, 17, 0, 7); ctx.fill();
  ctx.fillStyle = '#e2583e'; ctx.beginPath(); ctx.arc(712, 334 + wav * 0.4, 9, 0, 7); ctx.fill();
  const party = st.titleParty || [];
  party.forEach((u, i) => drawUnitFigure(ctx, u, 290 + i * 140, 706 + (i % 2) * 12, 1.35, t, {}));
  // title block
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 5;
  text(ctx, STORY.title, 640, 128, 96, '#fff3d6', 'center', 900);
  ctx.restore();
  text(ctx, '— ' + STORY.subtitle + ' —', 640, 188, 27, '#ffd166', 'center', 700);
  wrap(ctx, STORY.blurb, 340, 226, 600, 16.5, '#f3e9d2', 23);
  st.buttons = [];
  menuButton(ctx, st, 490, 528, 300, 54, st.campaign.unlocked > 0 || st.campaign.finished || st.score > 0 ? '▶  Continue Campaign' : '▶  Begin the Campaign', 'start', true);
  menuButton(ctx, st, 490, 594, 300, 46, 'How to Play', 'help', false);
  text(ctx, 'Turn-based tactics · 6 heroes · 5 battlefields · keyboard + mouse', 640, 774, 15, '#cbb8d8', 'center', 600);
  text(ctx, st.sound.muted ? '🔇 muted [M]' : '🔊 sound on [M]', 1240, 36, 15, '#f3e9d2', 'right', 700);
  st.juice.draw(ctx);
}
function menuButton(ctx, st, x, y, w, h, label, id, primary) {
  const hov = st.mouse.x >= x && st.mouse.x <= x + w && st.mouse.y >= y && st.mouse.y <= y + h;
  const scale = hov ? 1.045 : 1; // hover scale feedback with easing in the frame loop
  if (scale !== 1) { ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.scale(scale, scale); ctx.translate(-x - w / 2, -y - h / 2); }
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 12; ctx.shadowOffsetY = 4;
  rr(ctx, x, y, w, h, 13);
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (primary) { g.addColorStop(0, hov ? '#e87a4a' : '#d95f38'); g.addColorStop(1, hov ? '#b84a2a' : '#a03e24'); }
  else { g.addColorStop(0, hov ? '#4a3860' : '#382a4c'); g.addColorStop(1, '#2a1e3a'); }
  ctx.fillStyle = g; ctx.fill();
  ctx.shadowBlur = 0; ctx.strokeStyle = '#ffd166'; ctx.lineWidth = primary ? 2.4 : 1.5; ctx.stroke();
  ctx.restore();
  text(ctx, label, x + w / 2, y + h / 2 + 1, primary ? 22 : 18, '#fff6e0', 'center', 900);
  if (scale !== 1) ctx.restore();
  st.buttons.push({ id, x, y, w, h, zone: 'menu' });
}

export function drawCampaign(ctx, st, t) {
  bgGradient(ctx, t);
  text(ctx, '⚑ THE ASHEN VALE', 640, 52, 40, '#fff3d6', 'center', 900);
  text(ctx, `Gold ${st.campaign.gold}g    Score ${st.score}    Draughts ×${st.campaign.potions}`, 640, 90, 17, '#ffe9a8', 'center', 700);
  // winding path of chapter nodes
  const nodes = [[190, 560], [400, 400], [620, 520], [850, 360], [1080, 470]];
  ctx.strokeStyle = 'rgba(255,209,102,.55)'; ctx.lineWidth = 4; ctx.setLineDash([3, 13]); ctx.lineCap = 'round';
  ctx.beginPath(); nodes.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke(); ctx.setLineDash([]);
  st.buttons = [];
  MAPS.forEach((m, i) => {
    const [x, y] = nodes[i];
    const unlocked = i <= st.campaign.unlocked, done = i < st.campaign.unlocked || (i === 4 && st.campaign.finished);
    const hov = unlocked && Math.hypot(st.mouse.x - x, st.mouse.y - y) < 58;
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.6)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 5;
    ctx.beginPath(); ctx.arc(x, y, hov ? 56 : 50, 0, 7);
    const g = ctx.createRadialGradient(x - 14, y - 16, 8, x, y, 56);
    g.addColorStop(0, done ? '#7ac74f' : unlocked ? '#e87a4a' : '#4a4258');
    g.addColorStop(1, done ? '#3f7a2e' : unlocked ? '#a03e24' : '#2c2638');
    ctx.fillStyle = g; ctx.fill();
    ctx.shadowBlur = 0; ctx.strokeStyle = unlocked ? '#ffd166' : 'rgba(255,255,255,.18)'; ctx.lineWidth = 3; ctx.stroke();
    ctx.restore();
    text(ctx, done ? '✓' : unlocked ? `${i + 1}` : '🔒', x, y - 4, 34, '#ffffff', 'center', 900);
    text(ctx, m.place, x, y + 76, 18, unlocked ? '#fff3d6' : '#7a7092', 'center', 900);
    text(ctx, m.objective === 'rout' ? 'Rout the enemy' : m.objective === 'seize' ? 'Seize & hold' : m.objective === 'survive' ? 'Survive' : 'Slay the boss', x, y + 99, 13.5, '#bdb4d4', 'center', 600);
    if (unlocked) st.buttons.push({ id: 'map' + i, x: x - 56, y: y - 56, w: 112, h: 112, zone: 'menu' });
  });
  // party strip
  panel(ctx, 140, 648, 640, 118);
  text(ctx, 'YOUR BANNER', 162, 670, 13, '#ffd166', 'left', 900);
  (st.titleParty || []).forEach((u, i) => {
    const carry = st.campaign.heroes[u.kind] || {};
    drawUnitFigure(ctx, u, 200 + i * 100, 722, 0.95, t, { still: true });
    text(ctx, u.name.split(' ').slice(-1)[0], 200 + i * 100, 752, 13, '#f3e9d2', 'center', 700);
    text(ctx, `Lv ${carry.level || 1}`, 200 + i * 100, 688, 12.5, '#9fd8ff', 'center', 800);
  });
  menuButton(ctx, st, 820, 656, 300, 50, '🛒  War Camp Shop', 'shop', true);
  menuButton(ctx, st, 820, 716, 300, 44, '← Title', 'title', false);
  if (st.campaign.finished) text(ctx, '★ The Vale is free. Replay any chapter to raise your score! ★', 640, 128, 18, '#ffd166', 'center', 800);
  st.juice.draw(ctx);
}

export function drawShop(ctx, st, t) {
  bgGradient(ctx, t);
  text(ctx, '🛒 WAR CAMP', 640, 56, 42, '#fff3d6', 'center', 900);
  text(ctx, `Gold ${st.campaign.gold}g — spend it before the next battle`, 640, 96, 17, '#ffe9a8', 'center', 700);
  st.buttons = [];
  SHOP.forEach((item, i) => {
    const x = 150 + (i % 3) * 340, y = 140 + Math.floor(i / 3) * 220, w = 310, h = 196;
    const owned = st.campaign.bought.includes(item.id);
    const afford = st.campaign.gold >= item.price;
    panel(ctx, x, y, w, h, owned ? 'rgba(34,54,36,.94)' : 'rgba(28,22,42,.94)');
    text(ctx, item.name, x + w / 2, y + 36, 21, '#fff3d6', 'center', 900);
    wrap(ctx, item.desc, x + 24, y + 74, w - 48, 14.5, '#d8d2e8', 20);
    if (item.kind === 'potion') text(ctx, `Carrying ×${st.campaign.potions}`, x + w / 2, y + 122, 14, '#9fd8ff', 'center', 700);
    const label = owned ? '✓ Purchased' : `${item.price} gold`;
    const bx = x + 55, by = y + h - 56, bw = w - 110, bh = 40;
    const hov = !owned && afford && st.mouse.x >= bx && st.mouse.x <= bx + bw && st.mouse.y >= by && st.mouse.y <= by + bh;
    rr(ctx, bx, by, bw, bh, 10);
    ctx.fillStyle = owned ? '#3f7a2e' : !afford ? 'rgba(60,54,76,.6)' : hov ? '#e87a4a' : '#c65a34';
    ctx.fill(); ctx.strokeStyle = 'rgba(255,209,102,.6)'; ctx.stroke();
    text(ctx, label, bx + bw / 2, by + bh / 2 + 1, 17, owned || afford ? '#fff6e0' : '#8d84a8', 'center', 900);
    if (!owned && afford) st.buttons.push({ id: 'buy:' + item.id, x: bx, y: by, w: bw, h: bh, zone: 'menu' });
  });
  menuButton(ctx, st, 490, 612, 300, 52, '← Back to the Vale', 'campaign', true);
  if (st.shopMsg) text(ctx, st.shopMsg, 640, 700, 17, '#9fe8a8', 'center', 800);
  st.juice.draw(ctx);
}

function drawHelp(ctx, st) {
  ctx.fillStyle = 'rgba(10,7,16,.78)'; ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 240, 70, 800, 660, 'rgba(26,20,40,.98)');
  text(ctx, 'HOW TO PLAY', 640, 112, 36, '#ffd166', 'center', 900);
  const lines = [
    ['Goal', 'Win all 5 chapters: rout, seize & hold the Banner Point, survive, and slay two bosses.'],
    ['Turn order', 'Units act fastest-first (SPD). The bar at the top always shows who is next.'],
    ['Move', 'Blue tiles = where the active hero can move (terrain costs). Red rim = attack reach.'],
    ['Attack', 'After moving, click a red enemy to see the forecast — damage, hit %, crit %, counter. Click again to strike.'],
    ['Terrain', 'Forest/ruin = cover. High ground = +hit, +1 range. Wayfort heals. Water & walls block. Roads are fast.'],
    ['Abilities', 'Each hero has a signature ability [Q]: Shield Wall, Thorn Volley, Ember Nova, Tide Mend, Gale Charge, Venom Strike.'],
    ['Danger zone', 'Press G to see every tile enemies can hit next turn (pink).'],
    ['Deploy', 'Before each battle, click a hero then a green tile to rearrange your formation. Space begins.'],
    ['Undo', 'Moved somewhere silly? Undo [U] before you act. Hold Space (or the 2x button) to fast-forward enemy turns.'],
    ['Growth', 'Earn XP, level up, choose a boon, spend gold in the War Camp between chapters.'],
    ['Keys', 'WASD/arrows cursor · Enter confirm · Esc cancel · Tab inspect · E end turn · Q ability · F draught · U undo · G danger · hold Space fast-forward · P pause · M mute.'],
  ];
  lines.forEach(([k, v], i) => {
    text(ctx, k, 286, 152 + i * 47, 16.5, '#ffd166', 'left', 900);
    wrap(ctx, v, 420, 152 + i * 47, 580, 15, '#f3e9d2', 20);
  });
  text(ctx, 'Click anywhere or press Esc / H to close', 640, 700, 15, '#8d84a8', 'center', 600);
}
function drawPause(ctx, st) {
  ctx.fillStyle = 'rgba(10,7,16,.72)'; ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 440, 250, 400, 300, 'rgba(26,20,40,.98)');
  text(ctx, '⏸ PAUSED', 640, 310, 38, '#fff3d6', 'center', 900);
  st.buttons = st.buttons.filter(b => b.zone !== 'pause');
  const defs = [['resume', '▶ Resume'], ['restart', '↻ Restart battle'], ['quit', '← Abandon to Vale']];
  defs.forEach(([id, label], i) => {
    const x = 510, y = 350 + i * 62, w = 260, h = 48;
    const hov = st.mouse.x >= x && st.mouse.x <= x + w && st.mouse.y >= y && st.mouse.y <= y + h;
    rr(ctx, x, y, w, h, 11); ctx.fillStyle = hov ? '#6a4a8e' : '#43335e'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,.6)'; ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 1, 18, '#fff6e0', 'center', 800);
    st.buttons.push({ id, x, y, w, h, zone: 'pause' });
  });
}
function drawLevelChoice(ctx, st) {
  const item = st.levelQueue[0];
  ctx.fillStyle = 'rgba(10,7,16,.74)'; ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 290, 180, 700, 420, 'rgba(26,20,40,.98)');
  drawUnitFigure(ctx, item.unit, 640, 268, 1.5, st.t, {});
  text(ctx, `★ ${item.unit.name} reached level ${item.unit.level}!`, 640, 330, 27, '#ffd166', 'center', 900);
  text(ctx, 'Choose a boon:', 640, 362, 16, '#d8d2e8', 'center', 700);
  st.buttons = st.buttons.filter(b => b.zone !== 'level');
  item.choices.forEach((c, i) => {
    const x = 330 + i * 212, y = 392, w = 196, h = 150;
    const hov = st.mouse.x >= x && st.mouse.x <= x + w && st.mouse.y >= y && st.mouse.y <= y + h;
    panel(ctx, x, y, w, h, hov ? 'rgba(74,56,96,.98)' : 'rgba(40,32,60,.98)');
    text(ctx, c.name, x + w / 2, y + 42, 19, '#fff3d6', 'center', 900);
    wrap(ctx, c.desc, x + 16, y + 82, w - 32, 13.5, '#d8d2e8', 18);
    st.buttons.push({ id: 'boon:' + c.id, x, y, w, h, zone: 'level' });
  });
}
function drawEnd(ctx, st, t) {
  const b = st.battle, win = b.over === 'victory';
  ctx.fillStyle = win ? 'rgba(16,26,14,.72)' : 'rgba(30,10,12,.76)'; ctx.fillRect(0, 0, 1280, 800);
  panel(ctx, 340, 170, 600, 440, 'rgba(26,20,40,.98)');
  text(ctx, win ? '★ VICTORY! ★' : '☠ DEFEAT', 640, 240, 56, win ? '#ffd166' : '#ff8a75', 'center', 900);
  text(ctx, win ? `${b.map.place} is ours. The banner still burns.` : 'The banner falls… this time. Rise and retry.', 640, 292, 17, '#f3e9d2', 'center', 700);
  const heroesAlive = b.units.filter(u => u.side === 'hero' && u.alive).length;
  const rows = [
    ['Rounds', `${b.round}  (par ${b.map.par})`],
    ['Enemies defeated', `${b.kills}`],
    ['Heroes standing', `${heroesAlive} / 6`],
    ['Gold earned', `${b.goldEarned + (win ? b.map.reward : 0)}g`],
    ['Score', `${st.score}`],
  ];
  rows.forEach(([k, v], i) => {
    text(ctx, k, 470, 340 + i * 36, 17, '#bdb4d4', 'left', 700);
    text(ctx, v, 810, 340 + i * 36, 17, '#ffffff', 'right', 900);
  });
  st.buttons = st.buttons.filter(btn => btn.zone !== 'end');
  const defs = win
    ? [['next', b.mapIndex >= 4 ? '★ Finish the campaign' : '▶ Next chapter'], ['campaign', '← The Vale (shop & chapters)']]
    : [['retry', '↻ Retry this battle'], ['campaign', '← The Vale']];
  defs.forEach(([id, label], i) => {
    const x = 460, y = 528 + i * 0, w = 360, h = 50;
    const yy = 520 + i * 58;
    const hov = st.mouse.x >= x && st.mouse.x <= x + w && st.mouse.y >= yy && st.mouse.y <= yy + h;
    rr(ctx, x, yy, w, h, 12); ctx.fillStyle = i === 0 ? (hov ? '#e87a4a' : '#c65a34') : (hov ? '#6a4a8e' : '#43335e'); ctx.fill();
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, label, x + w / 2, yy + h / 2 + 1, 18, '#fff6e0', 'center', 900);
    st.buttons.push({ id, x, y: yy, w, h, zone: 'end' });
  });
  st.juice.draw(ctx);
}
export { panel, text, wrap, rr, menuButton, drawHelp };
