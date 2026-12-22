// TrendPulse — zero-dependency Node server (Node 18+). Run: node server.js
const http = require('http');
const fs = require('fs');
const path = require('path');
const cfg = require('./lib/config');
const store = require('./lib/store');
const pipeline = require('./lib/pipeline');
const { CATEGORIES, isValid } = require('./lib/categories');

store.load();

// ---------- helpers ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml; charset=utf-8' };
const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function send(res, code, body, type = 'application/json', extra = {}) {
  const data = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
  res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', ...extra });
  res.end(data);
}
const json = (res, body, code = 200) => send(res, code, body, 'application/json; charset=utf-8', { 'Cache-Control': 'no-store' });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', (c) => { size += c.length; if (size > 1e6) { reject(new Error('Body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch { reject(new Error('Invalid JSON')); } });
  });
}

const ageH = (d) => (Date.now() - new Date(d).getTime()) / 3600e3;
const db = () => store.get();
const published = () => db().articles.filter((a) => a.status === 'published');

function hotness(a) {
  const views = db().views[a.slug] || 0;
  return ((a.score || 10) + Math.log2(views + 1) * 4) / Math.pow(1 + ageH(a.lastSeenAt || a.createdAt) / 10, 1.3);
}

const card = (a) => ({
  slug: a.slug, title: a.title, dek: a.dek, category: a.category, keyword: a.keyword,
  trafficLabel: a.trafficLabel, traffic: a.traffic, rank: a.rank, fromTrends: a.fromTrends,
  sources: a.sources.length, outlets: [...new Set(a.sources.map((s) => s.source).filter(Boolean))].slice(0, 3),
  createdAt: a.createdAt, lastSeenAt: a.lastSeenAt, views: db().views[a.slug] || 0, brief: !!a.brief,
  sentiment: a.sentiment, readMins: Math.max(2, Math.round(JSON.stringify([a.whatHappened, a.whyTrending, a.whatItMeans, a.keyFacts]).split(/\s+/).length / 200)),
  demo: !!a.demo, hot: Math.round(hotness(a) * 10) / 10,
});

const today = () => new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10); // IST day

function trendRows(limit = 30) {
  return db().trends.slice(0, limit).map((t) => ({
    ...t, history: (db().trendHistory[t.key] || []).map((h) => h.traffic),
    article: (published().find((a) => a.key === t.key || a.keyword.toLowerCase() === t.keyword.toLowerCase()) || {}).slug || null,
  }));
}

// ---------- public API ----------
const api = {
  'GET /api/meta': () => {
    const counts = {};
    for (const a of published()) counts[a.category] = (counts[a.category] || 0) + 1;
    return {
      site: { name: cfg.SITE_NAME, tagline: cfg.SITE_TAGLINE, url: cfg.SITE_URL, geo: cfg.GEO },
      categories: CATEGORIES.map((c) => ({ ...c, count: counts[c.id] || 0 })),
      ads: { client: cfg.ADSENSE_CLIENT, slots: cfg.ADSENSE_SLOTS },
      demo: db().demo, status: pipeline.status(),
      ticker: trendRows(15).map((t) => ({ keyword: t.keyword, trafficLabel: t.trafficLabel, article: t.article })),
    };
  },

  'GET /api/home': () => {
    const all = published();
    const hot = [...all].sort((a, b) => hotness(b) - hotness(a));
    const byCat = {};
    for (const c of CATEGORIES) byCat[c.id] = hot.filter((a) => a.category === c.id).slice(0, 5).map(card);
    const mostRead = [...all].sort((a, b) => (db().views[b.slug] || 0) - (db().views[a.slug] || 0)).slice(0, 6).map(card);
    return {
      hero: hot.slice(0, 5).map(card),
      latest: [...all].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt)).slice(0, 12).map(card),
      byCategory: byCat, mostRead, trends: trendRows(12),
      wire: Object.fromEntries(CATEGORIES.map((c) => [c.id, ((db().wire || {})[c.id] || []).slice(0, 5)])),
      totals: { articles: all.length, trends: db().trends.length, sources: new Set(all.flatMap((a) => a.sources.map((s) => s.source))).size },
    };
  },

  'GET /api/articles': (req, q) => {
    let list = published();
    if (q.category && isValid(q.category)) list = list.filter((a) => a.category === q.category);
    if (q.q) {
      const words = q.q.toLowerCase().split(/\s+/).filter(Boolean);
      list = list.filter((a) => { const hay = `${a.title} ${a.dek} ${a.keyword} ${(a.tags || []).join(' ')}`.toLowerCase(); return words.every((w) => hay.includes(w)); });
    }
    if (q.sort === 'new') list.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    else if (q.sort === 'searches') list.sort((a, b) => (b.traffic || 0) - (a.traffic || 0));
    else list.sort((a, b) => hotness(b) - hotness(a));
    const page = Math.max(1, +q.page || 1), per = Math.min(48, +q.per || 18);
    return { total: list.length, page, pages: Math.ceil(list.length / per), items: list.slice((page - 1) * per, page * per).map(card) };
  },

  'GET /api/article': (req, q) => {
    const a = published().find((x) => x.slug === q.slug);
    if (!a) return { _status: 404, error: 'Not found' };
    db().views[a.slug] = (db().views[a.slug] || 0) + 1;
    db().dailyViews[today()] = (db().dailyViews[today()] || 0) + 1;
    store.save();
    const related = published().filter((x) => x.slug !== a.slug && x.category === a.category).sort((x, y) => hotness(y) - hotness(x)).slice(0, 4).map(card);
    const history = db().trendHistory[a.key] || [];
    return { article: { ...card(a), ...a, views: db().views[a.slug] }, related, history: history.map((h) => h.traffic) };
  },

  'GET /api/trends': () => ({ trends: trendRows(50), updatedAt: (db().trends[0] || {}).fetchedAt || null }),

  'GET /api/wire': (req, q) => ({ items: (db().wire || {})[q.category] || [], updatedAt: db().wireUpdatedAt || null }),

  'GET /api/quiz': () => {
    // Pairs for the "Higher or Lower" trends game
    const t = db().trends.filter((x) => x.traffic > 0);
    const pool = t.length >= 6 ? t : published().filter((a) => a.traffic > 0);
    return { items: pool.map((x) => ({ keyword: x.keyword, traffic: x.traffic, trafficLabel: x.trafficLabel, category: x.category })) };
  },

  'POST /api/subscribe': async (req) => {
    const { email } = await readBody(req);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email || '')) return { _status: 400, error: 'Please enter a valid email' };
    if (!db().subscribers.some((s) => s.email === email)) db().subscribers.push({ email, at: new Date().toISOString() });
    store.save();
    return { ok: true };
  },

  'POST /api/track': async (req) => {
    await readBody(req).catch(() => ({}));
    db().dailyViews[today()] = (db().dailyViews[today()] || 0) + 1;
    store.save();
    return { ok: true };
  },
};

// ---------- admin API ----------
const isAdmin = (req, q = {}) => (req.headers['x-admin-token'] || q.token) === cfg.ADMIN_PASSWORD;

const admin = {
  'GET /api/admin/overview': () => {
    const d = db();
    const days = [...Array(14)].map((_, i) => { const k = new Date(Date.now() + 5.5 * 3600e3 - i * 864e5).toISOString().slice(0, 10); return { day: k, views: d.dailyViews[k] || 0 }; }).reverse();
    const last30 = Object.entries(d.dailyViews).filter(([k]) => ageH(k) < 24 * 30).reduce((s, [, v]) => s + v, 0);
    const monthly = Math.round(last30 / Math.max(1, Math.min(30, Object.keys(d.dailyViews).length)) * 30);
    return {
      status: pipeline.status(), settings: d.settings, demo: d.demo,
      config: { aiProvider: cfg.AI_PROVIDER, mock: cfg.MOCK_FEEDS, geo: cfg.GEO, interval: cfg.FETCH_INTERVAL_MIN, maxPerRun: cfg.MAX_ARTICLES_PER_RUN, adsense: !!cfg.ADSENSE_CLIENT },
      counts: { published: d.articles.filter((a) => a.status === 'published').length, draft: d.articles.filter((a) => a.status === 'draft').length, rejected: d.articles.filter((a) => a.status === 'rejected').length, subscribers: d.subscribers.length },
      views: { days, total: Object.values(d.views).reduce((s, v) => s + v, 0), projectedMonthly: monthly },
      revenue: cfg.RPM_ASSUMPTIONS.map((rpm) => ({ rpm, monthly: Math.round((monthly * rpm) / 1000) })),
      runs: d.runs.slice(0, 15),
      queue: d.articles.filter((a) => a.status === 'draft').slice(0, 100),
      recent: d.articles.filter((a) => a.status === 'published').slice(0, 40).map((a) => ({ ...card(a), id: a.id })),
      top: Object.entries(d.views).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([slug, v]) => ({ slug, views: v, title: (d.articles.find((a) => a.slug === slug) || {}).title || slug })),
    };
  },
  'POST /api/admin/run': async () => { const r = pipeline.run({ reason: 'manual' }); return { started: true, pending: !!r.then }; },
  'POST /api/admin/settings': async (req) => {
    const body = await readBody(req);
    if (typeof body.autoPublish === 'boolean') db().settings.autoPublish = body.autoPublish;
    store.save(); return { settings: db().settings };
  },
  'POST /api/admin/article': async (req) => {
    const body = await readBody(req);
    const a = db().articles.find((x) => x.id === body.id);
    if (!a) return { _status: 404, error: 'Not found' };
    const editable = ['title', 'dek', 'category', 'whyTrending', 'whatHappened', 'whatItMeans', 'keyFacts', 'faqs', 'tags'];
    for (const k of editable) if (body[k] !== undefined) a[k] = k === 'category' && !isValid(body[k]) ? a.category : body[k];
    if (body.status && ['published', 'draft', 'rejected'].includes(body.status)) {
      if (body.status === 'published' && a.status !== 'published') a.publishedAt = new Date().toISOString();
      a.status = body.status;
    }
    if (body.delete) db().articles = db().articles.filter((x) => x.id !== a.id);
    a.updatedAt = new Date().toISOString();
    store.save(); return { ok: true, article: a };
  },
  'GET /api/admin/subscribers.csv': () => ({ _raw: 'email,subscribed_at\n' + db().subscribers.map((s) => `${s.email},${s.at}`).join('\n'), _type: 'text/csv' }),
};

// ---------- SEO / monetisation routes ----------
function sitemap() {
  const urls = ['/', '/trends', '/games', '/about', '/privacy', '/contact', ...CATEGORIES.map((c) => `/category/${c.id}`), ...published().slice(0, 1000).map((a) => `/article/${a.slug}`)];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `<url><loc>${esc(cfg.SITE_URL + u)}</loc></url>`).join('\n')}\n</urlset>`;
}
function rss() {
  const items = published().slice(0, 50).map((a) => `<item><title>${esc(a.title)}</title><link>${esc(cfg.SITE_URL)}/article/${esc(a.slug)}</link><guid>${esc(cfg.SITE_URL)}/article/${esc(a.slug)}</guid><pubDate>${new Date(a.publishedAt || a.createdAt).toUTCString()}</pubDate><description>${esc(a.dek)}</description><category>${esc(a.category)}</category></item>`).join('');
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${esc(cfg.SITE_NAME)}</title><link>${esc(cfg.SITE_URL)}</link><description>${esc(cfg.SITE_TAGLINE)}</description>${items}</channel></rss>`;
}

// ---------- HTML shell with per-page meta (SEO) ----------
const SHELL = path.join(cfg.PUBLIC_DIR, 'index.html');
function renderShell(pathname) {
  let html = fs.readFileSync(SHELL, 'utf8');
  let title = `${cfg.SITE_NAME} — ${cfg.SITE_TAGLINE}`;
  let desc = 'Live Google Trends for India, explained in plain language: why topics are trending, what happened and what it means. Plus free games.';
  let extra = '';
  let prerender = '';
  const m = pathname.match(/^\/article\/([\w-]+)/);
  const c = pathname.match(/^\/category\/([\w-]+)/);
  if (m) {
    const a = published().find((x) => x.slug === m[1]);
    if (a) {
      title = `${a.title} | ${cfg.SITE_NAME}`; desc = a.dek;
      const ld = { '@context': 'https://schema.org', '@type': 'NewsArticle', headline: a.title, description: a.dek, datePublished: a.publishedAt || a.createdAt, dateModified: a.updatedAt, articleSection: a.category, publisher: { '@type': 'Organization', name: cfg.SITE_NAME }, mainEntityOfPage: `${cfg.SITE_URL}/article/${a.slug}` };
      extra += `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>`;
      if (a.faqs && a.faqs.length) extra += `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: a.faqs.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }).replace(/</g, '\\u003c')}</script>`;
      prerender = `<article class="prerender"><h1>${esc(a.title)}</h1><p>${esc(a.dek)}</p><h2>Why is it trending?</h2><p>${esc(a.whyTrending)}</p>${a.whatHappened ? `<h2>What happened</h2><p>${esc(a.whatHappened)}</p>` : ''}<ul>${(a.keyFacts || []).map((f) => `<li>${esc(f)}</li>`).join('')}</ul></article>`;
    }
  } else if (c && isValid(c[1])) {
    const cat = CATEGORIES.find((x) => x.id === c[1]);
    title = `${cat.name} — trending now | ${cfg.SITE_NAME}`; desc = cat.blurb;
  } else if (pathname.startsWith('/games')) {
    title = `Free online games | ${cfg.SITE_NAME}`; desc = 'Play free browser games: 2048, Snake, Minesweeper, Word Guess, Breakout and the Trend Higher-or-Lower quiz.';
  } else if (pathname.startsWith('/trends')) {
    title = `Google Trends India today — live trending searches | ${cfg.SITE_NAME}`;
  }
  const ads = cfg.ADSENSE_CLIENT ? `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${esc(cfg.ADSENSE_CLIENT)}" crossorigin="anonymous"></script><meta name="google-adsense-account" content="${esc(cfg.ADSENSE_CLIENT)}">` : '';
  const meta = `<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(cfg.SITE_URL + pathname)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="${m ? 'article' : 'website'}"><meta property="og:site_name" content="${esc(cfg.SITE_NAME)}"><meta name="twitter:card" content="summary_large_image">${ads}${extra}`;
  const ga = cfg.GA_ID ? `<script async src="https://www.googletagmanager.com/gtag/js?id=${esc(cfg.GA_ID)}"></script><script>window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments)}gtag('js',new Date());gtag('config',${JSON.stringify(cfg.GA_ID)},{send_page_view:false});</script>` : '';
  const boot = `<meta name="tp-base" content="${esc(cfg.BASE_PATH)}"><script>window.TP_STATIC=${cfg.STATIC ? 'true' : 'false'};window.TP_CFG=${JSON.stringify({ newsletterUrl: cfg.NEWSLETTER_URL, ga: !!cfg.GA_ID }).replace(/</g, '\\u003c')}</script>`;
  html = html.replace('<!--META-->', meta + ga + boot).replace('<!--PRERENDER-->', prerender);
  if (cfg.BASE_PATH) html = html.replace(/(href|src)="\/(?!\/)/g, `$1="${cfg.BASE_PATH}/`);
  return html;
}

const SPA_ROUTES = /^\/($|category\/|article\/|trends|games|search|about|privacy|contact|admin)/;

// ---------- server ----------
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const p = decodeURIComponent(url.pathname);
  const query = Object.fromEntries(url.searchParams);
  try {
    if (p.startsWith('/api/')) {
      let routeKey = `${req.method} ${p}`;
      if (req.method === 'GET' && p.startsWith('/api/article/')) { query.slug = p.slice(13); routeKey = 'GET /api/article'; }
      let handler = api[routeKey];
      if (!handler && admin[routeKey]) {
        if (!isAdmin(req, query)) return json(res, { error: 'Wrong admin password' }, 401);
        handler = admin[routeKey];
      }
      if (!handler) return json(res, { error: 'Unknown endpoint' }, 404);
      const out = await handler(req, query);
      if (out && out._raw) return send(res, 200, out._raw, out._type);
      const code = out && out._status ? out._status : 200;
      if (out) delete out._status;
      return json(res, out, code);
    }
    if (p === '/ads.txt') {
      const pub = cfg.ADSENSE_CLIENT.replace(/^ca-/, '');
      return send(res, 200, pub ? `google.com, ${pub}, DIRECT, f08c47fec0942fa0\n` : '# Add ADSENSE_CLIENT in .env to generate ads.txt\n', 'text/plain; charset=utf-8');
    }
    if (p === '/robots.txt') return send(res, 200, `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /api/\nSitemap: ${cfg.SITE_URL}/sitemap.xml\n`, 'text/plain; charset=utf-8');
    if (p === '/sitemap.xml') return send(res, 200, sitemap(), MIME['.xml']);
    if (p === '/feed.xml') return send(res, 200, rss(), MIME['.xml']);

    if (SPA_ROUTES.test(p) && !path.extname(p)) return send(res, 200, renderShell(p), MIME['.html'], { 'Cache-Control': 'no-cache' });

    const file = path.normalize(path.join(cfg.PUBLIC_DIR, p));
    if (!file.startsWith(cfg.PUBLIC_DIR)) return send(res, 403, 'Forbidden', 'text/plain');
    fs.stat(file, (err, st) => {
      if (err || !st.isFile()) return send(res, 404, renderShell('/404'), MIME['.html']);
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'public, max-age=300' });
      fs.createReadStream(file).pipe(res);
    });
  } catch (e) {
    console.error(e);
    json(res, { error: e.message }, 500);
  }
});

if (require.main === module) {
  server.listen(cfg.PORT, () => {
    console.log(`\n  ${cfg.SITE_NAME} running →  http://localhost:${cfg.PORT}`);
    console.log(`  Admin panel        →  http://localhost:${cfg.PORT}/admin  (password from .env ADMIN_PASSWORD)`);
    console.log(`  AI writer: ${pipeline.status().aiWriter} · refresh every ${cfg.FETCH_INTERVAL_MIN} min · auto-publish: ${db().settings.autoPublish}\n`);
    pipeline.schedule();
    if (cfg.RUN_ON_START) setTimeout(() => pipeline.run({ reason: 'startup' }), 1500);
  });
  process.on('SIGINT', () => { store.saveNow(); process.exit(0); });
  process.on('SIGTERM', () => { store.saveNow(); process.exit(0); });
}

module.exports = { api, renderShell, sitemap, rss, published, card, hotness, trendRows };
