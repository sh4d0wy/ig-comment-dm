// Reply to keyword comments that were made before the webhook was running.
// Dry run by default: node --env-file=.env backfill.js          (lists who would get a DM)
//                     node --env-file=.env backfill.js --send   (actually sends)
const { handle, matches, handled } = require('./server');

const SEND = process.argv.includes('--send');
const POST = process.env.POST_ID;
const WEEK = 7 * 24 * 3600 * 1000; // Instagram only allows a private reply within 7 days of the comment
const BASE = 'https://graph.instagram.com/v23.0';
const get = async (url) => {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${process.env.IG_TOKEN}` } });
  const d = await r.json();
  if (!r.ok) throw new Error(JSON.stringify(d));
  return d;
};

async function* pages(url) {
  while (url) { const d = await get(url); yield* d.data || []; url = d.paging?.next; }
}

(async () => {
  const me = (await get(`${BASE}/me?fields=user_id`)).user_id;
  const found = [];
  // shortcut: only the latest 25 posts are scanned, raise limit= if you have fresh comments on older posts
  const posts = POST ? [{ id: POST }] : pages(`${BASE}/me/media?fields=id&limit=25`);
  for await (const media of posts) {
    for await (const c of pages(`${BASE}/${media.id}/comments?fields=id,text,timestamp,from&limit=50`)) {
      if (Date.now() - Date.parse(c.timestamp) > WEEK) continue;
      if (c.from?.id === me || !matches(c.text) || handled.has(c.id)) continue;
      found.push(c);
    }
  }
  console.log(`${found.length} comment(s) to reply to:`);
  found.forEach((c) => console.log(`  @${c.from?.username || '?'}: ${c.text}`));
  if (!SEND) return console.log('\nDry run. Add --send to DM them.');
  for (const c of found) {
    const done = await handle({ entry: [{ id: me, changes: [{ field: 'comments', value: c }] }] });
    console.log(done.length ? 'sent' : 'skipped/failed', c.id);
    await new Promise((r) => setTimeout(r, 1500)); // go gently
  }
})().catch((e) => { console.error(e.message); process.exit(1); });
