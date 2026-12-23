// hud.js — heads-up display and screens for Lantern Grand Prix.
// Position, lap counter, item slot, speedometer, minimap, countdown,
// title screen, race results and the cup standings.

import { ITEMS, MAX_SPEED, formatTime, racePosition } from './race.js';
import { TOTAL_LAPS } from './track.js';
import { drawKart, shade } from './render.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h, r = 14) {
  ctx.fillStyle = 'rgba(12,14,38,0.62)';
  roundRect(ctx, x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)';
  ctx.lineWidth = 1.6;
  roundRect(ctx, x, y, w, h, r); ctx.stroke();
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}

export function drawItemIcon(ctx, item, cx, cy, size) {
  ctx.save();
  ctx.translate(cx, cy);
  const u = size / 100;
  if (item === 'chili') {
    ctx.rotate(0.5);
    ctx.fillStyle = '#e63b4e';
    ctx.beginPath();
    ctx.moveTo(-8 * u, -34 * u);
    ctx.quadraticCurveTo(34 * u, -18 * u, 26 * u, 22 * u);
    ctx.quadraticCurveTo(20 * u, 44 * u, -16 * u, 40 * u);
    ctx.quadraticCurveTo(8 * u, 26 * u, 6 * u, -2 * u);
    ctx.quadraticCurveTo(4 * u, -24 * u, -8 * u, -34 * u);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.beginPath(); ctx.ellipse(12 * u, -6 * u, 6 * u, 16 * u, 0.35, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#2e8f4e';
    ctx.lineWidth = 8 * u;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-10 * u, -34 * u); ctx.quadraticCurveTo(-22 * u, -48 * u, -34 * u, -46 * u); ctx.stroke();
    ctx.fillStyle = '#2e8f4e';
    ctx.beginPath(); ctx.ellipse(-12 * u, -34 * u, 15 * u, 8 * u, -0.5, 0, Math.PI * 2); ctx.fill();
  } else if (item === 'banana') {
    ctx.strokeStyle = '#ffd93b';
    ctx.lineWidth = 17 * u;
    ctx.lineCap = 'round';
    for (const dir of [-0.75, 0, 0.75]) {
      ctx.beginPath();
      ctx.moveTo(0, -30 * u);
      ctx.quadraticCurveTo(dir * 46 * u, -16 * u, dir * 50 * u, 30 * u);
      ctx.stroke();
    }
    ctx.fillStyle = '#6b4a33';
    ctx.fillRect(-6 * u, -46 * u, 12 * u, 18 * u);
  } else if (item === 'shell') {
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 52 * u);
    glow.addColorStop(0, 'rgba(255,170,100,0.9)');
    glow.addColorStop(1, 'rgba(255,130,70,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 52 * u, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff6b5e';
    ctx.beginPath(); ctx.ellipse(0, 2 * u, 27 * u, 37 * u, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(140,40,30,0.7)';
    ctx.lineWidth = 3.5 * u;
    for (const t of [-0.42, 0, 0.42]) {
      ctx.beginPath();
      ctx.ellipse(0, 2 * u, Math.max(1.5, 27 * u * Math.cos(t * 1.2)), 37 * u, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = '#7a2e2e';
    ctx.fillRect(-12 * u, -42 * u, 24 * u, 10 * u);
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 4 * u;
    ctx.beginPath(); ctx.moveTo(0, 39 * u); ctx.lineTo(0, 52 * u); ctx.stroke();
  } else if (item === 'shield') {
    const grad = ctx.createRadialGradient(-14 * u, -18 * u, 4 * u, 0, 0, 46 * u);
    grad.addColorStop(0, 'rgba(220,250,255,0.95)');
    grad.addColorStop(0.6, 'rgba(140,220,255,0.45)');
    grad.addColorStop(1, 'rgba(90,180,255,0.75)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, 44 * u, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(230,252,255,0.95)';
    ctx.lineWidth = 3 * u;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.ellipse(-17 * u, -20 * u, 11 * u, 6 * u, -0.7, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(15 * u, 14 * u, 5 * u, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

export function drawHud(ctx, race, view, width, height) {
  const player = race.player;
  const pos = racePosition(race, player);

  // Position, top left.
  panel(ctx, 22, 20, 168, 92);
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 54px system-ui, sans-serif';
  const posText = ordinal(pos);
  const posWidth = ctx.measureText(posText).width;
  ctx.fillText(posText, 40, 82);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.font = '700 17px system-ui, sans-serif';
  ctx.fillText(`of ${race.karts.length}`, 48 + posWidth, 82);
  // Nearest rivals mini-list.
  ctx.font = '600 15px system-ui, sans-serif';
  race.standings.forEach((kart, i) => {
    const y = 132 + i * 21;
    ctx.fillStyle = kart.isPlayer ? 'rgba(255,209,102,0.92)' : 'rgba(10,12,30,0.45)';
    roundRect(ctx, 22, y - 15, 168, 19, 6); ctx.fill();
    ctx.fillStyle = kart.colors.body;
    ctx.beginPath(); ctx.arc(36, y - 5, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = kart.isPlayer ? '#23232e' : '#fff';
    ctx.fillText(`${i + 1}. ${kart.name}`, 48, y);
  });

  // Lap counter and times, top right.
  panel(ctx, width - 252, 20, 230, 100);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#fff';
  ctx.font = '900 40px system-ui, sans-serif';
  ctx.fillText(`LAP ${Math.min(player.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, width - 42, 64);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  const lapTime = race.phase === 'countdown' ? 0 : race.time - player.lapStart;
  ctx.fillText(`TIME ${formatTime(race.time)}`, width - 42, 88);
  ctx.font = '600 15px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,209,102,0.9)';
  const best = player.lapTimes.length ? Math.min(...player.lapTimes) : null;
  ctx.fillText(best ? `BEST ${formatTime(best)}` : `LAP TIME ${formatTime(Math.max(0, lapTime))}`, width - 42, 109);
  // Lap pips.
  for (let i = 0; i < TOTAL_LAPS; i++) {
    ctx.fillStyle = i < player.lap - 1 || player.finished ? '#ffd166' : i === player.lap - 1 ? '#fff' : 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(width - 236 + i * 24, 100, 6.5, 0, Math.PI * 2); ctx.fill();
  }

  // Item slot, top centre.
  const slotX = width / 2 - 52, slotY = 18;
  panel(ctx, slotX, slotY, 104, 104, 18);
  const shownItem = player.roulette > 0 ? player.rouletteShown : player.item;
  if (shownItem) {
    const pulse = player.roulette > 0 ? 1 + Math.sin(view.time * 22) * 0.07 : 1;
    drawItemIcon(ctx, shownItem, width / 2, slotY + 46, 76 * pulse);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '800 15px system-ui, sans-serif';
    ctx.fillText(player.roulette > 0 ? '···' : ITEMS[shownItem].label, width / 2, slotY + 94);
  } else {
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.font = '900 44px system-ui, sans-serif';
    ctx.fillText('?', width / 2, slotY + 64);
    ctx.font = '600 13px system-ui, sans-serif';
    ctx.fillText('ITEM', width / 2, slotY + 92);
  }
  if (player.shield > 0) {
    ctx.strokeStyle = 'rgba(140,225,255,0.9)';
    ctx.lineWidth = 3;
    roundRect(ctx, slotX - 5, slotY - 5, 114, 114, 22); ctx.stroke();
  }

  // Speedometer, bottom right.
  const kmh = Math.round(Math.abs(player.speed) / MAX_SPEED * 148);
  panel(ctx, width - 232, height - 118, 210, 96);
  ctx.textAlign = 'right';
  ctx.fillStyle = player.boost > 0 ? '#7df0ff' : '#fff';
  ctx.font = '900 52px system-ui, sans-serif';
  ctx.fillText(String(kmh), width - 88, height - 52);
  ctx.font = '700 18px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillText('km/h', width - 42, height - 52);
  // Speed bar with boost zone.
  const barX = width - 212, barY = height - 42, barW = 170;
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  roundRect(ctx, barX, barY, barW, 11, 5); ctx.fill();
  const fill = clamp(Math.abs(player.speed) / (MAX_SPEED * 1.34), 0, 1);
  const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
  grad.addColorStop(0, '#2ec4b6'); grad.addColorStop(0.7, '#ffd166'); grad.addColorStop(1, '#e63b4e');
  ctx.fillStyle = grad;
  if (fill > 0.01) { roundRect(ctx, barX, barY, barW * fill, 11, 5); ctx.fill(); }
  if (player.boost > 0) {
    ctx.textAlign = 'right';
    ctx.fillStyle = '#7df0ff';
    ctx.font = '900 19px system-ui, sans-serif';
    ctx.fillText('BOOST!', width - 42, height - 96);
  }

  // Drift charge meter above the player kart.
  if (player.driftDir !== 0 || player.driftCharge > 0) {
    const w = 190, x = width / 2 - w / 2, y = height - 176;
    ctx.fillStyle = 'rgba(10,12,30,0.55)';
    roundRect(ctx, x, y, w, 15, 7); ctx.fill();
    const charge = clamp(player.driftCharge / 1.5, 0, 1);
    ctx.fillStyle = player.driftCharge > 1.5 ? '#ff9f1c' : player.driftCharge > 0.65 ? '#4cc9f0' : '#e8f6ff';
    if (charge > 0.02) { roundRect(ctx, x + 2, y + 2, (w - 4) * charge, 11, 5); ctx.fill(); }
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.fillText(player.driftCharge > 1.5 ? 'DRIFT BOOST READY!' : 'DRIFTING…', width / 2, y - 7);
  }

  drawMinimap(ctx, race, width, height);

  // Centre message banner.
  if (race.messageTimer > 0 && race.message) {
    const alpha = clamp(race.messageTimer, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'center';
    ctx.font = '900 64px system-ui, sans-serif';
    ctx.lineWidth = 10;
    ctx.strokeStyle = 'rgba(20,16,48,0.85)';
    const y = height * 0.3;
    ctx.strokeText(race.message, width / 2, y);
    const grad = ctx.createLinearGradient(0, y - 56, 0, y);
    grad.addColorStop(0, '#fff3c4'); grad.addColorStop(1, '#ffb84d');
    ctx.fillStyle = grad;
    ctx.fillText(race.message, width / 2, y);
    ctx.restore();
  }

  // Wrong way / reverse warning.
  if (player.speed < -MAX_SPEED * 0.03 && race.phase === 'racing') {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5d5d';
    ctx.font = '900 34px system-ui, sans-serif';
    ctx.fillText('⚠ WRONG WAY', width / 2, height * 0.42);
  }

  // Countdown lights and number.
  if (race.phase === 'countdown') {
    const n = Math.ceil(race.countdown - 0.6);
    ctx.textAlign = 'center';
    if (n >= 1 && n <= 3) {
      const frac = (race.countdown - 0.6) - Math.floor(race.countdown - 0.6);
      const scale = 1 + frac * 0.35;
      ctx.save();
      ctx.translate(width / 2, height * 0.36);
      ctx.scale(scale, scale);
      ctx.font = '900 150px system-ui, sans-serif';
      ctx.lineWidth = 16;
      ctx.strokeStyle = 'rgba(20,16,48,0.9)';
      ctx.strokeText(String(n), 0, 52);
      ctx.fillStyle = '#ffd166';
      ctx.fillText(String(n), 0, 52);
      ctx.restore();
    }
    // Light gantry readout.
    const lit = clamp(4 - Math.ceil(race.countdown - 0.6), 0, 3);
    for (let i = 0; i < 3; i++) {
      const lx = width / 2 + (i - 1) * 64, ly = height * 0.36 + 96;
      ctx.fillStyle = 'rgba(10,12,30,0.7)';
      ctx.beginPath(); ctx.arc(lx, ly, 24, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = i < lit ? '#ff4040' : 'rgba(255,255,255,0.18)';
      ctx.beginPath(); ctx.arc(lx, ly, 17, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = '700 21px system-ui, sans-serif';
    const hint = `${race.circuit.name} — ${TOTAL_LAPS} laps · hold ↑ for a start boost`;
    const hintW = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(10,12,30,0.62)';
    roundRect(ctx, width / 2 - hintW / 2 - 16, height * 0.36 + 126, hintW + 32, 36, 12); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fillText(hint, width / 2, height * 0.36 + 151);
  }
}

function drawMinimap(ctx, race, width, height) {
  const size = 178;
  const x0 = 22, y0 = height - size - 22;
  panel(ctx, x0, y0, size, size, 16);
  const outline = race.circuit.outline;
  const pad = 20;
  const px = (p) => x0 + pad + p.x * (size - pad * 2);
  const py = (p) => y0 + pad + p.y * (size - pad * 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.28)';
  ctx.lineWidth = 9;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  outline.forEach((p, i) => { if (i === 0) ctx.moveTo(px(p), py(p)); else ctx.lineTo(px(p), py(p)); });
  ctx.closePath(); ctx.stroke();
  ctx.strokeStyle = '#f4f1de';
  ctx.lineWidth = 3.4;
  ctx.stroke();
  // Start marker.
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(px(outline[0]) - 5, py(outline[0]) - 2, 10, 4);
  for (const kart of race.karts) {
    const idx = Math.floor(((kart.z / race.circuit.trackLength) % 1) * outline.length) % outline.length;
    const p = outline[idx];
    ctx.fillStyle = kart.colors.body;
    ctx.strokeStyle = kart.isPlayer ? '#fff' : 'rgba(0,0,0,0.5)';
    ctx.lineWidth = kart.isPlayer ? 2.6 : 1.2;
    ctx.beginPath(); ctx.arc(px(p), py(p), kart.isPlayer ? 6.5 : 4.6, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
  }
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.8)';
  ctx.font = '700 13px system-ui, sans-serif';
  ctx.fillText(race.circuit.name.toUpperCase(), x0 + 14, y0 + 20);
  void width;
}

// ---------------------------------------------------------------- screens

export function drawTitleScreen(ctx, width, height, time, cup) {
  // Dim the attract race behind.
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, 'rgba(10,12,40,0.42)');
  grad.addColorStop(0.55, 'rgba(10,12,40,0.18)');
  grad.addColorStop(1, 'rgba(10,12,40,0.62)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.textAlign = 'center';
  // Lantern string across the top.
  const colors = ['#ff5d5d', '#ffb84d', '#ffe066', '#5dd39e', '#4cc9f0', '#f15bb5'];
  ctx.strokeStyle = 'rgba(10,10,30,0.8)';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, 26);
  ctx.quadraticCurveTo(width / 2, 96, width, 26);
  ctx.stroke();
  for (let i = 0; i < 15; i++) {
    const t = (i + 0.5) / 15;
    const lx = t * width;
    const ly = 26 + 70 * 2 * t * (1 - t) + 30;
    const lr = 17 + Math.sin(time * 2 + i * 1.6) * 2;
    const glow = ctx.createRadialGradient(lx, ly, 1, lx, ly, lr * 2.5);
    glow.addColorStop(0, 'rgba(255,205,110,0.8)');
    glow.addColorStop(1, 'rgba(255,180,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(lx, ly, lr * 2.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = colors[i % colors.length];
    ctx.beginPath(); ctx.ellipse(lx, ly, lr * 0.8, lr, 0, 0, Math.PI * 2); ctx.fill();
  }

  ctx.font = '900 92px system-ui, sans-serif';
  ctx.lineWidth = 15;
  ctx.strokeStyle = 'rgba(24,16,54,0.92)';
  ctx.strokeText('LANTERN', width / 2, 212);
  const titleGrad = ctx.createLinearGradient(0, 130, 0, 215);
  titleGrad.addColorStop(0, '#fff3c4'); titleGrad.addColorStop(0.6, '#ffb84d'); titleGrad.addColorStop(1, '#f3722c');
  ctx.fillStyle = titleGrad;
  ctx.fillText('LANTERN', width / 2, 212);
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeText('GRAND PRIX', width / 2, 282);
  ctx.fillStyle = '#7df0ff';
  ctx.fillText('GRAND PRIX', width / 2, 282);
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText('8 karts · drift boosts · chili comebacks · 2 festival circuits, one cup', width / 2, 322);

  // Start button.
  const bw = 340, bh = 72, bx = width / 2 - bw / 2, by = height - 238;
  const pulse = 1 + Math.sin(time * 3.2) * 0.02;
  ctx.save();
  ctx.translate(width / 2, by + bh / 2);
  ctx.scale(pulse, pulse);
  ctx.translate(-width / 2, -(by + bh / 2));
  const btnGrad = ctx.createLinearGradient(0, by, 0, by + bh);
  btnGrad.addColorStop(0, '#ff8fa3'); btnGrad.addColorStop(1, '#e63b4e');
  ctx.fillStyle = btnGrad;
  roundRect(ctx, bx, by, bw, bh, 20); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  roundRect(ctx, bx, by, bw, bh, 20); ctx.stroke();
  ctx.fillStyle = '#fff';
  ctx.font = '900 34px system-ui, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(cup.raceIndex > 0 ? '▶  NEXT RACE' : '▶  START CUP', width / 2, by + bh / 2 + 2);
  ctx.restore();
  ctx.textBaseline = 'alphabetic';

  // Controls card.
  panel(ctx, width / 2 - 430, height - 148, 860, 118, 16);
  ctx.fillStyle = '#fff';
  ctx.font = '700 19px system-ui, sans-serif';
  ctx.fillText('↑ accelerate    ↓ brake / reverse    ← → steer    SHIFT drift (release for boost)', width / 2, height - 108);
  ctx.fillText('E or SPACE use item    mouse steers too, click uses item    P pause    M mute', width / 2, height - 76);
  ctx.font = '600 17px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,209,102,0.95)';
  ctx.fillText('Grab item boxes, hit boost pads, and cross the finish first!', width / 2, height - 46);
  return { button: { x: bx, y: by, w: bw, h: bh } };
}

export function drawResultsScreen(ctx, race, width, height, cup, isFinal) {
  ctx.fillStyle = 'rgba(8,10,32,0.55)';
  ctx.fillRect(0, 0, width, height);
  const playerPos = racePosition(race, race.player);
  ctx.textAlign = 'center';
  ctx.font = '900 66px system-ui, sans-serif';
  ctx.lineWidth = 12;
  ctx.strokeStyle = 'rgba(24,16,54,0.92)';
  const headline = isFinal
    ? (cup.champion === race.player ? '🏆 CUP CHAMPION!' : 'CUP RESULTS')
    : `YOU FINISHED ${ordinal(playerPos).toUpperCase()}!`;
  ctx.strokeText(headline, width / 2, 118);
  const grad = ctx.createLinearGradient(0, 60, 0, 120);
  grad.addColorStop(0, '#fff3c4'); grad.addColorStop(1, '#ffb84d');
  ctx.fillStyle = grad;
  ctx.fillText(headline, width / 2, 118);
  ctx.font = '600 21px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(
    isFinal ? 'Final Lantern Cup standings' : `${race.circuit.name} · ${TOTAL_LAPS} laps · your time ${formatTime(race.player.finishTime)}`,
    width / 2, 154);

  // Podium karts for the top three.
  const podium = isFinal ? cup.standings.slice(0, 3) : race.standings.slice(0, 3);
  const podiumY = [344, 386, 406];
  const podiumX = [width / 2, width / 2 - 300, width / 2 + 300];
  const order = [0, 1, 2];
  for (const place of order) {
    const kart = podium[place];
    if (!kart) continue;
    const stepH = [86, 52, 34][place];
    ctx.fillStyle = ['#e8b64c', '#c9ccd6', '#cd8f5a'][place];
    roundRect(ctx, podiumX[place] - 105, podiumY[place], 210, stepH, 8); ctx.fill();
    ctx.fillStyle = 'rgba(24,16,54,0.85)';
    ctx.font = '900 40px system-ui, sans-serif';
    ctx.fillText(String(place + 1), podiumX[place], podiumY[place] + stepH / 2 + 14);
    drawKart(ctx, podiumX[place], podiumY[place] + 4, place === 0 ? 205 : 175, kart.colors, {
      number: kart.id + 1,
    });
  }

  // Standings table.
  const rows = isFinal ? cup.standings : race.standings;
  const tableX = width / 2 - 330, tableY = 488, rowH = 28;
  panel(ctx, tableX, tableY, 660, rowH * rows.length + 18, 16);
  rows.forEach((kart, i) => {
    const y = tableY + 14 + i * rowH;
    if (kart.isPlayer) {
      ctx.fillStyle = 'rgba(255,209,102,0.28)';
      roundRect(ctx, tableX + 8, y, 644, rowH - 4, 8); ctx.fill();
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.fillText(`${i + 1}`, tableX + 26, y + 23);
    ctx.fillStyle = kart.colors.body;
    ctx.beginPath(); ctx.arc(tableX + 66, y + 15, 9, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = kart.isPlayer ? '800 20px system-ui, sans-serif' : '600 20px system-ui, sans-serif';
    ctx.fillText(kart.name, tableX + 88, y + 23);
    ctx.textAlign = 'right';
    if (isFinal) {
      ctx.fillText(`${cup.points[kart.id]} pts`, tableX + 626, y + 23);
    } else {
      const detail = kart.finished
        ? formatTime(kart.finishTime)
        : `+${Math.max(0, (race.player.progress - kart.progress) / MAX_SPEED).toFixed(1)}s`;
      ctx.fillText(detail, tableX + 500, y + 23);
      ctx.fillStyle = 'rgba(255,209,102,0.95)';
      ctx.fillText(`+${cup.lastPoints[kart.id]} pts`, tableX + 626, y + 23);
    }
  });

  const bw = 360, bh = 56, bx = width / 2 - bw / 2, by = height - 64;
  const btnGrad = ctx.createLinearGradient(0, by, 0, by + bh);
  btnGrad.addColorStop(0, '#5dd39e'); btnGrad.addColorStop(1, '#2e8f6e');
  ctx.fillStyle = btnGrad;
  roundRect(ctx, bx, by, bw, bh, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 3;
  roundRect(ctx, bx, by, bw, bh, 18); ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '900 29px system-ui, sans-serif';
  ctx.fillText(isFinal ? '▶  RACE AGAIN' : '▶  NEXT RACE', width / 2, by + 37);
  return { button: { x: bx, y: by, w: bw, h: bh } };
}

export function drawPauseOverlay(ctx, width, height) {
  ctx.fillStyle = 'rgba(8,10,32,0.55)';
  ctx.fillRect(0, 0, width, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff';
  ctx.font = '900 64px system-ui, sans-serif';
  ctx.fillText('PAUSED', width / 2, height / 2 - 10);
  ctx.font = '600 22px system-ui, sans-serif';
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillText('Press P to resume · R to restart race · M to mute', width / 2, height / 2 + 38);
}

export { shade };
