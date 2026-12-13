import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.js';
import demo from '../otp/demo.js';
import { jsonStorage } from '../storage/json.js';
import { groqProvider } from '../understand/groq.js';
import { cleanResult, userPrompt } from '../understand/schema.js';
import { getUnderstandProvider, rateLimiter } from '../understand/index.js';

const reply = { intent: 'work', employer: 'रमेश', work_dates: ['2026-12-11'], all_pending: false, daily_wage: 800, paid_status: 'pending', amount: null, payment_date: null, question: null, period: null, month: null };

describe('groq provider', () => {
  it('sends the schema and returns cleaned fields', async () => {
    let sent;
    const fetchImpl = async (url, init) => {
      sent = { url, init, body: JSON.parse(init.body) };
      return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }), { status: 200 });
    };
    const p = groqProvider({ apiKey: 'k', fetchImpl });
    const r = await p.understand({ text: '11 दिसंबर को रमेश के यहाँ काम किया', today: '2026-12-13', employers: ['रमेश'] });
    assert.deepEqual(r, reply);
    assert.equal(sent.init.headers.authorization, 'Bearer k');
    assert.equal(sent.body.response_format.json_schema.strict, true);
    assert.match(sent.body.messages[1].content, /Today is 2026-12-13 \(Sunday\)/);
  });
  it('throws on HTTP errors and on non-JSON replies', async () => {
    const bad = groqProvider({ apiKey: 'k', fetchImpl: async () => new Response('rate limited', { status: 429 }) });
    await assert.rejects(bad.understand({ text: 'x', today: '2026-12-13', employers: [] }), /429/);
    const junk = groqProvider({ apiKey: 'k', fetchImpl: async () => new Response(JSON.stringify({ choices: [{ message: { content: 'hello' } }] })) });
    await assert.rejects(junk.understand({ text: 'x', today: '2026-12-13', employers: [] }), /not JSON/);
  });
  it('drops invalid values', () => {
    const r = cleanResult({ ...reply, work_dates: ['2026-12-11', 'kal', '2026-12-11'], daily_wage: 800.5, amount: -5, question: 'weather', employer: '' });
    assert.deepEqual(r.work_dates, ['2026-12-11']);
    assert.equal(r.daily_wage, null);
    assert.equal(r.amount, null);
    assert.equal(r.question, null);
    assert.equal(r.employer, null);
    assert.equal(cleanResult({ intent: 'dance' }), null);
  });
  it('is off without a key', () => {
    assert.equal(getUnderstandProvider({}), null);
    assert.match(getUnderstandProvider({ GROQ_API_KEY: 'k' }).name, /^groq:/);
    assert.match(userPrompt({ text: 't', today: '2026-12-13', employers: [] }), /\(none yet\)/);
  });
  it('rate limit per worker', () => {
    let t = 0;
    const allow = rateLimiter({ perMinute: 2, now: () => t });
    assert.equal(allow('a'), true);
    assert.equal(allow('a'), true);
    assert.equal(allow('a'), false);
    assert.equal(allow('b'), true);
    t = 61_000;
    assert.equal(allow('a'), true);
  });
});

describe('/api/understand', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-ai-'));
  const storage = jsonStorage(dir);
  const servers = [];
  const start = async (understand) => {
    const app = createApp({ storage, provider: demo, pepper: 't', demoPhone: '9000000001', understand });
    const s = await new Promise((r) => { const x = app.listen(0, () => r(x)); });
    servers.push(s);
    return `http://127.0.0.1:${s.address().port}`;
  };
  const post = async (base, url, body, token) => {
    const res = await fetch(base + url, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });
    return { status: res.status, body: await res.json() };
  };
  const login = async (base) => {
    const r = await post(base, '/api/auth/otp/request', { phone: '9876500011' });
    return (await post(base, '/api/auth/otp/verify', { phone: '9876500011', code: r.body.demoCode })).body.token;
  };
  before(() => storage.init());
  after(async () => {
    servers.forEach((s) => s.close());
    await storage.close();
  });

  it('needs login, then answers with fields', async () => {
    let got;
    const base = await start({ name: 'fake', understand: async (input) => { got = input; return reply; } });
    assert.equal((await post(base, '/api/understand', { text: 'x', today: '2026-12-13' })).status, 401);
    const token = await login(base);
    assert.equal((await post(base, '/api/understand', { text: '', today: '2026-12-13' }, token)).status, 400);
    const r = await post(base, '/api/understand', { text: 'रमेश के यहाँ काम किया', today: '2026-12-13', employers: ['रमेश', 5] }, token);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body.result, reply);
    assert.deepEqual(got.employers, ['रमेश']);
  });
  it('503 when off, 502 when the service fails', async () => {
    const off = await start(null);
    assert.equal((await post(off, '/api/understand', { text: 'x', today: '2026-12-13' }, await login(off))).status, 503);
    const failing = await start({ name: 'fake', understand: async () => { throw new Error('down'); } });
    assert.equal((await post(failing, '/api/understand', { text: 'x', today: '2026-12-13' }, await login(failing))).status, 502);
  });
});
