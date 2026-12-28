// Live scores in the reader's browser. data/scores.js says which matches are on the desk; this keeps
// their scores current by asking ESPN directly, once a minute, and only for competitions that have a
// match on or about to start. It reuses the newsroom's own parsers, which the site build copies
// into lib/ (see tools/build-site.mjs), so a score reads the same here as in the score tool.
import { normalizeScoreboard, soccerLeague } from './lib/espn.js';
import { normalizeEspnCricket } from './lib/espn-cricket.js';
import { LEAGUE_BY_PATH } from './lib/sources.js';
import { columns, refresh } from './derive.js';

// Two hosts serve the same API. The first is the one ESPN's own web pages use, and the one that
// answers a browser. The second is tried only if the first fails.
const HOSTS = ['https://site.web.api.espn.com/apis', 'https://site.api.espn.com/apis'];
const MIN = 60e3;
const H = 60 * MIN;
// ESPN files a match under its date in US Eastern time.
const easternDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t)).replace(/-/g, '');
const utcDay = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');

// Worth asking about: on now, or due to start within 15 minutes (or overdue by less than 12 hours).
function due(m, now) {
  if (!m.p) return false;
  if (m.state === 'in') return true;
  const wait = +new Date(m.at) - now;
  return m.state === 'pre' && wait < 15 * MIN && wait > -12 * H;
}

async function get(path) {
  let failure;
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path);
      if (res.ok) return await res.json();
      failure = new Error(`HTTP ${res.status}`);
    } catch (e) {
      failure = e;
    }
  }
  throw failure;
}

// Every match of one competition on one day, or all of cricket, in one request.
async function read(p, day) {
  if (p === 'cricket') return normalizeEspnCricket(await get('/v2/scoreboard/header?sport=cricket&lang=en&region=in'));
  const league = p.startsWith('soccer/') ? soccerLeague(p.slice(7)) : LEAGUE_BY_PATH.get(p);
  if (!league) return [];
  const dates = league.range ? `&dates=${day}` : '';
  return normalizeScoreboard(await get(`/site/v2/sports/${p}/scoreboard?limit=300${dates}`), league);
}

export function start(scores, draw) {
  let fails = 0;
  let busy = false;

  async function tick() {
    if (busy || document.hidden) return;
    const now = Date.now();
    const jobs = new Map();
    for (const m of scores.pool || []) {
      if (!due(m, now)) continue;
      const key = m.p === 'cricket' ? 'cricket' : `${m.p}|${easternDay(m.at)}`;
      (jobs.get(key) || jobs.set(key, []).get(key)).push(m);
    }
    if (!jobs.size) return;
    busy = true;
    const board = scores;
    let answered = 0;
    await Promise.all([...jobs].map(async ([key, lines]) => {
      const [p, day] = key.split('|');
      try {
        const found = new Map((await read(p, day)).map((r) => [String(r.id), r]));
        // A late-night match can sit under the next day instead: look there for any that are missing.
        const missing = lines.find((m) => !found.has(m.id));
        if (day && missing && utcDay(missing.at) !== day) {
          for (const r of await read(p, utcDay(missing.at))) found.set(String(r.id), r);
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

  // Once a minute. After three rounds with no answer at all, every five minutes.
  const loop = () => tick().catch(() => {}).finally(() => setTimeout(loop, fails >= 3 ? 5 * MIN : MIN));
  loop();
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick().catch(() => {}); });

  return {
    // A newer data/scores.js arrived: show it, then bring its live lines up to date straight away.
    adopt(next) {
      scores = next;
      draw(scores);
      tick().catch(() => {});
    },
  };
}
