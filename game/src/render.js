// render.js — pseudo-3D renderer for Lantern Grand Prix.
// Projects road segments from a chase camera, paints the festival scenery
// (lanterns, grandstands, ferris wheel, bamboo), the rival karts, item
// boxes and hazards, then the player's kart large in the foreground.
// Everything is drawn with canvas paths — no image assets.

import { SEGMENT_LENGTH, ROAD_WIDTH } from './track.js';
import { MAX_SPEED } from './race.js';

const CAMERA_HEIGHT = 1180;
const CAMERA_DEPTH = 0.84;
export const PLAYER_Z = CAMERA_HEIGHT * CAMERA_DEPTH;
const DRAW_DISTANCE = 175;
const FOG_DENSITY = 4.6;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function lerp(a, b, t) { return a + (b - a) * t; }
function fogAmount(distanceRatio) { return 1 - Math.exp(-FOG_DENSITY * distanceRatio * distanceRatio); }

function project(p, cameraX, cameraY, cameraZ, width, height) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAMERA_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(width / 2 + (p.screen.scale * p.camera.x * width) / 2);
  p.screen.y = Math.round(height / 2 - (p.screen.scale * p.camera.y * height) / 2);
  p.screen.w = Math.round((p.screen.scale * ROAD_WIDTH * width) / 2);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---------------------------------------------------------------- karts

export function drawKart(ctx, cx, bottomY, w, colors, opts = {}) {
  const h = w * 0.82;
  const tilt = (opts.tilt || 0) * 0.16;
  ctx.save();
  ctx.translate(cx, bottomY);
  // Ground shadow stays flat even when the kart tilts or spins.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.015, w * 0.52, h * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(tilt + (opts.spinAngle || 0));
  const u = w / 100; // unit: kart is 100 wide, ~82 tall

  // Boost flames from the exhausts.
  if (opts.boost) {
    for (const side of [-1, 1]) {
      const fx = side * 13 * u, fy = -16 * u;
      const flicker = 0.8 + Math.random() * 0.55;
      const grad = ctx.createRadialGradient(fx, fy + 8 * u, 1, fx, fy + 16 * u * flicker, 22 * u * flicker);
      grad.addColorStop(0, 'rgba(255,240,180,0.95)');
      grad.addColorStop(0.4, 'rgba(255,150,40,0.85)');
      grad.addColorStop(1, 'rgba(230,57,70,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(fx - 5 * u, fy);
      ctx.lineTo(fx + 5 * u, fy);
      ctx.lineTo(fx, fy + 30 * u * flicker);
      ctx.closePath(); ctx.fill();
    }
  }

  // Rear wheels (big) and front wheels peeking out.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#17171d';
    roundRect(ctx, side * 50 * u - 11 * u, -36 * u, 22 * u, 36 * u, 7 * u); ctx.fill();
    ctx.fillStyle = '#2c2c36';
    roundRect(ctx, side * 50 * u - 8 * u, -33 * u, 16 * u, 30 * u, 6 * u); ctx.fill();
    ctx.fillStyle = '#c9ccd6';
    ctx.beginPath(); ctx.arc(side * 50 * u, -17 * u, 6.5 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = colors.body;
    ctx.beginPath(); ctx.arc(side * 50 * u, -17 * u, 3.4 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#17171d';
    roundRect(ctx, side * 44 * u - 7 * u, -46 * u, 14 * u, 24 * u, 5 * u); ctx.fill();
  }

  // Chassis and side pods.
  ctx.fillStyle = shade(colors.body, -38);
  roundRect(ctx, -42 * u, -34 * u, 84 * u, 22 * u, 8 * u); ctx.fill();
  ctx.fillStyle = colors.body;
  roundRect(ctx, -40 * u, -42 * u, 80 * u, 22 * u, 9 * u); ctx.fill();
  ctx.fillStyle = colors.trim;
  roundRect(ctx, -40 * u, -42 * u, 80 * u, 6 * u, 3 * u); ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = shade(colors.body, 18);
    roundRect(ctx, side * 40 * u - (side > 0 ? 0 : 14 * u), -40 * u, 14 * u, 16 * u, 5 * u); ctx.fill();
  }

  // Seat back and driver torso.
  ctx.fillStyle = '#23232e';
  roundRect(ctx, -17 * u, -58 * u, 34 * u, 26 * u, 8 * u); ctx.fill();
  ctx.fillStyle = shade(colors.trim, -12);
  roundRect(ctx, -14 * u, -62 * u, 28 * u, 24 * u, 9 * u); ctx.fill();
  // Arms reaching to the wheel.
  ctx.strokeStyle = shade(colors.trim, -30);
  ctx.lineWidth = 7 * u;
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 12 * u, -56 * u);
    ctx.quadraticCurveTo(side * 20 * u, -50 * u, side * 13 * u, -44 * u);
    ctx.stroke();
  }
  // Steering wheel rim peeking above the seat.
  ctx.strokeStyle = '#17171d';
  ctx.lineWidth = 3.4 * u;
  ctx.beginPath(); ctx.arc(0, -46 * u, 11 * u, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();

  // Helmet with centre stripe.
  ctx.fillStyle = colors.helmet;
  ctx.beginPath(); ctx.arc(0, -68 * u, 14.5 * u, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = colors.body;
  ctx.beginPath();
  ctx.moveTo(-4.5 * u, -82 * u);
  ctx.quadraticCurveTo(0, -84.5 * u, 4.5 * u, -82 * u);
  ctx.lineTo(4.5 * u, -55 * u);
  ctx.quadraticCurveTo(0, -53 * u, -4.5 * u, -55 * u);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(-6 * u, -75 * u, 4 * u, 6.5 * u, 0.5, 0, Math.PI * 2); ctx.fill();

  // Rear spoiler on struts.
  ctx.fillStyle = '#23232e';
  ctx.fillRect(-16 * u, -52 * u, 4 * u, 14 * u);
  ctx.fillRect(12 * u, -52 * u, 4 * u, 14 * u);
  ctx.fillStyle = colors.trim;
  roundRect(ctx, -34 * u, -58 * u, 68 * u, 7 * u, 3 * u); ctx.fill();
  ctx.fillStyle = shade(colors.trim, -35);
  roundRect(ctx, -34 * u, -53.5 * u, 68 * u, 2.6 * u, 1.3 * u); ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = colors.body;
    roundRect(ctx, side * 34 * u - (side > 0 ? 3 * u : 0), -62 * u, 3 * u, 13 * u, 1.5 * u); ctx.fill();
  }

  // Exhaust pipes and number plate.
  ctx.fillStyle = '#8b8fa3';
  for (const side of [-1, 1]) {
    ctx.beginPath(); ctx.ellipse(side * 13 * u, -15 * u, 4.6 * u, 3.6 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#3a3d4d';
    ctx.beginPath(); ctx.ellipse(side * 13 * u, -15 * u, 2.8 * u, 2 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8b8fa3';
  }
  if (opts.number !== undefined) {
    ctx.fillStyle = '#f7f3e8';
    roundRect(ctx, -8 * u, -30 * u, 16 * u, 13 * u, 3 * u); ctx.fill();
    ctx.fillStyle = '#23232e';
    ctx.font = `900 ${10.5 * u}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(String(opts.number), 0, -23.2 * u);
  }

  // Bubble shield.
  if (opts.shield) {
    const grad = ctx.createRadialGradient(-14 * u, -66 * u, 4 * u, 0, -42 * u, 58 * u);
    grad.addColorStop(0, 'rgba(190,240,255,0.10)');
    grad.addColorStop(0.75, 'rgba(120,210,255,0.10)');
    grad.addColorStop(1, 'rgba(120,210,255,0.42)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, -42 * u, 57 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(200,245,255,0.75)';
    ctx.lineWidth = 1.8 * u;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-30 * u, -72 * u, 9 * u, 5 * u, -0.7, 0, Math.PI * 2); ctx.fill();
  }

  // Spin stars.
  if (opts.spinAngle) {
    ctx.fillStyle = '#ffd166';
    for (let i = 0; i < 3; i++) {
      const a = (opts.time || 0) * 7 + (i * Math.PI * 2) / 3;
      drawStar(ctx, Math.cos(a) * 20 * u, -88 * u + Math.sin(a) * 5 * u, 5.5 * u);
    }
  }
  ctx.restore();

  if (opts.name) {
    ctx.save();
    ctx.font = `700 ${Math.max(11, w * 0.085)}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    const tw = ctx.measureText(opts.name).width;
    ctx.fillStyle = 'rgba(10,12,30,0.55)';
    roundRect(ctx, cx - tw / 2 - 7, bottomY - h - w * 0.16, tw + 14, w * 0.13, w * 0.05);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.textBaseline = 'middle';
    ctx.fillText(opts.name, cx, bottomY - h - w * 0.095);
    ctx.restore();
  }
}

function drawStar(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const x = cx + Math.cos(a) * rad, y = cy + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
  }
  ctx.closePath(); ctx.fill();
}

export function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amount, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amount, 0, 255);
  const b = clamp((n & 0xff) + amount, 0, 255);
  return `rgb(${r},${g},${b})`;
}

// ---------------------------------------------------------------- scenery

const SPRITE_SIZE = {
  lanternRed: [520, 2.6], lanternGold: [520, 2.6], lanternTeal: [520, 2.6],
  bannerPole: [640, 3.4], pineTree: [1700, 1.9], stoneLantern: [760, 1.5],
  marketStall: [2600, 0.85], grandstand: [4200, 0.6], bambooCluster: [1600, 3.1],
  ferrisWheel: [9800, 1.05], lighthouse: [3600, 2.5], pagoda: [5400, 1.15],
  startGantry: [ROAD_WIDTH * 2.3, 0.36], lanternArch: [ROAD_WIDTH * 2.45, 0.36],
};

function drawLanternPole(ctx, x, y, w, h, glowColor, paperColor) {
  ctx.strokeStyle = '#2a2033';
  ctx.lineWidth = Math.max(1.5, w * 0.07);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w * 0.34, y - h + h * 0.02); ctx.stroke();
  const lx = x + w * 0.34, ly = y - h + h * 0.16, lr = w * 0.34;
  const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr * 2.6);
  glow.addColorStop(0, glowColor);
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(lx, ly, lr * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = paperColor;
  ctx.beginPath(); ctx.ellipse(lx, ly, lr * 0.72, lr * 0.92, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(120,40,30,0.55)';
  ctx.lineWidth = Math.max(1, w * 0.025);
  for (const t of [-0.45, 0, 0.45]) {
    ctx.beginPath();
    ctx.ellipse(lx, ly, Math.max(1, lr * 0.72 * Math.cos(t * 1.2)), lr * 0.92, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a2e2e';
  ctx.fillRect(lx - lr * 0.3, ly - lr * 1.02, lr * 0.6, lr * 0.16);
  ctx.fillRect(lx - lr * 0.3, ly + lr * 0.88, lr * 0.6, lr * 0.16);
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = Math.max(1, w * 0.03);
  ctx.beginPath(); ctx.moveTo(lx, ly + lr); ctx.lineTo(lx, ly + lr * 1.45); ctx.stroke();
}

function drawBannerPole(ctx, x, y, w, h) {
  ctx.strokeStyle = '#33261f';
  ctx.lineWidth = Math.max(1.5, w * 0.06);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - h); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x + w * 0.62, y - h); ctx.stroke();
  const bw = w * 0.52, bh = h * 0.62;
  ctx.fillStyle = '#274690';
  ctx.fillRect(x + w * 0.08, y - h, bw, bh);
  ctx.fillStyle = '#f4f1de';
  ctx.beginPath(); ctx.arc(x + w * 0.08 + bw / 2, y - h + bh * 0.3, bw * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e63b4e';
  ctx.beginPath(); ctx.arc(x + w * 0.08 + bw / 2, y - h + bh * 0.3, bw * 0.17, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd166';
  for (let i = 0; i < 3; i++) ctx.fillRect(x + w * 0.08 + bw * 0.24, y - h + bh * (0.52 + i * 0.15), bw * 0.52, bh * 0.07);
}

function drawPineTree(ctx, x, y, w, h) {
  ctx.fillStyle = '#3a2a20';
  ctx.fillRect(x - w * 0.035, y - h * 0.34, w * 0.07, h * 0.34);
  const layers = [[0.52, 0.3, '#17452f'], [0.42, 0.52, '#1d5a3c'], [0.3, 0.74, '#24704a'], [0.17, 0.94, '#2c8557']];
  for (const [halfW, top, color] of layers) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - w * halfW, y - h * (top - 0.24));
    ctx.quadraticCurveTo(x, y - h * (top + 0.1), x + w * halfW, y - h * (top - 0.24));
    ctx.quadraticCurveTo(x, y - h * (top - 0.34), x - w * halfW, y - h * (top - 0.24));
    ctx.fill();
  }
}

function drawStoneLantern(ctx, x, y, w, h) {
  ctx.fillStyle = '#6d7285';
  ctx.fillRect(x - w * 0.3, y - h * 0.1, w * 0.6, h * 0.1);
  ctx.fillRect(x - w * 0.09, y - h * 0.42, w * 0.18, h * 0.34);
  ctx.fillStyle = '#7d8296';
  roundRect(ctx, x - w * 0.26, y - h * 0.72, w * 0.52, h * 0.32, w * 0.05); ctx.fill();
  const glow = ctx.createRadialGradient(x, y - h * 0.56, 1, x, y - h * 0.56, w * 0.75);
  glow.addColorStop(0, 'rgba(255,205,110,0.85)');
  glow.addColorStop(1, 'rgba(255,180,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, y - h * 0.56, w * 0.75, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  roundRect(ctx, x - w * 0.14, y - h * 0.66, w * 0.28, h * 0.2, w * 0.04); ctx.fill();
  ctx.fillStyle = '#565b6e';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.42, y - h * 0.72);
  ctx.quadraticCurveTo(x, y - h * 1.02, x + w * 0.42, y - h * 0.72);
  ctx.quadraticCurveTo(x, y - h * 0.8, x - w * 0.42, y - h * 0.72);
  ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - h * 0.95, w * 0.07, 0, Math.PI * 2); ctx.fill();
}

function drawMarketStall(ctx, x, y, w, h) {
  ctx.fillStyle = '#4a3226';
  ctx.fillRect(x - w / 2, y - h * 0.52, w, h * 0.52);
  ctx.fillStyle = '#6b4a33';
  ctx.fillRect(x - w / 2, y - h * 0.34, w, h * 0.07);
  const crateColors = ['#e63b4e', '#ffd166', '#2ec4b6', '#f3722c'];
  for (let i = 0; i < 4; i++) {
    ctx.fillStyle = crateColors[i];
    ctx.beginPath(); ctx.arc(x - w * 0.36 + i * w * 0.24, y - h * 0.42, w * 0.085, 0, Math.PI * 2); ctx.fill();
  }
  // Striped awning.
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i % 2 ? '#f4f1de' : '#c63d4e';
    ctx.beginPath();
    const x0 = x - w * 0.58 + (i * w * 1.16) / 6;
    ctx.moveTo(x0, y - h * 0.58);
    ctx.lineTo(x0 + (w * 1.16) / 6, y - h * 0.58);
    ctx.lineTo(x + (i - 2.5) * w * 0.13, y - h);
    ctx.lineTo(x + (i - 3.5) * w * 0.13, y - h);
    ctx.closePath(); ctx.fill();
  }
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#33261f';
    ctx.lineWidth = Math.max(1.5, w * 0.02);
    ctx.beginPath(); ctx.moveTo(x + side * w * 0.5, y); ctx.lineTo(x + side * w * 0.5, y - h * 0.62); ctx.stroke();
  }
}

function drawGrandstand(ctx, x, y, w, h) {
  ctx.fillStyle = '#2c3350';
  ctx.fillRect(x - w / 2, y - h * 0.72, w, h * 0.72);
  const crowd = ['#e63b4e', '#ffd166', '#2ec4b6', '#f4f1de', '#f15bb5', '#4cc9f0', '#f3722c'];
  for (let row = 0; row < 5; row++) {
    const ry = y - h * (0.16 + row * 0.115);
    ctx.fillStyle = shade('#2c3350', row * 7);
    ctx.fillRect(x - w / 2, ry - h * 0.05, w, h * 0.1);
    for (let i = 0; i < 26; i++) {
      ctx.fillStyle = crowd[(i * 3 + row * 5) % crowd.length];
      ctx.beginPath();
      ctx.arc(x - w / 2 + ((i + 0.5) * w) / 26, ry - h * 0.015, Math.max(1, w * 0.011), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#c63d4e';
  ctx.beginPath();
  ctx.moveTo(x - w * 0.56, y - h * 0.74);
  ctx.lineTo(x + w * 0.56, y - h * 0.74);
  ctx.lineTo(x + w * 0.44, y - h);
  ctx.lineTo(x - w * 0.44, y - h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f4f1de';
  ctx.font = `900 ${h * 0.17}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN GP', x, y - h * 0.865);
}

function drawBambooCluster(ctx, x, y, w, h) {
  const stalks = [-0.34, -0.18, -0.02, 0.15, 0.32];
  stalks.forEach((off, i) => {
    const sx = x + off * w;
    const sh = h * (0.78 + (i % 3) * 0.11);
    ctx.strokeStyle = i % 2 ? '#2e7d4f' : '#3a9a63';
    ctx.lineWidth = Math.max(2, w * 0.045);
    ctx.beginPath();
    ctx.moveTo(sx, y);
    ctx.quadraticCurveTo(sx + off * w * 0.24, y - sh * 0.6, sx + off * w * 0.5, y - sh);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(20,60,38,0.7)';
    ctx.lineWidth = Math.max(1, w * 0.02);
    for (let s = 1; s < 6; s++) {
      const ty = y - (sh * s) / 6;
      ctx.beginPath(); ctx.moveTo(sx - w * 0.03, ty); ctx.lineTo(sx + w * 0.03, ty); ctx.stroke();
    }
    // Leaf sprays.
    ctx.fillStyle = 'rgba(64,160,96,0.9)';
    for (let l = 0; l < 4; l++) {
      const ly = y - sh * (0.62 + l * 0.11);
      const dir = l % 2 ? 1 : -1;
      ctx.beginPath();
      ctx.ellipse(sx + dir * w * 0.13, ly, w * 0.14, w * 0.035, dir * 0.5, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

function drawFerrisWheel(ctx, x, y, w, h, time) {
  const cy = y - h * 0.58, r = h * 0.42;
  ctx.strokeStyle = '#232946';
  ctx.lineWidth = Math.max(2, w * 0.016);
  ctx.beginPath(); ctx.moveTo(x - w * 0.2, y); ctx.lineTo(x, cy); ctx.lineTo(x + w * 0.2, y); ctx.stroke();
  ctx.strokeStyle = '#3d4470';
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.beginPath(); ctx.arc(x, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x, cy, r * 0.78, 0, Math.PI * 2); ctx.stroke();
  const cabins = ['#e63b4e', '#ffd166', '#2ec4b6', '#f15bb5', '#4cc9f0', '#f3722c'];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + time * 0.07;
    const px = x + Math.cos(a) * r, py = cy + Math.sin(a) * r;
    ctx.strokeStyle = 'rgba(90,100,160,0.8)';
    ctx.lineWidth = Math.max(1, w * 0.006);
    ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(px, py); ctx.stroke();
    ctx.fillStyle = cabins[i % cabins.length];
    roundRect(ctx, px - w * 0.028, py - h * 0.01, w * 0.056, h * 0.055, w * 0.012); ctx.fill();
    ctx.fillStyle = '#ffe9a3';
    ctx.fillRect(px - w * 0.018, py + h * 0.008, w * 0.036, h * 0.02);
  }
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 - time * 0.07;
    ctx.fillStyle = i % 2 ? '#ffd166' : '#ff8fa3';
    ctx.beginPath();
    ctx.arc(x + Math.cos(a) * r * 0.89, cy + Math.sin(a) * r * 0.89, Math.max(1.2, w * 0.008), 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawLighthouse(ctx, x, y, w, h, time) {
  const tw = w * 0.34;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i % 2 ? '#e63b4e' : '#f4f1de';
    const y0 = y - (h * 0.82 * i) / 5, y1 = y - (h * 0.82 * (i + 1)) / 5;
    const w0 = tw * (1 - i * 0.07), w1 = tw * (1 - (i + 1) * 0.07);
    ctx.beginPath();
    ctx.moveTo(x - w0 / 2, y0); ctx.lineTo(x + w0 / 2, y0);
    ctx.lineTo(x + w1 / 2, y1); ctx.lineTo(x - w1 / 2, y1);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#23232e';
  ctx.fillRect(x - tw * 0.42, y - h * 0.9, tw * 0.84, h * 0.08);
  const lampY = y - h * 0.93;
  const beam = Math.sin(time * 0.6) * 0.5;
  const grad = ctx.createRadialGradient(x, lampY, 1, x, lampY, w * 0.9);
  grad.addColorStop(0, 'rgba(255,236,170,0.9)');
  grad.addColorStop(1, 'rgba(255,220,130,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, lampY, w * 0.9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,236,170,0.16)';
  ctx.beginPath();
  ctx.moveTo(x, lampY);
  ctx.lineTo(x + Math.cos(beam) * w * 2.4, lampY + Math.sin(beam) * w * 0.7 - h * 0.09);
  ctx.lineTo(x + Math.cos(beam) * w * 2.4, lampY + Math.sin(beam) * w * 0.7 + h * 0.09);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe9a3';
  ctx.beginPath(); ctx.arc(x, lampY, tw * 0.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c63d4e';
  ctx.beginPath();
  ctx.moveTo(x - tw * 0.4, y - h * 0.97);
  ctx.lineTo(x + tw * 0.4, y - h * 0.97);
  ctx.lineTo(x, y - h * 1.06);
  ctx.closePath(); ctx.fill();
}

function drawPagoda(ctx, x, y, w, h) {
  const tiers = 4;
  for (let i = 0; i < tiers; i++) {
    const ty = y - (h * i) / tiers;
    const tw = w * (0.62 - i * 0.11);
    ctx.fillStyle = i % 2 ? '#7a4a3a' : '#8a5a44';
    ctx.fillRect(x - tw * 0.32, ty - h / tiers, tw * 0.64, h / tiers);
    ctx.fillStyle = '#ffd98a';
    for (let win = -1; win <= 1; win++) {
      ctx.fillRect(x + win * tw * 0.2 - tw * 0.045, ty - h / tiers * 0.72, tw * 0.09, h / tiers * 0.4);
    }
    ctx.fillStyle = '#274690';
    ctx.beginPath();
    ctx.moveTo(x - tw / 2, ty - h / tiers * 0.92);
    ctx.quadraticCurveTo(x, ty - h / tiers * 1.42, x + tw / 2, ty - h / tiers * 0.92);
    ctx.quadraticCurveTo(x, ty - h / tiers * 1.08, x - tw / 2, ty - h / tiers * 0.92);
    ctx.fill();
  }
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = Math.max(1.5, w * 0.012);
  ctx.beginPath(); ctx.moveTo(x, y - h); ctx.lineTo(x, y - h * 1.13); ctx.stroke();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(x, y - h * 1.15, w * 0.025, 0, Math.PI * 2); ctx.fill();
}

function drawStartGantry(ctx, x, y, w, h) {
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#232946';
    ctx.fillRect(x + side * w * 0.47 - w * 0.02, y - h, w * 0.04, h);
    ctx.fillStyle = '#e63b4e';
    ctx.fillRect(x + side * w * 0.47 - w * 0.02, y - h * 0.55, w * 0.04, h * 0.1);
  }
  // Banner beam with chequered trim.
  ctx.fillStyle = '#1d2447';
  roundRect(ctx, x - w / 2, y - h, w, h * 0.34, h * 0.05); ctx.fill();
  const sq = w / 28;
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = i % 2 ? '#f4f1de' : '#17171d';
    ctx.fillRect(x - w / 2 + i * sq, y - h, sq, h * 0.085);
    ctx.fillStyle = i % 2 ? '#17171d' : '#f4f1de';
    ctx.fillRect(x - w / 2 + i * sq, y - h * 0.745, sq, h * 0.085);
  }
  ctx.fillStyle = '#ffd166';
  ctx.font = `900 ${h * 0.19}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('LANTERN GRAND PRIX', x, y - h * 0.83);
  // Start lights.
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = '#17171d';
    ctx.beginPath(); ctx.arc(x + (i - 2) * w * 0.055, y - h * 0.6, h * 0.055, 0, Math.PI * 2); ctx.fill();
  }
}

function drawLanternArch(ctx, x, y, w, h, time) {
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#2a2033';
    ctx.lineWidth = Math.max(2, w * 0.012);
    ctx.beginPath(); ctx.moveTo(x + side * w * 0.48, y); ctx.lineTo(x + side * w * 0.48, y - h); ctx.stroke();
  }
  const colors = ['#ff5d5d', '#ffb84d', '#ffe066', '#5dd39e', '#4cc9f0', '#f15bb5'];
  for (const row of [0, 1]) {
    const sag = h * (0.16 + row * 0.15);
    const topY = y - h + row * h * 0.06;
    ctx.strokeStyle = 'rgba(20,16,40,0.8)';
    ctx.lineWidth = Math.max(1, w * 0.004);
    ctx.beginPath();
    ctx.moveTo(x - w * 0.48, topY);
    ctx.quadraticCurveTo(x, topY + sag * 2, x + w * 0.48, topY);
    ctx.stroke();
    const count = 11;
    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      const lx = lerp(x - w * 0.48, x + w * 0.48, t);
      const ly = topY + sag * 2 * 2 * t * (1 - t) + h * 0.07;
      const lr = h * 0.075 * (0.85 + 0.3 * Math.sin(time * 2 + i * 1.7 + row));
      const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr * 2.4);
      glow.addColorStop(0, 'rgba(255,205,110,0.75)');
      glow.addColorStop(1, 'rgba(255,180,80,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(lx, ly, lr * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = colors[(i + row * 3) % colors.length];
      ctx.beginPath(); ctx.ellipse(lx, ly, lr * 0.78, lr, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.beginPath(); ctx.ellipse(lx - lr * 0.3, ly - lr * 0.35, lr * 0.22, lr * 0.34, 0.4, 0, Math.PI * 2); ctx.fill();
    }
  }
}

const SPRITE_PAINTERS = {
  lanternRed: (ctx, x, y, w, h) => drawLanternPole(ctx, x, y, w, h, 'rgba(255,110,90,0.8)', '#ff6b5e'),
  lanternGold: (ctx, x, y, w, h) => drawLanternPole(ctx, x, y, w, h, 'rgba(255,200,100,0.85)', '#ffc95e'),
  lanternTeal: (ctx, x, y, w, h) => drawLanternPole(ctx, x, y, w, h, 'rgba(90,230,200,0.8)', '#4fe0c0'),
  bannerPole: drawBannerPole,
  pineTree: drawPineTree,
  stoneLantern: drawStoneLantern,
  marketStall: drawMarketStall,
  grandstand: drawGrandstand,
  bambooCluster: drawBambooCluster,
  ferrisWheel: drawFerrisWheel,
  lighthouse: drawLighthouse,
  pagoda: drawPagoda,
  startGantry: drawStartGantry,
  lanternArch: drawLanternArch,
};

// ---------------------------------------------------------------- items

function drawItemBox(ctx, x, y, size, time, seed) {
  const bob = Math.sin(time * 3 + seed * 2.1) * size * 0.09;
  const squash = Math.abs(Math.cos(time * 2.4 + seed)) * 0.55 + 0.45;
  const cy = y - size * 0.75 + bob;
  const glow = ctx.createRadialGradient(x, cy, 1, x, cy, size * 1.15);
  glow.addColorStop(0, 'rgba(255,220,130,0.85)');
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, cy, size * 1.15, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(x, cy);
  ctx.scale(squash, 1);
  const grad = ctx.createLinearGradient(-size / 2, -size / 2, size / 2, size / 2);
  grad.addColorStop(0, '#ffe9a3');
  grad.addColorStop(0.5, '#ffb84d');
  grad.addColorStop(1, '#f3722c');
  ctx.fillStyle = grad;
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1.5, size * 0.05);
  roundRect(ctx, -size / 2, -size / 2, size, size, size * 0.16); ctx.stroke();
  ctx.fillStyle = '#7a2e2e';
  ctx.font = `900 ${size * 0.72}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('?', 0, size * 0.04);
  ctx.restore();
  // Sparkles.
  ctx.fillStyle = 'rgba(255,240,190,0.95)';
  for (let i = 0; i < 3; i++) {
    const a = time * 2.6 + seed + (i * Math.PI * 2) / 3;
    drawStar(ctx, x + Math.cos(a) * size * 0.78, cy + Math.sin(a) * size * 0.55, size * 0.11);
  }
}

function drawBanana(ctx, x, y, size) {
  ctx.save();
  ctx.translate(x, y - size * 0.16);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(0, size * 0.16, size * 0.5, size * 0.12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#ffd93b';
  ctx.lineWidth = size * 0.21;
  ctx.lineCap = 'round';
  for (const dir of [-0.7, 0, 0.7]) {
    ctx.beginPath();
    ctx.moveTo(0, -size * 0.42);
    ctx.quadraticCurveTo(dir * size * 0.75, -size * 0.28, dir * size * 0.85, size * 0.12);
    ctx.stroke();
  }
  ctx.fillStyle = '#6b4a33';
  ctx.fillRect(-size * 0.07, -size * 0.58, size * 0.14, size * 0.2);
  ctx.restore();
}

function drawShell(ctx, x, y, size, time) {
  const cy = y - size * 0.42;
  const glow = ctx.createRadialGradient(x, cy, 1, x, cy, size * 1.2);
  glow.addColorStop(0, 'rgba(255,150,90,0.9)');
  glow.addColorStop(1, 'rgba(255,110,60,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x, cy, size * 1.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff6b5e';
  ctx.beginPath(); ctx.ellipse(x, cy, size * 0.34, size * 0.46, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(140,40,30,0.7)';
  ctx.lineWidth = Math.max(1, size * 0.045);
  for (const t of [-0.4, 0, 0.4]) {
    ctx.beginPath();
    ctx.ellipse(x, cy, Math.max(1, size * 0.34 * Math.cos(t * 1.2)), size * 0.46, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#7a2e2e';
  ctx.fillRect(x - size * 0.14, cy - size * 0.54, size * 0.28, size * 0.12);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = Math.max(1, size * 0.05);
  ctx.beginPath(); ctx.moveTo(x, cy + size * 0.46); ctx.lineTo(x, cy + size * 0.72); ctx.stroke();
  void time;
}

// ---------------------------------------------------------------- backdrop

function drawBackdrop(ctx, width, height, theme, skyOffset, time) {
  const horizon = height * 0.52;
  const sky = ctx.createLinearGradient(0, 0, 0, horizon * 1.25);
  sky.addColorStop(0, theme.skyTop);
  sky.addColorStop(0.45, theme.skyMid);
  sky.addColorStop(0.8, theme.skyLow);
  sky.addColorStop(1, theme.horizon);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, width, height);

  if (theme.stars) {
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 110; i++) {
      const sx = ((i * 173.3 - skyOffset * 6) % width + width) % width;
      const sy = ((i * 97.7) % (horizon * 0.72));
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i * 1.3);
      ctx.globalAlpha = 0.35 + 0.6 * tw;
      ctx.fillRect(sx, sy, i % 7 === 0 ? 2.4 : 1.4, i % 7 === 0 ? 2.4 : 1.4);
    }
    ctx.globalAlpha = 1;
    // Moon.
    const mx = width * 0.82 - (skyOffset * 10 % 60), my = height * 0.13;
    const glow = ctx.createRadialGradient(mx, my, 4, mx, my, 90);
    glow.addColorStop(0, 'rgba(255,244,200,0.8)');
    glow.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(mx, my, 90, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fdf6d8';
    ctx.beginPath(); ctx.arc(mx, my, 30, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(220,205,160,0.7)';
    for (const [dx, dy, r] of [[-9, -5, 6], [8, 7, 4.5], [11, -11, 3.5]]) {
      ctx.beginPath(); ctx.arc(mx + dx, my + dy, r, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Mountain silhouettes, two parallax layers.
  for (const [parallax, base, amp, color] of [
    [26, horizon, height * 0.17, 'rgba(28,30,66,0.85)'],
    [60, horizon + 4, height * 0.11, 'rgba(20,34,52,0.95)'],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, base);
    for (let x = 0; x <= width; x += 16) {
      const wx = x + skyOffset * parallax;
      const y = base - amp * (0.45 + 0.3 * Math.sin(wx * 0.006) + 0.25 * Math.sin(wx * 0.017 + 2));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(width, base);
    ctx.closePath(); ctx.fill();
  }

  if (theme.water) {
    // Harbour water with lantern reflections at the horizon edges.
    const grad = ctx.createLinearGradient(0, horizon, 0, height);
    grad.addColorStop(0, '#274690');
    grad.addColorStop(1, '#14264f');
    ctx.fillStyle = grad;
    ctx.fillRect(0, horizon, width, height - horizon);
    for (let i = 0; i < 46; i++) {
      const rx = ((i * 211.7 - skyOffset * 90) % width + width) % width;
      const ry = horizon + 6 + ((i * 53.3) % (height - horizon - 20));
      ctx.fillStyle = i % 3 ? 'rgba(255,200,110,0.35)' : 'rgba(140,220,255,0.3)';
      ctx.fillRect(rx, ry, 14 + (i % 5) * 7, 2.2);
    }
  } else {
    ctx.fillStyle = theme.groundB;
    ctx.fillRect(0, horizon, width, height - horizon);
  }

  if (theme.fireflies) {
    for (let i = 0; i < 42; i++) {
      const fx = ((i * 149.3 + Math.sin(time * 0.7 + i) * 26 - skyOffset * 40) % width + width) % width;
      const fy = horizon * 0.55 + ((i * 71.9) % (height * 0.4)) + Math.sin(time * 1.3 + i * 2) * 9;
      const a = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.8 + i * 2.4));
      ctx.fillStyle = `rgba(255,240,150,${a})`;
      ctx.beginPath(); ctx.arc(fx, fy, 2.1, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// ---------------------------------------------------------------- main draw

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const width = canvas.width;
  const height = canvas.height;
  let skyOffset = 0;
  const particles = [];

  function renderSegment(seg, theme) {
    const p1 = seg.p1.screen, p2 = seg.p2.screen;
    const r1 = p1.w / 7.5, r2 = p2.w / 7.5;           // kerb width
    const l1 = p1.w / 34, l2 = p2.w / 34;             // lane line width
    const ground = seg.colorSet ? theme.groundA : theme.groundB;
    ctx.fillStyle = ground;
    ctx.fillRect(0, p2.y, width, p1.y - p2.y);
    polygon(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y,
      seg.colorSet ? theme.kerbA : theme.kerbB);
    polygon(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y,
      seg.colorSet ? theme.kerbA : theme.kerbB);
    polygon(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y,
      seg.colorSet ? theme.roadA : theme.roadB);
    if (seg.colorSet === 0) {
      for (const laneX of [-1 / 3, 1 / 3]) {
        const lx1 = p1.x + laneX * p1.w, lx2 = p2.x + laneX * p2.w;
        polygon(ctx, lx1 - l1 / 2, p1.y, lx1 + l1 / 2, p1.y, lx2 + l2 / 2, p2.y, lx2 - l2 / 2, p2.y, theme.lane);
      }
    }
    if (seg.boostPad) {
      // Glowing chevron boost pad across the middle of the road.
      const pad = (t) => ({
        x: lerp(p1.x, p2.x, t), y: lerp(p1.y, p2.y, t), w: lerp(p1.w, p2.w, t) * 0.62,
      });
      const a = pad(0), b = pad(1);
      ctx.fillStyle = 'rgba(64,224,255,0.5)';
      polygon(ctx, a.x - a.w, a.y, a.x + a.w, a.y, b.x + b.w, b.y, b.x - b.w, b.y, 'rgba(64,224,255,0.45)');
      ctx.fillStyle = 'rgba(220,250,255,0.95)';
      const mid = pad(0.5);
      ctx.beginPath();
      ctx.moveTo(mid.x - mid.w * 0.55, mid.y);
      ctx.lineTo(mid.x, mid.y - (a.y - b.y) * 0.9);
      ctx.lineTo(mid.x + mid.w * 0.55, mid.y);
      ctx.lineTo(mid.x + mid.w * 0.55, mid.y + (a.y - b.y) * 0.35);
      ctx.lineTo(mid.x, mid.y - (a.y - b.y) * 0.55);
      ctx.lineTo(mid.x - mid.w * 0.55, mid.y + (a.y - b.y) * 0.35);
      ctx.closePath(); ctx.fill();
    }
    if (seg.index === 0) {
      // Chequered start/finish line.
      const cols = 10;
      for (let c = 0; c < cols; c++) {
        const t0 = -1 + (c * 2) / cols, t1 = -1 + ((c + 1) * 2) / cols;
        polygon(ctx,
          p1.x + t0 * p1.w, p1.y, p1.x + t1 * p1.w, p1.y,
          p2.x + t1 * p2.w, p2.y, p2.x + t0 * p2.w, p2.y,
          c % 2 ? '#17171d' : '#f4f1de');
      }
    }
  }

  function drawSpriteClipped(seg, drawFn) {
    if (seg.clip <= 0) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, width, seg.clip);
    ctx.clip();
    drawFn();
    ctx.restore();
  }

  function draw(race, view) {
    const { circuit, player } = race;
    const theme = circuit.theme;
    const segments = circuit.segments;
    const N = segments.length;
    const position = ((player.z - PLAYER_Z) % circuit.trackLength + circuit.trackLength) % circuit.trackLength;
    const baseSegment = segments[Math.floor(position / SEGMENT_LENGTH) % N];
    const basePercent = (position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const playerSegment = segments[Math.floor(player.z / SEGMENT_LENGTH) % N];
    const playerPercent = (player.z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
    const playerY = lerp(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);

    skyOffset += (playerSegment.curve * (player.speed / MAX_SPEED) * view.dt * 1.6) || 0;
    drawBackdrop(ctx, width, height, theme, skyOffset, view.time);

    let maxy = height;
    let x = 0;
    let dx = -(baseSegment.curve * basePercent);
    const drawn = [];
    for (let n = 0; n < DRAW_DISTANCE; n++) {
      const seg = segments[(baseSegment.index + n) % N];
      seg.looped = seg.index < baseSegment.index;
      seg.fog = fogAmount(n / DRAW_DISTANCE);
      seg.clip = maxy;
      const camZ = position - (seg.looped ? circuit.trackLength : 0);
      project(seg.p1, player.x * ROAD_WIDTH - x, CAMERA_HEIGHT + playerY, camZ, width, height);
      project(seg.p2, player.x * ROAD_WIDTH - x - dx, CAMERA_HEIGHT + playerY, camZ, width, height);
      x += dx;
      dx += seg.curve;
      if (seg.p1.camera.z <= CAMERA_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
      renderSegment(seg, theme);
      drawn.push(seg);
      maxy = seg.p1.screen.y;
    }

    // Entities grouped by segment for painter ordering.
    const bySegment = new Map();
    const addEntity = (segIndex, entity) => {
      if (!bySegment.has(segIndex)) bySegment.set(segIndex, []);
      bySegment.get(segIndex).push(entity);
    };
    for (const kart of race.karts) {
      if (kart.isPlayer) continue;
      const diff = kart.progress - player.progress;
      if (diff < -SEGMENT_LENGTH * 1.5 || diff > DRAW_DISTANCE * SEGMENT_LENGTH) continue;
      addEntity(Math.floor(kart.z / SEGMENT_LENGTH) % N, { kind: 'kart', kart });
    }
    for (const shell of race.shells) {
      const diff = shell.progress - player.progress;
      if (diff < -SEGMENT_LENGTH || diff > DRAW_DISTANCE * SEGMENT_LENGTH) continue;
      addEntity(Math.floor(shell.z / SEGMENT_LENGTH) % N, { kind: 'shell', shell });
    }
    for (const banana of race.bananas) {
      const diff = banana.progress - player.progress;
      if (diff < -SEGMENT_LENGTH || diff > DRAW_DISTANCE * SEGMENT_LENGTH) continue;
      addEntity(Math.floor(banana.z / SEGMENT_LENGTH) % N, { kind: 'banana', banana });
    }

    // Sprites and entities, far to near.
    for (let n = DRAW_DISTANCE - 1; n >= 0; n--) {
      const seg = segments[(baseSegment.index + n) % N];
      if (!drawn.includes(seg) && n > 2) continue;
      const scale = seg.p1.screen.scale;
      if (!scale || seg.p1.camera.z <= CAMERA_DEPTH) continue;

      for (const sprite of seg.sprites) {
        const [worldW, ratio] = SPRITE_SIZE[sprite.kind];
        const destW = (scale * worldW * sprite.scale * width) / 2;
        if (destW < 3 || destW > width * 1.7) continue;
        const destX = seg.p1.screen.x + (scale * sprite.offset * ROAD_WIDTH * width) / 2;
        const destY = seg.p1.screen.y;
        if (destX + destW < 0 || destX - destW > width) continue;
        const painter = SPRITE_PAINTERS[sprite.kind];
        drawSpriteClipped(seg, () => painter(ctx, destX, destY, destW, destW * ratio, view.time));
      }

      for (const box of seg.itemBoxes) {
        if (box.taken > 0) continue;
        const size = (scale * 780 * width) / 2;
        if (size < 4) continue;
        const destX = seg.p1.screen.x + (scale * box.x * ROAD_WIDTH * width) / 2;
        drawSpriteClipped(seg, () => drawItemBox(ctx, destX, seg.p1.screen.y, size, view.time, seg.index));
      }

      const entities = bySegment.get(seg.index);
      if (entities) {
        for (const entity of entities) {
          if (entity.kind === 'kart') {
            const kart = entity.kart;
            const percent = (kart.z % SEGMENT_LENGTH) / SEGMENT_LENGTH;
            const kScale = lerp(seg.p1.screen.scale, seg.p2.screen.scale, percent);
            const destX = lerp(seg.p1.screen.x, seg.p2.screen.x, percent)
              + (kScale * kart.x * ROAD_WIDTH * width) / 2;
            const destY = lerp(seg.p1.screen.y, seg.p2.screen.y, percent);
            const kartW = (kScale * 860 * width) / 2;
            if (kartW < 5) continue;
            drawSpriteClipped(seg, () => drawKart(ctx, destX, destY, kartW, kart.colors, {
              tilt: kart.steerVisual,
              boost: kart.boost > 0,
              shield: kart.shield > 0,
              spinAngle: kart.spin > 0 ? Math.sin(view.time * 14) * 0.9 : 0,
              number: kart.id + 1,
              name: kartW > 74 ? kart.name : null,
              time: view.time,
            }));
          } else if (entity.kind === 'shell') {
            const size = (scale * 460 * width) / 2;
            const destX = seg.p1.screen.x + (scale * entity.shell.x * ROAD_WIDTH * width) / 2;
            drawSpriteClipped(seg, () => drawShell(ctx, destX, seg.p1.screen.y, size, view.time));
          } else if (entity.kind === 'banana') {
            const size = (scale * 340 * width) / 2;
            const destX = seg.p1.screen.x + (scale * entity.banana.x * ROAD_WIDTH * width) / 2;
            drawSpriteClipped(seg, () => drawBanana(ctx, destX, seg.p1.screen.y, size));
          }
        }
      }

      if (seg.fog > 0.02) {
        ctx.globalAlpha = seg.fog * 0.92;
        ctx.fillStyle = theme.fog;
        ctx.fillRect(0, seg.p2.screen.y, width, seg.p1.screen.y - seg.p2.screen.y);
        ctx.globalAlpha = 1;
      }
    }

    drawPlayerKart(race, view);
    drawParticles(race, view);
    if (player.boost > 0 && race.phase === 'racing') drawSpeedLines(view);
  }

  function drawPlayerKart(race, view) {
    const player = race.player;
    const speedPercent = clamp(player.speed / MAX_SPEED, 0, 1.35);
    const bounce = Math.sin(view.time * 26) * 2.2 * speedPercent + (player.offroad ? Math.sin(view.time * 47) * 3.4 : 0);
    const kartW = width * 0.265;
    const cx = width / 2 + player.steerVisual * width * 0.018
      + (player.driftDir !== 0 ? player.driftDir * width * 0.012 : 0)
      + (view.shake ? (Math.random() - 0.5) * view.shake : 0);
    const bottomY = height - height * 0.035 + bounce;
    drawKart(ctx, cx, bottomY, kartW, player.colors, {
      tilt: player.steerVisual * 0.8 + (player.driftDir !== 0 ? player.driftDir * 0.85 : 0),
      boost: player.boost > 0,
      shield: player.shield > 0,
      spinAngle: player.spin > 0 ? Math.sin(view.time * 13) * 1.05 : 0,
      number: 1,
      time: view.time,
    });

    // Drift sparks at the rear wheels, colour by charge tier.
    if (player.driftDir !== 0) {
      const tier = player.driftCharge > 1.5 ? '#ff9f1c' : player.driftCharge > 0.65 ? '#4cc9f0' : '#e8f6ff';
      for (let i = 0; i < 5; i++) {
        particles.push({
          x: cx - player.driftDir * kartW * 0.42 + (Math.random() - 0.5) * 26,
          y: bottomY - 6,
          vx: -player.driftDir * (60 + Math.random() * 190),
          vy: -(40 + Math.random() * 150),
          life: 0.32 + Math.random() * 0.2,
          color: tier, size: 2.4 + Math.random() * 2.6, gravity: 520,
        });
      }
    }
    // Exhaust puffs while accelerating.
    if (player.speed > MAX_SPEED * 0.08 && Math.random() < 0.55) {
      particles.push({
        x: cx + (Math.random() < 0.5 ? -1 : 1) * kartW * 0.13,
        y: bottomY - kartW * 0.14,
        vx: (Math.random() - 0.5) * 36,
        vy: 46 + Math.random() * 40,
        life: 0.5, color: 'rgba(220,225,240,0.5)', size: 5 + Math.random() * 7, gravity: -60, grow: 26,
      });
    }
    if (player.offroad && player.speed > MAX_SPEED * 0.2) {
      for (let i = 0; i < 3; i++) {
        particles.push({
          x: cx + (Math.random() - 0.5) * kartW * 0.8,
          y: bottomY - 4,
          vx: (Math.random() - 0.5) * 240,
          vy: -(60 + Math.random() * 170),
          life: 0.45, color: 'rgba(120,190,120,0.8)', size: 3 + Math.random() * 4, gravity: 620,
        });
      }
    }
  }

  function drawParticles(race, view) {
    void race;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= view.dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      p.vy += (p.gravity || 0) * view.dt;
      p.x += p.vx * view.dt;
      p.y += p.vy * view.dt;
      if (p.grow) p.size += p.grow * view.dt;
      ctx.globalAlpha = clamp(p.life * 2.4, 0, 1);
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (particles.length > 420) particles.splice(0, particles.length - 420);
  }

  function drawSpeedLines(view) {
    ctx.strokeStyle = 'rgba(255,255,255,0.2)';
    ctx.lineWidth = 2.4;
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      const y = ((i * 173 + view.time * 1500) % height);
      const x = side > 0 ? width - (i * 37) % 130 : (i * 37) % 130;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - side * 8, y + 64);
      ctx.stroke();
    }
  }

  return { draw, ctx, width, height };
}
