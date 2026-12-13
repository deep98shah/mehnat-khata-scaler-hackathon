import { useEffect, useState } from 'react';
import { KeyRound, Phone, TriangleAlert, User } from 'lucide-react';
import { API, useStore, type Session } from '../data/store';
import { tr, type UIKey } from '../i18n';
import { Header } from '../components/Header';

const ERRORS: Record<string, UIKey> = {
  'bad-phone': 'errBadPhone', wait: 'errWait', 'too-many': 'errTooMany', 'too-many-attempts': 'errTooMany',
  'wrong-code': 'errWrongCode', expired: 'errExpired', 'no-otp': 'errExpired',
};

type Step = { kind: 'phone' } | { kind: 'otp'; phone: string; demoCode?: string } | { kind: 'name'; session: Session };

async function post(path: string, body: unknown) {
  const res = await fetch(`${API}${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { ok: res.ok, body: await res.json().catch(() => ({})) };
}

export default function Login() {
  const { lang, login, setName } = useStore();
  const [step, setStep] = useState<Step>({ kind: 'phone' });
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [name, setNameText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const fail = (e: unknown) => {
    const key = typeof e === 'string' ? ERRORS[e] : undefined;
    setError(key ? tr(key, lang) : tr('errNetwork', lang));
  };

  const requestOtp = async (number: string) => {
    setError('');
    setBusy(true);
    try {
      const r = await post('/auth/otp/request', { phone: number });
      if (!r.ok) return fail(r.body.error);
      setCode('');
      setWait(r.body.resendInSec ?? 30);
      setStep({ kind: 'otp', phone: number, demoCode: r.body.demoCode });
    } catch {
      fail(null);
    } finally {
      setBusy(false);
    }
  };

  // Start without login: a new empty account, or (demo) a private copy of the demo account.
  const startGuest = async (demo: boolean) => {
    setError('');
    setBusy(true);
    try {
      const r = await post('/auth/guest', { demo });
      if (!r.ok) return fail(r.body.error);
      const session: Session = { token: r.body.token, worker: r.body.worker };
      if (demo) login(session);
      else setStep({ kind: 'name', session });
    } catch {
      fail(null);
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (step.kind !== 'otp') return;
    setError('');
    setBusy(true);
    try {
      const r = await post('/auth/otp/verify', { phone: step.phone, code: code.trim() });
      if (!r.ok) {
        fail(r.body.error);
        if (r.body.error === 'wrong-code' && r.body.attemptsLeft != null) setError(`${tr('errWrongCode', lang)} (${r.body.attemptsLeft})`);
        return;
      }
      const session: Session = { token: r.body.token, worker: r.body.worker };
      if (r.body.isNew && !session.worker.isDemo) setStep({ kind: 'name', session });
      else login(session);
    } catch {
      fail(null);
    } finally {
      setBusy(false);
    }
  };

  const saveName = async (skip: boolean) => {
    if (step.kind !== 'name') return;
    login(step.session);
    if (!skip && name.trim()) await setName(name.trim()).catch(() => {});
  };

  return (
    <div className="shell">
      <Header />
      <main className="page login" data-testid="login-page">
        <h2 className="page-title">{tr('loginTitle', lang)}</h2>
        <p className="muted">{tr('loginHint', lang)}</p>

        {step.kind === 'phone' && (
          <form className="card login-card" onSubmit={(e) => { e.preventDefault(); void requestOtp(phone); }}>
            <label className="field">
              <span><Phone size={16} /> {tr('phoneLabel', lang)}</span>
              <input type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={14} value={phone}
                onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX" data-testid="login-phone-input" />
            </label>
            <button className="btn btn-primary big" disabled={busy} data-testid="login-send-otp-btn">{tr('sendOtp', lang)}</button>
            <span className="or-line">{({ hi: 'या', gu: 'અથવા', en: 'or' } as const)[lang]}</span>
            <button type="button" className="btn btn-outline big" disabled={busy} onClick={() => void startGuest(true)} data-testid="login-demo-btn">
              {tr('tryDemo', lang)}
            </button>
            <button type="button" className="btn btn-outline big" disabled={busy} onClick={() => void startGuest(false)} data-testid="login-skip-btn">
              {tr('skipLogin', lang)}
            </button>
            <p className="muted login-note">{tr('skipLoginNote', lang)}</p>
          </form>
        )}

        {step.kind === 'otp' && (
          <form className="card login-card" onSubmit={(e) => { e.preventDefault(); void verify(); }}>
            <p>{tr('otpSentTo', lang)} <b>{step.phone}</b></p>
            {step.demoCode && (
              <div className="notice notice-warn demo-otp" role="status" data-testid="demo-otp-banner">
                <TriangleAlert size={16} />
                <div>
                  <b>{tr('demoOtp', lang)}: <span className="otp-code">{step.demoCode}</span></b>
                  <div>{tr('demoOtpNote', lang)}</div>
                </div>
              </div>
            )}
            <label className="field">
              <span><KeyRound size={16} /> {tr('otpLabel', lang)}</span>
              <input type="text" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} data-testid="login-otp-input" />
            </label>
            <button className="btn btn-primary big" disabled={busy || code.length !== 6} data-testid="login-verify-btn">{tr('verify', lang)}</button>
            <div className="login-links">
              <button type="button" className="link" onClick={() => { setError(''); setStep({ kind: 'phone' }); }}>{tr('changeNumber', lang)}</button>
              <button type="button" className="link" disabled={busy || wait > 0} onClick={() => void requestOtp(step.phone)}>
                {tr('resend', lang)}{wait > 0 ? ` (${wait})` : ''}
              </button>
            </div>
          </form>
        )}

        {step.kind === 'name' && (
          <form className="card login-card" onSubmit={(e) => { e.preventDefault(); void saveName(false); }}>
            <label className="field">
              <span><User size={16} /> {tr('askName', lang)}</span>
              <input value={name} maxLength={60} onChange={(e) => setNameText(e.target.value)} autoComplete="name" data-testid="login-name-input" />
            </label>
            <button className="btn btn-primary big" data-testid="login-name-save-btn">{tr('saveName', lang)}</button>
            <button type="button" className="btn btn-outline big" onClick={() => void saveName(true)}>{tr('later', lang)}</button>
          </form>
        )}

        {error && <div className="notice" role="alert" data-testid="login-error">{error}</div>}
        <p className="disclaimer">{tr('disclaimer', lang)}</p>
      </main>
    </div>
  );
}
