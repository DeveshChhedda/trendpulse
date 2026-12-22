// Builds data/seed.json: demo content shown until the first successful live fetch replaces it.
// Everything here is illustrative sample copy (no real events), flagged demo:true in the UI.
const fs = require('fs');
const path = require('path');
const { slugify, keyOf } = require('../lib/pipeline');

const S = (title, source) => ({ title, url: 'https://example.com/', source });
const now = Date.now();
const iso = (hAgo) => new Date(now - hAgo * 3600e3).toISOString();

const items = [
  ['india vs australia', 'sports', '1M+', 'Why is India vs Australia trending today? Match-day guide',
    'A big-ticket India–Australia fixture has sent searches for squads, pitch and live scores soaring.',
    'Match days between India and Australia reliably top Google Trends in India. Fans search for the toss, playing XI, pitch report and live score in the hours before the first ball.',
    'Searches typically spike in three waves: the night before (squad and weather), an hour before the toss (playing XI and pitch), and during the innings (live score, highlights). In this demo story, the fixture is a knockout game, so interest is national rather than regional. Coverage across sports outlets focuses on team combinations, the condition of the surface and how dew could affect a chase under lights. Broadcast and streaming platforms also see a surge in interest as viewers look for where to watch.',
    ['Interest builds across the day and peaks around the toss', 'Playing XI and pitch report are the most-searched follow-ups', 'Dew and weather are frequent talking points for evening games', 'Streaming and TV listings get a parallel spike'],
    'For readers, the practical questions are when the match starts, where to watch and who is playing. Watch for the toss decision and any late team changes, which usually trigger a second wave of searches.',
    [['What time does the match start?', 'Check the official tournament schedule; day-night games in India usually start in the afternoon IST.'], ['Where can I watch it live?', 'Live rights holders publish streaming and TV details before every match.']], 1.5],
  ['gold rate today', 'markets', '500K+', 'Gold rate today: what is moving prices this week',
    'Gold searches are up as buyers track daily rates ahead of the wedding season.',
    'Gold is one of India\'s most consistently searched money topics. Daily rate checks spike when prices move sharply or when festivals and weddings approach.',
    'Domestic gold prices follow international prices, converted at the rupee–dollar rate, plus import duty and local taxes. That means a weaker rupee can push Indian prices up even when global gold is flat. Jewellers in different cities quote slightly different rates because of local levies and making charges. In this demo story, interest is being driven by the start of the wedding season, when households compare 22-carat and 24-carat prices across cities before buying.',
    ['Indian gold prices = global price × USD/INR + duties and taxes', '22K is used for jewellery, 24K for coins and bars', 'City-wise rates differ slightly because of local charges', 'Wedding and festival seasons drive search spikes'],
    'If you are buying, compare the per-gram rate and the making charge separately, and ask for a hallmark. Watch the rupee and global cues for the direction of prices over the next few days.',
    [['Why is gold cheaper in some cities?', 'Local taxes, transport and jeweller margins vary, so quoted rates differ slightly.'], ['What is the difference between 22K and 24K?', '24K is about 99.9% pure; 22K is about 91.6% pure and is harder, so it is used for jewellery.']], 3],
  ['ai smartphone launch', 'tech', '200K+', 'Why AI smartphones are trending: what the new features actually do',
    'A wave of phone launches is pushing "AI phone" into India\'s top searches. Here is what that means.',
    'New flagship phones are being marketed around on-device AI, and Indian buyers are searching to understand what is genuinely new.',
    'Most "AI phone" features fall into a few groups: photo editing (removing objects, improving low-light shots), text tools (summaries, translation, writing help) and assistants that can act across apps. Some features run on the phone\'s own chip, which is faster and more private; others call the cloud. In this demo story, a launch event has prompted searches for price, availability and whether the AI tools work in Indian languages, which is a deciding factor for many buyers.',
    ['AI features cluster into camera, text and assistant tools', 'On-device processing is faster and keeps data local', 'Indian-language support is a key buyer question', 'Price and sale date are the top follow-up searches'],
    'Before upgrading, check which AI features are available in India and in your language, and whether any require a subscription after a trial period.',
    [['Do AI features need internet?', 'Some run on the phone itself; others need a connection to cloud servers.'], ['Are AI features free?', 'Many are bundled; some brands may move advanced features to paid plans later.']], 4],
  ['board exam date sheet', 'education', '200K+', 'Board exam date sheet: how to download it and plan revision',
    'Students and parents are searching for the board exam timetable. Here is how to find the official version.',
    'Every winter, board exam timetables become one of the most-searched education topics as students plan their revision.',
    'Boards publish date sheets as PDFs on their official websites, usually class-wise and stream-wise. Unofficial copies circulate on social media and are sometimes outdated or fake, so students are advised to rely only on the board\'s site. The date sheet lists the subject, date and time of each exam, along with instructions such as reporting time. In this demo story, the release has triggered searches for subject gaps, practical exam dates and admit card timelines.',
    ['Download the date sheet only from the official board website', 'Check reporting time, not just exam start time', 'Note gaps between subjects to plan revision', 'Admit cards are typically issued through schools'],
    'Pin the official PDF, build a revision plan around the gaps, and watch for admit card and practical exam notices, which usually follow.',
    [['Where do I download the date sheet?', 'From the board\'s official website, under the latest announcements section.'], ['Is the timetable final?', 'Boards may revise dates; check the website for any updated notice.']], 6],
  ['ott releases this week', 'entertainment', '100K+', 'OTT releases this week: why the weekend watchlist is trending',
    'Viewers are searching for what is new on streaming platforms this Friday.',
    'Friday drops on Netflix, Prime Video, JioHotstar and others drive a weekly spike in "OTT releases this week" searches.',
    'Streaming platforms cluster new films and series on Thursday nights and Fridays, and viewers search for a single list across services. Theatrical films that arrive on OTT a few weeks after release usually draw the biggest interest. In this demo story, a mix of a thriller series, a family drama and a regional-language hit has pushed the query up, with follow-up searches for cast, runtime and language options.',
    ['New titles cluster on Thursday nights and Fridays', 'Films arriving after a theatrical run draw the most interest', 'Regional-language releases increasingly lead searches', 'Viewers search for cast, runtime and dubbing options'],
    'A single weekly watchlist saves time across platforms. Look out for mid-week surprise drops, which can trend just as strongly.',
    [['When do new OTT shows release?', 'Most land on Thursday night or Friday, though platforms sometimes drop titles mid-week.']], 8],
  ['delhi aqi', 'india', '100K+', 'Delhi AQI today: what the numbers mean and what changes',
    'Air quality searches climb as winter smog returns to Delhi-NCR.',
    'When Delhi\'s Air Quality Index crosses into "very poor" or "severe", searches for AQI, school closures and GRAP restrictions spike sharply.',
    'The AQI is a 0–500 scale built from pollutants such as PM2.5, PM10 and nitrogen dioxide. Readings above 300 are "very poor" and above 400 "severe". The Graded Response Action Plan (GRAP) sets out steps for each level, from dust controls to curbs on construction and certain vehicles. In this demo story, stagnant winter winds and low temperatures are trapping pollutants, and residents are searching for health advice and which restrictions apply.',
    ['AQI above 300 is very poor; above 400 is severe', 'GRAP restrictions escalate in stages with the AQI', 'Winter inversion traps pollutants near the ground', 'Schools may shift to hybrid classes at high levels'],
    'Check live AQI from official monitoring stations, limit outdoor activity on bad days, and follow official notices for any change in school or traffic rules.',
    [['What is a safe AQI level?', 'Readings of 0–50 are "good" and 51–100 "satisfactory" on India\'s national scale.'], ['What is GRAP?', 'A staged plan of anti-pollution measures that kicks in as AQI worsens.']], 2],
  ['upcoming ipo', 'markets', '100K+', 'Upcoming IPOs this week: how to read GMP, dates and lot sizes',
    'Retail investors are searching for new issues opening this week and their grey market premium.',
    'IPO weeks with several mainboard issues push "upcoming IPO" and "GMP" into the top searches.',
    'An IPO listing shows the price band, lot size, subscription dates, allotment date and listing date. Grey market premium (GMP) is an unofficial indicator of expected listing gains and is not regulated, so it can swing sharply. In this demo story, three issues opening in the same week have led investors to compare subscription status across retail, HNI and institutional categories, which is published daily by the exchanges.',
    ['Check price band, lot size and key dates first', 'GMP is unofficial and can change quickly', 'Subscription data by category is published daily', 'Allotment is by lottery when retail is oversubscribed'],
    'This is information, not investment advice. Read the offer document, check the company\'s financials and treat GMP as sentiment rather than a forecast.',
    [['What is GMP?', 'Grey market premium: the unofficial premium at which IPO shares trade before listing.'], ['How is allotment decided?', 'For oversubscribed retail portions, allotment is generally by lottery.']], 10],
  ['isro mission', 'science', '50K+', 'ISRO mission explained: what the next launch will do',
    'Space fans are searching for launch time, live stream and mission goals.',
    'ISRO launches regularly trend in India, especially when they carry a new satellite or test a new capability.',
    'A launch notice usually lists the rocket, the payload, the target orbit and the launch window from Sriharikota. Earth-observation satellites help with mapping, agriculture and disaster response; communication satellites support broadcasting and connectivity. In this demo story, interest is focused on the live stream timing and what the payload will study once in orbit.',
    ['Launches take place from Sriharikota in Andhra Pradesh', 'The launch window can shift with weather or technical checks', 'Earth-observation data supports farming and disaster response', 'ISRO streams launches live on its official channels'],
    'Follow ISRO\'s official channels for the confirmed time; windows can move at short notice.',
    [['Where can I watch the launch?', 'ISRO streams launches live on its official website and social channels.']], 12],
  ['christmas holidays', 'lifestyle', '50K+', 'Christmas holidays: school breaks, bank holidays and travel rush',
    'Families are searching for winter break dates and holiday travel tips.',
    'December brings a cluster of searches around Christmas: school winter breaks, bank holidays, travel bookings and celebrations.',
    'School winter breaks vary by state and board, so parents search for local notices. Banks follow a state-wise holiday list, which matters for anyone planning transactions. Railways and airlines see a jump in bookings, and searches for special trains rise. In this demo story, the combined effect of all three has pushed "Christmas holidays" into the top trends.',
    ['Winter break dates differ by state and school board', 'Bank holidays follow a state-wise list', 'Special trains and fares are announced for the rush', 'Celebration and recipe searches rise in the same week'],
    'Check your school\'s and state\'s official notices for dates, and book travel early.',
    [['Are banks closed on Christmas?', 'Christmas is a bank holiday in most states; check your state\'s holiday list.']], 14],
  ['premier league', 'sports', '50K+', 'Premier League: why the title race is trending in India',
    'Indian football fans are searching for the table, fixtures and weekend results.',
    'The Premier League has a large Indian following, and weekend results regularly trend late at night IST.',
    'Interest peaks around big fixtures between top clubs and after upsets that change the table. Indian viewers search for kick-off time in IST, streaming options and highlights. In this demo story, a tight race at the top has kept the table and fixture list among the most searched football topics.',
    ['Evening and late-night IST kick-offs drive searches', 'Big fixtures and upsets cause the sharpest spikes', 'Table and fixtures are the top follow-ups', 'Highlights searches peak the next morning'],
    'Keep an eye on the fixture list for clashes between the top four, which tend to swing the race.',
    [['What time are Premier League matches in India?', 'Most kick off between evening and late night IST.']], 16],
  ['upi new rules', 'markets', '50K+', 'UPI rules: what changes for everyday payments',
    'Users are searching for how new UPI guidelines affect limits, refunds and apps.',
    'Any change to UPI rules trends quickly because almost every Indian smartphone user relies on it for payments.',
    'UPI guidelines are set by NPCI and can cover transaction limits, how quickly failed payments are reversed, how long an inactive ID stays live, and app-level features. In this demo story, users are searching to check whether limits or processes have changed for their bank or app.',
    ['UPI rules are issued by NPCI', 'Changes can cover limits, refunds and inactive IDs', 'Banks and apps roll out changes on their own timelines', 'Official circulars are the best source'],
    'Check your bank\'s or app\'s notifications and NPCI\'s official announcements rather than forwarded messages.',
    [['Who sets UPI rules?', 'The National Payments Corporation of India (NPCI), under RBI oversight.']], 18],
  ['ssc result', 'education', '50K+', 'SSC result: how to check your scorecard and cut-off',
    'Candidates are searching for the result link, merit list and cut-off marks.',
    'Recruitment results draw heavy, concentrated search traffic in the hours after they are announced.',
    'Results are published on the commission\'s official website as PDF merit lists and, in many cases, individual scorecards. Cut-off marks are listed by category. Because of the traffic surge, official sites can be slow immediately after release. In this demo story, candidates are also searching for the next stage of the process.',
    ['Results are posted only on the official website', 'Cut-offs are published category-wise', 'Sites can be slow just after release', 'The next-stage schedule usually follows'],
    'Save a copy of your scorecard and watch the official site for document verification or the next tier.',
    [['Where can I check the result?', 'On the official commission website under the results section.']], 20],
  ['new year 2027', 'lifestyle', '20K+', 'New Year 2027: plans, wishes and long weekends',
    'Searches for New Year wishes, plans and holiday dates are picking up.',
    'With the year ending, searches for New Year plans, wishes and long-weekend dates rise every day.',
    'Readers look for greeting messages to share, events in their city, travel ideas and whether January 1 is a holiday where they live. In this demo story, interest is starting early as people plan short trips around the weekend.',
    ['Wishes and greetings top the related searches', 'Local events and travel ideas follow', 'Holiday status of January 1 varies by state', 'Searches peak on December 31'],
    'Plan early for travel; prices typically rise in the final week of December.',
    [], 24],
  ['ev subsidy', 'tech', '20K+', 'EV subsidy: what buyers are searching for',
    'Prospective electric two-wheeler and car buyers want to know what incentives apply.',
    'Changes or expected changes to electric-vehicle incentives send buyers searching for eligibility and price impact.',
    'EV incentives in India can come from central schemes and from state policies, which may include purchase subsidies, road-tax waivers and registration benefits. In this demo story, buyers are comparing on-road prices with and without incentives.',
    ['Incentives can be central, state-level, or both', 'Road-tax and registration waivers matter too', 'On-road price is the real comparison', 'Dealers apply some benefits at purchase'],
    'Ask the dealer for an on-road quote that shows each incentive separately.',
    [], 26],
  ['global climate talks', 'world', '20K+', 'Climate talks: why India is watching the outcome',
    'Searches rise as world leaders gather to discuss climate finance.',
    'Global climate negotiations trend in India when finance and emission targets for developing countries are discussed.',
    'India\'s position usually focuses on climate finance from developed countries and fair timelines for emission cuts. In this demo story, interest is driven by questions on how any agreement could affect energy, jobs and costs at home.',
    ['Finance for developing countries is a central issue', 'India stresses equity in emission timelines', 'Outcomes can shape energy policy', 'Talks often run past their scheduled end'],
    'Watch the final text on finance commitments, which is the part most relevant to India.',
    [], 30],
];

const articles = items.map(([kw, cat, traffic, title, dek, why, what, facts, means, faqs, hAgo], i) => ({
  id: 'demo' + i, slug: slugify(title.replace(/^why (is|are)\s+/i, '').split(':')[0]) || 'demo-' + i,
  key: keyOf(kw), keyword: kw, title, dek, category: cat,
  whyTrending: why, whatHappened: what, keyFacts: facts, whatItMeans: means,
  faqs: faqs.map(([q, a]) => ({ q, a })), tags: kw.split(' '), sentiment: 'neutral', confidence: 'high', writer: 'demo',
  sources: [S(`${kw} — latest coverage (sample)`, 'Sample News'), S(`${kw}: what we know (sample)`, 'Demo Times'), S(`${kw} explained (sample)`, 'Example Daily')],
  traffic: parseInt(traffic) * (traffic.includes('M') ? 1e6 : 1e3), trafficLabel: traffic, rank: i + 1, score: 120 - i * 5,
  fromTrends: true, fromNews: true, status: 'published', demo: true,
  createdAt: iso(hAgo), updatedAt: iso(hAgo), lastSeenAt: iso(hAgo / 2), publishedAt: iso(hAgo),
}));

const trendHistory = {};
const trends = articles.map((a, i) => {
  trendHistory[a.key] = [...Array(12)].map((_, j) => ({ t: iso(12 - j), traffic: Math.round(a.traffic * (0.2 + 0.8 * Math.pow(j / 11, 1.5 + (i % 3) * 0.5)) * (0.9 + Math.random() * 0.2)), rank: i + 1 }));
  return { keyword: a.keyword, trafficLabel: a.trafficLabel, traffic: a.traffic, rank: i + 1, pubDate: a.createdAt, category: a.category, news: a.sources.slice(0, 2), key: a.key, fetchedAt: iso(0) };
});

const wire = {};
for (const a of articles) (wire[a.category] = wire[a.category] || []).push({ title: `${a.keyword}: sample headline from the news wire`, url: 'https://example.com/', source: 'Sample Wire', pubDate: a.createdAt });

const views = Object.fromEntries(articles.map((a, i) => [a.slug, Math.round(900 / (i + 1))]));
const dailyViews = Object.fromEntries([...Array(14)].map((_, i) => [new Date(now + 5.5 * 3600e3 - i * 864e5).toISOString().slice(0, 10), 0]));

fs.writeFileSync(path.join(__dirname, '..', 'data', 'seed.json'), JSON.stringify({ articles, trends, trendHistory, wire, wireUpdatedAt: iso(0), views, dailyViews }, null, 1));
console.log(`seed.json written: ${articles.length} demo articles`);
