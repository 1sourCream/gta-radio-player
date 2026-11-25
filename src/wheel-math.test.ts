import { describe, expect, it } from 'vitest';
import { liveOffset, slotDiameter, slotFromPointer, slotPosition } from './wheel-math';
import { trackAt } from './tracks';

describe('wheel geometry', () => {
  it('puts slot 0 at the top and runs clockwise', () => {
    const top = slotPosition(0, 4, 100);
    const right = slotPosition(1, 4, 100);
    expect(top.x).toBeCloseTo(0);
    expect(top.y).toBeCloseTo(-100);
    expect(right.x).toBeCloseTo(100);
    expect(right.y).toBeCloseTo(0);
  });

  it('maps pointer direction to the nearest slot', () => {
    expect(slotFromPointer(0, -50, 8, 10)).toBe(0);
    expect(slotFromPointer(50, 0, 8, 10)).toBe(2);
    expect(slotFromPointer(0, 50, 8, 10)).toBe(4);
    expect(slotFromPointer(-50, 0, 8, 10)).toBe(6);
    expect(slotFromPointer(-5, -50, 8, 10)).toBe(0);
  });

  it('ignores the dead zone', () => {
    expect(slotFromPointer(3, 3, 8, 10)).toBeNull();
  });

  it('keeps slots from overlapping', () => {
    const d = slotDiameter(26, 300, 120);
    expect(d).toBeLessThan(2 * 300 * Math.sin(Math.PI / 26));
    expect(slotDiameter(4, 300, 120)).toBe(120);
  });
});

describe('broadcast clock', () => {
  it('wraps inside the station length', () => {
    expect(liveOffset(100, 250_000)).toBe(50);
    expect(liveOffset(0, 1000)).toBe(0);
  });

  it('finds the current track', () => {
    const tracks = [
      { t: 0, title: 'A' },
      { t: 60, title: 'B' },
      { t: 200, title: 'C' },
    ];
    expect(trackAt(tracks, 59)?.title).toBe('A');
    expect(trackAt(tracks, 60)?.title).toBe('B');
    expect(trackAt(tracks, 999)?.title).toBe('C');
    expect(trackAt([], 5)).toBeNull();
  });
});
