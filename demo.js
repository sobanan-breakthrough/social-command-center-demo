// Stands in for the private data source. Everything here is made up, and nothing leaves the browser.
{
  const chans = [['1', 'Linkedin'], ['2', 'Tiktok'], ['3', 'Instagram'], ['4', 'Substack'], ['5', 'X'], ['6', 'AI Linkedin']].map(([k, n]) => ({ url: 'demo/' + k.repeat(32), Name: n }));
  const TITLES = ['Three questions to ask before you post', 'What we learned from 50 short videos', 'A day in the life of our team', 'The brief that saved us a week', 'Why we stopped chasing trends', 'Five free tools we use every week', 'Behind the scenes: planning a campaign', 'The meeting that should have been a post', 'How to write a first line that lands', 'Customer story: starting from zero', 'Our content mistakes, ranked', 'What a good week looks like', 'Ask us anything: the answers', 'One idea, five formats', 'The checklist we use before publishing', 'How we choose what to make next', 'A simple guide to captions', 'Meet the newest member of the team', 'What the numbers don’t tell you', 'Small habits that help us post on time', 'How to turn a talk into ten posts', 'The question we get asked most'];
  const AI_TITLES = ['What AI is good at, and what it isn’t', 'Write a better prompt in two minutes', 'Checking AI answers before you share them', 'Our first month using AI for drafts', 'AI words explained simply', 'When not to use AI', 'A small automation that saved an hour', 'How to introduce AI to a nervous team'];
  const types = ['Short video', 'Carousel', 'Article', 'Text post'], waiting = ['Drafting', 'Structure Built', 'Ready To Review', 'Reviewed - Needs Edits', 'Ready to publish'];
  let id = 0;
  const row = (ai, status, date) => {
    const n = id++, t = ai ? AI_TITLES : TITLES;
    return { url: 'demo/' + String(n + 1000).padStart(32, '0'), Name: t[(n * 5) % t.length], Status: status, Channel: [ai ? chans[5].url : chans[[1, 0, 2, 1, 3, 0, 4][n % 7]].url], Account: [ACCOUNTS[ai ? 'ai' : 'se'].id], 'Content type': [types[n % 4]], ...(date && { 'date:Publish date:start': date }) };
  };
  const posts = () => {
    id = 0; const t = today(), out = [];
    for (let d = 168; d > 0; d--) { if ([0, 1, 3, 5].includes(d % 7) && d % 11) out.push(row(false, 'Published', add(t, -d))); if (d % 7 === 2) out.push(row(true, 'Published', add(t, -d))); }
    for (let k = 0; k < 14; k++) out.push(row(k % 4 === 3, waiting[(14 - k) % 5], add(t, k * 2 + (k % 3))));
    out.push(row(false, 'Ready To Review', add(t, -4)), row(false, 'Drafting', add(t, -9)));
    for (let k = 0; k < 20; k++) out.push(row(k % 4 === 3, 'Idea', k % 5 ? '' : add(t, 18 + k)));
    return out;
  };
  const base = { 'Number of Posts': 4, 'Video Views': 2400, 'Avg Likes': 96, 'Avg Comments': 11, 'Avg Shares': 14, Reach: 9800, 'Avg Impressions': 1300, 'Avg Engagement': 4.2, 'Avg Clicks': 23, Reposts: 6, 'Number of New Followers': 38, 'Content Interactions ': 420, 'Profile Visits ': 310, 'Link Clicks ': 28, 'Profile Reach ': 5200, 'Avg Views': 540, 'Unique Visitors': 760, Restacks: 5, 'New Subscribers': 17, 'Avg Retweets': 4 };
  const weeks = (p, k) => Array.from({ length: 24 }, (_, w) => {
    const start = add(monday(today()), (w - 24) * 7), r = { 'date:Period:start': start };
    p.fields.forEach(([f], j) => {
      if (f === 'Total Followers') { r[f] = 1800 + w * 19; return; }
      const v = base[f] * (.72 + w * .022 + .2 * Math.sin(w * 1.7 + j * 2 + k * 3)) * (f === p.main && w === 17 - k ? 1.9 : 1);
      r[f] = f === 'Avg Engagement' ? Math.round(v * 10) / 10 : Math.max(1, Math.round(v));
    });
    return r;
  });

  const topics = [
    ['People want to see how things are made', 'Process videos show the work, not just the result, so there is always something new to film.', 'hot', ['TikTok', 'Instagram'], 'Show one real decision your team made this week.', 'Here’s the version we nearly published.'],
    ['Short guides people save for later', 'A clear checklist gives people a reason to save the post and come back.', 'building', ['LinkedIn'], 'Turn a checklist you already use into five slides.', 'We use this list before every single post.'],
    ['Honest lessons from things that didn’t work', 'Plain accounts of a mistake are easier to trust than another success story.', 'building', ['LinkedIn', 'Substack'], 'Pick one failed post and explain what you changed.', 'This post flopped. Here’s what we changed.'],
    ['Answering one question at a time', 'Questions from comments are ready-made topics with a known audience.', 'hot', ['TikTok'], 'Reply to a real comment on camera in under 40 seconds.', 'Someone asked us this yesterday, so here’s the answer.'],
  ].map(([title, why, heat, platforms, angle, hook]) => ({ title, why, heat, platforms, angle, hook, url: '' }));

  // The example audit uses the same plain rules as the Platforms page, run on the sample numbers.
  const audit = facts => {
    const all = k => facts.weeklyMetrics.flatMap(m => m.ruleFindings[k].map(([title, detail]) => ({ title: `${m.platform}: ${title[0].toLowerCase()}${title.slice(1)}`, detail })));
    const keep = all('good').slice(0, 3), fix = all('bad').slice(0, 3);
    if (facts.overdue.length) fix.push({ title: 'Clear the overdue posts', detail: `${plural(facts.overdue.length, 'post')} went past the publish date: ${facts.overdue.map(x => x[2]).join('; ')}.` });
    if (!fix.length) fix.push({ title: 'Nothing urgent', detail: 'No rule flagged a problem in the sample weeks.' });
    return { headline: keep[0]?.title || fix[0].title, summary: `An example audit of ${facts.account}, built from the sample numbers by simple rules. The private version asks Claude to write this section from real figures.`, keep, fix,
      next: [['Make a follow-up to your best week', 'Short video. Take the strongest recent post and answer the first question people asked.'], ['The checklist, as a carousel', 'LinkedIn. Five slides, one step on each, with a line to save it.'], ['What we changed after a slow week', 'Text post. One honest lesson and what you are trying now.']].map(([title, detail]) => ({ title, detail })) };
  };

  const wait = ms => new Promise(r => setTimeout(r, ms)); let made = 0;
  const api = {
    mcp: { async callTool(_, tool, input) {
      await wait(120);
      if (tool === 'create') return { payload: { pages: [{ url: 'demo/' + (Date.now() + '' + made++).padStart(32, '9') }] } };
      if (tool === 'update') return { payload: {} };
      const v = input.data.view_url, k = PLATFORMS.findIndex(p => p.view === v);
      return { payload: { results: v === CHANNELS_VIEW ? chans : v === CONTENT.view ? posts() : weeks(PLATFORMS[k], k) } };
    } },
    sample: { limits: async () => ({ webSearch: true }), async json(prompt, o) { await wait(700); return o.webSearch ? { topics } : audit(JSON.parse(prompt)); } },
  };
  window.claude = { use: async n => api[n] ?? null };
}
