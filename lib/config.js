// Loads settings from .env (no dependencies) with sensible defaults.
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq === -1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) val = val.slice(1, -1);
    if (process.env[key] === undefined) process.env[key] = val;
  }
}
loadEnvFile(path.join(ROOT, '.env'));

const env = (k, d) => (process.env[k] !== undefined && process.env[k] !== '' ? process.env[k] : d);
const bool = (k, d) => String(env(k, d)).toLowerCase() === 'true';
const num = (k, d) => Number(env(k, d));

module.exports = {
  ROOT,
  DATA_DIR: path.join(ROOT, 'data'),
  PUBLIC_DIR: path.join(ROOT, 'public'),

  PORT: num('PORT', 3000),
  SITE_NAME: env('SITE_NAME', 'TrendPulse'),
  SITE_URL: env('SITE_URL', 'http://localhost:3000').replace(/\/$/, ''),
  SITE_TAGLINE: env('SITE_TAGLINE', 'What India is searching for, explained'),

  // Feeds
  GEO: env('GEO', 'IN'),
  NEWS_LANG: env('NEWS_LANG', 'en-IN'),
  NEWS_COUNTRY: env('NEWS_COUNTRY', 'IN'),
  FETCH_INTERVAL_MIN: num('FETCH_INTERVAL_MIN', 30),
  RUN_ON_START: bool('RUN_ON_START', 'true'),
  MOCK_FEEDS: bool('MOCK_FEEDS', 'false'), // use fixture XML instead of live Google feeds

  // AI writer
  AI_PROVIDER: env('AI_PROVIDER', 'none'), // anthropic | openai | gemini | none
  ANTHROPIC_API_KEY: env('ANTHROPIC_API_KEY', ''),
  ANTHROPIC_MODEL: env('ANTHROPIC_MODEL', 'claude-haiku-5-5'),
  OPENAI_API_KEY: env('OPENAI_API_KEY', ''),
  OPENAI_MODEL: env('OPENAI_MODEL', 'gpt-4o-mini'),
  GEMINI_API_KEY: env('GEMINI_API_KEY', ''),
  GEMINI_MODEL: env('GEMINI_MODEL', 'gemini-2.0-flash'),
  MAX_ARTICLES_PER_RUN: num('MAX_ARTICLES_PER_RUN', 8),

  // Publishing
  AUTO_PUBLISH: bool('AUTO_PUBLISH', 'true'), // false = drafts wait for approval in /admin
  ADMIN_PASSWORD: env('ADMIN_PASSWORD', 'changeme'),

  // Monetisation
  ADSENSE_CLIENT: env('ADSENSE_CLIENT', ''), // e.g. ca-pub-1234567890123456
  ADSENSE_SLOTS: {
    header: env('ADSENSE_SLOT_HEADER', ''),
    sidebar: env('ADSENSE_SLOT_SIDEBAR', ''),
    infeed: env('ADSENSE_SLOT_INFEED', ''),
    article: env('ADSENSE_SLOT_ARTICLE', ''),
    games: env('ADSENSE_SLOT_GAMES', ''),
  },
  RPM_ASSUMPTIONS: [30, 60, 100],

  // Analytics + static hosting (GitHub Pages)
  GA_ID: env('GA_ID', ''),                 // Google Analytics 4 measurement ID, e.g. G-XXXXXXX
  NEWSLETTER_URL: env('NEWSLETTER_URL', ''), // static mode: link to a Google Form / Substack signup
  BASE_PATH: env('BASE_PATH', '').replace(/\/$/, ''), // e.g. /trendpulse when served from user.github.io/trendpulse
  STATIC: bool('STATIC', 'false'),
};
