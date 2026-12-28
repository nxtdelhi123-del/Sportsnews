// Writes data/scores.js for the magazine from the newsroom's own score feeds (lib/feeds.js).
// Usage: node magazine/tools/update-live.mjs [path to this repo] [output file]
// With no arguments it reads ../../lib/feeds.js and writes ../data/scores.js, both relative to this file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(process.argv[2] || path.join(here, '..', '..'));
const out = path.resolve(process.argv[3] || path.join(here, '..', 'data', 'scores.js'));
const { getScores } = await import(pathToFileURL(path.join(repo, 'lib', 'feeds.js')).href);
const { columns, onDesk, slim } = await import(pathToFileURL(path.join(here, '..', 'derive.js')).href);

// What the page covers. Everything else the feeds carry is left out.
const SOCCER = /^(Premier League|UEFA Champions League|UEFA Europa League|LaLiga|Indian Super League|AFC Champions League Elite|FIFA World Cup|UEFA Nations League|FA Cup|EFL Cup|Carabao Cup|Copa del Rey|AFC Asian Cup)/i;
const want = (m) => {
  const lg = m.league?.name || '';
  if (m.kind !== 'versus' || !m.home?.name || !m.away?.name) return false;
  if (m.sport === 'cricket') return m.tier === 'vimp' || m.tier === 'imp' || /india/i.test(m.name || '');
  if (m.sport === 'soccer') return SOCCER.test(lg) || /\bIndia\b/.test(m.name || '');
  if (m.sport === 'basketball') return lg === 'NBA';
  if (m.sport === 'hockey') return /FIH|Hockey India|Pro League/i.test(lg);
  if (m.sport === 'tennis' || m.sport === 'mma') return m.tier === 'vimp';
  return false;
};
const d = await getScores('all');
if (!d?.matches?.length) {
  // Every feed failed. Keep the last good file instead of publishing an empty desk.
  console.error('scores: the feeds returned no matches, so ' + out + ' was left as it was');
  process.exit(1);
}
const now = Date.now();
// `pool` is every match that could be on the desk in the next hours. The three columns are cut from it
// here, and cut again in the reader's browser (live.js) as matches start and finish.
const pool = d.matches.filter(want).map(slim).filter((m) => onDesk(m, now));
const payload = { updated: new Date(now).toISOString(), source: 'ESPN', ...columns(pool, now), pool };
// One match per line, so the file stays small and a diff stays readable.
const rows = (list) => (list.length ? '[\n' + list.map((m) => JSON.stringify(m)).join(',\n') + '\n]' : '[]');
const body = `{"updated":${JSON.stringify(payload.updated)},"source":"ESPN",\n"live":${rows(payload.live)},\n"results":${rows(payload.results)},\n"next":${rows(payload.next)},\n"pool":${rows(pool)}}`;
fs.writeFileSync(out, '// Written by tools/update-live.mjs. Do not edit by hand: run the script again.\nwindow.TSB=window.TSB||{};\nwindow.TSB.scores=' + body + ';\n');
console.log(`scores: ${payload.live.length} live, ${payload.results.length} results, ${payload.next.length} coming up, ${pool.length} in the pool -> ${out}`);
