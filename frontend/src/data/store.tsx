import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AppState, Employer, KhataRecord, Lang, Worker } from '../types';
import { DEMO_WORKER_ID, demoState, WORKERS } from './seed';
import { isActive } from './ledger';
import type { AiResult } from '../engine/ai';
import { iso } from '../engine/parser';

// Offline-first store for the logged-in worker: records live on the device first, every change is queued
// and sent to the server when online. The server is authoritative: it validates and may reject an entry.
type Op =
  | { type: 'upsert'; records: KhataRecord[]; employers: Employer[] }
  | { type: 'deleteRecord'; id: string }
  | { type: 'replace'; state: Pick<AppState, 'employers' | 'records'> };

export interface PublicWorker { id: string; name: string; isDemo: boolean; guest?: boolean; phone: string }
export interface Session { token: string; worker: PublicWorker }

const K_AUTH = 'mk_auth_v1';
const K_LANG = 'mk_lang';
const kState = (id: string) => `mk_state_v2_${id}`;
const kOutbox = (id: string) => `mk_outbox_v2_${id}`;
export const API = `${import.meta.env.VITE_API_BASE ?? ''}/api`;

const read = <T,>(k: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(k);
    return v ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (k: string, v: unknown) => localStorage.setItem(k, JSON.stringify(v));

type Data = Pick<AppState, 'employers' | 'records'>;
const EMPTY: Data = { employers: [], records: [] };

function applyOp(s: Data, op: Op): Data {
  if (op.type === 'replace') return op.state;
  if (op.type === 'deleteRecord') return { ...s, records: s.records.filter((r) => r.id !== op.id) };
  const merge = <T extends { id: string }>(list: T[], items: T[]) => [...list.filter((x) => !items.some((i) => i.id === x.id)), ...items];
  return { employers: merge(s.employers, op.employers), records: merge(s.records, op.records) };
}

// The app's worker profile (names in three languages). The demo account uses the demo profile.
function profileOf(w: PublicWorker): Worker {
  if (w.isDemo) return { ...WORKERS.find((x) => x.id === DEMO_WORKER_ID)!, id: w.id, phone: w.phone };
  const name = w.name || w.phone;
  // A guest who skipped the name step has neither a name nor a phone number.
  const label = name ? { hi: name, gu: name, en: name } : { hi: 'मेहमान', gu: 'મહેમાન', en: 'Guest' };
  return { id: w.id, name: label, occupation: { hi: '', gu: '', en: '' }, place: { hi: '', gu: '', en: '' }, phone: w.phone };
}

interface Store {
  session: Session | null;
  login: (s: Session) => void;
  logout: () => void;
  setName: (name: string) => Promise<void>;
  data: Data;
  lang: Lang;
  setLang: (l: Lang) => void;
  addEntries: (records: KhataRecord[], employers: Employer[]) => void;
  /** Online understanding of one sentence; null when offline, slow (over 3.5 s) or unavailable. */
  understand: (text: string) => Promise<AiResult | null>;
  deleteRecord: (id: string) => void;
  resetDemo: () => void;
  online: boolean;
  pending: number;
  rejected: number;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(() => read<Session | null>(K_AUTH, null));
  const [data, setData] = useState<Data>(() => (session ? read<Data>(kState(session.worker.id), EMPTY) : EMPTY));
  const [lang, setLangState] = useState<Lang>(() => read<Lang>(K_LANG, 'hi'));
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(() => (session ? read<Op[]>(kOutbox(session.worker.id), []).length : 0));
  const [rejected, setRejected] = useState(0);
  const flushing = useRef(false);
  const sessionRef = useRef(session);
  sessionRef.current = session;

  const authed = useCallback((path: string, init: RequestInit = {}) => {
    const s = sessionRef.current;
    return fetch(`${API}${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', ...(s ? { Authorization: `Bearer ${s.token}` } : {}), ...(init.headers ?? {}) },
    });
  }, []);

  // Server state + whatever is still queued on this device = what the worker sees.
  const adopt = useCallback((workerId: string, server: Data) => {
    const local = read<Op[]>(kOutbox(workerId), []).reduce(applyOp, server);
    setData(local);
    write(kState(workerId), local);
  }, []);

  const logout = useCallback(() => {
    const s = sessionRef.current;
    if (s) void fetch(`${API}/auth/logout`, { method: 'POST', headers: { Authorization: `Bearer ${s.token}` } }).catch(() => {});
    localStorage.removeItem(K_AUTH);
    setSession(null);
    setData(EMPTY);
    setPending(0);
  }, []);

  const flush = useCallback(async () => {
    const s = sessionRef.current;
    if (!s || flushing.current) return;
    const ops = read<Op[]>(kOutbox(s.worker.id), []);
    if (!ops.length) return;
    flushing.current = true;
    try {
      const res = await authed('/sync', { method: 'POST', body: JSON.stringify({ ops }) });
      if (res.status === 401) return logout();
      if (!res.ok) throw new Error(String(res.status));
      const body = await res.json();
      const left = read<Op[]>(kOutbox(s.worker.id), []).slice(ops.length);
      write(kOutbox(s.worker.id), left);
      setPending(left.length);
      setOnline(true);
      if (body.rejected?.length) setRejected((n) => n + body.rejected.length);
      adopt(s.worker.id, body.state);
    } catch {
      setOnline(false);
    } finally {
      flushing.current = false;
    }
  }, [authed, adopt, logout]);

  const commit = useCallback((op: Op) => {
    const s = sessionRef.current;
    if (!s) return;
    setData((d) => {
      const next = applyOp(d, op);
      write(kState(s.worker.id), next);
      return next;
    });
    const ops = [...read<Op[]>(kOutbox(s.worker.id), []), op];
    write(kOutbox(s.worker.id), ops);
    setPending(ops.length);
    void flush();
  }, [flush]);

  // On login / app start: load this worker's records from the server.
  useEffect(() => {
    if (!session) return;
    const id = session.worker.id;
    setData(read<Data>(kState(id), EMPTY));
    setPending(read<Op[]>(kOutbox(id), []).length);
    let alive = true;
    (async () => {
      try {
        const res = await authed('/state');
        if (res.status === 401) return logout();
        if (!res.ok) throw new Error(String(res.status));
        const body = await res.json();
        if (!alive) return;
        setOnline(true);
        const empty = !body.state.records.length && !body.state.employers.length;
        // First visit of the demo account: load the demo records.
        if (empty && session.worker.isDemo && !read<Op[]>(kOutbox(id), []).length) {
          write(kOutbox(id), [{ type: 'replace', state: demoState() }]);
        }
        adopt(id, body.state);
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
      alive = false;
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
      clearInterval(timer);
    };
  }, [session, authed, adopt, flush, logout]);

  const value = useMemo<Store>(() => ({
    session,
    login: (s) => {
      write(K_AUTH, s);
      setSession(s);
    },
    logout,
    setName: async (name) => {
      const res = await authed('/me', { method: 'PATCH', body: JSON.stringify({ name }) });
      if (!res.ok) throw new Error(String(res.status));
      const { worker } = await res.json();
      const s = { ...sessionRef.current!, worker };
      write(K_AUTH, s);
      setSession(s);
    },
    data,
    lang,
    setLang: (l) => {
      setLangState(l);
      write(K_LANG, l);
      document.documentElement.lang = l;
    },
    addEntries: (records, employers) => commit({ type: 'upsert', records, employers }),
    understand: async (text) => {
      if (!online || !sessionRef.current) return null;
      const names = Array.from(new Set(data.employers.flatMap((e) => [e.name, ...Object.values(e.names ?? {})]).filter((n): n is string => !!n)));
      try {
        const res = await authed('/understand', {
          method: 'POST',
          body: JSON.stringify({ text, today: iso(new Date()), employers: names }),
          signal: AbortSignal.timeout(3500),
        });
        if (!res.ok) return null;
        return ((await res.json()) as { result?: AiResult }).result ?? null;
      } catch {
        return null;
      }
    },
    deleteRecord: (id) => commit({ type: 'deleteRecord', id }),
    resetDemo: () => commit({ type: 'replace', state: demoState() }),
    online,
    pending,
    rejected,
  }), [session, logout, authed, data, lang, commit, online, pending, rejected]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// For screens shown after login: the worker, their employers and their active records.
export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  const worker = s.session ? profileOf(s.session.worker) : WORKERS[0];
  const employers = s.data.employers;
  const records = s.data.records.filter((r) => isActive(r));
  return { ...s, worker, isDemo: !!s.session?.worker.isDemo, employers, records };
}
