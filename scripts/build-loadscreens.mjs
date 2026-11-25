// Builds the loading-screen slideshows from the original game artwork on GTA Wiki (Fandom).
//
//   node scripts/build-loadscreens.mjs
//
// Downloads each file through the MediaWiki API into .cache/ls/, converts it to WebP under
// public/loadscreens/<game>/, and writes src/data/loadscreens.json plus public/loadscreens/CREDITS.md.
// Needs ffmpeg with libwebp on PATH.
//
// GTA III stores its loading screens as 512x512 textures that the game stretches to a 4:3 screen,
// so those are resized to 4:3 here (1440x1080) to look as they did.
//
// Vice City, San Andreas and GTA IV use widescreen (16:9) versions of their loading screens, read from
// .cache/widescreen/<game>/ (made by scripts/extract-widescreen.mjs and scripts/extract-iv.mjs from the packs in .cache/packs/).
//
// For each screen the build also records the colour along each edge when that edge is one flat
// colour (GTA III's art mostly sits on black). The site fills the space beside such art with that
// colour, so the art looks full screen; other art gets a blurred glow instead.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const UA = { 'User-Agent': 'gta-radio/1.0 (fan site; loading screen artwork)' };
const API = 'https://gta.fandom.com/api.php';

/** Files per game, in the order they are listed on the wiki's Entry Screen article. */
const SETS = {
  // The 2D games' own loading screens have a progress bar and "Loading" printed on them, so and
  // keeps a horizontal stretch of each (fractions of the height, top to bottom) without them. The
  // rest is official artwork, box art and adverts.
  // `art:<id>` items are DMA Design press material and box scans, far sharper than the wiki's
  // copies, read from .cache/classic-art/<id>.png (made by scripts/fetch-classic-art.mjs from the
  // sources listed in scripts/classic-art.json).
  gta1: {
    files: ['art:gta1-ects-poster', 'Poster-GTA1-Original.jpg', 'art:gta1-sa13', 'art:gta1-asc-ad', 'art:gta1-pcgameparade', 'GTA1 Box Art.jpg', 'art:gta1-image18'],
  },
  london: {
    files: ['art:london-se-front', 'EntryScreen-GTALondon-LOADSC2.png', 'art:london-se-map', 'RodneyMorash-Artwork.jpg', 'art:london-se-poster', 'GTALondon1961-InfoboxImage.jpg'],
    band: { 'EntryScreen-GTALondon-LOADSC2.png': [0.18, 1] },
  },
  gta2: {
    files: ['art:gta2-keyart-b', 'Artwork-AnywhereCity-GTA2.jpg', 'art:gta2-assassin', 'EntryScreen-GTA2-LOADSC1.png', 'ClaudeSpeed-GTA2-Artwork.png', 'art:gta2-redneck2', 'GTA2 Box Art.jpg', 'CopCar-GTA2-Concept.gif', 'art:gta2-yakuza2', 'GTA2 movie (GTA2) (Yakuza meeting).jpg'],
    band: { 'EntryScreen-GTA2-LOADSC1.png': [0, 0.84] },
  },
  gta3: {
    stretch43: true,
    // GTA III's art is drawn on black, so it fades to black at the sides even where a figure meets the edge.
    fill: '#000000',
    files: ['ElBurro', 'MickeyHamfists', 'Kenji&Asuka', 'DonaldLove', 'Miguel&Maria', 'Misty', 'Triad', '8Ball', 'KenjiKasen', '8Ball&Misty', 'JoeyLeone', 'JoeyLeone2', 'PhilCassidy', 'Kenji&Asuka2', 'Yardie', 'Yardie2', 'SalvatoreLeone', 'DonaldLove2', 'ToniCipriani', 'Misty2', 'Miguel', 'MariaLatore', '8Ball2'].map((n) => `Loadscreen-GTAIII-${n}.png`),
  },
  vc: { local: '.cache/widescreen/vc' },
  lcs: {
    files: ['EntryScreen-GTALCSPSP-Salvatore.png', 'EntryScreen-GTALCSAndroid-PoliceMaverick.png', 'EntryScreen-GTALCSPSP-ToshikoKasen.png', 'EntryScreen-GTALCSMobile-Freeway.png', 'EntryScreen-GTALCSPSP-Vincenzo.png', 'EntryScreen-GTALCSMobile-TaxiVanCollision.png', 'EntryScreen-GTALCS-Ray.png', 'Kuruma-GTALCS-Artwork.jpg', 'EntryScreen-GTALCSMobile-GreenFreeway.png'],
  },
  // Its in-game loading screens have the title logo painted in, so official artwork without it.
  vcs: {
    files: ['Artwork-GTAVCS-InfernusGirl.png', 'ArmandoMendez-GTAVCS-Artwork.jpg', 'Artwork-GTAVCS-TwoGirls.jpg', 'Cholos-GTAVCS-Artwork.PNG', 'Artwork-GTAVCS-GonzalezOnReefer.png', 'DiegoMendez-Artwork.jpg', 'Artwork-GTAVCS-TrailerParkMafiaMember.png', 'Victor&LanceVance-Artwork.jpg', 'UmbertoRobina-Artwork-GTAVCS.png', 'MartyJayWilliams-Artwork.jpg'],
  },
  sa: { local: '.cache/widescreen/sa' },
  iv: { local: '.cache/widescreen/iv' },
  // Rockstar's wallpapers have the title logo and Rockstar badge printed along the bottom, so
  // `keep` crops each to its top part (fraction of the height). Mr. Wong's artwork is clean.
  ctw: {
    files: ['GTAChinatownWars-Wallpapers-HuangSniper.jpg', 'GTAChinatownWars-Wallpapers-KungFuLing.jpg', 'GTAChinatownWars-Wallpapers-Jaoming.jpg', 'Mr.Wong-GTACW-artwork.jpg', 'GTAChinatownWars-Wallpapers-Wade.jpg', 'GTAChinatownWars-Wallpapers-TakeOut.jpg', 'GTAChinatownWars-Wallpapers-KungFuFight.jpg', 'Artwork-LingShan2-GTACW.jpg', 'GTAChinatownWars-Wallpapers-Kenny.jpg'],
    keep: { 'GTAChinatownWars-Wallpapers-HuangSniper.jpg': 0.7, 'GTAChinatownWars-Wallpapers-KungFuLing.jpg': 0.7, 'GTAChinatownWars-Wallpapers-Jaoming.jpg': 0.7, 'GTAChinatownWars-Wallpapers-Wade.jpg': 0.7, 'GTAChinatownWars-Wallpapers-TakeOut.jpg': 0.7, 'GTAChinatownWars-Wallpapers-KungFuFight.jpg': 0.7, 'Artwork-LingShan2-GTACW.jpg': 0.7, 'GTAChinatownWars-Wallpapers-Kenny.jpg': 0.7 },
  },
  v: {
    // The in-game entry-screen textures (16:9, a few 2:1), full bleed with no logo or menu.
    files: ['MichaelCityscape', 'FranklinVespucci', 'TrevorYellowJackInn', 'BeachBum', 'MichaelVengelico', 'ChopChamberlainHills', "TrevorO'Neils", 'Starlet', 'Bikers', 'FranklinVinewoodHills', 'Heists', 'MichaelDarnellBros', 'DeniseChamberlainHills', 'TrevorPort', 'HighLife', 'Lazlow', 'FranklinChamberlainHills', 'Hipster', 'Casino', 'Steve', 'Tonya'].map((n) => `EntryScreen-GTAO-TextureFiles-${n}.png`),
  },
  // Rockstar's official screenshots, 16:9 at 3840x2160 (scripts/fetch-vi-screens.mjs).
  vi: { local: '.cache/vi-shots', spread: true },
};

const MAX_W = 1920;
const PHONE_W = 1280; // keep in step with scripts/phone-art.mjs and src/background.ts

async function api(params) {
  const r = await fetch(`${API}?${new URLSearchParams({ format: 'json', ...params })}`, { headers: UA });
  if (!r.ok) throw new Error(`${r.status} ${API}`);
  return r.json();
}

async function info(files) {
  const out = new Map();
  for (let i = 0; i < files.length; i += 40) {
    const r = await api({ action: 'query', titles: files.slice(i, i + 40).map((f) => `File:${f}`).join('|'), prop: 'imageinfo', iiprop: 'size|url' });
    const norm = new Map((r.query.normalized ?? []).map((n) => [n.to, n.from]));
    for (const p of Object.values(r.query.pages)) {
      const ii = p.imageinfo?.[0];
      const asked = (norm.get(p.title) ?? p.title).slice(5);
      if (ii) out.set(asked, { w: ii.width, h: ii.height, url: ii.url, title: p.title });
    }
  }
  return out;
}

const ART = JSON.parse(readFileSync('scripts/classic-art.json', 'utf8'));

const safe = (f) => f.replace(/[^\w.-]+/g, '_');

const ONLY = process.argv.slice(2);
const data = ONLY.length && existsSync('src/data/loadscreens.json') ? JSON.parse(readFileSync('src/data/loadscreens.json', 'utf8')) : {};
const credits = ['# Loading screen credits', '', 'Original loading-screen artwork from each game, as collected on GTA Wiki (Fandom), Entry Screen article: https://gta.fandom.com/wiki/Entry_Screen. GTA, GTA London and GTA 2 also use DMA Design press material and box and poster scans from the Internet Archive (`scripts/fetch-classic-art.mjs`), credited per file below. All artwork is © Rockstar Games / Take-Two Interactive. Built with `scripts/build-loadscreens.mjs`.', ''];

/**
 * The colour along one edge of an image when that edge is a single flat colour, else null.
 * Samples a thin strip along the edge, averaged across its width into 32 points along its length.
 */
function edgeColour(file, side) {
  const strip = { l: 'crop=max(2\\,iw*0.012):ih:0:0', r: 'crop=max(2\\,iw*0.012):ih:iw-ow:0', t: 'crop=iw:max(2\\,ih*0.012):0:0', b: 'crop=iw:max(2\\,ih*0.012):0:ih-oh' }[side];
  const size = side === 'l' || side === 'r' ? '1:32' : '32:1';
  const px = execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-i', file, '-vf', `${strip},scale=${size}:flags=area`, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-']);
  const mean = [0, 1, 2].map((k) => {
    let s = 0;
    for (let i = k; i < px.length; i += 3) s += px[i];
    return s / (px.length / 3);
  });
  let dev = 0;
  for (let i = 0; i < px.length; i++) dev = Math.max(dev, Math.abs(px[i] - mean[i % 3]));
  if (dev > 14) return null;
  return `#${mean.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}

function edges(file) {
  const out = {};
  for (const side of ['l', 'r', 't', 'b']) {
    const c = edgeColour(file, side);
    if (c) out[side] = c;
  }
  return Object.keys(out).length ? out : undefined;
}

/** Uses the set's fill colour for any side edge that isn't one flat colour. */
function withFill(edge, fill) {
  if (!fill) return edge;
  return { l: fill, r: fill, ...edge };
}

/** A local set: every NN.png in a folder, already at its final shape. With `spread`, any image in the folder, reordered so neighbours come from different named groups. */
function localFiles(dir, spread = false) {
  if (!existsSync(dir)) throw new Error(`missing ${dir}; run scripts/extract-widescreen.mjs first`);
  if (spread) {
    const all = readdirSync(dir).filter((f) => /\.(png|jpe?g)$/i.test(f)).sort();
    // Step through the sorted list with a stride that shares no factor with its length,
    // so every file appears once and files from the same set (Jason_Duval_11, _12...) are spaced out.
    let step = 7;
    const gcd = (a, b) => (b ? gcd(b, a % b) : a);
    while (gcd(step, all.length) !== 1) step += 1;
    return all.map((_, i) => ({ raw: `${dir}/${all[(i * step) % all.length]}`, w: 3840, h: 2160 }));
  }
  return readdirSync(dir)
    .filter((f) => /^\d+\.png$/.test(f))
    .sort((a, b) => parseInt(a, 10) - parseInt(b, 10))
    .map((f) => ({ raw: `${dir}/${f}`, w: 3840, h: 2160 }));
}

for (const [game, set] of Object.entries(SETS)) {
  if (ONLY.length && !ONLY.includes(game)) continue;
  const meta = set.local ? new Map() : await info(set.files.filter((f) => !f.startsWith('art:')));
  const cacheDir = `.cache/ls/${game}`;
  const outDir = `public/loadscreens/${game}`;
  mkdirSync(cacheDir, { recursive: true });
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });
  data[game] = [];
  if (!set.local) credits.push(`## ${game}`, '');
  let n = 0;
  const items = set.local ? localFiles(set.local, set.spread) : set.files;
  for (const item of items) {
    let raw;
    let m;
    if (set.local) {
      raw = item.raw;
      m = item;
    } else if (item.startsWith('art:')) {
      const id = item.slice(4);
      raw = `.cache/classic-art/${id}.png`;
      if (!existsSync(raw)) throw new Error(`missing ${raw}; run scripts/fetch-classic-art.mjs first`);
      const [w, h] = execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', raw], { encoding: 'utf8' }).trim().split(',').map(Number);
      m = { w, h, title: `File:${ART[id].title}`, credit: ART[id].credit };
    } else {
      m = meta.get(item);
      if (!m) {
        console.warn(`missing on wiki: ${item}`);
        continue;
      }
      raw = `${cacheDir}/${safe(item)}`;
      if (!existsSync(raw)) {
        const res = await fetch(m.url, { headers: UA });
        if (!res.ok) throw new Error(`${res.status} ${m.url}`);
        writeFileSync(raw, Buffer.from(await res.arrayBuffer()));
      }
      const keep = set.keep?.[item];
      if (keep) {
        const cropped = `${cacheDir}/top-${safe(item)}.png`;
        const ch = Math.round((m.h * keep) / 2) * 2;
        if (!existsSync(cropped)) execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-vf', `crop=iw:${ch}:0:0`, cropped]);
        raw = cropped;
        m = { ...m, h: ch };
      }
      const band = set.band?.[item];
      if (band) {
        const cropped = `${cacheDir}/band-${safe(item)}.png`;
        const y = Math.round((m.h * band[0]) / 2) * 2;
        const ch = Math.round((m.h * (band[1] - band[0])) / 2) * 2;
        if (!existsSync(cropped)) execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-vf', `crop=iw:${ch}:0:${y}`, '-frames:v', '1', cropped]);
        raw = cropped;
        m = { ...m, h: ch };
      }
    }
    n += 1;
    const name = String(n).padStart(2, '0');
    let w;
    let h;
    let vf;
    if (set.stretch43) {
      [w, h] = [1440, 1080];
      vf = `scale=${w}:${h}:flags=lanczos,unsharp=5:5:0.45:5:5:0`;
    } else {
      const s = Math.min(1, MAX_W / m.w) * (m.w < 1000 ? MAX_W / 1.5 / m.w : 1);
      w = Math.round((m.w * s) / 2) * 2;
      h = Math.round((m.h * s) / 2) * 2;
      vf = `scale=${w}:${h}:flags=lanczos${s > 1 ? ',unsharp=5:5:0.4:5:5:0' : ''}`;
    }
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-vf', `${vf},format=yuv420p`, '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', `${outDir}/${name}.webp`]);
    // Phone-size copy (see scripts/phone-art.mjs), made from the original rather than the WebP.
    if (w > PHONE_W) execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-vf', `${vf},scale=${PHONE_W}:-2:flags=lanczos,format=yuv420p`, '-c:v', 'libwebp', '-quality', '84', '-compression_level', '6', `${outDir}/${name}-m.webp`]);
    // The blurred layers around the art are blurred here, once, instead of with CSS filters that
    // the browser would redo on every frame of the push-in (and under the wheel's own blur).
    //   -glow: the whole screen behind everything, heavily blurred and darkened.
    //   -soft / -haze: the art's edge, lightly / heavily blurred, for its mirrored continuation.
    // The source is tiled 3x3 with mirrored neighbours before blurring, so the blur wraps the
    // same way the site mirrors the art, and the edges carry on without a seam.
    const mirrored = (w, sigma, look) =>
      `scale=${w}:-2:flags=area,split=9[a][b][c][d][e][f][g][h][i];` +
      '[a]hflip,vflip[a1];[b]vflip[b1];[c]hflip,vflip[c1];[a1][b1][c1]hstack=3[top];' +
      '[d]hflip[d1];[f]hflip[f1];[d1][e][f1]hstack=3[mid];' +
      '[g]hflip,vflip[g1];[h]vflip[h1];[i]hflip,vflip[i1];[g1][h1][i1]hstack=3[bot];' +
      `[top][mid][bot]vstack=3,gblur=sigma=${sigma},crop=iw/3:ih/3:iw/3:ih/3,${look}`;
    const bake = (graph, out, q) => execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', `${outDir}/${name}.webp`, '-filter_complex', graph, '-c:v', 'libwebp', '-quality', String(q), `${outDir}/${name}-${out}.webp`]);
    bake(mirrored(128, 3, 'eq=saturation=1.1,colorchannelmixer=rr=0.8:gg=0.8:bb=0.8'), 'glow', 70);
    bake(mirrored(480, 4, 'colorchannelmixer=rr=0.96:gg=0.96:bb=0.96'), 'soft', 74);
    bake(mirrored(320, 7, 'eq=saturation=1.08,colorchannelmixer=rr=0.86:gg=0.86:bb=0.86'), 'haze', 72);    data[game].push({ src: `/loadscreens/${game}/${name}.webp`, glow: `/loadscreens/${game}/${name}-glow.webp`, soft: `/loadscreens/${game}/${name}-soft.webp`, haze: `/loadscreens/${game}/${name}-haze.webp`, w, h, edge: withFill(edges(`${outDir}/${name}.webp`), set.fill) });
    if (m.credit) credits.push(`- \`${name}.webp\`: ${m.title.slice(5)} (${m.w}x${m.h}), ${m.credit}`);
    else if (!set.local) credits.push(`- \`${name}.webp\`: ${m.title.slice(5)} (${m.w}x${m.h}), https://gta.fandom.com/wiki/${encodeURIComponent(m.title.replace(/ /g, '_'))}`);
  }
  if (!set.local) credits.push('');
  console.log(`${game}: ${data[game].length} screens`);
}

// Keep games in SETS order, so a partial rebuild writes the same file a full one would.
const ordered = Object.fromEntries(Object.keys(SETS).filter((g) => data[g]).map((g) => [g, data[g]]));
writeFileSync('src/data/loadscreens.json', JSON.stringify(ordered, null, 1) + '\n');
if (ONLY.length) {
  // Swap only the rebuilt games' sections into the existing credits.
  const old = existsSync('public/loadscreens/CREDITS.md') ? readFileSync('public/loadscreens/CREDITS.md', 'utf8') : '';
  const sections = new Map();
  let head = old;
  const parts = old.split(/\n(?=## )/);
  head = parts.shift() ?? '';
  for (const p of parts) sections.set(p.slice(3, p.indexOf('\n') === -1 ? undefined : p.indexOf('\n')).trim(), p);
  const fresh = credits.join('\n').split(/\n(?=## )/).slice(1);
  for (const p of fresh) sections.set(p.slice(3, p.indexOf('\n')).trim(), p);
  const body = Object.keys(SETS).filter((g) => sections.has(g)).map((g) => sections.get(g));
  writeFileSync('public/loadscreens/CREDITS.md', [head, ...body].join('\n'));
} else writeFileSync('public/loadscreens/CREDITS.md', credits.join('\n'));
