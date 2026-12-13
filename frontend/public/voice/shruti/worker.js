importScripts('needle/needle.js');

const CACHE = 'mk-speech-model-shruti-v1';
const SAMPLE_RATE = 16000;
const MAGIC = [0x84, 0x2a, 0xe1, 0x05];
let engine;
let loaded = false;

function isModel(bytes) {
  return bytes.length >= 1024 && MAGIC.every((byte, index) => bytes[index] === byte);
}

function postError(message, stage, id) {
  self.postMessage({ type: 'error', stage, id, message });
}

async function hash(bytes) {
  const digest = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes));
  return Array.from(digest, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function openCache() {
  try {
    return await caches.open(CACHE);
  } catch {
    return null;
  }
}

async function modelBytes({ url, sha256, size }) {
  const cache = await openCache();
  if (cache) {
    const cached = await cache.match(url);
    if (cached) {
      const bytes = new Uint8Array(await cached.arrayBuffer());
      const valid = isModel(bytes) && (!globalThis.crypto?.subtle || (await hash(bytes)) === sha256);
      if (valid) return { bytes, source: 'cache', saved: true };
      await cache.delete(url);
    }
  }

  const response = await fetch(url, { mode: 'cors', credentials: 'omit' });
  if (!response.ok) throw new Error(`Model download failed (HTTP ${response.status}).`);

  const total = Number(response.headers.get('content-length')) || size;
  const reader = response.body?.getReader();
  if (!reader) throw new Error('This browser cannot stream the model download.');
  const bytes = new Uint8Array(size);
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (received + value.length > size) throw new Error('Downloaded model is larger than expected.');
    bytes.set(value, received);
    received += value.length;
    self.postMessage({ type: 'progress', loaded: received, total: Math.max(total, received) });
  }
  if (received !== size) throw new Error('Downloaded model size did not match.');
  if (!isModel(bytes)) throw new Error('Downloaded file is not a valid Shruti model.');
  if (globalThis.crypto?.subtle && (await hash(bytes)) !== sha256) throw new Error('Shruti model checksum did not match.');

  let saved = false;
  if (cache) {
    try {
      await cache.put(url, new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } }));
      saved = true;
    } catch {
      saved = false;
    }
  }
  return { bytes, source: 'network', saved };
}

async function startEngine() {
  const response = await fetch(new URL('needle/needle.wasm', self.location.href));
  if (!response.ok) throw new Error(`Speech engine failed to load (HTTP ${response.status}).`);
  return createNeedle({
    wasmBinary: await response.arrayBuffer(),
    print: () => {},
    printErr: () => {},
  });
}

function lastError() {
  return engine.UTF8ToString(engine._needle_last_error()) || 'Speech engine failed.';
}

function allocate(size) {
  const pointer = engine._malloc(size);
  if (!pointer) throw new Error('Not enough memory to run speech recognition.');
  return pointer;
}

function copyIn(bytes) {
  const pointer = allocate(Math.max(4, bytes.length));
  engine.HEAPU8.set(bytes, pointer);
  return pointer;
}

async function initialize(config) {
  if (loaded) {
    self.postMessage({ type: 'ready', source: 'memory', saved: true });
    return;
  }

  try {
    const [model, wasmEngine] = await Promise.all([modelBytes(config), startEngine()]);
    engine = wasmEngine;
    const pointer = copyIn(model.bytes);
    let status;
    try {
      status = engine._needle_load(pointer, BigInt(model.bytes.length));
    } finally {
      engine._free(pointer);
    }
    if (status < 0) throw new Error(lastError());
    if (!(engine._needle_models() & 2)) throw new Error('The downloaded file contains no speech model.');
    loaded = true;
    self.postMessage({ type: 'ready', source: model.source, saved: model.saved });
  } catch (error) {
    postError(error instanceof Error ? error.message : String(error), 'init');
  }
}

function transcribe({ id, pcm }) {
  if (!loaded) throw new Error('Shruti has not been loaded.');
  if (!(pcm instanceof Float32Array) || pcm.length < SAMPLE_RATE * 0.25) throw new Error('Audio was too short.');

  const seconds = pcm.length / SAMPLE_RATE;
  const audio = copyIn(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength));
  const outputSize = Math.max(1 << 16, Math.ceil(seconds) * 4096 + (1 << 14));
  let output;
  try {
    output = allocate(outputSize);
    const started = performance.now();
    const written = engine._needle_transcribe(audio, pcm.length, 0, 0, 0, output, outputSize);
    if (written < 0) throw new Error(lastError());
    const result = JSON.parse(engine.UTF8ToString(output));
    self.postMessage({ type: 'result', id, text: result.text, ms: performance.now() - started });
  } finally {
    if (output) engine._free(output);
    engine._free(audio);
  }
}

self.onmessage = ({ data }) => {
  if (data?.type === 'init') {
    void initialize(data.config);
    return;
  }
  if (data?.type === 'transcribe') {
    try {
      transcribe(data);
    } catch (error) {
      postError(error instanceof Error ? error.message : String(error), 'transcribe', data.id);
    }
  }
};
