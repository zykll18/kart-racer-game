// main.js — Lantern Grand Prix entry point.
// Owns the screen state machine (title attract mode -> race -> results ->
// next circuit / cup champion), the fixed-timestep loop, cup points and
// the wiring between input, simulation, renderer, HUD and audio.

import { CIRCUITS, SEGMENT_LENGTH } from './track.js';
import { createRace, updateRace, segmentAt, CUP_POINTS, MAX_SPEED } from './race.js';
import { createRenderer } from './render.js';
import { drawHud, drawTitleScreen, drawResultsScreen, drawPauseOverlay } from './hud.js';
import { createInput, pointInRect } from './input.js';
import { createAudio } from './audio.js';
import { shotPreset } from './shots.js';

const canvas = document.getElementById('game');
const renderer = createRenderer(canvas);
const ctx = renderer.ctx;
const input = createInput(canvas);
const audio = createAudio();

function fitCanvas() {
  const scale = Math.min(window.innerWidth / canvas.width, window.innerHeight / canvas.height);
  canvas.style.width = `${Math.floor(canvas.width * scale)}px`;
  canvas.style.height = `${Math.floor(canvas.height * scale)}px`;
}
window.addEventListener('resize', fitCanvas);
fitCanvas();

// ---------------------------------------------------------------- cup state

const cup = {
  raceIndex: 0,
  points: new Array(8).fill(0),
  lastPoints: new Array(8).fill(0),
  standings: [],
  champion: null,
};

let screen = 'title';        // title | race | results
let race = null;
let paused = false;
let finishTimer = 0;
let pointsAwarded = false;
let shake = 0;
let activeButton = null;
let viewTime = 0;

function startAttract() {
  race = createRace(CIRCUITS[0]());
  race.phase = 'racing';
  // Scatter the field so the title backdrop is a race already in motion.
  race.karts.forEach((kart, i) => {
    kart.progress = race.circuit.trackLength * 0.32 - i * SEGMENT_LENGTH * 4.5;
    kart.z = kart.progress % race.circuit.trackLength;
    kart.speed = MAX_SPEED * 0.92;
    kart.x = (i % 3 - 1) * 0.4;
  });
  race.time = 20;
}

function startCup() {
  cup.raceIndex = 0;
  cup.points.fill(0);
  cup.lastPoints.fill(0);
  cup.champion = null;
  startRace();
}

function startRace() {
  race = createRace(CIRCUITS[cup.raceIndex]());
  screen = 'race';
  paused = false;
  finishTimer = 0;
  pointsAwarded = false;
}

function awardPoints() {
  if (pointsAwarded) return;
  pointsAwarded = true;
  race.standings.forEach((kart, i) => {
    cup.lastPoints[kart.id] = CUP_POINTS[i];
    cup.points[kart.id] += CUP_POINTS[i];
  });
  cup.standings = race.karts.slice().sort((a, b) => cup.points[b.id] - cup.points[a.id]);
  cup.champion = cup.standings[0];
}

function isFinalResults() {
  return screen === 'results' && cup.raceIndex >= CIRCUITS.length - 1;
}

function advanceFromResults() {
  if (cup.raceIndex >= CIRCUITS.length - 1) {
    startCup();
  } else {
    cup.raceIndex++;
    startRace();
  }
}

// Autopilot for the title attract race and the post-finish cool-down.
function autopilotInput() {
  const player = race.player;
  const ahead = segmentAt(race.circuit, player.z + SEGMENT_LENGTH * 16);
  const targetX = Math.max(-0.7, Math.min(0.7, -ahead.curve * 0.07));
  return {
    steer: Math.max(-1, Math.min(1, (targetX - player.x) * 1.7)),
    accelerate: true,
    brake: Math.abs(ahead.curve) > 5.2 && player.speed > MAX_SPEED * 0.82,
    drift: false,
    useItem: Boolean(player.item) && Math.random() < 0.01,
  };
}

function handleEvents() {
  for (const event of race.events) {
    const mine = !event.kart || event.kart.isPlayer;
    switch (event.kind) {
      case 'countBeep': audio.countBeep(); break;
      case 'go': audio.go(); break;
      case 'pickup': if (mine) audio.pickup(); break;
      case 'itemReady': audio.itemReady(); break;
      case 'boost': case 'padBoost': if (mine) audio.boost(); break;
      case 'driftBoost': audio.driftBoost(); break;
      case 'shellFire': if (mine) audio.shellFire(); break;
      case 'bananaDrop': if (mine) audio.bananaDrop(); break;
      case 'shield': case 'shieldBlock': if (mine) audio.shield(); break;
      case 'spin': if (mine) { audio.spin(); shake = 14; } break;
      case 'bump': audio.bump(); shake = Math.max(shake, 7); break;
      case 'lap': audio.lap(); break;
      case 'kartFinished': if (mine) audio.finish(); break;
      default: break;
    }
  }
}

const STEP = 1 / 60;
let accumulator = 0;
let lastTimestamp = performance.now();

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - lastTimestamp) / 1000;
  lastTimestamp = now;
  dt = Math.min(dt, 0.1);
  viewTime += dt;
  shake = Math.max(0, shake - dt * 46);

  const controls = input.poll();
  if (controls.mutePressed) audio.toggleMute();
  if (controls.click || controls.confirmPressed) audio.unlock();

  if (screen === 'title') {
    accumulator += dt;
    while (accumulator >= STEP) {
      updateRace(race, STEP, autopilotInput());
      accumulator -= STEP;
    }
    if (race.player.finished || race.time > 75) startAttract();
    renderer.draw(race, { time: viewTime, dt, shake: 0 });
    activeButton = drawTitleScreen(ctx, canvas.width, canvas.height, viewTime, cup).button;
    if (pointInRect(controls.click, activeButton) || controls.confirmPressed) {
      audio.unlock();
      startCup();
    }
  } else if (screen === 'race') {
    if (controls.pausePressed) paused = !paused;
    if (controls.restartPressed && !paused) startRace();
    if (!paused) {
      accumulator += dt;
      while (accumulator >= STEP) {
        const driving = race.phase === 'finished' ? autopilotInput() : controls;
        updateRace(race, STEP, driving);
        handleEvents();
        accumulator -= STEP;
      }
      if (race.phase === 'finished') {
        finishTimer += dt;
        if (finishTimer > 2.4) {
          awardPoints();
          screen = 'results';
        }
      }
    }
    renderer.draw(race, { time: viewTime, dt: paused ? 0 : dt, shake });
    drawHud(ctx, race, { time: viewTime }, canvas.width, canvas.height);
    if (paused) drawPauseOverlay(ctx, canvas.width, canvas.height);
    audio.engine(race.player.speed / MAX_SPEED, race.phase === 'racing', race.player.driftDir !== 0);
  } else if (screen === 'results') {
    // Rivals keep circulating behind the results.
    accumulator += dt;
    while (accumulator >= STEP) {
      updateRace(race, STEP, autopilotInput());
      accumulator -= STEP;
    }
    renderer.draw(race, { time: viewTime, dt, shake: 0 });
    activeButton = drawResultsScreen(ctx, race, canvas.width, canvas.height, cup, isFinalResults()).button;
    if (pointInRect(controls.click, activeButton) || controls.confirmPressed) {
      advanceFromResults();
    }
    audio.engine(0.25, false, false);
  }

  input.consumeEdges();
}

// Screenshot presets freeze a representative moment of the real game.
const shotName = new URLSearchParams(window.location.search).get('shot');
if (shotName) {
  const preset = shotPreset(shotName);
  if (preset) {
    race = preset.race;
    screen = preset.screen;
    if (preset.cup) Object.assign(cup, preset.cup);
    const drawFrozen = () => {
      renderer.draw(race, { time: preset.time, dt: 0, shake: 0 });
      if (screen === 'title') {
        drawTitleScreen(ctx, canvas.width, canvas.height, preset.time, cup);
      } else if (screen === 'results') {
        drawResultsScreen(ctx, race, canvas.width, canvas.height, cup, false);
      } else {
        drawHud(ctx, race, { time: preset.time }, canvas.width, canvas.height);
      }
      window.__shotReady = true;
      requestAnimationFrame(drawFrozen);
    };
    requestAnimationFrame(drawFrozen);
  } else {
    startAttract();
    requestAnimationFrame(frame);
  }
} else {
  startAttract();
  requestAnimationFrame(frame);
}
