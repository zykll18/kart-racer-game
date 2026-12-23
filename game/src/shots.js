// shots.js — deterministic scene presets for screenshots.
// Loading the game with ?shot=cover|grid|item|finish places the real race
// simulation into a representative moment and freezes it, so screenshots
// are genuine renders of the game's own code and state.

import { createRace, MAX_SPEED } from './race.js';
import { SEGMENT_LENGTH, buildHarbourCircuit } from './track.js';

function place(race, kart, progress, x, speedRatio = 0.95) {
  const tl = race.circuit.trackLength;
  kart.progress = progress;
  kart.z = ((progress % tl) + tl) % tl;
  kart.x = x;
  kart.speed = MAX_SPEED * speedRatio;
  kart.lap = Math.min(3, Math.floor(progress / tl) + 1);
}

function sortStandings(race) {
  race.standings = race.karts.slice().sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
}

function baseRace() {
  const race = createRace(buildHarbourCircuit());
  race.phase = 'racing';
  return race;
}

const PRESETS = {
  // Mid-race chase view: 3rd place, lap 2, rivals and item boxes ahead,
  // chili boost burning, lantern arch and ferris wheel in the distance.
  cover() {
    const race = baseRace();
    const tl = race.circuit.trackLength;
    const p = tl + tl * 0.212;
    race.time = 38.4;
    place(race, race.player, p, 0.12, 1.26);
    race.player.boost = 1.2;
    race.player.item = 'chili';
    race.player.steerVisual = -0.35;
    race.player.lapStart = 13.8;
    race.player.lapTimes = [24.6];
    const ahead = [[1, 5.2, -0.46], [3, 11, 0.44]];
    const behind = [[2, -4.5, -0.5], [4, -9, 0.45], [5, -15, -0.2], [6, -22, 0.55], [7, -30, -0.45]];
    for (const [id, segs, x] of [...ahead, ...behind]) {
      place(race, race.karts[id], p + segs * SEGMENT_LENGTH, x, 0.98);
    }
    race.karts[2].shield = 4;
    sortStandings(race);
    return { race, screen: 'race', time: 12.35 };
  },

  // The starting grid under the gantry, countdown running.
  grid() {
    const race = createRace(buildHarbourCircuit());
    race.phase = 'countdown';
    race.countdown = 3.05;
    sortStandings(race);
    return { race, screen: 'race', time: 4.2 };
  },

  // A lantern shell connects: rival spinning ahead, banana on the tarmac,
  // item roulette spinning in the HUD, item boxes further up the straight.
  item() {
    const race = baseRace();
    const tl = race.circuit.trackLength;
    const p = tl * 0.71;
    race.time = 41.3;
    place(race, race.player, p, -0.28, 1.0);
    race.player.roulette = 0.55;
    race.player.rouletteShown = 'shell';
    race.player.lap = 2;
    race.player.lapStart = 24.1;
    race.player.lapTimes = [24.1];
    place(race, race.karts[4], p + 11 * SEGMENT_LENGTH, 0.28, 0.35);
    race.karts[4].spin = 1.0;
    place(race, race.karts[1], p + 18 * SEGMENT_LENGTH, -0.45, 0.99);
    race.karts[1].shield = 5;
    place(race, race.karts[6], p + 28 * SEGMENT_LENGTH, 0.42, 1.0);
    place(race, race.karts[2], p - 4 * SEGMENT_LENGTH, 0.5, 0.97);
    place(race, race.karts[3], p - 9 * SEGMENT_LENGTH, -0.4, 0.96);
    place(race, race.karts[5], p - 15 * SEGMENT_LENGTH, 0.25, 0.95);
    place(race, race.karts[7], p - 22 * SEGMENT_LENGTH, -0.5, 0.94);
    race.shells.push({
      progress: p + 9.2 * SEGMENT_LENGTH,
      z: (race.player.z + 9.2 * SEGMENT_LENGTH) % tl,
      x: 0.22, owner: 0, targetId: 4, life: 4,
    });
    race.bananas.push({
      progress: p + 6 * SEGMENT_LENGTH,
      z: (race.player.z + 6 * SEGMENT_LENGTH) % tl,
      x: -0.52, owner: 1, age: 3,
    });
    sortStandings(race);
    return { race, screen: 'race', time: 8.6 };
  },

  // Crossing the line first: gantry and chequered line ahead, grandstands
  // either side, final lap on the counter.
  finish() {
    const race = baseRace();
    const tl = race.circuit.trackLength;
    const p = tl * 3 - 7.5 * SEGMENT_LENGTH;
    race.time = 71.9;
    place(race, race.player, p, 0.05, 1.22);
    race.player.boost = 0.9;
    race.player.lap = 3;
    race.player.lapStart = 48.1;
    race.player.lapTimes = [24.6, 23.5];
    race.message = 'FINAL LAP!';
    race.messageTimer = 0; // banner already faded; HUD tells the story
    const behind = [[1, -5.5, 0.5], [3, -8, -0.42], [2, -12, 0.2], [5, -17, -0.55],
                    [4, -23, 0.45], [7, -29, -0.3], [6, -36, 0.35]];
    for (const [id, segs, x] of behind) {
      place(race, race.karts[id], p + segs * SEGMENT_LENGTH, x, 1.0);
    }
    sortStandings(race);
    return { race, screen: 'race', time: 21.4 };
  },

  // Title screen over the attract race.
  title() {
    const race = baseRace();
    const tl = race.circuit.trackLength;
    race.time = 24;
    race.karts.forEach((kart, i) => {
      place(race, kart, tl * 0.32 - i * SEGMENT_LENGTH * 4.5, (i % 3 - 1) * 0.4, 0.95);
    });
    sortStandings(race);
    return { race, screen: 'title', time: 6.4 };
  },

  // Race results with podium and cup points.
  results() {
    const race = baseRace();
    const tl = race.circuit.trackLength;
    race.phase = 'finished';
    race.time = 72.4;
    const order = [0, 1, 3, 2, 5, 4, 7, 6];
    order.forEach((id, i) => {
      const kart = race.karts[id];
      place(race, kart, tl * 3 + (8 - i) * SEGMENT_LENGTH * 2, (i % 3 - 1) * 0.4, 0.6);
      kart.finished = true;
      kart.finishTime = 71.9 + i * 1.35;
      kart.lap = 3;
    });
    race.player.lapTimes = [24.6, 23.5, 23.8];
    sortStandings(race);
    const points = [10, 8, 5, 6, 3, 4, 1, 2];
    return {
      race, screen: 'results', time: 9.1,
      cup: {
        raceIndex: 0, points: points.slice(), lastPoints: points.slice(),
        standings: race.standings.slice(), champion: race.player,
      },
    };
  },
};

export function shotPreset(name) {
  const preset = PRESETS[name];
  return preset ? preset() : null;
}
