// Builds widescreen (16:9) GTA IV loading screens from an HQ loading-screens mod saved in
// .cache/packs/iv/ (its .oiv unpacked to .cache/packs/iv/oiv/). Each screen is a Liberty City
// backdrop plus a character cutout; this decodes both from loadingscreens.wtd (RSC5, DXT) and
// composites them the way the game's loadingscreens_pc.dat lays out its 16:9 screens.
// Writes .cache/widescreen/iv/NN.png. Needs ffmpeg on PATH.
//
//   node scripts/extract-iv.mjs
import { readFileSync, mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { execFileSync } from 'node:child_process';

const MOD = '.cache/packs/iv/oiv/content/mod';
const file = `${MOD}/loadingscreens.wtd`;
const out = '.cache/packs/iv/tex';
mkdirSync(out, { recursive: true });
const buf = readFileSync(file);
const magic = buf.readUInt32LE(0);
if (magic !== 0x05435352) throw new Error('not RSC5: ' + magic.toString(16));
const flags = buf.readUInt32LE(8);
const sysSize = (flags & 0x7ff) << (((flags >> 11) & 0xf) + 8);
const gfxSize = ((flags >> 15) & 0x7ff) << (((flags >> 26) & 0xf) + 8);
const data = inflateSync(buf.subarray(12));
const sys = data.subarray(0, sysSize);
const gfx = data.subarray(sysSize, sysSize + gfxSize);
const off = (p) => p & 0x0fffffff;
const texArr = sys.readUInt32LE(0x18);
const count = sys.readUInt16LE(0x1c);

function bc(src, w, h, fmt) {
  const outb = Buffer.alloc(w * h * 4);
  const bs = fmt === 'DXT1' ? 8 : 16;
  let p = 0;
  const pal = new Uint8Array(16);
  for (let by = 0; by < h; by += 4)
    for (let bx = 0; bx < w; bx += 4, p += bs) {
      const cp = p + (bs === 16 ? 8 : 0);
      const c0 = src.readUInt16LE(cp), c1 = src.readUInt16LE(cp + 2), bits = src.readUInt32LE(cp + 4);
      const rgb = (c, o) => { pal[o] = (((c >> 11) & 31) * 527 + 23) >> 6; pal[o + 1] = (((c >> 5) & 63) * 259 + 33) >> 6; pal[o + 2] = ((c & 31) * 527 + 23) >> 6; pal[o + 3] = 255; };
      rgb(c0, 0); rgb(c1, 4);
      const four = bs === 16 || c0 > c1;
      for (let k = 0; k < 3; k++) {
        if (four) { pal[8 + k] = (2 * pal[k] + pal[4 + k] + 1) / 3; pal[12 + k] = (pal[k] + 2 * pal[4 + k] + 1) / 3; }
        else { pal[8 + k] = (pal[k] + pal[4 + k]) >> 1; pal[12 + k] = 0; }
      }
      pal[11] = 255; pal[15] = four ? 255 : 0;
      // alpha
      const alpha = new Uint8Array(16).fill(255);
      if (fmt === 'DXT3') {
        for (let i = 0; i < 16; i++) alpha[i] = ((src[p + (i >> 1)] >> ((i & 1) * 4)) & 15) * 17;
      } else if (fmt === 'DXT5') {
        const a0 = src[p], a1 = src[p + 1];
        const ap = [a0, a1];
        if (a0 > a1) for (let i = 1; i < 7; i++) ap.push(((7 - i) * a0 + i * a1) / 7 | 0);
        else { for (let i = 1; i < 5; i++) ap.push(((5 - i) * a0 + i * a1) / 5 | 0); ap.push(0, 255); }
        let ab = 0n;
        for (let i = 0; i < 6; i++) ab |= BigInt(src[p + 2 + i]) << BigInt(8 * i);
        for (let i = 0; i < 16; i++) alpha[i] = ap[Number((ab >> BigInt(3 * i)) & 7n)];
      }
      for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) {
        if (bx + x >= w || by + y >= h) continue;
        const i = (bits >> (2 * (y * 4 + x))) & 3, o = ((by + y) * w + bx + x) * 4;
        outb[o] = pal[i * 4]; outb[o + 1] = pal[i * 4 + 1]; outb[o + 2] = pal[i * 4 + 2];
        outb[o + 3] = fmt === 'DXT1' ? pal[i * 4 + 3] : alpha[y * 4 + x];
      }
    }
  return outb;
}

for (let t = 0; t < count; t++) {
  const tp = off(sys.readUInt32LE(off(texArr) + t * 4));
  const nameP = off(sys.readUInt32LE(tp + 0x14));
  let name = '';
  for (let i = nameP; sys[i]; i++) name += String.fromCharCode(sys[i]);
  name = name.replace(/^pack:\//, '').replace(/\.dds$/, '').replace(/[^\w.-]/g, '_');
  const w = sys.readUInt16LE(tp + 0x1c), h = sys.readUInt16LE(tp + 0x1e);
  const fmtRaw = sys.readUInt32LE(tp + 0x20);
  const fmt = fmtRaw === 21 ? 'ARGB' : String.fromCharCode(fmtRaw & 255, (fmtRaw >> 8) & 255, (fmtRaw >> 16) & 255, fmtRaw >>> 24);
  const dataP = off(sys.readUInt32LE(tp + 0x48));
  let rgba;
  if (fmt === 'ARGB') {
    rgba = Buffer.alloc(w * h * 4);
    for (let i = 0; i < w * h; i++) { const s = dataP + i * 4; rgba[i * 4] = gfx[s + 2]; rgba[i * 4 + 1] = gfx[s + 1]; rgba[i * 4 + 2] = gfx[s]; rgba[i * 4 + 3] = gfx[s + 3]; }
  } else rgba = bc(gfx.subarray(dataP), w, h, fmt);
  const raw = `${out}/tmp.rgba`;
  writeFileSync(raw, rgba);
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`, '-i', raw, '-frames:v', '1', `${out}/${name}.png`]);
  rmSync(raw);
}

// ---- composite the 16:9 screens ------------------------------------------------------------

const W = 3840;
const H = 2160;
const dat = readFileSync(`${MOD}/loadingscreens_pc.dat`, 'latin1');
const wide = dat.slice(dat.indexOf('[16:9]'), dat.indexOf('[4:3]'));
const layout = new Map();
for (const block of wide.split('[BEGIN]').slice(1)) {
  const get = (k) => (new RegExp(`^${k}\\s*:\\s*(.+)$`, 'm').exec(block)?.[1] ?? '').trim();
  const bg = get('Texture 1').split(/\s+/)[0];
  if (!/^\d+_1$/.test(bg)) continue;
  const n = bg.split('_')[0];
  const num = (k) => get(k).split(/\s+/).map(Number);
  layout.set(n, { bgSize: num('StartSize 1')[0], pos: num('StartPos 2'), size: num('StartSize 2') });
}
// Screen 1 (Niko) is only used outside the 16:9 list; place it like the other right-hand screens.
const fallback = { bgSize: 1.05, pos: [0.65, 0.52], size: [0.42, 1.0] };

const dest = '.cache/widescreen/iv';
rmSync(dest, { recursive: true, force: true });
mkdirSync(dest, { recursive: true });
let k = 0;
for (let n = 1; existsSync(`${out}/${n}_1.png`); n++) {
  const l = layout.get(String(n)) ?? fallback;
  const bw = Math.round(W * l.bgSize);
  const bh = Math.round(H * l.bgSize);
  const cw = Math.round(W * l.size[0]);
  const ch = Math.round(H * l.size[1]);
  const cx = Math.round(W * l.pos[0] - cw / 2);
  const cy = Math.round(H * l.pos[1] - ch / 2);
  k += 1;
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', `${out}/${n}_1.png`, '-i', `${out}/${n}_2.png`, '-filter_complex',
    `[0]scale=${bw}:${bh}:flags=lanczos,crop=${W}:${H}[bg];[1]scale=${cw}:${ch}:flags=lanczos,format=rgba[c];[bg][c]overlay=${cx}:${cy}:format=auto,format=rgb24`,
    '-frames:v', '1', `${dest}/${String(k).padStart(2, '0')}.png`]);
}
console.log(`iv: ${k}`);