import type { Lang } from '../types';
import { LOCALE } from '../engine/format';

// Thin wrappers over the browser Web Speech API (recognition + synthesis) with honest capability checks.
type AnyRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
};

const Ctor = (): (new () => AnyRec) | undefined =>
  typeof window === 'undefined' ? undefined : (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

export const recognitionSupported = () => !!Ctor();
export const ttsSupported = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

export interface Listening {
  promise: Promise<string>;
  stop: () => void;
}

export function listen(lang: Lang, onInterim: (t: string) => void): Listening {
  const C = Ctor();
  if (!C) return { promise: Promise.reject(new Error('unsupported')), stop: () => {} };
  const rec = new C();
  rec.lang = LOCALE[lang];
  rec.interimResults = true;
  rec.continuous = false;
  rec.maxAlternatives = 1;
  let finalText = '';
  let interim = '';
  let failed: string | null = null;
  const promise = new Promise<string>((resolve, reject) => {
    rec.onresult = (e: any) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      onInterim((finalText + ' ' + interim).trim());
    };
    rec.onerror = (e: any) => (failed = e.error || 'error');
    rec.onend = () => {
      const text = (finalText || interim).trim();
      if (text) resolve(text);
      else reject(new Error(failed || 'no-speech'));
    };
  });
  try {
    rec.start();
  } catch {
    /* already started */
  }
  return { promise, stop: () => rec.stop() };
}

let voices: SpeechSynthesisVoice[] = [];
if (ttsSupported()) {
  const load = () => (voices = window.speechSynthesis.getVoices());
  load();
  window.speechSynthesis.addEventListener?.('voiceschanged', load);
}

export function voiceFor(lang: Lang): SpeechSynthesisVoice | undefined {
  const want = LOCALE[lang].toLowerCase();
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  return voices.find((v) => norm(v) === want) ?? voices.find((v) => norm(v).startsWith(lang));
}

export const canSpeak = (lang: Lang) => ttsSupported() && (!!voiceFor(lang) || (voices.length === 0 && lang !== 'gu'));

export function stopSpeaking() {
  if (ttsSupported()) window.speechSynthesis.cancel();
}

// Resolves when finished; resolves false immediately when no suitable voice exists.
export function speak(text: string, lang: Lang): Promise<boolean> {
  if (!canSpeak(lang)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = LOCALE[lang];
    const v = voiceFor(lang);
    if (v) u.voice = v;
    u.rate = 0.95;
    const done = () => {
      clearTimeout(timer);
      resolve(true);
    };
    const timer = setTimeout(done, 1500 + text.length * 90);
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
  });
}

let audioCtx: AudioContext | null = null;
export function beep(freq = 852, ms = 120) {
  try {
    audioCtx = audioCtx ?? new AudioContext();
    const o = audioCtx.createOscillator();
    const g = audioCtx.createGain();
    o.frequency.value = freq;
    g.gain.value = 0.08;
    o.connect(g).connect(audioCtx.destination);
    o.start();
    o.stop(audioCtx.currentTime + ms / 1000);
  } catch {
    /* audio unavailable */
  }
}
