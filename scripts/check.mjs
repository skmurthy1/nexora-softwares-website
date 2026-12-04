import fs from 'node:fs';
import path from 'node:path';

const DIST = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'dist');
if (process.argv.includes('--dry-run')) console.log('check: dry-run — read-only, nothing is written');
const failures = [];
const fail = (file, msg) => failures.push(`${file}: ${msg}`);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/index.html missing — run `npm run build` first');
  process.exit(1);
}

const files = walk(DIST);
const pages = files.filter((f) => f.endsWith('.html'));
const rel = (f) => path.relative(DIST, f).split(path.sep).join('/');
const urlFor = (r) => (r === 'index.html' ? '/' : '/' + r);

const meta = new Map();
for (const file of pages) {
  const name = rel(file);
  const html = fs.readFileSync(file, 'utf8');
  if (!/<html[^>]+lang="/i.test(html)) fail(name, 'missing <html lang>');

  const title = (/<title>([^<]*)<\/title>/i.exec(html) || [])[1] || '';
  if (!title.trim()) fail(name, 'missing <title>');
  else if (title.length < 10) fail(name, `title ${title.length} chars (<10)`);
  else if (title.length > 65) fail(name, `title ${title.length} chars (>65)`);

  const desc = (/<meta name="description" content="([^"]*)"/i.exec(html) || [])[1] || '';
  if (!desc.trim()) fail(name, 'missing meta description');
  else if (desc.length < 70 || desc.length > 160) fail(name, `description ${desc.length} chars (want 70-160)`);

  const h1s = html.match(/<h1[\s>]/gi) || [];
  if (h1s.length !== 1) fail(name, `${h1s.length} h1 elements (want 1)`);

  if (/href="javascript:/i.test(html)) fail(name, 'contains javascript: link');
  if (/\son[a-z]+="/i.test(html)) fail(name, 'contains inline event handler');

  if (/<meta property="og:image" content="(https:[^"]*)"/i.test(html)) {
    // ok
  } else if (name !== '404.html') {
    fail(name, 'missing og:image');
  }

  const canonical = (/<link rel="canonical" href="([^"]*)"/i.exec(html) || [])[1] || '';
  if (name === '404.html') {
    if (canonical) fail(name, 'should not declare a canonical');
  } else if (!canonical) {
    fail(name, 'missing canonical');
  }
  meta.set(name, { title, desc, canonical });
}

const missingCanon = [...meta.values()].filter((m) => m.canonical);
if (missingCanon.length) {
  const hosts = new Set(missingCanon.map((m) => new URL(m.canonical).origin));
  if (hosts.size !== 1) fail('(site)', `canonical hosts differ: ${[...hosts].join(', ')}`);
  const origin = [...hosts][0];
  for (const [name, m] of meta) {
    if (!m.canonical) continue;
    const expected = origin + urlFor(name);
    if (m.canonical !== expected) fail(name, `canonical ${m.canonical} != ${expected}`);
  }

  const sitemap = fs.readFileSync(path.join(DIST, 'sitemap.xml'), 'utf8');
  const locs = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]));
  for (const [name] of meta) {
    if (name === '404.html') continue;
    const url = origin + urlFor(name);
    if (!locs.has(url)) fail(name, 'missing from sitemap');
  }
  if (locs.size !== pages.length - 1) fail('sitemap.xml', `${locs.size} URLs for ${pages.length - 1} indexable pages`);

  const robots = fs.readFileSync(path.join(DIST, 'robots.txt'), 'utf8');
  if (!/^Sitemap:\s*https?:\/\//m.test(robots)) fail('robots.txt', 'missing Sitemap: line');
  if (!robots.includes(origin)) fail('robots.txt', `sitemap host does not match ${origin}`);
}

const titles = new Map();
for (const [name, m] of meta) {
  if (!m.title) continue;
  if (titles.has(m.title)) fail(name, `duplicate title with ${titles.get(m.title)}`);
  else titles.set(m.title, name);
}

const total = pages.length;
if (total < 90) fail('(site)', `only ${total} pages built (want >= 90)`);

if (failures.length) {
  console.error(`check: ${failures.length} problem(s) across ${total} pages`);
  for (const f of failures) console.error('  - ' + f);
  process.exit(1);
}
console.log(`check: ok — ${total} pages, ${titles.size} unique titles, canonicals/sitemap/robots consistent`);
