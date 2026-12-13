import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.js';
import { getOtpProvider } from './otp/index.js';
import { getUnderstandProvider } from './understand/index.js';
import { jsonStorage } from './storage/json.js';
import { pgStorage } from './storage/pg.js';

const here = path.dirname(fileURLToPath(import.meta.url));
// Local secrets (GROQ_API_KEY …) from the repo's .env, if there is one. Render and Docker pass them as real env vars.
try {
  process.loadEnvFile(path.join(here, '..', '.env'));
} catch {
  /* no .env: fine */
}
const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = process.env.DATA_DIR || path.join(here, '..', 'data');
const STATIC_DIR = process.env.STATIC_DIR || path.join(here, '..', 'frontend', 'dist');
const DEMO_PHONE = process.env.DEMO_PHONE || '9000000001';

const storage = process.env.DATABASE_URL ? pgStorage(process.env.DATABASE_URL) : jsonStorage(DATA_DIR);
const provider = getOtpProvider();
// Without OTP_PEPPER a random one is used; codes then stop working after a restart, which is harmless.
const pepper = process.env.OTP_PEPPER || crypto.randomBytes(16).toString('hex');

const understand = getUnderstandProvider();

await storage.init();
createApp({ storage, provider, pepper, demoPhone: DEMO_PHONE, staticDir: STATIC_DIR, understand })
  .listen(PORT, '0.0.0.0', () => {
    console.log(`Mehnat Khata on http://0.0.0.0:${PORT} · storage: ${storage.kind} (${storage.location}) · OTP: ${provider.name}${provider.isDemo ? ' (demo, no SMS)' : ''} · AI: ${understand ? understand.name : 'off (offline parser only)'}`);
  });
