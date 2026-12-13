import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createAuth, publicWorker } from './auth.js';
import { applyOps } from './sync.js';
import { rateLimiter } from './understand/index.js';

// Totals for one worker from stored allocations (same rules as the app's ledger).
function summary(state) {
  const work = state.records.filter((r) => r.kind === 'work');
  const pays = state.records.filter((r) => r.kind === 'payment');
  const paid = new Map();
  for (const p of pays) for (const a of p.allocations ?? []) paid.set(a.workdayId, (paid.get(a.workdayId) ?? 0) + a.amount);
  const sum = (list, f) => list.reduce((s, x) => s + f(x), 0);
  const workIds = new Set(work.map((w) => w.id));
  return {
    earned: sum(work, (w) => w.amount),
    received: sum(pays, (p) => p.amount),
    pending: sum(work, (w) => Math.max(0, w.amount - (paid.get(w.id) ?? 0))),
    extra: sum(pays, (p) => p.extra ?? 0),
    // Money not tied to a logged workday: stated unlinked amounts, plus allocations to workdays since deleted (as in the app).
    unlinked: sum(pays, (p) => p.unlinked ?? 0) + sum(pays, (p) => sum((p.allocations ?? []).filter((a) => !workIds.has(a.workdayId)), (a) => a.amount)),
    workDays: work.length,
    payments: pays.length,
    note: 'Worker-reported records; not legally verified.',
  };
}

export function createApp({ storage, provider, pepper, demoPhone, staticDir, understand = null }) {
  const auth = createAuth({ storage, provider, pepper, demoPhone });
  const aiAllowed = rateLimiter({ perMinute: 20 });
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '2mb' }));

  const wrap = (fn) => (req, res, next) => fn(req, res).catch(next);
  const tokenOf = (req) => (req.get('authorization') ?? '').replace(/^Bearer\s+/i, '') || null;
  const requireWorker = (req, res, next) => {
    auth.workerFor(tokenOf(req)).then((worker) => {
      if (!worker) return res.status(401).json({ error: 'login-required' });
      req.worker = worker;
      next();
    }).catch(next);
  };

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'Mehnat Khata', storage: storage.kind, otpProvider: provider.name, demoOtp: !!provider.isDemo, ai: understand ? understand.name : null });
  });

  app.post('/api/auth/otp/request', wrap(async (req, res) => {
    const r = await auth.requestOtp(req.body?.phone);
    res.status(r.status).json(r.body);
  }));
  app.post('/api/auth/otp/verify', wrap(async (req, res) => {
    const r = await auth.verifyOtp(req.body?.phone, req.body?.code);
    res.status(r.status).json(r.body);
  }));
  app.post('/api/auth/guest', wrap(async (req, res) => {
    const r = await auth.startGuest({ demo: req.body?.demo === true });
    res.status(r.status).json(r.body);
  }));
  app.post('/api/auth/logout', wrap(async (req, res) => {
    await auth.logout(tokenOf(req));
    res.json({ ok: true });
  }));

  app.get('/api/me', requireWorker, (req, res) => res.json({ worker: publicWorker(req.worker) }));
  app.patch('/api/me', requireWorker, wrap(async (req, res) => {
    const name = String(req.body?.name ?? '').trim().slice(0, 60);
    const w = await storage.updateWorker(req.worker.id, { name });
    res.json({ worker: publicWorker(w) });
  }));

  // Only the logged-in worker's employers and records, ever.
  app.get('/api/state', requireWorker, wrap(async (req, res) => {
    res.json({ worker: publicWorker(req.worker), state: await storage.getState(req.worker.id) });
  }));

  app.post('/api/sync', requireWorker, wrap(async (req, res) => {
    const ops = Array.isArray(req.body?.ops) ? req.body.ops : null;
    if (!ops) return res.status(400).json({ error: 'ops array required' });
    const out = await storage.updateState(req.worker.id, (s) => {
      const r = applyOps(s, ops, req.worker);
      return { state: r.state, result: r };
    });
    res.json(out);
  }));

  app.get('/api/summary', requireWorker, wrap(async (req, res) => {
    res.json(summary(await storage.getState(req.worker.id)));
  }));

  // Online understanding of one sentence. Only the sentence, today's date and the worker's employer names are sent;
  // the app falls back to its offline parser on any error, so failures here are never fatal.
  app.post('/api/understand', requireWorker, wrap(async (req, res) => {
    if (!understand) return res.status(503).json({ error: 'ai-off' });
    const text = String(req.body?.text ?? '').trim().slice(0, 500);
    const today = String(req.body?.today ?? '');
    const employers = (Array.isArray(req.body?.employers) ? req.body.employers : [])
      .filter((e) => typeof e === 'string').map((e) => e.slice(0, 60)).slice(0, 50);
    if (!text || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return res.status(400).json({ error: 'text and today required' });
    if (!aiAllowed(req.worker.id)) return res.status(429).json({ error: 'too-many' });
    const started = Date.now();
    try {
      const result = await understand.understand({ text, today, employers });
      res.json({ result, ms: Date.now() - started });
    } catch (e) {
      console.warn('understand failed:', e.message);
      res.status(502).json({ error: 'ai-failed' });
    }
  }));

  app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' }));
  app.use('/api', (err, _req, res, _next) => {
    console.error(err);
    res.status(500).json({ error: 'server-error' });
  });

  if (staticDir && fs.existsSync(staticDir)) {
    app.use(express.static(staticDir, {
      index: false,
      setHeaders: (res, file) => {
        if (file.endsWith('sw.js') || file.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      },
    }));
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache');
      res.sendFile(path.join(staticDir, 'index.html'));
    });
  }
  return app;
}
