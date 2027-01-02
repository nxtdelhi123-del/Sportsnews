// Puts the magazine together as a folder a web host can serve.
// Usage: node magazine/tools/build-site.mjs <output folder> [address the site will have]
// The folder gets the page, its data, photos, reels and page-turn sounds, and what live.js needs to keep scores
// and headlines current in the reader's browser and to work out player ratings there: derive.js, more.js,
// ratings.js and the newsroom's ESPN parsers from lib/.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.join(here, '..');
const lib = path.join(here, '..', '..', 'lib');
const out = path.resolve(process.argv[2] || '_site');
const address = (process.argv[3] || '').replace(/\/+$/, '');

fs.mkdirSync(out, { recursive: true });
for (const name of ['index.html', 'derive.js', 'live.js', 'more.js', 'ratings.js', 'data', 'img', 'reels', 'sfx']) {
  fs.cpSync(path.join(site, name), path.join(out, name), { recursive: true });
}

// live.js imports these from lib/. Copy them and whatever they import in turn.
const wanted = ['espn.js', 'espn-cricket.js', 'sources.js'];
const copied = new Set();
while (wanted.length) {
  const name = wanted.pop();
  if (copied.has(name)) continue;
  copied.add(name);
  const code = fs.readFileSync(path.join(lib, name), 'utf8');
  fs.mkdirSync(path.join(out, 'lib'), { recursive: true });
  fs.writeFileSync(path.join(out, 'lib', name), code);
  for (const [, next] of code.matchAll(/^import\s[^'"]*['"]\.\/([\w.-]+\.js)['"]/gm)) wanted.push(next);
}

// Switch live scores on for this copy, and give link previews the full address of the cover photo.
const share = address
  ? `<meta property="og:url" content="${address}/"><meta property="og:image" content="${address}/img/cover.jpg"><meta name="twitter:card" content="summary_large_image">`
  : '';
const page = path.join(out, 'index.html');
const html = fs.readFileSync(page, 'utf8');
if (!html.includes('<!--share-->')) throw new Error('index.html has no <!--share--> marker');
fs.writeFileSync(page, html.replace('<!--share-->', `${share}<script>window.TSB_LIVE=1</script>`));

console.log(`site: ${out} (lib: ${[...copied].sort().join(', ')})`);
