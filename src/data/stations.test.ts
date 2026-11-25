import { describe, expect, it } from 'vitest';
import { games } from './stations';
import data from './stations.json';

interface JsonStation {
  id: string;
  name: string;
  file: string;
  duration: number;
  skip?: number[][];
}
interface JsonGame {
  id: string;
  title: string;
  folder: string;
  stations: JsonStation[];
}
const json = (data as { games: JsonGame[] }).games;

describe('stations.json and stations.ts', () => {
  it('list the same games in the same order', () => {
    expect(json.map((g) => g.id)).toEqual(games.map((g) => g.id));
    expect(json.map((g) => g.title)).toEqual(games.map((g) => g.title));
  });

  it('list the same stations with equal names, durations and skipped stretches', () => {
    for (const g of games) {
      const j = json.find((x) => x.id === g.id)!;
      expect(j.stations.map((s) => s.id), g.id).toEqual(g.stations.map((s) => s.id));
      for (const s of g.stations) {
        const js = j.stations.find((x) => x.id === s.id)!;
        expect(js.name, `${g.id}/${s.id}`).toBe(s.name);
        expect(js.duration, `${g.id}/${s.id}`).toBe(s.duration);
        expect(js.skip ?? [], `${g.id}/${s.id}`).toEqual((s.skip ?? []).map((r) => [...r]));
      }
    }
  });

  it('give every station a file in its game folder', () => {
    const files = new Set<string>();
    for (const g of json) {
      expect(g.folder, g.id).toMatch(/^[a-z0-9-]+$/);
      for (const s of g.stations) {
        expect(s.file, `${g.id}/${s.id}`).toMatch(new RegExp(`^audio/${g.folder}/[a-z0-9-]+\\.[a-z0-9]+$`));
        expect(files.has(s.file), s.file).toBe(false);
        files.add(s.file);
        expect(Number.isInteger(s.duration) && s.duration > 0, `${g.id}/${s.id}`).toBe(true);
      }
    }
  });

  it('has unique station ids within each game', () => {
    for (const g of games) expect(new Set(g.stations.map((s) => s.id)).size, g.id).toBe(g.stations.length);
  });
});
