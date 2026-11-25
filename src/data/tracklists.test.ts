/// <reference types="node" />
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { games } from './stations';

describe('tracklists.json shape and validity', () => {
  const tracklistsPath = path.resolve(__dirname, 'tracklists.json');

  it('tracklists.json exists and is valid JSON', () => {
    expect(fs.existsSync(tracklistsPath)).toBe(true);
    const data = JSON.parse(fs.readFileSync(tracklistsPath, 'utf8'));
    expect(typeof data).toBe('object');
    expect(data).not.toBeNull();
    expect(Object.keys(data).length).toBeGreaterThan(0);
  });

  it('every entry belongs to a station and has ascending, non-empty tracks', () => {
    const tracklists = JSON.parse(fs.readFileSync(tracklistsPath, 'utf8')) as Record<string, { tracks: { t: number; title: string }[] }>;
    const stationByKey = new Map<string, (typeof games)[number]['stations'][number]>(games.flatMap((g) => g.stations.map((s) => [`${g.id}/${s.id}`, s] as const)));

    for (const [key, entry] of Object.entries(tracklists)) {
      // Keys are "<game>/<station>", as in stations.ts.
      const station = stationByKey.get(key);
      expect(station, `Unknown station: ${key}`).toBeDefined();

      const tracks = entry.tracks;
      expect(Array.isArray(tracks), key).toBe(true);
      expect(tracks.length, key).toBeGreaterThan(0);

      for (let i = 0; i < tracks.length; i++) {
        const track = tracks[i];
        // Seconds from the start of the station's recording.
        expect(Number.isInteger(track.t), key).toBe(true);
        expect(track.t, key).toBeGreaterThanOrEqual(0);
        if (station) expect(track.t, key).toBeLessThanOrEqual(station.duration);
        // "Artist — Title"; an empty title means nothing is shown (DJ talk, an ident, an unnamed track).
        expect(typeof track.title, key).toBe('string');
        if (i > 0) expect(track.t, key).toBeGreaterThan(tracks[i - 1].t);
      }
    }
  });
});
