/* TrendPulse front end — vanilla JS single-page app with history routing */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const app = $('#app');
  const state = { meta: null, cats: {}, heroTimer: null, typeTimer: null, cleanup: [] };

  // ---------- utils ----------
  const esc = (s = '') => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const STATIC = !!window.TP_STATIC;
  const CFG = window.TP_CFG || {};
  const BASE = (document.querySelector('meta[name="tp-base"]') || {}).content || '';
  const strip = (p) => { if (BASE && p.startsWith(BASE)) p = p.slice(BASE.length); return (p.replace(/\/+$/, '') || '/'); };
  const fetchJSON = async (url, opts) => {
    const r = await fetch(url, opts);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.error || (r.status === 404 ? 'Not found' : 'Request failed')), { status: r.status });
    return d;
  };
  // On GitHub Pages there is no server: the same /api calls are answered from pre-built JSON files.
  const cache = {};
  const staticJSON = (f) => cache[f] || (cache[f] = fetchJSON(`${BASE}/data/${f}`).catch((e) => { delete cache[f]; throw e; }));
  const ts = (d) => new Date(d).getTime() || 0;
  async function api(url, opts) {
    if (!STATIC) return fetchJSON(url, opts);
    const u = new URL(url, location.origin), p = u.pathname, q = u.searchParams;
    if (p === '/api/meta') return staticJSON('meta.json');
    if (p === '/api/home') return staticJSON('home.json');
    if (p === '/api/trends') return staticJSON('trends.json');
    if (p === '/api/quiz') return staticJSON('quiz.json');
    if (p === '/api/wire') return { items: (await staticJSON('wire.json'))[q.get('category')] || [] };
    if (p.startsWith('/api/article/')) return fetchJSON(`${BASE}/data/article/${p.slice(13)}.json`);
    if (p === '/api/articles') {
      let list = [...(await staticJSON('articles.json'))];
      if (q.get('category')) list = list.filter((a) => a.category === q.get('category'));
      if (q.get('q')) { const words = q.get('q').toLowerCase().split(/\s+/).filter(Boolean); list = list.filter((a) => { const hay = `${a.title} ${a.dek} ${a.keyword}`.toLowerCase(); return words.every((w) => hay.includes(w)); }); }
      const sort = q.get('sort');
      list.sort(sort === 'new' ? (a, b) => ts(b.createdAt) - ts(a.createdAt) : sort === 'searches' ? (a, b) => (b.traffic || 0) - (a.traffic || 0) : (a, b) => b.hot - a.hot);
      const page = Math.max(1, +q.get('page') || 1), per = Math.min(48, +q.get('per') || 18);
      return { total: list.length, page, pages: Math.ceil(list.length / per), items: list.slice((page - 1) * per, page * per) };
    }
    throw new Error('This feature needs the local server');
  }
  const clearCache = () => Object.keys(cache).forEach((k) => delete cache[k]);
  function fixLinks(root = document) {
    if (!BASE) return;
    root.querySelectorAll('a[href^="/"]:not([data-b])').forEach((a) => {
      const h = a.getAttribute('href');
      if (!h.startsWith('//') && !h.startsWith(BASE + '/')) a.setAttribute('href', BASE + h);
      a.dataset.b = '1';
    });
  }
  const ago = (d) => {
    const m = Math.round((Date.now() - new Date(d)) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} hr ago`;
    return `${Math.round(h / 24)} d ago`;
  };
  const hash = (s) => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  const cat = (id) => state.cats[id] || { id, name: id, short: id, icon: '•', color: '#7c809c' };
  const fmtNum = (n) => (n >= 1e7 ? (n / 1e7).toFixed(1) + ' Cr' : n >= 1e5 ? (n / 1e5).toFixed(1) + ' L' : n >= 1e3 ? (n / 1e3).toFixed(0) + 'K' : String(n));
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} },
  };
  const toast = (msg) => {
    const t = document.createElement('div');
    t.className = 'toast'; t.textContent = msg; t.setAttribute('role', 'status');
    document.body.appendChild(t); setTimeout(() => t.remove(), 2600);
  };
  window.TP = { esc, api, store, toast, cat: (id) => cat(id) };

  const searchIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>';

  function spark(values, w = 70, h = 22, color = 'currentColor') {
    if (!values || values.length < 2) return '';
    const max = Math.max(...values), min = Math.min(...values);
    const pts = values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - 2 - ((v - min) / (max - min || 1)) * (h - 4)).toFixed(1)}`).join(' ');
    return `<svg class="spark" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }

  // generative cover art: category colour + the query typed large (no third-party photos)
  function cover(a, cls = '') {
    const c = cat(a.category);
    const h = hash(a.slug || a.keyword);
    const style = `--c:${c.color};--x:${20 + (h % 70)}%;--y:${h % 40}%;--a:${[45, 135, 160, 20][h % 4]}deg`;
    return `<div class="cover ${cls}" style="${style}"><span class="ci" aria-hidden="true">${c.icon}</span>${a.trafficLabel ? `<span class="cq">${searchIcon.replace('<svg', '<svg width="12" height="12"')}${esc(a.trafficLabel)}</span>` : ''}<span class="ck">${esc(a.keyword.length > 60 ? a.keyword.slice(0, 58) + '…' : a.keyword)}</span></div>`;
  }

  const metaLine = (a, withCat = true) => {
    const c = cat(a.category);
    return `<div class="meta" style="--c:${c.color}">${withCat ? `<span class="cat">${esc(c.short)}</span>` : ''}${a.trafficLabel ? `<span class="srch">${esc(a.trafficLabel)} searches</span>` : ''}<span>${ago(a.lastSeenAt || a.createdAt)}</span>${a.brief ? '<span class="badge brief">Quick brief</span>' : ''}${a.demo ? '<span class="badge">Sample</span>' : ''}</div>`;
  };

  const cardHTML = (a) => `<a class="card" href="/article/${a.slug}">${cover(a)}<h3>${esc(a.title)}</h3><p>${esc(a.dek)}</p>${metaLine(a)}</a>`;
  const miniHTML = (a) => `<a class="mini" href="/article/${a.slug}">${cover(a)}<div><h4>${esc(a.title)}</h4>${metaLine(a, false)}</div></a>`;
  const leadHTML = (a) => `<a class="lead" href="/article/${a.slug}">${cover(a)}<h3>${esc(a.title)}</h3><p>${esc(a.dek)}</p>${metaLine(a, false)}</a>`;

  // ---------- AdSense ----------
  const AD_LABEL = { header: '728 × 90 leaderboard', sidebar: '300 × 600 half page', infeed: 'In-feed native', article: '336 × 280 in-article', games: '728 × 90 between games' };
  function ad(name) {
    const ads = state.meta && state.meta.ads;
    if (ads && ads.client && ads.slots[name]) {
      return `<div class="ad-live"><ins class="adsbygoogle" style="display:block" data-ad-client="${esc(ads.client)}" data-ad-slot="${esc(ads.slots[name])}" data-ad-format="${name === 'infeed' ? 'fluid' : 'auto'}" data-full-width-responsive="true"></ins></div>`;
    }
    return `<div class="ad ${name}" aria-hidden="true"><div><b>Ad slot: ${name}</b>${AD_LABEL[name]}<br>Add your AdSense IDs in .env</div></div>`;
  }
  function fillAds() {
    document.querySelectorAll('ins.adsbygoogle:not([data-filled])').forEach((el) => {
      el.dataset.filled = '1';
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch {}
    });
  }

  // ---------- sidebar ----------
  function sidebar(mostRead = []) {
    const games = window.TPGames ? window.TPGames.list.slice(0, 6) : [];
    return `<aside class="sidebar"><div class="sticky">
      ${ad('sidebar')}
      ${mostRead.length ? `<div class="widget"><h3>Most read today</h3><ol class="mostread">${mostRead.slice(0, 6).map((a) => `<li><a href="/article/${a.slug}">${esc(a.title)}</a></li>`).join('')}</ol></div>` : ''}
      ${STATIC && !CFG.newsletterUrl ? '' : `<div class="widget dark"><h3>The 8 a.m. trend brief</h3><p>The five searches India woke up to, explained in two minutes. Free, every morning.</p>
        ${STATIC ? `<a class="btn mari" href="${esc(CFG.newsletterUrl)}" target="_blank" rel="noopener">Subscribe</a>` : '<form class="news-form" data-subscribe><label class="sr" for="em">Email</label><input id="em" type="email" required placeholder="you@example.com"><button class="btn mari" type="submit">Subscribe</button></form>'}</div>`}
      <div class="widget"><h3>Take a break</h3><div class="game-promo">${games.map((g) => `<a href="/games/${g.id}" title="${esc(g.name)}">${g.icon}</a>`).join('')}</div></div>
    </div></aside>`;
  }

  // ---------- views ----------
  async function viewHome() {
    const d = await api('/api/home');
    if (!d.hero.length) return emptyState();
    const maxT = Math.max(1, ...d.trends.map((t) => t.traffic));
    const cats = state.meta.categories.filter((c) => d.byCategory[c.id] && d.byCategory[c.id].length);
    app.innerHTML = `
      <div class="wrap">
        ${ad('header')}
        <section class="hero">
          <div>
            <p class="hero-intro">People across India are searching for</p>
            <div class="qbox">${searchIcon}<span class="qtext" id="qtext"></span><span class="caret"></span></div>
            <div id="heroStory"></div>
            <div class="hero-dots" role="tablist" aria-label="Top stories">${d.hero.map((_, i) => `<button role="tab" aria-label="Story ${i + 1}" data-i="${i}"></button>`).join('')}</div>
          </div>
          <div class="board">
            <div class="board-head"><h2>Top searches right now</h2><a href="/trends">All trends</a></div>
            ${d.trends.slice(0, 8).map((t) => `<div class="trow" style="--c:${cat(t.category).color}"><span class="rk">${t.rank}</span>
              <div>${t.article ? `<a class="kw" href="/article/${t.article}">${esc(t.keyword)}</a>` : `<span class="kw">${esc(t.keyword)}</span>`}<div class="bar"><i style="width:${Math.max(4, (Math.log10(t.traffic + 1) / Math.log10(maxT + 1)) * 100)}%"></i></div></div>
              <div><div class="vol">${esc(t.trafficLabel || '')}</div>${spark(t.history, 54, 18, cat(t.category).color)}</div></div>`).join('')}
          </div>
        </section>
        <div class="grid">
          <div>
            <section class="sec"><div class="sec-head" style="--c:var(--mari)"><span class="sw"></span><h2>Fresh explainers</h2><p>${d.totals.articles} stories from ${d.totals.sources} sources</p></div>
              <div class="cards">${d.latest.slice(0, 6).map(cardHTML).join('')}</div></section>
            ${ad('infeed')}
            ${cats.map((c, i) => {
              const list = d.byCategory[c.id];
              return `<section class="sec"><div class="sec-head" style="--c:${c.color}"><span class="sw"></span><h2>${esc(c.name)}</h2><a class="more" href="/category/${c.id}">More in ${esc(c.short)}</a></div>
                <div class="bucket">${leadHTML(list[0])}<div class="stack">${list.slice(1, 5).map(miniHTML).join('')}${(d.wire[c.id] || []).slice(0, Math.max(0, 5 - list.length)).map((w) => `<a class="wmini" href="${esc(w.url)}" target="_blank" rel="noopener nofollow"><h4>${esc(w.title)}</h4><small>${esc(w.source)}, ${ago(w.pubDate)}</small></a>`).join('')}</div></div></section>${i % 3 === 2 ? ad('infeed') : ''}`;
            }).join('')}
          </div>
          ${sidebar(d.mostRead)}
        </div>
      </div>`;

    // hero rotation + typing effect
    let idx = 0;
    const show = (i) => {
      idx = i;
      const a = d.hero[i];
      const c = cat(a.category);
      $('#heroStory').innerHTML = `<div class="qmeta"><span style="color:${c.color};font-weight:700">${c.icon} ${esc(c.name)}</span>${a.trafficLabel ? `<span><strong>${esc(a.trafficLabel)}</strong> searches</span>` : ''}${a.outlets.length ? `<span>Covered by ${esc(a.outlets.join(', '))}</span>` : ''}<span>${ago(a.lastSeenAt)}</span></div>
        <h1><a href="/article/${a.slug}">${esc(a.title)}</a></h1><p class="dek">${esc(a.dek)}</p><a class="btn" href="/article/${a.slug}">Read the explainer</a>`;
      document.querySelectorAll('.hero-dots button').forEach((b, j) => { b.classList.toggle('on', j === i); b.setAttribute('aria-selected', j === i); });
      typeQuery(a.keyword);
      fixLinks($('#heroStory'));
    };
    document.querySelectorAll('.hero-dots button').forEach((b) => b.onclick = () => { show(+b.dataset.i); restart(); });
    const restart = () => { clearInterval(state.heroTimer); state.heroTimer = setInterval(() => show((idx + 1) % d.hero.length), 8000); };
    show(0); restart();
  }

  function typeQuery(text) {
    const el = $('#qtext'); if (!el) return;
    clearInterval(state.typeTimer);
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { el.textContent = text; return; }
    let i = 0; el.textContent = '';
    state.typeTimer = setInterval(() => { el.textContent = text.slice(0, ++i); if (i >= text.length) clearInterval(state.typeTimer); }, 55);
  }

  async function viewCategory(id, params) {
    const c = cat(id);
    if (!state.cats[id]) return notFound();
    const sort = params.get('sort') || 'hot';
    const page = +params.get('page') || 1;
    const [list, wire] = await Promise.all([api(`/api/articles?category=${id}&sort=${sort}&page=${page}`), api(`/api/wire?category=${id}`)]);
    app.innerHTML = `<div class="wrap">
      <section class="cat-hero" style="--c:${c.color}"><span class="big" aria-hidden="true">${c.icon}</span><div><h1>${esc(c.name)}</h1><p>${esc(c.blurb)}</p></div>
        <div class="tabs" role="tablist">${[['hot', 'Trending'], ['new', 'Newest'], ['searches', 'Most searched']].map(([k, l]) => `<button class="${k === sort ? 'on' : ''}" data-sort="${k}">${l}</button>`).join('')}</div></section>
      ${ad('header')}
      <div class="grid"><div>
        ${list.items.length ? `<div class="cards">${list.items.map((a, i) => cardHTML(a) + (i === 5 ? `</div>${ad('infeed')}<div class="cards">` : '')).join('')}</div>` : `<div class="empty"><h2>No ${esc(c.short.toLowerCase())} explainers yet</h2><p>New stories are added every refresh. The headlines below are already in.</p></div>`}
        ${list.pages > 1 ? `<div class="pager">${page > 1 ? `<a class="btn ghost" href="/category/${id}?sort=${sort}&page=${page - 1}">Newer</a>` : ''}${page < list.pages ? `<a class="btn ghost" href="/category/${id}?sort=${sort}&page=${page + 1}">Older</a>` : ''}</div>` : ''}
        ${wire.items.length ? `<section class="sec wire"><div class="sec-head" style="--c:${c.color}"><span class="sw"></span><h2>Latest headlines</h2><p>From publishers across India</p></div><ul>${wire.items.map((w) => `<li><a href="${esc(w.url)}" target="_blank" rel="noopener nofollow">${esc(w.title)}</a><small>${esc(w.source)}, ${ago(w.pubDate)}</small></li>`).join('')}</ul></section>` : ''}
      </div>${sidebar()}</div></div>`;
    app.querySelectorAll('[data-sort]').forEach((b) => b.onclick = () => go(`/category/${id}?sort=${b.dataset.sort}`));
  }

  async function viewArticle(slug) {
    let d;
    try { d = await api('/api/article/' + encodeURIComponent(slug)); } catch (e) { return notFound(); }
    const a = d.article, c = cat(a.category);
    const outlets = [...new Set(a.sources.map((s) => s.source).filter(Boolean))];
    document.title = `${a.title} | ${state.meta.site.name}`;
    const url = location.origin + '/article/' + a.slug;
    app.innerHTML = `<div class="wrap" style="--c:${c.color}">
      <header class="art-head">
        <div class="crumbs"><a href="/category/${c.id}">${c.icon} ${esc(c.name)}</a></div>
        <h1>${esc(a.title)}</h1>
        <p class="dek">${esc(a.dek)}</p>
        <div class="byline"><span>Updated ${ago(a.lastSeenAt || a.updatedAt)}</span><span>${a.readMins} min read</span><span>${fmtNum(a.views)} reads</span>
          <span class="share"><a class="btn ghost sm" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(a.title + ' ' + url)}">WhatsApp</a><a class="btn ghost sm" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(a.title)}&url=${encodeURIComponent(url)}">Post on X</a><button class="btn ghost sm" id="copyLink">Copy link</button></span></div>
      </header>
      <div class="grid"><div>
        ${cover(a, 'art-cover')}
        <div class="signal">
          <div><b>${esc(a.trafficLabel || '—')}</b><span>Google searches in 24 hours</span></div>
          <div><b>${a.rank ? '#' + a.rank : '—'}</b><span>Rank on Google Trends India</span></div>
          <div><b>${outlets.length}</b><span>News outlets covering it</span>${spark(d.history, 90, 22, c.color)}</div>
        </div>
        <div class="prose">
          <div class="why"><h2>Why is it trending?</h2><p>${esc(a.whyTrending)}</p></div>
          ${a.whatHappened ? `<h2>What happened</h2>${a.whatHappened.split(/\n+/).map((p) => `<p>${esc(p)}</p>`).join('')}` : ''}
          ${ad('article')}
          ${a.keyFacts && a.keyFacts.length ? `<h2>${a.brief ? 'The headlines so far' : 'Key facts'}</h2><ul class="facts">${a.keyFacts.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
          ${a.whatItMeans ? `<h2>What it means for you</h2><p>${esc(a.whatItMeans)}</p>` : ''}
          ${a.faqs && a.faqs.length ? `<h2>Questions people are asking</h2><div class="faq">${a.faqs.map((f) => `<details><summary>${esc(f.q)}</summary><p>${esc(f.a)}</p></details>`).join('')}</div>` : ''}
          <h2>Sources</h2><ol class="sources">${a.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener nofollow">${esc(s.title)}</a>${s.source ? `, ${esc(s.source)}` : ''}</li>`).join('')}</ol>
          <p class="note">${a.demo ? 'This is sample content that shows how a story looks. It is replaced automatically after the first live fetch.' : a.brief ? 'This quick brief was assembled from live Google Trends and Google News data. A full explainer appears when an AI writer is connected.' : 'This explainer was drafted with AI from the sources listed above. Facts can change quickly on trending stories, so check the original reports for the latest.'}</p>
        </div>
        ${d.related.length ? `<section class="sec"><div class="sec-head" style="--c:${c.color}"><span class="sw"></span><h2>More in ${esc(c.name)}</h2></div><div class="cards">${d.related.map(cardHTML).join('')}</div></section>` : ''}
      </div>${sidebar()}</div></div>`;
    $('#copyLink').onclick = () => { navigator.clipboard && navigator.clipboard.writeText(url).then(() => toast('Link copied')); };
    const bar = $('#progress');
    const onScroll = () => { const h = document.documentElement; bar.style.width = Math.min(100, (h.scrollTop / (h.scrollHeight - h.clientHeight)) * 100) + '%'; };
    addEventListener('scroll', onScroll, { passive: true });
    state.cleanup.push(() => { removeEventListener('scroll', onScroll); bar.style.width = 0; });
  }

  async function viewTrends() {
    const d = await api('/api/trends');
    const maxT = Math.max(1, ...d.trends.map((t) => t.traffic));
    const byCat = {};
    d.trends.forEach((t) => { byCat[t.category] = (byCat[t.category] || 0) + 1; });
    app.innerHTML = `<div class="wrap">
      <section class="cat-hero"><div><h1>Google Trends India, live</h1><p>${d.trends.length} searches rising right now${d.updatedAt ? `, refreshed ${ago(d.updatedAt)}` : ''}. Updated automatically through the day.</p></div></section>
      ${ad('header')}
      <div style="padding:28px 0 56px">
        <div class="heat">${Object.entries(byCat).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<a href="/category/${k}" style="--c:${cat(k).color}"><span>${cat(k).icon} ${esc(cat(k).short)}</span><b>${n}</b><span>${n === 1 ? 'trend' : 'trends'}</span></a>`).join('')}</div>
        <table class="tr-table"><thead><tr><th>Rank</th><th>Search</th><th>Searches</th><th class="hide-sm">Momentum</th><th class="hide-sm">In the news</th></tr></thead><tbody>
        ${d.trends.map((t) => `<tr style="--c:${cat(t.category).color}"><td><b>${t.rank}</b></td>
          <td><div class="kw">${t.article ? `<a href="/article/${t.article}">${esc(t.keyword)}</a>` : esc(t.keyword)}</div><div class="meta"><span class="cat" style="color:${cat(t.category).color}">${esc(cat(t.category).short)}</span>${t.article ? '<span>Explainer ready</span>' : ''}</div></td>
          <td><b>${esc(t.trafficLabel)}</b><div class="trow" style="padding:0;border:0"><div class="bar" style="width:90px"><i style="width:${(Math.log10(t.traffic + 1) / Math.log10(maxT + 1)) * 100}%"></i></div></div></td>
          <td class="hide-sm">${spark(t.history, 90, 26, cat(t.category).color) || '<span class="meta">New</span>'}</td>
          <td class="hide-sm news">${(t.news || []).slice(0, 2).map((n) => `<a href="${esc(n.url)}" target="_blank" rel="noopener nofollow">${esc(n.title)}${n.source ? ` <small>(${esc(n.source)})</small>` : ''}</a>`).join('')}</td></tr>`).join('')}
        </tbody></table>
      </div></div>`;
  }

  async function viewSearch(params) {
    const q = params.get('q') || '';
    $('#q').value = q;
    const d = q ? await api('/api/articles?per=36&q=' + encodeURIComponent(q)) : { items: [], total: 0 };
    app.innerHTML = `<div class="wrap"><section class="cat-hero"><div><h1>${q ? `Results for “${esc(q)}”` : 'Search'}</h1><p>${q ? `${d.total} ${d.total === 1 ? 'story' : 'stories'} found` : 'Type a topic in the search box above.'}</p></div></section>
      <div class="grid"><div>${d.items.length ? `<div class="cards">${d.items.map(cardHTML).join('')}</div>` : q ? `<div class="empty"><h2>No stories match “${esc(q)}” yet</h2><p>Try a shorter word, or browse the <a href="/trends" style="color:var(--king);font-weight:600">live trends</a>.</p></div>` : ''}</div>${sidebar()}</div></div>`;
  }

  function viewGames() {
    const G = window.TPGames;
    app.innerHTML = `<div class="wrap"><section class="games-hero"><h1>Free games</h1><p>No downloads, no sign-up. Your best scores stay on this device.</p></section>
      ${ad('games')}
      <div class="gcards" style="padding-bottom:56px">${G.list.map((g) => `<a class="gcard" href="/games/${g.id}"><div class="gart" style="--g:${g.bg}">${g.icon}${g.tag ? `<small>${esc(g.tag)}</small>` : ''}</div><div class="gb"><h3>${esc(g.name)}</h3><p>${esc(g.desc)}</p><div class="best">${store.get('tp-best-' + g.id, null) !== null ? `Your best: ${store.get('tp-best-' + g.id)}` : 'Not played yet'}</div></div></a>`).join('')}</div></div>`;
  }

  function viewGame(id) {
    const G = window.TPGames;
    const g = G.list.find((x) => x.id === id);
    if (!g) return notFound();
    document.title = `${g.name} — free online game | ${state.meta.site.name}`;
    app.innerHTML = `<div class="wrap"><div class="player"><div>
      <div class="stage"><div class="stage-head"><a class="btn ghost sm" href="/games">All games</a><h1>${g.icon} ${esc(g.name)}</h1><div class="stats"><div class="stat"><b id="gScore">0</b><span>Score</span></div><div class="stat"><b id="gBest">${store.get('tp-best-' + g.id, 0)}</b><span>Best</span></div></div></div>
      <div class="overlay-msg" id="gMsg" aria-live="polite"></div><div id="gRoot"></div><p class="how">${esc(g.how)}</p><button class="btn" id="gRestart">New game</button></div>
      ${ad('games')}
      </div><aside class="sidebar">${ad('sidebar')}<div class="widget"><h3>More games</h3><div class="game-promo">${G.list.filter((x) => x.id !== id).slice(0, 6).map((x) => `<a href="/games/${x.id}" title="${esc(x.name)}">${x.icon}</a>`).join('')}</div></div></aside></div></div>`;
    const ctx = {
      root: $('#gRoot'),
      score: (n) => { $('#gScore').textContent = n; },
      msg: (m) => { $('#gMsg').textContent = m || ''; },
      best: (n, lowerIsBetter) => {
        if (!lowerIsBetter && n <= 0) return false;
        const k = 'tp-best-' + g.id; const cur = store.get(k, null);
        if (cur === null || (lowerIsBetter ? n < cur : n > cur)) { store.set(k, n); $('#gBest').textContent = n; return true; }
        return false;
      },
      api,
    };
    let inst = g.start(ctx);
    $('#gRestart').onclick = () => { inst && inst.stop && inst.stop(); ctx.msg(''); ctx.score(0); inst = g.start(ctx); };
    state.cleanup.push(() => inst && inst.stop && inst.stop());
  }

  const PAGES = {
    about: () => `<h1>About ${esc(state.meta.site.name)}</h1><p>${esc(state.meta.site.name)} explains what India is searching for. Every half hour we read Google Trends and Google News, find the topics people care about right now, and publish a short explainer on why each one is trending, what happened and what it means.</p><p>Each story links to the original reporting so you can read more from the publishers who broke it. Explainers are drafted with AI assistance from those sources.</p><p>We also host a small set of free browser games, built in-house, for when you need a break from the news.</p>`,
    contact: () => `<h1>Contact</h1><p>Spotted an error, want to advertise, or have a story tip? Write to us at <b>hello@yourdomain.in</b> (replace with your address). We aim to correct factual errors within 24 hours.</p><p>For advertising and sponsored placements, include your brand, the category you want to appear in and your dates.</p>`,
    privacy: () => `<h1>Privacy policy</h1><p>This page explains what data ${esc(state.meta.site.name)} collects. Replace this template with a policy reviewed for your business before applying for AdSense.</p><h2>What we collect</h2><p>We count page views to understand which stories are popular. If you subscribe to the newsletter, we store your email address to send it. Game scores are saved only in your browser.</p><h2 id="cookies">Cookies and advertising</h2><p>We use Google AdSense to show ads. Google and its partners use cookies to serve ads based on your visits to this and other websites. You can opt out of personalised advertising in Google's Ads Settings. Visitors from the EEA, UK and Switzerland are shown a consent choice before personalised ads load.</p><p><button class="btn" onclick="localStorage.removeItem('tp-consent');location.reload()">Change cookie choice</button></p><h2>Third-party links</h2><p>Stories link to external publishers whose privacy practices are their own.</p>`,
  };
  function viewPage(key) { app.innerHTML = `<div class="wrap"><div class="page">${PAGES[key]()}</div></div>`; }

  function notFound() { app.innerHTML = `<div class="wrap"><div class="empty"><h2>This page isn't here</h2><p>The story may have been removed or the link is mistyped.</p><a class="btn" href="/">Go to today's trends</a></div></div>`; }
  function emptyState() {
    const s = state.meta.status;
    app.innerHTML = `<div class="wrap"><div class="empty"><h2>Collecting today's trends</h2><p>${s.state === 'error' ? `The last fetch failed: ${esc(s.error)}. Check your internet connection, then run a fetch from the admin panel.` : 'The first fetch is running. Stories appear here within a minute.'}</p><a class="btn" href="/admin">Open admin panel</a></div></div>`;
    if (s.state !== 'error') setTimeout(() => route(), 8000);
  }

  // Static newsroom: the pipeline runs on GitHub Actions; traffic and ad clicks live in Google's dashboards.
  async function viewNewsroom() {
    const d = await fetchJSON(`${BASE}/data/admin.json?t=${Date.now()}`);
    const last = d.runs[0];
    const actions = d.repo ? `https://github.com/${d.repo}/actions` : 'https://github.com';
    const link = (href, label, sub) => `<a class="kpi" href="${href}" target="_blank" rel="noopener"><b style="font-size:18px">${label}</b><span>${sub}</span></a>`;
    app.innerHTML = `<div class="wrap admin">
      <div class="admin-top"><h1>Newsroom</h1><span class="badge ${last && last.errors.length ? '' : 'brief'}">${last ? `Last update ${ago(last.startedAt)}: ${last.created} new, ${last.updated} updated${last.errors.length ? `, ${last.errors.length} errors` : ''}` : 'No updates yet'}</span>
        <span style="margin-left:auto"><a class="btn" href="${actions}" target="_blank" rel="noopener">Run an update now</a></span></div>
      <div class="kpis">
        <div class="kpi"><b>${d.counts.published}</b><span>Published stories</span></div>
        <div class="kpi"><b>${d.counts.draft}</b><span>Held back (low confidence)</span></div>
        <div class="kpi"><b>Every 30 min</b><span>Automatic updates on GitHub</span></div>
        <div class="kpi"><b>${d.config.aiProvider === 'none' ? 'Off' : esc(d.config.aiProvider)}</b><span>AI writer</span></div>
        <div class="kpi"><b>${ago(d.builtAt)}</b><span>Site last rebuilt</span></div>
      </div>
      <div class="panel"><h2>Traffic, clicks and earnings</h2><p style="font-size:14px;color:var(--ink-2);margin-top:0">Visitors, ad clicks and revenue are tracked by Google, not stored on this site.</p>
        <div class="kpis" style="margin:0">
          ${link('https://analytics.google.com', 'Google Analytics', d.config.ga ? 'Visitors, pages, cities, live users' : 'Add GA_ID to start tracking')}
          ${link('https://search.google.com/search-console', 'Search Console', 'Google searches and rankings')}
          ${link('https://adsense.google.com', 'AdSense', d.config.adsense ? 'Ad clicks, RPM, earnings' : 'Not connected yet')}
          ${link(actions, 'GitHub Actions', 'Update history and errors')}
        </div></div>
      <div class="two">
        <div class="panel"><h2>Stories by category</h2><ol class="sources" style="margin:0;padding-left:20px;list-style:none">${Object.entries(d.byCategory).map(([k, n]) => `<li style="display:flex;justify-content:space-between;border-top:1px solid var(--rule);padding:6px 0"><span>${cat(k).icon} ${esc(cat(k).name)}</span><b>${n}</b></li>`).join('')}</ol></div>
        <div class="panel"><h2>Update log</h2>${d.runs.slice(0, 6).map((r, i) => `<details ${i ? '' : 'open'}><summary style="cursor:pointer;font-weight:600">${new Date(r.startedAt).toLocaleString('en-IN')}: ${r.created} new, ${r.updated} updated${r.errors.length ? `, ${r.errors.length} errors` : ''}</summary><div class="runlog">${esc((r.log || []).join('\n'))}${r.errors.length ? '\n\nErrors:\n' + esc(r.errors.join('\n')) : ''}</div></details>`).join('') || '<p>No updates yet.</p>'}</div>
      </div></div>`;
  }

  // ---------- router ----------
  async function route() {
    state.cleanup.forEach((f) => f()); state.cleanup = [];
    clearInterval(state.heroTimer); clearInterval(state.typeTimer);
    const { searchParams } = new URL(location.href);
    const pathname = strip(location.pathname);
    const parts = pathname.split('/').filter(Boolean);
    document.querySelectorAll('#nav .chip').forEach((c) => c.classList.toggle('on', strip(c.getAttribute('href')) === pathname || (pathname === '/' && !!c.dataset.home)));
    if (!parts.length) document.title = `${state.meta.site.name} — ${state.meta.site.tagline}`;
    try {
      if (!parts.length) await viewHome();
      else if (parts[0] === 'category') await viewCategory(parts[1], searchParams);
      else if (parts[0] === 'article') await viewArticle(parts[1]);
      else if (parts[0] === 'trends') await viewTrends();
      else if (parts[0] === 'search') await viewSearch(searchParams);
      else if (parts[0] === 'games' && parts[1]) viewGame(parts[1]);
      else if (parts[0] === 'games') viewGames();
      else if (parts[0] === 'admin' && STATIC) await viewNewsroom();
      else if (parts[0] === 'admin') { if (!window.TPAdmin) await loadScript('/admin.js'); window.TPAdmin.render(app); }
      else if (PAGES[parts[0]]) viewPage(parts[0]);
      else notFound();
    } catch (e) {
      console.error(e);
      app.innerHTML = `<div class="wrap"><div class="empty"><h2>Couldn't load this page</h2><p>${esc(e.message)}. ${STATIC ? 'Check your connection' : 'Check that the server is running'}, then try again.</p><button class="btn" onclick="location.reload()">Try again</button></div></div>`;
    }
    fixLinks();
    fillAds();
    if (!STATIC && (!parts.length || parts[0] !== 'article')) fetch('/api/track', { method: 'POST', body: '{}' }).catch(() => {});
    if (window.gtag) gtag('event', 'page_view', { page_title: document.title, page_location: location.href, page_path: location.pathname });
  }
  const loadScript = (src) => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.body.appendChild(s); });

  function go(url) { history.pushState({}, '', BASE + url); window.scrollTo(0, 0); route(); }
  window.TP.go = go;

  document.addEventListener('click', (e) => {
    const a = e.target.closest('a');
    if (!a || a.target === '_blank' || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const raw = a.getAttribute('href');
    if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return;
    const href = BASE && raw.startsWith(BASE) ? raw.slice(BASE.length) || '/' : raw;
    if (/\.(xml|txt|csv)$/.test(href.split('?')[0]) || href.startsWith('/api/')) return;
    e.preventDefault();
    if (raw.split('#')[0] === location.pathname + location.search && raw.includes('#')) { location.hash = raw.split('#')[1]; return; }
    go(href);
  });
  addEventListener('popstate', route);

  document.addEventListener('submit', async (e) => {
    const f = e.target;
    if (f.id === 'searchForm') { e.preventDefault(); const q = $('#q').value.trim(); if (q) go('/search?q=' + encodeURIComponent(q)); }
    if (f.matches('[data-subscribe]')) {
      e.preventDefault();
      try { await api('/api/subscribe', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: f.querySelector('input').value }) }); f.innerHTML = '<p style="margin:0;font-weight:600">You\'re subscribed. See you at 8 a.m.</p>'; }
      catch (err) { toast(err.message); }
    }
  });

  $('#themeBtn').onclick = () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; try { localStorage.setItem('tp-theme', next); } catch {}
  };

  // cookie consent (Google requires a certified CMP for EEA/UK traffic; this is a simple notice for local use)
  function consent() {
    if (store.get('tp-consent', null) !== null) return;
    const el = document.createElement('div');
    el.className = 'consent'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Cookie choice');
    el.innerHTML = `<p>We use cookies to count visits and to show ads that keep this site free. <a href="/privacy#cookies" style="color:var(--king);font-weight:600">Learn more</a></p><button class="btn ghost sm" data-c="0">Essential only</button><button class="btn sm" data-c="1">Accept all</button>`;
    el.onclick = (e) => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      store.set('tp-consent', b.dataset.c === '1');
      if (b.dataset.c !== '1') (window.adsbygoogle = window.adsbygoogle || []).requestNonPersonalizedAds = 1;
      el.remove();
    };
    document.body.appendChild(el);
  }

  // ---------- boot ----------
  function chrome() {
    const m = state.meta;
    $('#siteName').textContent = m.site.name; $('#footName').textContent = m.site.name; $('#footTag').textContent = m.site.tagline + '.';
    m.categories.forEach((c) => { state.cats[c.id] = c; });
    $('#nav').innerHTML = `<a class="chip" data-home="1" href="/">🔥 Top</a><a class="chip" href="/trends"><span class="pulse" style="width:7px;height:7px"></span>Live trends</a>` +
      m.categories.map((c) => `<a class="chip" href="/category/${c.id}" style="--c:${c.color}"><span class="dot"></span>${esc(c.short)}${c.count ? `<span class="n">${c.count}</span>` : ''}</a>`).join('');
    $('#footCats').innerHTML = '<h4>Categories</h4>' + m.categories.map((c) => `<a href="/category/${c.id}">${esc(c.name)}</a>`).join('');
    if (m.ticker.length) {
      const items = m.ticker.map((t) => `<a href="${t.article ? '/article/' + t.article : '/trends'}"><b>${esc(t.keyword)}</b><small>${esc(t.trafficLabel)}</small></a>`).join('');
      $('#tickerTrack').innerHTML = items + items; $('#ticker').hidden = false;
    }
    $('#demoBar').innerHTML = m.demo ? `<div class="demo-bar"><div class="wrap"><b>Showing sample stories.</b> Live Google Trends data replaces them automatically after the first successful fetch${m.status.state === 'error' ? ` (last attempt failed: ${esc(m.status.error)})` : ''}.</div></div>` : '';
  }

  async function boot() {
    try { state.meta = await api('/api/meta'); }
    catch (e) { app.innerHTML = `<div class="wrap"><div class="empty"><h2>Server not reachable</h2><p>Start it with <b>node server.js</b>, then reload.</p></div></div>`; return; }
    chrome();
    fixLinks();
    await route();
    consent();
    // refresh chrome (ticker, counts) every 5 minutes so an open tab stays current
    setInterval(async () => { try { clearCache(); state.meta = await api('/api/meta'); chrome(); fixLinks(); } catch {} }, 300000);
  }
  boot();
})();
