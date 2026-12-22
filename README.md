# TrendPulse

An automated trending-news website. Every 30 minutes it reads **Google Trends (India)** and **Google News**, works out which topics people care about, sorts them into 9 categories, has an AI write an explainer for each ("why is it trending, what happened, what it means"), and publishes the explainers. AdSense ad slots and 9 free games are built in.

**Can't run Node.js on your computer?** Follow `SETUP-GITHUB.md`: GitHub fetches the trends every 30 minutes and hosts the site for free, so you only need a browser.

There are no dependencies to install. You need **Node.js 18 or newer** and nothing else.

## Run it

**Windows:** double-click `start.bat`.
**Mac/Linux:** `./start.sh`, or `node server.js`.

Then open http://localhost:3000. The admin panel is at http://localhost:3000/admin (the password is `ADMIN_PASSWORD` in `.env`; it starts as `changeme`).

On the first start the site shows 15 sample stories so you can see the design. The first live fetch, about 2 seconds after start, replaces them with real trends.

## Turn on full AI explainers

Without an AI key the site still runs fully automatically, but each story is a **quick brief**: the trend, its search volume and the linked headlines. To get written explainers, open `.env` and set one provider:

```
AI_PROVIDER=anthropic
ANTHROPIC_API_KEY=sk-ant-...
```

(`openai` with `OPENAI_API_KEY`, or `gemini` with `GEMINI_API_KEY`, also work.) `MAX_ARTICLES_PER_RUN` caps how many explainers are written each run. With 8 per run every 30 minutes, that is roughly 380 short API calls a day; lower it to control cost.

## How the automation works

```
Google Trends RSS ─┐
                   ├─► cluster same story across outlets ─► score ─► categorise ─► AI explainer ─► publish / review queue
Google News RSS  ──┘        (trend + news match = boost)       (search volume, rank, number of outlets)
```

* `lib/feeds.js` reads the Trends "Trending now" feed for your region, plus Google News top stories and 8 topic sections.
* `lib/pipeline.js` merges headlines from different outlets about the same story, attaches news to each trend, scores topics, updates stories it has already written, and writes new ones.
* `lib/categories.js` holds the 9 buckets and a keyword classifier. With AI on, the model also picks the category.
* `lib/ai.js` contains the writing prompt. The model is told to use only facts from the supplied headlines and never to invent numbers or quotes. Stories the model marks as low confidence wait for review even when auto-publish is on.
* Each category page also shows a **headline wire**: the latest headlines in that bucket, linked out to the publishers.
* Story images are generated covers (category colour plus the search term), so no publisher photos are copied.

## Admin panel (/admin)

* **Fetch trends now** runs the pipeline on demand. The run log shows what happened.
* **Publish new stories automatically**: turn this off to approve, edit or reject every story before it goes live.
* Page views for the last 14 days, top stories, and a **revenue estimate** at ₹30/₹60/₹100 RPM, from your real traffic.
* Newsletter subscribers, with CSV export.

## AdSense

1. Deploy to a real domain first. AdSense will not review localhost. Set `SITE_URL` to the domain.
2. Apply at adsense.google.com. The site already has the pages reviewers look for: About, Contact, Privacy policy and a cookie notice. Edit the Contact email and Privacy text in `public/app.js` (`PAGES`).
3. When approved, put your `ca-pub-...` ID in `ADSENSE_CLIENT` and create ad units for the 5 slots: header, sidebar, in-feed, in-article and games. `/ads.txt` is generated automatically.

Until then, dashed placeholder boxes show where each ad will appear.

**Approval tips.** Google's policies penalise sites that mass-produce thin or auto-generated pages. For the best chance of approval:
* Turn off auto-publish while applying, and add your own line or two to each story in the admin editor.
* Keep `MAX_ARTICLES_PER_RUN` modest.
* Use a real AI writer instead of quick briefs.

Google also requires a certified consent tool (CMP) for visitors from the EEA and UK. The built-in banner is a simple notice; turn on Google's own CMP in AdSense under Privacy & messaging.

## Games

Trend Higher-or-Lower (built from live search data), 2048, Word Guess (a new word every day), Snake, Minesweeper, Memory Match, Brick Breaker, Sky Hop and Tic-Tac-Toe (Easy and Hard). All are written from scratch in `public/games.js`. Best scores are saved in the visitor's browser.

## SEO built in

Each article has a server-rendered title, meta description, canonical URL, Open Graph tags, and NewsArticle + FAQPage structured data. The server also generates `/sitemap.xml`, `/feed.xml` (RSS) and `/robots.txt`.

## Files

```
server.js            HTTP server, API, SEO routes, scheduler
lib/                 config, feeds, pipeline, AI writer, categories, JSON store
public/              index.html, styles.css, app.js (site), admin.js, games.js
data/seed.json       sample stories shown before the first live fetch
data/db.json         your live data (created on first run; delete it to reset)
fixtures/            sample feeds for MOCK_FEEDS=true (offline testing)
```

## Deploying

Any Node host works: Render, Railway, a ₹400/month VPS, and so on. Run `node server.js` behind a process manager such as pm2, and keep the `data/` folder on persistent storage. Change `ADMIN_PASSWORD` before going live.

## Troubleshooting

* **"No data from any feed"**: the machine can't reach `trends.google.com` or `news.google.com`. Office networks and proxies sometimes block these. Try a home connection, or set `MOCK_FEEDS=true` to test with the sample feeds.
* **Start over**: stop the server, delete `data/db.json`, then start it again.
