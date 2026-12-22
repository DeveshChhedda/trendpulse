/* Admin panel: run the pipeline, approve the queue, edit stories, watch traffic and revenue estimates */
window.TPAdmin = (() => {
  const { esc, api, toast, cat } = window.TP;
  let token = sessionStorage.getItem('tp-admin') || '';
  let root, poll;

  const call = (url, body) => api(url, body === undefined ? { headers: { 'x-admin-token': token } } : { method: 'POST', headers: { 'x-admin-token': token, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const ago = (d) => { const m = Math.round((Date.now() - new Date(d)) / 60000); return m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} hr ago` : `${Math.round(m / 1440)} d ago`; };
  const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');

  function login(err) {
    root.innerHTML = `<div class="wrap"><div class="page" style="max-width:420px"><h1>Admin</h1><p style="font-family:var(--text);font-size:15px">Enter the ADMIN_PASSWORD from your .env file.</p>
      <form id="lg" class="news-form"><label class="sr" for="pw">Password</label><input id="pw" type="password" required autofocus placeholder="Password"><button class="btn" type="submit">Open admin</button></form>
      ${err ? `<p style="color:var(--danger);font:600 14px var(--text)">${esc(err)}</p>` : ''}</div></div>`;
    root.querySelector('#lg').onsubmit = (e) => { e.preventDefault(); token = root.querySelector('#pw').value; sessionStorage.setItem('tp-admin', token); load(); };
  }

  async function load() {
    clearInterval(poll);
    if (!location.pathname.startsWith('/admin')) return;
    let d;
    try { d = await call('/api/admin/overview'); }
    catch (e) { if (e.status === 401) { sessionStorage.removeItem('tp-admin'); return login(token ? 'That password is wrong.' : ''); } throw e; }
    render(d);
    if (d.status.running) poll = setInterval(load, 3000);
  }

  function render(d) {
    const s = d.status;
    const maxV = Math.max(1, ...d.views.days.map((x) => x.views));
    root.innerHTML = `<div class="wrap admin">
      <div class="admin-top"><h1>Newsroom</h1>
        <span class="badge ${s.state === 'error' ? '' : 'brief'}">${s.running ? 'Fetching now…' : s.state === 'ok' ? `Last run ${ago(s.finishedAt)}: ${s.created} new, ${s.updated} updated` : s.state === 'error' ? `Last run failed: ${esc(s.error)}` : 'Waiting for first run'}</span>
        <span style="margin-left:auto;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn" id="runNow" ${s.running ? 'disabled' : ''}>${s.running ? 'Fetching…' : 'Fetch trends now'}</button>
          <a class="btn ghost" href="/api/admin/subscribers.csv?token=${encodeURIComponent(token)}" target="_blank">Export subscribers</a>
          <button class="btn ghost" id="logout">Log out</button></span></div>

      <div class="kpis">
        <div class="kpi"><b>${d.counts.published}</b><span>Published stories</span></div>
        <div class="kpi"><b>${d.counts.draft}</b><span>Waiting for review</span></div>
        <div class="kpi"><b>${d.views.total.toLocaleString('en-IN')}</b><span>Story reads, all time</span></div>
        <div class="kpi"><b>${d.views.projectedMonthly.toLocaleString('en-IN')}</b><span>Projected monthly page views</span></div>
        <div class="kpi"><b>${d.counts.subscribers}</b><span>Newsletter subscribers</span></div>
        <div class="kpi"><b>${s.aiWriter === 'none' ? 'Off' : esc(s.aiWriter)}</b><span>AI writer</span></div>
      </div>

      <div class="two">
        <div class="panel"><h2>Automation</h2>
          <label class="switch"><input type="checkbox" id="autoPub" ${d.settings.autoPublish ? 'checked' : ''}> Publish new stories automatically</label>
          <p style="font-size:14px;color:var(--ink-2)">${d.settings.autoPublish ? 'New stories go live as soon as they are written. AI stories the writer marks as low confidence still wait for you.' : 'New stories wait in the review queue below until you publish them. Recommended while applying for AdSense.'}</p>
          <p style="font-size:14px;color:var(--ink-2)">Region <b>${esc(d.config.geo)}</b>, every <b>${d.config.interval} min</b>, up to <b>${d.config.maxPerRun}</b> new stories per run${d.config.mock ? ', using <b>sample feeds</b> (MOCK_FEEDS=true)' : ''}. ${s.nextRunAt ? `Next run ${new Date(s.nextRunAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}.` : ''}</p>
          ${s.aiWriter === 'none' ? '<p class="note">No AI key set, so stories are published as quick briefs built from headlines. Add ANTHROPIC_API_KEY, OPENAI_API_KEY or GEMINI_API_KEY in .env and set AI_PROVIDER to get full explainers.</p>' : ''}
          ${!d.config.adsense ? '<p class="note">AdSense is not connected yet. Placeholder boxes show where ads will appear. Add ADSENSE_CLIENT and slot IDs in .env.</p>' : ''}
        </div>
        <div class="panel"><h2>Revenue estimate</h2>
          <p style="font-size:14px;color:var(--ink-2);margin-top:0">Projected from the last 30 days of page views (${d.views.projectedMonthly.toLocaleString('en-IN')}/month). RPM values are planning assumptions, not AdSense rates.</p>
          <table class="tr-table"><thead><tr><th>Page RPM</th><th>Monthly revenue</th></tr></thead><tbody>${d.revenue.map((r) => `<tr><td>${inr(r.rpm)}</td><td><b>${inr(r.monthly)}</b></td></tr>`).join('')}</tbody></table>
        </div>
      </div>

      <div class="two">
        <div class="panel"><h2>Page views, last 14 days</h2><div class="bars">${d.views.days.map((x) => `<div style="height:${(x.views / maxV) * 100}%" data-v="${x.day.slice(5)}: ${x.views}"></div>`).join('')}</div></div>
        <div class="panel"><h2>Top stories</h2><ol class="sources" style="margin:0;padding-left:20px">${d.top.map((t) => `<li><a href="/article/${esc(t.slug)}">${esc(t.title)}</a> <small>${t.views} reads</small></li>`).join('') || '<li>No reads yet</li>'}</ol></div>
      </div>

      <div class="panel"><h2>Review queue (${d.queue.length})</h2>
        ${d.queue.length ? d.queue.map(item).join('') : '<p style="color:var(--ink-2);margin:0">Nothing waiting. Turn off automatic publishing to review stories before they go live.</p>'}</div>

      <div class="panel"><h2>Recently published</h2>
        ${d.recent.map((a) => `<div class="q-item"><h4><a href="/article/${esc(a.slug)}">${esc(a.title)}</a></h4><div class="meta" style="--c:${cat(a.category).color}"><span class="cat">${esc(cat(a.category).short)}</span><span>${ago(a.createdAt)}</span><span>${a.views} reads</span>${a.brief ? '<span class="badge brief">Quick brief</span>' : ''}</div><div class="acts"><button class="btn ghost sm" data-act="draft" data-id="${a.id}">Unpublish</button></div></div>`).join('') || '<p>None yet.</p>'}</div>

      <div class="panel"><h2>Run log</h2>${d.runs.slice(0, 6).map((r) => `<details ${r === d.runs[0] ? 'open' : ''}><summary style="cursor:pointer;font-weight:600">${new Date(r.startedAt).toLocaleString('en-IN')}, ${esc(r.reason)}: ${r.created} new, ${r.updated} updated${r.errors.length ? `, ${r.errors.length} errors` : ''}</summary><div class="runlog">${esc(r.log.join('\n'))}${r.errors.length ? '\n\nErrors:\n' + esc(r.errors.join('\n')) : ''}</div></details>`).join('') || '<p>No runs yet.</p>'}</div>
    </div>`;

    root.querySelector('#runNow').onclick = async () => { await call('/api/admin/run', {}); toast('Fetch started'); setTimeout(load, 800); };
    root.querySelector('#logout').onclick = () => { sessionStorage.removeItem('tp-admin'); token = ''; login(); };
    root.querySelector('#autoPub').onchange = async (e) => { await call('/api/admin/settings', { autoPublish: e.target.checked }); toast(e.target.checked ? 'Automatic publishing on' : 'New stories will wait for review'); load(); };
    root.querySelectorAll('[data-act]').forEach((b) => b.onclick = () => act(b.dataset.id, b.dataset.act, b));
    d.queue.forEach((a) => { const f = root.querySelector(`#ed-${a.id}`); if (f) f.onsubmit = (e) => saveEdit(e, a.id); });
  }

  function item(a) {
    const c = cat(a.category);
    return `<div class="q-item"><h4>${esc(a.title)}</h4><div class="meta" style="--c:${c.color}"><span class="cat">${esc(c.short)}</span>${a.trafficLabel ? `<span>${esc(a.trafficLabel)} searches</span>` : ''}<span>${ago(a.createdAt)}</span><span>Confidence: ${esc(a.confidence || 'n/a')}</span><span>${a.sources.length} sources</span></div>
      <p style="font-size:14.5px;color:var(--ink-2);margin:8px 0 0">${esc(a.dek)}</p>
      <div class="acts"><button class="btn sm" data-act="published" data-id="${a.id}">Publish</button><button class="btn ghost sm" data-act="edit" data-id="${a.id}">Edit</button><button class="btn ghost sm" data-act="rejected" data-id="${a.id}">Reject</button></div>
      <form class="edit-form" id="ed-${a.id}" hidden>
        <label>Headline<input name="title" value="${esc(a.title)}"></label>
        <label>Summary<input name="dek" value="${esc(a.dek)}"></label>
        <label>Category<select name="category">${['india', 'sports', 'markets', 'tech', 'entertainment', 'education', 'lifestyle', 'world', 'science'].map((k) => `<option value="${k}" ${k === a.category ? 'selected' : ''}>${esc(cat(k).name)}</option>`).join('')}</select></label>
        <label>Why it is trending<textarea name="whyTrending" rows="3">${esc(a.whyTrending)}</textarea></label>
        <label>What happened<textarea name="whatHappened" rows="6">${esc(a.whatHappened)}</textarea></label>
        <label>Key facts (one per line)<textarea name="keyFacts" rows="4">${esc((a.keyFacts || []).join('\n'))}</textarea></label>
        <label>What it means<textarea name="whatItMeans" rows="3">${esc(a.whatItMeans)}</textarea></label>
        <div class="acts"><button class="btn sm" type="submit" name="pub" value="1">Save and publish</button><button class="btn ghost sm" type="submit">Save draft</button></div>
        <details><summary style="cursor:pointer;font-size:14px">Sources</summary><ol class="sources">${a.sources.map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.title)}</a> ${esc(s.source || '')}</li>`).join('')}</ol></details>
      </form></div>`;
  }

  async function act(id, what, btn) {
    if (what === 'edit') { const f = root.querySelector('#ed-' + id); f.hidden = !f.hidden; return; }
    btn.disabled = true;
    await call('/api/admin/article', { id, status: what });
    toast(what === 'published' ? 'Published' : what === 'rejected' ? 'Rejected' : 'Unpublished');
    load();
  }

  async function saveEdit(e, id) {
    e.preventDefault();
    const f = e.target; const fd = new FormData(f);
    const body = { id, title: fd.get('title'), dek: fd.get('dek'), category: fd.get('category'), whyTrending: fd.get('whyTrending'), whatHappened: fd.get('whatHappened'), whatItMeans: fd.get('whatItMeans'), keyFacts: String(fd.get('keyFacts')).split('\n').map((x) => x.trim()).filter(Boolean) };
    if (e.submitter && e.submitter.name === 'pub') body.status = 'published';
    await call('/api/admin/article', body);
    toast(body.status ? 'Saved and published' : 'Draft saved');
    load();
  }

  return {
    render(el) {
      root = el;
      document.title = 'Admin | TrendPulse';
      token ? load().catch((e) => { root.innerHTML = `<div class="wrap"><div class="empty"><h2>Admin failed to load</h2><p>${esc(e.message)}</p></div></div>`; }) : login();
    },
  };
})();
