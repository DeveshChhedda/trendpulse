// Tiny JSON-file database with atomic, debounced writes.
const fs = require('fs');
const path = require('path');
const { DATA_DIR, AUTO_PUBLISH } = require('./config');

const DB_FILE = path.join(DATA_DIR, 'db.json');
const SEED_FILE = path.join(DATA_DIR, 'seed.json');

const EMPTY = () => ({
  articles: [],        // published + draft + rejected explainer articles
  trends: [],          // latest Google Trends snapshot (ranked)
  trendHistory: {},    // key -> [{t, traffic, rank}] for sparklines
  runs: [],            // pipeline run log
  views: {},           // slug -> count
  dailyViews: {},      // YYYY-MM-DD -> count
  subscribers: [],
  settings: { autoPublish: AUTO_PUBLISH },
  demo: false,
});

let db;
let saveTimer = null;

function load() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try { db = { ...EMPTY(), ...JSON.parse(fs.readFileSync(DB_FILE, 'utf8')) }; return db; }
    catch (e) { console.error('[store] db.json unreadable, starting fresh:', e.message); }
  }
  db = EMPTY();
  if (fs.existsSync(SEED_FILE)) {
    const seed = JSON.parse(fs.readFileSync(SEED_FILE, 'utf8'));
    // shift demo timestamps so the sample content looks fresh whenever it is first loaded
    const newest = Math.max(...seed.articles.map((a) => new Date(a.lastSeenAt).getTime()));
    const shift = Date.now() - newest;
    const move = (d) => (d ? new Date(new Date(d).getTime() + shift).toISOString() : d);
    for (const a of seed.articles) for (const k of ['createdAt', 'updatedAt', 'lastSeenAt', 'publishedAt']) a[k] = move(a[k]);
    for (const t of seed.trends) { t.pubDate = move(t.pubDate); t.fetchedAt = move(t.fetchedAt); }
    Object.assign(db, seed, { demo: true });
    console.log(`[store] loaded ${db.articles.length} demo articles from seed.json`);
  }
  saveNow();
  return db;
}

function saveNow() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(saveNow, 400);
}

const get = () => db || load();

function clearDemo() {
  if (!db.demo) return;
  db.articles = db.articles.filter((a) => !a.demo);
  db.trends = [];
  db.trendHistory = {};
  db.views = {}; // demo read counts are fake
  db.demo = false;
}

module.exports = { load, get, save, saveNow, clearDemo };
