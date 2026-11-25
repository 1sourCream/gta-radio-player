/**
 * Where each station's audio file is. src/data/stations.json is the only place file paths are
 * written down: change a path or the file format (.m4a, .mp3, ...) there and nowhere else.
 */
import data from './data/stations.json';
import { DEFAULT_AUDIO_BASE, audioUrl } from './audio-math';

export interface StationFile {
  id: string;
  name: string;
  /** Path of the file, starting with "audio/<game folder>/". */
  file: string;
  duration: number;
  skip?: number[][];
}

export interface GameFiles {
  id: string;
  title: string;
  /** Folder under public/audio/ (or under VITE_AUDIO_BASE_URL) that holds the game's files. */
  folder: string;
  stations: StationFile[];
}

export const audioData = data as { games: GameFiles[] };

/**
 * Where audio files are served from: VITE_AUDIO_BASE_URL (set at build time, e.g. in .env.local),
 * else /audio/, which Vite serves from public/audio/. A trailing slash is optional.
 */
export const AUDIO_BASE = (import.meta.env.VITE_AUDIO_BASE_URL as string | undefined)?.trim() || DEFAULT_AUDIO_BASE;

/** The URL of a station's file, or null when stations.json does not list the station. */
export function stationFileUrl(game: string, station: string): string | null {
  const file = audioData.games.find((g) => g.id === game)?.stations.find((s) => s.id === station)?.file;
  return file ? audioUrl(AUDIO_BASE, file) : null;
}
