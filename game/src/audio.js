// audio.js — synthesized sound for Lantern Grand Prix.
// Engine hum, drift skid, item jingles, countdown beeps and a small
// pentatonic festival loop, all generated with WebAudio. No audio files.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let skidSource = null;
  let skidGain = null;
  let musicTimer = null;
  let muted = false;
  let step = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    startEngine();
    startMusic();
    return true;
  }

  function startEngine() {
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 720;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(master);
    engineOsc.start();

    // Looping noise buffer for tyre skid.
    const len = ctx.sampleRate;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    skidSource = ctx.createBufferSource();
    skidSource.buffer = buffer;
    skidSource.loop = true;
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1900;
    band.Q.value = 1.4;
    skidGain = ctx.createGain();
    skidGain.gain.value = 0;
    skidSource.connect(band).connect(skidGain).connect(master);
    skidSource.start();
  }

  // Festival loop: plucked pentatonic melody over a soft bass pulse.
  const MELODY = [523, 587, 659, 784, 880, 784, 659, 587, 523, 587, 659, 587, 440, 523, 587, 0,
                  523, 587, 659, 784, 1047, 880, 784, 659, 587, 659, 523, 440, 392, 440, 523, 0];
  const BASS = [131, 0, 196, 0, 147, 0, 196, 0, 131, 0, 196, 0, 110, 0, 165, 0];

  function pluck(freq, time, dur, gainValue, type = 'triangle') {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    osc.connect(gain).connect(master);
    osc.start(time);
    osc.stop(time + dur + 0.05);
  }

  function startMusic() {
    if (musicTimer) return;
    const tickMs = 205;
    musicTimer = setInterval(() => {
      if (!ctx || muted) return;
      const t = ctx.currentTime + 0.03;
      const note = MELODY[step % MELODY.length];
      if (note) pluck(note, t, 0.34, 0.055);
      const bass = BASS[Math.floor(step / 2) % BASS.length];
      if (step % 2 === 0 && bass) pluck(bass, t, 0.5, 0.075, 'sine');
      step++;
    }, tickMs);
  }

  function tone(freq, dur, gainValue = 0.16, type = 'square', slideTo = null) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainValue, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  function noiseBurst(dur, gainValue, filterFreq) {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.value = gainValue;
    src.connect(filter).connect(gain).connect(master);
    src.start();
  }

  return {
    unlock() { ensure(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.55;
      return muted;
    },
    engine(speedPercent, racing, drifting) {
      if (!ctx) return;
      const target = racing ? 0.028 + Math.abs(speedPercent) * 0.05 : 0.012;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + Math.abs(speedPercent) * 165, ctx.currentTime, 0.06);
      skidGain.gain.setTargetAtTime(drifting ? 0.075 : 0, ctx.currentTime, 0.05);
    },
    countBeep() { tone(440, 0.16, 0.18); },
    go() { tone(880, 0.5, 0.2); tone(1320, 0.5, 0.1); },
    pickup() { tone(784, 0.1, 0.14, 'triangle'); setTimeout(() => tone(1047, 0.14, 0.14, 'triangle'), 70); },
    itemReady() { tone(659, 0.09, 0.13, 'triangle'); setTimeout(() => tone(988, 0.16, 0.13, 'triangle'), 80); },
    boost() { noiseBurst(0.55, 0.2, 2600); tone(300, 0.45, 0.1, 'sawtooth', 900); },
    driftBoost() { noiseBurst(0.4, 0.16, 3200); },
    shellFire() { tone(1200, 0.28, 0.12, 'sawtooth', 420); },
    bananaDrop() { tone(520, 0.14, 0.1, 'sine', 240); },
    shield() { tone(1047, 0.3, 0.1, 'sine', 1568); },
    spin() { tone(700, 0.55, 0.16, 'square', 160); noiseBurst(0.3, 0.14, 900); },
    bump() { noiseBurst(0.12, 0.16, 700); },
    lap() { tone(784, 0.12, 0.14, 'triangle'); setTimeout(() => tone(1047, 0.2, 0.14, 'triangle'), 110); },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.42, 0.16, 'triangle'), i * 150));
    },
  };
}
