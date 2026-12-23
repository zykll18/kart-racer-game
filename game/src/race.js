// race.js — the race simulation for Lantern Grand Prix.
// Pure logic, no DOM: karts, items, drift, collisions, laps and standings.
// The renderer reads this state; the input layer feeds it controls.

import { SEGMENT_LENGTH, TOTAL_LAPS } from './track.js';

export const MAX_SPEED = SEGMENT_LENGTH * 62;        // world units per second
const ACCEL = MAX_SPEED / 4.2;
const BRAKING = -MAX_SPEED / 1.1;
const DECEL = -MAX_SPEED / 7;
const OFFROAD_DECEL = -MAX_SPEED / 1.4;
const OFFROAD_LIMIT = MAX_SPEED / 3.4;
const CENTRIFUGAL = 0.315;
export const KART_COUNT = 8;

export const RACERS = [
  { name: 'You', body: '#e63b4e', trim: '#ffd166', helmet: '#f4f1de', skin: '#f2c49b' },
  { name: 'Momo', body: '#2ec4b6', trim: '#ffffff', helmet: '#ff9f1c', skin: '#c68642' },
  { name: 'Pip', body: '#ffd166', trim: '#e63b4e', helmet: '#2a9d8f', skin: '#f2c49b' },
  { name: 'Suki', body: '#9b5de5', trim: '#f15bb5', helmet: '#fee440', skin: '#ffdbac' },
  { name: 'Bruno', body: '#4361ee', trim: '#4cc9f0', helmet: '#e63b4e', skin: '#8d5524' },
  { name: 'Wren', body: '#43aa8b', trim: '#f9c74f', helmet: '#f3722c', skin: '#f2c49b' },
  { name: 'Otto', body: '#f3722c', trim: '#577590', helmet: '#43aa8b', skin: '#c68642' },
  { name: 'Lulu', body: '#f15bb5', trim: '#00bbf9', helmet: '#9b5de5', skin: '#ffdbac' },
];

export const ITEMS = {
  chili: { label: 'Chili Boost', icon: '🌶' },
  banana: { label: 'Banana Peel', icon: '🍌' },
  shell: { label: 'Lantern Shell', icon: '🏮' },
  shield: { label: 'Bubble Shield', icon: '🫧' },
};

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function overlap(x1, w1, x2, w2) { return Math.abs(x1 - x2) < (w1 + w2) / 2; }

export function segmentAt(circuit, z) {
  const n = circuit.segments.length;
  const idx = Math.floor(z / SEGMENT_LENGTH) % n;
  return circuit.segments[(idx + n) % n];
}

function makeKart(i, isPlayer) {
  return {
    id: i,
    isPlayer,
    name: RACERS[i].name,
    colors: RACERS[i],
    x: 0,                    // lateral offset, -1..1 is the tarmac
    z: 0,                    // position within the lap, world units
    progress: 0,             // total race distance (laps included)
    speed: 0,
    lap: 1,
    lapStart: 0,
    lapTimes: [],
    finished: false,
    finishTime: 0,
    item: null,
    roulette: 0,             // seconds left of item roulette
    rouletteShown: 'chili',
    boost: 0,                // seconds of boost left
    shield: 0,
    spin: 0,                 // seconds of spin-out left
    driftDir: 0,             // -1 left, 1 right, 0 not drifting
    driftCharge: 0,
    steerVisual: 0,
    skill: 0.9 + Math.random() * 0.09,
    laneBias: (Math.random() * 2 - 1) * 0.45,
    laneTimer: Math.random() * 4,
    itemTimer: 3 + Math.random() * 6,
    bumpCooldown: 0,
    offroad: false,
  };
}

export function createRace(circuit) {
  const karts = [];
  // Starting grid: two columns behind the line, player in 8th.
  const gridOrder = [1, 2, 3, 4, 5, 6, 7, 0];
  for (let slot = 0; slot < KART_COUNT; slot++) {
    const id = gridOrder[slot];
    const kart = makeKart(id, id === 0);
    const row = Math.floor(slot / 2);
    kart.x = slot % 2 === 0 ? -0.42 : 0.42;
    kart.z = circuit.trackLength - (row + 1) * SEGMENT_LENGTH * 3.0;
    kart.progress = kart.z - circuit.trackLength; // negative until the line
    kart.gridSlot = slot;
    karts.push(kart);
  }
  karts.sort((a, b) => a.id - b.id);
  return {
    circuit,
    karts,
    player: karts[0],
    shells: [],       // { z, x, progress, owner, targetId }
    bananas: [],      // { z, x, progress, owner, age }
    phase: 'countdown',   // countdown -> racing -> finished
    countdown: 3.6,
    time: 0,
    message: '',
    messageTimer: 0,
    events: [],       // sound / banner cues consumed by main.js
    standings: karts.slice(),
  };
}

function emit(race, kind, data = {}) { race.events.push({ kind, ...data }); }

function showMessage(race, text, seconds = 2.2) {
  race.message = text;
  race.messageTimer = seconds;
}

export function racePosition(race, kart) {
  return race.standings.indexOf(kart) + 1;
}

function updateStandings(race) {
  race.standings = race.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function rollItem(race, kart) {
  const pos = racePosition(race, kart);
  const r = Math.random();
  if (pos <= 2) return r < 0.45 ? 'banana' : r < 0.75 ? 'shield' : r < 0.92 ? 'chili' : 'shell';
  if (pos <= 5) return r < 0.3 ? 'chili' : r < 0.55 ? 'shell' : r < 0.8 ? 'banana' : 'shield';
  return r < 0.45 ? 'chili' : r < 0.8 ? 'shell' : r < 0.92 ? 'shield' : 'banana';
}

function hitKart(race, kart, cause) {
  if (kart.spin > 0 || kart.finished) return;
  if (kart.shield > 0) {
    kart.shield = 0;
    emit(race, 'shieldBlock', { kart });
    if (kart.isPlayer) showMessage(race, 'Shield saved you!');
    return;
  }
  kart.spin = 1.25;
  kart.boost = 0;
  kart.driftDir = 0;
  kart.driftCharge = 0;
  emit(race, 'spin', { kart, cause });
  if (kart.isPlayer) showMessage(race, cause === 'banana' ? 'Banana peel!' : 'Hit by a shell!');
}

export function useItem(race, kart) {
  if (!kart.item || kart.roulette > 0 || kart.spin > 0) return;
  const item = kart.item;
  kart.item = null;
  if (item === 'chili') {
    kart.boost = Math.max(kart.boost, 1.7);
    emit(race, 'boost', { kart });
  } else if (item === 'shield') {
    kart.shield = 7;
    emit(race, 'shield', { kart });
  } else if (item === 'banana') {
    const behind = kart.progress - SEGMENT_LENGTH * 1.6;
    race.bananas.push({
      progress: behind,
      z: ((behind % race.circuit.trackLength) + race.circuit.trackLength) % race.circuit.trackLength,
      x: kart.x, owner: kart.id, age: 0,
    });
    emit(race, 'bananaDrop', { kart });
  } else if (item === 'shell') {
    // Aim at the nearest kart ahead within range.
    let target = null, best = Infinity;
    for (const other of race.karts) {
      if (other === kart || other.finished) continue;
      const gap = other.progress - kart.progress;
      if (gap > 0 && gap < best) { best = gap; target = other; }
    }
    race.shells.push({
      progress: kart.progress + SEGMENT_LENGTH,
      z: (kart.z + SEGMENT_LENGTH) % race.circuit.trackLength,
      x: kart.x, owner: kart.id, targetId: target && best < SEGMENT_LENGTH * 90 ? target.id : -1,
      life: 6,
    });
    emit(race, 'shellFire', { kart });
  }
}

function collectItemBoxes(race, kart) {
  if (kart.item || kart.roulette > 0) return;
  const seg = segmentAt(race.circuit, kart.z);
  for (const box of seg.itemBoxes) {
    if (box.taken <= 0 && overlap(kart.x, 0.34, box.x, 0.3)) {
      box.taken = 6;
      kart.roulette = 0.95;
      emit(race, 'pickup', { kart });
      return;
    }
  }
}

function checkBoostPad(race, kart) {
  const seg = segmentAt(race.circuit, kart.z);
  if (seg.boostPad && Math.abs(kart.x) < 0.62 && kart.speed > MAX_SPEED * 0.25) {
    if (kart.boost < 0.55) emit(race, 'padBoost', { kart });
    kart.boost = Math.max(kart.boost, 0.85);
  }
}

function checkHazards(race, kart) {
  if (kart.spin > 0) return;
  for (let i = race.bananas.length - 1; i >= 0; i--) {
    const b = race.bananas[i];
    if (b.owner === kart.id && b.age < 1.2) continue;
    if (Math.abs(b.progress - kart.progress) < SEGMENT_LENGTH * 0.55 && overlap(kart.x, 0.3, b.x, 0.22)) {
      race.bananas.splice(i, 1);
      hitKart(race, kart, 'banana');
      return;
    }
  }
}

function advanceKart(race, kart, dt) {
  const circuit = race.circuit;
  const before = kart.progress;
  kart.progress += kart.speed * dt;
  kart.z = ((kart.progress % circuit.trackLength) + circuit.trackLength) % circuit.trackLength;

  // Lap / finish detection on total progress.
  const lapIndex = Math.floor(kart.progress / circuit.trackLength) + 1;
  if (lapIndex > kart.lap && before >= 0) {
    kart.lapTimes.push(race.time - kart.lapStart);
    kart.lapStart = race.time;
    if (kart.lap >= TOTAL_LAPS && !kart.finished) {
      kart.finished = true;
      kart.finishTime = race.time;
      emit(race, 'kartFinished', { kart });
      if (kart.isPlayer) {
        race.phase = 'finished';
        showMessage(race, 'FINISH!', 4);
      }
    } else {
      kart.lap = lapIndex;
      if (kart.isPlayer) {
        emit(race, 'lap', { kart });
        showMessage(race, kart.lap === TOTAL_LAPS ? 'FINAL LAP!' : `LAP ${kart.lap}`, 2.4);
      }
    }
  }
  if (before < 0 && kart.progress >= 0) kart.lapStart = race.time;
}

function updatePlayer(race, dt, input) {
  const p = race.player;
  const seg = segmentAt(race.circuit, p.z);
  const speedPercent = clamp(p.speed / MAX_SPEED, 0, 1.3);
  const dx = dt * 2.05 * speedPercent;

  p.steerVisual += ((input.steer || 0) - p.steerVisual) * Math.min(1, dt * 10);

  if (p.spin > 0) {
    p.speed = Math.max(0, p.speed + BRAKING * 0.55 * dt);
    p.driftDir = 0;
  } else {
    // Drift: hold the drift key while steering at speed.
    const wantDrift = input.drift && Math.abs(input.steer) > 0.25 && p.speed > MAX_SPEED * 0.42 && !p.offroad;
    if (wantDrift && p.driftDir === 0) p.driftDir = Math.sign(input.steer);
    if (p.driftDir !== 0) {
      if (!input.drift || p.speed < MAX_SPEED * 0.3) {
        // Release: charged drift pays out as boost.
        if (p.driftCharge > 1.5) { p.boost = Math.max(p.boost, 1.5); emit(race, 'driftBoost', { kart: p, tier: 2 }); }
        else if (p.driftCharge > 0.65) { p.boost = Math.max(p.boost, 0.9); emit(race, 'driftBoost', { kart: p, tier: 1 }); }
        p.driftDir = 0;
        p.driftCharge = 0;
      } else {
        p.driftCharge += dt * (input.steer * p.driftDir > 0 ? 1.25 : 0.55);
        p.x += dx * (p.driftDir * 1.15 + input.steer * 0.55);
      }
    }
    if (p.driftDir === 0) p.x += dx * input.steer;
  }

  // Centrifugal push on curves.
  p.x -= dx * speedPercent * seg.curve * CENTRIFUGAL;

  p.offroad = Math.abs(p.x) > 1.02;
  const topSpeed = MAX_SPEED * (p.boost > 0 ? 1.34 : 1);
  if (input.accelerate) p.speed += (p.boost > 0 ? ACCEL * 1.7 : ACCEL) * dt;
  else if (input.brake) {
    if (p.speed > MAX_SPEED * 0.04) p.speed += BRAKING * dt;
    else p.speed = Math.max(-MAX_SPEED * 0.16, p.speed - ACCEL * 0.5 * dt); // reverse
  } else p.speed += DECEL * dt;
  if (p.boost > 0 && p.speed < topSpeed) p.speed += ACCEL * 1.5 * dt;
  if (p.offroad && p.speed > OFFROAD_LIMIT && p.boost <= 0) p.speed += OFFROAD_DECEL * dt;
  p.speed = clamp(p.speed, -MAX_SPEED * 0.16, topSpeed);
  p.x = clamp(p.x, -2.35, 2.35);

  advanceKart(race, p, dt);
  collectItemBoxes(race, p);
  checkBoostPad(race, p);
  checkHazards(race, p);
}

function updateRival(race, kart, dt) {
  const circuit = race.circuit;
  const seg = segmentAt(circuit, kart.z);
  const ahead = segmentAt(circuit, kart.z + SEGMENT_LENGTH * 14);

  // Racing line: lean into the coming curve, wander between lanes slowly.
  kart.laneTimer -= dt;
  if (kart.laneTimer <= 0) {
    kart.laneTimer = 2.5 + Math.random() * 4;
    kart.laneBias = (Math.random() * 2 - 1) * 0.5;
  }
  let targetX = clamp(kart.laneBias - ahead.curve * 0.055, -0.78, 0.78);

  // Dodge bananas and slower karts just ahead.
  for (const b of race.bananas) {
    const gap = b.progress - kart.progress;
    if (gap > 0 && gap < SEGMENT_LENGTH * 7 && Math.abs(b.x - kart.x) < 0.4) {
      targetX = clamp(b.x + (kart.x >= b.x ? 0.62 : -0.62), -0.85, 0.85);
    }
  }
  for (const other of race.karts) {
    if (other === kart) continue;
    const gap = other.progress - kart.progress;
    if (gap > 0 && gap < SEGMENT_LENGTH * 3.2 && Math.abs(other.x - kart.x) < 0.42) {
      targetX = clamp(other.x + (kart.x >= other.x ? 0.66 : -0.66), -0.88, 0.88);
    }
  }

  const steerRate = dt * (1.5 + Math.abs(seg.curve) * 0.12);
  kart.x += clamp(targetX - kart.x, -steerRate, steerRate);
  kart.steerVisual = clamp((targetX - kart.x) * 2, -1, 1);
  kart.x = clamp(kart.x, -1.05, 1.05);
  kart.offroad = Math.abs(kart.x) > 1.02;

  // Speed: skill, corner caution, gentle rubber-banding toward the player.
  const cornerLimit = MAX_SPEED * (1 - Math.min(0.34, Math.abs(ahead.curve) * 0.045));
  const gapToPlayer = race.player.progress - kart.progress;
  const rubber = clamp(1 + gapToPlayer / (SEGMENT_LENGTH * 260), 0.93, 1.075);
  let target = Math.min(MAX_SPEED * kart.skill * rubber, cornerLimit * (0.96 + kart.skill * 0.08));
  if (kart.boost > 0) target = MAX_SPEED * 1.3;
  if (kart.spin > 0) target = MAX_SPEED * 0.06;
  if (kart.finished) target = MAX_SPEED * 0.55;
  const rate = kart.speed < target ? ACCEL * 0.92 : BRAKING * 0.8;
  kart.speed = clamp(kart.speed + rate * dt, 0, MAX_SPEED * 1.34);
  if (Math.abs(kart.speed - target) < ACCEL * dt) kart.speed = target;

  // Item behaviour.
  kart.itemTimer -= dt;
  if (kart.item && kart.itemTimer <= 0) {
    useItem(race, kart);
    kart.itemTimer = 4 + Math.random() * 7;
  }

  advanceKart(race, kart, dt);
  collectItemBoxes(race, kart);
  checkBoostPad(race, kart);
  checkHazards(race, kart);
}

function updateShells(race, dt) {
  for (let i = race.shells.length - 1; i >= 0; i--) {
    const shell = race.shells[i];
    shell.life -= dt;
    shell.progress += MAX_SPEED * 1.42 * dt;
    shell.z = ((shell.progress % race.circuit.trackLength) + race.circuit.trackLength) % race.circuit.trackLength;
    const target = race.karts.find((k) => k.id === shell.targetId);
    if (target && !target.finished) {
      shell.x += clamp(target.x - shell.x, -dt * 2.6, dt * 2.6);
    }
    let dead = shell.life <= 0;
    for (const kart of race.karts) {
      if (kart.id === shell.owner || kart.finished) continue;
      if (Math.abs(kart.progress - shell.progress) < SEGMENT_LENGTH * 0.7 && overlap(kart.x, 0.34, shell.x, 0.26)) {
        hitKart(race, kart, 'shell');
        dead = true;
        break;
      }
    }
    if (dead) race.shells.splice(i, 1);
  }
}

function collideKarts(race, dt) {
  for (let i = 0; i < race.karts.length; i++) {
    for (let j = i + 1; j < race.karts.length; j++) {
      const a = race.karts[i], b = race.karts[j];
      const gap = Math.abs(a.progress - b.progress);
      if (gap < SEGMENT_LENGTH * 0.85 && overlap(a.x, 0.36, b.x, 0.36)) {
        const push = (a.x <= b.x ? -1 : 1) * dt * 1.7;
        a.x = clamp(a.x + push, -2.3, 2.3);
        b.x = clamp(b.x - push, -2.3, 2.3);
        const faster = a.speed > b.speed ? a : b;
        const slower = faster === a ? b : a;
        if (faster.speed - slower.speed > MAX_SPEED * 0.08) {
          faster.speed = slower.speed + MAX_SPEED * 0.05;
          if ((a.isPlayer || b.isPlayer) && race.player.bumpCooldown <= 0) {
            race.player.bumpCooldown = 0.5;
            emit(race, 'bump', {});
          }
        }
      }
    }
  }
}

export function updateRace(race, dt, input) {
  race.events.length = 0;
  if (race.messageTimer > 0) race.messageTimer -= dt;

  if (race.phase === 'countdown') {
    const before = Math.ceil(race.countdown);
    race.countdown -= dt;
    const after = Math.ceil(race.countdown);
    if (after !== before && after >= 1 && after <= 3) emit(race, 'countBeep', { n: after });
    if (race.countdown <= 0.6 && race.phase === 'countdown') {
      race.phase = 'racing';
      race.time = 0;
      showMessage(race, 'GO!', 1.1);
      emit(race, 'go', {});
      // A start boost for holding accelerate through the lights.
      if (input.accelerate) race.player.boost = 0.8;
    }
    // Revving on the grid: wheels spin, karts stay put.
    for (const kart of race.karts) kart.steerVisual *= 0.9;
    updateStandings(race);
    return;
  }

  race.time += dt;

  for (const seg of race.circuit.segments) {
    for (const box of seg.itemBoxes) if (box.taken > 0) box.taken -= dt;
  }
  for (const b of race.bananas) b.age += dt;

  for (const kart of race.karts) {
    if (kart.boost > 0) kart.boost -= dt;
    if (kart.shield > 0) kart.shield -= dt;
    if (kart.spin > 0) kart.spin -= dt;
    if (kart.bumpCooldown > 0) kart.bumpCooldown -= dt;
    if (kart.roulette > 0) {
      kart.roulette -= dt;
      const keys = Object.keys(ITEMS);
      kart.rouletteShown = keys[Math.floor(race.time * 11 + kart.id) % keys.length];
      if (kart.roulette <= 0) {
        kart.item = rollItem(race, kart);
        if (kart.isPlayer) emit(race, 'itemReady', { item: kart.item });
      }
    }
  }

  if (input.useItem) useItem(race, race.player);
  updatePlayer(race, dt, input);
  for (const kart of race.karts) if (!kart.isPlayer) updateRival(race, kart, dt);
  updateShells(race, dt);
  collideKarts(race, dt);
  updateStandings(race);

  // Once the player finishes, rivals keep circulating behind the results.
  if (race.phase === 'finished') {
    for (const kart of race.karts) {
      if (!kart.finished && kart.progress > TOTAL_LAPS * race.circuit.trackLength) {
        kart.finished = true;
        kart.finishTime = race.time;
      }
    }
    updateStandings(race);
  }
}

export function formatTime(seconds) {
  if (!isFinite(seconds) || seconds < 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export const CUP_POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
