# The Sports Binge magazine

The online magazine for @thesportsbinge, laid out as a news front page: a masthead and section tabs, Top news
(one lead story and a list), Highlights of the day, Live scores in Indian time, the page's reels, a block of
stories for each sport, Unseen India and Over and Out. It is a static site with no build step and no server.
`index.html` draws whatever the four files in `data/` say.

## How the front page is put together

- **Top news.** The story behind the newest line in `data/desk.js` leads, then the issue's own order (cover
  story, features, briefing). To set the order by hand, give the issue a `"top": ["<story id>", …]` list. If the
  lead is the cover story or the chess story, its figure (`cover.fig`, `chess.lead`) is set large and ringed in
  marker pen, with the handwritten `note` beside it. Any story can carry its own `"fig"` and `"note"`.
- **Highlights of the day.** The `notes` in `data/desk.js`, newest first, up to eight. A line that points to a
  story (`to`) gets the newest reel made for that story as a small cover that plays in a pop-up player.
  `"reel": "<reel id>"` on a note picks the reel by hand.
- **Live scores.** On now, Results and Coming up. On a phone a three-way switch shows one list at a time.
- **A block for each sport.** Built from each story's `sec`. A sport with four or more stories runs full width
  with an "All N stories" page behind it; the rest sit side by side.
- **Story pages.** A story can carry extras: an over, ball by ball (`over`), and a box of figures (`card`,
  `place`, `result`, `perf`, and `perfHead` for the box's second heading). They sit on the story as `extra`, or
  on the `cover` block for the cover story. The chess story's page carries the standings box.

| File | What it holds | How it changes |
|---|---|---|
| `data/scores.js` | Live scores, results and fixtures for the sports the page covers | Written by `tools/update-live.mjs`. Never by hand |
| `data/desk.js` | The lines of Highlights of the day, and fixtures the feeds do not carry (chess and so on) | By hand, newest first |
| `data/reels.js` | The reels rail, newest first. The files are in `reels/` | By hand, one line per reel |
| `data/issue.js` | The day's issue: cover story, stories, Unseen India, Over and Out | By hand, once a day |

## How it goes live

`.github/workflows/magazine-pages.yml` publishes this folder on GitHub Pages. It runs on a schedule, on every
push to `main` that touches `magazine/` or `lib/*.js`, and on demand (Actions > Magazine > Run workflow). Each run:

1. rebuilds `data/scores.js` with the newsroom's own feed code (`lib/feeds.js`, ESPN), in the build only.
   Nothing is committed back, so the job never sets off a Vercel build;
2. puts the site together with `tools/build-site.mjs`: the page, `data/`, `img/`, `reels/`, plus `live.js`,
   `derive.js` and the ESPN parsers from `lib/` that `live.js` uses, and the link-preview tags;
3. deploys it, in a job of its own (in one job, deploy-pages can ask for the stored site before GitHub lists it).

If every feed is down the run fails and the site keeps its last good scores.

Live at https://nxtdelhi123-del.github.io/Sportsnews/ (the capital S matters). One-time setup, done on 28 December 2026:
**Settings > Pages > Build and deployment > Source: "GitHub Actions"**. If that is ever switched off, each run ends with
a warning and publishes nothing.

## How the scores stay live

Two layers, so the page does not depend on GitHub's timer:

- **In the reader's browser, every minute.** `data/scores.js` carries a `pool`: every match that could be on
  the desk in the next two days. `live.js` asks ESPN directly (it allows any site to read it) for the
  competitions that have a match on or starting within 15 minutes, updates those lines, and re-cuts the three
  columns with `derive.js`. The stamp then reads "Live scores, checked 2:15 PM IST". Nothing is fetched when
  no match is on or the tab is in the background.
- **The workflow, whenever it runs.** It refreshes which matches are in the pool. The schedule asks for every
  10 minutes, but GitHub starts scheduled runs when it has room, which on this repo has meant every few hours,
  and it pauses schedules in a repo with no commits for 60 days. A page that is open re-reads `data/scores.js`
  every 3 minutes and picks up a new one.

Matches from sources a browser cannot read (TheSportsDB) have no live layer: they change when the workflow runs.

To try the built site on your machine: `node magazine/tools/build-site.mjs /tmp/site && python3 -m http.server -d /tmp/site`.
Opening `magazine/index.html` as it is in the repo shows the page without the live layer.

## Updating it

- **Scores by hand:** `node magazine/tools/update-live.mjs` (about 20 seconds, no install needed).
  A result stays under Results for 40 hours from the match's start. The tool asks ESPN for the two days
  behind today as well, because ESPN files matches under US dates and cricket one day at a time; without
  that, last night's results left the page at 5:30 AM in India. A Test is counted from the start of its
  last day (ESPN files it under its first), and each sport's three results are the ones the newsroom
  ranks highest (`lib/importance.js`), newest first among equals. `test/magazine.test.js` covers the rules.
- **A line in Highlights of the day:** add to `notes` in `data/desk.js`:
  `{"at":"<ISO time, UTC>","text":"One sentence, as on the card.","to":"<story id, or leave out>"}`.
- **An event the feeds do not carry (chess and so on):** add it to `fixtures` in `data/desk.js`. It sits under
  Coming up until 3 hours after its start. When it is over, add `"done":true` and put the result in `title` and
  `detail`: it moves to the top of Results, and into the top strip, for 36 hours.
- **A reel:** compress it and its cover to 540x960, then add a first line to `data/reels.js`.
  ```
  ffmpeg -i reel.mp4 -vf scale=540:960 -c:v libx264 -preset veryfast -crf 25 -pix_fmt yuv420p -r 30 -c:a aac -b:a 64k -movflags +faststart magazine/reels/<id>.mp4
  ffmpeg -i cover.jpg -vf scale=540:960 -q:v 5 magazine/reels/<id>.jpg
  ```
  `{"id":"<id>","date":"YYYY-MM-DD","title":"…","secs":12,"to":"<story id>","credit":"Video: …"}` with `<id>` = `YYYY-MM-DD-short-name`.
  Keep about the newest 12 and delete the files of the ones that drop off. Each reel is about 1 MB, and deleted
  files stay in git history, so if the rail turns over every day the videos should move out of the repo
  (release assets or a file host) within a few months.
- **A new day's issue:** edit `data/issue.js`: `date`, `day`, `dmy`, the `cover` block, `features`, `briefing`,
  `earlier`, and the new stories at the top of `stories` (id, sec, kick, hl, when, sf, img, cap, body[], status, src).
  Photos go in `img/`. Only verified facts, with the status and source on every story. Give each of the day's
  posts a line in `data/desk.js` with `"to"` set to its story, so it shows under Highlights of the day with its reel.
- **The design:** edit the parts in `src/`, then rebuild the page:
  `cd magazine/src && { cat head.html style.css body.html render.js; printf '\n</script>\n</body>\n</html>\n'; } > ../index.html`

## Effects and sound

- **Opening.** The site opens on the closed magazine (red spine, nameplate, the date). It waits until the issue
  has been drawn, then swings open on the spine, and the top story draws itself in: the big figure, the photo
  and the marker ring. A tap opens it at once. It is all CSS (`.splash` and the `:root:not(.opened)` rules in
  `src/style.css`), so it still opens if a script fails.
- **Page turns.** Opening a story turns the page forward and going back turns it back, hinged on the left edge.
  This uses the browser's View Transitions (`turn()` in `src/render.js`); a browser without them swaps the page
  at once. Going back with the browser's own button returns the reader to where they were on the front page.
- **Sound.** Three short recordings of a page being turned, in `sfx/`: `turn.mp3` (a story opens),
  `turn-back.mp3` (back to the front page) and `leaf.mp3` (a jump to a section). They play only on those actions,
  never on their own, and browsers allow no sound before the reader's first tap, so the opening is silent
  unless they tap it. The speaker button in the section tabs and on each story turns sound off and the choice
  is remembered. On an iPhone the silent switch also mutes them.
- **Calm mode.** A reader who has asked their device for less motion gets no opening and no page turn, only
  the sound.

The recordings are bookFlip1 to 3 from Kenney's "RPG Audio" pack (kenney.nl), released under CC0, trimmed and
levelled with ffmpeg.

## What goes on the site

Only posts that went out or are cleared to go out. Reported, Developing and Unverified stories wait for the
editor's go, the same as on Instagram.
