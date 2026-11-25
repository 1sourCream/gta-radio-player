// Turns the generated "gta music" logo (white block "gta" + pink neon "music", on black) into the
// site's brand assets in public/brand/, plus the favicon and share image.
//
//   node scripts/make-brand.mjs [source.png]
//
// The black background is removed without losing the neon glow; see step 1. Needs ffmpeg on PATH.

import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const SRC = process.argv[2] ?? 'scripts/brand/logo-source.png';
const MASK = process.argv[3] ?? 'scripts/brand/logo-mask.png';
const OUT = 'public/brand';
mkdirSync(OUT, { recursive: true });

const probe = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', SRC], { encoding: 'utf8' }).trim().split(',').map(Number);
const [W, H] = probe;
const rgb = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', SRC, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], { maxBuffer: 1 << 28 });

// 1. The logo's solid parts come from a background-removal mask (ElevenLabs birefnet-v2), which
//    keeps the black outline inside the white "gta" plate. The mask cuts the neon glow off, so the
//    glow comes from "unscreening" the source instead: on black, a pixel's brightest channel is
//    how much of it is there. The two are layered: mask on top of the unscreened glow.
const N = W * H;
const mask = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', MASK, '-vf', `scale=${W}:${H}`, '-f', 'rawvideo', '-pix_fmt', 'rgba', '-'], { maxBuffer: 1 << 28 });
const rgba = Buffer.alloc(N * 4);
let x0 = W, y0 = H, x1 = 0, y1 = 0;
for (let i = 0; i < N; i++) {
  const r = rgb[i * 3], g = rgb[i * 3 + 1], b = rgb[i * 3 + 2];
  const m = Math.max(r, g, b);
  const glow = m < 10 ? 0 : m / 255; // drop the faint compression noise in the black
  const solid = mask[i * 4 + 3] / 255;
  const alpha = solid + glow * (1 - solid);
  // Premultiplied colour is the source pixel either way (the source is the logo on black).
  const c = [r, g, b].map((v) => (alpha ? Math.min(255, Math.round(v / alpha)) : 0));
  rgba[i * 4] = c[0];
  rgba[i * 4 + 1] = c[1];
  rgba[i * 4 + 2] = c[2];
  rgba[i * 4 + 3] = Math.round(alpha * 255);
  if (alpha > 0.1) {
    const x = i % W, y = (i / W) | 0;
    if (x < x0) x0 = x;
    if (x > x1) x1 = x;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
}
// 3. Crop to the logo with a little room for the glow, and write the sizes the site uses.
const pad = Math.round((x1 - x0) * 0.04);
const cx = Math.max(0, x0 - pad), cy = Math.max(0, y0 - pad);
const cw = Math.min(W, x1 + pad + 1) - cx, ch = Math.min(H, y1 + pad + 1) - cy;
writeFileSync('.cache/brand-rgba.raw', rgba);
const raw = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${W}x${H}`, '-i', '.cache/brand-rgba.raw'];
const crop = `crop=${cw}:${ch}:${cx}:${cy}`;
const ff = (args) => execFileSync('ffmpeg', [...raw, ...args]);
ff(['-vf', `${crop},format=rgba`, `${OUT}/logo.png`]);
ff(['-vf', `${crop},format=yuva420p`, '-c:v', 'libwebp', '-quality', '90', `${OUT}/logo.webp`]);
ff(['-vf', `${crop},scale=480:-2:flags=lanczos,format=rgba`, `${OUT}/logo-480.png`]);
ff(['-vf', `${crop},scale=480:-2:flags=lanczos,format=yuva420p`, '-c:v', 'libwebp', '-quality', '90', `${OUT}/logo-480.webp`]);

// Icons: the logo centred on black, square. Share image: the logo on black at 1200x630.
const onBlack = (w, h, scale, file) =>
  ff(['-f', 'lavfi', '-i', `color=c=black:s=${w}x${h}`, '-filter_complex', `[0]${crop},scale=${Math.round(w * scale)}:-2:flags=lanczos[l];[1][l]overlay=(W-w)/2:(H-h)/2:format=auto,format=rgb24`, '-frames:v', '1', file]);
onBlack(512, 512, 0.9, `${OUT}/icon-512.png`);
onBlack(192, 192, 0.9, `${OUT}/icon-192.png`);
onBlack(180, 180, 0.9, 'public/apple-touch-icon.png');
onBlack(64, 64, 0.96, 'public/favicon.png');
onBlack(1200, 630, 0.55, `${OUT}/og.png`);
console.log(`logo ${cw}x${ch} -> ${OUT}`);
if (!existsSync(`${OUT}/og.png`)) process.exit(1);
