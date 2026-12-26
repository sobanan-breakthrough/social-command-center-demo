// Sample sources, platform definitions, and the plain functions that turn rows into numbers.
const CONTENT = { ds: 'content', view: 'content', props: [] };
const CHANNELS_VIEW = 'channels';
const ACCOUNTS = { se: { name: 'Example Studio', id: 'a'.repeat(32) }, ai: { name: 'Example AI', id: 'b'.repeat(32) } };
const STATUSES = ['Idea', 'Drafting', 'Structure Built', 'Ready To Review', 'Reviewed - Needs Edits', 'Ready to publish', 'Published'];
const STATUS_COLOR = ['var(--well)', 'var(--sand)', 'var(--sands)', 'var(--pink)', 'var(--pinks)', 'var(--lime)', 'var(--sage)'];

const LINKEDIN = [['Number of Posts', 'Posts'], ['Avg Impressions', 'Impressions per post'], ['Avg Engagement', 'Engagement %'], ['Avg Clicks', 'Clicks per post'], ['Reposts', 'Reposts'], ['Number of New Followers', 'New followers']];
// main = the number charted; grow = new followers that week; rate = engagement as a % of views
const PLATFORMS = [
  { id: 'tiktok', name: 'TikTok', acct: 'se', chan: ['tiktok'], view: 'tiktok', ds: 'tiktok',
    main: 'Video Views', label: 'Views per post', rate: r => r['Video Views'] ? ((r['Avg Likes'] || 0) + (r['Avg Comments'] || 0) + (r['Avg Shares'] || 0)) / r['Video Views'] * 100 : null,
    fields: [['Number of Posts', 'Posts'], ['Video Views', 'Views per post'], ['Avg Likes', 'Likes per post'], ['Avg Comments', 'Comments per post'], ['Avg Shares', 'Shares per post'], ['Reach', 'Reach']] },
  { id: 'linkedin', name: 'LinkedIn', acct: 'se', chan: ['linkedin'], view: 'linkedin', ds: 'linkedin',
    main: 'Avg Impressions', label: 'Impressions per post', grow: 'Number of New Followers', rate: r => r['Avg Engagement'] ?? null, fields: LINKEDIN },
  { id: 'instagram', name: 'Instagram', acct: 'se', chan: ['instagram'], view: 'instagram', ds: 'instagram',
    main: 'Content Interactions ', label: 'Interactions per week', weekly: true, grow: 'Number of New Followers', rate: () => null,
    fields: [['Number of Posts', 'Posts'], ['Content Interactions ', 'Interactions'], ['Profile Visits ', 'Profile visits'], ['Link Clicks ', 'Link clicks'], ['Profile Reach ', 'Profile reach'], ['Number of New Followers', 'New followers']] },
  { id: 'substack', name: 'Substack', acct: 'se', chan: ['substack'], view: 'substack', ds: 'substack',
    main: 'Avg Views', label: 'Views per post', grow: 'New Subscribers', total: 'Total Followers', rate: () => null,
    fields: [['Number of Posts', 'Posts'], ['Avg Views', 'Views per post'], ['Unique Visitors', 'Unique visitors'], ['Restacks', 'Restacks'], ['New Subscribers', 'New subscribers'], ['Total Followers', 'Total followers']] },
  { id: 'x', name: 'X', acct: 'se', chan: ['x'], view: 'x', ds: 'x',
    main: 'Avg Impressions', label: 'Impressions per post', rate: () => null,
    fields: [['Number of Posts', 'Posts'], ['Avg Impressions', 'Impressions per post'], ['Avg Likes', 'Likes per post'], ['Avg Retweets', 'Reposts per post'], ['Avg Engagement', 'Engagements per post']] },
  { id: 'ailinkedin', name: 'LinkedIn (AI)', acct: 'ai', chan: ['ai linkedin'], view: 'ailinkedin', ds: 'ailinkedin',
    main: 'Avg Impressions', label: 'Impressions per post', grow: 'Number of New Followers', rate: r => r['Avg Engagement'] ?? null, fields: LINKEDIN },
];

/* ---------- small helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const list = v => { if (Array.isArray(v)) return v; if (!v) return []; try { const a = JSON.parse(v); return Array.isArray(a) ? a : [v]; } catch { return [v]; } };
const pageId = u => (String(u).match(/[0-9a-f]{32}/i) || String(u).replace(/-/g, '').match(/[0-9a-f]{32}/i) || [''])[0].toLowerCase();
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const day = s => { const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
const add = (s, n) => { const d = day(s); d.setDate(d.getDate() + n); return iso(d); };
const gap = (a, b) => Math.round((day(b) - day(a)) / 864e5);
const today = () => iso(new Date());
const monday = s => add(s, -((day(s).getDay() + 6) % 7));
const nice = s => day(s).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(s.slice(0, 4) !== today().slice(0, 4) && { year: 'numeric' }) });
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
const fmt = n => n == null ? 'Not logged' : n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : n >= 100 ? Math.round(n).toLocaleString('en-GB') : String(Math.round(n * 10) / 10);
const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;

/* ---------- Rows to our own shape ---------- */
function toItem(r, channels) {
  const ch = list(r.Channel).map(u => channels[pageId(u)]).filter(Boolean);
  const ids = list(r.Account).map(pageId);
  // Most older rows have no Account, so fall back to the channel's name.
  let accts = Object.keys(ACCOUNTS).filter(k => ids.includes(ACCOUNTS[k].id));
  if (!accts.length) accts = [ch.length && ch.every(c => /^ai /i.test(c)) ? 'ai' : 'se'];
  return { url: r.url, name: (r.Name || '').replace(/<\/?(b|i|u|em|strong|span|br)\b[^>]*>/gi, '').trim() || 'Untitled', status: r.Status || 'Idea', date: (r['date:Publish date:start'] || '').slice(0, 10), time: r['date:Publish date:is_datetime'] ? r['date:Publish date:start'].slice(10) : '', end: r['date:Publish date:end'] || '', ch, accts, type: list(r['Content type']), camp: list(r.Campaign), link: r['Link to post'] || '' };
}
function cleanRows(rows) {
  return rows.filter(r => r['date:Period:start']).map(r => ({ ...r, start: r['date:Period:start'].slice(0, 10) })).sort((a, b) => a.start < b.start ? -1 : 1);
}
// A follower total typed into the "new followers" box would swamp every sum.
function oddGrowth(rows, key) {
  const v = rows.map(r => r[key]).filter(n => n > 0).sort((a, b) => a - b), mid = v[Math.floor(v.length / 2)];
  return v.length < 4 ? [] : rows.filter(r => r[key] > 200 && r[key] > mid * 10);
}
function growth(p, rows) { const odd = oddGrowth(rows, p.grow); return r => odd.includes(r) ? null : r[p.grow] ?? null; }

/* Compare the last n logged weeks with the n before. */
function windowOf(rows, n, get) {
  const ok = rows.filter(r => get(r) != null), last = ok.slice(-n), prev = ok.slice(-2 * n, -n);
  return { now: mean(last.map(get)), was: prev.length >= n ? mean(prev.map(get)) : null, sum: last.reduce((t, r) => t + get(r), 0), sumWas: prev.length >= n ? prev.reduce((t, r) => t + get(r), 0) : null, from: last[0]?.start, to: last.at(-1)?.start, n: last.length };
}

/* Plain-rule findings. Every sentence is computed from logged weeks or the calendar. */
function findings(p, rows, posts) {
  const good = [], bad = [], get = r => r[p.main], ok = rows.filter(r => get(r) != null), avg = mean(ok.map(get));
  const mine = posts.filter(i => i.status === 'Published' && i.date && i.ch.some(c => p.chan.includes(c.toLowerCase())));
  if (ok.length >= 4) {
    const best = ok.reduce((a, b) => get(b) > get(a) ? b : a);
    if (get(best) > avg * 1.5) {
      const ran = mine.filter(i => i.date >= best.start && i.date <= add(best.start, 6)).slice(0, 3).map(i => i.name);
      good.push([`Week of ${nice(best.start)} stood out`, `${fmt(get(best))} ${p.label.toLowerCase()}, ${(get(best) / avg).toFixed(1)} times the average.` + (ran.length ? ` That week you ran: ${ran.join('; ')}.` : ' Find what ran that week and make a follow-up.')]);
    }
  }
  if (ok.length >= 8) {
    const w = windowOf(rows, 4, get), ch = (w.now - w.was) / w.was * 100;
    if (Math.abs(ch) >= 10) (ch > 0 ? good : bad).push([`${p.label} ${ch > 0 ? 'rose' : 'fell'} ${Math.abs(ch).toFixed(0)}%`, `${fmt(w.now)} over the last 4 logged weeks, against ${fmt(w.was)} in the 4 before.`]);
  }
  const rated = rows.filter(r => p.rate(r) != null);
  if (rated.length >= 8) {
    const w = windowOf(rows, 4, p.rate), d = w.now - w.was;
    if (Math.abs(d) >= .4) (d > 0 ? good : bad).push([`Engagement ${d > 0 ? 'up' : 'down'} ${Math.abs(d).toFixed(1)} points`, `${w.now.toFixed(1)}% in the last 4 logged weeks, against ${w.was.toFixed(1)}% before.`]);
  }
  const counted = ok.filter(r => r['Number of Posts'] > 0);
  if (counted.length >= 6) {
    const mid = counted.map(r => r['Number of Posts']).sort((a, b) => a - b)[Math.floor(counted.length / 2)];
    const hi = counted.filter(r => r['Number of Posts'] >= mid), lo = counted.filter(r => r['Number of Posts'] < mid);
    if (hi.length > 1 && lo.length > 1) {
      const h = mean(hi.map(get)), l = mean(lo.map(get));
      if (l > h * 1.2) bad.push(['Busier weeks earned less per post', `Weeks with ${mid} or more posts averaged ${fmt(h)}. Lighter weeks averaged ${fmt(l)}.`]);
      else if (h > l * 1.2) good.push(['Busier weeks earned more per post', `Weeks with ${mid} or more posts averaged ${fmt(h)}. Lighter weeks averaged ${fmt(l)}.`]);
    }
  }
  const recent = mine.filter(i => i.date > add(today(), -30) && i.date <= today()).length;
  if (recent >= 4) good.push(['Publishing regularly', `${recent} posts marked Published here in the last 30 days.`]);
  if (!recent) { const last = mine.map(i => i.date).filter(d => d <= today()).sort().at(-1); bad.push(['Nothing published in 30 days', last ? `The last post marked Published on this channel was ${nice(last)}.` : 'No posts on this channel are marked Published in the calendar.']); }
  return { good, bad };
}
