import crypto from 'node:crypto';

export const OTP_TTL_MS = 5 * 60 * 1000;
export const RESEND_MS = 30 * 1000;
export const MAX_ATTEMPTS = 5;
export const HOURLY_MAX = 10;
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const DEMO_WORKER_ID = 'w-raju';

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

// Indian mobile number → 10 digits, or null. Accepts "+91 98…", "098…", spaces and dashes.
export function normalizePhone(input) {
  let d = String(input ?? '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d.startsWith('0')) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? d : null;
}

/**
 * Phone + OTP login. OTP delivery is the provider's job (otp/index.js); this module owns everything
 * that must stay the same with a real SMS provider: hashed codes, expiry, attempt limits, resend
 * throttling and sessions (random tokens, stored only as hashes).
 */
export function createAuth({ storage, provider, pepper, demoPhone, now = () => Date.now() }) {
  const codeHash = (phone, code) => sha(`${pepper}:${phone}:${code}`);
  const res = (status, body) => ({ status, body });

  async function requestOtp(raw) {
    const phone = normalizePhone(raw);
    if (!phone) return res(400, { error: 'bad-phone' });
    const t = now();
    const prev = await storage.getOtp(phone);
    if (prev && t - prev.sentAt < RESEND_MS) return res(429, { error: 'wait', retryInSec: Math.ceil((RESEND_MS - (t - prev.sentAt)) / 1000) });
    const fresh = !prev || t - prev.windowStart > 60 * 60 * 1000;
    const windowStart = fresh ? t : prev.windowStart;
    const windowCount = fresh ? 1 : prev.windowCount + 1;
    if (windowCount > HOURLY_MAX) return res(429, { error: 'too-many' });
    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    let sent;
    try {
      sent = await provider.send(phone, code);
    } catch {
      return res(502, { error: 'otp-send-failed' });
    }
    await storage.putOtp(phone, { codeHash: codeHash(phone, code), expiresAt: t + OTP_TTL_MS, sentAt: t, attempts: 0, windowStart, windowCount });
    const body = { ok: true, expiresInSec: OTP_TTL_MS / 1000, resendInSec: RESEND_MS / 1000, demo: !!provider.isDemo };
    if (provider.isDemo && sent?.demoCode) body.demoCode = sent.demoCode;
    return res(200, body);
  }

  async function verifyOtp(raw, code) {
    const phone = normalizePhone(raw);
    if (!phone) return res(400, { error: 'bad-phone' });
    const otp = await storage.getOtp(phone);
    if (!otp) return res(400, { error: 'no-otp' });
    if (now() > otp.expiresAt) {
      await storage.deleteOtp(phone);
      return res(400, { error: 'expired' });
    }
    if (otp.attempts >= MAX_ATTEMPTS) {
      await storage.deleteOtp(phone);
      return res(429, { error: 'too-many-attempts' });
    }
    if (!/^\d{6}$/.test(String(code ?? '')) || !sameHash(otp.codeHash, codeHash(phone, String(code)))) {
      const attempts = otp.attempts + 1;
      await storage.putOtp(phone, { ...otp, attempts });
      return res(400, { error: 'wrong-code', attemptsLeft: Math.max(0, MAX_ATTEMPTS - attempts) });
    }
    await storage.deleteOtp(phone);
    let worker = await storage.getWorkerByPhone(phone);
    const isNew = !worker;
    if (!worker) {
      const isDemo = phone === demoPhone;
      worker = await storage.createWorker({
        id: isDemo ? DEMO_WORKER_ID : `w-${crypto.randomUUID()}`, phone, name: isDemo ? 'Raju Kumar' : '', isDemo,
        createdAt: new Date(now()).toISOString(),
      });
    }
    return res(200, { token: await newSession(worker.id), worker: publicWorker(worker), isNew });
  }

  async function newSession(workerId) {
    const token = crypto.randomBytes(32).toString('base64url');
    await storage.createSession({ tokenHash: sha(token), workerId, expiresAt: new Date(now() + SESSION_TTL_MS).toISOString() });
    return token;
  }

  /**
   * Start without login (for the demo). Creates a new account with no phone number, tied to the
   * browser that holds the token. With demo set, the account is the worker's own private copy of the
   * demo profile: the app fills it with the demo records, so visitors never change each other's data.
   * The phone column is unique and required, so a guest gets a placeholder that is never shown.
   */
  async function startGuest({ demo = false } = {}) {
    const id = `w-${crypto.randomUUID()}`;
    const worker = await storage.createWorker({
      id, phone: `guest:${id}`, name: demo ? 'Raju Kumar' : '', isDemo: !!demo, createdAt: new Date(now()).toISOString(),
    });
    return res(200, { token: await newSession(worker.id), worker: publicWorker(worker), isNew: true });
  }

  async function workerFor(token) {
    if (!token) return null;
    const s = await storage.getSession(sha(token));
    if (!s) return null;
    if (now() > Date.parse(s.expiresAt)) {
      await storage.deleteSession(s.tokenHash);
      return null;
    }
    return storage.getWorker(s.workerId);
  }

  const logout = async (token) => token && storage.deleteSession(sha(token));

  return { requestOtp, verifyOtp, startGuest, workerFor, logout };
}

export const isGuest = (w) => String(w.phone).startsWith('guest:');

// What the app may see about the logged-in worker. The phone is shown masked; a guest has none.
export const publicWorker = (w) => ({
  id: w.id, name: w.name, isDemo: !!w.isDemo, guest: isGuest(w),
  phone: isGuest(w) ? '' : `${w.phone.slice(0, 2)}XXXXXX${w.phone.slice(-2)}`,
});
