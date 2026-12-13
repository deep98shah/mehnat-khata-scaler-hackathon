import pg from 'pg';

const SCHEMA = `
create table if not exists workers (
  id text primary key,
  phone text unique not null,
  name text not null default '',
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists otps (
  phone text primary key,
  data jsonb not null
);
create table if not exists sessions (
  token_hash text primary key,
  worker_id text not null references workers(id) on delete cascade,
  expires_at timestamptz not null
);
create table if not exists employers (
  id text primary key,
  worker_id text not null references workers(id) on delete cascade,
  data jsonb not null
);
create table if not exists records (
  id text primary key,
  worker_id text not null references workers(id) on delete cascade,
  data jsonb not null
);
create index if not exists employers_worker on employers(worker_id);
create index if not exists records_worker on records(worker_id);
`;

const toWorker = (r) => r && { id: r.id, phone: r.phone, name: r.name, isDemo: r.is_demo, createdAt: r.created_at.toISOString() };

// SSL for public database hosts (e.g. Render's external URL); none for localhost or private network names
// without a dot (Render's internal "dpg-…-a", docker-compose "db"). "?sslmode=disable|require" in the URL wins.
export function sslFor(url) {
  const u = new URL(url);
  const mode = u.searchParams.get('sslmode');
  if (mode === 'disable') return false;
  if (mode) return { rejectUnauthorized: false };
  const host = u.hostname;
  return host === 'localhost' || host === '127.0.0.1' || !host.includes('.') ? false : { rejectUnauthorized: false };
}

/** Postgres storage (used when DATABASE_URL is set). Each sync runs in one transaction with the worker row locked. */
export function pgStorage(url) {
  const pool = new pg.Pool({ connectionString: url, ssl: sslFor(url), max: 5 });
  const one = async (sql, args) => (await pool.query(sql, args)).rows[0] ?? null;

  async function stateOf(client, workerId) {
    const e = await client.query('select data from employers where worker_id = $1', [workerId]);
    const r = await client.query('select data from records where worker_id = $1', [workerId]);
    return { employers: e.rows.map((x) => x.data), records: r.rows.map((x) => x.data) };
  }

  // Writes only what changed between two states of one worker.
  async function saveDiff(client, workerId, before, after) {
    for (const [table, key] of [['employers', 'employers'], ['records', 'records']]) {
      const old = new Map(before[key].map((x) => [x.id, JSON.stringify(x)]));
      const now = new Set(after[key].map((x) => x.id));
      for (const x of after[key]) {
        if (old.get(x.id) === JSON.stringify(x)) continue;
        await client.query(
          `insert into ${table} (id, worker_id, data) values ($1, $2, $3)
           on conflict (id) do update set data = excluded.data where ${table}.worker_id = excluded.worker_id`,
          [x.id, workerId, x],
        );
      }
      const gone = [...old.keys()].filter((id) => !now.has(id));
      if (gone.length) await client.query(`delete from ${table} where worker_id = $1 and id = any($2)`, [workerId, gone]);
    }
  }

  return {
    kind: 'postgres',
    location: 'DATABASE_URL',
    async init() {
      await pool.query(SCHEMA);
    },
    async close() {
      await pool.end();
    },
    async getWorkerByPhone(phone) {
      return toWorker(await one('select * from workers where phone = $1', [phone]));
    },
    async getWorker(id) {
      return toWorker(await one('select * from workers where id = $1', [id]));
    },
    async createWorker(w) {
      return toWorker(await one('insert into workers (id, phone, name, is_demo) values ($1, $2, $3, $4) returning *', [w.id, w.phone, w.name, !!w.isDemo]));
    },
    async updateWorker(id, patch) {
      return toWorker(await one('update workers set name = coalesce($2, name) where id = $1 returning *', [id, patch.name ?? null]));
    },
    async getOtp(phone) {
      return (await one('select data from otps where phone = $1', [phone]))?.data ?? null;
    },
    async putOtp(phone, otp) {
      await pool.query('insert into otps (phone, data) values ($1, $2) on conflict (phone) do update set data = excluded.data', [phone, otp]);
    },
    async deleteOtp(phone) {
      await pool.query('delete from otps where phone = $1', [phone]);
    },
    async createSession(s) {
      await pool.query('insert into sessions (token_hash, worker_id, expires_at) values ($1, $2, $3)', [s.tokenHash, s.workerId, s.expiresAt]);
    },
    async getSession(tokenHash) {
      const r = await one('select * from sessions where token_hash = $1', [tokenHash]);
      return r && { tokenHash: r.token_hash, workerId: r.worker_id, expiresAt: r.expires_at.toISOString() };
    },
    async deleteSession(tokenHash) {
      await pool.query('delete from sessions where token_hash = $1', [tokenHash]);
    },
    async getState(workerId) {
      return stateOf(pool, workerId);
    },
    async updateState(workerId, fn) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        await client.query('select id from workers where id = $1 for update', [workerId]);
        const before = await stateOf(client, workerId);
        const { state, result } = fn(before);
        await saveDiff(client, workerId, before, state);
        await client.query('commit');
        return result;
      } catch (e) {
        await client.query('rollback').catch(() => {});
        throw e;
      } finally {
        client.release();
      }
    },
  };
}
