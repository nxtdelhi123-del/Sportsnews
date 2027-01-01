// Writes data/wire.js (the news wire) and data/ratings.js (player ratings for the key games, the team
// of the week and the team of the series) for the magazine. Run it after update-live.mjs: it reads the
// data/scores.js that tool wrote to know which finished games matter.
// Usage: node magazine/tools/update-extras.mjs [path to this repo] [data folder]
// With no arguments it reads ../../lib and writes into ../data, both relative to this file.
// Each of the two files is written only if its part worked. On a failure the old file stays.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(process.argv[2] || path.join(here, '..', '..'));
const dataDir = path.resolve(process.argv[3] || path.join(here, '..', 'data'));
const lib = (file) => import(pathToFileURL(path.join(repo, 'lib', file)).href);
const mine = (file) => import(pathToFileURL(path.join(here, '..', file)).href);
const [{ fetchWithTimeout, pool }, { ESPN, WIRE, wireItems, wireMerge, wireUrl }, { lean, rateCricket, rateFootball, teamOfSeries, teamOfWeek }] = await Promise.all([lib('http.js'), mine('more.js'), mine('ratings.js')]);

const now = Date.now();
const DAY = 24 * 3600e3;
const ymd = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
const settled = (answers) => answers.flatMap((a) => (a.status === 'fulfilled' && a.value ? [a.value] : []));

// Any path on whichever of ESPN's two hosts answers.
async function espn(p, timeout = 9000) {
  let failure;
  for (const host of ESPN) {
    try {
      return await fetchWithTimeout(host + p, { timeout });
    } catch (e) {
      failure = e;
      if (e.status === 404 || e.status === 400) break;
    }
  }
  throw failure;
}
const write = (name, key, value) => {
  const file = path.join(dataDir, name);
  fs.writeFileSync(file, `// Written by tools/update-extras.mjs. Do not edit by hand: run the script again.\nwindow.TSB=window.TSB||{};\nwindow.TSB.${key}=${value};\n`);
  return file;
};

// ---------------------------------------------------------------------------------------------
// The news wire

async function wire() {
  const answers = await pool(WIRE, 3, async (w) => wireItems(await fetchWithTimeout(wireUrl(w), { timeout: 9000 }), w));
  const lists = settled(answers);
  const items = wireMerge(lists, { now });
  if (!items.length) throw new Error(`no headlines (${lists.length} of ${WIRE.length} feeds answered)`);
  const file = write('wire.js', 'wire', `{"updated":${JSON.stringify(new Date(now).toISOString())},"items":[\n${items.map((a) => JSON.stringify(a)).join(',\n')}\n]}`);
  console.log(`wire: ${items.length} headlines from ${lists.length} of ${WIRE.length} feeds -> ${file}`);
}

// ---------------------------------------------------------------------------------------------
// Ratings

const summaries = new Map();
// One match's summary from ESPN, rated. `league` is 'soccer/eng.1' or 'cricket/<series number>'.
function rated(league, id) {
  const key = `${league}:${id}`;
  if (!summaries.has(key)) {
    summaries.set(key, espn(`/site/v2/sports/${league}/summary?event=${id}`, 12000).then((sum) => (league.startsWith('cricket') ? rateCricket(sum) : rateFootball(sum))).catch((e) => {
      console.error(`ratings: ${key} could not be read (${e?.message || e})`);
      return null;
    }));
  }
  return summaries.get(key);
}

// The Premier League's finished matches of the last seven days, newest first: [{id, at, big}].
const WEEK = { league: 'soccer/eng.1', name: 'Premier League', days: 7, most: 24 };
async function weekOfFootball() {
  const days = Array.from({ length: WEEK.days + 1 }, (_, i) => ymd(now - i * DAY));
  const answers = await pool(days, 4, (day) => espn(`/site/v2/sports/${WEEK.league}/scoreboard?limit=100&dates=${day}`));
  const seen = new Map();
  for (const board of settled(answers)) {
    for (const ev of board.events || []) {
      const at = +new Date(ev.date);
      if (ev.status?.type?.state === 'post' && ev.status?.type?.completed !== false && now - at < WEEK.days * DAY) seen.set(String(ev.id), { id: String(ev.id), at });
    }
  }
  return [...seen.values()].sort((x, y) => y.at - x.at).slice(0, WEEK.most);
}

// The newest series India's senior teams have played a finished match in: {id, name, form}.
// ESPN's cricket feed gives one day at a time, so the days are asked for one by one, newest first.
async function latestIndiaSeries() {
  for (let back = 0; back <= 16; back++) {
    let feed;
    try {
      feed = await fetchWithTimeout(`${ESPN[0]}/v2/scoreboard/header?sport=cricket&lang=en&region=in&dates=${ymd(now - back * DAY)}`, { timeout: 9000 });
    } catch {
      continue;
    }
    let found = null;
    for (const sport of feed?.sports || []) {
      for (const league of sport.leagues || []) {
        for (const ev of league.events || []) {
          const teams = (ev.competitors || []).map((c) => c.displayName || c.name || '');
          const state = ['pre', 'in', 'post'].includes(ev.status) ? ev.status : ev.fullStatus?.type?.state;
          if (state === 'post' && teams.some((t) => /^India( Women)?$/.test(t)) && (!found || new Date(ev.date) > new Date(found.at))) found = { id: String(league.id), name: league.name || '', at: ev.date };
        }
      }
    }
    if (found) return found;
  }
  return null;
}

// Every finished match of that series, in the format of its newest one (a tour can hold ODIs and T20Is).
// `series.open` is set if the series still has a match to play.
async function seriesGames(series) {
  const years = [...new Set([new Date(now).getUTCFullYear(), new Date(now - 60 * DAY).getUTCFullYear()])];
  const boards = settled(await pool(years, 2, (y) => espn(`/site/v2/sports/cricket/${series.id}/scoreboard?dates=${y}`)));
  const ids = new Map();
  for (const board of boards) {
    for (const ev of board.events || []) {
      if (ev.status?.type?.state === 'post') ids.set(String(ev.id), +new Date(ev.date));
      else series.open = true;
    }
  }
  const games = settled(await pool([...ids.keys()], 3, (id) => rated(`cricket/${series.id}`, id))).filter((g) => g.state === 'post');
  games.sort((x, y) => new Date(y.at) - new Date(x.at));
  const form = games[0]?.form;
  return games.filter((g) => g.form === form);
}

// How much a finished game matters for the ratings: 3 India's senior teams, 2 the biggest clubs and
// internationals between Test nations, 1 the other matches the newsroom ranks as important, 0 not rated.
const TEST_NATION = /^(India|Australia|England|Pakistan|South Africa|New Zealand|Sri Lanka|Bangladesh|West Indies|Afghanistan|Zimbabwe|Ireland)( Women)?$/;
const BIG_CLUB = /^(Arsenal|Liverpool|Manchester City|Manchester United|Man City|Man United|Chelsea|Tottenham Hotspur|Tottenham|Real Madrid|Barcelona|Bayern Munich|Paris Saint-Germain|Al Nassr|Inter Miami)/;
const BIG_LEAGUE = /Indian Premier League|Women's Premier League|Big Bash|SA20|World Cup|Champions Trophy|Asia Cup|Ashes|World Test Championship/i;
function keyRank(sport, league, a, b, t) {
  if (sport === 'Cricket') {
    if (/^India( Women)?$/.test(a) || /^India( Women)?$/.test(b)) return 3;
    if (TEST_NATION.test(a) && TEST_NATION.test(b)) return 2;
    return BIG_LEAGUE.test(league) ? 1 : 0;
  }
  if (sport === 'Football') return BIG_CLUB.test(a) || BIG_CLUB.test(b) ? 2 : t >= 1 ? 1 : 0;
  return 0;
}

const FORM_NAME = { T20: 'T20 series', OD: 'One-day series', FC: 'Test series' };
const dayMonth = (t) => new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', day: 'numeric', month: 'short' }).format(new Date(t));

async function ratings() {
  // 1. Football: the week's Premier League matches, all rated. The team of the week comes from them.
  const week = await weekOfFootball().catch((e) => {
    console.error(`ratings: the Premier League week could not be read (${e?.message || e})`);
    return [];
  });
  const weekGames = settled(await pool(week, 4, (m) => rated(WEEK.league, m.id)));
  let football = null;
  const xi = weekGames.length >= 4 ? teamOfWeek(weekGames) : null;
  if (xi) {
    const times = weekGames.map((g) => +new Date(g.at));
    football = { title: `${WEEK.name} team of the week`, sub: `Picked from the ${weekGames.length} matches played from ${dayMonth(Math.min(...times))} to ${dayMonth(Math.max(...times))}.`, ...xi };
  }

  // 2. Cricket: the newest series India have played in. The team of the series comes from it.
  let cricket = null;
  let seriesList = [];
  const series = await latestIndiaSeries().catch(() => null);
  if (series) {
    seriesList = await seriesGames(series).catch((e) => {
      console.error(`ratings: the series ${series.id} could not be read (${e?.message || e})`);
      return [];
    });
    const list = seriesList.length ? teamOfSeries(seriesList) : null;
    if (list) {
      cricket = {
        title: 'Team of the series',
        sub: `${series.name}, ${FORM_NAME[seriesList[0].form] || 'series'}. Picked from ${seriesList.length === 1 ? 'the one match' : `${series.open ? 'the' : 'all'} ${seriesList.length} matches`}${series.open ? ' played so far' : ''}, both sides.`,
        list,
      };
    }
  }

  // 3. The key games, up to six and no more than four from one sport: India's matches first, then the
  // biggest clubs and internationals, from the live desk, the series and the week. Lesser matches
  // (a league game without a big club, a franchise T20) are used only to make up a row of three.
  const key = [];
  try {
    const text = fs.readFileSync(path.join(dataDir, 'scores.js'), 'utf8');
    const scores = JSON.parse(text.slice(text.indexOf('window.TSB.scores=') + 18).trim().replace(/;$/, ''));
    for (const m of scores.pool || []) {
      if (m.state !== 'post') continue;
      const rank = keyRank(m.sport, m.league, m.a.n, m.b.n, m.t);
      if (!rank) continue;
      if (m.sport === 'Football' && /^soccer\//.test(m.p || '')) key.push({ league: m.p, id: m.id, rank, at: +new Date(m.end || m.at) });
      if (m.sport === 'Cricket' && m.sid) key.push({ league: `cricket/${m.sid}`, id: m.id, rank, at: +new Date(m.end || m.at) });
    }
  } catch (e) {
    console.error(`ratings: data/scores.js could not be read (${e?.message || e})`);
  }
  const ranked = (g) => ({ g, rank: keyRank(g.sport, g.comp, g.a.n, g.b.n, 1), at: +new Date(g.at) });
  const byRank = (x, y) => y.rank - x.rank || y.at - x.at;
  const desk = settled(await pool(key.sort(byRank).slice(0, 8), 3, async (m) => ({ g: await rated(m.league, m.id), rank: m.rank, at: m.at }))).filter((x) => x.g);
  const rest = [...seriesList.slice(0, 2), ...weekGames].map(ranked).filter((x) => x.rank).sort(byRank);
  const chosen = [];
  const perSport = {};
  for (const x of [...desk, ...rest].sort(byRank)) {
    if (chosen.length >= 6 || x.g.state !== 'post' || chosen.some((c) => c.g.id === x.g.id)) continue;
    // The lesser matches only fill the first row: once three games that matter more are in, they are left out.
    if (x.rank < 2 && chosen.length >= 3) continue;
    if ((perSport[x.g.sport] = (perSport[x.g.sport] || 0) + 1) > 4) continue;
    chosen.push(x);
  }
  const games = chosen.sort(byRank).map((x) => lean(x.g));

  if (!games.length && !football && !cricket) throw new Error('nothing could be rated');
  const payload = { updated: new Date(now).toISOString(), games, xi: { ...(football ? { football } : {}), ...(cricket ? { cricket } : {}) } };
  const file = write('ratings.js', 'ratings', JSON.stringify(payload));
  console.log(`ratings: ${games.length} games, team of the week ${football ? 'picked' : 'not picked'}, team of the series ${cricket ? 'picked' : 'not picked'} -> ${file}`);
}

// Each part on its own: one failing leaves the other's file untouched, and the site still goes out.
let failed = 0;
for (const [name, job] of [['wire', wire], ['ratings', ratings]]) {
  try {
    await job();
  } catch (e) {
    failed++;
    console.error(`${name}: not updated (${e?.message || e})`);
  }
}
process.exit(failed === 2 ? 1 : 0);
