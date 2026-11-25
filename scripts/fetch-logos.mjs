#!/usr/bin/env node

/**
 * scripts/fetch-logos.mjs
 *
 * Downloads official GTA radio station and game logos from GTA Wiki on Fandom.
 * - Stations saved to: public/logos/<gameId>/<stationId>.png (max edge <= 512px, transparent PNG)
 * - Games saved to: public/games/<gameId>.png (max edge <= 640px, transparent PNG)
 * - Generates: public/logos/CREDITS.md
 *
 * Node 20+, no dependencies, uses global fetch and ffmpeg.
 */

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

const USER_AGENT = 'GTARadioLogoFetcher/1.0 (https://github.com/user/gta_radio; contact: gta-radio-project)';

// Station mappings: gameId -> stationId -> Fandom wiki file title
export const STATION_MAP = {
  // GTA 1, GTA London and GTA 2's KREZ, Lo-Fi FM and King 130.7 have no transparent logo (logo: false).
  gta2: {
    'head-radio': 'File:HeadRadio-GTA2-BuildingLogoTexture.png',
    'rockstar-radio': 'File:RockstarRadio-GTA2-Logo.png',
    'futuro-fm': 'File:FuturoFM-GTA2-BuildingLogoTextureBig.png',
    'funami-fm': 'File:FunamiFM-GTA2-Logo.png',
    'lithium-fm': 'File:LithiumFM-GTA2-Logo.png',
    'osmosis-fm': 'File:OsmosisFM-GTA2-Logo.png',
    'heavenly-radio': 'File:HeavenlyRadio-GTA2-Logo.png',
    'kgbh': 'File:KGBH-GTA2-BuildingLogoTexture.png'
  },
  gta3: {
    'head-radio': 'File:HeadRadio-GTAIII-BuildingLogoTexture.png',
    'double-clef-fm': 'File:DoubleClefFM-GTAIII-Logo.svg',
    'k-jah': 'File:K-JahRadio-GTAIII-Logo.svg',
    'rise-fm': 'File:RiseFM-GTAIII-Logo.png',
    'lips-106': 'File:Lips106.png',
    'game-fm': 'File:GameRadio.png',
    'msx-fm': 'File:MSXFM-GTAIII-Logo.svg',
    'flashback-95-6': 'File:FlashbackFM-GTA3-logo.png',
    'chatterbox-fm': 'File:ChatterboxFM-GTAIII-Logo.svg'
  },
  vc: {
    'wildstyle': 'File:WildstylePirateRadio-GTAVC-Logo.png',
    'flash-fm': 'File:FlashFM-GTAVC-Logo.png',
    'k-chat': 'File:KChat-GTAVC-Logo.svg',
    'fever-105': 'File:Fever105-GTAVC-Logo.png',
    'v-rock': 'File:V-Rock-GTAVC-Logo.svg',
    'vcpr': 'File:ViceCityPublicRadio-GTAVC-Logo.svg',
    'radio-espantoso': 'File:RadioEspantoso-GTAVC-Logo.svg',
    'emotion-98-3': 'File:Emotion98.3-GTAVC-Logo.svg',
    'wave-103': 'File:Wave103-GTAVC-Logo.svg'
  },
  lcs: {
    'head-radio': 'File:HeadRadio-GTALCS-Logo.png',
    'double-clef-fm': 'File:DoubleClefFM-GTALCS-Logo.svg',
    'k-jah': 'File:K-JahRadio-GTALCS-Logo.svg',
    'rise-fm': 'File:RiseFM-GTALCS-Logo.png',
    'lips-106': 'File:Lips106.png',
    'radio-del-mundo': 'File:RadioDelMundo-GTALCS-Logo.png',
    'msx-98': 'File:MSX98-GTALCS-Logo.png',
    'flashback-fm': 'File:FlashbackFM-GTALCS-Logo.png',
    'the-liberty-jam': 'File:TheLibertyJam-GTALCS-LogoOptions.png',
    'lcfr': 'File:LibertyCityFreeRadio-GTALCS-Logo1.svg'
  },
  vcs: {
    // Vice City Stories reuses the Vice City logos for the stations that returned.
    'flash-fm': 'File:FlashFM-GTAVC-Logo.png',
    'v-rock': 'File:V-Rock-GTAVC-Logo.svg',
    'paradise-fm': 'File:ParadiseFM-GTAVCS-Logo.svg',
    'vcfl': 'File:VCFL-GTAVCS-Logo.svg',
    'radio-espantoso': 'File:RadioEspantoso-GTAVCS-Logo.png',
    'emotion-98-3': 'File:Emotion98.3-GTAVCS-Logo.png',
    'wave-103': 'File:Wave103-GTAVC-Logo.svg',
    'fresh-105-fm': 'File:FreshFM-GTAVCS-Logo.svg',
    'vcpr': 'File:ViceCityPublicRadio-GTAVC-Logo.svg'
  },
  sa: {
    'playback-fm': 'File:PlaybackFM-GTASA-Logo.svg',
    'k-rose': 'File:K-Rose-GTASA-Logo.svg',
    'k-dst': 'File:K-DST Icon.png',
    'bounce-fm': 'File:BounceFM-GTASA-Logo.png',
    'sf-ur': 'File:SFUR-GTASA-Logo.png',
    'radio-los-santos': 'File:RadioLosSantos-GTASA-Logo.png',
    'radio-x': 'File:RadioX-GTASA-Logo.png',
    'csr-103-9': 'File:CSR1039-GTASA-Logo.png',
    'k-jah-west': 'File:KJAHWest-GTASA-Logo.png',
    'master-sounds-98-3': 'File:MasterSounds983-GTASA-Logo.png',
    'wctr': 'File:WCTR-GTASA-Logo.png'
  },
  iv: {
    'the-vibe-98-8': 'File:TheVibe98.8.png',
    'liberty-rock-radio': 'File:LibertyRockRadio-GTAIV-Logo.png',
    'radio-broker': 'File:RadioBroker-GTAIV-Logo.png',
    'the-journey': 'File:TheJourney-GTAIV-Logo.png',
    'massive-b': 'File:MassiveBSoundsystem.png',
    'k109-the-studio': 'File:K109TheStudio-GTAIV-Logo.png',
    'wktt': 'File:WKTTRadio-GTAIV-Logo.png',
    'liberty-city-hardcore': 'File:LibertyCityHardcore-GTAIV-Logo.png',
    'the-beat-102-7': 'File:TheBeat-GTAIV-Logo.png',
    'jazz-nation-radio': 'File:JazzNationRadio-GTAIV-Logo.png',
    'electro-choc': 'File:ElectroChoc-GTAIV-Logo.png',
    'san-juan-sounds': 'File:SanJuanSounds-GTAIV-Logo.png',
    'the-classics-104-1': 'File:TheClassics.svg',
    'if99': 'File:InternationalFunk99-GTAIV-Logo.png',
    'tuff-gong-radio': 'File:TuffGong-GTAIV-Logo.png',
    'fusion-fm': 'File:FusionFM-GTAIV-Logo.png',
    'vladivostok-fm': 'File:VladivostokFM-GTAIV-Logo.png',
    'plr': 'File:PublicLibertyRadio-GTAIV-Logo.png',
    'integrity-2-0': 'File:Integrity-GTAIV-Logo.png',
    'vice-city-fm': 'File:ViceCityFM.png',
    'ramjam-fm': 'File:RamJam FM.png',
    'self-actualization-fm': 'File:Self-Actualization FM.png'
  },
  ctw: {
    'sinowav-fm': 'File:SinowavFM-GTACW-Logo.png',
    'dfa': 'File:DFA-GTACW-Logo.png',
    'turntables-on-the-hudson': 'File:TOTH-GTACW-Logo.png',
    'tortoise': 'File:Tortoise-GTACW-Logo.png',
    'anvil': 'File:Anvil-GTACW-Logo.png',
    'truth-and-soul': 'File:Truth&Soul-GTACW-Logo.png',
    'dj-khalil': 'File:DJKhalil-GTACW-Logo.png',
    'prairie-cartel': 'File:PrairieCartel-GTACW-Logo.png',
    'deadmau5': 'File:Deadmau5-GTACW-Logo.png',
    'ticklah': 'File:Ticklah-GTACW-Logo.png',
    'alchemist': 'File:Alchemist-GTACW-Logo.png'
  },
  v: {
    'los-santos-rock-radio': 'File:LosSantosRockRadio-GTAV-Logo.svg',
    'non-stop-pop-fm': 'File:NonStopPopFM-GTAV-Logo.svg',
    'radio-los-santos': 'File:RadioLosSantos-GTAV-Logo.svg',
    'channel-x': 'File:ChannelX-GTAV-Logo.svg',
    'wctr': 'File:WCTR-GTAV-Logo.svg',
    'rebel-radio': 'File:RebelRadio-GTAV-Logo.svg',
    'soulwax-fm': 'File:SoulwaxFM-GTAV-Logo.svg',
    'east-los-fm': 'File:EastLosFM-GTAV-Logo.svg',
    'west-coast-classics': 'File:WestCoastClassics-GTAV-Logo.svg',
    'blaine-county-radio': 'File:BlaineCountyTalkRadio-GTAV-Logo.svg',
    'blue-ark': 'File:TheBlueArk-GTAV-Logo.svg',
    'worldwide-fm': 'File:WorldwideFM-GTAV-Logo.svg',
    'flylo-fm': 'File:FlyLoFM-GTAV-Logo.svg',
    'the-lowdown-91-1': 'File:TheLowdown91.1-GTAV-Logo.svg',
    'radio-mirror-park': 'File:RadioMirrorPark-GTAV-Logo.svg',
    'space-103-2': 'File:Space103.2-GTAV-Logo.svg',
    'vinewood-boulevard-radio': 'File:VinewoodBoulevardRadio-GTAV-Logo.svg',
    'the-lab': 'File:TheLab-GTAV-Logo.svg',
    'blonded-los-santos': 'File:BlondedLosSantos97.8FM-GTAV-Logo.svg',
    'los-santos-underground-radio': 'File:LSUR-GTAO-Logo.svg',
    'ifruit-radio': 'File:IFruitRadio-GTAO-Logo.svg',
    'still-slipping': 'File:StillSlippingLS-GTAO-Logo.svg',
    'kult-fm': 'File:KultFM-GTAO-Logo.svg',
    'music-locker': 'File:MusicLockerRadio-GTAO-Logo.png',
    'motomami': 'File:MOTOMAMILosSantos-GTAOe-Logo.svg'
  },
  vi: {
    // The other GTA VI logos (Flash FM, Cocoteo FM, Back Country Radio, AfroBank FM, The Chamber,
    // Dirty South Classics, CircoLoco Records Radio) come from Rockstar's music page,
    // https://www.rockstargames.com/VI/music. The other 11 are the in-game radio tiles (see CREDITS.md).
    'vice-city-fm': 'File:Capture d écran 2026-10-31 164654-removebg-preview.png',
    'v-rock': 'File:VROCKGTAVI.png'
  }
};

/** Games whose station logos are small in-game pixel textures (see processImage). */
const PIXEL_ART = new Set(['gta2']);

// Game logos map: gameId -> Fandom wiki file title
export const GAME_MAP = {
  gta1: 'File:GTA 1 Logo Transparent.svg',
  london: 'File:Logo-GTALondon.png',
  gta2: 'File:Logo-GTA2.png',
  gta3: 'File:Logo-GTAIII.png',
  vc: 'File:Logo-GTAVC.png',
  lcs: 'File:Logo-GTALCS-Small.png',
  vcs: 'File:Logo-GTAVCS.png',
  sa: 'File:Logo-GTASA.png',
  iv: 'File:GTAIV-Logo-IV.png',
  ctw: 'File:Logo-GTACW.png',
  v: 'File:GTAV-Logo.png'
};

const GAME_NAMES = {
  gta1: 'Grand Theft Auto',
  london: 'Grand Theft Auto: London 1969 & 1961',
  gta2: 'Grand Theft Auto 2',
  gta3: 'Grand Theft Auto III',
  vc: 'Grand Theft Auto: Vice City',
  lcs: 'Grand Theft Auto: Liberty City Stories',
  vcs: 'Grand Theft Auto: Vice City Stories',
  sa: 'Grand Theft Auto: San Andreas',
  iv: 'Grand Theft Auto IV',
  ctw: 'Grand Theft Auto: Chinatown Wars',
  v: 'Grand Theft Auto V',
  vi: 'Grand Theft Auto VI'
};

/**
 * Query MediaWiki API to fetch direct image URLs and page URLs in batches.
 */
async function fetchMetadata(fileTitles) {
  const metadata = new Map();
  const batchSize = 40;

  for (let i = 0; i < fileTitles.length; i += batchSize) {
    const batch = fileTitles.slice(i, i + batchSize);
    const apiUrl = `https://gta.fandom.com/api.php?action=query&titles=${encodeURIComponent(batch.join('|'))}&prop=imageinfo&iiprop=url|size|mime|dimensions&format=json`;

    const res = await fetch(apiUrl, {
      headers: { 'User-Agent': USER_AGENT }
    });

    if (!res.ok) {
      throw new Error(`MediaWiki API request failed (${res.status} ${res.statusText})`);
    }

    const json = await res.json();
    const pages = json.query?.pages || {};

    for (const page of Object.values(pages)) {
      if (page.missing !== undefined) {
        console.warn(`[WARN] Missing file on Fandom: ${page.title}`);
        continue;
      }
      const info = page.imageinfo?.[0];
      if (info) {
        metadata.set(page.title.toLowerCase(), {
          title: page.title,
          url: info.url,
          descriptionUrl: info.descriptionurl || `https://gta.fandom.com/wiki/${encodeURIComponent(page.title)}`,
          mime: info.mime,
          width: info.width,
          height: info.height
        });
      }
    }
  }

  return metadata;
}

/**
 * Downloads a remote image and converts/resizes to PNG using ffmpeg.
 */
async function processImage(sourceUrl, isSvg, outputPath, maxEdge, pixelArt = false) {
  // For SVG files on Fandom CDN, append /revision/latest/scale-to-width-down/1024 to get a high-res raster
  let fetchUrl = sourceUrl;
  if (isSvg) {
    if (fetchUrl.includes('/revision/latest')) {
      fetchUrl = fetchUrl.replace('/revision/latest', '/revision/latest/scale-to-width-down/1024');
    } else {
      fetchUrl = `${fetchUrl}/revision/latest/scale-to-width-down/1024`;
    }
  }

  const res = await fetch(fetchUrl, {
    headers: { 'User-Agent': USER_AGENT }
  });

  if (!res.ok) {
    throw new Error(`Failed to download ${fetchUrl} (${res.status} ${res.statusText})`);
  }

  const arrayBuffer = await res.arrayBuffer();
  const tempInput = path.join(os.tmpdir(), `gta_logo_${Date.now()}_${Math.random().toString(36).slice(2)}`);

  fs.writeFileSync(tempInput, Buffer.from(arrayBuffer));

  fs.mkdirSync(path.dirname(outputPath), { recursive: true });

  // Pixel-art textures (GTA 2's are 28-128 px) are blown up by a whole factor to about 256 px with
  // nearest-neighbour scaling, so the browser does not blur them when it draws them at wheel size.
  // Tall ones are padded to a square: a wheel slot only bounds a logo's width, so a tall one would overflow it.
  const pixelFilter = 'scale=iw*max(1\\,floor(256/max(iw\\,ih))):-1:flags=neighbor,format=rgba,pad=max(iw\\,ih):ih:(ow-iw)/2:0:color=0x00000000';
  const scaleFilter = pixelArt ? pixelFilter : `scale='if(gt(max(iw,ih),${maxEdge}),if(gte(iw,ih),${maxEdge},-1),iw)':'if(gt(max(iw,ih),${maxEdge}),if(gte(iw,ih),-1,${maxEdge}),ih)'`;

  try {
    execFileSync('ffmpeg', [
      '-y',
      '-i', tempInput,
      '-vf', scaleFilter,
      outputPath
    ], { stdio: 'pipe' });
  } finally {
    if (fs.existsSync(tempInput)) {
      fs.unlinkSync(tempInput);
    }
  }
}

// `node scripts/fetch-logos.mjs ctw` fetches only the named games and prints their credit rows to add to
// CREDITS.md by hand, leaving the other logos and the credits file untouched.
const ONLY = process.argv.slice(2);
const wanted = (gameId) => !ONLY.length || ONLY.includes(gameId);

async function main() {
  console.log('=== GTA Radio Logo & Game Logo Fetcher ===');
  console.log(`Repository root: ${REPO_ROOT}`);

  const allFileTitles = new Set();
  for (const [gameId, gameFiles] of Object.entries(STATION_MAP)) {
    if (!wanted(gameId)) continue;
    for (const title of Object.values(gameFiles)) {
      allFileTitles.add(title);
    }
  }
  for (const [gameId, title] of Object.entries(GAME_MAP)) {
    if (wanted(gameId)) allFileTitles.add(title);
  }

  console.log(`Fetching metadata for ${allFileTitles.size} unique Fandom files...`);
  const metadata = await fetchMetadata([...allFileTitles]);

  const credits = [];
  credits.push('# Logo Credits\n');
  credits.push('All Grand Theft Auto logos and station trademarks are copyrighted by Rockstar Games and Take-Two Interactive.');
  credits.push('Logos are sourced from the GTA Wiki on Fandom (https://gta.fandom.com) under fair use.\n');

  // 1. Process Game Logos
  console.log('\n--- Processing Game Logos ---');
  credits.push('## Game Logos\n');
  credits.push('| Game | Identifier | Local File | Fandom Page | Source Image URL |');
  credits.push('| --- | --- | --- | --- | --- |');

  for (const [gameId, fileTitle] of Object.entries(GAME_MAP)) {
    if (!wanted(gameId)) continue;
    const meta = metadata.get(fileTitle.toLowerCase());
    if (!meta) {
      console.error(`[ERROR] Could not find metadata for game ${gameId} (${fileTitle})`);
      continue;
    }

    const outPath = path.join(REPO_ROOT, 'public', 'games', `${gameId}.png`);
    const isSvg = meta.mime === 'image/svg+xml' || fileTitle.endsWith('.svg');
    console.log(`Downloading game [${gameId}] from ${meta.title}...`);
    await processImage(meta.url, isSvg, outPath, 640);

    const relPath = `public/games/${gameId}.png`;
    const gameName = GAME_NAMES[gameId] || gameId;
    credits.push(`| ${gameName} | \`${gameId}\` | [\`${relPath}\`](/${relPath}) | [${meta.title}](${meta.descriptionUrl}) | [Source URL](${meta.url}) |`);
  }

  // 2. Process Station Logos
  console.log('\n--- Processing Station Logos ---');
  credits.push('\n## Station Logos\n');

  let totalDownloaded = 0;
  const missingStations = [];

  for (const [gameId, stations] of Object.entries(STATION_MAP)) {
    if (!wanted(gameId)) continue;
    const gameName = GAME_NAMES[gameId] || gameId;
    console.log(`\nGame: ${gameName} (${gameId})`);
    credits.push(`### ${gameName} (\`${gameId}\`)\n`);
    credits.push('| Station ID | Local File | Fandom Page | Source Image URL |');
    credits.push('| --- | --- | --- | --- |');

    for (const [stationId, fileTitle] of Object.entries(stations)) {
      const meta = metadata.get(fileTitle.toLowerCase());
      if (!meta) {
        console.error(`[ERROR] Missing metadata for station ${gameId}/${stationId} (${fileTitle})`);
        missingStations.push(`${gameId}/${stationId}`);
        continue;
      }

      const outPath = path.join(REPO_ROOT, 'public', 'logos', gameId, `${stationId}.png`);
      const isSvg = meta.mime === 'image/svg+xml' || fileTitle.endsWith('.svg');
      console.log(`  - [${stationId}] <- ${meta.title}`);
      await processImage(meta.url, isSvg, outPath, 512, PIXEL_ART.has(gameId));

      const relPath = `public/logos/${gameId}/${stationId}.png`;
      credits.push(`| \`${stationId}\` | [\`${relPath}\`](/${relPath}) | [${meta.title}](${meta.descriptionUrl}) | [Source URL](${meta.url}) |`);
      totalDownloaded++;
    }
  }

  // 3. Write CREDITS.md
  const creditsPath = path.join(REPO_ROOT, 'public', 'logos', 'CREDITS.md');
  if (ONLY.length) {
    console.log(`\nCredit rows for ${ONLY.join(', ')} (add them to ${creditsPath}):\n${credits.slice(3).join('\n')}`);
    return;
  }
  fs.mkdirSync(path.dirname(creditsPath), { recursive: true });
  fs.writeFileSync(creditsPath, credits.join('\n') + '\n', 'utf-8');
  console.log(`\nWrote credits to: ${creditsPath}`);

  console.log(`\n=== Summary ===`);
  console.log(`Game logos downloaded: ${Object.keys(GAME_MAP).length}`);
  console.log(`Station logos downloaded: ${totalDownloaded}`);
  if (missingStations.length > 0) {
    console.error(`Missing stations (${missingStations.length}):`, missingStations);
    process.exitCode = 1;
  } else {
    console.log('All station and game logos downloaded successfully!');
  }
}

main().catch((err) => {
  console.error('[FATAL]', err);
  process.exit(1);
});
