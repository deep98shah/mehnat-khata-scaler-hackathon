// Online sentence understanding. One provider at a time, chosen by environment variables;
// another service (e.g. Gemini) can be added here without changing the app.
// No key set: the endpoint answers 503 and the app uses its offline parser.
import { groqProvider } from './groq.js';

export function getUnderstandProvider(env = process.env) {
  if (env.GROQ_API_KEY) return groqProvider({ apiKey: env.GROQ_API_KEY, model: env.GROQ_MODEL || undefined });
  return null;
}

// Per-worker limit so one account cannot use up the shared free quota.
export function rateLimiter({ perMinute = 20, now = () => Date.now() } = {}) {
  const hits = new Map();
  return (key) => {
    const t = now();
    const list = (hits.get(key) ?? []).filter((x) => t - x < 60_000);
    if (list.length >= perMinute) {
      hits.set(key, list);
      return false;
    }
    list.push(t);
    hits.set(key, list);
    return true;
  };
}
