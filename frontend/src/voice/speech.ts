import type { Lang } from '../types';
import { LOCALE } from '../engine/format';
import { sentences } from '../engine/spoken';
import { listenWithShruti, shrutiReady } from './shruti';
import { silenceMs, type ListenOptions } from './timing';
export type { ListenOptions } from './timing';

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

const FIRST_WORD_MS = 8000;
const MAX_MS = 45000;


// Keeps listening until a pause after the worker speaks; restarts if the browser stops early so words are not lost.
function listenWithBrowser(lang: Lang, onInterim: (t: string) => void, opts: ListenOptions = {}): Listening {
  const SILENCE_MS = silenceMs(opts);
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
      // abort, not stop: the words are already captured, and on iPhones a recogniser left stopping keeps the audio
      // in recording mode, which makes the spoken reply silent or very quiet.
      try {
        rec?.abort();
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
        const before = heard();
        finalText = (base + ' ' + sessionFinal).trim();
        interim = live;
        onInterim(heard());
        // Safari repeats unchanged results while the worker is silent: only new words keep the turn open.
        if (heard() !== before || !silence) {
          clearTimeout(silence);
          silence = window.setTimeout(finish, SILENCE_MS);
        }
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
  engine: 'device' | 'online';
  supports: (lang: Lang) => boolean;
  available: () => boolean;
  listen: (lang: Lang, onInterim: (text: string) => void, opts?: ListenOptions) => Listening;
}

const providers: SpeechProvider[] = [
  {
    engine: 'device',
    supports: (lang) => lang === 'hi',
    available: shrutiReady,
    listen: (_lang, onInterim, opts) => listenWithShruti(onInterim, opts),
  },
  {
    engine: 'online',
    supports: () => true,
    available: recognitionSupported,
    listen: listenWithBrowser,
  },
];

export function recognitionSupportedFor(lang: Lang): boolean {
  return providers.some((provider) => provider.supports(lang) && provider.available());
}

/** Which recogniser `listen` would use now: on-device model or the browser's (online) service. */
export function speechEngine(lang: Lang): 'device' | 'online' | null {
  return providers.find((p) => p.supports(lang) && p.available())?.engine ?? null;
}

export function listen(lang: Lang, onInterim: (text: string) => void, opts: ListenOptions = {}): Listening {
  const provider = providers.find((candidate) => candidate.supports(lang) && candidate.available());
  return provider?.listen(lang, onInterim, opts) ?? {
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

// Best voice first: Apple's downloadable Premium/Enhanced voices, then Google's (Chrome, online), then any other.
const voiceRank = (v: SpeechSynthesisVoice) => {
  const id = `${v.name} ${v.voiceURI}`;
  return /premium|प्रीमियम/i.test(id) ? 0 : /enhanced|बेहतर/i.test(id) ? 1 : /google/i.test(id) ? 2 : v.localService ? 3 : 4;
};

export function voiceFor(lang: Lang): SpeechSynthesisVoice | undefined {
  const want = LOCALE[lang].toLowerCase();
  const norm = (v: SpeechSynthesisVoice) => v.lang.replace('_', '-').toLowerCase();
  const exact = voices.filter((v) => norm(v) === want);
  const list = exact.length ? exact : voices.filter((v) => norm(v).startsWith(lang));
  return [...list].sort((a, b) => voiceRank(a) - voiceRank(b))[0];
}

// True when only a basic voice is installed and a better one could be added in the phone's settings.
export const basicVoiceOnly = (lang: Lang) => {
  const v = voiceFor(lang);
  return !!v && voiceRank(v) >= 3;
};

export const canSpeak = (lang: Lang) => ttsSupported() && (!!voiceFor(lang) || (voices.length === 0 && lang !== 'gu'));

// iOS Safari only lets a page speak if speech was started from a tap. Call this inside the tap handler
// (mic button, IVR call) so the replies that come later are allowed to play. Done on every tap: iOS can take the
// permission back, e.g. after Safari was in the background.
export function primeSpeech() {
  if (!ttsSupported()) return;
  try {
    const synth = window.speechSynthesis;
    synth.resume();
    const u = new SpeechSynthesisUtterance(' ');
    u.volume = 0;
    synth.speak(u);
  } catch {
    /* speech unavailable */
  }
}

export function stopSpeaking() {
  if (ttsSupported()) window.speechSynthesis.cancel();
}

// Speaks sentence by sentence (short utterances sound more natural and avoid Chrome cutting off long speech).
// Resolves when finished; resolves false immediately when no suitable voice exists.
// Chrome drops speech (and never reports its end) when a queued utterance is garbage-collected: keep them referenced.
let queued: SpeechSynthesisUtterance[] = [];

export function speak(text: string, lang: Lang): Promise<boolean> {
  if (!canSpeak(lang)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    synth.cancel();
    // Safari can be left paused after an interruption (notification, background, microphone); speech then never starts.
    synth.resume();
    const parts = sentences(text);
    if (!parts.length) return resolve(true);
    const v = voiceFor(lang);
    let finished = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      queued = [];
      resolve(true);
    };
    // Safety net in case the browser never reports the end of speech. It restarts as each sentence starts, with room
    // for a slow voice, so it can't fire mid-sentence (when it fires the app opens the mic, which stops the speech).
    const arm = (ms: number) => {
      clearTimeout(timer);
      timer = setTimeout(done, ms);
    };
    arm(6000);
    queued = parts.map((part, i) => {
      const u = new SpeechSynthesisUtterance(part);
      u.lang = LOCALE[lang];
      if (v) u.voice = v;
      u.rate = 0.92;
      u.onstart = () => arm(4000 + part.length * 200);
      if (i === parts.length - 1) {
        u.onend = done;
        u.onerror = done;
      } else {
        // A cancelled queue (stopSpeaking / new reply) ends here too.
        u.onerror = (e) => (e.error === 'canceled' || e.error === 'interrupted') && done();
      }
      return u;
    });
    // Start at once: iPhones allow speech only when it starts from a tap, and a delay can lose that permission.
    queued.forEach((u) => synth.speak(u));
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
