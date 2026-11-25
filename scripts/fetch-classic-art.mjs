// Downloads the extra GTA, GTA London and GTA 2 slideshow art listed in scripts/classic-art.json
// into .cache/classic-art/raw/, and writes each one, cropped, to .cache/classic-art/<id>.png.
//
//   node scripts/fetch-classic-art.mjs
//
// Most of it is DMA Design's own press material (original TIF, PSD and TGA files) and box,
// map and poster scans, all far sharper than the copies on GTA Wiki. Screenshots from the game
// are 640x480 or 800x600 pixel art, so `nearest` enlarges them by a whole factor with
// nearest-neighbour scaling, which keeps every pixel square instead of blurring it.
// scripts/build-loadscreens.mjs then adds them to the slideshows. Needs ffmpeg on PATH.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const UA = { 'User-Agent': 'gta-radio/1.0 (fan site; loading screen artwork)' };
const OUT = '.cache/classic-art';
const art = JSON.parse(readFileSync('scripts/classic-art.json', 'utf8'));

mkdirSync(`${OUT}/raw`, { recursive: true });
for (const [id, a] of Object.entries(art)) {
  if (id.startsWith('_')) continue;
  const ext = decodeURIComponent(new URL(a.url).pathname).match(/\.(jpe?g|png|tiff?|tga|bmp|psd)(?=\/|$)/i)[0].toLowerCase();
  const raw = `${OUT}/raw/${id}${ext}`;
  if (!existsSync(raw)) {
    const res = await fetch(a.url, { headers: UA });
    if (!res.ok) throw new Error(`${res.status} ${a.url}`);
    writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
  }
  // rgb24 first: the TGA screenshots carry an empty alpha channel that would otherwise scale to black.
  const vf = ['format=rgb24'];
  if (a.crop) vf.push(`crop=${a.crop[2]}:${a.crop[3]}:${a.crop[0]}:${a.crop[1]}`);
  if (a.nearest) vf.push(`scale=iw*${a.nearest}:ih*${a.nearest}:flags=neighbor`);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-vf', vf.join(','), '-frames:v', '1', `${OUT}/${id}.png`]);
  console.log(id);
}
