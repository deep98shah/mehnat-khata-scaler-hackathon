// What the AI model must return for one sentence. Every field is required; "nothing said" is null, [] or false.
// The app turns these fields into a sentence for its own parser, so the same checks and read-back apply.
export const RESULT_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['intent', 'employer', 'work_dates', 'all_pending', 'daily_wage', 'paid_status', 'amount', 'payment_date', 'question', 'period', 'month'],
  properties: {
    intent: { type: 'string', enum: ['work', 'payment', 'question', 'unsupported', 'other'] },
    employer: { type: ['string', 'null'] },
    work_dates: { type: 'array', items: { type: 'string' } },
    all_pending: { type: 'boolean' },
    daily_wage: { type: ['integer', 'null'] },
    paid_status: { type: 'string', enum: ['paid', 'pending', 'partial', 'unknown'] },
    amount: { type: ['integer', 'null'] },
    payment_date: { type: ['string', 'null'] },
    question: { type: ['string', 'null'], enum: ['balance', 'earnings', 'received', 'days', 'last_payment', 'summary', null] },
    period: { type: ['string', 'null'], enum: ['all', 'today', 'week', 'last_week', 'month', 'last_month', 'year', 'last_year', null] },
    month: { type: ['string', 'null'] },
  },
};

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const oneOf = (v, list, dflt) => (list.includes(v) ? v : dflt);
const int = (v) => (Number.isInteger(v) && v > 0 && v <= 1_000_000 ? v : null);
const isoOrNull = (v) => (typeof v === 'string' && ISO.test(v) ? v : null);

// Never trust the model's output shape: keep only valid values.
export function cleanResult(r) {
  if (!r || typeof r !== 'object') return null;
  const intent = oneOf(r.intent, ['work', 'payment', 'question', 'unsupported', 'other'], null);
  if (!intent) return null;
  const employer = typeof r.employer === 'string' && r.employer.trim() && r.employer.length <= 40 ? r.employer.trim() : null;
  return {
    intent,
    employer,
    work_dates: Array.isArray(r.work_dates) ? [...new Set(r.work_dates.filter((d) => isoOrNull(d)))].slice(0, 31) : [],
    all_pending: r.all_pending === true,
    daily_wage: int(r.daily_wage),
    paid_status: oneOf(r.paid_status, ['paid', 'pending', 'partial', 'unknown'], 'unknown'),
    amount: int(r.amount),
    payment_date: isoOrNull(r.payment_date),
    question: oneOf(r.question, ['balance', 'earnings', 'received', 'days', 'last_payment', 'summary'], null),
    period: oneOf(r.period, ['all', 'today', 'week', 'last_week', 'month', 'last_month', 'year', 'last_year'], null),
    month: typeof r.month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(r.month) ? r.month : null,
  };
}

const WEEKDAY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function systemPrompt() {
  return `You read one sentence spoken by a daily-wage worker in India into a wage-record app, and return its meaning as JSON.
The sentence is in Hindi, Gujarati, English or a mix, and comes from speech recognition, so words may be misheard or misspelt.
Choose the most likely meaning, but never invent a fact that was not said.

The app records only two things:
- work: days worked for an employer at a daily wage (रोज़ / दिहाड़ी / per day), and whether that work was paid.
- payment: money received from an employer, and which work days it was for.
It can also answer questions about the worker's own record.

Fields:
- intent: "work", "payment", "question", "unsupported" (hourly, shift, piece-rate or half-day work, advance, loan or deduction), or "other" (anything else, or nothing clear). Money called an advance (एडवांस, अग्रिम, उधार, पेशगी, ઉપાડ, advance) or a deduction (कटौती, काटे) is "unsupported", not "payment".
- employer: the employer's name as said, without words like के यहाँ, ने, से, के घर, ના ત્યાં, પાસેથી, at, from. Keep titles that are part of the name (जी, भाई, सेठ, madam). If it is one of the worker's known employers, return that known name exactly as listed; a misheard or misspelt form of a known name (रमेस for रमेश) is that employer. A name that is not known is returned as heard. null only if no employer was named.
- work_dates: ISO dates (YYYY-MM-DD). For work: the days worked. For payment: the work days the money is for. [] if none said.
- all_pending: true only for a payment said to be for all unpaid / pending days (सब बाकी दिनों के, all pending days).
- daily_wage: the wage for one day in rupees, only if said. null otherwise.
- paid_status (work only): "paid" if the worker says they got the money, "pending" if not paid / बाकी, "partial" if only part was paid, else "unknown". For payment, question and other: "unknown".
- amount: for payment, the money received; for work with partial or full pay, the money received if said. Whole rupees. null otherwise.
- payment_date: the day the money was received, only if said. null otherwise.
- question: for a question, one of "balance" (money still due), "earnings" (total earned), "received" (total money received), "days" (number of days worked), "last_payment" (when money was last received), "summary" (general account). null otherwise.
- period: for a question, the time it asks about: "today", "week" (this week), "last_week", "month" (this month), "last_month", "year" (this year), "last_year", or "all" (no time named). null otherwise.
- For a question about particular days ("कल", "12 तारीख को", "सोमवार को", "10 से 15 तारीख तक"), put those days in work_dates (every day of a range) and set period to null.
- month: for a question about one named month ("अक्टूबर में", "नवंबर 2025 में"), that month as YYYY-MM (the latest such month not after today if no year is said), and period null. null otherwise.

Dates:
- Resolve every spoken date to an exact ISO date using today's date given below, and put it in work_dates (or payment_date). "आज काम किया" means work_dates = [today].
- आज / today / આજે = today. कल / ગઈકાલે / yesterday = yesterday (कल always means yesterday in this app). परसों / પરમદિવસે = two days ago. "N दिन पहले" = N days ago.
- A day number alone ("12 तारीख") is the latest such day not after today: this month, or last month if that day is still to come.
- A day and month without a year is the latest such date not after today (this year, or last year if it is still to come).
- A weekday (सोमवार, पिछले सोमवार, last Monday, ગયા સોમવારે) is the latest such weekday before today: look it up in the list of the last 14 days.
- A range ("10 से 13 तारीख", "28 नवंबर से 2 दिसंबर") lists every day in it. Do not resolve vague periods like "पिछले हफ्ते" into dates: leave work_dates empty.

Numbers: convert number words to digits (अठारह सौ = 1800, साढ़े आठ सौ = 850, ડોઢ હજાર = 1500, "1,600" = 1600). Amounts are whole rupees.`;
}

const iso = (dt) => `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;

export function userPrompt({ text, today, employers }) {
  const [y, m, d] = today.split('-').map(Number);
  const weekday = WEEKDAY[new Date(y, m - 1, d).getDay()];
  // Models are unreliable at calendar arithmetic: give them the last two weeks to look up weekdays in.
  const calendar = Array.from({ length: 14 }, (_, k) => {
    const dt = new Date(y, m - 1, d - k);
    return `${iso(dt)} ${WEEKDAY[dt.getDay()]}${k === 0 ? ' (today)' : k === 1 ? ' (yesterday)' : ''}`;
  }).join('\n');
  const known = employers.length ? employers.map((e) => `- ${e}`).join('\n') : '(none yet)';
  return `Today is ${today} (${weekday}).
Last 14 days:
${calendar}

The worker's known employers:
${known}

Sentence: ${text}`;
}
