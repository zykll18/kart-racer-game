// input.js — keyboard and mouse controls for Lantern Grand Prix.
// Arrows / WASD drive, Shift drifts, E or Space uses the held item.
// The mouse also steers (pointer left/right of centre) and a click uses
// the item; buttons on the title and results screens are clickable.

export function createInput(canvas) {
  const keys = new Set();
  const state = {
    steer: 0,
    accelerate: false,
    brake: false,
    drift: false,
    useItem: false,      // edge-triggered, consumed by main.js
    pausePressed: false,
    restartPressed: false,
    mutePressed: false,
    confirmPressed: false,
    mouseSteer: 0,
    mouseActive: false,
    click: null,         // { x, y } in canvas coordinates, consumed by main.js
  };

  const GAME_KEYS = new Set([
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space',
    'KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyE', 'KeyP', 'KeyR', 'KeyM',
    'ShiftLeft', 'ShiftRight', 'Enter',
  ]);

  window.addEventListener('keydown', (e) => {
    if (GAME_KEYS.has(e.code)) e.preventDefault();
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyE' || e.code === 'Space') state.useItem = true;
    if (e.code === 'KeyP' || e.code === 'Escape') state.pausePressed = true;
    if (e.code === 'KeyR') state.restartPressed = true;
    if (e.code === 'KeyM') state.mutePressed = true;
    if (e.code === 'Enter' || e.code === 'Space') state.confirmPressed = true;
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  function canvasPoint(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  canvas.addEventListener('pointermove', (e) => {
    const p = canvasPoint(e);
    const offset = (p.x - canvas.width / 2) / (canvas.width * 0.32);
    state.mouseSteer = Math.max(-1, Math.min(1, offset));
    state.mouseActive = Math.abs(offset) > 0.12;
  });
  canvas.addEventListener('pointerdown', (e) => {
    state.click = canvasPoint(e);
    state.useItem = true;
    state.confirmPressed = true;
  });
  canvas.addEventListener('pointerleave', () => { state.mouseActive = false; });

  function poll() {
    const left = keys.has('ArrowLeft') || keys.has('KeyA');
    const right = keys.has('ArrowRight') || keys.has('KeyD');
    let steer = (right ? 1 : 0) - (left ? 1 : 0);
    if (steer === 0 && state.mouseActive) steer = state.mouseSteer;
    state.steer = steer;
    state.accelerate = keys.has('ArrowUp') || keys.has('KeyW');
    state.brake = keys.has('ArrowDown') || keys.has('KeyS');
    state.drift = keys.has('ShiftLeft') || keys.has('ShiftRight');
    return state;
  }

  function consumeEdges() {
    state.useItem = false;
    state.pausePressed = false;
    state.restartPressed = false;
    state.mutePressed = false;
    state.confirmPressed = false;
    state.click = null;
  }

  return { state, poll, consumeEdges };
}

export function pointInRect(point, rect) {
  return point && rect
    && point.x >= rect.x && point.x <= rect.x + rect.w
    && point.y >= rect.y && point.y <= rect.y + rect.h;
}
