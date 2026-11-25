/**
 * Radio static for station switches. The sound is synthesised with Web Audio
 * (band-passed white noise with a little crackle), so nothing is downloaded.
 * The picture is a faint canvas noise flash over the background.
 */

let ctx: AudioContext | null = null;
let noise: AudioBuffer | null = null;
let active: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

function audio(): AudioContext | null {
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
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
  audio();
}

/** Start static. It holds until stopStatic() or `maxMs`, whichever comes first. */
export function startStatic(volume = 0.16, maxMs = 2600): void {
  const ac = audio();
  if (!ac) return;
  stopStatic(0);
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
}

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
