// Compares the offline parser with the online AI on the same opening sentences.
// Runs only with a Groq key: `GROQ_API_KEY=… npx vitest run eval/ai.eval.test.ts`, or a GROQ_API_KEY line in the repo's .env.
// Calls the real Groq API (free tier): about 30 requests per run.
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { buildSeed } from '../src/data/seed';
import { handleTurn, type TurnResult } from '../src/engine/dialog';
import { aiTurn, type AiResult } from '../src/engine/ai';
import { iso, addDays } from '../src/engine/parser';
import type { Lang } from '../src/types';

try {
  process.loadEnvFile(path.resolve(__dirname, '../../.env'));
} catch {
  /* no .env */
}
const KEY = process.env.GROQ_API_KEY;

const TODAY = new Date(2026, 10, 20); // Friday
const seed = buildSeed(TODAY);
const employers = seed.employers.filter((e) => e.workerId === 'w-raju');
const records = seed.records.filter((r) => r.workerId === 'w-raju');
const day = (ago: number) => iso(addDays(TODAY, -ago));
const nov = (d: number) => `2026-11-${String(d).padStart(2, '0')}`;

interface Want {
  type?: TurnResult['type'];
  mode?: 'work' | 'payment';
  emp?: string; // employer id, or the new name
  dates?: string[];
  rate?: number;
  paid?: 'received' | 'pending';
  amount?: number;
  forDates?: string[];
  payDate?: string;
  asks?: string; // the field asked next
  notAsks?: string;
  unsupported?: boolean;
  says?: string; // text the answer must contain
}
const CASES: [string, Lang, Want][] = [
  ['आज रमेश के यहाँ 800 रुपये रोज़ पर काम किया, पैसे बाकी हैं', 'hi', { mode: 'work', emp: 'e-ramesh', dates: [day(0)], rate: 800, paid: 'pending' }],
  ['कल शर्मा जी के यहाँ काम किया, सात सौ रुपये दिहाड़ी, पैसे मिल गए', 'hi', { mode: 'work', emp: 'e-sharma', dates: [day(1)], rate: 700, paid: 'received' }],
  ['11 नवंबर को गुप्ता बिल्डर्स में काम किया, 750 रोज', 'hi', { mode: 'work', emp: 'e-gupta', dates: [nov(11)], rate: 750 }],
  ['सोमवार और मंगलवार को सुरेश के यहाँ छह सौ रुपये रोज पर काम किया', 'hi', { mode: 'work', emp: 'सुरेश', dates: [nov(16), nov(17)], rate: 600 }],
  ['10 से 13 तारीख तक रमेश के यहाँ काम किया', 'hi', { mode: 'work', emp: 'e-ramesh', dates: [nov(10), nov(11), nov(12), nov(13)] }],
  ['28 अक्टूबर से 2 नवंबर तक शर्मा जी के यहाँ काम किया', 'hi', { mode: 'work', emp: 'e-sharma', dates: ['2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', nov(1), nov(2)] }],
  ['कल रमेस के यहाँ काम किया रोज के आठ सौ', 'hi', { mode: 'work', emp: 'e-ramesh', dates: [day(1)], rate: 800 }],
  ['मैंने आज शर्मा जी के घर पर पुताई का काम किया 900 रुपये में', 'hi', { mode: 'work', emp: 'e-sharma', dates: [day(0)], rate: 900 }],
  ['साढ़े आठ सौ रुपये रोज पर कल रमेश के यहाँ काम किया', 'hi', { mode: 'work', emp: 'e-ramesh', dates: [day(1)], rate: 850 }],
  ['हां जी तो आज रमेश जी के यहां पर काम किया था ना आठ सौ रुपया रोज वाला', 'hi', { mode: 'work', emp: 'e-ramesh', dates: [day(0)], rate: 800 }],
  // 18 Nov is already logged for Gupta in the demo data: the right answer is "already recorded".
  ['परसों गुप्ता बिल्डर्स पर ड्यूटी की, पैसे अभी नहीं मिले, रोज के 750', 'hi', { type: 'answer' }],
  ['15 तारीख को गुप्ता बिल्डर्स पर ड्यूटी की, पैसे अभी नहीं मिले, रोज के 750', 'hi', { mode: 'work', emp: 'e-gupta', dates: [nov(15)], rate: 750, paid: 'pending' }],
  ['पिछले हफ्ते शर्मा जी के यहाँ काम किया', 'hi', { mode: 'work', emp: 'e-sharma', asks: 'dates' }],
  ['रमेश ने आज 1600 रुपये दिए 8 और 9 तारीख के काम के', 'hi', { mode: 'payment', emp: 'e-ramesh', amount: 1600, payDate: day(0), forDates: [nov(8), nov(9)] }],
  ['शर्मा जी से पंद्रह सौ रुपये मिले', 'hi', { mode: 'payment', emp: 'e-sharma', amount: 1500 }],
  ['गुप्ता ने पंद्रह सौ रुपये दिए दस और ग्यारह तारीखें', 'hi', { mode: 'payment', emp: 'e-gupta', amount: 1500, forDates: [nov(10), nov(11)] }],
  ['रमेश भाई ने पिछले शुक्रवार के पैसे दे दिए 800 रुपये', 'hi', { mode: 'payment', emp: 'e-ramesh', amount: 800, forDates: [nov(13)] }],
  ['रमेश ने सब बाकी पैसे दे दिए आज 2400 रुपये', 'hi', { mode: 'payment', emp: 'e-ramesh', amount: 2400, notAsks: 'forDates' }],
  ['मुझे आज रमेश ने 500 रुपये एडवांस दिए', 'hi', { unsupported: true }],
  ['घंटे के हिसाब से काम किया सौ रुपये घंटा', 'hi', { unsupported: true }],
  ['रमेश से कितने पैसे बाकी हैं', 'hi', { type: 'answer' }],
  ['इस महीने कितनी कमाई हुई', 'hi', { type: 'answer' }],
  ['आखिरी एमेंट अब मिला', 'hi', { type: 'answer' }],
  ['मेरा हिसाब बताओ', 'hi', { type: 'answer' }],
  ['कल कितने पैसे मिले', 'hi', { type: 'answer', says: '₹750' }],
  ['12 नवंबर को कितना कमाया', 'hi', { type: 'answer', says: '₹700' }],
  ['अक्टूबर में कितनी कमाई हुई', 'hi', { type: 'answer', says: '₹800' }],
  ['पिछले हफ्ते कितना कमाया', 'hi', { type: 'answer', says: '₹2,950' }],
  ['10 से 15 तारीख तक कितना कमाया', 'hi', { type: 'answer', says: '₹2,150' }],
  ['इस साल मेरी कुल कमाई कितनी हुई', 'hi', { type: 'answer', says: '₹7,700' }],
  ['इस महीने रमेश से कितना कमाया', 'hi', { type: 'answer', says: '₹4,000' }],
  ['सोमवार को कितना काम किया', 'hi', { type: 'answer', says: '16 नवंबर' }],
  ['भाई इस महीने का पूरा हिसाब बता दो कितना कमाया', 'hi', { type: 'answer', says: '₹6,900' }],
  ['આજે રમેશના ત્યાં 800 રૂપિયા રોજ પર કામ કર્યું', 'gu', { mode: 'work', emp: 'e-ramesh', dates: [day(0)], rate: 800 }],
  ['શર્માજીએ આજે 1500 રૂપિયા આપ્યા', 'gu', { mode: 'payment', emp: 'e-sharma', amount: 1500, payDate: day(0) }],
  ['worked at Ramesh yesterday for 800 per day, not paid yet', 'en', { mode: 'work', emp: 'e-ramesh', dates: [day(1)], rate: 800, paid: 'pending' }],
  ['Sharma paid me 1500 today for the 8th and 9th', 'en', { mode: 'payment', emp: 'e-sharma', amount: 1500, forDates: [nov(8), nov(9)] }],
  ['aaj ramesh ke yahan kaam kiya 800 rupaye roj', 'hi', { mode: 'work', emp: 'e-ramesh', dates: [day(0)], rate: 800 }],
];

// What is wrong with this first-turn result, or [] when it matches.
function problems(r: TurnResult, w: Want): string[] {
  const out: string[] = [];
  const d = r.session.draft;
  const eq = (name: string, got: unknown, want: unknown) => {
    if (want !== undefined && JSON.stringify(got) !== JSON.stringify(want)) out.push(`${name}=${JSON.stringify(got)}`);
  };
  if (w.unsupported) {
    if (!/दिहाड़ी|દહાડી|daily/i.test(r.text)) out.push(`not unsupported: ${r.text.slice(0, 40)}`);
    return out;
  }
  if (w.type) eq('type', r.type, w.type);
  if (w.says && !r.text.includes(w.says)) out.push(`says: ${r.text.slice(0, 60)}`);
  if (!w.mode) return out;
  if (!d) return [`no draft (${r.type}: ${r.text.slice(0, 40)})`];
  eq('mode', d.mode, w.mode);
  const part = d.mode === 'work' ? d.work : d.pay;
  const emp = part.employer;
  if (w.emp && (emp?.id ?? emp?.name) !== w.emp) out.push(`emp=${emp?.id ?? emp?.name}`);
  if (d.mode === 'work') {
    eq('dates', d.work.dates ? [...d.work.dates].sort() : undefined, w.dates);
    eq('rate', d.work.rate, w.rate);
    eq('paid', d.work.paid, w.paid);
  } else {
    eq('amount', d.pay.amount, w.amount);
    eq('payDate', d.pay.payDate, w.payDate);
    eq('forDates', d.pay.forDates ? [...d.pay.forDates].sort() : undefined, w.forDates);
  }
  if (w.asks) eq('asks', r.session.awaiting?.field, w.asks);
  if (w.notAsks && r.session.awaiting?.field === w.notAsks) out.push(`asks ${w.notAsks}`);
  return out;
}

describe.skipIf(!KEY)('offline parser vs online AI (live Groq)', () => {
  it('scores both on the same sentences', async () => {
    const mod = await import(/* @vite-ignore */ path.resolve(__dirname, '../../server/understand/groq.js'));
    const provider = mod.groqProvider({ apiKey: KEY, model: process.env.GROQ_MODEL || undefined, timeoutMs: 15000 });
    const names = Array.from(new Set(employers.flatMap((e) => [e.name, ...Object.values(e.names ?? {})])));
    const rows: string[] = [];
    let off = 0;
    let on = 0;
    let fellBack = 0;
    const times: number[] = [];
    const tokens: number[] = [];
    const own: number[] = []; // successful calls only, without rate-limit waits
    // EVAL_ONLY=questions runs only the period questions.
    const only = process.env.EVAL_ONLY === 'questions' ? CASES.filter(([, , w]) => w.says) : CASES;
    for (const [s, lang, want] of only) {
      const ctx = { lang, workerId: 'w-raju', employers, records, channel: 'app' as const, today: TODAY };
      const offline = handleTurn({}, s, ctx);
      const p1 = problems(offline, want);
      let ai: AiResult | null = null;
      const t0 = Date.now();
      // The free tier allows about 8,000 tokens a minute: wait when Groq says so (the app itself falls back instead).
      for (let attempt = 0; attempt < 4 && !ai; attempt++) {
        const a0 = Date.now();
        try {
          ai = await provider.understand({ text: s, today: iso(TODAY), employers: names });
          own.push(Date.now() - a0);
        } catch (e) {
          const err = e as Error & { status?: number; retryAfterMs?: number };
          if (err.status === 429 && attempt < 3) {
            await new Promise((r) => setTimeout(r, (err.retryAfterMs ?? 10_000) + 500));
            continue;
          }
          rows.push(`   AI error: ${err.message.slice(0, 160)}`);
          break;
        }
      }
      times.push(Date.now() - t0);
      if (provider.lastUsage) tokens.push(provider.lastUsage.total_tokens);
      const viaAi = ai ? aiTurn({}, ai, ctx, s) : undefined;
      if (!viaAi) fellBack++;
      const p2 = problems(viaAi ?? offline, want);
      if (!p1.length) off++;
      if (!p2.length) on++;
      rows.push(`${p1.length ? '✗' : '✓'} ${p2.length ? '✗' : '✓'}${viaAi ? '' : '*'} ${s}`);
      if (p1.length) rows.push(`     offline: ${p1.join(', ')}`);
      if (p2.length) rows.push(`     AI:      ${p2.join(', ')}   ← ${JSON.stringify(ai)}`);
    }
    times.sort((a, b) => a - b);
    own.sort((a, b) => a - b);
    console.log([
      `model: ${provider.name}`,
      'offline AI  sentence   (* = AI result not used; offline answer counted)',
      ...rows,
      `offline parser: ${off}/${only.length}   AI first, offline fallback: ${on}/${only.length}   fell back: ${fellBack}`,
      `AI time incl. waits for the rate limit: median ${times[Math.floor(times.length / 2)]} ms, slowest ${times[times.length - 1]} ms`,
      `AI time per successful call: median ${own[Math.floor(own.length / 2)]} ms, slowest ${own[own.length - 1]} ms, over 3.5 s: ${own.filter((x) => x > 3500).length}`,
      `tokens per sentence: ${tokens.length ? Math.round(tokens.reduce((a, b) => a + b, 0) / tokens.length) : '?'} average, ${Math.max(...tokens)} max`,
    ].join('\n'));
    expect(on).toBeGreaterThan(0);
  }, 900_000);
});
