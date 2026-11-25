// Makes the phone-size copy of each loading screen: NN-m.webp, 1280 px wide, next to NN.webp.
// A portrait phone shows the art at the screen's width (360-430 CSS px, about 1080-1290 device
// pixels at 3x), so the 1920 px original costs twice the bytes and 2.25x the decoded memory for
// no visible gain. src/background.ts picks the copy when it is sharp enough for the screen.
//
//   node scripts/phone-art.mjs            (all games)
//   node scripts/phone-art.mjs vi ctw     (some games)
//
// scripts/build-loadscreens.mjs makes these too, from the original files. Needs ffmpeg with libwebp.

import { readdirSync, statSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';

export const PHONE_W = 1280;

const root = 'public/loadscreens';
const only = process.argv.slice(2);
let before = 0;
let after = 0;
let n = 0;
for (const game of readdirSync(root)) {
  const dir = join(root, game);
  if (!statSync(dir).isDirectory() || (only.length && !only.includes(game))) continue;
  for (const f of readdirSync(dir)) {
    if (!/^\d+\.webp$/.test(f)) continue;
    const src = join(dir, f);
    const w = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=width', '-of', 'csv=p=0', src]).toString().trim());
    if (!(w > PHONE_W)) continue;
    const out = src.replace(/\.webp$/, '-m.webp');
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-vf', `scale=${PHONE_W}:-2:flags=lanczos,format=yuv420p`, '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', out]);
    before += statSync(src).size;
    after += statSync(out).size;
    n++;
  }
}
console.log(`${n} phone copies: ${(before / 1048576).toFixed(1)} MB -> ${(after / 1048576).toFixed(1)} MB`);
