import type { Lang } from '../types';
import { LOCALE } from '../engine/format';
import { listenWithShruti, shrutiReady } from './shruti';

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

const SILENCE_MS = 2500;
const FIRST_WORD_MS = 8000;
const MAX_MS = 45000;

// Keeps listening until ~2.5 s of silence after the worker speaks; restarts if the browser stops early so words are not lost.
function listenWithBrowser(lang: Lang, onInterim: (t: string) => void): Listening {
  const C = Ctor();
  if (!C) return { promise: Promise.reject(new Error('unsupported')), stop: () => {} };
  let finalText = '';
  let interim = '';
  let failed: string | null = null;
  let finished = false;
  let rec: AnyRec | null = null;
  let silence = 0;
  const started = Date.now();
  let finish: () => void = () => {};
  const heard = () => (finalText + ' ' + interim).trim();

  const promise = new Promise<string>((resolve, reject) => {
    finish = () => {
      if (finished) return;
      finished = true;
      clearTimeout(silence);
      clearTimeout(firstWord);
      clearTimeout(maxTimer);
      try {
        rec?.stop();
      } catch {
        /* already stopped */
      }
      const text = heard();
      if (text) resolve(text);
      else reject(new Error(failed || 'no-speech'));
    };
    const firstWord = window.setTimeout(() => !heard() && finish(), FIRST_WORD_MS);
    const maxTimer = window.setTimeout(() => finish(), MAX_MS);
    const start = () => {
      const r = new C();
      rec = r;
      r.lang = LOCALE[lang];
      r.interimResults = true;
      r.continuous = true;
      r.maxAlternatives = 1;
      let sessionFinal = '';
      const base = finalText;
      r.onresult = (e: any) => {
        let live = '';
        sessionFinal = '';
        for (let i = 0; i < e.results.length; i++) {
          const res = e.results[i];
          if (res.isFinal) sessionFinal += res[0].transcript + ' ';
          else live += res[0].transcript;
        }
        finalText = (base + ' ' + sessionFinal).trim();
        interim = live;
        onInterim(heard());
        clearTimeout(silence);
        silence = window.setTimeout(finish, SILENCE_MS);
      };
      r.onerror = (e: any) => {
        failed = e.error || 'error';
        if (failed === 'not-allowed' || failed === 'service-not-allowed' || failed === 'network' || failed === 'audio-capture') finish();
      };
      r.onend = () => {
        if (finished) return;
        if (interim) {
          finalText = (finalText + ' ' + interim).trim();
          interim = '';
        }
        if (Date.now() - started < MAX_MS && failed !== 'not-allowed') {
          try {
            start();
            return;
          } catch {
            /* fall through */
          }
        }
        finish();
      };
      try {
        r.start();
      } catch {
        finish();
      }
    };
    start();
  });
  return { promise, stop: () => finish() };
}

interface SpeechProvider {
  supports: (lang: Lang) => boolean;
  available: () => boolean;
  listen: (lang: Lang, onInterim: (text: string) => void) => Listening;
}

const providers: SpeechProvider[] = [
  {
    supports: (lang) => lang === 'hi',
    available: shrutiReady,
    listen: (_lang, onInterim) => listenWithShruti(onInterim),
  },
  {
    supports: () => true,
    available: recognitionSupported,
    listen: listenWithBrowser,
  },
];

export function recognitionSupportedFor(lang: Lang): boolean {
  return providers.some((provider) => provider.supports(lang) && provider.available());
}

export function listen(lang: Lang, onInterim: (text: string) => void): Listening {
  const provider = providers.find((candidate) => candidate.supports(lang) && candidate.available());
  return provider?.listen(lang, onInterim) ?? {
    promise: Promise.reject(new Error('unsupported')),
    stop: () => {},
  };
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
