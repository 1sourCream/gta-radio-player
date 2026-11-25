import { describe, expect, it } from 'vitest';
import { audioUrl, catchUp, stepStation } from './audio-math';

describe('audioUrl', () => {
  const file = 'audio/gta-vc/flash-fm.m4a';
  it('serves public/audio/ by default', () => {
    expect(audioUrl('/audio/', file)).toBe('/audio/gta-vc/flash-fm.m4a');
    expect(audioUrl('', file)).toBe('/audio/gta-vc/flash-fm.m4a');
    expect(audioUrl('  ', file)).toBe('/audio/gta-vc/flash-fm.m4a');
  });
  it('accepts a base with or without a trailing slash', () => {
    expect(audioUrl('/audio', file)).toBe('/audio/gta-vc/flash-fm.m4a');
    expect(audioUrl('/audio//', file)).toBe('/audio/gta-vc/flash-fm.m4a');
    expect(audioUrl('https://cdn.example.com/gta', file)).toBe('https://cdn.example.com/gta/gta-vc/flash-fm.m4a');
    expect(audioUrl('https://cdn.example.com/gta/', file)).toBe('https://cdn.example.com/gta/gta-vc/flash-fm.m4a');
  });
  it('drops only the leading audio/ of the file path', () => {
    expect(audioUrl('/media/', '/audio/gta-v/the-lab.m4a')).toBe('/media/gta-v/the-lab.m4a');
    expect(audioUrl('/media/', 'gta-v/audio/x.m4a')).toBe('/media/gta-v/audio/x.m4a');
  });
  it('encodes each path segment', () => {
    expect(audioUrl('/audio/', 'audio/gta x/a#b.m4a')).toBe('/audio/gta%20x/a%23b.m4a');
  });
});

describe('catchUp', () => {
  it('adds the loading time', () => {
    expect(catchUp(100, 1500, 2000, true)).toBe(101.5);
  });
  it('wraps a looping station at its real end', () => {
    expect(catchUp(1999, 2000, 2000, true)).toBe(1);
  });
  it('caps a song at its end', () => {
    expect(catchUp(199, 3000, 200, false)).toBe(200);
  });
  it('trusts the start while the length is unknown', () => {
    expect(catchUp(50, 0, NaN, true)).toBe(50);
    expect(catchUp(50, -10, Infinity, true)).toBe(50);
  });
});

describe('stepStation', () => {
  const ids = ['a', 'b', 'c'];
  it('steps and wraps', () => {
    expect(stepStation(ids, 'a', 1)).toBe(1);
    expect(stepStation(ids, 'c', 1)).toBe(0);
    expect(stepStation(ids, 'a', -1)).toBe(2);
  });
  it('leaves Radio Off to the first or last station', () => {
    expect(stepStation(ids, null, 1)).toBe(0);
    expect(stepStation(ids, null, -1)).toBe(2);
    expect(stepStation(ids, 'gone', 1)).toBe(0);
  });
  it('copes with no stations', () => {
    expect(stepStation([], null, 1)).toBe(-1);
  });
});
