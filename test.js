const test = require('node:test');
const assert = require('node:assert');
process.env.KEYWORD = 'prompt'; process.env.APP_SECRET = 's'; process.env.HANDLED_FILE = '/tmp/ig-test-handled.txt';
require('fs').rmSync(process.env.HANDLED_FILE, { force: true });
const { handle, validSig } = require('./server');
const crypto = require('crypto');

const ev = (id, text, from = 'u1') => ({ entry: [{ id: 'me', changes: [{ field: 'comments', value: { id, text, from: { id: from } } }] }] });

test('replies once to keyword comments only', async () => {
  const sent = [];
  const send = async (id) => sent.push(id);
  await handle(ev('c1', 'Send me the PROMPT please'), send);
  await handle(ev('c1', 'Send me the PROMPT please'), send); // duplicate delivery
  await handle(ev('c2', 'nice post'), send);
  await handle(ev('c3', 'prompt', 'me'), send); // own comment
  assert.deepStrictEqual(sent, ['c1']);
});

test('signature check', () => {
  const raw = Buffer.from('{}');
  const good = 'sha256=' + crypto.createHmac('sha256', 's').update(raw).digest('hex');
  assert.ok(validSig(raw, good));
  assert.ok(!validSig(raw, 'sha256=bad'));
  assert.ok(!validSig(raw, undefined));
});
