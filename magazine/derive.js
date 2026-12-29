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
  };
}

// Bring a stored line up to date from a fresh record of the same match. True if anything changed.
export function refresh(line, m) {
  const n = slim(m);
  const was = JSON.stringify([line.state, line.status, line.a, line.b, line.at]);
  Object.assign(line, { state: n.state, status: n.status, a: n.a, b: n.b, at: n.at });
  return was !== JSON.stringify([line.state, line.status, line.a, line.b, line.at]);
}

// How long a finished match stays under Results, counted from its start.
export const KEEP_RESULT = 40 * H;

const isLive = (m) => m.state === 'in';
const isResult = (m, now) => m.state === 'post' && now - at(m) < KEEP_RESULT;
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
  const have = new Set(espn.map(key));
  const added = [];
  for (const m of earlier) {
    if (m.kind !== 'versus' || m.status?.state !== 'post' || have.has(key(m))) continue;
    have.add(key(m));
    added.push(m);
  }
  return mergeSources([...espn, ...added], fresh.filter((m) => m.source !== 'espn'));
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
    results: capped(pool.filter((m) => isResult(m, now)).sort((x, y) => at(y) - at(x)), 3, 9),
    next: capped(pool.filter((m) => isNext(m, now)).sort((x, y) => at(x) - at(y)), 3, 9),
  };
}
