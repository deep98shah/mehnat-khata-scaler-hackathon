import { useCallback, useRef, useState } from 'react';
import { handleTurn, toSpeech, type Session, type TurnResult } from '../engine/dialog';
import { useStore } from '../data/store';

export interface Msg {
  id: number;
  role: 'user' | 'bot';
  text: string;
  result?: TurnResult;
}

// Shared by the smartphone sheet and the IVR simulator: same engine, same store.
export function useConversation(channel: 'app' | 'ivr') {
  const store = useStore();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [last, setLast] = useState<TurnResult | null>(null);
  const session = useRef<Session>({});
  const seq = useRef(0);

  const push = useCallback((m: Omit<Msg, 'id'>) => setMessages((list) => [...list, { ...m, id: ++seq.current }]), []);

  const process = useCallback((input: string, display?: string): TurnResult | null => {
    const text = input.trim();
    if (!text) return null;
    push({ role: 'user', text: display ?? text });
    const r = handleTurn(session.current, text, {
      lang: store.lang, workerId: store.worker.id, employers: store.employers, records: store.records, channel,
    });
    session.current = r.session;
    if (r.save) store.addEntries(r.save.records, r.save.employers);
    push({ role: 'bot', text: r.text, result: r });
    setLast(r);
    return r;
  }, [store, channel, push]);

  const say = useCallback((text: string) => push({ role: 'bot', text }), [push]);

  const reset = useCallback(() => {
    session.current = {};
    setMessages([]);
    setLast(null);
  }, []);

  return { messages, last, process, say, reset, speechOf: (r: TurnResult | string) => toSpeech(typeof r === 'string' ? r : r.text, store.lang) };
}
