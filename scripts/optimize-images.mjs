// Makes WebP copies of the station and game logos at the sizes the site shows them, so the wheel,
// the badges and the title card load and decode a fraction of the PNG bytes. The PNGs stay as the
// sources (and as the media-session artwork).
//
//   node scripts/optimize-images.mjs
//
// Needs ffmpeg with libwebp on PATH.

import { readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

/** Folder, longest side in pixels (about 2x the largest size it is drawn at). */
const SETS = [
  ['public/logos', 256], // wheel slots, up to ~110 CSS px
  ['public/games', 192], // badges, 36 CSS px tall
  ['public/logos-hd', 1120], // title card, up to 560 CSS px wide
];

const pngs = (dir) =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return pngs(p);
    return f.endsWith('.png') ? [p] : [];
  });

let before = 0;
let after = 0;
for (const [dir, max] of SETS) {
  for (const png of pngs(dir)) {
    const out = png.replace(/\.png$/, '.webp');
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', png, '-vf', `scale='min(${max},iw)':'min(${max},ih)':force_original_aspect_ratio=decrease:flags=lanczos,format=yuva420p`, '-c:v', 'libwebp', '-quality', '90', out]);
    before += statSync(png).size;
    after += statSync(out).size;
  }
}
console.log(`logos: ${(before / 1048576).toFixed(1)} MB png -> ${(after / 1048576).toFixed(1)} MB webp`);
