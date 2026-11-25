// Downloads the official GTA VI screenshots from Rockstar's site into .cache/vi-shots/.
//
//   node scripts/fetch-vi-screens.mjs
//
// Rockstar publishes them at 3840x2160 on https://www.rockstargames.com/VI (launch gallery and
// media pages). The page bundles reference each file by name plus a content hash, so this reads
// the pages and keeps the named screenshot sets (Jason_Duval_NN, Vice_City_NN...).
// scripts/build-loadscreens.mjs then turns them into the GTA VI slideshow.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const BASE = 'https://www.rockstargames.com';
const PAGES = ['/VI/launch-gallery', '/VI/media'];
const UA = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36' };
const OUT = '.cache/vi-shots';
const SHOT = /\/VI\/_next\/static\/media\/((?:Jason_and_Lucia|Jason_Duval|Lucia_Caminos|Vice_City|Grassrivers|Leonida_Keys|Port_Gellhorn|Ambrosia|Mount_Kalaga)_\d+)\.[^"'\s\\()]+?\.jpg/g;

mkdirSync(OUT, { recursive: true });
const found = new Map();
for (const page of PAGES) {
  const res = await fetch(BASE + page, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${page}`);
  const html = (await res.text()).replace(/\\u002F/g, '/').replace(/\\\//g, '/');
  for (const m of html.matchAll(SHOT)) found.set(m[1], m[0]);
}
for (const [name, path] of found) {
  const file = `${OUT}/${name}.jpg`;
  if (existsSync(file)) continue;
  const res = await fetch(BASE + path, { headers: UA });
  if (!res.ok) throw new Error(`${res.status} ${path}`);
  writeFileSync(file, Buffer.from(await res.arrayBuffer()));
}
console.log(`${found.size} screenshots in ${OUT}`);
