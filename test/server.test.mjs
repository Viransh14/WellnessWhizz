import test from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../server.mjs';

const password = 'offline-test-password-very-long';
const fake = 'mock-provider-credential';
async function run(env, fetchImpl, fn) {
  const server = createApp({ env, fetchImpl });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const auth = 'Basic ' + Buffer.from('chat:' + password).toString('base64');
  const request = (body, overrides = {}) => fetch(origin + '/api/chat', {
    method: 'POST', headers: { origin, 'content-type': 'application/json', authorization: auth, ...overrides.headers },
    body: JSON.stringify(body), ...Object.fromEntries(Object.entries(overrides).filter(([key]) => key !== 'headers'))
  });
  try { await fn({ origin, auth, request }); }
  finally { server.closeAllConnections(); await new Promise(resolve => server.close(resolve)); }
}
const env = { GEMINI_API_KEY: fake, GEMINI_MODEL: 'gemini-test', CHAT_PASSWORD: password };
const body = { mode: 'symptoms', message: 'general wellness question' };
const never = async () => { assert.fail('Provider should not be called'); };
test('fails closed when provider is absent', async () => {
  await run({}, never, async ({ request }) => assert.equal((await request(body)).status, 503));
});
test('configured service requires strong password and explicit model', () => {
  assert.throws(() => createApp({ env: { GEMINI_API_KEY: fake } }));
  assert.throws(() => createApp({ env: { ...env, GEMINI_MODEL: 'bad/path' } }));
});
test('auth, origin, type, mode, input and paths checked before provider', async () => {
  await run(env, never, async ({ request, origin, auth }) => {
    assert.equal((await request(body, { headers: { authorization: '' } })).status, 401);
    assert.equal((await request(body, { headers: { origin: 'https://other.invalid' } })).status, 403);
    assert.equal((await request(body, { headers: { 'content-type': 'text/plain' } })).status, 415);
    assert.equal((await request({ ...body, mode: '__proto__' })).status, 400);
    assert.equal((await request({ ...body, message: 'x'.repeat(2001) })).status, 400);
    assert.equal((await request({ ...body, extra: 'x' })).status, 400);
    assert.equal((await request({ ...body, message: 'x'.repeat(20000) })).status, 413);
    assert.equal((await fetch(origin + '/.env', { headers: { authorization: auth } })).status, 404);
  });
});
test('same-origin UI has no provider URL, local styling and CSP', async () => {
  await run(env, never, async ({ origin, auth }) => {
    const r = await fetch(origin, { headers: { authorization: auth } });
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-security-policy'), /connect-src 'self'/);
    const html = await r.text();
    assert.ok(!html.includes('generativelanguage.googleapis.com'));
    assert.ok(!html.includes(fake));
    assert.ok(!html.includes('cdn.tailwindcss.com'));
    assert.ok(html.includes('/api/chat'));
    assert.equal((await fetch(origin + '/ui.css', { headers: { authorization: auth } })).status, 200);
  });
});
test('mocked provider receives server-owned request, normalized response and no key leakage', async () => {
  let count = 0;
  await run(env, async (url, options) => {
    count++;
    assert.match(url, /^https:\/\/generativelanguage\.googleapis\.com\//);
    assert.ok(!url.includes(fake));
    assert.equal(options.headers['x-goog-api-key'], fake);
    assert.equal(options.redirect, 'error');
    const data = JSON.parse(options.body);
    assert.equal(data.contents[0].parts[0].text, body.message);
    assert.equal(data.generationConfig.maxOutputTokens, 768);
    return Response.json({ candidates: [{ content: { parts: [{ text: 'Example reply ' + fake }] } }] });
  }, async ({ request }) => {
    const r = await request(body);
    assert.equal(r.status, 200);
    const data = await r.json();
    assert.match(data.text, /Example reply/);
    assert.match(data.text, /Disclaimer/);
    assert.ok(!data.text.includes(fake));
  });
  assert.equal(count, 1);
});
test('upstream failures do not disclose raw error, global limit enforced', async () => {
  let count = 0;
  await run(env, async () => { count++; return new Response(fake, { status: 403 }); }, async ({ request }) => {
    for (let i = 0; i < 10; i++) {
      const r = await request(body);
      assert.equal(r.status, 502);
      assert.ok(!(await r.text()).includes(fake));
    }
    assert.equal((await request(body)).status, 429);
  });
  assert.equal(count, 10);
});
