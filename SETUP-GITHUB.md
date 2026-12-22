# Put TrendPulse live on GitHub (no Node.js on your laptop)

GitHub's servers do all the work. Every 30 minutes a GitHub Action fetches Google Trends and Google News, writes the explainers and republishes the site. You only need a web browser. Setup takes about 15 minutes.

Your site will be at `https://YOUR-USERNAME.github.io/trendpulse/` until you connect your own domain.

## 1. Create the repository

1. Sign in at https://github.com (a free account is fine).
2. Click **+** (top right), then **New repository**.
3. Name it `trendpulse`, choose **Public**, and click **Create repository**.
   *Public is needed for free GitHub Pages and unlimited Action minutes. Your API key stays private as a secret.*

## 2. Upload the files

1. On the new repo page, click **uploading an existing file**.
2. Open the unzipped `TrendPulse` folder, select **everything inside it** (including the `.github` folder), and drag it onto the page.
3. Click **Commit changes**.

**Check:** the repo should now show a `.github` folder. If it doesn't, Windows skipped it. Add it by hand:
1. Click **Add file**, then **Create new file**.
2. Type the name `.github/workflows/update.yml`.
3. Open that file from the zip in Notepad, paste its contents, and click **Commit changes**.

## 3. Turn on GitHub Pages and permissions

1. Go to **Settings**, then **Pages**. Under *Build and deployment*, set **Source** to **GitHub Actions**.
2. Go to **Settings**, then **Actions**, then **General**. Under *Workflow permissions*, choose **Read and write permissions** and click **Save**.

## 4. Add your AI key and site settings

Go to **Settings**, then **Secrets and variables**, then **Actions**.

On the **Secrets** tab, click **New repository secret**:

| Name | Value |
|---|---|
| `ANTHROPIC_API_KEY` | your key from console.anthropic.com (or `GEMINI_API_KEY` / `OPENAI_API_KEY`) |

On the **Variables** tab, click **New repository variable** for each setting you want:

| Name | Example value | What it does |
|---|---|---|
| `AI_PROVIDER` | `anthropic` | `anthropic`, `gemini` or `openai`. Leave it out for headline-only quick briefs |
| `SITE_NAME` | `TrendPulse` | the site name shown everywhere |
| `MAX_ARTICLES_PER_RUN` | `8` | new explainers per update (controls AI cost) |
| `GA_ID` | `G-XXXXXXXXXX` | Google Analytics tracking (see step 7) |
| `NEWSLETTER_URL` | a Google Form link | shows the newsletter box with a Subscribe link |
| `ADSENSE_CLIENT` | `ca-pub-123...` | after AdSense approves you |
| `ADSENSE_SLOT_HEADER` (and `_SIDEBAR`, `_INFEED`, `_ARTICLE`, `_GAMES`) | `1234567890` | your AdSense ad unit IDs |
| `CUSTOM_DOMAIN` | `whytrending.in` | after you buy a domain (see step 6) |

## 5. Run it for the first time

1. Open the **Actions** tab. If GitHub asks, click **I understand my workflows, go ahead and enable them**.
2. Click **Update TrendPulse** on the left, then **Run workflow**, then the green **Run workflow** button.
3. Wait 1–3 minutes for the green tick, then open `https://YOUR-USERNAME.github.io/trendpulse/`.

From then on it updates by itself every 30 minutes. To see what happened in each update, open `/admin` on your site (the newsroom dashboard) or the Actions tab.

## 6. Use your own domain (for example whytrending.in)

1. Buy the domain from any registrar (Cloudflare, GoDaddy, Hostinger, Namecheap).
2. In the registrar's DNS settings, add:
   * Four **A** records for `@` pointing to `185.199.108.153`, `185.199.109.153`, `185.199.110.153` and `185.199.111.153`
   * One **CNAME** record for `www` pointing to `YOUR-USERNAME.github.io`
3. On GitHub, go to **Settings**, then **Pages**, then **Custom domain**. Enter your domain and click **Save**. Tick **Enforce HTTPS** once it becomes available (DNS can take up to a few hours).
4. Add the variable `CUSTOM_DOMAIN` with the same domain, then run the workflow once (step 5).

## 7. Track traffic, clicks and earnings

* **Google Analytics:** create a GA4 property at analytics.google.com and add a web stream for your site URL. Copy the Measurement ID (`G-...`) into the `GA_ID` variable. You'll see visitors, live users, top stories, cities, devices and traffic sources.
* **Search Console:** at search.google.com/search-console, add your site and verify it with the *Google Analytics* method, then submit `sitemap.xml`. You'll see which Google searches bring people in.
* **AdSense:** apply at adsense.google.com once you have your own domain and 20–30 good stories. Ad impressions, clicks, RPM and earnings appear in AdSense.

Never click your own ads or ask people to click them. That gets AdSense accounts banned permanently.

## Troubleshooting

* **The Action failed (red cross):** click it and open the step that failed to read the error. Usual causes: a missing Pages source (step 3.1), missing permissions (step 3.2), or a mistyped secret.
* **"Google Trends: HTTP 429" in the log:** Google sometimes rate-limits cloud servers. The next update normally succeeds, and the site keeps the stories it already has.
* **Site shows sample stories:** the first live update hasn't succeeded yet. Check the log at `/admin`.
* **Changes to variables don't show:** variables are read during an update, so run the workflow (step 5).
