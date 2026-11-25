#!/usr/bin/env node
// Prints a link to an audio archive as base64, with a short note on what to do with it.
//   node scripts/encode-link.mjs <url>
//
// Privacy: this script never writes the URL or its output to any file. It does not log, cache
// or keep history; the result goes to stdout only. (Your shell may still keep the command line in
// its own history.)

const raw = process.argv[2];
if (!raw || process.argv.length > 3) {
  console.error('Usage: node scripts/encode-link.mjs <http(s) url>');
  process.exit(1);
}

let url;
try {
  url = new URL(raw);
} catch {
  url = null;
}
if (!url || (url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
  console.error('Not an http(s) URL.');
  process.exit(1);
}

const encoded = Buffer.from(raw, 'utf8').toString('base64');
process.stdout.write(`audio files (base64): ${encoded}\ndecode at base64decode.org, unzip into /public/audio/, folder structure in the README\n`);
