// Groq (free tier): an OpenAI-compatible chat API serving open models.
// Free-tier limits are per organisation and change over time; when they are hit the app uses its offline parser.
import { RESULT_SCHEMA, cleanResult, systemPrompt, userPrompt } from './schema.js';

const URL = 'https://api.groq.com/openai/v1/chat/completions';

export function groqProvider({ apiKey, model = 'openai/gpt-oss-120b', timeoutMs = 4000, fetchImpl = fetch } = {}) {
  const provider = {
    name: `groq:${model}`,
    /** Token use of the last call, for measuring. */
    lastUsage: null,
    async understand(input) {
      const body = {
        model,
        temperature: 0,
        max_completion_tokens: 1200,
        messages: [
          { role: 'system', content: systemPrompt() },
          { role: 'user', content: userPrompt(input) },
        ],
        response_format: { type: 'json_schema', json_schema: { name: 'wage_record', strict: true, schema: RESULT_SCHEMA } },
        // GPT-OSS models think before answering; a short think keeps the reply fast.
        ...(model.startsWith('openai/gpt-oss') ? { reasoning_effort: 'low' } : {}),
      };
      const res = await fetchImpl(URL, {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (!res.ok) {
        const detail = await res.text().catch(() => '');
        const err = new Error(`groq ${res.status}: ${detail.slice(0, 300)}`);
        err.status = res.status;
        // "Please try again in 6.5s" / "in 1m2.3s"
        const m = detail.match(/try again in (?:(\d+)m)?([\d.]+)(ms|s)/);
        if (m) err.retryAfterMs = (Number(m[1] ?? 0) * 60 + Number(m[2]) / (m[3] === 'ms' ? 1000 : 1)) * 1000;
        throw err;
      }
      const data = await res.json();
      provider.lastUsage = data?.usage ?? null;
      const text = data?.choices?.[0]?.message?.content ?? '';
      let parsed;
      try {
        parsed = JSON.parse(text);
      } catch {
        throw new Error('groq: reply was not JSON');
      }
      const result = cleanResult(parsed);
      if (!result) throw new Error('groq: reply did not match the schema');
      return result;
    },
  };
  return provider;
}
