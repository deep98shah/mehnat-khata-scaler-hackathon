import fs from 'node:fs';
import path from 'node:path';

/**
 * JSON-file storage for local runs and single-container Docker. One file, atomic rename on every write,
 * and every change goes through one queue so two requests never interleave.
 */
export function jsonStorage(dataDir) {
  const file = path.join(dataDir, 'mehnat-khata-v2.json');
  let db = { workers: [], otps: {}, sessions: {}, employers: [], records: [] };
  let queue = Promise.resolve();

  const save = () => {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db));
    fs.renameSync(tmp, file);
  };
  // Runs fn alone, then saves.
  const write = (fn) => {
    const run = queue.then(() => {
      const out = fn();
      save();
      return out;
    });
    queue = run.catch(() => {});
    return run;
  };
  const stateOf = (workerId) => ({
    employers: db.employers.filter((e) => e.workerId === workerId),
    records: db.records.filter((r) => r.workerId === workerId),
  });

  return {
    kind: 'json',
    location: file,
    async init() {
      fs.mkdirSync(dataDir, { recursive: true });
      try {
        db = { ...db, ...JSON.parse(fs.readFileSync(file, 'utf8')) };
      } catch {
        /* first run */
      }
    },
    async close() {
      await queue;
    },
    async getWorkerByPhone(phone) {
      return db.workers.find((w) => w.phone === phone) ?? null;
    },
    async getWorker(id) {
      return db.workers.find((w) => w.id === id) ?? null;
    },
    createWorker: (w) => write(() => {
      db.workers.push(w);
      return w;
    }),
    updateWorker: (id, patch) => write(() => {
      const w = db.workers.find((x) => x.id === id);
      if (w) Object.assign(w, patch);
      return w ?? null;
    }),
    async getOtp(phone) {
      return db.otps[phone] ?? null;
    },
    putOtp: (phone, otp) => write(() => {
      db.otps[phone] = otp;
    }),
    deleteOtp: (phone) => write(() => {
      delete db.otps[phone];
    }),
    createSession: (s) => write(() => {
      db.sessions[s.tokenHash] = s;
    }),
    async getSession(tokenHash) {
      return db.sessions[tokenHash] ?? null;
    },
    deleteSession: (tokenHash) => write(() => {
      delete db.sessions[tokenHash];
    }),
    async getState(workerId) {
      return stateOf(workerId);
    },
    // fn(state) → { state, result }. The worker's employers and records are replaced by state as one change.
    updateState: (workerId, fn) => write(() => {
      const { state, result } = fn(stateOf(workerId));
      db.employers = [...db.employers.filter((e) => e.workerId !== workerId), ...state.employers];
      db.records = [...db.records.filter((r) => r.workerId !== workerId), ...state.records];
      return result;
    }),
  };
}
