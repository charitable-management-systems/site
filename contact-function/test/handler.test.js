import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handleContact, graphSendMail } from '../src/handler.js';

const config = { mailbox: 'jrlaubenstein@totalcms.com', allowedOrigins: ['https://totalcms.com', 'https://www.totalcms.com'] };
const good = { first_name: 'Jane', last_name: 'Doe', email: 'jane@example.com', message: 'Hello <b>\r\n\r\nsecond para', sms_consent: 'yes' };

function run(fields, { origin = 'https://totalcms.com', method = 'POST' } = {}) {
  const sent = [];
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.set(k, v);
  return handleContact({ method, origin, readForm: async () => form }, config, async (m) => sent.push(m)).then((r) => ({ ...r, sent }));
}

test('valid inquiry is sent with reply-to and escaped body', async () => {
  const r = await run(good);
  assert.equal(r.status, 200);
  assert.equal(r.headers['Access-Control-Allow-Origin'], 'https://totalcms.com');
  assert.equal(r.sent.length, 1);
  assert.equal(r.sent[0].subject, 'Website inquiry from Jane Doe');
  assert.deepEqual(r.sent[0].replyTo, { name: 'Jane Doe', address: 'jane@example.com' });
  assert.match(r.sent[0].html, /Hello &lt;b&gt;<br><br>second para/);
  assert.match(r.sent[0].html, /Consents to text messages<\/strong><\/td><td>yes/);
});

test('missing fields are rejected and nothing is sent', async () => {
  const r = await run({ first_name: 'Jane', email: 'nope' });
  assert.equal(r.status, 422);
  assert.deepEqual(JSON.parse(r.body).fields, ['last_name', 'email', 'message']);
  assert.equal(r.sent.length, 0);
});

test('bot trap returns ok but sends nothing', async () => {
  const r = await run({ ...good, company_website: 'http://spam' });
  assert.equal(r.status, 200);
  assert.equal(r.sent.length, 0);
});

test('other sites are refused', async () => {
  const r = await run(good, { origin: 'https://evil.example' });
  assert.equal(r.status, 403);
  assert.equal(r.sent.length, 0);
});

test('preflight is answered for the site', async () => {
  const r = await run({}, { method: 'OPTIONS' });
  assert.equal(r.status, 204);
  assert.equal(r.headers['Access-Control-Allow-Methods'], 'POST, OPTIONS');
});

test('newlines in name fields cannot reach the subject', async () => {
  const r = await run({ ...good, first_name: 'Jane\r\nBcc: x@y.z' });
  assert.equal(r.sent[0].subject, 'Website inquiry from Jane Bcc: x@y.z Doe');
});

test('graphSendMail posts to the mailbox and throws when Graph refuses', async () => {
  const calls = [];
  const real = globalThis.fetch;
  globalThis.fetch = async (url, opts) => { calls.push({ url, opts }); return new Response('', { status: calls.length === 1 ? 202 : 403 }); };
  try {
    await graphSendMail('00000000-0000-0000-0000-000000000001', 'jrlaubenstein@totalcms.com', 'tok', { subject: 's', html: 'h', replyTo: { name: 'J', address: 'j@x.com' } });
    assert.equal(calls[0].url, 'https://graph.microsoft.com/v1.0/users/00000000-0000-0000-0000-000000000001/sendMail');
    assert.equal(calls[0].opts.headers.Authorization, 'Bearer tok');
    const body = JSON.parse(calls[0].opts.body);
    assert.deepEqual(body.message.toRecipients, [{ emailAddress: { address: 'jrlaubenstein@totalcms.com' } }]);
    assert.equal(body.saveToSentItems, false);
    await assert.rejects(graphSendMail('id', 'a@b.c', 'tok', { subject: 's', html: 'h', replyTo: {} }), /403/);
  } finally {
    globalThis.fetch = real;
  }
});
