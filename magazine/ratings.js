// Player ratings out of ten, and the teams picked from them. Shared by the tools (Node) and the page
// (live.js in the browser). Everything is worked out from the figures ESPN publishes for a match, with
// one fixed formula per sport, so the same match always gets the same marks. They are this page's own
// marks, not an official rating, and the page says so wherever they are shown.
//
// What the formula can see: football goals, assists, shots, saves, goals conceded, cards and fouls;
// cricket runs, balls, wickets, overs, runs conceded, maidens, catches and stumpings. What it cannot
// see: passing, tackling, positioning, pressure. A midfielder who ran a game without a shot gets a 6.

const str = (v) => (v == null ? '' : String(v));
const num = (v) => (Number.isFinite(+v) ? +v : 0);
// Marks run from 3 to 10. Above 8.5 every further point counts half, so that a 10 stays rare: a hat-trick
// or a four-wicket spell lands in the nines.
const clamp = (v) => Math.max(3, Math.min(10, v > 8.5 ? 8.5 + (v - 8.5) / 2 : v));
const r1 = (v) => Math.round(v * 10) / 10;
const plural = (n, one, many) => `${n} ${n === 1 ? one : many || one + 's'}`;
const isTrue = (v) => v === true || v === 'true';

// ---------------------------------------------------------------------------------------------
// Football

// ESPN's position codes (G, CD-L, LB, DM, AM-R, CF…) as the four lines of a team.
export function lineOf(code) {
  const a = str(code).toUpperCase();
  if (!a || a === 'SUB') return '';
  if (a === 'G' || a === 'GK') return 'GK';
  if (/^(DM|CM|AM|LM|RM|M)/.test(a)) return 'MID';
  if (/^(CD|CB|LB|RB|LWB|RWB|WB|SW|D)/.test(a)) return 'DEF';
  if (/^(CF|LF|RF|ST|LW|RW|F|S)/.test(a)) return 'FWD';
  return '';
}

// The marks for one player's match. `s` holds ESPN's figures by their short names, `line` is GK, DEF,
// MID or FWD, `mins` the minutes played, `won` 1, 0 or -1.
export function footballMark(s, line, mins, won) {
  const g = num(s.G), a = num(s.A), sog = num(s.SOG), shot = num(s.SHOT), ga = num(s.GA);
  let v = 6;
  v += 1.2 * g + 0.8 * a;
  v += Math.min(0.8, 0.2 * Math.max(0, sog - g));
  v += Math.min(0.2, 0.05 * Math.max(0, shot - sog));
  v += Math.min(0.3, 0.05 * num(s.FA)) - Math.min(0.3, 0.05 * num(s.FC));
  v -= 0.3 * num(s.YC) + 1.5 * num(s.RC) + num(s.OG);
  // A clean sheet is the defence's and the goalkeeper's; goals against count against them, the first one lightly.
  // A player sent off is not credited with one: ESPN gives no minute for the card, so the time on the pitch is unknown.
  const shutout = ga === 0 && mins >= 60 && !num(s.RC);
  if (line === 'GK') v += Math.min(2.1, 0.3 * num(s.SV)) + (shutout ? 0.8 : -0.3 * ga);
  else if (line === 'DEF') v += shutout ? 0.8 : ga ? -0.1 - 0.2 * (ga - 1) : 0;
  else if (line === 'MID') v += shutout ? 0.3 : -0.05 * ga;
  if (mins >= 30) v += won > 0 ? 0.3 : won < 0 ? -0.2 : 0;
  return r1(clamp(v));
}

// Why the player got that mark, in a few words.
function footballWhy(s, line, mins) {
  const out = [];
  const g = num(s.G), a = num(s.A), sog = num(s.SOG);
  if (g) out.push(plural(g, 'goal'));
  if (a) out.push(plural(a, 'assist'));
  if (num(s.SV)) out.push(plural(num(s.SV), 'save'));
  if ((line === 'GK' || line === 'DEF') && num(s.GA) === 0 && mins >= 60 && !num(s.RC)) out.push('clean sheet');
  if (!g && sog >= 2) out.push(`${sog} shots on target`);
  if (num(s.OG)) out.push('own goal');
  if (num(s.RC)) out.push('sent off');
  else if (num(s.YC)) out.push('booked');
  return out.slice(0, 3).join(', ');
}

const minute = (k) => Math.max(1, Math.min(90, Math.round(num(k.clock?.value) / 60) || parseInt(k.clock?.displayValue, 10) || 90));

// One match summary from ESPN as a rated game, or null if it has no line-ups yet.
export function rateFootball(sum) {
  const comp = sum?.header?.competitions?.[0];
  const rosters = sum?.rosters || [];
  if (!comp || rosters.length < 2 || !rosters.every((r) => (r.roster || []).length)) return null;
  const sides = comp.competitors || [];
  const state = comp.status?.type?.state || 'pre';
  // Who came on for whom, and when.
  const on = new Map(), off = new Map();
  for (const k of sum.keyEvents || []) {
    if (k.type?.text !== 'Substitution') continue;
    const [inn, out] = (k.participants || []).map((p) => p.athlete?.displayName);
    if (inn) on.set(inn, { at: minute(k), forWhom: out });
    if (out) off.set(out, minute(k));
  }
  const team = (homeAway) => {
    const r = rosters.find((x) => x.homeAway === homeAway) || {};
    const c = sides.find((x) => x.homeAway === homeAway) || {};
    const other = sides.find((x) => x.homeAway !== homeAway) || {};
    const won = state !== 'post' ? 0 : isTrue(c.winner) ? 1 : isTrue(other.winner) ? -1 : 0;
    const lines = new Map((r.roster || []).map((p) => [p.athlete?.displayName, lineOf(p.position?.abbreviation)]));
    const pl = [];
    for (const p of r.roster || []) {
      const name = p.athlete?.displayName;
      const s = Object.fromEntries((p.stats || []).map((x) => [x.abbreviation, x.value]));
      const came = on.get(name);
      if (!name || (!p.starter && !came && !num(s.APP))) continue;
      const mins = p.starter ? (off.get(name) || 90) : came ? Math.max(1, 90 - came.at) : 10;
      const line = lines.get(name) || lines.get(came?.forWhom) || 'MID';
      // A few minutes off the bench with nothing to show for them is not marked.
      const blank = !p.starter && mins < 10 && !num(s.G) && !num(s.A) && !num(s.RC) && !num(s.OG);
      pl.push({ n: name, g: line, r: blank ? null : footballMark(s, line, mins, won), l: footballWhy(s, line, mins), m: mins, x: num(s.G) + num(s.A), ...(p.starter ? {} : { sub: 1 }) });
    }
    return { n: c.team?.shortDisplayName || c.team?.displayName || r.team?.displayName || '', ab: c.team?.abbreviation || '', s: str(c.score), w: isTrue(c.winner), pl };
  };
  return {
    id: str(comp.id || sum.header.id), sport: 'Football', comp: str(comp.altGameNote || sum.header.league?.name).replace(/^English /, ''),
    at: comp.date, state, st: str(comp.status?.type?.shortDetail || comp.status?.type?.detail), a: team('home'), b: team('away'),
  };
}

// ---------------------------------------------------------------------------------------------
// Cricket

// Runs that are worth one mark, the strike rate that is par, and what a wicket and a tight spell are
// worth, for each length of match.
const FORM = {
  T20: { run: 25, sr: 130, srBalls: 15, wkt: 0.8, eco: 8.5, ecoW: 0.2, ecoOv: 4, maiden: 0.15 },
  OD: { run: 35, sr: 90, srBalls: 30, wkt: 0.7, eco: 5.8, ecoW: 0.3, ecoOv: 10, maiden: 0.15 },
  FC: { run: 45, sr: 0, srBalls: 1, wkt: 0.55, eco: 3.5, ecoW: 0.15, ecoOv: 15, maiden: 0.03 },
};
export function formOf(comp) {
  const c = comp?.class || {};
  const t = `${str(c.eventType)} ${str(c.generalClassCard)} ${str(c.name)}`.toLowerCase();
  if (/t20|twenty|hundred|t10/.test(t)) return 'T20';
  if (/test|first|fc\b|multi/.test(t)) return 'FC';
  return 'OD';
}

// Overs as ESPN writes them (3.4 is three overs and four balls) in whole overs and a fraction.
const overs = (v) => { const o = num(v); const whole = Math.floor(o); return whole + Math.round((o - whole) * 10) / 6; };

// What one innings with the bat, and one with the ball, are worth.
export function batPoints(b, k) {
  if (!b) return 0;
  const sr = b.balls ? (b.runs / b.balls) * 100 : 0;
  return b.runs / k.run + (k.sr && b.balls ? ((sr - k.sr) / 100) * Math.min(1, b.balls / k.srBalls) : 0) - (b.runs === 0 && b.out ? 0.5 : 0);
}
export function bowlPoints(b, k) {
  if (!b || !b.overs) return 0;
  return b.wkts * k.wkt + (k.eco - b.runs / b.overs) * k.ecoW * Math.min(1, b.overs / k.ecoOv) + b.maidens * k.maiden;
}

// One player's innings figures out of ESPN's stat lists.
function innings(p) {
  const bat = [], bowl = [];
  let catches = 0, stumpings = 0, order = 99;
  for (const ls of p.linescores || []) {
    for (const cat of ls.statistics?.categories || []) {
      const s = Object.fromEntries((cat.stats || []).map((x) => [x.name, x.value]));
      if ('ballsFaced' in s || 'batted' in s) {
        if (num(s.batted)) {
          bat.push({ runs: num(s.runs), balls: num(s.ballsFaced), out: !num(s.notouts), fours: num(s.fours), sixes: num(s.sixes) });
          if (num(s.battingPosition)) order = Math.min(order, num(s.battingPosition));
        }
      } else {
        if (num(s.balls) > 0) bowl.push({ overs: overs(s.overs) || num(s.balls) / 6, shown: str(s.overs), runs: num(s.conceded), wkts: num(s.wickets), maidens: num(s.maidens) });
        catches += num(s.caught);
        stumpings += num(s.stumped);
      }
    }
  }
  return { bat, bowl, catches, stumpings, order };
}

// One cricket summary from ESPN as a rated game, or null if it has no scorecard yet.
export function rateCricket(sum) {
  const comp = sum?.header?.competitions?.[0];
  const rosters = sum?.rosters || [];
  if (!comp || rosters.length < 2) return null;
  const form = formOf(comp), k = FORM[form];
  const state = comp.status?.type?.state || 'pre';
  const sides = comp.competitors || [];
  const team = (r) => {
    const c = sides.find((x) => str(x.team?.id) === str(r.team?.id)) || sides.find((x) => x.team?.displayName === r.team?.displayName) || {};
    const other = sides.find((x) => x !== c) || {};
    const won = state !== 'post' ? 0 : isTrue(c.winner) ? 1 : isTrue(other.winner) ? -1 : 0;
    const pl = [];
    for (const p of r.roster || []) {
      const name = p.athlete?.displayName;
      if (!name) continue;
      const i = innings(p);
      const bat = i.bat.reduce((t, b) => t + batPoints(b, k), 0);
      const bowl = i.bowl.reduce((t, b) => t + bowlPoints(b, k), 0);
      const field = 0.2 * i.catches + 0.3 * i.stumpings;
      const did = i.bat.length || i.bowl.length || i.catches || i.stumpings;
      const why = [];
      if (i.bat.length) why.push(i.bat.map((b) => `${b.runs}${b.out ? '' : '*'}`).join(' and ') + (form !== 'FC' && i.bat.length === 1 ? ` off ${i.bat[0].balls}` : ''));
      if (i.bowl.length) why.push(i.bowl.map((b) => `${b.wkts} for ${b.runs}`).join(' and '));
      if (i.catches) why.push(plural(i.catches, 'catch', 'catches'));
      if (i.stumpings) why.push(plural(i.stumpings, 'stumping'));
      const role = str(p.position?.abbreviation).toUpperCase();
      pl.push({
        n: name, g: role === 'WK' || i.stumpings ? 'WK' : '', r: did ? r1(clamp(6 + bat + bowl + field + (won > 0 ? 0.3 : won < 0 ? -0.2 : 0))) : null, l: why.slice(0, 3).join(', '),
        // What the series team is picked from: points with bat and ball, and the raw figures.
        pt: [r1(bat), r1(bowl), r1(field)], o: i.order,
        f: [i.bat.reduce((t, b) => t + b.runs, 0), i.bat.length, i.bowl.reduce((t, b) => t + b.wkts, 0), i.bowl.length, i.catches + i.stumpings],
      });
    }
    pl.sort((x, y) => x.o - y.o);
    return { n: c.team?.shortDisplayName || c.team?.displayName || r.team?.displayName || '', ab: c.team?.abbreviation || '', s: str(c.score), w: isTrue(c.winner), pl };
  };
  const [a, b] = rosters.slice(0, 2).map(team);
  if (!a.pl.some((p) => p.r != null) && !b.pl.some((p) => p.r != null)) return null;
  return {
    id: str(comp.id || sum.header.id), sport: 'Cricket', comp: str(sum.header.league?.name || sum.header.leagueName), form,
    at: comp.date, state, st: str(comp.status?.summary || comp.status?.type?.detail || ''), note: str(comp.description || ''), a, b,
  };
}

// ---------------------------------------------------------------------------------------------
// What both sports share

// The highest mark of a game: {n, r, l, team}.
export function starOf(game) {
  let best = null;
  for (const side of [game.a, game.b]) {
    for (const p of side.pl) {
      if (p.r == null) continue;
      if (!best || p.r > best.r || (p.r === best.r && ((p.x || 0) > (best.x || 0) || (side.w && !best.w)))) best = { n: p.n, r: p.r, l: p.l, team: side.n, x: p.x || 0, w: side.w };
    }
  }
  return best && { n: best.n, r: best.r, l: best.l, team: best.team };
}

// A game as the page stores it: the fields only the picking needs are dropped.
export function lean(game) {
  const side = (s) => ({ ...s, pl: s.pl.map(({ x, pt, o, f, m, ...p }) => p) });
  return { ...game, a: side(game.a), b: side(game.b), star: starOf(game) };
}

// ---------------------------------------------------------------------------------------------
// Team of the week (football): each player's best match of the week, and the best eleven of those in
// a 4-3-3. Only players who were on the pitch for an hour.

export function teamOfWeek(games, shape = { GK: 1, DEF: 4, MID: 3, FWD: 3 }) {
  const best = new Map();
  for (const g of games) {
    for (const [side, other] of [[g.a, g.b], [g.b, g.a]]) {
      for (const p of side.pl) {
        if (p.r == null || p.m < 60 || !shape[p.g]) continue;
        const key = `${p.n}|${side.n}`;
        const was = best.get(key);
        if (!was || p.r > was.r || (p.r === was.r && p.x > was.x)) best.set(key, { n: p.n, g: p.g, r: p.r, x: p.x, l: p.l, club: side.n, ab: side.ab, v: other.n, at: g.at });
      }
    }
  }
  const order = (x, y) => y.r - x.r || y.x - x.x || x.n.localeCompare(y.n);
  const rows = {};
  for (const line of Object.keys(shape)) rows[line] = [...best.values()].filter((p) => p.g === line).sort(order).slice(0, shape[line]);
  if (Object.keys(shape).some((line) => rows[line].length < shape[line])) return null;
  const clean = (p) => ({ n: p.n, club: p.club, ab: p.ab, r: p.r, l: p.l ? `${p.l} v ${p.v}` : `v ${p.v}` });
  return { shape: `${shape.DEF}-${shape.MID}-${shape.FWD}`, rows: [rows.FWD, rows.MID, rows.DEF, rows.GK].map((r) => r.map(clean)) };
}

// Team of the series (cricket): every player's points across the series. A wicketkeeper, the five
// best with the bat, the four best with the ball, and the best of the rest.
export function teamOfSeries(games) {
  const all = new Map();
  for (const g of games) {
    for (const side of [g.a, g.b]) {
      for (const p of side.pl) {
        if (p.r == null) continue;
        const key = `${p.n}|${side.n}`;
        const t = all.get(key) || all.set(key, { n: p.n, team: side.n, ab: side.ab, wk: false, games: 0, bat: 0, bowl: 0, field: 0, marks: 0, runs: 0, inns: 0, wkts: 0, spells: 0, held: 0, order: 0, orders: 0 }).get(key);
        t.games++; t.marks += p.r; t.bat += p.pt[0]; t.bowl += p.pt[1]; t.field += p.pt[2];
        t.runs += p.f[0]; t.inns += p.f[1]; t.wkts += p.f[2]; t.spells += p.f[3]; t.held += p.f[4];
        if (p.g === 'WK') t.wk = true;
        if (p.o < 99) { t.order += p.o; t.orders++; }
      }
    }
  }
  const pool = [...all.values()];
  if (pool.length < 11) return null;
  const total = (p) => p.bat + p.bowl + p.field;
  const picked = [];
  const take = (list, n, role) => { for (const p of list.filter((x) => !picked.includes(x)).slice(0, n)) { p.role = role; picked.push(p); } };
  take(pool.filter((p) => p.wk).sort((x, y) => total(y) - total(x)), 1, 'Wicketkeeper');
  take(pool.slice().sort((x, y) => y.bat - x.bat), 5, 'Batter');
  take(pool.slice().sort((x, y) => y.bowl - x.bowl), 4, 'Bowler');
  take(pool.slice().sort((x, y) => total(y) - total(x)), 11 - picked.length, 'All-rounder');
  if (picked.length < 11) return null;
  // A batter who also took wickets, or a bowler who also made runs, is an all-rounder.
  for (const p of picked) if (p.role !== 'Wicketkeeper' && p.bat >= 1.5 && p.bowl >= 1.5) p.role = 'All-rounder';
  const at = (p) => (p.orders ? p.order / p.orders : 12) + (p.role === 'Bowler' ? 20 : 0);
  return picked.sort((x, y) => at(x) - at(y)).map((p) => {
    const why = [];
    if (p.inns && (p.runs >= 20 || !p.wkts)) why.push(plural(p.runs, 'run'));
    if (p.wkts) why.push(plural(p.wkts, 'wicket'));
    if (p.held && why.length < 2) why.push(plural(p.held, 'catch', 'catches'));
    return { n: p.n, team: p.team, ab: p.ab, role: p.role, r: r1(p.marks / p.games), l: `${why.join(', ')} in ${plural(p.games, 'match', 'matches')}` };
  });
}
