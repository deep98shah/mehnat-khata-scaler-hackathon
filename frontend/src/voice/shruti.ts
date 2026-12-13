import type { Listening } from './speech';
import { silenceMs, type ListenOptions } from './timing';

const SAMPLE_RATE = 16000;
const MODEL_URL = 'https://huggingface.co/udgamlabs/Shruti/resolve/e5d9f8a8c8fa34c11e64fd0b7f6c6f7f96634efe/shruti.cact';
const MODEL_SHA256 = 'b189e954aaed4a9fd41acbad3ac05e486381e96325b22a4c695b9ea5153d7065';
const MODEL_BYTES = 29546527;
const MODEL_CACHE = 'mk-speech-model-shruti-v1';
const FIRST_WORD_MS = 8000;
const MAX_LISTEN_MS = 45000;
// Speech is sound clearly above the room's own noise (fan, traffic, TV), never below this minimum.
const SPEECH_RMS_THRESHOLD = 0.008;
const SPEECH_OVER_NOISE = 2.5;
// The noise level drops at once to a quieter reading and rises only slowly, so speech doesn't count as noise.
const NOISE_RISE_SECONDS = 4;
// Live text: while the worker talks, the audio so far is re-read this often and shown as provisional text.
// Only the final pass after the silence is used. Skipped while a pass is running, and after 20 s of audio.
const LIVE_EVERY_MS = 700;
const LIVE_MAX_SECONDS = 20;
let sharedAudioContext: AudioContext | null = null;
let workletReady: Promise<void> | null = null;

interface WorkerReady {
  source: 'cache' | 'network' | 'memory';
  saved: boolean;
}

interface WorkerMessage {
  type: 'ready' | 'progress' | 'result' | 'error';
  source?: WorkerReady['source'];
  saved?: boolean;
  loaded?: number;
  total?: number;
  id?: number;
  text?: string;
  message?: string;
  stage?: string;
}

let worker: Worker | null = null;
let ready: WorkerReady | null = null;
let initializing: Promise<WorkerReady> | null = null;
let initHandlers: { resolve: (value: WorkerReady) => void; reject: (reason: Error) => void } | null = null;
let progressHandler: ((loaded: number, total: number) => void) | null = null;
let nextId = 0;
const transcriptions = new Map<number, { resolve: (text: string) => void; reject: (error: Error) => void }>();

export function shrutiSupported(): boolean {
  return typeof window !== 'undefined' &&
    window.isSecureContext &&
    typeof Worker !== 'undefined' &&
    typeof WebAssembly !== 'undefined' &&
    typeof AudioContext !== 'undefined' &&
    typeof AudioWorkletNode !== 'undefined' &&
    !!navigator.mediaDevices?.getUserMedia;
}

export function shrutiReady(): boolean {
  return !!ready;
}

export async function hasCachedShrutiModel(): Promise<boolean> {
  if (typeof caches === 'undefined') return false;
  try {
    const cache = await caches.open(MODEL_CACHE);
    return !!(await cache.match(MODEL_URL));
  } catch {
    return false;
  }
}

function failWorker(error: Error) {
  initHandlers?.reject(error);
  initHandlers = null;
  initializing = null;
  progressHandler = null;
  ready = null;
  for (const request of transcriptions.values()) request.reject(error);
  transcriptions.clear();
  worker?.terminate();
  worker = null;
}

function getWorker(): Worker {
  if (worker) return worker;
  const instance = new Worker('/voice/shruti/worker.js');
  instance.onmessage = ({ data }: MessageEvent<WorkerMessage>) => {
    if (data.type === 'progress' && data.loaded != null && data.total != null) {
      progressHandler?.(data.loaded, data.total);
    } else if (data.type === 'ready') {
      ready = { source: data.source ?? 'memory', saved: !!data.saved };
      initHandlers?.resolve(ready);
      initHandlers = null;
      initializing = null;
      progressHandler = null;
    } else if (data.type === 'result' && data.id != null) {
      const request = transcriptions.get(data.id);
      if (!request) return;
      transcriptions.delete(data.id);
      request.resolve(data.text ?? '');
    } else if (data.type === 'error') {
      const error = new Error(data.message ?? 'Shruti failed.');
      if (data.stage === 'init') {
        initHandlers?.reject(error);
        initHandlers = null;
        initializing = null;
        progressHandler = null;
      } else if (data.id != null) {
        const request = transcriptions.get(data.id);
        if (request) {
          transcriptions.delete(data.id);
          request.reject(error);
        }
      }
    }
  };
  instance.onerror = () => failWorker(new Error('Shruti speech worker could not start.'));
  worker = instance;
  return instance;
}

export function prepareShruti(onProgress?: (loaded: number, total: number) => void): Promise<WorkerReady> {
  if (!shrutiSupported()) return Promise.reject(new Error('Shruti requires a secure page with WebAssembly and microphone support.'));
  if (ready) return Promise.resolve(ready);
  if (initializing) {
    progressHandler = onProgress ?? null;
    return initializing;
  }

  progressHandler = onProgress ?? null;
  const pending = new Promise<WorkerReady>((resolve, reject) => {
    initHandlers = { resolve, reject };
  });
  initializing = pending;
  try {
    getWorker().postMessage({
      type: 'init',
      config: { url: MODEL_URL, sha256: MODEL_SHA256, size: MODEL_BYTES },
    });
  } catch (error) {
    failWorker(error instanceof Error ? error : new Error(String(error)));
  }
  return pending;
}

export function cancelShrutiPreparation(): void {
  if (initializing) failWorker(new Error('cancelled'));
}

function transcribe(pcm: Float32Array): Promise<string> {
  if (!worker || !ready) return Promise.reject(new Error('Shruti is not ready.'));
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    transcriptions.set(id, { resolve, reject });
    worker!.postMessage({ type: 'transcribe', id, pcm }, [pcm.buffer]);
  });
}

async function resampleTo16k(blocks: Float32Array[], inputRate: number): Promise<Float32Array> {
  const inputLength = blocks.reduce((length, block) => length + block.length, 0);
  const mono = new Float32Array(inputLength);
  let offset = 0;
  for (const block of blocks) {
    mono.set(block, offset);
    offset += block.length;
  }

  if (inputRate === SAMPLE_RATE) return mono;
  const outputLength = Math.ceil(inputLength * SAMPLE_RATE / inputRate);
  const context = new OfflineAudioContext(1, outputLength, SAMPLE_RATE);
  const buffer = context.createBuffer(1, inputLength, inputRate);
  buffer.copyToChannel(mono, 0);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  source.start();
  const output = await context.startRendering();
  return output.getChannelData(0).slice();
}

export function listenWithShruti(onInterim: (text: string) => void, opts: ListenOptions = {}): Listening {
  const SILENCE_MS = silenceMs(opts);
  let noise = -1;
  onInterim('');
  let done = false;
  let finishing = false;
  let heardSpeech = false;
  let lastVoiceAt = 0;
  let context: AudioContext | null = null;
  let media: MediaStream | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let node: AudioWorkletNode | null = null;
  let sampleRate = SAMPLE_RATE;
  let firstWordTimer = 0;
  let maxTimer = 0;
  let liveTimer = 0;
  let livePass = false;
  let liveUpTo = 0;
  const blocks: Float32Array[] = [];
  let stopListening = () => {};

  const promise = new Promise<string>((resolve, reject) => {
    const cleanup = async () => {
      if (node) {
        node.port.postMessage('stop');
        await new Promise((settle) => window.setTimeout(settle, 60));
        node.port.onmessage = null;
        node.disconnect();
      }
      source?.disconnect();
      media?.getTracks().forEach((track) => track.stop());
      // A running audio context keeps iPhones in record mode, which makes the spoken reply choppy and quiet.
      // It is resumed when listening starts again.
      if (context && context.state === 'running') await context.suspend().catch(() => {});
    };

    const finish = async () => {
      if (done || finishing) return;
      finishing = true;
      window.clearTimeout(firstWordTimer);
      window.clearTimeout(maxTimer);
      window.clearInterval(liveTimer);
      try {
        await cleanup();
        if (!heardSpeech) throw new Error('no-speech');
        const pcm = await resampleTo16k(blocks, sampleRate);
        const text = (await transcribe(pcm)).trim();
        if (!text) throw new Error('no-speech');
        done = true;
        resolve(text);
      } catch (error) {
        done = true;
        reject(error);
      }
    };
    stopListening = () => { void finish(); };

    const showLive = async () => {
      if (!heardSpeech || livePass || finishing || done || blocks.length === liveUpTo) return;
      const upTo = blocks.length;
      const seconds = blocks.reduce((n, b) => n + b.length, 0) / sampleRate;
      if (seconds > LIVE_MAX_SECONDS) return;
      livePass = true;
      try {
        const text = (await transcribe(await resampleTo16k(blocks.slice(0, upTo), sampleRate))).trim();
        liveUpTo = upTo;
        if (text && !finishing && !done) onInterim(text);
      } catch {
        /* live text is best effort; the final pass reports errors */
      } finally {
        livePass = false;
      }
    };

    void (async () => {
      try {
        if (!sharedAudioContext || sharedAudioContext.state === 'closed') {
          sharedAudioContext = new AudioContext();
          workletReady = null;
        }
        context = sharedAudioContext;
        await context.resume();
        media = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
        if (finishing) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        if (!workletReady) workletReady = context.audioWorklet.addModule('/voice/shruti/capture-worklet.js');
        try {
          await workletReady;
        } catch (error) {
          workletReady = null;
          throw error;
        }
        if (finishing) return;
        node = new AudioWorkletNode(context, 'shruti-capture');
        sampleRate = context.sampleRate;
        node.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
          if (done || !(data instanceof Float32Array)) return;
          blocks.push(data);
          if (finishing) return;
          let sum = 0;
          for (const sample of data) sum += sample * sample;
          const rms = Math.sqrt(sum / data.length);
          const now = Date.now();
          if (noise < 0 || rms < noise) noise = rms;
          else noise += (rms - noise) * Math.min(1, data.length / sampleRate / NOISE_RISE_SECONDS);
          if (rms >= Math.max(SPEECH_RMS_THRESHOLD, noise * SPEECH_OVER_NOISE)) {
            heardSpeech = true;
            lastVoiceAt = now;
          } else if (heardSpeech && now - lastVoiceAt >= SILENCE_MS) {
            void finish();
          }
        };
        source = context.createMediaStreamSource(media);
        const mute = context.createGain();
        mute.gain.value = 0;
        source.connect(node);
        node.connect(mute);
        mute.connect(context.destination);
        firstWordTimer = window.setTimeout(() => {
          if (!heardSpeech) void finish();
        }, FIRST_WORD_MS);
        maxTimer = window.setTimeout(() => void finish(), MAX_LISTEN_MS);
        liveTimer = window.setInterval(() => void showLive(), LIVE_EVERY_MS);
      } catch (error) {
        if (done || finishing) return;
        finishing = true;
        done = true;
        window.clearTimeout(firstWordTimer);
        window.clearTimeout(maxTimer);
        window.clearInterval(liveTimer);
        await cleanup();
        const name = error instanceof DOMException ? error.name : '';
        reject(new Error(name === 'NotAllowedError' ? 'not-allowed' : name === 'NotFoundError' ? 'audio-capture' : 'capture-failed'));
      }
    })();
  });

  return { promise, stop: stopListening };
}
