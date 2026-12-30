// Instagram comment -> private-reply DM. No dependencies, Node 18+.
const http = require('http');
const crypto = require('crypto');
const fs = require('fs');

const {
  IG_TOKEN, APP_SECRET, VERIFY_TOKEN, KEYWORD = 'PROMPT', MESSAGE, PORT = 3000,
  HANDLED_FILE = 'handled.txt', POST_ID, REQUIRE_FOLLOW, NOT_FOLLOWING_MESSAGE,
} = process.env;

// shortcut: handled ids kept in a flat file, fine for one account, use a DB if you scale
const handled = new Set(fs.existsSync(HANDLED_FILE) ? fs.readFileSync(HANDLED_FILE, 'utf8').split('\n') : []);

const matches = (text = '') => text.toLowerCase().includes(KEYWORD.toLowerCase());

const sendReply = (recipient, text = MESSAGE) =>
  fetch('https://graph.instagram.com/v23.0/me/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${IG_TOKEN}` },
    body: JSON.stringify({ recipient, message: { text } }),
  }).then(async (r) => { if (!r.ok) throw new Error(await r.text()); });

// User Profile API: works for people who messaged you recently.
const isFollowing = (igsid) =>
  fetch(`https://graph.instagram.com/v23.0/${igsid}?fields=is_user_follow_business`, { headers: { Authorization: `Bearer ${IG_TOKEN}` } })
    .then(async (r) => { const d = await r.json(); if (!r.ok) throw new Error(JSON.stringify(d)); return d.is_user_follow_business; });

// Returns the comment/message ids it replied to. `send` is injectable for tests.
async function handle(payload, send = sendReply, follows = isFollowing) {
  const done = [];
  for (const entry of payload.entry || []) {
    for (const ch of entry.changes || []) {
      const c = ch.value;
      if (ch.field !== 'comments' || !c?.id || handled.has(c.id)) continue;
      if (c.from?.id === entry.id) continue; // our own comments / replies
      if (POST_ID && c.media?.id !== POST_ID) continue; // only the chosen post
      if (!matches(c.text)) continue;
      handled.add(c.id); // mark first so a webhook retry can't double-send
      fs.appendFileSync(HANDLED_FILE, c.id + '\n');
      try { await send({ comment_id: c.id }); done.push(c.id); }
      catch (e) { console.error('send failed', c.id, e.message); }
    }
    // DMs (including message requests from non-followers). Reply allowed within 24h of their message.
    for (const m of entry.messaging || []) {
      const id = m.message?.mid;
      if (!id || m.message.is_echo || m.sender?.id === entry.id || handled.has(id)) continue;
      if (!matches(m.message.text)) continue;
      handled.add(id);
      fs.appendFileSync(HANDLED_FILE, id + '\n');
      try {
        const ok = !REQUIRE_FOLLOW || await follows(m.sender.id);
        await send({ id: m.sender.id }, ok ? MESSAGE : (NOT_FOLLOWING_MESSAGE || 'Follow me first, then send the keyword again!'));
        done.push(id);
      }
      catch (e) { console.error('send failed', id, e.message); }
    }
  }
  return done;
}

const validSig = (raw, header = '') => {
  const want = 'sha256=' + crypto.createHmac('sha256', APP_SECRET).update(raw).digest('hex');
  return header.length === want.length && crypto.timingSafeEqual(Buffer.from(header), Buffer.from(want));
};

if (require.main === module) {
  for (const k of ['IG_TOKEN', 'APP_SECRET', 'VERIFY_TOKEN', 'MESSAGE']) {
    if (!process.env[k]) { console.error(`Missing env var ${k}`); process.exit(1); }
  }
  http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    if (req.method === 'GET' && url.pathname === '/webhook') { // Meta's verification handshake
      const ok = url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === VERIFY_TOKEN;
      res.writeHead(ok ? 200 : 403).end(ok ? url.searchParams.get('hub.challenge') : '');
    } else if (req.method === 'POST' && url.pathname === '/webhook') {
      const chunks = [];
      req.on('data', (d) => chunks.push(d));
      req.on('end', () => {
        const raw = Buffer.concat(chunks);
        if (!validSig(raw, req.headers['x-hub-signature-256'])) return res.writeHead(401).end();
        res.writeHead(200).end(); // ack fast, Meta retries on slow replies
        // .catch matters: an unhandled rejection kills the process on modern Node
        Promise.resolve().then(() => handle(JSON.parse(raw)))
          .then((d) => d.length && console.log('replied to', d))
          .catch((e) => console.error('handler failed', e.message));
      });
    } else res.writeHead(404).end();
  }).listen(PORT, () => console.log(`listening on :${PORT}, keyword "${KEYWORD}"`));
}

module.exports = { handle, matches, validSig, handled, sendReply };
