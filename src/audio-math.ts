/** Where audio files are served from when VITE_AUDIO_BASE_URL is not set: public/audio/. */
export const DEFAULT_AUDIO_BASE = '/audio/';

/**
 * The URL of a station's file: the base plus the station's `file` path from stations.json,
 * minus its leading "audio/". On the default base "audio/gta-vc/flash-fm.m4a" becomes
 * /audio/gta-vc/flash-fm.m4a; on "https://cdn.example.com/gta" it becomes
 * https://cdn.example.com/gta/gta-vc/flash-fm.m4a. The base may end in any number of slashes
 * (or none); an empty base means the default. Each path segment is URL-encoded.
 */
export function audioUrl(base: string, file: string): string {
  const root = (base.trim() || DEFAULT_AUDIO_BASE).replace(/\/*$/, '/');
  const rel = file.replace(/^\/+/, '').replace(/^audio\//, '');
  return root + rel.split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

/**
 * The second to start at once the file's length is known: the requested start plus the time the
 * file took to load, since the shared clock kept moving. A looping station wraps at its real end;
 * a song is capped there (and ends straight away).
 */
export function catchUp(start: number, elapsedMs: number, duration: number, loop: boolean): number {
  const t = Math.max(0, start + Math.max(0, elapsedMs) / 1000);
  if (!Number.isFinite(duration) || duration <= 0) return t;
  return loop ? t % duration : Math.min(t, duration);
}

/**
 * The station `delta` steps from the current one, wrapping round like the wheel (Radio Off is not
 * a stop). From Radio Off, forward is the first station and back is the last.
 */
export function stepStation(ids: readonly string[], current: string | null, delta: number): number {
  const n = ids.length;
  if (n === 0) return -1;
  const i = current === null ? -1 : ids.indexOf(current);
  if (i < 0) return delta >= 0 ? 0 : n - 1;
  return (((i + delta) % n) + n) % n;
}
