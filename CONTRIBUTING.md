# Contributing

Thanks for helping with GTA Radio. Bug reports, data fixes and code changes are welcome.

## Setup

Follow [Setup](README.md#setup) in the README. You do not need audio files to work on the player:
without them every station shows the "Audio not found" notice and everything else works. To hear a
station, put its file where [the README](README.md#where-to-put-the-audio-files) says.

Never commit audio files, game files, archives or links to them. `.gitignore` already excludes
`public/audio/`, `*.m4a`, `*.mp3`, `*.ogg`, `*.wav` and `*.zip`.

## Before you open a pull request

```sh
npx tsc --noEmit
npm test
npm run build
npm run smoke
```

- Keep changes small and focused, and describe what you changed and how you checked it.
- Data changes should match the game's official tracklist. Mention your source, for example the GTA
  Wiki page.

## Adding a station

A station needs four things. Use the same station id (lowercase, digits and dashes, unique within
its game) everywhere.

1. **`src/data/stations.json`**: add it to its game's `stations`, in wheel order:

   ```json
   {"id": "flash-fm", "name": "Flash FM", "file": "audio/gta-vc/flash-fm.m4a", "duration": 4598}
   ```

   `file` is `audio/<game folder>/<station id>.<extension>`; the game folder is the game's `folder`.
   `duration` is the length of the recording in whole seconds. Add `"skip": [[start, end]]` for
   stretches of the recording that must not play (songs cut from the game), in seconds, sorted.
2. **`src/data/stations.ts`**: add the same station to the same game, at the same position, with the
   same `name`, `duration` and `skip`. `npm test` fails if the two files disagree.
3. **Logo**: `public/logos/<game id>/<station id>.png` and `.webp` (the game id is the `id` in
   `stations.ts`, such as `vc`, not the audio folder). Credit its source in `public/logos/CREDITS.md`.
   With no logo yet, set `logo: false` on the station in `stations.ts` and the wheel shows the name
   instead.
4. **Tracklist**: add the station's songs to `src/data/tracklists.json` (below) for "now playing",
   and to `src/data/songs.json` for the list on the station's page.

Run `npm run audio-tree` to see the new file in the expected folder tree, and update the tree in the
README.

## Fixing tracklists

`src/data/tracklists.json` drives "now playing". It is keyed by `<game id>/<station id>`, and each
entry lists when each song starts in that station's recording. The start of the Wildstyle entry:

```json
"vc/wildstyle": {
  "tracks": [
    { "t": 1, "title": "Trouble Funk — Pump Me Up" },
    { "t": 275, "title": "Davy DMX — One for the Treble (Vocal Mix)" },
    { "t": 528, "title": "Cybotron — Clear" }
  ]
}
```

- `t` is whole seconds from the start of the recording, strictly ascending, and not past the
  station's `duration`.
- `title` is `Artist — Title`, with an em dash (`—`) between artist and title. An empty title shows
  nothing, for DJ talk, adverts or idents.
- The times must match the recording the station's `duration` describes. If your copy of a station
  is a different recording, the times will not line up.

`src/data/songs.json` is the tracklist shown on each station's page, keyed the same way, with songs
as `Artist — Title` strings. `npm test` checks the format of `tracklists.json`.

## Known bug: long press on iOS

On phones the station wheel opens on a long press anywhere on the page. The code is in `src/main.ts`:
`LONG_PRESS_MS` (how long a finger must stay down), `SLOP` (how far it may move before the press is
cancelled), and the `pointerdown`, `pointermove`, `pointerup` and `pointercancel` handlers under
`if (touch)`. The page also blocks `contextmenu`, and `src/style.css` turns off text selection and the
touch callout on touch devices (`.touch body`).

On iOS Safari this long press is unreliable. It can show up as text selection or a callout menu
instead of the wheel, or as the finger lifting being taken as a station pick. The cause is not known yet.

If you work on this:

- Reproduce it on a real iPhone. The iOS simulator and desktop browser emulation may not behave the
  same.
- In the issue or pull request, give the iOS version, the browser (Safari, or which in-app browser)
  and the exact steps: where you pressed, how long, and what happened.
- Check that the fix does not break Android, and that `npm run smoke` still passes (it includes
  touch checks in Edge's mobile emulation).

## Reporting a problem

Open an issue with the station, what you expected and what happened. For a wrong "now playing" song,
include the time into the station or a screenshot. Please do not post links to audio files.
