import type { Game } from './data/stations';
import { slotDiameter, slotFromPointer, slotPosition } from './wheel-math';

/** Slot 0 is "Radio Off", as in GTA V. Slot n is station n - 1. */
export const OFF = null;

export interface WheelSlot {
  stationId: string | null;
  name: string;
  logo: string | null;
}

export interface WheelOptions {
  root: HTMLElement;
  ring: HTMLElement;
  name: HTMLElement;
  sub: HTMLElement;
  /** Text under the name for a slot, e.g. the song playing on the current station. */
  subFor: (slot: WheelSlot) => string;
  onPick: (stationId: string | null) => void;
}

export function slotsFor(game: Game): WheelSlot[] {
  return [
    { stationId: null, name: 'Radio Off', logo: null },
    ...game.stations.map((s) => ({ stationId: s.id, name: s.name, logo: s.logo === false ? null : `/logos/${game.id}/${s.id}.webp` })),
  ];
}

const OFF_ICON =
  '<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M17 13.5a14 14 0 1 0 14 0" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/><path d="M24 8v15" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>';

export class Wheel {
  private slots: WheelSlot[] = [];
  private els: HTMLElement[] = [];
  private selected = 0;
  private openState = false;
  private builtFor: string | null = null;
  /** The ring's centre and radius, measured when the wheel opens rather than on every move. */
  private geo = { x: 0, y: 0, r: 0 };
  /** One highlight that slides between slots, so changing the selection only moves a composited layer. */
  private sel = document.createElement('div');
  private pending: { x: number; y: number } | null = null;
  private frame = 0;
  /** Viewport size the slots were last laid out for, while the ring sat closed (null: lay out again). */
  private laidOutFor: string | null = null;
  /** Viewport size the ring was last measured at. */
  private measuredFor: string | null = null;
  private closedAt = -Infinity;

  constructor(private o: WheelOptions) {
    this.sel.className = 'wheel-sel';
    this.sel.setAttribute('aria-hidden', 'true');
    window.addEventListener('resize', () => {
      this.layout();
      this.measure();
    });
    window.addEventListener('pointermove', (e) => this.aim(e.clientX, e.clientY), { passive: true });
  }

  get isOpen(): boolean {
    return this.openState;
  }

  /** Build a game's slots ahead of time so its logos load before the wheel opens. */
  prepare(game: Game): void {
    if (this.builtFor !== game.id) this.build(game);
  }

  open(game: Game, currentStation: string | null): void {
    if (this.builtFor !== game.id) this.build(game);
    // Reading the ring's size forces a style and layout pass (20-30 ms on a 2560x1440 HiDPI
    // screen with a slow CPU). Skip it when nothing it depends on has changed since the last time.
    else if (this.laidOutFor !== this.viewport() || !this.settled()) this.layout();
    this.selected = Math.max(0, this.slots.findIndex((s) => s.stationId === currentStation));
    this.openState = true;
    this.paint();
    this.o.root.classList.add('open');
    if (this.measuredFor !== this.viewport()) this.measure();
    this.o.root.setAttribute('aria-hidden', 'false');
  }

  /** Close the wheel. With `commit`, tune to the selected slot. */
  close(commit: boolean): void {
    if (!this.openState) return;
    this.openState = false;
    this.closedAt = performance.now();
    this.o.root.classList.remove('open');
    this.o.root.setAttribute('aria-hidden', 'true');
    if (commit) this.o.onPick(this.slots[this.selected]?.stationId ?? null);
  }

  step(delta: number): void {
    if (!this.openState) return;
    this.select((this.selected + delta + this.slots.length) % this.slots.length);
  }

  /** Point at a slot by screen position (mouse or finger). */
  /** Pointer moves are batched to one selection update per frame. */
  aim(x: number, y: number): void {
    if (!this.openState) return;
    this.pending = { x, y };
    if (this.frame) return;
    this.frame = requestAnimationFrame(() => {
      this.frame = 0;
      const p = this.pending;
      if (!p || !this.openState) return;
      const { x: cx, y: cy, r } = this.geo;
      const hit = slotFromPointer(p.x - cx, p.y - cy, this.slots.length, r * 0.32);
      if (hit !== null) this.select(hit);
    });
  }

  /** True when a point is inside the wheel's ring area (used to dismiss on outside taps). */
  contains(x: number, y: number): boolean {
    const { x: cx, y: cy, r } = this.geo;
    return Math.hypot(x - cx, y - cy) < r * 1.25;
  }

  /**
   * The slot a tap on the ring points at, by direction, for taps that land in the gap between
   * two slots. With 21 stations on a phone the slots are only ~34px wide. Null off the ring.
   */
  slotNear(x: number, y: number): number | null {
    const { x: cx, y: cy, r } = this.geo;
    const d = Math.hypot(x - cx, y - cy);
    if (d < r * 0.55 || d > r * 1.05) return null;
    return slotFromPointer(x - cx, y - cy, this.slots.length, 0);
  }

  /** The ring's size follows the viewport only (min(78dvmin, 760px) and the like). */
  private viewport(): string {
    return `${innerWidth}x${innerHeight}`;
  }

  /**
   * True when the closed ring has finished shrinking back to its resting scale (the close
   * transition is 0.12 s), so its measured size is the same as at the last closed layout.
   */
  private settled(): boolean {
    return !this.openState && performance.now() - this.closedAt > 250;
  }

  /** The ring's untransformed box: it scales in from 0.94, so measure its layout size, not its rect. */
  private measure(): void {
    this.measuredFor = this.viewport();
    const ring = this.o.ring;
    const box = ring.getBoundingClientRect();
    const r = ring.offsetWidth / 2;
    this.geo = { x: box.left + box.width / 2, y: box.top + box.height / 2, r };
  }

  slotAt(target: EventTarget | null): number | null {
    const el = (target as HTMLElement | null)?.closest<HTMLElement>('.slot');
    return el ? Number(el.dataset.index) : null;
  }

  pick(index: number): void {
    this.select(index);
    this.close(true);
  }

  private select(i: number): void {
    if (i === this.selected) return;
    const prev = this.els[this.selected];
    this.selected = i;
    if (prev) this.mark(prev, false);
    this.paintCurrent();
  }

  private build(game: Game): void {
    this.builtFor = game.id;
    this.slots = slotsFor(game);
    this.o.ring.replaceChildren();
    this.els = this.slots.map((slot, i) => {
      const el = document.createElement('div');
      el.className = 'slot';
      el.dataset.index = String(i);
      el.setAttribute('role', 'option');
      el.setAttribute('aria-label', slot.name);
      el.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'mouse') this.select(i);
      });
      if (slot.logo) {
        const img = document.createElement('img');
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';
        img.src = slot.logo;
        // Decode now, off the main thread, so opening the wheel doesn't stall on 27 logos.
        img.decode().catch(() => {});
        img.addEventListener('error', () => {
          img.remove();
          el.classList.add('text');
          // Non-breaking hyphens, so "Radio On-U" never wraps as "Radio On-" / "U".
          el.textContent = slot.name.replace(/-/g, '\u2011');
        });
        el.append(img);
      } else if (slot.stationId !== null) {
        el.classList.add('text');
        el.textContent = slot.name.replace(/-/g, '\u2011');
      } else {
        el.classList.add('off');
        el.innerHTML = OFF_ICON;
      }
      this.o.ring.append(el);
      return el;
    });
    this.o.ring.append(this.sel);
    this.layout();
  }

  private layout(): void {
    // The size read below includes the ring's scale, which differs while it is open or still
    // shrinking after a close; only a layout made at rest can be reused by the next open.
    const measured = this.o.ring.getBoundingClientRect().width;
    this.laidOutFor = this.settled() && measured > 0 ? this.viewport() : null;
    const size = measured || Math.min(innerWidth, innerHeight) * 0.74;
    const radius = size / 2;
    const count = this.slots.length;
    const d = slotDiameter(count, radius * 0.8, size * 0.17);
    this.o.ring.style.setProperty('--slot', `${d}px`);
    this.els.forEach((el, i) => {
      const p = slotPosition(i, count, radius * 0.8);
      el.style.setProperty('--x', `${p.x}px`);
      el.style.setProperty('--y', `${p.y}px`);
    });
    this.paintCurrent();
  }

  private mark(el: HTMLElement, on: boolean): void {
    el.classList.toggle('on', on);
    el.setAttribute('aria-selected', String(on));
  }

  private paint(): void {
    this.els.forEach((el, i) => this.mark(el, i === this.selected));
    this.paintCurrent();
  }

  private paintCurrent(): void {
    const el = this.els[this.selected];
    if (el) {
      this.mark(el, true);
      this.sel.style.setProperty('--x', el.style.getPropertyValue('--x'));
      this.sel.style.setProperty('--y', el.style.getPropertyValue('--y'));
    }
    const slot = this.slots[this.selected];
    if (!slot) return;
    this.o.name.textContent = slot.name;
    this.o.sub.textContent = this.o.subFor(slot);
  }
}
