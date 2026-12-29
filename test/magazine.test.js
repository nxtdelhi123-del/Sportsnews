// The magazine's Live scores (magazine/derive.js): which matches go on the desk, and which
// days the score tool has to ask ESPN for so that the Results column is complete.
import test from 'node:test';
import assert from 'node:assert/strict';
import { KEEP_RESULT, columns, daysBehind, multiDayEnds, onDesk, refresh, slim, withEarlier } from '../magazine/derive.js';
import { mergeSources } from '../lib/feeds.js';

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const utcDay = (t) => new Date(t).toISOString().slice(0, 10).replace(/-/g, '');
// ESPN files a dated competition's match under its day in US Eastern time.
const easternDay = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(t)).replace(/-/g, '');
// What lib/ asks ESPN for on its own: yesterday, today and tomorrow by UTC date (lib/espn.js),
// and for cricket only the feed's own day, today (lib/espn-cricket.js).
const feedDays = (now) => [-DAY, 0, DAY].map((d) => utcDay(now + d));

const nba = (id, date, state) => ({
  id,
  sport: 'basketball',
  kind: 'versus',
  source: 'espn',
  date,
  league: { path: 'basketball/nba', name: 'NBA', priority: 9000 },
  status: { state, short: state === 'post' ? 'Final' : '', detail: '' },
  home: { name: 'Denver Nuggets', score: state === 'pre' ? '' : 112, winner: state === 'post' },
  away: { name: 'Indiana Pacers', score: state === 'pre' ? '' : 104, winner: false },
});

// 5:35 AM in India on 29 Dec 2026: the run that came back with an empty Results column.
const EMPTY_RUN = Date.parse('2026-12-29T00:05:00Z');

test('just after midnight UTC the tool asks for the days that hold last night’s results', () => {
  const days = daysBehind(EMPTY_RUN);
  // NBA games of the US evening of 27 Dec ended about 20 hours earlier. The feeds ask for 28, 29 and 30 Dec.
  assert.ok(!feedDays(EMPTY_RUN).includes('20261227'));
  assert.deepEqual(days.dated, ['20261227']);
  // Cricket of 28 Dec left the feed at 00:00 UTC.
  assert.deepEqual(days.cricket, ['20261229', '20261228', '20261227']);
});

test('every day a result still on the desk can be filed under is asked for, at any hour', () => {
  for (let now = Date.parse('2026-03-06T00:00:00Z'); now < Date.parse('2026-03-10T00:00:00Z'); now += HOUR / 2) {
    const days = daysBehind(now);
    const dated = new Set([...feedDays(now), ...days.dated]);
    const cricket = new Set(days.cricket);
    // From the oldest start that is still a result up to now. (6 to 10 March crosses the US clock change.)
    for (let start = now - KEEP_RESULT; start <= now; start += HOUR) {
      const when = `${new Date(start).toISOString()} seen at ${new Date(now).toISOString()}`;
      assert.ok(dated.has(easternDay(start)), `dated competitions: ${when}`);
      assert.ok(cricket.has(utcDay(start)), `cricket: ${when}`);
    }
  }
});

test('a result of last night is on the desk once its day has been asked for', () => {
  const tonight = nba('1', '2026-12-29T00:30Z', 'pre');
  const lastNight = nba('2', '2026-12-28T01:00Z', 'post');
  const pool = [tonight, lastNight].map(slim).filter((m) => onDesk(m, EMPTY_RUN));
  const desk = columns(pool, EMPTY_RUN);
  assert.deepEqual(desk.results.map((m) => m.id), ['2']);
  assert.deepEqual(desk.next.map((m) => m.id), ['1']);
  // and it leaves when the 40 hours are up
  assert.equal(onDesk(slim(lastNight), Date.parse(lastNight.date) + KEEP_RESULT + HOUR), false);
});

const bbl = (over) => ({
  id: '1545512',
  sport: 'cricket',
  kind: 'versus',
  source: 'espn',
  date: '2026-12-28T08:15:00Z',
  league: { path: 'cricket-espn/8044', name: 'Big Bash League', priority: 9600 },
  status: { state: 'post', short: 'Result', detail: 'Result' },
  home: { name: 'Brisbane Heat', score: '198/8', winner: true },
  away: { name: 'Adelaide Strikers', score: '195/6 (20 ov, target 199)', winner: false },
  ...over,
});

test('ESPN’s result replaces a fixture another source never updated', () => {
  // TheSportsDB still lists the match of 16 hours ago as not started: this was in the feeds on 29 Dec.
  const stub = bbl({ id: '2620651', source: 'sportsdb', date: '2026-12-28T08:15:00.000Z', league: { path: 'tsdb/4461', name: 'Australian Big Bash League' }, status: { state: 'pre', short: '', detail: '' }, home: { name: 'Brisbane Heat', score: '' }, away: { name: 'Adelaide Strikers', score: '' } });
  const joined = withEarlier([stub], [bbl()], mergeSources);
  assert.deepEqual(joined.map((m) => [m.source, m.status.state]), [['espn', 'post']]);
});

test('the feeds’ own record of a match is kept, and only finished matches are added', () => {
  const live = bbl({ status: { state: 'in', short: '12.3 ov', detail: '' } });
  const stale = bbl({ status: { state: 'post', short: 'Result', detail: '' } });
  const notYet = bbl({ id: '9', date: '2026-12-27T08:15:00Z', status: { state: 'pre', short: '', detail: '' }, home: { name: 'Perth Scorchers' }, away: { name: 'Hobart Hurricanes' } });
  const joined = withEarlier([live], [stale, stale, notYet], mergeSources);
  assert.equal(joined.length, 1);
  assert.equal(joined[0].status.state, 'in');
});

// ---- matches played over several days ----
// ESPN's own record of the second Test, Australia v New Zealand, as its cricket feed gave it on
// 29 Dec 2026: filed under its first day, 17 Dec, and finished on day five.
const secondTest = (over) =>
  bbl({
    id: '1528712',
    date: '2026-12-17T00:30:00Z',
    league: { path: 'cricket-espn/24270', name: 'New Zealand tour of Australia 2026/27', priority: 9600 },
    home: { name: 'Australia', score: '401 & 212/4d', winner: true },
    away: { name: 'New Zealand', score: '286 & 240', winner: false },
    ...over,
  });
const LAST_DAY = '2026-12-21T00:30:00.000Z'; // play began on day five

test('the feed says which day a multi-day match ended on', () => {
  const feed = {
    sports: [
      {
        leagues: [
          {
            id: '24270',
            events: [
              { id: '1528712', date: '2026-12-17T00:30:00Z', status: 'post', fullStatus: { dayNumber: 5, type: { state: 'post' } } },
              // a Test still being played, and a Twenty20 that has no day number
              { id: '1528713', date: '2026-12-25T23:00:00Z', status: 'in', fullStatus: { dayNumber: 4, type: { state: 'in' } } },
              { id: '1545512', date: '2026-12-28T08:15:00Z', status: 'post', fullStatus: { type: { state: 'post' } } },
            ],
          },
        ],
      },
    ],
  };
  assert.deepEqual([...multiDayEnds(feed)], [['1528712', LAST_DAY]]);
  assert.deepEqual([...multiDayEnds(null)], []);
});

test('a finished Test is a result from its last day, not from its first', () => {
  const evening = Date.parse('2026-12-21T10:00:00Z'); // 3:30 PM in India on the day it ended
  // Counted from its first day it is four days old, so it was never shown as a result.
  assert.equal(onDesk(slim(secondTest()), evening), false);
  const line = slim(secondTest({ ended: LAST_DAY }));
  assert.equal(line.end, LAST_DAY);
  assert.equal(onDesk(line, evening), true);
  assert.deepEqual(columns([line], evening).results.map((m) => m.id), ['1528712']);
  assert.equal(onDesk(line, Date.parse(LAST_DAY) + KEEP_RESULT + HOUR), false);
});

test('results are listed by when they ended', () => {
  const now = Date.parse('2026-12-21T10:00:00Z');
  const twenty20 = slim(bbl({ id: 't20', date: '2026-12-20T08:15:00Z' }));
  const five = slim(secondTest({ ended: LAST_DAY }));
  assert.deepEqual(columns([twenty20, five], now).results.map((m) => m.id), ['1528712', 't20']);
});

test('the day a match ended reaches the feeds’ own record of it', () => {
  const fromFeeds = secondTest();
  const joined = withEarlier([fromFeeds], [secondTest({ ended: LAST_DAY })], mergeSources);
  assert.equal(joined.length, 1);
  assert.equal(joined[0], fromFeeds);
  assert.equal(joined[0].ended, LAST_DAY);
});

test('a Test that ends while the page is open stays on the desk as a result', () => {
  const now = Date.parse('2026-12-21T06:40:00Z');
  const line = slim(secondTest({ status: { state: 'in', short: 'Day 5', detail: '' } }));
  assert.equal(refresh(line, secondTest(), now), true);
  assert.equal(line.state, 'post');
  assert.equal(line.end, new Date(now).toISOString());
  assert.equal(onDesk(line, now + HOUR), true);
  // a one-day match keeps being counted from its start
  const short = slim(bbl({ status: { state: 'in', short: '18.2 ov', detail: '' } }));
  refresh(short, bbl(), Date.parse('2026-12-28T11:30:00Z'));
  assert.equal(short.state, 'post');
  assert.equal('end' in short, false);
});

test('the results kept for a sport are the ones that matter most, newest first among equals', () => {
  // 21 Dec 2026, 3:30 PM in India: with newest-first alone, three domestic matches that began later in
  // the day pushed the Test that ended that morning out of cricket's three places.
  const now = Date.parse('2026-12-21T10:00:00Z');
  const pool = [
    slim(bbl({ id: 'bbl', date: '2026-12-21T08:15:00Z', tier: 'imp' })),
    slim(bbl({ id: 'silver', date: '2026-12-21T06:30:00Z', tier: 'imp', home: { name: 'AJK Jaguars', score: '165/9' }, away: { name: 'Peshawar Panthers', score: '166/1' } })),
    slim(bbl({ id: 'hazare', date: '2026-12-21T03:30:00Z', tier: 'low', home: { name: 'Jammu & Kashmir', score: '321' }, away: { name: 'Hyderabad (India)', score: '322/8' } })),
    slim(secondTest({ tier: 'vimp', ended: LAST_DAY })),
    slim(bbl({ id: 'older', date: '2026-12-20T08:15:00Z', tier: 'imp' })),
  ];
  assert.deepEqual(columns(pool, now).results.map((m) => m.id), ['1528712', 'bbl', 'silver']);
  // A file written before lines carried a rank still lists newest first.
  const unranked = pool.map(({ t, ...m }) => m);
  assert.deepEqual(columns(unranked, now).results.map((m) => m.id), ['bbl', 'silver', 'hazare']);
});
