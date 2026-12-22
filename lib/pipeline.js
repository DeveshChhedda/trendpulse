// The automation engine:
// Google Trends + Google News -> cluster & merge -> score -> categorise -> AI explainer -> publish/queue
const cfg = require('./config');
const store = require('./store');
const feeds = require('./feeds');
const { classify } = require('./categories');
const ai = require('./ai');

const STOP = new Set('the a an and or of to in on for with at by from is are was were be as it its this that after over into new latest today live news update updates vs says say said will can how why what who when amid big top 2025 2026'.split(' '));

const tokens = (s) => String(s).toLowerCase().replace(/[^a-z0-9\u0900-\u097f\s]/g, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w));
const keyOf = (s) => tokens(s).slice(0, 6).sort().join('-') || String(s).toLowerCase().replace(/\W+/g, '-');

function slugify(s) {
  return String(s).toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').replace(/-+/g, '-').slice(0, 70).replace(/-$/, '') || 'story';
}

function jaccard(a, b) {
  const A = new Set(a), B = new Set(b);
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter || 1);
}

// Group headlines from different outlets that describe the same story.
function clusterNews(items) {
  const clusters = [];
  for (const it of items) {
    const tk = tokens(it.title);
    let best = null, bestSim = 0;
    for (const c of clusters) {
      const sim = jaccard(tk, c.tokens);
      if (sim > bestSim) { bestSim = sim; best = c; }
    }
    if (best && bestSim >= 0.34) {
      best.items.push(it);
      best.tokens = [...new Set([...best.tokens, ...tk])].slice(0, 40);
    } else clusters.push({ tokens: tk, items: [it] });
  }
  return clusters;
}

function matchesTrend(keyword, title) {
  const kt = tokens(keyword);
  if (!kt.length) return false;
  const tt = new Set(tokens(title));
  return kt.filter((w) => tt.has(w)).length >= Math.max(1, Math.ceil(kt.length * 0.6));
}

const uniqSources = (list) => {
  const seen = new Set();
  return list.filter((s) => {
    const k = (s.title || '').toLowerCase().slice(0, 60);
    if (!s.title || seen.has(k)) return false;
    seen.add(k); return true;
  });
};

let running = false;
let lastStatus = { state: 'idle' };

function log(run, msg) {
  run.log.push(`${new Date().toISOString().slice(11, 19)} ${msg}`);
  console.log('[pipeline]', msg);
}

async function run({ reason = 'schedule' } = {}) {
  if (running) return { skipped: true, message: 'A run is already in progress' };
  running = true;
  const db = store.get();
  const run = { id: Date.now().toString(36), startedAt: new Date().toISOString(), reason, log: [], created: 0, updated: 0, errors: [] };
  lastStatus = { state: 'running', startedAt: run.startedAt };
  try {
    log(run, `start (${reason}) · AI writer: ${ai.activeProvider()} · mock feeds: ${cfg.MOCK_FEEDS}`);

    // 1. Fetch sources in parallel
    const [trendsRes, newsRes] = await Promise.allSettled([feeds.fetchTrends(), feeds.fetchAllNews()]);
    const trends = trendsRes.status === 'fulfilled' ? trendsRes.value : [];
    if (trendsRes.status === 'rejected') run.errors.push('Google Trends: ' + trendsRes.reason.message);
    const news = newsRes.status === 'fulfilled' ? newsRes.value.items : [];
    if (newsRes.status === 'fulfilled') run.errors.push(...newsRes.value.errors.map((e) => 'Google News: ' + e));
    else run.errors.push('Google News: ' + newsRes.reason.message);
    log(run, `fetched ${trends.length} Google trends, ${news.length} news headlines`);
    if (!trends.length && !news.length) throw new Error('No data from any feed (offline, or feeds blocked)');

    store.clearDemo();

    // 2. Trends snapshot + history for sparklines
    const now = new Date().toISOString();
    db.trends = trends.map((t) => ({
      keyword: t.keyword, trafficLabel: t.trafficLabel, traffic: t.traffic, rank: t.rank, pubDate: t.pubDate,
      category: classify(t.keyword, null, t.news.map((n) => n.title).join(' ')),
      news: t.news.slice(0, 3), key: keyOf(t.keyword), fetchedAt: now,
    }));
    for (const t of db.trends) {
      const h = (db.trendHistory[t.key] = db.trendHistory[t.key] || []);
      h.push({ t: now, traffic: t.traffic, rank: t.rank });
      if (h.length > 48) h.splice(0, h.length - 48);
    }

    // 3. Headline wire per bucket (headline + outbound link only)
    const wire = {};
    for (const n of news) {
      const b = n.bucket || classify(n.title);
      (wire[b] = wire[b] || []);
      if (wire[b].length < 20 && !wire[b].some((w) => w.title === n.title)) wire[b].push({ title: n.title, url: n.url, source: n.source, pubDate: n.pubDate });
    }
    db.wire = wire;
    db.wireUpdatedAt = now;

    // 4. Build topics: trends first, then multi-outlet news clusters
    const topics = db.trends.map((t) => ({
      keyword: t.keyword, key: t.key, fromTrends: true, fromNews: false,
      traffic: t.traffic, trafficLabel: t.trafficLabel, rank: t.rank, category: t.category,
      sources: trends.find((x) => x.keyword === t.keyword).news.map((n) => ({ ...n })),
    }));

    const clusters = clusterNews(news);
    for (const c of clusters) {
      const trend = topics.find((t) => t.fromTrends && c.items.some((i) => matchesTrend(t.keyword, i.title)));
      const srcs = c.items.flatMap((i) => [{ title: i.title, url: i.url, source: i.source }, ...i.related]);
      if (trend) { trend.fromNews = true; trend.sources.push(...srcs); continue; }
      const outlets = new Set(c.items.map((i) => i.source));
      if (outlets.size < 2 && !c.items.some((i) => i.related.length >= 2)) continue; // single-outlet stories stay on the wire
      const lead = c.items[0];
      const hint = c.items.map((i) => i.bucket).find(Boolean);
      topics.push({
        keyword: lead.title, key: keyOf(lead.title), fromTrends: false, fromNews: true,
        traffic: 0, trafficLabel: '', rank: null, category: classify(lead.title, hint, c.items.slice(1).map((i) => i.title).join(' ')),
        sources: srcs, outlets: outlets.size,
      });
    }
    for (const t of topics) {
      t.sources = uniqSources(t.sources);
      const outlets = new Set(t.sources.map((s) => s.source).filter(Boolean)).size;
      t.score = Math.round(
        (t.traffic ? Math.log10(t.traffic + 1) * 12 : 0) +
        (t.rank ? Math.max(0, 25 - t.rank) : 0) +
        outlets * 5 + (t.fromTrends && t.fromNews ? 15 : 0));
    }
    topics.sort((a, b) => b.score - a.score);
    log(run, `built ${topics.length} candidate topics (${topics.filter((t) => t.fromTrends).length} from Trends, ${clusters.length} news clusters)`);

    // 5. Update existing stories, write new ones
    const recent = new Map(db.articles.filter((a) => Date.now() - new Date(a.createdAt) < 72 * 3600e3).map((a) => [a.key, a]));
    const fresh = [];
    for (const t of topics) {
      const existing = recent.get(t.key) || [...recent.values()].find((a) => a.fromTrends && t.fromTrends && a.keyword.toLowerCase() === t.keyword.toLowerCase());
      if (existing) {
        Object.assign(existing, { traffic: Math.max(existing.traffic || 0, t.traffic), trafficLabel: t.trafficLabel || existing.trafficLabel, rank: t.rank || existing.rank, score: Math.max(existing.score || 0, t.score), lastSeenAt: now });
        existing.sources = uniqSources([...existing.sources, ...t.sources.map(({ title, url, source }) => ({ title, url, source }))]).slice(0, 12);
        run.updated++;
      } else fresh.push(t);
    }

    const toWrite = fresh.slice(0, cfg.MAX_ARTICLES_PER_RUN);
    for (const t of toWrite) {
      try {
        if (t.sources.length < 3) t.sources = uniqSources([...t.sources, ...(await feeds.searchNews(t.keyword))]);
        const art = await ai.writeArticle(t);
        let slug = slugify(art.title.replace(/^why is\s+/i, '').replace(/\btrending( today)?\b/i, '')) || slugify(t.keyword);
        if (db.articles.some((a) => a.slug === slug)) slug += '-' + Date.now().toString(36).slice(-4);
        const autoPublish = db.settings.autoPublish && !(art.confidence === 'low' && !art.brief && art.writer !== 'brief');
        db.articles.unshift({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
          slug, key: t.key, keyword: t.keyword, ...art,
          sources: t.sources.slice(0, 12).map(({ title, url, source }) => ({ title, url, source })),
          traffic: t.traffic, trafficLabel: t.trafficLabel, rank: t.rank, score: t.score,
          fromTrends: t.fromTrends, fromNews: t.fromNews,
          status: autoPublish ? 'published' : 'draft',
          createdAt: now, updatedAt: now, lastSeenAt: now, publishedAt: autoPublish ? now : null,
        });
        run.created++;
        log(run, `${autoPublish ? 'published' : 'queued'} [${art.category}] ${art.title}`);
      } catch (e) {
        run.errors.push(`write "${t.keyword}": ${e.message}`);
        log(run, `failed "${t.keyword}": ${e.message}`);
      }
    }

    // keep the DB lean
    if (db.articles.length > 1500) db.articles = db.articles.slice(0, 1500);
    lastStatus = { state: 'ok', finishedAt: new Date().toISOString(), created: run.created, updated: run.updated };
  } catch (e) {
    run.errors.push(e.message);
    log(run, 'ERROR ' + e.message);
    lastStatus = { state: 'error', finishedAt: new Date().toISOString(), error: e.message };
  } finally {
    run.finishedAt = new Date().toISOString();
    db.runs.unshift(run);
    db.runs = db.runs.slice(0, 50);
    store.save();
    running = false;
  }
  return run;
}

let timer = null;
let nextRunAt = null;
function schedule() {
  const every = cfg.FETCH_INTERVAL_MIN * 60e3;
  clearInterval(timer);
  nextRunAt = Date.now() + every;
  timer = setInterval(() => { nextRunAt = Date.now() + every; run({ reason: 'schedule' }); }, every);
}

const status = () => ({ ...lastStatus, running, nextRunAt: nextRunAt && new Date(nextRunAt).toISOString(), intervalMin: cfg.FETCH_INTERVAL_MIN, aiWriter: ai.activeProvider() });

module.exports = { run, schedule, status, slugify, keyOf, clusterNews };
