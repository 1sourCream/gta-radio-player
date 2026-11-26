import { describe, expect, it } from 'vitest';
import { games } from '../data/stations';
import { HOSTS, hostsOf, pageFor } from './guide';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

describe('station hosts', () => {
  it('shows the hosts on every GTA VI station page listed in HOSTS', () => {
    const vi = games.find((g) => g.id === 'vi')!;
    for (const key of Object.keys(HOSTS)) {
      const [game, station] = key.split('/');
      expect(game).toBe('vi');
      expect(vi.stations.some((s) => s.id === station), key).toBe(true);
      const { guide } = pageFor({ game: 'vi', station });
      expect(guide, key).toMatch(/(Hosted by|Shows): /);
      expect(guide, key).toContain(esc(HOSTS[key]));
    }
  });

  it('gives no hosts to stations of other games, even with the same id', () => {
    const shared: string[] = [];
    for (const g of games) {
      if (g.id === 'vi') continue;
      for (const s of g.stations) {
        if (HOSTS[`vi/${s.id}`]) shared.push(`${g.id}/${s.id}`);
        expect(hostsOf(g.id, s.id), `${g.id}/${s.id}`).toBeUndefined();
        const { guide } = pageFor({ game: g.id, station: s.id });
        expect(guide, `${g.id}/${s.id}`).not.toMatch(/Hosted by|Shows: /);
      }
    }
    // The ids GTA VI shares with older games (flash-fm, v-rock, wktt, worldwide-fm...) are covered.
    expect(shared).toEqual(expect.arrayContaining(['vc/flash-fm', 'iv/wktt', 'v/worldwide-fm']));
  });
});
