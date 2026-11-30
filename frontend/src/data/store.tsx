import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState, Employer, KhataRecord, Lang } from '../types';
import { buildSeed, migrate, SCHEMA } from './seed';
import { isActive } from './ledger';

// Offline-first store: state lives in localStorage, every change is queued and synced to the server's JSON file.
type Op =
  | { type: 'upsert'; records: KhataRecord[]; employers: Employer[] }
  | { type: 'deleteRecord'; id: string }
  | { type: 'replace'; state: AppState };

const K_STATE = 'mk_state_v1';
const K_OUTBOX = 'mk_outbox_v1';
const K_LANG = 'mk_lang';
const K_WORKER = 'mk_worker';
const API = `${import.meta.env.VITE_API_BASE ?? ''}/api`;

const read = <T,>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

function applyOp(s: AppState, op: Op): AppState {
  if (op.type === 'replace') return op.state;
  if (op.type === 'deleteRecord') return { ...s, records: s.records.filter((r) => r.id !== op.id) };
  const merge = <T extends { id: string }>(list: T[], items: T[]) => [...list.filter((x) => !items.some((i) => i.id === x.id)), ...items];
  return { ...s, employers: merge(s.employers, op.employers), records: merge(s.records, op.records) };
}

interface Store {
  state: AppState;
  lang: Lang;
  setLang: (l: Lang) => void;
  workerId: string;
  setWorkerId: (id: string) => void;
  addEntries: (records: KhataRecord[], employers: Employer[]) => void;
  deleteRecord: (id: string) => void;
  reset: () => void;
  online: boolean;
  pending: number;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => migrate(read<AppState | null>(K_STATE, null)));
  const [lang, setLangState] = useState<Lang>(() => read<Lang>(K_LANG, 'hi'));
  const [workerId, setWorkerState] = useState<string>(() => read<string>(K_WORKER, 'w-raju'));
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(() => read<Op[]>(K_OUTBOX, []).length);
  const flushing = useRef(false);

  const flush = useCallback(async () => {
    if (flushing.current) return;
    const ops = read<Op[]>(K_OUTBOX, []);
    if (!ops.length) return;
    flushing.current = true;
    try {
      const res = await fetch(`${API}/sync`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ops }) });
      if (!res.ok) throw new Error(String(res.status));
      const body = await res.json();
      const left = read<Op[]>(K_OUTBOX, []).slice(ops.length);
      write(K_OUTBOX, left);
      setPending(left.length);
      setOnline(true);
      if (!left.length && body.state) {
        setState(body.state);
        write(K_STATE, body.state);
      }
    } catch {
      setOnline(false);
    } finally {
      flushing.current = false;
    }
  }, []);

  const commit = useCallback((op: Op) => {
    setState((s) => {
      const next = applyOp(s, op);
      write(K_STATE, next);
      return next;
    });
    const ops = [...read<Op[]>(K_OUTBOX, []), op];
    write(K_OUTBOX, ops);
    setPending(ops.length);
    void flush();
  }, [flush]);

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`${API}/state`);
        if (!res.ok) throw new Error(String(res.status));
        const body = await res.json();
        setOnline(true);
        if (body.empty || body.state?.schema !== SCHEMA) {
          const local = body.empty ? migrate(read<AppState | null>(K_STATE, null)) : migrate(body.state);
          setState(local);
          write(K_STATE, local);
          write(K_OUTBOX, [{ type: 'replace', state: local }, ...read<Op[]>(K_OUTBOX, []).filter((o) => o.type !== 'replace')]);
        } else if (!read<Op[]>(K_OUTBOX, []).length) {
          setState(body.state);
          write(K_STATE, body.state);
        }
        await flush();
      } catch {
        setOnline(false);
      }
    })();
    const on = () => void flush();
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    const timer = setInterval(on, 15000);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      clearInterval(timer);
    };
  }, [flush]);

  const value = useMemo<Store>(() => ({
    state,
    lang,
    setLang: (l) => {
      setLangState(l);
      write(K_LANG, l);
      document.documentElement.lang = l;
    },
    workerId,
    setWorkerId: (id) => {
      setWorkerState(id);
      write(K_WORKER, id);
    },
    addEntries: (records, employers) => commit({ type: 'upsert', records, employers }),
    deleteRecord: (id) => commit({ type: 'deleteRecord', id }),
    reset: () => commit({ type: 'replace', state: buildSeed() }),
    online,
    pending,
  }), [state, lang, workerId, commit, online, pending]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  const worker = s.state.workers.find((w) => w.id === s.workerId) ?? s.state.workers[0];
  const employers = s.state.employers.filter((e) => e.workerId === worker.id);
  const records = s.state.records.filter((r) => r.workerId === worker.id && isActive(r));
  return { ...s, worker, employers, records };
}
