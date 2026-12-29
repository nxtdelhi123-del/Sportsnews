// Writes data/scores.js for the magazine from the newsroom's own score feeds (lib/feeds.js).
// Usage: node magazine/tools/update-live.mjs [path to this repo] [output file]
// With no arguments it reads ../../lib/feeds.js and writes ../data/scores.js, both relative to this file.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(process.argv[2] || path.join(here, '..', '..'));
const out = path.resolve(process.argv[3] || path.join(here, '..', 'data', 'scores.js'));
const lib = (file) => import(pathToFileURL(path.join(repo, 'lib', file)).href);
const { getScores, mergeSources } = await lib('feeds.js');
const { columns, daysBehind, multiDayEnds, onDesk, slim, withEarlier } = await import(pathToFileURL(path.join(here, '..', 'derive.js')).href);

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

// The feeds reach back to yesterday by UTC date, and for cricket only to the start of today, while a
// result stays on the desk for 40 hours and ESPN files most matches under their US Eastern date. Left
// at that, every result of the night before leaves the desk at 00:00 UTC, which is 5:30 AM in India.
// So the days behind the feeds are asked for here (derive.js says which, and how their finished
// matches join the rest).
const DATED = ['basketball/nba']; // the dated competitions `want` lets through, besides football
async function earlier() {
  const [{ espnGet, normalizeScoreboard, soccerCompetitions, soccerLeague }, { ESPN_CRICKET_URLS, normalizeEspnCricket }, { LEAGUE_BY_PATH }, { fetchWithTimeout }, { matchTier }] = await Promise.all(
    ['espn.js', 'espn-cricket.js', 'sources.js', 'http.js', 'importance.js'].map(lib),
  );
  const days = daysBehind(now);
  // Every football competition of one day in one request, as lib/espn.js does for its own days.
  const football = async (day) => {
    const [comps, data] = await Promise.all([soccerCompetitions(), espnGet(`soccer/all/scoreboard?dates=${day}&limit=1000`, { timeout: 7000 })]);
    const byComp = new Map();
    for (const ev of data?.events || []) {
      const comp = comps.get((String(ev.uid || '').match(/~l:(\d+)/) || [])[1]);
      if (comp) (byComp.get(comp.slug) || byComp.set(comp.slug, { comp, events: [] }).get(comp.slug)).events.push(ev);
    }
    return [...byComp.values()].flatMap(({ comp, events }) => normalizeScoreboard({ events }, soccerLeague(comp.slug, comp.name), now));
  };
  const league = async (p, day) => normalizeScoreboard(await espnGet(`${p}/scoreboard?limit=300&dates=${day}`, { timeout: 7000 }), LEAGUE_BY_PATH.get(p), now);
  const cricket = async (day) => {
    let failure;
    for (const url of ESPN_CRICKET_URLS) {
      try {
        const feed = await fetchWithTimeout(`${url}&dates=${day}`, { timeout: 7000 });
        // A Test is filed under its first day. The feed also says which day it ended on.
        const ends = multiDayEnds(feed);
        return normalizeEspnCricket(feed).map((m) => (ends.has(m.id) ? { ...m, ended: ends.get(m.id) } : m));
      } catch (e) {
        failure = e;
      }
    }
    throw failure;
  };
  const jobs = [
    ...days.dated.flatMap((day) => [football(day), ...DATED.map((p) => league(p, day))]),
    ...days.cricket.map((day) => cricket(day)),
  ];
  const answers = await Promise.allSettled(jobs);
  const failed = answers.filter((a) => a.status === 'rejected');
  if (failed.length) console.error(`scores: ${failed.length} of ${jobs.length} requests for earlier days failed (${failed[0].reason?.message || failed[0].reason})`);
  const found = answers.flatMap((a) => (a.status === 'fulfilled' ? a.value : []));
  for (const m of found) m.tier = matchTier(m).tier;
  return found;
}
let matches = d.matches;
try {
  matches = withEarlier(d.matches, await earlier(), mergeSources);
} catch (e) {
  // The desk still goes out with what the feeds gave, as it did before this step existed.
  console.error('scores: the earlier days could not be read, so Results may be short: ' + (e?.message || e));
}

// `pool` is every match that could be on the desk in the next hours. The three columns are cut from it
// here, and cut again in the reader's browser (live.js) as matches start and finish.
const pool = matches.filter(want).map(slim).filter((m) => onDesk(m, now));
const payload = { updated: new Date(now).toISOString(), source: 'ESPN', ...columns(pool, now), pool };
// One match per line, so the file stays small and a diff stays readable.
const rows = (list) => (list.length ? '[\n' + list.map((m) => JSON.stringify(m)).join(',\n') + '\n]' : '[]');
const body = `{"updated":${JSON.stringify(payload.updated)},"source":"ESPN",\n"live":${rows(payload.live)},\n"results":${rows(payload.results)},\n"next":${rows(payload.next)},\n"pool":${rows(pool)}}`;
fs.writeFileSync(out, '// Written by tools/update-live.mjs. Do not edit by hand: run the script again.\nwindow.TSB=window.TSB||{};\nwindow.TSB.scores=' + body + ';\n');
console.log(`scores: ${payload.live.length} live, ${payload.results.length} results, ${payload.next.length} coming up, ${pool.length} in the pool -> ${out}`);
