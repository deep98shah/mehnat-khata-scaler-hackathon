import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(here, '..', 'data');
const STATIC_DIR = process.env.STATIC_DIR || path.join(here, '..', 'frontend', 'dist');
const DB_FILE = path.join(DATA_DIR, 'mehnat-khata.json');

fs.mkdirSync(DATA_DIR, { recursive: true });

function readDb() {
  try {
    return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
  } catch {
    return null;
  }
}

function writeDb(db) {
  db.updatedAt = new Date().toISOString();
  const tmp = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DB_FILE);
  return db;
}

const isState = (s) => s && Array.isArray(s.workers) && Array.isArray(s.employers) && Array.isArray(s.records);

function upsert(list, items) {
  for (const item of items || []) {
    if (!item || typeof item.id !== 'string') continue;
    const i = list.findIndex((x) => x.id === item.id);
    if (i >= 0) list[i] = item;
    else list.push(item);
  }
}

// Applies offline-queued operations in order; ids are client-generated so replays are idempotent.
function applyOps(db, ops) {
  for (const op of ops) {
    if (op.type === 'replace' && isState(op.state)) {
      db = { workers: op.state.workers, employers: op.state.employers, records: op.state.records };
    } else if (!db) {
      continue;
    } else if (op.type === 'upsert') {
      upsert(db.employers, op.employers);
      upsert(db.records, op.records);
    } else if (op.type === 'deleteRecord') {
      db.records = db.records.filter((r) => r.id !== op.id);
    }
  }
  return db;
}

const app = express();
app.use(express.json({ limit: '5mb' }));

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, app: 'Mehnat Khata', storage: DB_FILE, hasData: !!readDb() });
});

app.get('/api/state', (_req, res) => {
  const db = readDb();
  res.json(db ? { empty: false, state: db } : { empty: true });
});

app.post('/api/sync', (req, res) => {
  const ops = Array.isArray(req.body?.ops) ? req.body.ops : null;
  if (!ops) return res.status(400).json({ error: 'ops array required' });
  const db = applyOps(readDb(), ops);
  if (!db) return res.status(409).json({ error: 'no data yet; send a replace op first' });
  res.json({ state: writeDb(db) });
});

app.get('/api/summary/:workerId', (req, res) => {
  const db = readDb();
  if (!db) return res.status(404).json({ error: 'no data' });
  const recs = db.records.filter((r) => r.workerId === req.params.workerId);
  const sum = (kind) => recs.filter((r) => r.kind === kind).reduce((a, r) => a + r.amount, 0);
  const earned = sum('work');
  const received = sum('payment') + sum('advance');
  res.json({
    earned,
    payments: sum('payment'),
    advances: sum('advance'),
    reportedDeductions: sum('deduction'),
    outstanding: Math.max(0, earned - received),
    credit: Math.max(0, received - earned),
    note: 'Worker-reported records; not legally verified.',
  });
});

app.use('/api', (_req, res) => res.status(404).json({ error: 'not found' }));

if (fs.existsSync(STATIC_DIR)) {
  app.use(express.static(STATIC_DIR, { index: false }));
  app.get('*', (_req, res) => res.sendFile(path.join(STATIC_DIR, 'index.html')));
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Mehnat Khata running on http://0.0.0.0:${PORT} (data: ${DB_FILE})`);
});
