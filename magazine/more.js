// Shared by the tools (Node) and the page (live.js in the browser): the sports and the news that the
// newsroom's own feed code (lib/) does not hand the magazine in the shape it needs. Tennis, Formula 1
// and the news wire. Every function here takes what ESPN answered and returns lines for the live desk
// or items for the wire. Who asks ESPN, and how often, is the caller's business.

const H = 3600e3;
const str = (v) => (v == null ? '' : String(v));

// Two hosts serve the same API. The first is the one ESPN's own web pages use, and the one that
// answers a browser.
export const ESPN = ['https://site.web.api.espn.com/apis', 'https://site.api.espn.com/apis'];

// ---------------------------------------------------------------------------------------------
// Tennis. ESPN lists every match of every tournament that is on: hundreds of lines in a Grand Slam
// week. The desk takes the ones a reader of this page would look for.

export const TENNIS = [
  { p: 'tennis/atp', tour: 'ATP' },
  { p: 'tennis/wta', tour: 'WTA' },
];

// The players whose matches are shown from the first round on (the rest join from the quarter-finals).
const STARS = /djokovic|alcaraz|sinner|zverev|medvedev|fritz|swiatek|sabalenka|gauff|rybakina|osaka|andreeva|paolini|pegula/i;
const INDIA = /\bIndia\b/;

// How far into a tournament a round is: 5 final, 4 semi-final, 3 quarter-final, 2 last 16, 1 earlier, 0 qualifying.
export function roundRank(name) {
  const r = str(name).toLowerCase();
  if (/qualif/.test(r)) return 0;
  if (/semi/.test(r)) return 4;
  if (/quarter/.test(r)) return 3;
  if (/final/.test(r)) return 5;
  if (/round of 16|4th round|round 4|fourth round/.test(r)) return 2;
  return 1;
}

const sets = (c) => (c.linescores || []).map((l) => str(l.value == null ? '' : Math.round(l.value))).filter(Boolean).join(' ');
const player = (c) => {
  const a = c.athlete || c.roster || {};
  // A doubles pair is a roster of two, each with a flag of their own.
  const flags = [a.flag?.alt].concat((a.athletes || []).map((x) => x.flag?.alt)).filter(Boolean).join(' ');
  return { n: a.displayName || a.shortDisplayName || a.fullName || 'To be decided', home: flags };
};

// One tour's scoreboard as desk lines. `tour` is one of TENNIS.
export function tennisLines(board, tour) {
  const out = [];
  for (const ev of board?.events || []) {
    const event = str(ev.name).replace(/\s+presented by .*$/i, '').trim();
    for (const g of ev.groupings || []) {
      const what = str(g.grouping?.displayName);
      const doubles = /doubles/i.test(what);
      for (const c of g.competitions || []) {
        const sides = (c.competitors || []).slice().sort((x, y) => (x.order || 0) - (y.order || 0));
        if (sides.length !== 2) continue;
        const [a, b] = sides.map(player);
        if (/^(tbd|to be decided)$/i.test(a.n) || /^(tbd|to be decided)$/i.test(b.n)) continue;
        const rank = roundRank(c.round?.displayName);
        const india = INDIA.test(a.home) || INDIA.test(b.home);
        const star = STARS.test(a.n) || STARS.test(b.n);
        // Singles from the quarter-finals, the stars from the first round, a Grand Slam from the last 16,
        // and an Indian player in any draw.
        const keep = india || (!doubles && rank > 0 && (rank >= 3 || star || (ev.major && rank >= 2)));
        if (!keep) continue;
        const state = c.status?.type?.state || 'pre';
        const detail = str(c.status?.type?.shortDetail || c.status?.type?.detail);
        out.push({
          id: 't' + c.id, sport: 'Tennis', league: `${event}, ${str(c.round?.displayName).toLowerCase() || what.toLowerCase()}${doubles ? ', doubles' : ''}`,
          at: c.date || c.startDate || ev.date, state,
          status: state === 'pre' ? '' : state === 'post' ? 'Final' : detail || 'Live',
          a: { n: a.n, s: state === 'pre' ? '' : sets(sides[0]), w: !!sides[0].winner },
          b: { n: b.n, s: state === 'pre' ? '' : sets(sides[1]), w: !!sides[1].winner },
          p: tour.p,
          pr: 7000 + rank * 10 + (india ? 100 : 0) + (ev.major ? 50 : 0),
          t: india || (ev.major && rank >= 3) ? 2 : rank >= 4 || star || ev.major ? 1 : 0,
        });
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Formula 1. A Grand Prix weekend is a set of sessions. Each is one line: what it is, when, and once
// it has run, the first three.

export const F1 = { p: 'racing/f1' };
const SESSION = { FP1: 'First practice', FP2: 'Second practice', FP3: 'Third practice', Qual: 'Qualifying', SS: 'Sprint qualifying', SR: 'Sprint', Race: 'Race' };
const SESSION_T = { Race: 2, Qual: 1, SR: 1 };

// The days to ask the F1 scoreboard for, as ESPN writes a range: three days back to three ahead.
export function f1Range(now = Date.now()) {
  const d = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
  return `${d(now - 3 * 24 * H)}-${d(now + 3 * 24 * H)}`;
}

export function f1Lines(board) {
  const out = [];
  for (const ev of board?.events || []) {
    for (const c of ev.competitions || []) {
      const ab = str(c.type?.abbreviation);
      const state = c.status?.type?.state || 'pre';
      const first = (c.competitors || []).slice().sort((x, y) => (x.order || 99) - (y.order || 99)).slice(0, 3)
        .map((k, i) => `${i + 1} ${k.athlete?.displayName || k.athlete?.shortName || ''}`.trim()).filter((s) => s.length > 2);
      const lap = state === 'in' && c.status?.period ? `Lap ${c.status.period}. ` : '';
      out.push({
        fixture: 1, id: 'f1-' + c.id, sport: 'F1', league: str(ev.name), title: SESSION[ab] || ab || 'Session',
        detail: state === 'pre' ? str(ev.circuit?.fullName) : lap + first.join(', '),
        at: c.date || ev.date, state, status: state === 'in' ? 'Live' : '', done: state === 'post',
        p: F1.p, pr: 8000 + (SESSION_T[ab] || 0) * 10, t: SESSION_T[ab] || 0,
      });
    }
  }
  return out;
}

// The next Grand Prix, for the days when no session is near: {title, at, detail}.
export function f1Next(board, now = Date.now()) {
  const ahead = (board?.events || []).map((ev) => {
    const race = (ev.competitions || []).find((c) => c.type?.abbreviation === 'Race');
    return { sport: 'F1', title: str(ev.name), at: ev.date, race: race?.date || ev.endDate || ev.date, detail: str(ev.circuit?.fullName) };
  }).filter((e) => +new Date(e.race) > now).sort((x, y) => new Date(x.at) - new Date(y.at));
  return ahead[0] || null;
}

// ---------------------------------------------------------------------------------------------
// The news wire: ESPN's newest headlines for the sports the page covers. These are ESPN's stories,
// not ours, so each carries its source and opens on ESPN.

export const WIRE = [
  { s: 'Cricket', by: 'ESPNcricinfo', url: 'https://now.core.api.espn.com/v1/sports/news?limit=14&sport=cricket' },
  { s: 'Football', by: 'ESPN', path: '/site/v2/sports/soccer/eng.1/news?limit=10' },
  { s: 'Football', by: 'ESPN', path: '/site/v2/sports/soccer/uefa.champions/news?limit=5' },
  { s: 'F1', by: 'ESPN', path: '/site/v2/sports/racing/f1/news?limit=10' },
  { s: 'Tennis', by: 'ESPN', path: '/site/v2/sports/tennis/atp/news?limit=10' },
  { s: 'Basketball', by: 'ESPN', path: '/site/v2/sports/basketball/nba/news?limit=12' },
];
export const wireUrl = (w, host = ESPN[0]) => w.url || host + w.path;

// One feed's answer as wire items. News first: a feature or a preview is kept only if the feed has
// fewer than three pieces of news.
export function wireItems(json, w) {
  const all = (json?.articles || json?.headlines || [])
    // Betting and fantasy pieces are left out: the wire is for news.
    .filter((a) => a && a.headline && !a.premium && a.links?.web?.href && (a.published || a.lastModified) && !/\b(bets?|betting|odds|fantasy|parlay|wager)\b/i.test(a.headline))
    .map((a) => ({ id: str(a.id), t: str(a.headline).replace(/\s+/g, ' ').trim(), at: a.published || a.lastModified, u: a.links.web.href, s: w.s, by: w.by, k: str(a.type) }));
  const news = all.filter((a) => a.k === 'HeadlineNews');
  const rest = all.filter((a) => a.k === 'Story');
  return (news.length >= 3 ? news : news.concat(rest).slice(0, 3)).map(({ k, ...a }) => a);
}

// Every feed's items as one list, newest first: no headline twice, nothing older than `maxAge`, and no
// more than `per` from one sport, so a busy sport cannot fill the wire.
export function wireMerge(lists, { per = 6, total = 24, maxAge = 36 * H, now = Date.now() } = {}) {
  const seen = new Set();
  const count = {};
  return lists.flat()
    .filter((a) => a && now - +new Date(a.at) < maxAge && +new Date(a.at) <= now + 5 * 60e3)
    .sort((x, y) => new Date(y.at) - new Date(x.at))
    .filter((a) => {
      const key = a.t.toLowerCase();
      if (seen.has(a.id) || seen.has(key)) return false;
      seen.add(a.id); seen.add(key);
      return (count[a.s] = (count[a.s] || 0) + 1) <= per;
    })
    .slice(0, total);
}
