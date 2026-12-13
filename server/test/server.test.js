import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.js';
import { createAuth, normalizePhone, MAX_ATTEMPTS } from '../auth.js';
import demo from '../otp/demo.js';
import { applyOps } from '../sync.js';
import { jsonStorage } from '../storage/json.js';
import { pgStorage } from '../storage/pg.js';

// Runs against Postgres when TEST_DATABASE_URL points to an empty test database, otherwise a JSON file.
const PG = process.env.TEST_DATABASE_URL;
const makeStorage = (d) => (PG ? pgStorage(PG) : jsonStorage(d));
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mk-test-'));
const storage = makeStorage(dir);
let server;
let base;

const call = async (method, url, body, token) => {
  const res = await fetch(base + url, {
    method,
    headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, body: await res.json() };
};
async function login(phone) {
  const r = await call('POST', '/api/auth/otp/request', { phone });
  assert.equal(r.status, 200);
  const v = await call('POST', '/api/auth/otp/verify', { phone, code: r.body.demoCode });
  assert.equal(v.status, 200);
  return v.body;
}

const emp = { id: 'e1', name: 'Ramesh', aliases: ['ramesh'] };
const work = (id, date, amount = 800) => ({ id, kind: 'work', employerId: 'e1', date, amount, work: { arrangement: 'daily', quantity: 1, rate: amount }, source: 'app', createdAt: '2026-11-20T00:00:00Z' });
const pay = (id, amount, forDates, allocations, unlinked = 0, extra = 0) =>
  ({ id, kind: 'payment', employerId: 'e1', date: '2026-11-20', amount, forDates, allocations, unlinked, extra, source: 'app', createdAt: '2026-11-20T00:00:00Z' });

before(async () => {
  await storage.init();
  const app = createApp({ storage, provider: demo, pepper: 'test', demoPhone: '9000000001' });
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => {
  server.close();
  await storage.close();
  fs.rmSync(dir, { recursive: true, force: true });
});

describe('phone numbers', () => {
  it('accepts Indian mobile formats, rejects others', () => {
    assert.equal(normalizePhone('+91 98765-43210'), '9876543210');
    assert.equal(normalizePhone('09876543210'), '9876543210');
    assert.equal(normalizePhone('12345'), null);
    assert.equal(normalizePhone('5876543210'), null);
  });
});

describe('OTP', () => {
  it('demo provider returns the code, labelled demo', async () => {
    const r = await call('POST', '/api/auth/otp/request', { phone: '9811111111' });
    assert.equal(r.body.demo, true);
    assert.match(r.body.demoCode, /^\d{6}$/);
  });

  it('throttles resend', async () => {
    const r = await call('POST', '/api/auth/otp/request', { phone: '9811111111' });
    assert.equal(r.status, 429);
    assert.equal(r.body.error, 'wait');
  });

  it('wrong codes are limited; the right code then fails too', async () => {
    const phone = '9822222222';
    const { body } = await call('POST', '/api/auth/otp/request', { phone });
    const wrong = body.demoCode === '000000' ? '111111' : '000000';
    for (let i = 0; i < MAX_ATTEMPTS; i++) assert.equal((await call('POST', '/api/auth/otp/verify', { phone, code: wrong })).body.error, 'wrong-code');
    const r = await call('POST', '/api/auth/otp/verify', { phone, code: body.demoCode });
    assert.equal(r.status, 429);
  });

  it('expires after 5 minutes and is single-use', async () => {
    let t = Date.now();
    const s2 = makeStorage(fs.mkdtempSync(path.join(os.tmpdir(), 'mk-otp-')));
    await s2.init();
    const auth = createAuth({ storage: s2, provider: demo, pepper: 'p', demoPhone: 'x', now: () => t });
    const code = (await auth.requestOtp('9833333333')).body.demoCode;
    t += 5 * 60 * 1000 + 1;
    assert.equal((await auth.verifyOtp('9833333333', code)).body.error, 'expired');
    t += 60 * 1000;
    const c2 = (await auth.requestOtp('9833333333')).body.demoCode;
    assert.equal((await auth.verifyOtp('9833333333', c2)).status, 200);
    assert.equal((await auth.verifyOtp('9833333333', c2)).body.error, 'no-otp');
    await s2.close();
  });
});

describe('records are private and validated', () => {
  let a;
  let b;
  before(async () => {
    a = await login('9844444444');
    b = await login('9855555555');
  });

  it('requires login', async () => {
    assert.equal((await call('GET', '/api/state')).status, 401);
  });

  it('a worker only sees their own records, even if they send another workerId', async () => {
    const r = await call('POST', '/api/sync', { ops: [{ type: 'upsert', employers: [emp], records: [{ ...work('a1', '2026-11-12'), workerId: b.worker.id }] }] }, a.token);
    assert.deepEqual(r.body.rejected, []);
    assert.equal((await call('GET', '/api/state', null, a.token)).body.state.records.length, 1);
    assert.equal((await call('GET', '/api/state', null, b.token)).body.state.records.length, 0);
  });

  it('rejects a duplicate workday and keeps the first', async () => {
    const r = await call('POST', '/api/sync', { ops: [{ type: 'upsert', employers: [], records: [work('a2', '2026-11-12')] }] }, a.token);
    assert.equal(r.body.rejected[0].reason, 'duplicate-workday');
    assert.equal(r.body.state.records.length, 1);
  });

  it('replaying the same op is idempotent', async () => {
    const op = { type: 'upsert', employers: [], records: [pay('p1', 800, ['2026-11-12'], [{ workdayId: 'a1', amount: 800, at: 'x' }])] };
    await call('POST', '/api/sync', { ops: [op] }, a.token);
    const r = await call('POST', '/api/sync', { ops: [op] }, a.token);
    assert.deepEqual(r.body.rejected, []);
    assert.equal(r.body.state.records.length, 2);
  });

  it('rejects over-allocation, broken splits and payments without work dates', async () => {
    const bad = [
      pay('p2', 500, ['2026-11-12'], [{ workdayId: 'a1', amount: 500, at: 'x' }]),
      pay('p3', 500, ['2026-11-12'], [], 100, 0),
      pay('p4', 500, [], [], 500, 0),
      { ...pay('p5', 800.5, ['2026-11-12'], [], 800.5) },
    ];
    const r = await call('POST', '/api/sync', { ops: bad.map((x) => ({ type: 'upsert', employers: [], records: [x] })) }, a.token);
    assert.deepEqual(r.body.rejected.map((x) => x.reason), ['over-allocated', 'bad-split', 'missing-work-dates', 'bad-amount']);
  });

  it('a workday and its payment in one op are saved together', async () => {
    const r = await call('POST', '/api/sync', { ops: [{ type: 'upsert', employers: [], records: [
      pay('p6', 800, ['2026-11-13'], [{ workdayId: 'a3', amount: 800, at: 'x' }]), work('a3', '2026-11-13'),
    ] }] }, a.token);
    assert.deepEqual(r.body.rejected, []);
    const s = await call('GET', '/api/summary', null, a.token);
    assert.deepEqual([s.body.earned, s.body.received, s.body.pending], [1600, 1600, 0]);
  });

  it('only the demo account may replace all its data', async () => {
    const r = await call('POST', '/api/sync', { ops: [{ type: 'replace', state: { employers: [], records: [] } }] }, a.token);
    assert.equal(r.body.rejected[0].reason, 'replace-not-allowed');
    const d = await login('9000000001');
    assert.equal(d.worker.isDemo, true);
    assert.equal(d.worker.id, 'w-raju');
    const ok = await call('POST', '/api/sync', { ops: [{ type: 'replace', state: { employers: [emp], records: [work('d1', '2026-11-12')] } }] }, d.token);
    assert.deepEqual(ok.body.rejected, []);
    assert.equal(ok.body.state.records[0].workerId, 'w-raju');
  });

  it('logout ends the session', async () => {
    await call('POST', '/api/auth/logout', null, b.token);
    assert.equal((await call('GET', '/api/state', null, b.token)).status, 401);
  });
});

describe('start without login', () => {
  it('creates a new empty account with no phone number', async () => {
    const g = await call('POST', '/api/auth/guest', {});
    assert.equal(g.status, 200);
    assert.equal(g.body.isNew, true);
    assert.deepEqual({ ...g.body.worker, id: '' }, { id: '', name: '', isDemo: false, guest: true, phone: '' });
    const st = await call('GET', '/api/state', null, g.body.token);
    assert.equal(st.status, 200);
    assert.deepEqual(st.body.state.records, []);
    const r = await call('POST', '/api/sync', { ops: [{ type: 'replace', state: { employers: [], records: [] } }] }, g.body.token);
    assert.equal(r.body.rejected[0].reason, 'replace-not-allowed');
  });

  it('gives every demo visitor a private copy of the demo account', async () => {
    const a = await call('POST', '/api/auth/guest', { demo: true });
    const b = await call('POST', '/api/auth/guest', { demo: true });
    assert.equal(a.body.worker.isDemo, true);
    assert.equal(a.body.worker.name, 'Raju Kumar');
    assert.notEqual(a.body.worker.id, b.body.worker.id);
    const seed = await call('POST', '/api/sync', { ops: [{ type: 'replace', state: { employers: [emp], records: [work('g1', '2026-11-12')] } }] }, a.body.token);
    assert.equal(seed.status, 200);
    assert.equal((await call('GET', '/api/state', null, a.body.token)).body.state.records.length, 1);
    assert.equal((await call('GET', '/api/state', null, b.body.token)).body.state.records.length, 0);
  });

  it('a phone login is unaffected and still shows the masked number', async () => {
    const w = await login('9822222222');
    assert.equal(w.worker.guest, false);
    assert.equal(w.worker.phone, '98XXXXXX22');
  });
});

describe('applyOps (pure)', () => {
  it('unknown employer is rejected', () => {
    const r = applyOps({ employers: [], records: [] }, [{ type: 'upsert', employers: [], records: [work('x', '2026-11-12')] }], { id: 'w', isDemo: false });
    assert.equal(r.rejected[0].reason, 'unknown-employer');
  });
});
