const $ = s => document.querySelector(s);
const I = { grid: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>', layers: '<path d="m12 3 9 5-9 5-9-5zM3 12.5l9 5 9-5M3 16.5l9 5 9-5"/>', bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.500 1 2.500h6c0-1 .2-1.700 1-2.500A6 6 0 0 0 12 3z"/>', cal: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', flame: '<path d="M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3-1-5 1-9z"/>', check: '<path d="m5 12 5 5 9-10"/>', spark: '<path d="M12 3l2 7 7 2-7 2-2 7-2-7-7-2 7-2z"/>', sync: '<path d="M20 7v5h-5M4 17v-5h5M6 9a7 7 0 0 1 12-2l2 3M18 15a7 7 0 0 1-12 2l-2-3"/>', plus: '<path d="M12 5v14M5 12h14"/>', x: '<path d="m6 6 12 12M18 6 6 18"/>', left: '<path d="m15 6-6 6 6 6"/>', right: '<path d="m9 6 6 6-6 6"/>', eye: '<path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z"/><circle cx="12" cy="12" r="2.500"/>', people: '<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 .8 3 2.700 3 5.500"/>', heart: '<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>', out: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>', list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>' };
const ic = n => `<svg class="i" viewBox="0 0 24 24" aria-hidden="true">${I[n]}</svg>`;
const BLOBS = ['<path d="M50 88C10 60 6 40 14 24c9-17 29-14 36 2 7-16 27-19 36-2 8 16 4 36-36 64z"/>', '<path d="m50 4 10 17 19-7-2 20 20 5-13 15 13 15-20 5 2 20-19-7-10 17-10-17-19 7 2-20-20-5 13-15L3 39l20-5-2-20 19 7z"/>', '<path d="M50 50a22 22 0 1 1 22-22 22 22 0 1 1 0 44 22 22 0 1 1-44 0 22 22 0 1 1 0-44z"/>', '<path d="M8 92C4 40 40 6 94 8c4 52-32 88-86 84z"/>'];
const PAGES = [['overview', 'Overview', 'grid', 'Analytics'], ['platforms', 'Platforms', 'layers'], ['bank', 'Content bank', 'bulb', 'Strategy'], ['calendar', 'Content calendar', 'cal'], ['trends', 'Trending topics', 'flame'], ['audit', 'Full audit', 'check']];

const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { } } };
const saved = store.get('ccdemo.data', null), prefs = store.get('ccdemo.prefs', {});
const S = { page: 'overview', acct: prefs.acct || 'se', weeks: prefs.weeks || 4, plat: null, chart: null, cal: prefs.cal || 'month', month: today().slice(0, 7), scope: 'near', bank: '', limit: 40, lane: {},
  items: saved?.items || [], metrics: saved?.metrics || {}, channels: saved?.channels || {}, at: saved?.at || 0,
  syncing: false, progress: 0, error: null, bad: {}, trends: {}, audits: {}, tags: null, busy: {}, fail: {}, name: '' };
let mcp, db, sample, webSearch = false;
const edits = new Map(); // changes made while a sync is running win over what that sync read

/* ---------- selectors ---------- */
const inAcct = i => S.acct === 'all' || i.accts.includes(S.acct);
const items = () => S.items.filter(inAcct);
const plats = () => PLATFORMS.filter(p => S.acct === 'all' || p.acct === S.acct);
const rowsOf = p => S.metrics[p.id] || [];
const acctName = () => S.acct === 'all' ? 'All accounts' : ACCOUNTS[S.acct].name;
const published = (a, b) => items().filter(i => i.status === 'Published' && i.date >= a && i.date <= b);
const lastLogged = () => plats().map(p => { const r = rowsOf(p).filter(r => r[p.main] != null); return r.at(-1)?.start; }).filter(Boolean).sort().at(-1);

/* ---------- data ---------- */
const SAY = {};
const DENIED = ['needs_reauth', 'server_not_connected', 'blocked_by_policy', 'approval_required', 'consent_required', 'not_in_manifest'];
const say = e => SAY[e?.code] || e?.message || 'Something went wrong. Try again.';

async function readView(view_url, props, tick) {
  const out = []; let cursor;
  for (let n = 0; n < 60; n++) {
    const data = { mode: 'view', view_url, page_size: 100, ...(props && { filter_properties: props }), ...(cursor && { start_cursor: cursor }) };
    let r;
    try { r = await mcp.callTool('demo', 'query', { data }, { cache: false }); }
    catch (e) {
      if (!e?.retryable) throw e;
      await new Promise(ok => setTimeout(ok, Math.min(e.retryAfterMs || 1500, 20000)));
      r = await mcp.callTool('demo', 'query', { data }, { cache: false });
    }
    const p = r.payload;
    if (!Array.isArray(p?.results)) throw { message: 'The sample data couldn’t be read.' };
    out.push(...p.results); tick?.(out.length);
    if (!p.has_more || !p.next_cursor) break;
    cursor = p.next_cursor;
  }
  return out;
}
const keep = () => store.set('ccdemo.data', { at: S.at, items: S.items, metrics: S.metrics, channels: S.channels });

async function sync() {
  if (S.syncing) return;
  if (!mcp) { S.error = 'Still loading. Try again in a moment.'; return render(); }
  S.syncing = true; S.error = null; S.progress = 0; edits.clear(); render();
  try {
    // First call on its own: this is the one that asks for permission.
    const ch = await readView(CHANNELS_VIEW, ['Name']);
    S.channels = Object.fromEntries(ch.map(r => [pageId(r.url), r.Name || 'Other']));
    const jobs = PLATFORMS.map(p => readView(p.view).then(r => { S.metrics[p.id] = cleanRows(r); delete S.bad[p.id]; }, e => { S.bad[p.id] = say(e); }));
    const rows = await readView(CONTENT.view, CONTENT.props, n => { S.progress = n; syncButton(); });
    await Promise.all(jobs);
    S.items = rows.map(r => toItem(r, S.channels)).map(i => ({ ...i, ...edits.get(i.url) }));
    S.at = Date.now(); keep();
  } catch (e) {
    S.error = say(e);
    if (DENIED.includes(e?.code)) { S.items = []; S.metrics = {}; S.at = 0; try { localStorage.removeItem('ccdemo.data'); } catch { } }
  }
  S.syncing = false; render();
}

async function saveItem(url, change, undoing) {
  const it = S.items.find(i => i.url === url); if (!it) return;
  if (!mcp) return toast('Still loading. Try again in a moment.');
  change = Object.fromEntries(Object.entries(change).filter(([k, v]) => v !== it[k]));
  if (!Object.keys(change).length) return;
  const before = Object.fromEntries(Object.keys(change).map(k => [k, it[k]]));
  const props = {};
  if ('status' in change) props.Status = change.status;
  if ('date' in change) { // keep any publish time, and move the end of a date range by the same number of days
    props['date:Publish date:start'] = change.date ? change.date + (it.time || '') : null;
    if (change.date) props['date:Publish date:is_datetime'] = it.time ? 1 : 0;
    if (change.date && it.date && it.end && !change.end) { before.end = it.end; change.end = add(it.end, gap(it.date, change.date)) + it.end.slice(10); }
    if (change.end) props['date:Publish date:end'] = change.end;
  }
  Object.assign(it, change); edits.set(url, { ...edits.get(url), ...change }); render();
  try {
    await mcp.callTool('demo', 'update', { page_id: pageId(url), command: 'update_properties', properties: props });
    keep(); toast(undoing ? 'Change undone.' : 'Saved in this browser.', undoing ? null : () => saveItem(url, before, true));
  } catch (e) {
    const cur = S.items.find(i => i.url === url); if (cur) Object.assign(cur, before);
    edits.set(url, { ...edits.get(url), ...before }); render(); toast('Not saved. ' + say(e));
  }
}
async function addItem({ name, date, chan, body }) {
  const acct = S.acct === 'ai' ? 'ai' : 'se', props = { Name: name, Status: 'Idea', Account: [ACCOUNTS[acct].id] };
  if (date) { props['date:Publish date:start'] = date; props['date:Publish date:is_datetime'] = 0; }
  if (chan) props.Channel = [chan];
  const r = await mcp.callTool('demo', 'create', { parent: { type: 'data_source_id', data_source_id: CONTENT.ds }, pages: [{ properties: props, ...(body && { content: body }) }] });
  const id = pageId(r.payload?.pages?.[0]?.url || r.payload?.pages?.[0]?.id || '');
  if (id) { S.items.push({ url: 'demo/' + id, name, status: 'Idea', date: date || '', ch: chan ? [S.channels[chan]] : [], accts: [acct], type: [], camp: [], link: '' }); keep(); }
}

/* ---------- shared pieces ---------- */
const pill = (now, was, pts) => { if (now == null || was == null || (!pts && !was)) return ''; const d = pts ? now - was : (now - was) / was * 100; if (Math.abs(d) < (pts ? .05 : .5)) return '<span class="pill">No change</span>'; return `<span class="pill ${d < 0 ? 'dn' : 'upp'}">${d < 0 ? '↓' : '↑'} ${Math.abs(d).toFixed(pts ? 1 : 0)}${pts ? ' pts' : '%'}</span>`; };
const tile = (n, icon, t, big, extra, sub) => `<div class="tile c${n}"><svg class="blob" viewBox="0 0 100 100" aria-hidden="true">${BLOBS[n]}</svg>${ic(icon)}<p class="t">${esc(t)}</p><p class="big num">${esc(big)}${extra || ''}</p><p class="small">${esc(sub)}</p></div>`;
const seg = (act, opts, cur) => `<div class="seg">${opts.map(([v, l, i]) => `<button data-act="${act}" data-v="${v}" aria-pressed="${String(v) === String(cur)}">${i ? ic(i) : ''}${esc(l)}</button>`).join('')}</div>`;
const st = s => `<span class="st" style="--k:${STATUS_COLOR[STATUSES.indexOf(s)] || 'var(--well)'}">${esc(s)}</span>`;
const line = (i, right) => `<button class="li" data-act="open" data-v="${esc(i.url)}"><div><h3>${esc(i.name)}</h3><p class="small mute">${esc([i.date ? nice(i.date) : 'No date', i.ch.join(', ')].filter(Boolean).join(' · '))}</p></div>${right ?? st(i.status)}</button>`;
const mark = (ok, [t, d]) => `<div class="li"><span class="mk ${ok ? '' : 'x'}">${ok ? '✓' : '×'}</span><div><h3>${esc(t)}</h3><p class="small mute">${esc(d)}</p></div></div>`;
const head = (h, p, right = '') => `<div class="head"><div><h1>${esc(h)}</h1><p>${esc(p)}</p></div><div class="row">${right}</div></div>`;
const weekSeg = () => seg('weeks', [[4, '4 weeks'], [8, '8 weeks'], [12, '12 weeks']], S.weeks);
const ago = t => { const m = Math.round((Date.now() - t) / 6e4); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : nice(iso(new Date(t))); };

/* ---------- pages ---------- */
const VIEWS = {
  overview() {
    const t = today(), n = S.weeks * 7, now = published(add(t, -n + 1), t), was = published(add(t, -2 * n + 1), add(t, -n));
    const main = plats().filter(p => !p.weekly).map(p => ({ p, w: windowOf(rowsOf(p), S.weeks, r => r[p.main]) })).filter(x => x.w.now != null).sort((a, b) => b.w.now - a.w.now)[0];
    const gr = plats().filter(p => p.grow).map(p => ({ p, w: windowOf(rowsOf(p), S.weeks, growth(p, rowsOf(p))), odd: oddGrowth(rowsOf(p), p.grow) })).filter(x => x.w.n);
    const gained = gr.reduce((a, x) => a + x.w.sum, 0), gWas = gr.length && gr.every(x => x.w.sumWas != null) ? gr.reduce((a, x) => a + x.w.sumWas, 0) : null;
    const next = items().filter(i => i.status !== 'Published' && i.date >= t && i.date <= add(t, 14)), ready = next.filter(i => i.status === 'Ready to publish').length;
    const last = lastLogged(), odd = gr.filter(x => x.odd.length);
    const cp = plats().find(p => p.id === S.chart) || main?.p || plats()[0];
    const yr = published(add(t, -364), t), wd = [0, 0, 0, 0, 0, 0, 0]; yr.forEach(i => wd[(day(i.date).getDay() + 6) % 7]++);
    const top = Math.max(...wd, 1), m0 = add(monday(t), -77), wk = Array.from({ length: 12 }, (_, k) => published(add(m0, k * 7), add(m0, k * 7 + 6)).length), hit = wk.filter(Boolean).length;
    const late = items().filter(i => i.date && i.date < t && i.date >= add(t, -60) && !['Published', 'Idea'].includes(i.status)).sort((a, b) => a.date < b.date ? 1 : -1);
    const recent = items().filter(i => i.status === 'Published' && i.date <= t).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 6);
    const h = new Date().getHours(), hi = `Good ${h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'}${S.name ? ', ' + S.name : ''}`;
    return head(hi, `${acctName()} published ${plural(now.length, 'post')} in the last ${S.weeks} weeks. ${late.length ? plural(late.length, 'recent piece') + ' went past the publish date without being marked Published.' : 'Nothing recent is overdue.'}`, weekSeg() + `<button class="btn go" data-act="log">${ic('plus')}Log a week</button>`)
      + staleNote(last)
      + `<div class="tiles">${tile(0, 'cal', 'Posts published', now.length, pill(now.length, was.length), `${was.length} in the ${S.weeks} weeks before`)}
      ${tile(1, 'eye', main ? `${main.p.label}, ${main.p.name}` : 'Views per post', fmt(main?.w.now), main ? pill(main.w.now, main.w.was) : '', main ? `${plural(main.w.n, 'logged week')} to ${nice(add(main.w.to, 6))}` : 'Log a week to see this')}
      ${tile(2, 'people', 'New followers', gr.length ? '+' + fmt(gained) : 'Not logged', pill(gained, gWas), gr.length ? gr.map(x => `${x.p.name} +${fmt(x.w.sum)}`).join(' · ') : 'Log a week to see this')}
      ${tile(3, 'check', 'Due in the next 14 days', next.length, '', next.length ? `${ready} ready to publish` : 'The next two weeks are empty')}</div>
      ${odd.length ? `<p class="small mute" style="margin:0 4px 14px">Left out of new followers: ${odd.map(x => x.odd.map(r => `${esc(x.p.name)}, week of ${nice(r.start)}, logged as ${r[x.p.grow].toLocaleString('en-GB')}`).join('; ')).join('; ')}. It looks like a running total, not a weekly gain.</p>` : ''}
      <div class="grid"><div class="col">
        <section class="card"><div class="ch"><h2>${esc(cp.label)} by week</h2>${seg('chart', plats().map(p => [p.id, p.name]), cp.id)}</div>${chart(cp)}</section>
        <section class="card"><div class="ch"><h2>Recently published</h2><a class="small" href="#calendar">Open calendar</a></div>${recent.map(i => line(i, i.link.startsWith('https://') ? '<span class="pill">Has link</span>' : '')).join('') || '<p class="mute">Nothing marked Published yet.</p>'}</section>
      </div><div class="col">
        <section class="card"><div class="ch"><h2>Needs attention</h2><span class="pill dn">${late.length}</span></div>${late.slice(0, 5).map(i => line(i)).join('') || '<p class="mute">Nothing is overdue.</p>'}</section>
        <section class="card"><div class="ch"><h2>When you publish</h2><span class="small mute">Last 12 months</span></div><div class="bars">${wd.map((v, k) => `<div class="${v === top && yr.length ? 'on' : ''}">${v}<i style="height:${v / top * 68}%"></i>${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][k]}</div>`).join('')}</div></section>
        <section class="card"><h2>Posting consistency</h2><div class="weeks" role="img" aria-label="${hit} of the last 12 weeks had a post">${wk.map((v, k) => `<i class="${v ? 'y' : ''}" title="Week of ${nice(add(m0, k * 7))}: ${plural(v, 'post')}"></i>`).join('')}</div><p><b>${hit} of the last 12 weeks</b> <span class="mute">had at least one post.</span></p></section>
      </div></div>`;
  },

  platforms() {
    const ps = plats(), p = ps.find(x => x.id === S.plat) || ps[0], rows = rowsOf(p), w = windowOf(rows, S.weeks, r => r[p.main]);
    const g = p.grow ? windowOf(rows, S.weeks, growth(p, rows)) : null, rt = windowOf(rows, S.weeks, p.rate), tot = p.total && rows.filter(r => r[p.total] != null).at(-1);
    const f = findings(p, rows, S.items);
    return head('Platforms', 'Weekly numbers, what’s working and what isn’t, one platform at a time.', weekSeg())
      + `<div class="row" style="margin-bottom:16px">${seg('plat', ps.map(x => [x.id, x.name]), p.id)}<span class="sp"></span><button class="btn go" data-act="log" data-v="${p.id}">${ic('plus')}Log a week</button></div>`
      + (S.bad[p.id] ? `<div class="note warn"><p>${esc(p.name)} didn’t load. ${esc(S.bad[p.id])}</p></div>` : '') + staleNote(rows.filter(r => r[p.main] != null).at(-1)?.start, p)
      + `<div class="tiles t3">${tile(0, 'people', tot ? 'Total followers' : 'New followers', tot ? tot[p.total].toLocaleString('en-GB') : g?.n ? '+' + fmt(g.sum) : 'Not logged', tot ? '' : pill(g?.sum, g?.sumWas), tot ? `+${fmt(g?.sum || 0)} in ${plural(g?.n || 0, 'logged week')}` : g?.n ? `Across ${plural(g.n, 'logged week')}` : 'Your tracker has no follower column here')}
      ${tile(1, 'eye', p.label, fmt(w.now), pill(w.now, w.was), w.n ? `${plural(w.n, 'logged week')} to ${nice(add(w.to, 6))}` : 'No weeks logged')}
      ${tile(2, 'heart', 'Engagement rate', rt.now == null ? 'Not logged' : rt.now.toFixed(1) + '%', pill(rt.now, rt.was, true), rt.now == null ? 'Not available from this tracker' : p.id === 'tiktok' ? 'Likes, comments and shares per view' : 'As logged from LinkedIn')}</div>
      <div class="grid"><div class="col"><section class="card"><h2 style="margin-bottom:12px">${esc(p.label)} by week</h2>${chart(p)}</section>
      <section class="card"><div class="ch"><h2>Logged weeks</h2></div>${rows.length ? `<div class="scroll"><table><thead><tr><th>Week</th>${p.fields.map(x => `<th>${esc(x[1])}</th>`).join('')}</tr></thead><tbody>${[...rows].reverse().map(r => `<tr><td>${nice(r.start)}</td>${p.fields.map(x => `<td>${r[x[0]] == null ? '–' : esc(r[x[0]].toLocaleString('en-GB'))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '<p class="mute">No weeks logged yet.</p>'}</section></div>
      <div class="col"><section class="card"><div class="ch"><h2>What’s working</h2><span class="pill upp">${f.good.length}</span></div>${f.good.map(x => mark(1, x)).join('') || '<p class="mute">Nothing stands out in the logged numbers yet.</p>'}</section>
      <section class="card"><div class="ch"><h2>What’s not working</h2><span class="pill dn">${f.bad.length}</span></div>${f.bad.map(x => mark(0, x)).join('') || '<p class="mute">No warning signs in the logged numbers.</p>'}</section></div></div>`;
  },

  bank() {
    const ideas = items().filter(i => i.status === 'Idea'), blank = ideas.filter(i => i.name === 'Untitled'), all = [...blank, ...ideas.filter(i => i.name !== 'Untitled')], q = S.bank.toLowerCase(), hit = all.filter(i => !q || (i.name + ' ' + i.ch.join(' ') + ' ' + i.camp.join(' ')).toLowerCase().includes(q)).reverse();
    return head('Content bank', `${plural(all.length - blank.length, 'idea')} waiting. Open one to give it a date or move it on.${blank.length ? ` ${plural(blank.length, 'more row')} with no title ${blank.length === 1 ? 'is' : 'are'} at the end.` : ''}`, `<button class="btn go" data-act="new">${ic('plus')}Add idea</button>`)
      + `<div class="row" style="margin-bottom:14px"><input id="bankq" type="search" placeholder="Filter by title, channel or campaign" aria-label="Filter ideas" value="${esc(S.bank)}" style="flex:1 1 240px;max-width:440px"><span class="mute">${plural(hit.length, 'match').replace('matchs', 'matches')}</span></div>`
      + `<section class="card">${hit.slice(0, S.limit).map(i => line(i, i.camp[0] ? `<span class="pill">${esc(i.camp[0])}</span>` : '')).join('') || '<p class="mute">No ideas match. Clear the filter or add one.</p>'}${hit.length > S.limit ? '<p style="text-align:center;padding-top:14px"><button class="btn" data-act="more">Show 40 more</button></p>' : ''}</section>`;
  },

  calendar() {
    const t = today(), open = items().filter(i => !['Published', 'Idea'].includes(i.status)), wk = items().filter(i => i.status !== 'Published' && i.date >= monday(t) && i.date <= add(monday(t), 6));
    const mth = items().filter(i => i.status === 'Published' && i.date.slice(0, 7) === t.slice(0, 7)).length;
    const body = S.cal === 'month' ? month() : S.cal === 'pipeline' ? pipeline() : table();
    return head('Content calendar', 'Drag a card, or open it, to change its date or status.', `<button class="btn go" data-act="new">${ic('plus')}Add idea</button>`)
      + `<div class="tiles">${tile(0, 'layers', 'In pipeline', open.length, '', `${open.filter(i => i.status === 'Ready To Review').length} waiting for review`)}${tile(1, 'cal', 'Due this week', wk.length, '', `${nice(monday(t))} to ${nice(add(monday(t), 6))}`)}${tile(2, 'check', 'Ready to publish', open.filter(i => i.status === 'Ready to publish').length, '', 'Approved and waiting')}${tile(3, 'spark', 'Published this month', mth, '', day(t).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }))}</div>`
      + `<section class="card"><div class="ch">${seg('cal', [['month', 'Month', 'cal'], ['pipeline', 'Pipeline', 'layers'], ['list', 'List', 'list']], S.cal)}${S.cal === 'month' ? `<div class="row"><button class="btn" data-act="mon" data-v="-1" aria-label="Previous month">${ic('left')}</button><b>${day(S.month + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</b><button class="btn" data-act="mon" data-v="1" aria-label="Next month">${ic('right')}</button><button class="btn" data-act="mon" data-v="0">Today</button></div>` : seg('scope', [['near', 'Last 30 days onward'], ['all', 'Everything']], S.scope)}</div>${body}</section>`;
  },

  trends() {
    const key = S.acct === 'ai' ? 'ai' : 'se', d = S.trends[key], tags = S.tags || DEFAULT_TAGS, busy = S.busy.trends;
    return head('Trending topics', 'Example topics. In the private version, Claude searches the web for these and suggests an angle.', `${d ? `<span class="mute small">Shown ${ago(d.at)}</span>` : ''}<button class="btn go ${busy ? 'spin' : ''}" data-act="trends" ${busy || !sample || !webSearch ? 'disabled' : ''}>${ic('sync')}${busy ? 'Loading examples' : d ? 'Show again' : 'Show example topics'}</button>`)
      + (S.fail.trends ? `<div class="note warn"><p>${esc(S.fail.trends)}</p></div>` : '')
      + `<section class="card" style="margin-bottom:14px"><div class="ch"><h2>Hashtags and phrases to watch</h2><span class="small mute">${tags.length} active</span></div><div class="tags">${tags.map((x, i) => `<span class="tag">${esc(x)}<button data-act="untag" data-v="${i}" aria-label="Remove ${esc(x)}">${ic('x')}</button></span>`).join('')}</div><form class="row" data-form="tag"><input id="newtag" name="tag" maxlength="40" required placeholder="Add a hashtag or phrase" aria-label="Add a hashtag or phrase" style="flex:1 1 200px;max-width:360px"><button class="btn">${ic('plus')}Add</button></form></section>`
      + (d ? `<div class="two">${d.topics.map((x, i) => `<article class="card topic"><div class="row"><span class="pill ${x.heat === 'hot' ? 'dn' : ''}">${x.heat === 'hot' ? 'Hot now' : 'Building'}</span><span class="small mute">${esc((x.platforms || []).join(', '))}</span></div><h2 style="margin:12px 0 6px">${esc(x.title)}</h2><p>${esc(x.why)}</p><p style="margin-top:10px"><b>Your angle:</b> ${esc(x.angle)}</p><p class="quote">${esc(x.hook)}</p><div class="row">${/^https:\/\//.test(x.url || '') ? `<a class="small" href="${esc(x.url)}">Read the source</a>` : '<span></span>'}<button class="btn" data-act="send" data-v="${i}" ${x.sent ? 'disabled' : ''}>${ic(x.sent ? 'check' : 'plus')}${x.sent ? 'In content bank' : 'Add to content bank'}</button></div></article>`).join('')}</div><p class="small mute" style="margin:14px 4px">These are written examples, not live trends.</p>`
        : `<section class="card empty"><h2>No topics shown yet</h2><p>${sample === null ? 'Asking Claude isn’t available in this view.' : sample && !webSearch ? 'Web search isn’t available in this view.' : 'Press Show example topics.'}</p></section>`);
  },

  audit() {
    const d = S.audits[S.acct], busy = S.busy.audit;
    return head('Full audit', `What to keep, fix and make next for ${acctName()}. This example is worked out by simple rules from the sample numbers.`, `${d ? `<span class="mute small">Run ${ago(d.at)}</span>` : ''}<button class="btn go ${busy ? 'spin' : ''}" data-act="audit" ${busy || !sample || !S.at ? 'disabled' : ''}>${ic(busy ? 'sync' : 'spark')}${busy ? 'Reading your numbers' : d ? 'Run again' : 'Run audit'}</button>`)
      + (S.fail.audit ? `<div class="note warn"><p>${esc(S.fail.audit)}</p></div>` : '')
      + (d ? `<section class="card c1" style="background:var(--c);margin-bottom:14px"><h2 style="font-size:clamp(22px,3vw,30px)">${esc(d.headline)}</h2><p style="margin-top:8px;max-width:72ch">${esc(d.summary)}</p></section><div class="two"><section class="card"><h2>Keep doing</h2>${d.keep.map(x => mark(1, [x.title, x.detail])).join('')}</section><section class="card"><h2>Fix</h2>${d.fix.map(x => mark(0, [x.title, x.detail])).join('')}</section></div>
        <section class="card" style="margin-top:14px"><h2>Make next</h2>${d.next.map((x, i) => `<div class="li"><div><h3>${esc(x.title)}</h3><p class="small mute">${esc(x.detail)}</p></div>${inBank(x.title) ? `<button class="btn" data-act="open" data-v="${esc(inBank(x.title).url)}">Open post</button>` : `<button class="btn" data-act="sendnext" data-v="${i}" ${x.sent ? 'disabled' : ''}>${ic(x.sent ? 'check' : 'plus')}${x.sent ? 'In content bank' : 'Add to content bank'}</button>`}</div>`).join('')}</section>`
        : `<section class="card empty"><h2>No audit yet</h2><p>${sample === null ? 'Asking Claude isn’t available in this view.' : 'Press Run audit. It takes a second or two.'}</p></section>`);
  },
};
// The audit often suggests finishing a post that already exists; open that one rather than add a duplicate.
const plain = s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const inBank = title => { const t = plain(title); return t && items().filter(i => plain(i.name) === t).sort((a, b) => (a.status === 'Published') - (b.status === 'Published'))[0]; };
const DEFAULT_TAGS = ['content tips', 'small business', 'behind the scenes', '#contentcreator', 'AI at work'];

function staleNote(last, p) {
  if (!S.at) return '';
  if (!last) return `<div class="note warn"><p><b>No weekly numbers logged${p ? ' for ' + esc(p.name) : ''} yet.</b> Log a week to start the charts.</p></div>`;
  const n = Math.floor(gap(add(last, 7), today()) / 7);
  return n < 2 ? '' : `<div class="note warn"><p><b>Weekly numbers stop at ${nice(add(last, 6))}.</b> ${n} weeks haven’t been logged, so the figures below describe that period, not now. Publishing counts are up to date.</p><button class="btn" data-act="log" data-v="${p?.id || ''}">Log a week</button></div>`;
}
const chart = p => rowsOf(p).filter(r => r[p.main] != null).length > 1 ? `<div class="tipbox"><svg class="chart" data-p="${p.id}" role="img" aria-label="${esc(p.name)} ${esc(p.label.toLowerCase())} by week"></svg><div class="tip" hidden></div></div>` : '<p class="mute">Log at least two weeks to draw this chart.</p>';
function drawChart(svg) {
  const p = PLATFORMS.find(x => x.id === svg.dataset.p), rows = rowsOf(p).filter(r => r[p.main] != null).slice(-26), W = svg.clientWidth, H = 230; if (!W || rows.length < 2) return;
  const raw = Math.max(...rows.map(r => r[p.main])) || 1, mag = 10 ** Math.floor(Math.log10(raw)), max = [1, 1.5, 2, 3, 4, 5, 7.5, 10].map(k => k * mag).find(k => k >= raw), L = 46, R = 14, T = 12, B = 28;
  const x = i => L + i / (rows.length - 1) * (W - L - R), y = v => T + (1 - v / max) * (H - T - B), pts = rows.map((r, i) => `${x(i).toFixed(1)},${y(r[p.main]).toFixed(1)}`), step = Math.ceil(rows.length / Math.max(2, Math.floor((W - L) / 74)));
  svg.innerHTML = [0, .5, 1].map(k => `<line x1="${L}" x2="${W - R}" y1="${y(max * k)}" y2="${y(max * k)}" stroke="var(--line)"/><text x="${L - 8}" y="${y(max * k) + 4}" text-anchor="end">${fmt(max * k)}</text>`).join('')
    + `<path d="M${pts[0]}L${pts.join('L')}L${x(rows.length - 1)},${y(0)}L${L},${y(0)}Z" fill="var(--lime)" opacity=".5"/><path d="M${pts.join('L')}" fill="none" stroke="var(--go)" stroke-width="2.500" stroke-linejoin="round"/>`
    + rows.map((r, i) => `<circle cx="${x(i)}" cy="${y(r[p.main])}" r="4" fill="var(--card)" stroke="var(--go)" stroke-width="2.500"/>` + (i % step ? '' : `<text x="${x(i)}" y="${H - 6}" text-anchor="${i ? i === rows.length - 1 ? 'end' : 'middle' : 'start'}">${day(r.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</text>`)).join('');
  const tip = svg.nextElementSibling;
  svg.onpointermove = e => { const i = Math.max(0, Math.min(rows.length - 1, Math.round((e.clientX - svg.getBoundingClientRect().left - L) / (W - L - R) * (rows.length - 1)))); tip.hidden = false; tip.textContent = `Week of ${nice(rows[i].start)}: ${rows[i][p.main].toLocaleString('en-GB')}`; tip.style.left = Math.max(90, Math.min(W - 90, x(i))) + 'px'; };
  svg.onpointerleave = () => { tip.hidden = true; };
}

const near = i => S.scope === 'all' || (i.date ? i.date >= add(today(), -30) : i.status !== 'Published' && i.status !== 'Idea');
function month() {
  const first = S.month + '-01', start = monday(first), dim = new Date(+S.month.slice(0, 4), +S.month.slice(5), 0).getDate(), cells = Math.ceil((gap(start, first) + dim) / 7) * 7, by = {};
  items().forEach(i => { if (i.date) (by[i.date] ||= []).push(i); });
  return `<div class="cal">${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => `<b>${d}</b>`).join('')}${Array.from({ length: cells }, (_, k) => { const d = add(start, k), l = by[d] || []; return `<div class="day ${d.slice(0, 7) === S.month ? '' : 'out'} ${d === today() ? 'now' : ''}" data-drop="date" data-v="${d}"><span>${+d.slice(8)}</span>${l.slice(0, 4).map(i => `<button class="ev" draggable="true" data-act="open" data-v="${esc(i.url)}" title="${esc(i.name + ', ' + i.status)}" aria-label="${esc(i.name + ', ' + i.status)}" style="--k:${STATUS_COLOR[STATUSES.indexOf(i.status)] || 'var(--well)'}">${esc(i.name)}</button>`).join('')}${l.length > 4 ? `<button class="small mute" data-act="dayall" data-v="${d}">+${l.length - 4} more</button>` : ''}</div>`; }).join('')}</div><div class="row" style="margin-top:14px">${STATUSES.map(st).join('')}</div>`;
}
function pipeline() {
  const l = items().filter(near).sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1);
  return `<div class="pipe">${STATUSES.map(s => { const c = l.filter(i => i.status === s), n = S.lane[s] || 12; return `<div class="lane" data-drop="status" data-v="${esc(s)}"><header>${st(s)}<span class="mute num">${c.length}</span></header>${c.slice(0, n).map(i => `<button class="pc" draggable="true" data-act="open" data-v="${esc(i.url)}"><h3>${esc(i.name)}</h3><p class="small mute"><span>${esc(i.ch.join(', '))}</span><span>${i.date ? nice(i.date) : 'No date'}</span></p></button>`).join('') || '<p class="small mute" style="text-align:center;padding-top:20px">Nothing here</p>'}${c.length > n ? `<button class="btn" style="width:100%" data-act="lane" data-v="${esc(s)}">Show more</button>` : ''}</div>`; }).join('')}</div>`;
}
function table() {
  const l = items().filter(near).sort((a, b) => (a.date || '9') < (b.date || '9') ? -1 : 1);
  return l.slice(0, S.limit).map(i => line(i)).join('') + (l.length > S.limit ? '<p style="text-align:center;padding-top:14px"><button class="btn" data-act="more">Show 40 more</button></p>' : '') || '<p class="mute">Nothing in this range.</p>';
}

/* ---------- render ---------- */
const seen = new ResizeObserver(l => l.forEach(e => drawChart(e.target)));
function syncButton() {
  const b = $('#sync'); b.disabled = S.syncing; b.classList.toggle('spin', S.syncing);
  b.innerHTML = ic('sync') + (S.syncing ? 'Loading sample data' : 'Reset sample data');
}
function render() {
  const act = document.activeElement, id = act?.id, pos = act?.selectionStart, pipeX = $('.pipe')?.scrollLeft;
  $('#account').value = S.acct; $('#logo').textContent = S.acct === 'ai' ? 'AI' : 'E';
  $('#nav').innerHTML = PAGES.map(([k, l, i, g]) => (g ? `<p class="lab">${g}</p>` : '') + `<a href="#${k}" ${S.page === k ? 'aria-current="page"' : ''}>${ic(i)}${l}${k === 'bank' && S.items.length ? `<b>${items().filter(x => x.status === 'Idea' && x.name !== 'Untitled').length}</b>` : ''}</a>`).join('');
  const up = items().filter(i => i.status !== 'Published' && i.date >= today()).sort((a, b) => a.date < b.date ? -1 : 1)[0];
  $('#upnext').hidden = !up; if (up) { $('#upnext').dataset.act = 'open'; $('#upnext').dataset.v = up.url; $('#upnext').innerHTML = `<span class="small">Up next, ${nice(up.date)}</span><h3>${esc(up.name)}</h3><span class="small">${esc(up.status)}</span>`; }
  syncButton();
  $('#banner').innerHTML = S.error && S.at ? `<div class="note warn"><p>${esc(S.error)}</p></div>` : '';
  seen.disconnect();
  const needs = !S.at && !['trends'].includes(S.page);
  $('#view').innerHTML = needs ? `<section class="card empty"><h2>${S.syncing ? 'Loading the sample data' : 'Load the sample data'}</h2><p>${S.error ? esc(S.error) : S.syncing ? 'This takes a moment.' : mcp === undefined ? 'Starting up.' : 'Everything shown here is made up.'}</p>${S.syncing ? '' : '<button class="btn go" data-act="sync">Load sample data</button>'}</section>` : VIEWS[S.page]();
  document.querySelectorAll('.chart').forEach(c => seen.observe(c));
  if (pipeX && $('.pipe')) $('.pipe').scrollLeft = pipeX;
  if (id && document.activeElement?.id !== id && $('#view').querySelector('#' + CSS.escape(id))) { const e = $('#' + CSS.escape(id)); e.focus(); if (pos != null) try { e.setSelectionRange(pos, pos); } catch { } }
  document.title = PAGES.find(p => p[0] === S.page)[1] + ' | Social command center demo';
}
const setPrefs = () => store.set('ccdemo.prefs', { acct: S.acct, weeks: S.weeks, cal: S.cal });
let toastT;
function toast(msg, undo) { const t = $('#toast'); t.hidden = false; t.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button>Undo</button>' : ''}`; if (undo) t.querySelector('button').onclick = () => { t.hidden = true; undo(); }; clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 7000); }

/* ---------- dialogs ---------- */
let modal = null;
function show(kind, arg, html) { modal = { kind, arg }; const d = $('#dlg'); d.innerHTML = html; if (!d.open) { d.showModal(); d.querySelector('form input, form select')?.focus(); } }
const DIALOGS = {
  item(url) {
    const i = S.items.find(x => x.url === url); if (!i) return;
    show('item', url, `<div class="ch"><h2 style="flex:1">${esc(i.name)}</h2><button data-act="close" aria-label="Close" class="btn">${ic('x')}</button></div><p class="mute">${esc([i.ch.join(', '), i.type.join(', '), i.camp.join(', '), i.accts.map(a => ACCOUNTS[a].name).join(', ')].filter(Boolean).join(' · '))}</p>
    <form data-form="item"><label>Status<select id="f-status" name="status">${STATUSES.map(s => `<option ${s === i.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label><label>Publish date<input id="f-date" name="date" type="date" value="${esc(i.date)}"></label><div class="row"><button class="btn go">Save</button>${i.link.startsWith('https://') ? `<a class="btn" href="${esc(i.link)}">View post</a>` : ''}</div></form>`);
  },
  new() {
    show('new', '', `<div class="ch"><h2>Add an idea</h2><button data-act="close" aria-label="Close" class="btn">${ic('x')}</button></div><p class="mute">Saves as an Idea for ${ACCOUNTS[S.acct === 'ai' ? 'ai' : 'se'].name}.</p><form data-form="new"><label>Title<input id="n-name" name="name" required maxlength="200"></label><label>Channel<select id="n-chan" name="chan"><option value="">Decide later</option>${Object.entries(S.channels).map(([k, v]) => `<option value="${k}">${esc(v)}</option>`).join('')}</select></label><label>Publish date, if you know it<input id="n-date" name="date" type="date"></label><label>Notes<textarea id="n-body" name="body"></textarea></label><button class="btn go">Add idea</button></form>`);
  },
  log(pid) {
    const p = PLATFORMS.find(x => x.id === pid) || plats()[0], rows = rowsOf(p), lastFull = add(monday(today()), -7), wk = lastFull;
    show('log', p.id, `<div class="ch"><h2>Log a week</h2><button data-act="close" aria-label="Close" class="btn">${ic('x')}</button></div><p class="mute">Copy the numbers from the app’s own analytics. Leave anything you don’t have blank.</p><form data-form="log"><label>Platform<select id="l-plat" name="plat">${plats().map(x => `<option value="${x.id}" ${x === p ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label><label>Week starting<input id="l-week" name="week" type="date" required value="${wk}"></label><p class="small mute" id="l-hint"></p><div class="two">${p.fields.map(([k, l], i) => `<label>${esc(l)}<input id="l-${i}" name="f${i}" type="number" min="0" step="any" inputmode="decimal"></label>`).join('')}</div><button class="btn go">Save</button></form>`);
    hint(p);
  },
  day(d) { show('day', d, `<div class="ch"><h2>${nice(d)}</h2><button data-act="close" aria-label="Close" class="btn">${ic('x')}</button></div>${items().filter(i => i.date === d).map(i => line(i)).join('')}`); },
};
function hint(p) {
  const v = $('#l-week')?.value; if (!v) return; const m = monday(v), dup = rowsOf(p).find(r => r.start === m), n = S.items.filter(i => i.status === 'Published' && i.date >= m && i.date <= add(m, 6) && i.ch.some(c => p.chan.includes(c.toLowerCase()))).length;
  $('#l-hint').textContent = `Covers ${nice(m)} to ${nice(add(m, 6))}. Your calendar shows ${plural(n, 'post')} published on ${p.name} that week.` + (dup ? ' This week is already logged, so choose another.' : '');
  $('#dlg form .btn.go').disabled = !!dup;
}
const weekName = m => { const y = +m.slice(0, 4), first = monday(`${y}-01-07`); return m < first ? 'Week 1' : 'Week ' + (Math.round(gap(first, m) / 7) + 1); };

const FORMS = {
  item(f) { const url = modal.arg; $('#dlg').close(); saveItem(url, { status: f.status, date: f.date }); },
  async new(f) { await addItem({ name: f.name.trim(), date: f.date, chan: f.chan, body: f.body.trim() }); $('#dlg').close(); toast('Idea added.'); },
  async log(f) {
    const p = PLATFORMS.find(x => x.id === f.plat), m = monday(f.week), vals = {};
    p.fields.forEach(([k], i) => { if (f['f' + i] !== '' && f['f' + i] != null) vals[k] = Number(f['f' + i]); });
    if (!Object.keys(vals).length) throw { message: 'Enter at least one number.' };
    await mcp.callTool('demo', 'create', { parent: { type: 'data_source_id', data_source_id: p.ds }, pages: [{ properties: { 'Period Name': weekName(m), 'date:Period:start': m, 'date:Period:end': add(m, 6), 'date:Period:is_datetime': 0, ...vals } }] });
    S.metrics[p.id] = [...rowsOf(p), { ...vals, start: m }].sort((a, b) => a.start < b.start ? -1 : 1); keep(); $('#dlg').close(); toast(`${p.name} week logged.`);
  },
  tag(f) { const v = f.tag.trim(), t = S.tags || DEFAULT_TAGS; if (v && !t.includes(v)) saveTags([...t, v]); const n = $('#newtag'); if (n) { n.value = ''; n.focus(); } },
};
async function saveTags(t) { S.tags = t; render(); try { if (db) await db.doc('settings/tags').set({ list: t }); } catch { toast('Couldn’t save the list for everyone. You may only have view access.'); } }
async function share(path, data) { try { if (db) await db.doc(path).set(data); } catch { toast('Shown here, but not saved for others. You may only have view access.'); } }

/* ---------- Claude ---------- */
const failText = e => ({ not_granted: 'You chose not to let this page ask Claude. Press the button to try again.', rate_limited: 'Claude is busy right now. Try again in a few minutes.' }[e?.code] || 'That didn’t finish. ' + (e?.message || 'Try again.'));
const str = (v, n = 600) => String(v ?? '').slice(0, n);
async function runTrends() {
  const key = S.acct === 'ai' ? 'ai' : 'se'; S.busy.trends = true; S.fail.trends = ''; render();
  try {
        const r = await sample.json('', { webSearch: true });
    const topics = (r?.topics || []).slice(0, 6).map(x => ({ title: str(x.title, 120), why: str(x.why), heat: x.heat === 'hot' ? 'hot' : 'building', platforms: list(x.platforms).map(p => str(p, 30)), angle: str(x.angle), hook: str(x.hook, 240), url: str(x.url, 500) }));
    if (!topics.length) throw { message: 'The search came back empty. Try again or change the phrases.' };
    S.trends[key] = { at: Date.now(), topics }; share('trends/' + key, S.trends[key]);
  } catch (e) { S.fail.trends = failText(e); }
  S.busy.trends = false; render();
}
async function runAudit() {
  const acct = S.acct, t = today(); S.busy.audit = true; S.fail.audit = ''; render();
  try {
    const counts = {}; items().forEach(i => { counts[i.status] = (counts[i.status] || 0) + 1; });
    const months = {}; items().filter(i => i.status === 'Published' && i.date > add(t, -365)).forEach(i => { const m = months[i.date.slice(0, 7)] ||= {}; (i.ch.length ? i.ch : ['No channel']).forEach(c => { m[c] = (m[c] || 0) + 1; }); });
    const facts = { today: t, account: acctName(), itemsByStatus: counts, publishedByMonthAndChannel: months,
      weeklyMetrics: plats().map(p => ({ platform: p.name, note: p.weekly ? 'weekly totals' : 'averages per post', weeks: rowsOf(p).slice(-16).map(r => Object.fromEntries([['week', r.start], ...p.fields.filter(f => r[f[0]] != null && !(f[0] === p.grow && oddGrowth(rowsOf(p), p.grow).includes(r))).map(f => [f[1], r[f[0]]])])), ruleFindings: findings(p, rowsOf(p), S.items) })),
      recentPublished: items().filter(i => i.status === 'Published' && i.date <= t).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 25).map(i => [i.date, i.ch.join('/'), i.name]),
      upcoming: items().filter(i => i.status !== 'Published' && i.date >= t).sort((a, b) => a.date < b.date ? -1 : 1).slice(0, 25).map(i => [i.date, i.ch.join('/'), i.status, i.name]),
      overdue: items().filter(i => i.date && i.date < t && i.date > add(t, -90) && !['Published', 'Idea'].includes(i.status)).map(i => [i.date, i.status, i.name]) };
    const r = await sample.json(JSON.stringify(facts), {});
    const L = a => list(a).slice(0, 6).map(x => ({ title: str(x?.title, 160), detail: str(x?.detail) }));
    if (!r?.headline) throw { message: 'The audit came back incomplete. Run it again.' };
    S.audits[acct] = { at: Date.now(), headline: str(r.headline, 200), summary: str(r.summary, 900), keep: L(r.keep), fix: L(r.fix), next: L(r.next) }; share('audits/' + acct, S.audits[acct]);
  } catch (e) { S.fail.audit = failText(e); }
  S.busy.audit = false; render();
}
async function send(x, body, path, doc, btn) {
  if (!mcp) return toast('Still loading. Try again in a moment.'); btn.disabled = true;
  try { await addItem({ name: x.title, body }); x.sent = true; share(path, doc); toast('Added to your content bank.'); } catch (e) { toast('Not added. ' + say(e)); }
  render();
}

/* ---------- events ---------- */
const ACT = {
  sync, open: v => { $('#hits').hidden = true; DIALOGS.item(v); }, close: () => $('#dlg').close(), new: () => DIALOGS.new(), log: v => DIALOGS.log(v), dayall: v => DIALOGS.day(v),
  weeks: v => { S.weeks = +v; }, chart: v => { S.chart = v; }, plat: v => { S.plat = v; }, cal: v => { S.cal = v; S.limit = 40; }, scope: v => { S.scope = v; }, more: () => { S.limit += 40; }, lane: v => { S.lane[v] = (S.lane[v] || 12) + 20; },
  mon: v => { if (v === '0') S.month = today().slice(0, 7); else { const d = day(S.month + '-01'); d.setMonth(d.getMonth() + +v); S.month = iso(d).slice(0, 7); } },
  untag: v => saveTags((S.tags || DEFAULT_TAGS).filter((_, i) => i !== +v)), trends: runTrends, audit: runAudit,
  send: (v, b) => { const k = S.acct === 'ai' ? 'ai' : 'se', x = S.trends[k].topics[v]; return send(x, `${x.why}\n\nAngle: ${x.angle}\n\nHook: ${x.hook}${x.url ? `\n\nSource: ${x.url}` : ''}`, 'trends/' + k, S.trends[k], b); },
  sendnext: (v, b) => { const x = S.audits[S.acct].next[v]; return send(x, x.detail, 'audits/' + S.acct, S.audits[S.acct], b); },
};
const REDRAW = ['weeks', 'chart', 'plat', 'cal', 'scope', 'more', 'lane', 'mon'];
document.addEventListener('click', e => {
  const b = e.target.closest('[data-act]'); if (!e.target.closest('.find')) $('#hits').hidden = true;
  if (!b) { if (e.target === $('#dlg')) $('#dlg').close(); return; }
  ACT[b.dataset.act](b.dataset.v, b); if (REDRAW.includes(b.dataset.act)) { setPrefs(); render(); }
});
document.addEventListener('submit', async e => {
  const k = e.target.dataset.form; if (!k) return; e.preventDefault();
  const f = Object.fromEntries(new FormData(e.target)), b = e.target.querySelector('.btn.go');
  if (k !== 'tag' && !mcp) return toast('Still loading. Try again in a moment.');
  if (b) b.disabled = true;
  try { await FORMS[k](f); render(); } catch (err) { toast('Not saved. ' + say(err)); if (b) b.disabled = false; }
});
document.addEventListener('input', e => {
  if (e.target.id === 'bankq') { S.bank = e.target.value; S.limit = 40; render(); }
  if (e.target.id === 'l-week') hint(PLATFORMS.find(p => p.id === $('#l-plat').value));
  if (e.target.id === 'search') { const q = e.target.value.trim().toLowerCase(), h = $('#hits'), r = q ? S.items.filter(i => i.name.toLowerCase().includes(q)).sort((a, b) => a.date < b.date ? 1 : -1).slice(0, 12) : []; h.hidden = !q; h.innerHTML = r.map(i => `<button data-act="open" data-v="${esc(i.url)}"><b>${esc(i.name)}</b><br><span class="small mute">${esc(i.status)}${i.date ? ' · ' + nice(i.date) : ''}</span></button>`).join('') || '<p class="mute" style="padding:10px 12px">Nothing matches.</p>'; }
});
document.addEventListener('change', e => { if (e.target.id === 'account') { S.acct = e.target.value; S.plat = S.chart = null; setPrefs(); render(); } if (e.target.id === 'l-plat') DIALOGS.log(e.target.value); });
document.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 'k') { e.preventDefault(); $('#search').focus(); } if (e.key === 'Escape') $('#hits').hidden = true; });
let dragged = null;
document.addEventListener('dragstart', e => { const b = e.target.closest?.('[draggable]'); if (b) { dragged = b.dataset.v; e.dataTransfer.setData('text/plain', dragged); e.dataTransfer.effectAllowed = 'move'; } });
document.addEventListener('dragover', e => { const z = e.target.closest?.('[data-drop]'); document.querySelectorAll('.drop').forEach(x => x !== z && x.classList.remove('drop')); if (z && dragged) { e.preventDefault(); z.classList.add('drop'); } });
document.addEventListener('drop', e => { const z = e.target.closest?.('[data-drop]'); if (z && dragged) { e.preventDefault(); saveItem(dragged, { [z.dataset.drop]: z.dataset.v }); } });
document.addEventListener('dragend', () => { dragged = null; document.querySelectorAll('.drop').forEach(x => x.classList.remove('drop')); });
$('#dlg').addEventListener('close', () => { modal = null; });
const route = () => { const h = location.hash.slice(1); S.page = VIEWS[h] ? h : 'overview'; S.limit = 40; render(); };
addEventListener('hashchange', () => { route(); scrollTo(0, 0); });

/* ---------- start ---------- */
const boot = d => {
  if (d?.S) Object.assign(S, d.S);
  route();
  if (d?.modal && S.at) { DIALOGS[d.modal.kind]?.(d.modal.arg); for (const [k, v] of Object.entries(d.vals || {})) { const el = document.getElementById(k); if (el) el.value = v; } }
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ S: { month: S.month, scope: S.scope, plat: S.plat, chart: S.chart, bank: S.bank }, modal, vals: modal ? Object.fromEntries([...$('#dlg').querySelectorAll('input,select,textarea')].map(x => [x.id, x.value])) : {} }));
if (hot?.ready) hot.ready(boot); else boot(hot?.data);
const use = n => window.claude?.use ? window.claude.use(n).catch(() => null) : Promise.resolve(null);
use('mcp').then(m => { mcp = m; if (m && Date.now() - S.at > 24 * 60 * 6e4) sync(); else render(); });
use('sample').then(async s => { sample = s; try { webSearch = !!(s && (await s.limits()).webSearch); } catch { } render(); });
use('user').then(async u => { try { S.name = ((await u?.me())?.name || '').split(' ')[0]; if (S.name) render(); } catch { } });
use('db').then(d => {
  db = d; if (!d) return;
  const watch = (path, put) => { try { d.doc(path).onSnapshot(s => { if (s.exists) { put(structuredClone(s.data())); render(); } }, () => { }); } catch { } };
  watch('settings/tags', v => { S.tags = v.list; });
  for (const k of ['se', 'ai']) watch('trends/' + k, v => { S.trends[k] = v; });
  for (const k of ['se', 'ai', 'all']) watch('audits/' + k, v => { S.audits[k] = v; });
});
