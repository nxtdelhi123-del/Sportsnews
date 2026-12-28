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
const LABEL = { cricket: 'Cricket', soccer: 'Football', basketball: 'Basketball', hockey: 'Hockey', tennis: 'Tennis', mma: 'UFC', racing: 'F1' };
const ORDER = ['cricket', 'soccer', 'basketball', 'tennis', 'hockey', 'mma'];

const side = (t) => ({ n: t.name, s: t.score == null ? '' : String(t.score), w: !!t.winner });
const slim = (m) => {
  const pre = m.status.state === 'pre';
  // Basketball is listed away team first, as the NBA does.
  const [a, b] = (m.sport === 'basketball' ? [m.away, m.home] : [m.home, m.away]).map(side);
  if (pre) { a.s = ''; b.s = ''; }
  return {
    id: m.id, sport: LABEL[m.sport] || m.sport, league: m.league.name, at: m.date, state: m.status.state,
    status: pre ? '' : (m.status.short || m.status.detail || ''), a, b,
  };
};
// At most `per` matches for one sport and `total` in the column, so one busy sport cannot fill it.
const capped = (list, per, total) => {
  const seen = {};
  const kept = list.filter((m) => (seen[m.sport] = (seen[m.sport] || 0) + 1) <= per);
  return kept.sort((x, y) => ORDER.indexOf(x.sport) - ORDER.indexOf(y.sport)).slice(0, total).map(slim);
};

const d = await getScores('all');
if (!d?.matches?.length) {
  // Every feed failed. Keep the last good file instead of publishing an empty desk.
  console.error('scores: the feeds returned no matches, so ' + out + ' was left as it was');
  process.exit(1);
}
const now = Date.now(), H = 3600e3;
const t = (m) => +new Date(m.date);
const rows = d.matches.filter(want);
const live = capped(rows.filter((m) => m.status.state === 'in').sort((x, y) => (y.league.priority || 0) - (x.league.priority || 0)), 4, 9);
const results = capped(rows.filter((m) => m.status.state === 'post' && now - t(m) < 40 * H).sort((x, y) => t(y) - t(x)), 3, 9);
const next = capped(rows.filter((m) => m.status.state === 'pre' && t(m) - now < 44 * H && t(m) > now - 2 * H).sort((x, y) => t(x) - t(y)), 3, 9);

const payload = { updated: new Date().toISOString(), source: 'ESPN', live, results, next };
fs.writeFileSync(out, '// Written by tools/update-live.mjs. Do not edit by hand: run the script again.\nwindow.TSB=window.TSB||{};\nwindow.TSB.scores=' + JSON.stringify(payload, null, 1) + ';\n');
console.log(`scores: ${live.length} live, ${results.length} results, ${next.length} coming up -> ${out}`);
