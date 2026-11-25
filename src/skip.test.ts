import { describe, expect, it } from 'vitest';
import { liveTime, skipTarget } from './skip';
import { liveOffset } from './wheel-math';
import { games } from './data/stations';

describe('skipped stretches', () => {
  it('matches the plain clock when nothing is skipped', () => {
    for (const ms of [0, 59_000, 1_000_000, 1_795_000_000_000]) {
      expect(liveTime(600, undefined, ms)).toBe(liveOffset(600, ms));
      expect(liveTime(600, [], ms)).toBe(liveOffset(600, ms));
    }
  });

  it('counts only the parts that play', () => {
    // 600 s recording, 100..200 skipped: 500 s of broadcast.
    const skip = [[100, 200]] as const;
    expect(liveTime(600, skip, 50_000)).toBe(50);
    expect(liveTime(600, skip, 99_000)).toBe(99);
    expect(liveTime(600, skip, 100_000)).toBe(200);
    expect(liveTime(600, skip, 499_000)).toBe(599);
    expect(liveTime(600, skip, 500_000)).toBe(0); // loops after 500 s, not 600
  });

  it('never lands inside a skipped stretch', () => {
    const skip = [[0, 30], [100, 200], [550, 600]] as const;
    for (let s = 0; s < 1000; s++) {
      const t = liveTime(600, skip, s * 1000);
      expect(skipTarget(t, skip, 600), `second ${s} -> ${t}`).toBeNull();
    }
  });

  it('jumps to the end of a stretch, or back to the start at the end', () => {
    const skip = [[100, 200], [550, 600]] as const;
    expect(skipTarget(99.9, skip, 600)).toBeNull();
    expect(skipTarget(100, skip, 600)).toBe(200);
    expect(skipTarget(150.5, skip, 600)).toBe(200);
    expect(skipTarget(200, skip, 600)).toBeNull();
    expect(skipTarget(560, skip, 600)).toBe(0);
    expect(skipTarget(560, [[0, 20], [550, 600]], 600)).toBe(20);
  });

  it('merges overlapping stretches', () => {
    expect(skipTarget(120, [[100, 150], [140, 200]], 600)).toBe(200);
    expect(liveTime(600, [[100, 150], [140, 200]], 100_000)).toBe(200);
  });
});

describe('station skip data', () => {
  // Some uploads append a long block of cut songs (Channel X: about half the recording). More than
  it('is sorted, inside the recording and leaves enough of it playing', () => {
    for (const s of games.flatMap((g) => g.stations)) {
      if (!s.skip) continue;
      let prev = -1;
      let skipped = 0;
      for (const [a, b] of s.skip) {
        expect(Number.isInteger(a) && Number.isInteger(b), s.id).toBe(true);
        expect(a, s.id).toBeGreaterThan(prev);
        expect(b, s.id).toBeGreaterThan(a);
        expect(b, s.id).toBeLessThanOrEqual(s.duration);
        prev = b;
        skipped += b - a;
      }
      // Under half an hour of official music left would mean the station needs another recording.
      expect(s.duration - skipped, s.id).toBeGreaterThanOrEqual(1800);
    }
  });
});
