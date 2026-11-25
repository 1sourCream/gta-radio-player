export interface Track {
  t: number;
  title: string;
}

/** Keyed by "<game>/<station>", e.g. "vc/flash-fm". */
type Tracklists = Record<string, { tracks: Track[] }>;

// tracklists.json: when each song starts in each station's recording (CONTRIBUTING.md). The glob keeps the
// build working without it. It is most of the app's size and only needed once a full
// station plays, so it loads as its own chunk instead of delaying the first paint.
const modules = import.meta.glob<Tracklists>('./data/tracklists.json', { import: 'default' });
let data: Tracklists = {};
let loading: Promise<void> | null = null;

/** Start fetching the song lists. Safe to call more than once. */
export function loadTracklists(): Promise<void> {
  const load = Object.values(modules)[0];
  loading ??= load
    ? load().then(
        (d) => {
          data = d;
        },
        () => {
          loading = null; // try again next time
        },
      )
    : Promise.resolve();
  return loading;
}

/** A station's song list (key "<game>/<station>"); empty until the lists have loaded. */
export function tracksFor(key: string): Track[] {
  void loadTracklists();
  return data[key]?.tracks ?? [];
}

/** The track playing at `time` seconds: the last one that started at or before it. */
export function trackAt(tracks: Track[], time: number): Track | null {
  let lo = 0;
  let hi = tracks.length - 1;
  let found: Track | null = null;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (tracks[mid].t <= time) {
      found = tracks[mid];
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}
