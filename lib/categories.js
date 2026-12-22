// Content buckets and a keyword classifier used when AI is off (and as a cross-check when it's on).
const CATEGORIES = [
  { id: 'india', name: 'India Now', short: 'India', icon: '🇮🇳', color: '#ff7a1a', blurb: 'Politics, policy, weather and the stories moving the country' },
  { id: 'sports', name: 'Cricket & Sports', short: 'Sports', icon: '🏏', color: '#16c47f', blurb: 'Match days, squads, scores and tournaments' },
  { id: 'markets', name: 'Markets & Money', short: 'Money', icon: '📈', color: '#f5b301', blurb: 'Stocks, IPOs, gold, rupee and personal finance' },
  { id: 'tech', name: 'Tech & AI', short: 'Tech', icon: '🤖', color: '#4f7cff', blurb: 'AI, phones, launches, apps and gadgets' },
  { id: 'entertainment', name: 'Entertainment & OTT', short: 'Showbiz', icon: '🎬', color: '#ff3d7f', blurb: 'Films, OTT drops, music and celebrities' },
  { id: 'education', name: 'Exams & Jobs', short: 'Exams', icon: '🎓', color: '#9b5cff', blurb: 'Results, admit cards, admissions and recruitment' },
  { id: 'lifestyle', name: 'Health & Lifestyle', short: 'Life', icon: '🌿', color: '#00b3a4', blurb: 'Health, food, travel, festivals and fashion' },
  { id: 'world', name: 'World', short: 'World', icon: '🌍', color: '#3aa0ff', blurb: 'Global events that matter to India' },
  { id: 'science', name: 'Science & Space', short: 'Science', icon: '🚀', color: '#7c5cff', blurb: 'ISRO, space, climate and discoveries' },
];

const KEYWORDS = {
  sports: ['cricket', 'ipl', 'odi', 't20', 'test match', 'bcci', 'icc', 'kohli', 'rohit', 'bumrah', 'gill', 'dhoni', 'vs', ' v ', 'football', 'fifa', 'isl', 'premier league', 'kabaddi', 'hockey', 'badminton', 'tennis', 'olympic', 'match', 'squad', 'wicket', 'innings', 'tournament', 'neeraj', 'chess', 'f1', 'grand prix', 'wpl', 'ranji', 'world cup', 'score', 'live score', 'real madrid', 'barcelona', 'manchester', 'liverpool', 'arsenal', 'chelsea'],
  markets: ['sensex', 'nifty', 'stock', 'share price', 'shares', 'ipo', 'gmp', 'gold', 'silver', 'rupee', 'rbi', 'repo', 'inflation', 'gdp', 'mutual fund', 'sip', 'tax', 'gst', 'income tax', 'budget', 'bank', 'loan', 'emi', 'crypto', 'bitcoin', 'dividend', 'results q', 'quarterly', 'profit', 'sebi', 'petrol price', 'fd rate', 'adani', 'reliance', 'tata', 'infosys', 'hdfc', 'market', 'bse', 'nse', 'fii', 'upi', 'pf', 'epfo'],
  tech: ['ai', 'chatgpt', 'openai', 'gemini', 'claude', 'iphone', 'apple', 'samsung', 'galaxy', 'pixel', 'oneplus', 'xiaomi', 'redmi', 'vivo', 'oppo', 'realme', 'launch', 'smartphone', 'android', 'ios', 'whatsapp', 'instagram', 'google', 'microsoft', 'meta', 'nvidia', 'chip', '5g', 'jio', 'airtel', 'app', 'update', 'tesla', 'ev', 'electric', 'laptop', 'gadget', 'x.com', 'elon musk', 'starlink', 'outage', 'down'],
  entertainment: ['movie', 'film', 'box office', 'trailer', 'teaser', 'netflix', 'prime video', 'hotstar', 'jiocinema', 'ott', 'web series', 'season', 'bollywood', 'tollywood', 'actor', 'actress', 'song', 'album', 'concert', 'bigg boss', 'kbc', 'award', 'oscar', 'grammy', 'celebrity', 'wedding', 'release date', 'review', 'collection', 'shah rukh', 'salman', 'deepika', 'ranbir', 'allu arjun', 'prabhas', 'pushpa', 'taylor swift', 'k-drama', 'anime'],
  education: ['result', 'admit card', 'exam', 'cbse', 'icse', 'jee', 'neet', 'cuet', 'upsc', 'ssc', 'gate', 'cat ', 'board', 'merit list', 'answer key', 'cut off', 'cutoff', 'recruitment', 'vacancy', 'notification', 'syllabus', 'admission', 'university', 'scholarship', 'rrb', 'ibps', 'sbi po', 'school holiday', 'date sheet'],
  lifestyle: ['health', 'diet', 'recipe', 'food', 'travel', 'festival', 'diwali', 'holi', 'eid', 'christmas', 'navratri', 'puja', 'fashion', 'skincare', 'yoga', 'fitness', 'virus', 'disease', 'hospital', 'covid', 'dengue', 'wellness', 'horoscope', 'rashifal', 'panchang', 'muhurat', 'wishes', 'quotes', 'shubh'],
  world: ['us ', 'usa', 'america', 'trump', 'biden', 'china', 'pakistan', 'russia', 'ukraine', 'israel', 'gaza', 'iran', 'uk ', 'britain', 'nepal', 'bangladesh', 'sri lanka', 'un ', 'nato', 'election us', 'dubai', 'canada', 'australia pm', 'europe', 'japan', 'korea'],
  science: ['isro', 'nasa', 'space', 'chandrayaan', 'gaganyaan', 'aditya', 'satellite', 'rocket', 'launch vehicle', 'asteroid', 'eclipse', 'meteor', 'moon', 'mars', 'comet', 'earthquake', 'climate', 'study finds', 'scientists', 'research', 'spacex', 'telescope', 'aurora'],
  india: ['modi', 'pm ', 'bjp', 'congress', 'aap', 'lok sabha', 'rajya sabha', 'parliament', 'supreme court', 'high court', 'election', 'chief minister', 'cm ', 'government', 'scheme', 'yojana', 'weather', 'imd', 'rain', 'monsoon', 'cyclone', 'aqi', 'pollution', 'delhi', 'mumbai', 'bengaluru', 'kolkata', 'chennai', 'hyderabad', 'railway', 'train', 'accident', 'police', 'holiday', 'bank holiday', 'ration', 'aadhaar', 'pan card'],
};

// primary = the trend keyword / headline (weighted 3x); context = related headlines
function score(text) {
  const t = ' ' + String(text).toLowerCase().replace(/[^a-z0-9.\s-]/g, ' ') + ' ';
  const out = {};
  for (const [cat, words] of Object.entries(KEYWORDS)) {
    let s = 0;
    for (const w of words) {
      const needle = w.length <= 3 && !w.includes(' ') ? ` ${w} ` : w;
      if (t.includes(needle)) s += w.length > 6 ? 2 : 1;
    }
    out[cat] = cat === 'india' ? s * 0.6 : s; // "India" is the catch-all bucket, so it needs stronger evidence
  }
  return out;
}

function classify(primary, hint, context = '') {
  const a = score(primary), b = score(context);
  const scores = {};
  for (const k of Object.keys(a)) scores[k] = a[k] * 3 + b[k];
  if (hint && scores[hint] !== undefined) scores[hint] += 2; // Google News section is a strong signal
  const best = Object.entries(scores).sort((x, y) => y[1] - x[1])[0];
  return best && best[1] > 0 ? best[0] : hint || 'india';
}

const isValid = (id) => CATEGORIES.some((c) => c.id === id);

module.exports = { CATEGORIES, classify, isValid };
