// Fetches and parses Google Trends "Trending now" RSS and Google News RSS.
// No dependencies: a tolerant regex-based RSS reader is enough for these feeds.
const fs = require('fs');
const path = require('path');
const cfg = require('./config');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36 TrendPulse/1.0';

// Google News topic sections -> our buckets
const NEWS_SECTIONS = {
  NATION: 'india',
  WORLD: 'world',
  BUSINESS: 'markets',
  TECHNOLOGY: 'tech',
  ENTERTAINMENT: 'entertainment',
  SPORTS: 'sports',
  SCIENCE: 'science',
  HEALTH: 'lifestyle',
};

const decode = (s = '') =>
  s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n))
    .replace(/&amp;/g, '&').trim();

const stripHtml = (s = '') => decode(s).replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

function tag(xml, name) {
  const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : '';
}
function tagAttr(xml, name, attr) {
  const m = xml.match(new RegExp(`<${name}\\s[^>]*${attr}="([^"]*)"`, 'i'));
  return m ? decode(m[1]) : '';
}
function blocks(xml, name) {
  return xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>[\\s\\S]*?</${name}>`, 'gi')) || [];
}

async function fetchText(url, fixture) {
  if (cfg.MOCK_FEEDS && fixture) {
    return fs.readFileSync(path.join(cfg.ROOT, 'fixtures', fixture), 'utf8');
  }
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20000);
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/rss+xml,text/xml,*/*' }, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
    return await res.text();
  } finally { clearTimeout(timer); }
}

// "200K+" -> 200000, "2M+" -> 2000000, "1,000+" -> 1000
function parseTraffic(s = '') {
  const m = String(s).replace(/,/g, '').match(/([\d.]+)\s*([KkMm]?)/);
  if (!m) return 0;
  const n = parseFloat(m[1]);
  return Math.round(m[2].toLowerCase() === 'm' ? n * 1e6 : m[2].toLowerCase() === 'k' ? n * 1e3 : n);
}

// ---------- Google Trends ----------
async function fetchTrends() {
  const url = `https://trends.google.com/trending/rss?geo=${cfg.GEO}`;
  const xml = await fetchText(url, 'trends.xml');
  return blocks(xml, 'item').map((it, i) => {
    const news = blocks(it, 'ht:news_item').map((n) => ({
      title: tag(n, 'ht:news_item_title'),
      url: tag(n, 'ht:news_item_url'),
      source: tag(n, 'ht:news_item_source'),
      snippet: stripHtml(tag(n, 'ht:news_item_snippet')),
    })).filter((n) => n.title);
    const trafficLabel = tag(it, 'ht:approx_traffic');
    return {
      keyword: tag(it, 'title'),
      trafficLabel,
      traffic: parseTraffic(trafficLabel),
      pubDate: new Date(tag(it, 'pubDate') || Date.now()).toISOString(),
      rank: i + 1,
      news,
    };
  }).filter((t) => t.keyword);
}

// ---------- Google News ----------
const newsBase = () => `hl=${cfg.NEWS_LANG}&gl=${cfg.NEWS_COUNTRY}&ceid=${cfg.NEWS_COUNTRY}:${cfg.NEWS_LANG.split('-')[0]}`;

function parseNews(xml, section) {
  return blocks(xml, 'item').map((it) => {
    let title = tag(it, 'title');
    const source = tag(it, 'source') || '';
    if (source && title.endsWith(' - ' + source)) title = title.slice(0, -(source.length + 3));
    // Google News descriptions are an HTML list of related headlines: harvest them as extra coverage
    const desc = decode(tag(it, 'description'));
    const related = [...desc.matchAll(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>(?:[\s\S]*?<font[^>]*>([\s\S]*?)<\/font>)?/gi)]
      .map((m) => ({ url: m[1], title: stripHtml(m[2]), source: stripHtml(m[3] || '') }))
      .filter((r) => r.title && r.title !== title);
    return {
      title,
      url: tag(it, 'link'),
      source,
      sourceUrl: tagAttr(it, 'source', 'url'),
      pubDate: new Date(tag(it, 'pubDate') || Date.now()).toISOString(),
      section,
      bucket: NEWS_SECTIONS[section] || null,
      related: related.slice(0, 4),
    };
  }).filter((n) => n.title);
}

async function fetchTopNews() {
  const xml = await fetchText(`https://news.google.com/rss?${newsBase()}`, 'news-top.xml');
  return parseNews(xml, 'TOP');
}

async function fetchSection(section) {
  const url = `https://news.google.com/rss/headlines/section/topic/${section}?${newsBase()}`;
  const xml = await fetchText(url, `news-${section.toLowerCase()}.xml`);
  return parseNews(xml, section);
}

async function searchNews(query) {
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(query + ' when:1d')}&${newsBase()}`;
  try {
    const xml = await fetchText(url, cfg.MOCK_FEEDS ? 'news-search.xml' : null);
    return parseNews(xml, 'SEARCH').slice(0, 6);
  } catch { return []; }
}

async function fetchAllNews() {
  const results = await Promise.allSettled([fetchTopNews(), ...Object.keys(NEWS_SECTIONS).map(fetchSection)]);
  const items = [];
  const errors = [];
  results.forEach((r) => (r.status === 'fulfilled' ? items.push(...r.value) : errors.push(r.reason.message)));
  return { items, errors };
}

module.exports = { fetchTrends, fetchAllNews, searchNews, parseTraffic, stripHtml, NEWS_SECTIONS };
