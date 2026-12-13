import { useCallback, useRef, useState } from 'react';
import { handleTurn, toSpeech, type Session, type TurnContext, type TurnResult } from '../engine/dialog';
import { aiTurn } from '../engine/ai';
import { useStore } from '../data/store';

export interface Msg {
  id: number;
  role: 'user' | 'bot';
  text: string;
  result?: TurnResult;
  /** How the worker's sentence was understood: online AI, or the offline parser. */
  via?: 'ai' | 'offline';
}

// Shared by the smartphone sheet and the IVR simulator: same engine, same store.
export function useConversation(channel: 'app' | 'ivr') {
  const store = useStore();
  const [messages, setMessages] = useState<Msg[]>([]);
  const [last, setLast] = useState<TurnResult | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const session = useRef<Session>({});
  const seq = useRef(0);

  const push = useCallback((m: Omit<Msg, 'id'>) => setMessages((list) => [...list, { ...m, id: ++seq.current }]), []);

  // The opening sentence (and only that) goes to the online AI first. Short answers to the app's own
  // questions ("हाँ", "800", "कल") stay on the offline parser: it is exact and instant for those.
  // The AI's fields are written as a plain sentence for the same parser, so the same checks and read-back apply.
  const understand = useCallback(async (text: string, ctx: TurnContext): Promise<{ r: TurnResult; via: 'ai' | 'offline' }> => {
    const offline = () => ({ r: handleTurn(session.current, text, ctx), via: 'offline' as const });
    if (session.current.awaiting) return offline();
    const ai = await store.understand(text);
    if (!ai) return offline();
    const r = aiTurn(session.current, ai, ctx, text);
    return r ? { r, via: 'ai' } : offline();
  }, [store]);

  const process = useCallback(async (input: string, display?: string): Promise<TurnResult | null> => {
    const text = input.trim();
    if (!text || busyRef.current) return null;
    push({ role: 'user', text: display ?? text });
    busyRef.current = true;
    setBusy(true);
    try {
      const { r, via } = await understand(text, {
        lang: store.lang, workerId: store.worker.id, employers: store.employers, records: store.records, channel,
      });
      session.current = r.session;
      if (r.save) store.addEntries(r.save.records, r.save.employers);
      push({ role: 'bot', text: r.text, result: r, via });
      setLast(r);
      return r;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }, [store, channel, push, understand]);

  const say = useCallback((text: string) => push({ role: 'bot', text }), [push]);

  const reset = useCallback(() => {
    session.current = {};
    setMessages([]);
    setLast(null);
  }, []);

  return { messages, last, busy, process, say, reset, speechOf: (r: TurnResult | string) => toSpeech(typeof r === 'string' ? r : r.text, store.lang) };
}
