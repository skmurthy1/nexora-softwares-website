import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const DIST = path.resolve('dist');
if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  execSync('node scripts/build.mjs', { stdio: 'inherit' });
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? walk(p) : [p];
  });
}
const pages = walk(DIST).filter((f) => f.endsWith('.html'));
const read = (f) => fs.readFileSync(f, 'utf8');

test('homepage has canonical, og:image and one h1', () => {
  const html = read(path.join(DIST, 'index.html'));
  assert.match(html, /<link rel="canonical" href="https:\/\//);
  assert.match(html, /<meta property="og:image" content="https:\/\//);
  assert.equal((html.match(/<h1[\s>]/g) || []).length, 1);
});

test('every page has exactly one h1', () => {
  const bad = pages.filter((f) => (read(f).match(/<h1[\s>]/g) || []).length !== 1);
  assert.deepEqual(bad.map((f) => path.relative(DIST, f)), []);
});

test('sitemap covers every page except 404', () => {
  const sitemap = read(path.join(DIST, 'sitemap.xml'));
  const locs = sitemap.match(/<loc>/g) || [];
  assert.equal(locs.length, pages.length - 1);
});

test('robots.txt points at a sitemap', () => {
  assert.match(read(path.join(DIST, 'robots.txt')), /^Sitemap: https?:\/\//m);
});

test('titles are unique', () => {
  const titles = pages.map((f) => (/<title>([^<]*)<\/title>/.exec(read(f)) || [])[1]).filter(Boolean);
  assert.equal(new Set(titles).size, titles.length);
});
