import { useEffect, useRef, useState } from 'react';
import { Mic, Phone, PhoneIncoming, PhoneMissed, PhoneOff, Send, TriangleAlert } from 'lucide-react';
import { useStore } from '../data/store';
import { useConversation } from '../hooks/useConversation';
import { tr } from '../i18n';
import { beep, listen, primeSpeech, recognitionSupportedFor, speak, stopSpeaking, type Listening } from '../voice/speech';
import { micError } from '../components/VoiceSheet';
import type { TurnResult } from '../engine/dialog';
import type { Lang } from '../types';

type Phase = 'idle' | 'missed' | 'ringing' | 'incall' | 'ended';
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'];
const DTMF: Record<string, number> = { '1': 697, '2': 770, '3': 852, '4': 941, '5': 1209, '6': 1336, '7': 1477, '8': 1633, '9': 900, '*': 600, '0': 1000, '#': 1100 };
const YES: Record<Lang, string> = { hi: 'हाँ', gu: 'હા', en: 'yes' };
const NO: Record<Lang, string> = { hi: 'नहीं', gu: 'ના', en: 'no' };
const NUMBER = '1800-000-6342';

export default function Ivr() {
  const { lang } = useStore();
  const conv = useConversation('ivr');
  const [phase, setPhase] = useState<Phase>('idle');
  const [buffer, setBuffer] = useState('');
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [notice, setNotice] = useState('');
  const [typed, setTyped] = useState('');
  const phaseRef = useRef<Phase>('idle');
  const active = useRef<Listening | null>(null);
  const timers = useRef<number[]>([]);
  const supported = recognitionSupportedFor(lang);
  const lastBot = [...conv.messages].reverse().find((m) => m.role === 'bot');
  const saved = conv.messages.filter((m) => m.result?.type === 'saved').length;

  const go = (p: Phase) => {
    phaseRef.current = p;
    setPhase(p);
  };
  const later = (fn: () => void, ms: number) => timers.current.push(window.setTimeout(fn, ms));

  useEffect(() => () => {
    timers.current.forEach(clearTimeout);
    active.current?.stop();
    stopSpeaking();
  }, []);

  // short: the caller is answering a question, so a shorter pause ends the turn.
  const startListening = (short = false) => {
    if (!supported || phaseRef.current !== 'incall') return;
    stopSpeaking();
    setNotice('');
    setListening(true);
    const l = listen(lang, setInterim, { short });
    active.current = l;
    l.promise
      .then((t) => submitRef.current(t))
      .catch((e) => phaseRef.current === 'incall' && setNotice(micError(e, lang)))
      .finally(() => {
        setListening(false);
        setInterim('');
      });
  };

  const sayThenListen = (text: string, short = false) => {
    speak(conv.speechOf(text), lang).then(() => phaseRef.current === 'incall' && startListening(short));
  };

  async function submit(input: string, display?: string) {
    const r: TurnResult | null = await conv.process(input, display);
    if (r && phaseRef.current === 'incall') sayThenListen(r.text, r.type === 'ask' || r.type === 'confirm' || !!r.yesNo);
  }
  // Recognition finishes after later renders: call the latest submit, which sees the latest records.
  const submitRef = useRef(submit);
  submitRef.current = submit;

  const simulate = () => {
    primeSpeech();
    conv.reset();
    setBuffer('');
    go('missed');
    beep(440, 300);
    later(() => go('ringing'), 2200);
    later(() => phaseRef.current === 'ringing' && answer(), 6500);
  };

  function answer() {
    primeSpeech();
    go('incall');
    conv.say(tr('ivrGreeting', lang));
    sayThenListen(tr('ivrGreeting', lang));
  }

  const end = () => {
    timers.current.forEach(clearTimeout);
    active.current?.stop();
    stopSpeaking();
    setListening(false);
    go(phase === 'idle' ? 'idle' : 'ended');
  };

  const press = (k: string) => {
    beep(DTMF[k]);
    if (phase !== 'incall') return;
    const r = conv.last;
    if (k === '*') return lastBot && sayThenListen(lastBot.text);
    if (k === '#') {
      if (buffer) submit(buffer);
      return setBuffer('');
    }
    if (k === '0' && !buffer) return startListening(!!conv.last && (conv.last.type === 'ask' || conv.last.type === 'confirm'));
    if (!buffer && (r?.type === 'confirm' || r?.yesNo) && (k === '1' || k === '2')) {
      active.current?.stop();
      return submit(k === '1' ? YES[lang] : NO[lang], `[${k}] ${k === '1' ? tr('yes', lang) : tr('no', lang)}`);
    }
    const choice = r?.choices?.[Number(k) - 1];
    if (!buffer && choice && (r?.field === 'employer' || r?.field === 'paid')) {
      active.current?.stop();
      return submit(choice.value, `[${k}] ${choice.label}`);
    }
    setBuffer((b) => b + k);
  };

  return (
    <main className="page">
      <div className="ivr-banner" data-testid="ivr-disclaimer-banner"><TriangleAlert size={16} /> {tr('ivrBanner', lang)}</div>
      <p className="muted">{tr('ivrIntro', lang)}</p>

      <div className="phone" data-testid="ivr-phone">
        <div className="phone-speaker" />
        <div className="lcd" data-testid="ivr-screen">
          <div className="lcd-status"><span>▮▮▮▯</span><span>MEHNAT</span><span>{new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</span></div>
          {phase === 'idle' && <div className="lcd-body"><b>{tr('appName', lang)}</b><span>{NUMBER}</span></div>}
          {phase === 'missed' && (
            <div className="lcd-body" data-testid="ivr-missed-call-notice"><PhoneMissed size={26} /><b>{tr('missed', lang)}</b><span>→ {NUMBER}</span></div>
          )}
          {phase === 'ringing' && (
            <div className="lcd-body ringing" data-testid="ivr-incoming-callback"><PhoneIncoming size={28} /><b>{tr('callingBack', lang)}</b><span>{tr('autoCallback', lang)}</span></div>
          )}
          {phase === 'incall' && (
            <div className="lcd-body lcd-call" data-testid="ivr-call-screen">
              <span className="lcd-small">● {tr('appName', lang)}</span>
              <p className="lcd-text" data-testid="ivr-current-prompt">{lastBot?.text}</p>
              {listening && <span className="lcd-small" data-testid="ivr-listening">● {interim || tr('listening', lang)}</span>}
              {buffer && <span className="lcd-buffer" data-testid="ivr-digit-buffer">{buffer}_</span>}
            </div>
          )}
          {phase === 'ended' && <div className="lcd-body" data-testid="ivr-call-ended"><b>{tr('callEnded', lang)}</b><span>{tr('savedInCall', lang)}: {saved}</span></div>}
        </div>
        <div className="phone-actions">
          <button className="call-btn green" onClick={() => phase === 'ringing' ? answer() : phase === 'incall' && startListening()}
            disabled={phase !== 'ringing' && !(phase === 'incall' && supported)} data-testid="incoming-call-answer-btn"
            aria-label={phase === 'incall' ? tr('ivrSpeak', lang) : tr('answer', lang)}>
            {phase === 'incall' ? <Mic size={20} /> : <Phone size={20} />}
          </button>
          <button className="call-btn red" onClick={end} disabled={phase === 'idle' || phase === 'ended'} data-testid="ivr-end-call-btn" aria-label={tr('endCall', lang)}>
            <PhoneOff size={20} />
          </button>
        </div>
        <div className="keypad">
          {KEYS.map((k) => (
            <button key={k} onClick={() => press(k)} data-testid={`ivr-keypad-${k === '*' ? 'star' : k === '#' ? 'hash' : k}`}>{k}</button>
          ))}
        </div>
      </div>
      <p className="keypad-help">{tr('keypadHelp', lang)}</p>

      {(phase === 'idle' || phase === 'ended') && (
        <button className="btn btn-primary big" onClick={simulate} data-testid="simulate-missed-call-btn"><PhoneMissed size={18} /> {tr('simulate', lang)}</button>
      )}
      {phase === 'ringing' && <button className="btn btn-yes big" onClick={answer} data-testid="ivr-answer-big-btn"><Phone size={18} /> {tr('answer', lang)}</button>}

      {phase === 'incall' && (
        <>
          {!supported && <div className="notice notice-warn" data-testid="ivr-voice-unsupported">{tr(window.isSecureContext ? 'noVoice' : 'needsHttps', lang)}</div>}
          {notice && <div className="notice">{notice}</div>}
          <div className="sheet-input standalone">
            <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={tr('ivrType', lang)} data-testid="ivr-text-input"
              onKeyDown={(e) => { if (e.key === 'Enter' && typed.trim()) { submit(typed); setTyped(''); } }} />
            <button className="send-btn" onClick={() => { if (typed.trim()) { submit(typed); setTyped(''); } }} data-testid="ivr-text-submit-btn"><Send size={20} /></button>
          </div>
        </>
      )}

      {conv.messages.length > 0 && (
        <section className="card call-log" data-testid="ivr-call-log">
          {conv.messages.map((m) => (
            <div key={m.id} className={`log-line ${m.role}`}>{m.text}</div>
          ))}
        </section>
      )}
    </main>
  );
}
