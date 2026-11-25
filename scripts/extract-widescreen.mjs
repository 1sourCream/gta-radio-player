// Pulls the widescreen (16:9) Vice City and San Andreas loading screens out of the packs saved in
// .cache/packs/ and writes them as PNG to .cache/widescreen/<game>/NN.png for build-loadscreens.mjs.
//
//   node scripts/extract-widescreen.mjs
//
// .cache/packs/vc/  holds an unpacked Definitive Edition .pak (Texture2D assets, PF_DXT1, mip 0 in .ubulk).
//                   Unpack the .pak first: repak unpack <file>.pak -o .cache/packs/vc/unpacked
// .cache/packs/sa/  holds the PNG set (bonus/for sade/T_loadscN_BC.png).
// Both store 16:9 art in 4096x2048 textures that the game stretches to the screen, so the output
// is resized back to 16:9. Needs ffmpeg on PATH.

import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const OUT_W = 3840;
const OUT_H = 2160;
const num = (f) => Number(/(\d+)/.exec(f)[1]);

/** Decodes a BC1 (DXT1) surface to RGBA. */
function decodeBC1(src, w, h) {
  const out = Buffer.alloc(w * h * 4);
  const pal = new Uint8Array(16);
  let p = 0;
  for (let by = 0; by < h; by += 4) {
    for (let bx = 0; bx < w; bx += 4, p += 8) {
      const c0 = src.readUInt16LE(p);
      const c1 = src.readUInt16LE(p + 2);
      const bits = src.readUInt32LE(p + 4);
      const rgb = (c, o) => {
        pal[o] = (((c >> 11) & 31) * 527 + 23) >> 6;
        pal[o + 1] = (((c >> 5) & 63) * 259 + 33) >> 6;
        pal[o + 2] = ((c & 31) * 527 + 23) >> 6;
        pal[o + 3] = 255;
      };
      rgb(c0, 0);
      rgb(c1, 4);
      for (let k = 0; k < 3; k++) {
        if (c0 > c1) {
          pal[8 + k] = (2 * pal[k] + pal[4 + k] + 1) / 3;
          pal[12 + k] = (pal[k] + 2 * pal[4 + k] + 1) / 3;
        } else {
          pal[8 + k] = (pal[k] + pal[4 + k]) >> 1;
          pal[12 + k] = 0;
        }
      }
      pal[11] = 255;
      pal[15] = c0 > c1 ? 255 : 0;
      for (let y = 0; y < 4; y++) {
        for (let x = 0; x < 4; x++) {
          const i = (bits >> (2 * (y * 4 + x))) & 3;
          const o = ((by + y) * w + bx + x) * 4;
          out[o] = pal[i * 4];
          out[o + 1] = pal[i * 4 + 1];
          out[o + 2] = pal[i * 4 + 2];
          out[o + 3] = pal[i * 4 + 3];
        }
      }
    }
  }
  return out;
}

function toPng(input, inputArgs, out) {
  execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...inputArgs, '-i', input, '-vf', `scale=${OUT_W}:${OUT_H}:flags=lanczos`, '-frames:v', '1', out]);
}

function reset(dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
}

// Vice City: Texture2D .uexp/.ubulk pairs.
{
  const dir = '.cache/packs/vc/unpacked/Gameface/Content/ViceCity/UI/Textures/Loading';
  const out = '.cache/widescreen/vc';
  if (!existsSync(dir)) throw new Error(`missing ${dir} (unpack the Vice City .pak first)`);
  reset(out);
  const names = readdirSync(dir).filter((f) => f.endsWith('.ubulk')).sort((a, b) => num(a) - num(b));
  for (const f of names) {
    const base = `${dir}/${f.slice(0, -6)}`;
    const uexp = readFileSync(`${base}.uexp`);
    const pf = uexp.indexOf('PF_DXT1');
    if (pf < 0) throw new Error(`${f}: not PF_DXT1`);
    // The texture size sits just before the pixel-format name: SizeX, SizeY, NumSlices, then the name's length.
    const w = uexp.readInt32LE(pf - 16);
    const h = uexp.readInt32LE(pf - 12);
    const bulk = readFileSync(`${base}.ubulk`);
    const rgba = decodeBC1(bulk, w, h);
    const raw = `${out}/tmp.rgba`;
    writeFileSync(raw, rgba);
    toPng(raw, ['-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', `${w}x${h}`], `${out}/${String(num(f)).padStart(2, '0')}.png`);
    rmSync(raw);
  }
  console.log(`vc: ${names.length}`);
}

// San Andreas: PNGs.
{
  const dir = '.cache/packs/sa/bonus/for sade';
  const out = '.cache/widescreen/sa';
  if (!existsSync(dir)) throw new Error(`missing ${dir}`);
  reset(out);
  const names = readdirSync(dir).filter((f) => /^T_loadsc\d+_BC\.png$/.test(f)).sort((a, b) => num(a) - num(b));
  for (const f of names) toPng(`${dir}/${f}`, [], `${out}/${String(num(f)).padStart(2, '0')}.png`);
  console.log(`sa: ${names.length}`);
}
