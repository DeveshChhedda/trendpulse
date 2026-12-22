// Builds the whole site as static files for GitHub Pages (or any static host).
//   node scripts/build-static.js            -> fetch fresh trends/news, then build ./site
//   node scripts/build-static.js --no-fetch -> rebuild ./site from data/db.json only
// GitHub Actions runs this every 30 minutes (see .github/workflows/update.yml).
process.env.STATIC = 'true';
process.env.RUN_ON_START = 'false';

const fs = require('fs');
const path = require('path');
const cfg = require('../lib/config');
const store = require('../lib/store');
const pipeline = require('../lib/pipeline');
const { CATEGORIES } = require('../lib/categories');
const site = require('../server.js'); // loads the store, does not start the HTTP server

const OUT = path.join(cfg.ROOT, 'site');
const write = (rel, data) => {
  const file = path.join(OUT, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, typeof data === 'string' ? data : JSON.stringify(data));
};

async function main() {
  const db = store.get();
  if (process.env.AUTO_PUBLISH !== undefined) db.settings.autoPublish = cfg.AUTO_PUBLISH;

  if (!process.argv.includes('--no-fetch')) {
    const run = await pipeline.run({ reason: process.env.GITHUB_EVENT_NAME || 'build' });
    console.log(`fetch: ${run.created || 0} new, ${run.updated || 0} updated, ${(run.errors || []).length} errors`);
    (run.errors || []).forEach((e) => console.log('  ! ' + e));
  }
  // keep the committed database small: newest 800 stories, short run history
  if (db.articles.length > 800) db.articles = db.articles.slice(0, 800);
  db.runs = db.runs.slice(0, 20);
  store.saveNow();

  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });

  // static assets (the admin panel needs a server, so a static dashboard replaces it)
  for (const f of ['styles.css', 'app.js', 'games.js', 'favicon.svg']) fs.copyFileSync(path.join(cfg.PUBLIC_DIR, f), path.join(OUT, f));

  // JSON data the front end reads instead of /api
  const published = site.published();
  const meta = site.api['GET /api/meta']();
  const home = site.api['GET /api/home']();
  home.mostRead = home.hero.concat(home.latest).filter((a, i, arr) => arr.findIndex((x) => x.slug === a.slug) === i).slice(0, 6);
  write('data/meta.json', { ...meta, builtAt: new Date().toISOString() });
  write('data/home.json', home);
  write('data/articles.json', published.map(site.card));
  write('data/trends.json', site.api['GET /api/trends']());
  write('data/quiz.json', site.api['GET /api/quiz']());
  write('data/wire.json', db.wire || {});
  for (const a of published) {
    const related = published.filter((x) => x.slug !== a.slug && x.category === a.category).sort((x, y) => site.hotness(y) - site.hotness(x)).slice(0, 4).map(site.card);
    write(`data/article/${a.slug}.json`, { article: { ...site.card(a), ...a }, related, history: (db.trendHistory[a.key] || []).map((h) => h.traffic) });
  }
  // newsroom dashboard data (no secrets)
  write('data/admin.json', {
    builtAt: new Date().toISOString(),
    status: { ...pipeline.status(), intervalMin: 30 },
    counts: { published: published.length, draft: db.articles.filter((a) => a.status === 'draft').length, total: db.articles.length },
    byCategory: Object.fromEntries(CATEGORIES.map((c) => [c.id, published.filter((a) => a.category === c.id).length])),
    runs: db.runs.slice(0, 12).map((r) => ({ startedAt: r.startedAt, reason: r.reason, created: r.created, updated: r.updated, errors: r.errors, log: r.log })),
    repo: process.env.GITHUB_REPOSITORY || '',
    config: { aiProvider: cfg.AI_PROVIDER, geo: cfg.GEO, adsense: !!cfg.ADSENSE_CLIENT, ga: !!cfg.GA_ID, demo: db.demo },
  });

  // one real HTML file per page: crawlable, shareable, works without a server
  const pages = ['/', '/trends', '/games', '/search', '/about', '/privacy', '/contact', '/admin',
    ...CATEGORIES.map((c) => `/category/${c.id}`),
    ...['higher-lower', '2048', 'word', 'snake', 'minesweeper', 'memory', 'breakout', 'skyhop', 'tictactoe'].map((g) => `/games/${g}`),
    ...published.map((a) => `/article/${a.slug}`)];
  for (const p of pages) write(p === '/' ? 'index.html' : `${p.slice(1)}/index.html`, site.renderShell(p));
  write('404.html', site.renderShell('/404'));

  write('sitemap.xml', site.sitemap());
  write('feed.xml', site.rss());
  write('robots.txt', `User-agent: *\nAllow: /\nDisallow: ${cfg.BASE_PATH}/admin\nSitemap: ${cfg.SITE_URL}/sitemap.xml\n`);
  const pub = cfg.ADSENSE_CLIENT.replace(/^ca-/, '');
  if (pub) write('ads.txt', `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n`);
  if (process.env.CUSTOM_DOMAIN) write('CNAME', process.env.CUSTOM_DOMAIN.trim() + '\n');
  write('.nojekyll', '');

  console.log(`built ${pages.length} pages and ${published.length} stories into ./site (base path "${cfg.BASE_PATH || '/'}")`);
}

main().catch((e) => { console.error(e); process.exit(1); });
