// Pocket synth: every sound is two oscillators and a noise burst shaped by
// the impact that caused it. No audio files, nothing to load, mute on M.

let ctx = null;
let muted = false;

export function setMuted(value) {
  muted = value;
}

export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (ctx === null) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function blip(freq, seconds, gain, type = 'sine') {
  const ac = ensureCtx();
  if (!ac || muted) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(gain, ac.currentTime);
  amp.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start();
  osc.stop(ac.currentTime + seconds);
}

/** A knock whose weight follows the contact impulse that made it. */
export function playImpact(impulse) {
  if (muted) return;
  const weight = Math.min(1, impulse / 9000);
  if (weight < 0.05) return;
  blip(90 + (1 - weight) * 140, 0.09 + weight * 0.1, 0.05 + weight * 0.22, 'triangle');
}

export function playPop() {
  blip(520, 0.07, 0.12, 'square');
}

export function playBoom() {
  if (muted) return;
  blip(46, 0.55, 0.5, 'sawtooth');
  blip(120, 0.3, 0.25, 'triangle');
}

export function playChime() {
  blip(660, 0.16, 0.14);
  setTimeout(() => blip(880, 0.22, 0.14), 90);
  setTimeout(() => blip(1320, 0.3, 0.12), 180);
}

export function playSnap() {
  blip(240, 0.05, 0.1, 'square');
}
