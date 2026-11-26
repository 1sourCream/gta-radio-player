/**
 * Radio static for station switches. The sound is synthesised with Web Audio
 * (band-passed white noise with a little crackle), so nothing is downloaded.
 * The picture is a faint canvas noise flash over the background.
 *
 * One AudioContext for the whole visit. It is suspended whenever no static plays, and static never
 * plays while the page is hidden, so in the background (screen locked) only the <audio> element
 * makes sound and Web Audio never competes with it for the audio session.
 */

/** Level at full volume. Half of what it was: static is a cue, not a blast. */
const BASE = 0.08;

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let active: { src: AudioBufferSourceNode; gain: GainNode } | null = null;
/** The user's volume, 0-100: static follows it with the same curve as the music (linear). */
let userVolume = 100;
let suspendTimer = 0;

function audio(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  window.clearTimeout(suspendTimer);
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  return ctx;
}

/** Let the audio hardware go once the static has faded out. */
function suspendSoon(ms: number): void {
  window.clearTimeout(suspendTimer);
  suspendTimer = window.setTimeout(() => {
    if (!active && ctx?.state === 'running') void ctx.suspend().catch(() => {});
  }, ms);
}

function noiseBuffer(ac: AudioContext): AudioBuffer {
  if (noise) return noise;
  const length = ac.sampleRate * 2;
  noise = ac.createBuffer(1, length, ac.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const crackle = Math.random() < 0.0015 ? (Math.random() * 2 - 1) * 3 : 0;
    data[i] = (Math.random() * 2 - 1) * 0.6 + crackle;
  }
  return noise;
}

/** Call inside a user gesture once so later static can play. */
export function unlockStatic(): void {
  if (document.hidden) return;
  audio();
  suspendSoon(400);
}

/** The music's volume (0-100), or 100 where the browser ignores it (iOS): BASE is then the level. */
export function setStaticVolume(v: number): void {
  userVolume = Math.max(0, Math.min(100, v));
  if (active && ctx) {
    const level = BASE * (userVolume / 100);
    active.gain.gain.cancelScheduledValues(ctx.currentTime);
    active.gain.gain.setTargetAtTime(level * 0.55, ctx.currentTime, 0.05);
  }
}

/** Start static. It holds until stopStatic() or `maxMs`, whichever comes first. Never in the background. */
export function startStatic(maxMs = 2600): void {
  if (document.hidden) return;
  const volume = BASE * (userVolume / 100);
  stopStatic(0);
  if (volume <= 0) {
    flash();
    return;
  }
  const ac = audio();
  if (!ac) return;
  const src = ac.createBufferSource();
  src.buffer = noiseBuffer(ac);
  src.loop = true;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 2400;
  band.Q.value = 0.55;
  const gain = ac.createGain();
  const now = ac.currentTime;
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(volume, now + 0.02);
  gain.gain.setTargetAtTime(volume * 0.55, now + 0.18, 0.12);
  src.connect(band).connect(gain).connect(ac.destination);
  src.start(now, Math.random());
  active = { src, gain };
  const mine = active;
  window.setTimeout(() => {
    if (active === mine) stopStatic();
  }, maxMs);
  flash();
}

export function stopStatic(fadeMs = 220): void {
  if (!active || !ctx) return;
  const { src, gain } = active;
  active = null;
  const now = ctx.currentTime;
  gain.gain.cancelScheduledValues(now);
  gain.gain.setValueAtTime(gain.gain.value, now);
  gain.gain.linearRampToValueAtTime(0, now + fadeMs / 1000);
  src.stop(now + fadeMs / 1000 + 0.02);
  suspendSoon(fadeMs + 200);
}

// Leaving the page (screen locked, another app) cuts any static at once and lets Web Audio go.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden || !ctx) return;
  stopStatic(0);
  window.clearTimeout(suspendTimer);
  if (ctx.state === 'running') void ctx.suspend().catch(() => {});
});

let canvas: HTMLCanvasElement | null = null;
let raf = 0;

export function mountStaticCanvas(el: HTMLCanvasElement): void {
  canvas = el;
}

function flash(durationMs = 420): void {
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const c = canvas;
  const g = c.getContext('2d');
  if (!g) return;
  // Low resolution noise, scaled up with CSS, reads as analogue grain and costs nothing.
  c.width = 240;
  c.height = 135;
  const img = g.createImageData(c.width, c.height);
  const start = performance.now();
  cancelAnimationFrame(raf);
  c.classList.add('on');
  const draw = (t: number) => {
    const p = (t - start) / durationMs;
    if (p >= 1) {
      c.classList.remove('on');
      return;
    }
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = (Math.random() * 255) | 0;
      d[i] = d[i + 1] = d[i + 2] = v;
      d[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    raf = requestAnimationFrame(draw);
  };
  raf = requestAnimationFrame(draw);
}
