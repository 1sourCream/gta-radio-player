#!/usr/bin/env node
// Prints the folder tree the player expects under public/audio/, from src/data/stations.json,
// and the number of files. Reads only that file: no network, same output every run.
//   npm run audio-tree
import { readFileSync } from 'node:fs';

const { games } = JSON.parse(readFileSync(new URL('../src/data/stations.json', import.meta.url), 'utf8'));

// Every station's path below public/audio/ ("audio/gta-vc/flash-fm.m4a" -> gta-vc/flash-fm.m4a).
const tree = new Map();
let count = 0;
for (const g of games) {
  for (const s of g.stations) {
    const parts = s.file.replace(/^\/+/, '').replace(/^audio\//, '').split('/');
    let node = tree;
    for (const part of parts.slice(0, -1)) {
      if (!node.has(part)) node.set(part, new Map());
      node = node.get(part);
    }
    node.set(parts.at(-1), null);
    count++;
  }
}

const sorted = (node) => [...node.keys()].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
const lines = ['public/audio/'];
const walk = (node, prefix) => {
  const names = sorted(node);
  names.forEach((name, i) => {
    const last = i === names.length - 1;
    const child = node.get(name);
    lines.push(`${prefix}${last ? '└── ' : '├── '}${name}${child ? '/' : ''}`);
    if (child) walk(child, prefix + (last ? '    ' : '│   '));
  });
};
walk(tree, '');
lines.push('', `${tree.size} folders, ${count} files`);
console.log(lines.join('\n'));
