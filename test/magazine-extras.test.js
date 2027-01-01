// The magazine's extras: tennis, Formula 1 and the news wire (magazine/more.js), and the player
// ratings with the teams picked from them (magazine/ratings.js). Every test feeds the functions the
// shapes ESPN answers with, cut down to the fields they read.
import test from 'node:test';
import assert from 'node:assert/strict';
import { f1Lines, f1Next, roundRank, tennisLines, wireItems, wireMerge } from '../magazine/more.js';
import { footballMark, lean, rateCricket, rateFootball, teamOfSeries, teamOfWeek } from '../magazine/ratings.js';
import { slim } from '../magazine/derive.js';

const stats = (o, key) => Object.entries(o).map(([k, value]) => ({ [key]: k, value }));

// ---------------------------------------------------------------------------------------------
// Football

const fbPlayer = (name, pos, starter = true, s = {}) => ({ athlete: { displayName: name }, position: { abbreviation: pos }, starter, stats: stats({ APP: 1, ...s }, 'abbreviation') });
const eleven = (tag, extra = {}) => [
  fbPlayer(`${tag} Keeper`, 'G', true, extra.keeper),
  ...['LB', 'CD-L', 'CD-R', 'RB'].map((p, i) => fbPlayer(`${tag} Back ${i + 1}`, p, true, extra.back)),
  ...['DM', 'CM', 'AM'].map((p, i) => fbPlayer(`${tag} Mid ${i + 1}`, p, true, extra.mid)),
  fbPlayer(`${tag} Striker`, 'F', true, extra.striker),
  ...['LF', 'RF'].map((p, i) => fbPlayer(`${tag} Wing ${i + 1}`, p, true, extra.wing)),
];
const fbSummary = ({ id = '1', home, away, score, subs = [] }) => ({
  header: {
    id, league: { name: 'English Premier League' },
    competitions: [{
      id, date: '2026-12-30T20:15Z', status: { type: { state: 'post', shortDetail: 'FT' } },
      competitors: [
        { homeAway: 'home', score: String(score[0]), winner: score[0] > score[1], team: { shortDisplayName: 'Home', abbreviation: 'HOM' } },
        { homeAway: 'away', score: String(score[1]), winner: score[1] > score[0], team: { shortDisplayName: 'Away', abbreviation: 'AWY' } },
      ],
    }],
  },
  rosters: [{ homeAway: 'home', roster: home }, { homeAway: 'away', roster: away }],
  keyEvents: subs.map(([on, off, minute]) => ({ type: { text: 'Substitution' }, clock: { value: minute * 60 }, participants: [{ athlete: { displayName: on } }, { athlete: { displayName: off } }] })),
});

test('a football mark starts at 6 and is the same every time for the same figures', () => {
  assert.equal(footballMark({}, 'FWD', 90, 0), 6);
  assert.equal(footballMark({}, 'MID', 90, 0), 6.3, 'a midfielder shares a little of a clean sheet');
  assert.equal(footballMark({ G: 1, SOG: 1, SHOT: 1 }, 'FWD', 90, 1), 7.5);
  assert.equal(footballMark({ G: 1, SOG: 1, SHOT: 1 }, 'FWD', 90, 1), footballMark({ G: 1, SOG: 1, SHOT: 1 }, 'FWD', 90, 1));
});

test('above 8.5 every further point counts half, so a hat-trick lands in the nines', () => {
  assert.equal(footballMark({ G: 3, SOG: 3, SHOT: 3 }, 'FWD', 90, 1), 9.2);
  assert.ok(footballMark({ G: 6, SOG: 6, SHOT: 6 }, 'FWD', 90, 1) <= 10);
  assert.ok(footballMark({ RC: 1, OG: 2, GA: 5 }, 'DEF', 90, -1) >= 3);
});

test('a defender who was sent off gets no clean sheet', () => {
  // ESPN gives no minute for a red card, and counts no goals against a player who had left the pitch.
  assert.equal(footballMark({ GA: 0, RC: 1 }, 'DEF', 90, 0), 4.5);
  assert.equal(footballMark({ GA: 0 }, 'DEF', 90, 0), 6.8);
});

test('a match summary becomes marks for both teams, with the top mark named', () => {
  const game = rateFootball(fbSummary({
    home: eleven('Home', { striker: { G: 2, SOG: 3, SHOT: 4 }, keeper: { SV: 4 } }),
    away: eleven('Away', { keeper: { GA: 2, SV: 1 }, back: { GA: 2 }, mid: { GA: 2 } }),
    score: [2, 0],
  }));
  assert.equal(game.comp, 'Premier League');
  assert.equal(game.a.n, 'Home');
  assert.equal(game.a.pl.length, 11);
  const page = lean(game);
  assert.equal(page.star.n, 'Home Striker');
  assert.equal(page.star.l, '2 goals');
  assert.ok(!('m' in page.a.pl[0]) && !('x' in page.a.pl[0]), 'the fields only the picking needs are dropped');
  const keeper = game.a.pl.find((p) => p.n === 'Home Keeper');
  assert.equal(keeper.g, 'GK');
  assert.equal(keeper.l, '4 saves, clean sheet');
  assert.ok(game.b.pl.find((p) => p.n === 'Away Back 1').r < 6, 'a defender who let in two and lost is under 6');
});

test('a substitute with a few minutes and nothing to show is not marked; one who scores is', () => {
  const home = eleven('Home').concat(fbPlayer('Late Sub', 'SUB', false), fbPlayer('Super Sub', 'SUB', false, { G: 1, SOG: 1, SHOT: 1 }), fbPlayer('Unused', 'SUB', false, { APP: 0 }));
  const game = rateFootball(fbSummary({ home, away: eleven('Away'), score: [1, 0], subs: [['Late Sub', 'Home Back 1', 85], ['Super Sub', 'Home Striker', 86]] }));
  const late = game.a.pl.find((p) => p.n === 'Late Sub');
  assert.equal(late.r, null);
  assert.equal(late.g, 'DEF', 'a substitute plays in the line of the player replaced');
  assert.equal(late.sub, 1);
  assert.ok(game.a.pl.find((p) => p.n === 'Super Sub').r > 7);
  assert.equal(game.a.pl.find((p) => p.n === 'Unused'), undefined);
});

test('no line-ups, no marks', () => {
  assert.equal(rateFootball({ header: { competitions: [{ id: '1' }] }, rosters: [] }), null);
  assert.equal(rateFootball(null), null);
});

test('the team of the week is the best eleven of the week in a 4-3-3', () => {
  const one = rateFootball(fbSummary({ id: '1', home: eleven('Home', { striker: { G: 3, SOG: 3, SHOT: 3 } }), away: eleven('Away', { keeper: { GA: 3 }, back: { GA: 3 } }), score: [3, 0] }));
  const two = rateFootball(fbSummary({ id: '2', home: eleven('Home', { striker: { G: 1, SOG: 1, SHOT: 1 } }), away: eleven('Away', { mid: { A: 1 } }), score: [1, 1] }));
  const xi = teamOfWeek([one, two]);
  assert.equal(xi.shape, '4-3-3');
  assert.deepEqual(xi.rows.map((r) => r.length), [3, 3, 4, 1]);
  assert.equal(xi.rows[0][0].n, 'Home Striker');
  assert.equal(xi.rows[0][0].l, '3 goals v Away', 'the player’s best match of the week counts, not the latest');
  assert.equal(new Set(xi.rows.flat().map((p) => p.n + p.club)).size, 11);
  assert.equal(teamOfWeek([]), null, 'with too few players for a line there is no team');
});

// ---------------------------------------------------------------------------------------------
// Cricket

const crPlayer = (name, { bat, bowl, caught = 0, stumped = 0, wk = false, at = 1 } = {}) => ({
  athlete: { displayName: name }, position: { abbreviation: wk ? 'WK' : 'AR' },
  linescores: [{
    statistics: {
      categories: [
        { stats: stats(bat ? { batted: 1, runs: bat[0], ballsFaced: bat[1], notouts: bat[2] ? 1 : 0, battingPosition: at, fours: 0, sixes: 0 } : { batted: 0, ballsFaced: 0 }, 'name') },
        { stats: stats({ balls: bowl ? bowl[0] * 6 : 0, overs: bowl ? bowl[0] : 0, conceded: bowl ? bowl[1] : 0, wickets: bowl ? bowl[2] : 0, maidens: 0, caught, stumped }, 'name') },
      ],
    },
  }],
});
const side = (tag) => [
  crPlayer(`${tag} Opener`, { bat: [70, 40], at: 1 }),
  crPlayer(`${tag} Two`, { bat: [10, 12], at: 2 }),
  crPlayer(`${tag} Keeper`, { bat: [25, 18], at: 3, wk: true, caught: 2, stumped: 1 }),
  crPlayer(`${tag} Four`, { bat: [30, 22], at: 4 }),
  crPlayer(`${tag} Five`, { bat: [0, 1], at: 5 }),
  crPlayer(`${tag} Allround`, { bat: [28, 15, true], at: 6, bowl: [4, 24, 2] }),
  crPlayer(`${tag} Seven`, { bat: [5, 4, true], at: 7, bowl: [4, 30, 1] }),
  crPlayer(`${tag} Spinner`, { bowl: [4, 18, 3] }),
  crPlayer(`${tag} Quick`, { bowl: [4, 40, 0], caught: 1 }),
  crPlayer(`${tag} Quick Two`, { bowl: [4, 28, 1] }),
  crPlayer(`${tag} Did Nothing`),
];
const crSummary = (id = '9') => ({
  header: {
    id, league: { name: 'Australia tour of India 2027' },
    competitions: [{
      id, date: '2027-01-21T08:00Z', description: '1st T20I', class: { generalClassCard: 'T20I' },
      status: { type: { state: 'post' }, summary: 'India won by 5 runs' },
      competitors: [
        { team: { id: '6', displayName: 'India', abbreviation: 'IND' }, winner: 'true', score: '168/6' },
        { team: { id: '2', displayName: 'Australia', abbreviation: 'AUS' }, winner: 'false', score: '163/8' },
      ],
    }],
  },
  rosters: [{ team: { id: '6', displayName: 'India' }, roster: side('India') }, { team: { id: '2', displayName: 'Australia' }, roster: side('Australia') }],
});

test('a scorecard becomes marks: quick runs and cheap wickets score, a duck costs, doing nothing is not marked', () => {
  const game = rateCricket(crSummary());
  assert.equal(game.form, 'T20');
  assert.equal(game.note, '1st T20I');
  assert.equal(game.st, 'India won by 5 runs');
  const of = (name) => game.a.pl.find((p) => p.n === name);
  assert.equal(of('India Opener').l, '70 off 40');
  assert.ok(of('India Opener').r > of('India Two').r);
  assert.ok(of('India Spinner').r > of('India Quick').r);
  assert.ok(of('India Five').r < 6, 'out for nought');
  assert.equal(of('India Did Nothing').r, null);
  assert.equal(of('India Keeper').g, 'WK');
  assert.equal(of('India Allround').l, '28* off 15, 2 for 24');
  // The same figures on the losing side are worth half a mark less: 0.3 for the win, 0.2 for the defeat.
  assert.equal(Math.round((of('India Four').r - game.b.pl.find((p) => p.n === 'Australia Four').r) * 10), 5);
  assert.equal(lean(game).star.team, 'India');
});

test('the team of the series is eleven players with one wicketkeeper, batters first', () => {
  const list = teamOfSeries([rateCricket(crSummary('9')), rateCricket(crSummary('10'))]);
  assert.equal(list.length, 11);
  assert.equal(new Set(list.map((p) => p.n)).size, 11);
  assert.equal(list.filter((p) => p.role === 'Wicketkeeper').length, 1);
  assert.ok(list.some((p) => p.role === 'Bowler') && list.some((p) => p.role === 'Batter'));
  assert.equal(list[list.length - 1].role, 'Bowler', 'the bowlers close the order');
  assert.match(list[0].l, /in 2 matches$/);
  assert.equal(teamOfSeries([]), null);
});

// ---------------------------------------------------------------------------------------------
// Tennis, Formula 1, the wire

const tennisMatch = (id, round, a, b, { state = 'pre', sets = [[], []], winner = 0 } = {}) => ({
  id, date: '2027-01-04T05:00Z', round: { displayName: round }, status: { type: { state, shortDetail: state === 'in' ? 'Set 2' : '' } },
  competitors: [a, b].map(([name, flag], i) => ({
    order: i + 1, winner: winner === i + 1, linescores: sets[i].map((value) => ({ value })),
    ...(Array.isArray(name) ? { roster: { displayName: name.join(' / '), athletes: flag.map((alt) => ({ flag: { alt } })) } } : { athlete: { displayName: name, flag: { alt: flag } } }),
  })),
});

test('the tennis desk takes Indian players, the stars, and everyone from the quarter-finals', () => {
  const board = {
    events: [{
      name: 'Brisbane International presented by ANZ',
      groupings: [
        {
          grouping: { displayName: "Men's Singles" },
          competitions: [
            tennisMatch('1', 'Round 1', ['Player One', 'France'], ['Player Two', 'Spain']),
            tennisMatch('2', 'Round 1', ['Sumit Nagal', 'India'], ['Player Three', 'Chile']),
            tennisMatch('3', 'Quarterfinal', ['Player Four', 'Italy'], ['Player Five', 'USA'], { state: 'post', sets: [[6, 6], [4, 3]], winner: 1 }),
            tennisMatch('4', 'Round 1', ['Carlos Alcaraz', 'Spain'], ['TBD', '']),
            tennisMatch('5', 'Qualifying 1st Round', ['Player Six', 'Japan'], ['Player Seven', 'Peru']),
          ],
        },
        { grouping: { displayName: "Men's Doubles" }, competitions: [tennisMatch('6', 'Round 1', [['Rohan Bopanna', 'Player Eight'], ['India', 'Australia']], [['Player Nine', 'Player Ten'], ['Brazil', 'Brazil']])] },
      ],
    }],
  };
  const lines = tennisLines(board, { p: 'tennis/atp', tour: 'ATP' });
  assert.deepEqual(lines.map((m) => m.id), ['t2', 't3', 't6']);
  assert.equal(lines[0].league, 'Brisbane International, round 1');
  assert.equal(lines[0].t, 2, 'an Indian player’s match ranks with the biggest');
  assert.deepEqual([lines[1].a.s, lines[1].b.s, lines[1].a.w, lines[1].status], ['6 6', '4 3', true, 'Final']);
  assert.equal(lines[2].league, 'Brisbane International, round 1, doubles');
  assert.equal(lines[2].a.n, 'Rohan Bopanna / Player Eight');
  assert.equal(roundRank('Semifinal'), 4);
  assert.deepEqual(tennisLines(null, { p: 'tennis/atp' }), []);
});

test('a Grand Prix weekend is one line per session, with the first three once it has run', () => {
  const board = {
    events: [{
      name: 'Gulf Air Bahrain Grand Prix', date: '2027-03-12T11:30Z', circuit: { fullName: 'Bahrain International Circuit' },
      competitions: [
        { id: '11', date: '2027-03-13T16:00Z', type: { abbreviation: 'Qual' }, status: { type: { state: 'post' } }, competitors: [{ order: 2, athlete: { displayName: 'Driver B' } }, { order: 1, athlete: { displayName: 'Driver A' } }, { order: 3, athlete: { displayName: 'Driver C' } }, { order: 4, athlete: { displayName: 'Driver D' } }] },
        { id: '12', date: '2027-03-14T15:00Z', type: { abbreviation: 'Race' }, status: { type: { state: 'pre' } }, competitors: [] },
      ],
    }],
  };
  const [qual, race] = f1Lines(board);
  assert.deepEqual([qual.id, qual.title, qual.detail, qual.done, qual.fixture], ['f1-11', 'Qualifying', '1 Driver A, 2 Driver B, 3 Driver C', true, 1]);
  assert.deepEqual([race.title, race.detail, race.state, race.t], ['Race', 'Bahrain International Circuit', 'pre', 2]);
  const next = f1Next(board, Date.parse('2027-01-01T00:00Z'));
  assert.deepEqual([next.title, next.at, next.race], ['Gulf Air Bahrain Grand Prix', '2027-03-12T11:30Z', '2027-03-14T15:00Z']);
  assert.equal(f1Next(board, Date.parse('2027-03-15T00:00Z')), null, 'a weekend that is over is not the next one');
});

const article = (id, headline, published, more = {}) => ({ id, headline, published, type: 'HeadlineNews', links: { web: { href: `https://www.espn.com/story/_/id/${id}` } }, ...more });

test('the wire keeps news, with its source, and leaves out betting and paid pieces', () => {
  const feed = { s: 'Cricket', by: 'ESPNcricinfo' };
  const items = wireItems({
    headlines: [
      article(1, 'Gill named captain  for the Zimbabwe ODIs', '2027-01-01T10:00:00Z'),
      article(2, 'Best bets for the Big Bash final', '2027-01-01T10:05:00Z'),
      article(3, 'Inside the dressing room', '2027-01-01T10:06:00Z', { premium: true }),
      article(4, 'Rabada ruled out of the Test', '2027-01-01T10:07:00Z'),
      article(5, 'Root makes 150', '2027-01-01T10:08:00Z'),
      article(6, 'A long read', '2027-01-01T10:09:00Z', { type: 'Story' }),
      { id: 7, headline: 'No link', published: '2027-01-01T10:10:00Z', type: 'HeadlineNews' },
    ],
  }, feed);
  assert.deepEqual(items.map((a) => a.id), ['1', '4', '5']);
  assert.deepEqual(items[0], { id: '1', t: 'Gill named captain for the Zimbabwe ODIs', at: '2027-01-01T10:00:00Z', u: 'https://www.espn.com/story/_/id/1', s: 'Cricket', by: 'ESPNcricinfo' });
});

test('the wire is one list, newest first, with no headline twice and no sport crowding it out', () => {
  const now = Date.parse('2027-01-01T12:00:00Z');
  const at = (mins) => new Date(now - mins * 60e3).toISOString();
  const cricket = Array.from({ length: 9 }, (_, i) => ({ id: 'c' + i, t: 'Cricket ' + i, at: at(i + 1), u: 'https://www.espn.com/c' + i, s: 'Cricket', by: 'ESPNcricinfo' }));
  const football = [
    { id: 'f1', t: 'Football one', at: at(30), u: 'https://www.espn.com/f1', s: 'Football', by: 'ESPN' },
    { id: 'f2', t: 'Football One', at: at(31), u: 'https://www.espn.com/f2', s: 'Football', by: 'ESPN' },
    { id: 'f3', t: 'Old news', at: at(60 * 40), u: 'https://www.espn.com/f3', s: 'Football', by: 'ESPN' },
  ];
  const wire = wireMerge([cricket, football], { now });
  assert.equal(wire.filter((a) => a.s === 'Cricket').length, 6);
  assert.deepEqual(wire.filter((a) => a.s === 'Football').map((a) => a.id), ['f1']);
  assert.equal(wire[0].id, 'c0');
  assert.deepEqual(wire.map((a) => a.at), wire.map((a) => a.at).slice().sort().reverse());
});

// ---------------------------------------------------------------------------------------------
// What the ratings need from the score desk

test('a cricket line carries ESPN’s series number, which the scorecard is asked for by', () => {
  const match = (path) => ({
    id: 1545517, sport: 'cricket', kind: 'versus', source: 'espn', date: '2027-01-01T08:15:00Z', tier: 'imp',
    league: { path, name: 'Big Bash League', priority: 9600 }, status: { state: 'post', short: 'Result', detail: '' },
    home: { name: 'Brisbane Heat', score: '159/2', winner: true }, away: { name: 'Hobart Hurricanes', score: '155/7', winner: false },
  });
  assert.equal(slim(match('cricket-espn/8044')).sid, '8044');
  assert.ok(!('sid' in slim(match('cricket'))));
});
