/**
 * Some full-station recordings also play songs that were cut from the game. Those stretches are
 * listed per station as [start, end) seconds and never play: the shared clock only counts the
 * official parts, and playback jumps over a stretch when it reaches one.
 */
export type SkipRange = readonly [start: number, end: number];

/** The ranges clipped to the recording, sorted and merged so they never overlap. */
function normalise(skip: readonly SkipRange[], duration: number): [number, number][] {
  const out: [number, number][] = [];
  for (const [a, b] of [...skip].sort((x, y) => x[0] - y[0])) {
    const start = Math.max(0, a);
    const end = Math.min(duration, b);
    if (end <= start) continue;
    const last = out[out.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else out.push([start, end]);
  }
  return out;
}

/**
 * Seconds into the recording for the shared "live" moment, like `liveOffset` but counting only
 * the parts that play, so every listener still hears the same second.
 */
export function liveTime(duration: number, skip: readonly SkipRange[] | undefined, nowMs: number): number {
  if (duration <= 0) return 0;
  const ranges = normalise(skip ?? [], duration);
  const playable = duration - ranges.reduce((sum, [a, b]) => sum + (b - a), 0);
  if (playable <= 0) return 0;
  let t = Math.floor((nowMs / 1000) % playable);
  for (const [a, b] of ranges) {
    if (t < a) break;
    t += b - a;
  }
  return Math.min(t, duration - 1);
}

/**
 * Where to jump when playback at `time` is inside a skipped stretch, or null when it may play on.
 * A stretch that runs to the end of the recording jumps back to the start, where the station loops.
 */
export function skipTarget(time: number, skip: readonly SkipRange[] | undefined, duration: number): number | null {
  if (!skip?.length) return null;
  const ranges = normalise(skip, duration);
  for (let i = 0; i < ranges.length; i++) {
    const [a, b] = ranges[i];
    if (time >= a && time < b) {
      if (b >= duration) return ranges[0][0] <= 0 ? ranges[0][1] : 0;
      return b;
    }
  }
  return null;
}
