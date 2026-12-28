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

const isLive = (m) => m.state === 'in';
const isResult = (m, now) => m.state === 'post' && now - at(m) < 40 * H;
const isNext = (m, now) => m.state === 'pre' && at(m) - now < 44 * H && at(m) > now - 2 * H;
export const onDesk = (m, now = Date.now()) => isLive(m) || isResult(m, now) || isNext(m, now);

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
