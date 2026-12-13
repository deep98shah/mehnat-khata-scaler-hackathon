import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Mic, Send, Square, X } from 'lucide-react';
import { useStore } from '../data/store';
import { useConversation, type Msg } from '../hooks/useConversation';
import { tr } from '../i18n';
import { isAmountField } from '../engine/dialog';
import { listen, recognitionSupportedFor, speechEngine, speak, stopSpeaking, type Listening } from '../voice/speech';
import { SummaryCards } from './SummaryCards';
import type { Lang } from '../types';

export interface SheetStart {
  key: number;
  listen: boolean;
  text?: string;
}

const YES: Record<Lang, string> = { hi: 'हाँ', gu: 'હા', en: 'yes' };
const NO: Record<Lang, string> = { hi: 'नहीं', gu: 'ના', en: 'no' };

export function micError(e: unknown, lang: Lang) {
  const code = e instanceof Error ? e.message : String(e);
  if (code === 'not-allowed' || code === 'service-not-allowed') return tr('micDenied', lang);
  if (code === 'network') return tr('micNetwork', lang);
  if (code === 'audio-capture' || code === 'capture-failed') return tr('micNoCapture', lang);
  if (code === 'unsupported') return tr(window.isSecureContext ? 'noVoice' : 'needsHttps', lang);
  if (code === 'no-speech' || code === 'aborted') return tr('micNoSpeech', lang);
  return code || tr('micNoSpeech', lang);
}

function Bubble({ m, isLast, onAnswer }: { m: Msg; isLast: boolean; onAnswer: (v: string, label: string) => void }) {
  const { lang } = useStore();
  const r = m.result;
  return (
    <div className={`bubble-wrap ${m.role}`}>
      <div className={`bubble bubble-${m.role} ${isLast && m.role === 'bot' ? 'latest' : ''}`} data-testid={m.role === 'user' ? 'transcript-bubble-user' : 'transcript-bubble-assistant'}>
        {!!r?.summary?.length && r.type === 'confirm' ? tr('confirmQ', lang) : m.text}
      </div>
      {m.via === 'ai' && <span className="via-ai" data-testid="via-ai">{tr('viaAi', lang)}</span>}
      {r?.summary && <SummaryCards cards={r.summary} />}
      {isLast && (r?.type === 'confirm' || r?.yesNo) && (
        <div className="confirm-row">
          <button className="btn btn-yes" onClick={() => onAnswer(YES[lang], tr('yes', lang))} data-testid="voice-confirm-yes-btn"><Check size={22} strokeWidth={2.6} /> {tr('yes', lang)}</button>
          <button className="btn btn-no" onClick={() => onAnswer(NO[lang], tr('no', lang))} data-testid="voice-confirm-no-btn"><X size={22} strokeWidth={2.6} /> {tr('no', lang)}</button>
        </div>
      )}
      {isLast && !!r?.choices?.length && (
        <div className="choice-row">
          {r.choices.map((c, i) => (
            <button key={c.value} className="choice" onClick={() => onAnswer(c.value, c.label)} data-testid={`voice-choice-${i}`}>{c.label}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function VoiceSheet({ start, onClose }: { start: SheetStart | null; onClose: () => void }) {
  const { lang } = useStore();
  const conv = useConversation('app');
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [notice, setNotice] = useState('');
  const [text, setText] = useState('');
  const active = useRef<Listening | null>(null);
  const openRef = useRef(false);
  // Recognition callbacks outlive renders: always call the latest run, which sees the latest records.
  const runRef = useRef<(input: string, viaVoice: boolean, display?: string) => Promise<void>>(async () => {});
  const endRef = useRef<HTMLDivElement>(null);
  const supported = recognitionSupportedFor(lang);
  const engine = speechEngine(lang);
  const amountAsked = conv.last?.type === 'ask' && isAmountField(conv.last.field);
  const open = !!start;

  // retryText: the question to repeat once if nothing is heard after an automatic re-open.
  // short: the worker is answering the app's question, so a shorter pause ends the turn.
  const startListening = useCallback((retryText?: string, short = !!retryText) => {
    stopSpeaking();
    setNotice('');
    setInterim('');
    setListening(true);
    const l = listen(lang, setInterim, { short });
    active.current = l;
    l.promise
      .then((t) => {
        setListening(false);
        setInterim('');
        runRef.current(t, true);
      })
      .catch((e) => {
        setListening(false);
        setInterim('');
        if (!openRef.current) return;
        const code = e instanceof Error ? e.message : '';
        if (retryText && (code === 'no-speech' || code === 'aborted')) {
          conv.say(retryText);
          speak(conv.speechOf(retryText), lang).then(() => openRef.current && startListening(undefined, true));
          return;
        }
        setNotice(micError(e, lang));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lang]);

  const run = async (input: string, viaVoice: boolean, display?: string) => {
    const r = await conv.process(input, display);
    if (!r || !openRef.current) return;
    const waiting = r.type === 'ask' || r.type === 'confirm' || !!r.yesNo;
    speak(conv.speechOf(r), lang).then((ok) => {
      if (!ok) setNotice(tr('noTts', lang));
      if (viaVoice && supported && openRef.current && waiting) startListening(r.text);
    });
  };

  runRef.current = run;

  useEffect(() => {
    openRef.current = open;
    if (!start) return;
    conv.reset();
    setNotice('');
    conv.say(tr('greet', lang));
    if (start.text) run(start.text, false);
    else if (start.listen && supported) startListening();
    return () => {
      active.current?.stop();
      stopSpeaking();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start?.key]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conv.messages, interim]);

  if (!start) return null;
  const close = () => {
    openRef.current = false;
    active.current?.stop();
    stopSpeaking();
    onClose();
  };
  const submit = () => {
    if (!text.trim() || conv.busy) return;
    run(text, false);
    setText('');
  };

  return (
    <div className="sheet-backdrop" onClick={close}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} data-testid="conversation-sheet-container">
        <div className="sheet-head">
          <span className="sheet-title">{tr('sheetTitle', lang)}</span>
          {engine && <span className="engine-chip" data-testid="voice-engine-label">{tr(engine === 'device' ? 'engineDevice' : 'engineOnline', lang)}</span>}
          <button className="icon-btn" onClick={close} aria-label={tr('close', lang)} data-testid="conversation-close-btn"><X size={22} /></button>
        </div>
        {!supported && <div className="notice notice-warn" data-testid="voice-unsupported-notice">{tr(window.isSecureContext ? 'noVoice' : 'needsHttps', lang)}</div>}
        {notice && <div className="notice" data-testid="voice-notice">{notice}</div>}
        <div className="chat" data-testid="conversation-messages">
          {conv.messages.map((m, i) => (
            <Bubble key={m.id} m={m} isLast={i === conv.messages.length - 1} onAnswer={(v, l) => run(v, false, l)} />
          ))}
          {conv.busy && (
            <div className="bubble-wrap bot">
              <div className="bubble bubble-bot interim" data-testid="understanding-indicator">{tr('understanding', lang)}</div>
            </div>
          )}
          {listening && (
            <div className="bubble-wrap user">
              <div className="bubble bubble-user interim" data-testid="voice-interim-transcript">{interim || tr('listening', lang)}</div>
            </div>
          )}
          <div ref={endRef} />
        </div>
        <div className="sheet-input">
          {supported && (
            <button className={`mini-mic ${listening ? 'live' : ''}`} onClick={() => (listening ? active.current?.stop() : startListening())}
              title={listening ? tr('tapToFinish', lang) : tr('micLabel', lang)}
              aria-label={tr('micLabel', lang)} data-testid="conversation-mic-btn">
              {listening ? <Square size={20} /> : <Mic size={22} />}
            </button>
          )}
          <input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && submit()}
            inputMode={amountAsked ? 'numeric' : 'text'}
            placeholder={tr(amountAsked ? 'typeAmount' : 'typeHere', lang)} data-testid="voice-fallback-text-input" />
          <button className="send-btn" onClick={submit} disabled={conv.busy} aria-label={tr('send', lang)} data-testid="voice-fallback-submit-btn"><Send size={20} /></button>
        </div>
      </div>
    </div>
  );
}
