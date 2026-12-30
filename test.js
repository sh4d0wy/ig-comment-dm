const test = require('node:test');
const assert = require('node:assert');
process.env.KEYWORD = 'prompt'; process.env.POST_ID = 'P1'; process.env.REQUIRE_FOLLOW = '1'; process.env.MESSAGE = 'LINK'; process.env.NOT_FOLLOWING_MESSAGE = 'FOLLOW'; process.env.APP_SECRET = 's'; process.env.HANDLED_FILE = '/tmp/ig-test-handled.txt';
require('fs').rmSync(process.env.HANDLED_FILE, { force: true });
const { handle, validSig } = require('./server');
const crypto = require('crypto');

const ev = (id, text, from = 'u1', media = 'P1') => ({ entry: [{ id: 'me', changes: [{ field: 'comments', value: { id, text, from: { id: from }, media: { id: media } } }] }] });

test('replies once to keyword comments only', async () => {
  const sent = [];
  const send = async (r) => sent.push(r.comment_id || r.id);
  await handle(ev('c1', 'Send me the PROMPT please'), send);
  await handle(ev('c1', 'Send me the PROMPT please'), send); // duplicate delivery
  await handle(ev('c2', 'nice post'), send);
  await handle(ev('c3', 'prompt', 'me'), send); // own comment
  await handle(ev('c4', 'prompt', 'u1', 'OTHER'), send); // different post
  assert.deepStrictEqual(sent, ['c1']);
});

test('replies to keyword DMs, skips echoes and other text', async () => {
  const sent = [];
  const send = async (r) => sent.push(r.id);
  const follows = async () => true;
  const dm = (mid, text, sender = 'u9', extra = {}) => ({ entry: [{ id: 'me', messaging: [{ sender: { id: sender }, message: { mid, text, ...extra } }] }] });
  await handle(dm('m1', 'prompt'), send, follows);
  await handle(dm('m1', 'prompt'), send, follows);
  await handle(dm('m2', 'hello'), send);
  await handle(dm('m3', 'prompt', 'u9', { is_echo: true }), send);
  assert.deepStrictEqual(sent, ['u9']);
});

test('non-followers get the follow message instead of the link', async () => {
  const sent = [];
  const send = async (r, text) => sent.push(text);
  const dm = (mid) => ({ entry: [{ id: 'me', messaging: [{ sender: { id: 'u5' }, message: { mid, text: 'prompt' } }] }] });
  await handle(dm('n1'), send, async () => false);
  await handle(dm('n2'), send, async () => true);
  assert.deepStrictEqual(sent, ['FOLLOW', 'LINK']);
});

test('signature check', () => {
  const raw = Buffer.from('{}');
  const good = 'sha256=' + crypto.createHmac('sha256', 's').update(raw).digest('hex');
  assert.ok(validSig(raw, good));
  assert.ok(!validSig(raw, 'sha256=bad'));
  assert.ok(!validSig(raw, undefined));
});
