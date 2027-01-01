// The live layer, in the reader's browser. data/scores.js says which matches are on the desk; this
// keeps their scores current by asking ESPN directly: every 20 seconds while a match is on, once a
// minute otherwise, and only for competitions that have a match on or about to start. It also
// refreshes the wire every three minutes and works out a match's player ratings when a reader asks
// for them. It reuses the newsroom's own parsers, which the site build copies into lib/ (see
// tools/build-site.mjs), so a score reads the same here as in the score tool.
import { normalizeScoreboard, soccerLeague } from './lib/espn.js';
import { normalizeEspnCricket } from './lib/espn-cricket.js';
import { LEAGUE_BY_PATH } from './lib/sources.js';
import { columns, refresh } from './derive.js';
import { F1, TENNIS, WIRE, f1Lines, tennisLines, wireItems, wireMerge, wireUrl } from './more.js';
import { lean, rateCricket, rateFootball } from './ratings.js';

// Two hosts serve the same API. The first is the one ESPN's own web pages use, and the one that
// answers a browser. The second is tried only if the first fails.
const HOSTS = ['https://site.web.api.espn.com/apis', 'https://site.api.espn.com/apis'];
const SEC = 1e3;
const MIN = 60 * SEC;
const H = 60 * MIN;
// ESPN files a match under its date in US Eastern time.
const easternDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t)).replace(/-/g, '');
const utcDay = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
// Tennis and Formula 1 lines are made by more.js, already in the desk's shape.
const own = (p) => p === F1.p || TENNIS.some((t) => t.p === p);

// Worth asking about: on now, or due to start within 15 minutes (or overdue by less than 12 hours).
function due(m, now) {
  if (!m.p) return false;
  if (m.state === 'in') return true;
  const wait = +new Date(m.at) - now;
  return m.state === 'pre' && wait < 15 * MIN && wait > -12 * H;
}

async function getJson(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}
async function get(path) {
  let failure;
  for (const host of HOSTS) {
    try {
      return await getJson(host + path);
    } catch (e) {
      failure = e;
    }
  }
  throw failure;
}

// Every match of one competition on one day, or all of cricket, in one request. Cricket with no day
// is ESPN's list of what is on now; with a day it is every match filed under that day.
async function read(p, day) {
  if (p === 'cricket') return normalizeEspnCricket(await get(`/v2/scoreboard/header?sport=cricket&lang=en&region=in${day ? `&dates=${day}` : ''}`));
  const league = p.startsWith('soccer/') ? soccerLeague(p.slice(7)) : LEAGUE_BY_PATH.get(p);
  if (!league) return [];
  const dates = league.range ? `&dates=${day}` : '';
  return normalizeScoreboard(await get(`/site/v2/sports/${p}/scoreboard?limit=300${dates}`), league);
}
// A tournament's draw or a race weekend's sessions, as desk lines.
async function readOwn(p) {
  const board = await get(`/site/v2/sports/${p}/scoreboard`);
  return p === F1.p ? f1Lines(board) : tennisLines(board, TENNIS.find((t) => t.p === p));
}
// Bring a tennis or F1 line up to date from a fresh one.
function renew(line, fresh) {
  const keys = ['state', 'status', 'a', 'b', 'at', 'title', 'detail', 'done', 'league'];
  const was = JSON.stringify(keys.map((k) => line[k]));
  for (const k of keys) if (fresh[k] !== undefined) line[k] = fresh[k];
  return was !== JSON.stringify(keys.map((k) => line[k]));
}

// `hooks.desk(scores)` draws the score desk and `hooks.wire(wire)` the headlines; `hooks.have` is the
// wire the page already holds. A bare function is taken as the desk hook, as older pages pass it.
export function start(scores, hooks) {
  const hook = typeof hooks === 'function' ? { desk: hooks } : hooks || {};
  const draw = hook.desk || (() => {});
  let fails = 0;
  let busy = false;

  async function tick() {
    if (busy || document.hidden) return;
    const now = Date.now();
    const jobs = new Map();
    for (const m of scores.pool || []) {
      if (!due(m, now)) continue;
      const key = m.p === 'cricket' || own(m.p) ? m.p : `${m.p}|${easternDay(m.at)}`;
      (jobs.get(key) || jobs.set(key, []).get(key)).push(m);
    }
    if (!jobs.size) return;
    busy = true;
    const board = scores;
    let answered = 0;
    await Promise.all([...jobs].map(async ([key, lines]) => {
      const [p, day] = key.split('|');
      try {
        if (own(p)) {
          const found = new Map((await readOwn(p)).map((r) => [r.id, r]));
          answered++;
          for (const m of lines) if (found.has(m.id)) renew(m, found.get(m.id));
          return;
        }
        const found = new Map((await read(p, day)).map((r) => [String(r.id), r]));
        const missing = () => lines.filter((m) => !found.has(m.id));
        if (p === 'cricket') {
          // ESPN's list of what is on drops a match a few hours after it ends. A line that still says
          // "live" here (the page's data was written during play) is then looked up under today's
          // date and under the day it started, so that it gets its result instead of a stale score.
          for (const d of [...new Set([utcDay(now), ...missing().map((m) => utcDay(m.at))])]) {
            if (!missing().length) break;
            for (const r of await read(p, d)) if (!found.has(String(r.id))) found.set(String(r.id), r);
          }
        } else if (day && missing().length && utcDay(missing()[0].at) !== day) {
          // A late-night match can sit under the next day instead: look there for any that are missing.
          for (const r of await read(p, utcDay(missing()[0].at))) found.set(String(r.id), r);
        }
        answered++;
        for (const m of lines) if (found.has(m.id)) refresh(m, found.get(m.id));
      } catch {
        // One competition failing does not stop the others. The line keeps its last score.
      }
    }));
    busy = false;
    fails = answered ? 0 : fails + 1;
    // A newer data/scores.js arrived while ESPN was answering: these lines are out of date, so ask
    // again for the new ones.
    if (board !== scores) return tick();
    if (!answered) return;
    Object.assign(scores, columns(scores.pool), { checked: new Date().toISOString() });
    draw(scores);
  }

  // Every 20 seconds while something is on, once a minute otherwise. After three rounds with no
  // answer at all, every five minutes.
  const pace = () => (fails >= 3 ? 5 * MIN : (scores.pool || []).some((m) => m.state === 'in') ? 20 * SEC : MIN);
  const loop = () => tick().catch(() => {}).finally(() => setTimeout(loop, pace()));
  loop();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick().catch(() => {}); });

  // The wire: ESPN's newest headlines for each sport, read every three minutes. One feed failing
  // leaves the others; if none answers the page keeps the headlines it has.
  let wireAt = +new Date(hook.have?.updated || 0) || 0;
  async function wire() {
    if (document.hidden || !hook.wire) return;
    const lists = (await Promise.all(WIRE.map(async (w) => {
      try {
        return wireItems(await getJson(wireUrl(w, HOSTS[0])), w);
      } catch {
        return null;
      }
    }))).filter(Boolean);
    if (!lists.length) return;
    const items = wireMerge(lists);
    if (!items.length) return;
    wireAt = Date.now();
    hook.wire({ updated: new Date(wireAt).toISOString(), items });
  }
  if (hook.wire) {
    // The page was built with a wire of its own: ask straight away only if that one is stale.
    setTimeout(() => wire().catch(() => {}), Date.now() - wireAt > 5 * MIN ? 4 * SEC : 3 * MIN);
    setInterval(() => { if (Date.now() - wireAt >= 3 * MIN - 5 * SEC) wire().catch(() => {}); }, 3 * MIN);
  }

  return {
    // A newer data/scores.js arrived: show it, then bring its live lines up to date straight away.
    adopt(next) {
      scores = next;
      draw(scores);
      tick().catch(() => {});
    },
    // The player ratings of one football or cricket line, worked out now from ESPN's match figures.
    // Resolves to null while ESPN has no line-ups or scorecard for the match.
    async rate(m) {
      if (/^soccer\//.test(m.p || '')) {
        const game = rateFootball(await get(`/site/v2/sports/${m.p}/summary?event=${encodeURIComponent(m.id)}`));
        return game && lean(game);
      }
      if (m.sport === 'Cricket' && m.sid) {
        const game = rateCricket(await get(`/site/v2/sports/cricket/${encodeURIComponent(m.sid)}/summary?event=${encodeURIComponent(m.id)}`));
        return game && lean(game);
      }
      return null;
    },
  };
}
