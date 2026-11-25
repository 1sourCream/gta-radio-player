import type { GameId } from './data/stations';
import screens from './data/loadscreens.json';

/**
 * The selected game's real loading screens, shown the way the games show them: one artwork at a
 * time, crossfading, with a slow push-in. Switching games first shows the game's logo on black,
 * then the screens fade up underneath.
 *
 * Framing: artwork is never cropped, so faces and the in-art game logo stay whole. When the art's
 * shape differs from the screen's (GTA III is 4:3, GTA V's art is 16:10, phones are tall), the
 * space around it is filled with the colour of the art's edge where that edge is one flat colour,
 * so the art reads as full screen. Elsewhere the art's edge blurs gradually and runs on into a blurred
 * mirror of itself, over a soft glow of the same artwork.
 */

interface Screen {
  src: string;
  glow: string;
  /** Small copy for the blurred edge and mirror around the art. */
  soft: string;
  /** The same, blurred more, for the outer part of that continuation. */
  haze: string;
  w: number;
  h: number;
  /** Colour along each edge of the art that is one flat colour (left, right, top, bottom). */
  edge?: Partial<Record<Side, string>>;
}

type Side = 'l' | 'r' | 't' | 'b';
const SIDES: Side[] = ['l', 'r', 't', 'b'];
const FEATHER = 0.14; // share of the art's width that fades into the fill (matches the CSS mask)

const SCREENS = screens as Record<GameId, Screen[]>;

/** Width of the phone-size copies, NN-m.webp (scripts/phone-art.mjs). */
const PHONE_W = 1280;

/**
 * The art file to show: the 1280 px phone copy when the screen draws the art no wider than
 * that in device pixels (portrait phones), else the full-size file.
 */
function artSrc(s: Screen): string {
  if (s.w <= PHONE_W) return s.src;
  return fit(s).w * (window.devicePixelRatio || 1) <= PHONE_W * 1.05 ? s.src.replace(/\.webp$/, '-m.webp') : s.src;
}

const SLIDE_MS = 8000; // time each screen is fully visible
const FADE_MS = 1600; // crossfade between screens
const LOGO_MS = 2300; // how long the title card holds before the screens may come in
const MAX_WAIT_MS = 1800; // extra time allowed for the first screen to load
const COVER_MS = 520; // title card fade-in; the old slideshow is dropped once it is covered
const LEAVE_MS = 260; // logo starts leaving this long before the card fades out
const MAX_SIDE_CROP = 1; // never crop: in-art logos sit at the edges, so the art is always shown whole

const reduced = matchMedia('(prefers-reduced-motion: reduce)');

let host: HTMLElement;
let card: HTMLElement;
let logo: HTMLImageElement;
let shown: GameId | null = null;
let token = 0;
let show: Slideshow | null = null;

const wait = (ms: number) => new Promise<void>((r) => window.setTimeout(r, ms));
const frame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

export function mountBackground(el: HTMLElement): void {
  host = el;
  card = document.createElement('div');
  card.className = 'bg-card on';
  logo = document.createElement('img');
  logo.className = 'bg-card-logo';
  logo.alt = '';
  logo.decoding = 'async';
  logo.draggable = false;
  card.append(logo);
  host.append(card);
  window.addEventListener('resize', () => show?.layout());
}

// ---- assets --------------------------------------------------------------

const decoded = new Map<string, Promise<void>>();

/** Load and decode an image once; later calls share the same promise. */
function load(src: string): Promise<void> {
  let p = decoded.get(src);
  if (!p) {
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    p = img.decode().catch(() => {});
    decoded.set(src, p);
  }
  return p;
}

const logos = new Map<GameId, Promise<string | null>>();

/** The sharpest logo available for a game: the HD title logo, else the badge logo. */
function logoFor(game: GameId): Promise<string | null> {
  let p = logos.get(game);
  if (!p) {
    p = (async () => {
      for (const src of [`/logos-hd/${game}.webp`, `/logos-hd/${game}.png`, `/games/${game}.webp`]) {
        const img = new Image();
        img.src = src;
        try {
          await img.decode();
          return src;
        } catch {
          /* try the next one */
        }
      }
      return null;
    })();
    logos.set(game, p);
  }
  return p;
}

/**
 * Phones and data-saver connections skip prefetching other games' full-size artwork: on a
 * switch the title card holds for over two seconds, which is time enough to fetch one screen.
 */
const lean = (): boolean => {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return matchMedia('(pointer: coarse)').matches || !!c?.saveData || /(^|-)2g|3g/.test(c?.effectiveType ?? '');
};

/**
 * Logos and the first screen of every game, fetched once the first game is on screen and the
 * page is idle, so they never compete with the intro, the first artwork or the station's audio file.
 */
function warmAll(): void {
  const full = !lean();
  for (const g of Object.keys(SCREENS) as GameId[]) {
    void logoFor(g);
    const first = SCREENS[g][firstIndex(g)];
    if (first) {
      void load(first.glow);
      void load(first.soft);
      void load(first.haze);
      if (full) void load(artSrc(first));
    }
  }
}

let warmed = false;
function warmAllWhenIdle(): void {
  if (warmed) return;
  warmed = true;
  const idle = window.requestIdleCallback ?? ((cb: () => void) => window.setTimeout(cb, 1500));
  window.setTimeout(() => idle(() => warmAll(), { timeout: 4000 }), 1500);
}

/** Start fetching a game's first screens before it is picked (badge hover or focus). */
export function warmBackground(game: GameId): void {
  void logoFor(game);
  const list = SCREENS[game] ?? [];
  if (!list.length) return;
  const i = firstIndex(game);
  for (const s of [list[i], list[(i + 1) % list.length]]) {
    void load(s.glow);
    void load(s.soft);
    void load(s.haze);
    void load(artSrc(s));
  }
}

const startAt = new Map<GameId, number>();

/**
 * The screen a game's slideshow opens on. It is random, so returning to a game doesn't always
 * show the same one first, but picked ahead of time so prefetching fetches that very screen.
 */
function firstIndex(game: GameId): number {
  let i = startAt.get(game);
  if (i === undefined) {
    i = Math.floor(Math.random() * Math.max(1, SCREENS[game]?.length ?? 1));
    startAt.set(game, i);
  }
  return i;
}

// ---- slideshow -----------------------------------------------------------

/** Size and position of the artwork for the current screen, in CSS pixels. */
function fit(s: Screen): { w: number; h: number; x: number; y: number; sides: boolean; ends: boolean } {
  const W = window.innerWidth;
  const H = window.innerHeight;
  // Never crop vertically; crop horizontally only on screens taller than the art.
  const scale = Math.min(Math.max(W / s.w, H / s.h), H / s.h, (W / s.w) * MAX_SIDE_CROP);
  const w = s.w * scale;
  const h = s.h * scale;
  return { w, h, x: (W - w) / 2, y: (H - h) / 2, sides: w < W - 1, ends: h < H - 1 };
}

class Slideshow {
  readonly el: HTMLElement;
  private list: Screen[];
  private i: number;
  private timer = 0;
  private slides: HTMLElement[] = [];
  private stopped = false;
  readonly ready: Promise<void>;

  constructor(game: GameId) {
    this.list = SCREENS[game] ?? [];
    this.i = this.list.length ? firstIndex(game) % this.list.length : 0;
    // The next visit to this game opens on a different random screen.
    startAt.delete(game);
    this.el = document.createElement('div');
    this.el.className = 'ls-show';
    this.el.dataset.game = game;
    host.insertBefore(this.el, card);
    const first = this.list[this.i];
    this.ready = first ? Promise.all([load(artSrc(first)), load(first.glow), load(first.soft), load(first.haze)]).then(() => {}) : Promise.resolve();
    void this.ready.then(() => {
      if (!this.stopped && first) this.put(first, true);
    });
  }

  /** Begin cycling. Called once the slideshow is on screen. */
  start(): void {
    if (this.list.length > 1) this.schedule();
  }

  stop(): void {
    this.stopped = true;
    window.clearTimeout(this.timer);
    this.el.remove();
  }

  layout(): void {
    for (const el of this.slides) this.place(el, this.list[Number(el.dataset.i)]);
  }

  private schedule(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => void this.next(), SLIDE_MS);
  }

  private async next(): Promise<void> {
    if (this.stopped) return;
    // A hidden tab doesn't need new screens; try again when it is visible.
    if (document.hidden) {
      document.addEventListener('visibilitychange', () => void this.next(), { once: true });
      return;
    }
    this.i = (this.i + 1) % this.list.length;
    const s = this.list[this.i];
    await Promise.all([load(artSrc(s)), load(s.glow), load(s.soft), load(s.haze)]);
    if (this.stopped) return;
    this.put(s, false);
    // Fetch the one after while this one is showing.
    const after = this.list[(this.i + 1) % this.list.length];
    void load(artSrc(after));
    void load(after.glow);
    void load(after.soft);
    void load(after.haze);
    this.schedule();
  }

  private place(el: HTMLElement, s: Screen): void {
    const f = fit(s);
    const box = el.querySelector<HTMLElement>('.ls-frame');
    if (!box) return;
    box.style.width = `${f.w}px`;
    box.style.height = `${f.h}px`;
    box.style.left = `${f.x}px`;
    box.style.top = `${f.y}px`;
    el.classList.toggle('sides', f.sides);
    el.classList.toggle('ends', f.ends);
    // Beside the art: a solid colour where the art's edge is one flat colour, else the art's own
    // edge mirrored and blurred, so the picture carries on past its edge.
    const axis = f.sides ? 'x' : f.ends ? 'y' : '';
    const flat = axis === 'x' ? !!(s.edge?.l && s.edge?.r) : axis === 'y' ? !!(s.edge?.t && s.edge?.b) : false;
    el.classList.toggle('mirror', !!axis && !flat);
    for (const ext of el.querySelectorAll<HTMLElement>('.ls-ext')) ext.dataset.axis = axis || 'x';
    for (const fill of el.querySelectorAll<HTMLElement>('.ls-fill')) {
      const side = fill.dataset.side as Side;
      const across = side === 'l' || side === 'r';
      fill.hidden = across ? !f.sides : !f.ends;
      if (fill.hidden) continue;
      const st = fill.style;
      if (across) {
        st.top = '0';
        st.bottom = '0';
        st.width = `${Math.ceil(f.x + f.w * FEATHER)}px`;
        st[side === 'l' ? 'left' : 'right'] = '0';
      } else {
        st.left = '0';
        st.right = '0';
        st.height = `${Math.ceil(f.y + f.h * FEATHER)}px`;
        st[side === 't' ? 'top' : 'bottom'] = '0';
      }
    }
  }

  private put(s: Screen, first: boolean): void {
    const el = document.createElement('div');
    el.className = 'ls';
    el.dataset.i = String(this.i);
    const img = (cls: string, src: string) => {
      const i = document.createElement('img');
      i.className = cls;
      i.alt = '';
      i.decoding = 'async';
      i.draggable = false;
      i.src = src;
      return i;
    };
    el.append(img('ls-glow', s.glow));
    // Flat-coloured edges continue as solid colour, so the art fades into it without a seam.
    for (const side of SIDES) {
      const colour = s.edge?.[side];
      if (!colour) continue;
      const fill = document.createElement('div');
      fill.className = 'ls-fill';
      fill.dataset.side = side;
      fill.style.background = colour;
      el.append(fill);
    }
    // The art and everything that moves with it. Behind the art, two copies of it with their
    // mirrored neighbours (before and after), one heavily and one lightly blurred: the art's edge
    // goes sharp -> lightly blurred -> heavily blurred and runs on into its own mirror image.
    const box = document.createElement('div');
    box.className = 'ls-frame';
    // Alternate the push-in direction so consecutive screens don't drift the same way.
    box.style.setProperty('--drift', this.i % 2 ? '-1.2%' : '1.2%');
    box.style.animationDuration = `${SLIDE_MS + FADE_MS * 2}ms`;
    for (const [weight, src] of [['heavy', s.haze], ['light', s.soft]] as const) {
      const ext = document.createElement('div');
      ext.className = `ls-ext ${weight}`;
      ext.append(img('a', src), img('b', src), img('c', src));
      box.append(ext);
    }
    box.append(img('ls-art', artSrc(s)));
    el.append(box);
    this.place(el, s);
    this.el.append(el);
    this.slides.push(el);
    if (first) el.classList.add('in');
    else void frame().then(() => el.classList.add('in'));
    // Drop the previous screen once the new one has fully faded in.
    const old = this.slides.slice(0, -1);
    window.setTimeout(() => {
      for (const o of old) {
        o.remove();
        this.slides = this.slides.filter((x) => x !== o);
      }
    }, first ? 0 : FADE_MS + 100);
  }
}

const BRAND_LOGO = '/brand/logo.webp';
const BRAND_MS = 2400; // how long the gta music logo holds on first load

/** The gta music logo on the title card, shown once when the page opens. */
async function introCard(fast: boolean): Promise<void> {
  const img = new Image();
  img.src = BRAND_LOGO;
  try {
    await img.decode();
  } catch {
    return; // no logo, go straight to the game
  }
  logo.src = BRAND_LOGO;
  logo.classList.add('intro');
  await frame();
  logo.classList.add('in');
  await wait(fast ? 900 : BRAND_MS);
  logo.classList.add('leave');
  await wait(fast ? 0 : 600);
  logo.classList.remove('in', 'leave', 'intro');
  await frame();
}

// ---- switching -----------------------------------------------------------
/** The intro plays once; a game picked while it is still up waits for the same intro. */
let intro: Promise<void> | null = null;

export function showBackground(game: GameId): void {
  if (game === shown) return;
  shown = game;
  void run(game, ++token);
}

async function run(game: GameId, my: number): Promise<void> {
  const fast = reduced.matches;
  const first = show === null;
  const next = new Slideshow(game);

  // 0. On the very first load the site's own logo comes up first, then hands over to the game's.
  if (first) {
    await (intro ??= introCard(fast));
    if (my !== token) return next.stop();
  }
  const started = performance.now();

  // 1. Title card comes up over whatever is showing.
  logo.classList.remove('in', 'leave');
  card.classList.add('on');
  const src = await logoFor(game);
  if (my !== token) return next.stop();
  if (src) {
    logo.src = src;
    await frame();
    if (my !== token) return next.stop();
    logo.classList.add('in');
  }

  // 2. Once the card covers the old screens, drop them.
  await wait(first ? 0 : Math.max(0, COVER_MS - (performance.now() - started)));
  if (my !== token) return next.stop();
  show?.stop();
  show = next;

  // 3. Hold the logo, and wait (briefly) for the first screen to be decoded.
  const hold = fast ? 900 : LOGO_MS;
  await wait(Math.max(0, hold - (performance.now() - started)));
  await Promise.race([next.ready, wait(MAX_WAIT_MS)]);
  if (my !== token) return;

  // 4. Reveal: the logo eases out, the card fades, the screens settle in underneath.
  next.el.classList.add('in');
  next.start();
  warmAllWhenIdle();
  logo.classList.add('leave');
  await wait(fast ? 0 : LEAVE_MS);
  if (my !== token) return;
  card.classList.remove('on');
}
