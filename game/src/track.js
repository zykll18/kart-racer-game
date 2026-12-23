// track.js — circuit definitions for Lantern Grand Prix.
// A circuit is a loop of road segments. Each segment has a curve (how hard
// the road bends) and a height, plus roadside scenery, item boxes and boost
// pads placed by segment index. Two festival circuits make up the Lantern Cup.

export const SEGMENT_LENGTH = 200;   // world units per segment
export const RUMBLE_LENGTH = 3;      // segments per kerb colour stripe
export const ROAD_WIDTH = 2100;      // half-width of the tarmac, world units
export const TOTAL_LAPS = 3;

const LENGTH = { none: 0, short: 14, medium: 26, long: 42 };
const CURVE = { none: 0, easy: 2, medium: 4, hard: 6 };
const HILL = { none: 0, low: 22, medium: 44, high: 70 };

function lastY(segments) {
  return segments.length === 0 ? 0 : segments[segments.length - 1].p2.world.y;
}

function addSegment(segments, curve, y) {
  const n = segments.length;
  segments.push({
    index: n,
    curve,
    p1: { world: { y: lastY(segments), z: n * SEGMENT_LENGTH }, camera: {}, screen: {} },
    p2: { world: { y, z: (n + 1) * SEGMENT_LENGTH }, camera: {}, screen: {} },
    sprites: [],
    itemBoxes: [],
    boostPad: false,
    fog: 0,
    clip: 0,
    looped: false,
    colorSet: Math.floor(n / RUMBLE_LENGTH) % 2,
  });
}

function easeInOut(a, b, t) { return a + (b - a) * ((-Math.cos(t * Math.PI) / 2) + 0.5); }

function addRoad(segments, enter, hold, leave, curve, y) {
  const startY = lastY(segments);
  const endY = startY + y * SEGMENT_LENGTH;
  const total = enter + hold + leave;
  for (let n = 0; n < enter; n++) addSegment(segments, easeInOut(0, curve, n / enter), easeInOut(startY, endY, n / total));
  for (let n = 0; n < hold; n++) addSegment(segments, curve, easeInOut(startY, endY, (enter + n) / total));
  for (let n = 0; n < leave; n++) addSegment(segments, easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
}

function addStraight(segments, n = LENGTH.medium) { addRoad(segments, n, n, n, CURVE.none, HILL.none); }
function addHill(segments, n = LENGTH.medium, h = HILL.medium) { addRoad(segments, n, n, n, CURVE.none, h); }
function addCurve(segments, n = LENGTH.medium, c = CURVE.medium, h = HILL.none) { addRoad(segments, n, n, n, c, h); }
function addSCurves(segments) {
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.none);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.medium, HILL.low);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, CURVE.easy, -HILL.low);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.easy, HILL.medium);
  addRoad(segments, LENGTH.medium, LENGTH.medium, LENGTH.medium, -CURVE.medium, -HILL.medium);
}

function addSprite(segments, index, kind, offset, scale = 1) {
  const seg = segments[((index % segments.length) + segments.length) % segments.length];
  seg.sprites.push({ kind, offset, scale });
}

// Deterministic scatter so every load of a circuit looks the same.
function seededRandom(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

function decorateHarbour(segments) {
  const rand = seededRandom(20261223);
  for (let n = 10; n < segments.length; n += 4) {
    // Lantern poles line both verges, alternating warm colours.
    addSprite(segments, n, n % 8 === 2 ? 'lanternRed' : 'lanternGold', -1.55);
    addSprite(segments, n + 2, n % 8 === 6 ? 'lanternTeal' : 'lanternGold', 1.55);
  }
  for (let n = 6; n < segments.length; n += 9) {
    const side = rand() < 0.5 ? -1 : 1;
    const kinds = ['pineTree', 'bannerPole', 'stoneLantern', 'pineTree', 'marketStall'];
    addSprite(segments, n, kinds[Math.floor(rand() * kinds.length)], side * (2.6 + rand() * 2.2), 0.9 + rand() * 0.5);
  }
  // Grandstands and the start gantry around the start/finish straight.
  for (let n = -14; n <= 16; n += 5) {
    addSprite(segments, n, 'grandstand', -4.1, 1.0);
    addSprite(segments, n + 2, 'grandstand', 4.1, 1.0);
  }
  addSprite(segments, 0, 'startGantry', 0, 1);
  for (const at of [0.18, 0.42, 0.66, 0.88]) {
    addSprite(segments, Math.floor(segments.length * at), 'lanternArch', 0, 1);
  }
  addSprite(segments, Math.floor(segments.length * 0.3), 'ferrisWheel', -7.5, 2.6);
  addSprite(segments, Math.floor(segments.length * 0.58), 'lighthouse', 6.5, 2.2);
  addSprite(segments, Math.floor(segments.length * 0.8), 'pagoda', -6.5, 2.0);
}

function decorateBamboo(segments) {
  const rand = seededRandom(777001);
  for (let n = 4; n < segments.length; n += 3) {
    addSprite(segments, n, 'bambooCluster', -(1.9 + rand() * 1.6), 0.9 + rand() * 0.7);
    addSprite(segments, n + 1, 'bambooCluster', 1.9 + rand() * 1.6, 0.9 + rand() * 0.7);
  }
  for (let n = 8; n < segments.length; n += 11) {
    const side = rand() < 0.5 ? -1 : 1;
    const kinds = ['stoneLantern', 'bannerPole', 'pineTree', 'marketStall'];
    addSprite(segments, n, kinds[Math.floor(rand() * kinds.length)], side * (2.4 + rand() * 1.8), 0.9 + rand() * 0.4);
  }
  for (let n = -12; n <= 14; n += 6) {
    addSprite(segments, n, 'grandstand', -4.1, 1.0);
    addSprite(segments, n + 3, 'grandstand', 4.1, 1.0);
  }
  addSprite(segments, 0, 'startGantry', 0, 1);
  for (const at of [0.25, 0.55, 0.85]) {
    addSprite(segments, Math.floor(segments.length * at), 'lanternArch', 0, 1);
  }
  addSprite(segments, Math.floor(segments.length * 0.45), 'pagoda', 6.5, 2.0);
  addSprite(segments, Math.floor(segments.length * 0.72), 'lighthouse', -6.5, 1.8);
}

function placeItemsAndPads(segments, boxRows, padRows) {
  for (const frac of boxRows) {
    const seg = segments[Math.floor(segments.length * frac) % segments.length];
    seg.itemBoxes = [-0.55, 0, 0.55].map((x) => ({ x, taken: 0 }));
  }
  for (const frac of padRows) {
    const seg = segments[Math.floor(segments.length * frac) % segments.length];
    seg.boostPad = true;
    const next = segments[(seg.index + 1) % segments.length];
    next.boostPad = true;
  }
}

// Integrate heading from segment curves to get a top-down outline for the minimap.
function buildOutline(segments) {
  const points = [];
  let heading = 0, x = 0, y = 0;
  for (const seg of segments) {
    heading += seg.curve * 0.0021;
    x += Math.sin(heading) * 10;
    y -= Math.cos(heading) * 10;
    points.push({ x, y });
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const p of points) {
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
    minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
  }
  const scale = 1 / Math.max(maxX - minX, maxY - minY);
  return points.map((p) => ({ x: (p.x - minX) * scale, y: (p.y - minY) * scale }));
}

function finishCircuit(def, segments) {
  // Ease the final heights back to the start height so the loop is seamless.
  const drop = lastY(segments);
  const tail = Math.min(60, segments.length);
  for (let i = 0; i < tail; i++) {
    const seg = segments[segments.length - tail + i];
    const t = (i + 1) / tail;
    seg.p2.world.y -= drop * t * t;
    if (i + 1 < tail) segments[segments.length - tail + i + 1].p1.world.y = seg.p2.world.y;
  }
  segments[segments.length - 1].p2.world.y = segments[0].p1.world.y;
  return {
    ...def,
    segments,
    trackLength: segments.length * SEGMENT_LENGTH,
    outline: buildOutline(segments),
  };
}

export function buildHarbourCircuit() {
  const segments = [];
  addStraight(segments, LENGTH.short);            // start/finish straight
  addCurve(segments, LENGTH.medium, CURVE.easy, HILL.low);
  addStraight(segments, LENGTH.short);
  addCurve(segments, LENGTH.long, CURVE.medium, HILL.none);
  addHill(segments, LENGTH.medium, HILL.medium);
  addSCurves(segments);
  addCurve(segments, LENGTH.medium, -CURVE.hard, -HILL.low);
  addStraight(segments, LENGTH.medium);
  addCurve(segments, LENGTH.long, -CURVE.medium, HILL.low);
  addHill(segments, LENGTH.short, -HILL.medium);
  addCurve(segments, LENGTH.medium, CURVE.hard, HILL.none);
  addStraight(segments, LENGTH.short);
  decorateHarbour(segments);
  placeItemsAndPads(segments, [0.07, 0.24, 0.41, 0.57, 0.74, 0.9], [0.16, 0.5, 0.82]);
  return finishCircuit({
    id: 'harbour',
    name: 'Lantern Harbour',
    tagline: 'Night festival circuit by the water',
    theme: {
      skyTop: '#101a4a', skyMid: '#2a2a72', skyLow: '#b84a6e', horizon: '#f2a65a',
      fog: '#3a2f63', groundA: '#1d4d3a', groundB: '#1a4634',
      roadA: '#3c4157', roadB: '#363b4f', kerbA: '#e8e4da', kerbB: '#c63d4e',
      lane: '#f5d76e', water: true, stars: true, fireflies: false,
    },
  }, segments);
}

export function buildBambooCircuit() {
  const segments = [];
  addStraight(segments, LENGTH.short);
  addCurve(segments, LENGTH.long, -CURVE.medium, HILL.low);
  addHill(segments, LENGTH.medium, HILL.high);
  addCurve(segments, LENGTH.medium, CURVE.hard, -HILL.medium);
  addSCurves(segments);
  addStraight(segments, LENGTH.medium);
  addCurve(segments, LENGTH.long, CURVE.medium, HILL.medium);
  addCurve(segments, LENGTH.medium, -CURVE.hard, -HILL.high);
  addHill(segments, LENGTH.short, HILL.low);
  addCurve(segments, LENGTH.medium, -CURVE.easy, HILL.none);
  decorateBamboo(segments);
  placeItemsAndPads(segments, [0.09, 0.27, 0.45, 0.62, 0.79, 0.93], [0.2, 0.55, 0.87]);
  return finishCircuit({
    id: 'bamboo',
    name: 'Bamboo Grove',
    tagline: 'Dusk run through the firefly grove',
    theme: {
      skyTop: '#0e2e3e', skyMid: '#175263', skyLow: '#3f8f6f', horizon: '#f7c873',
      fog: '#1d4a44', groundA: '#20513a', groundB: '#1b4833',
      roadA: '#41454f', roadB: '#3a3e47', kerbA: '#efe9dc', kerbB: '#2e8f6e',
      lane: '#ffe9a3', water: false, stars: false, fireflies: true,
    },
  }, segments);
}

export const CIRCUITS = [buildHarbourCircuit, buildBambooCircuit];
