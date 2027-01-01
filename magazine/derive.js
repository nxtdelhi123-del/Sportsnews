// Shared by the score tool (Node) and the page (live.js in the browser): how a match record
// from lib/ becomes one line on the live desk, and which lines go in which column.

const H = 3600e3;
export const LABEL = { cricket: 'Cricket', soccer: 'Football', basketball: 'Basketball', hockey: 'Hockey', tennis: 'Tennis', mma: 'UFC', racing: 'F1' };
const ORDER = ['Cricket', 'Football', 'Basketball', 'Tennis', 'Hockey', 'UFC', 'F1'];
const at = (m) => +new Date(m.at);

const side = (t) => ({ n: t.name, s: t.score == null ? '' : String(t.score), w: !!t.winner });

// One match as the page stores it. `p` says where the page can ask ESPN for a fresh score
// ('' when the match came from a source a browser cannot read). `pr` orders the live column.
export function slim(m) {
  const pre = m.status.state === 'pre';
  // Basketball is listed away team first, as the NBA does.
  const [a, b] = (m.sport === 'basketball' ? [m.away, m.home] : [m.home, m.away]).map(side);
  if (pre) { a.s = ''; b.s = ''; }
  return {
    id: String(m.id), sport: LABEL[m.sport] || m.sport, league: m.league.name, at: m.date, state: m.status.state,
    status: pre ? '' : (m.status.short || m.status.detail || ''), a, b,
    p: m.source === 'espn' ? (m.sport === 'cricket' ? 'cricket' : m.league.path) : '',
    pr: m.league.priority || 0,
    // How much the match matters, from the newsroom's own ranking (lib/importance.js): 2, 1 or 0.
    t: m.tier === 'vimp' ? 2 : m.tier === 'imp' ? 1 : 0,
    // Only a match played over several days has this: when play began on its last day.
    ...(m.ended ? { end: m.ended } : {}),
    // Cricket only: ESPN's number for the series, which the page needs to ask for the scorecard.
    ...(m.sport === 'cricket' && m.source === 'espn' && /^cricket-espn\/\d+$/.test(m.league.path || '') ? { sid: m.league.path.split('/')[1] } : {}),
  };
}

// Bring a stored line up to date from a fresh record of the same match. True if anything changed.
export function refresh(line, m, now = Date.now()) {
  const n = slim(m);
  if (n.sid && !line.sid) line.sid = n.sid;
  const was = JSON.stringify([line.state, line.status, line.a, line.b, line.at, line.end]);
  // A match in its second day or later that finishes while the page is open: it ended just now.
  const end = n.end || line.end || (line.state === 'in' && n.state === 'post' && now - at(line) > 24 * H ? new Date(now).toISOString() : '');
  Object.assign(line, { state: n.state, status: n.status, a: n.a, b: n.b, at: n.at });
  if (end) line.end = end;
  return was !== JSON.stringify([line.state, line.status, line.a, line.b, line.at, line.end]);
}

// How long a finished match stays under Results, counted from its start. A match played over several
// days (a Test) is filed under its first day, so it is counted from `end`, the start of its last day.
export const KEEP_RESULT = 40 * H;
const since = (m) => +new Date(m.end || m.at);

const isLive = (m) => m.state === 'in';
const isResult = (m, now) => m.state === 'post' && now - since(m) < KEEP_RESULT;
const isNext = (m, now) => m.state === 'pre' && at(m) - now < 44 * H && at(m) > now - 2 * H;
export const onDesk = (m, now = Date.now()) => isLive(m) || isResult(m, now) || isNext(m, now);

// The days the score tool must ask ESPN for on top of what lib/ asks on its own, so that every match
// still inside KEEP_RESULT is found. ESPN names a day YYYYMMDD. lib/ asks for yesterday, today and
// tomorrow by UTC date, but ESPN files a dated competition (football, the NBA) under its day in US
// Eastern time, so last night's matches can sit one day further back. Cricket's feed gives one UTC
// day at a time, and lib/ asks only for the current one.
const utcDay = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
export function daysBehind(now = Date.now()) {
  const back = (n) => utcDay(now - n * 24 * H);
  return { dated: [back(2)], cricket: [back(0), back(1), back(2)] };
}

// The finished matches of those days join what the feeds returned. ESPN's records are the rich ones,
// so they go first, as in lib/feeds.js: a match that another source lists only as a fixture, and never
// updates, must not hide ESPN's result. `mergeSources` is lib/feeds.js's own.
export function withEarlier(fresh, earlier, mergeSources) {
  const key = (m) => `${m.league?.path}:${m.id}`;
  const espn = fresh.filter((m) => m.source === 'espn');
  const have = new Map(espn.map((m) => [key(m), m]));
  const added = [];
  for (const m of earlier) {
    const mine = have.get(key(m));
    // The feeds' own record of the match stays, and learns when the match ended (see multiDayEnds).
    if (mine && m.ended && !mine.ended) mine.ended = m.ended;
    if (mine || m.kind !== 'versus' || m.status?.state !== 'post') continue;
    have.set(key(m), m);
    added.push(m);
  }
  return mergeSources([...espn, ...added], fresh.filter((m) => m.source !== 'espn'));
}

// ESPN's cricket feed files a match played over several days under its first day, with
// `fullStatus.dayNumber` for the day of play it has reached. Once the match is over, that is the day
// it ended on. Returns, for each finished one, its id and when play began on that last day.
export function multiDayEnds(feed) {
  const ends = new Map();
  for (const sport of feed?.sports || []) {
    for (const league of sport.leagues || []) {
      for (const ev of league.events || []) {
        const state = ['pre', 'in', 'post'].includes(ev.status) ? ev.status : ev.fullStatus?.type?.state;
        const day = ev.fullStatus?.dayNumber;
        const start = Date.parse(ev.date);
        if (state === 'post' && day >= 2 && Number.isFinite(start)) ends.set(String(ev.id), new Date(start + (day - 1) * 24 * H).toISOString());
      }
    }
  }
  return ends;
}

// At most `per` matches for one sport and `total` in the column, so one busy sport cannot fill it.
function capped(list, per, total) {
  const seen = {};
  const kept = list.filter((m) => (seen[m.sport] = (seen[m.sport] || 0) + 1) <= per);
  const rank = (m) => (ORDER.indexOf(m.sport) + 1 || ORDER.length + 1);
  return kept.map((m, i) => [m, i]).sort((x, y) => rank(x[0]) - rank(y[0]) || x[1] - y[1]).slice(0, total).map((x) => x[0]);
}

export function columns(pool, now = Date.now()) {
  return {
    live: capped(pool.filter(isLive).sort((x, y) => (y.pr || 0) - (x.pr || 0)), 4, 9),
    // The ones that matter most first, then the newest: a Test or an India match is not pushed out of
    // its sport's three places by lesser matches that happened to start later.
    results: capped(pool.filter((m) => isResult(m, now)).sort((x, y) => (y.t || 0) - (x.t || 0) || since(y) - since(x)), 3, 9),
    next: capped(pool.filter((m) => isNext(m, now)).sort((x, y) => at(x) - at(y)), 3, 9),
  };
}
