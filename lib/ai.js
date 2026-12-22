// AI writer: turns a trending topic + its news coverage into an original explainer.
// Providers: Anthropic, OpenAI, Gemini. With no key, a structured "quick brief" is built instead.
const cfg = require('./config');
const { CATEGORIES, isValid } = require('./categories');

function activeProvider() {
  const p = cfg.AI_PROVIDER.toLowerCase();
  if (p === 'anthropic' && cfg.ANTHROPIC_API_KEY) return 'anthropic';
  if (p === 'openai' && cfg.OPENAI_API_KEY) return 'openai';
  if (p === 'gemini' && cfg.GEMINI_API_KEY) return 'gemini';
  return 'none';
}

const SYSTEM = `You are the senior explainer editor at ${cfg.SITE_NAME}, an Indian site that explains why things are trending on Google.
Rules:
- Use ONLY the facts in the provided headlines and snippets. Never invent numbers, quotes, dates, scores or names.
- If the facts are thin, say what is known and what is not yet confirmed. Do not speculate.
- Write fully original prose in clear Indian English. Never copy a headline or sentence verbatim.
- No clickbait, no sensational claims, no medical/financial advice; add a neutral "what to watch" angle instead.
- Respond with a single JSON object and nothing else.`;

function buildPrompt(topic) {
  const cats = CATEGORIES.map((c) => `${c.id} (${c.name})`).join(', ');
  const coverage = topic.sources.slice(0, 10).map((s, i) => `${i + 1}. [${s.source || 'Unknown'}] ${s.title}${s.snippet ? ' — ' + s.snippet : ''}`).join('\n');
  return `Trending topic: "${topic.keyword}"
Google search interest: ${topic.trafficLabel || 'n/a'} searches in the last 24 hours (rank #${topic.rank || '-'} in ${cfg.GEO})
Suggested category: ${topic.category}
News coverage (headlines and snippets):
${coverage || '(no coverage found)'}

Return JSON with exactly these keys:
{
 "title": "SEO-friendly explainer headline, max 80 chars, e.g. 'Why is X trending today? ...'",
 "dek": "one-sentence summary, max 160 chars (used as meta description)",
 "category": "one of: ${cats}",
 "whyTrending": "2-3 sentences on why people are searching for this right now",
 "whatHappened": "a 120-200 word original summary of the developments, using only the facts above",
 "keyFacts": ["4-6 short factual bullet points"],
 "whatItMeans": "2-4 sentences on why it matters to readers in India and what to watch next",
 "faqs": [{"q": "question people search", "a": "short answer from the facts"}, 3 items],
 "tags": ["3-6 lowercase tags"],
 "sentiment": "positive | neutral | negative",
 "confidence": "high | medium | low (how well the sources support the summary)"
}`;
}

async function postJSON(url, headers, body) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 60000);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) throw new Error(`AI HTTP ${res.status}: ${text.slice(0, 300)}`);
    return JSON.parse(text);
  } finally { clearTimeout(timer); }
}

async function callModel(prompt) {
  const provider = activeProvider();
  if (provider === 'anthropic') {
    const r = await postJSON('https://api.anthropic.com/v1/messages',
      { 'x-api-key': cfg.ANTHROPIC_API_KEY, 'anthropic-version': '2023-06-01' },
      { model: cfg.ANTHROPIC_MODEL, max_tokens: 1800, system: SYSTEM, messages: [{ role: 'user', content: prompt }] });
    return r.content.map((c) => c.text || '').join('');
  }
  if (provider === 'openai') {
    const r = await postJSON('https://api.openai.com/v1/chat/completions',
      { authorization: `Bearer ${cfg.OPENAI_API_KEY}` },
      { model: cfg.OPENAI_MODEL, response_format: { type: 'json_object' }, messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: prompt }] });
    return r.choices[0].message.content;
  }
  if (provider === 'gemini') {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${cfg.GEMINI_MODEL}:generateContent?key=${cfg.GEMINI_API_KEY}`;
    const r = await postJSON(url, {}, {
      systemInstruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: { responseMimeType: 'application/json' },
    });
    return r.candidates[0].content.parts.map((p) => p.text).join('');
  }
  throw new Error('No AI provider configured');
}

function extractJSON(text) {
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end === -1) throw new Error('AI returned no JSON');
  return JSON.parse(text.slice(start, end + 1));
}

const clip = (s, n) => (s && s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s || '');

function normalise(ai, topic) {
  return {
    title: clip(ai.title || `Why is ${topic.keyword} trending today?`, 110),
    dek: clip(ai.dek || '', 200),
    category: isValid(ai.category) ? ai.category : topic.category,
    whyTrending: ai.whyTrending || '',
    whatHappened: ai.whatHappened || '',
    keyFacts: Array.isArray(ai.keyFacts) ? ai.keyFacts.slice(0, 6).map(String) : [],
    whatItMeans: ai.whatItMeans || '',
    faqs: Array.isArray(ai.faqs) ? ai.faqs.filter((f) => f && f.q && f.a).slice(0, 4) : [],
    tags: Array.isArray(ai.tags) ? ai.tags.slice(0, 6).map((t) => String(t).toLowerCase()) : [],
    sentiment: ['positive', 'neutral', 'negative'].includes(ai.sentiment) ? ai.sentiment : 'neutral',
    confidence: ['high', 'medium', 'low'].includes(ai.confidence) ? ai.confidence : 'medium',
  };
}

// Fallback when no AI key: a factual brief assembled from the feed data (no invented prose).
function quickBrief(topic) {
  const srcs = topic.sources.slice(0, 6);
  const outlets = [...new Set(srcs.map((s) => s.source).filter(Boolean))];
  const lead = srcs[0];
  const traffic = topic.trafficLabel ? `${topic.trafficLabel} Google searches` : 'a surge of searches';
  return {
    title: clip(topic.fromTrends ? `Why is "${topic.keyword}" trending today?` : topic.keyword, 110),
    dek: clip(lead ? `${lead.title} — the latest on ${topic.keyword} from ${outlets.slice(0, 3).join(', ') || 'news outlets'}.` : `${topic.keyword} is trending in India.`, 200),
    category: topic.category,
    whyTrending: topic.fromTrends
      ? `"${topic.keyword}" drew ${traffic} in India over the last day, ranking #${topic.rank} on Google Trends. ${outlets.length ? `It is being covered by ${outlets.slice(0, 4).join(', ')}.` : ''}`
      : `This story is being covered by ${outlets.length} outlet${outlets.length === 1 ? '' : 's'}${outlets.length ? ` including ${outlets.slice(0, 3).join(', ')}` : ''}.`,
    whatHappened: '',
    keyFacts: srcs.map((s) => `${s.title}${s.source ? ` (${s.source})` : ''}`),
    whatItMeans: '',
    faqs: [],
    tags: topic.keyword.toLowerCase().split(/\s+/).filter((w) => w.length > 2).slice(0, 4),
    sentiment: 'neutral',
    confidence: 'low',
    brief: true,
  };
}

async function writeArticle(topic) {
  if (activeProvider() === 'none') return { ...quickBrief(topic), writer: 'brief' };
  const text = await callModel(buildPrompt(topic));
  return { ...normalise(extractJSON(text), topic), writer: activeProvider() };
}

module.exports = { writeArticle, activeProvider, quickBrief };
