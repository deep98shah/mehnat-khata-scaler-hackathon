import type { Arrangement, Employer, L10n, Lang, Method, RecordKind } from '../types';

export const LOCALE: Record<Lang, string> = { hi: 'hi-IN', gu: 'gu-IN', en: 'en-IN' };

export const money = (n: number) => `₹${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const spokenMoney = (n: number, lang: Lang) =>
  `${n.toLocaleString('en-IN', { maximumFractionDigits: 2 })} ${({ hi: 'रुपये', gu: 'રૂપિયા', en: 'rupees' } as L10n)[lang]}`;

export function dateLabel(isoDate: string, lang: Lang, today = new Date()): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((t.getTime() - dt.getTime()) / 86400000);
  if (diff === 0) return ({ hi: 'आज', gu: 'આજે', en: 'today' } as L10n)[lang];
  if (diff === 1) return ({ hi: 'कल', gu: 'ગઈકાલે', en: 'yesterday' } as L10n)[lang];
  return dt.toLocaleDateString(LOCALE[lang], {
    day: 'numeric',
    month: lang === 'en' ? 'short' : 'long',
    ...(y !== t.getFullYear() ? { year: 'numeric' } : {}),
  });
}

// Parts for the register's date column: "6" over "दिसंबर", or a word for today/yesterday.
export function dateParts(isoDate: string, lang: Lang, today = new Date()): { word?: string; day: number; month: string } {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const diff = Math.round((t.getTime() - dt.getTime()) / 86400000);
  const word = diff === 0 ? ({ hi: 'आज', gu: 'આજે', en: 'Today' } as L10n)[lang] : diff === 1 ? ({ hi: 'कल', gu: 'ગઈકાલે', en: 'Yest.' } as L10n)[lang] : undefined;
  return { word, day: d, month: dt.toLocaleDateString(LOCALE[lang], { month: lang === 'en' ? 'short' : 'long' }) };
}

export const monthTitle = (isoDate: string, lang: Lang) => {
  const [y, m] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(LOCALE[lang], { month: 'long', year: 'numeric' });
};

const AND: L10n = { hi: 'और', gu: 'અને', en: 'and' };

// "10–13 Nov" for consecutive runs, otherwise "12 Nov और 14 Nov".
export function datesLabel(dates: string[], lang: Lang, today = new Date()): string {
  const list = Array.from(new Set(dates)).sort();
  if (!list.length) return '';
  const step = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000) === 1;
  const consecutive = list.length >= 3 && list.every((d, i) => i === 0 || step(list[i - 1], d));
  if (consecutive) return `${dateLabel(list[0], lang, today)} – ${dateLabel(list[list.length - 1], lang, today)}`;
  const parts = list.map((d) => dateLabel(d, lang, today));
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} ${AND[lang]} ${parts[parts.length - 1]}`;
}

export const STATUS_LABEL: Record<'paid' | 'partial' | 'pending' | 'unlogged', L10n> = {
  paid: { hi: 'पैसे मिले', gu: 'પૈસા મળ્યા', en: 'Paid' },
  partial: { hi: 'थोड़े मिले', gu: 'થોડા મળ્યા', en: 'Partly paid' },
  pending: { hi: 'बाकी', gu: 'બાકી', en: 'Pending' },
  unlogged: { hi: 'पैसे मिले, काम दर्ज नहीं', gu: 'પૈસા મળ્યા, કામ નોંધાયું નથી', en: 'Paid, work not logged' },
};

export const NO_EMPLOYER: L10n = { hi: 'बिना मालिक', gu: 'માલિક વગર', en: 'No employer' };
export const empName = (e: Employer | null | undefined, lang: Lang) => (e ? e.names?.[lang] ?? e.name : NO_EMPLOYER[lang]);

export const ARR_LABEL: Record<Arrangement, L10n> = {
  daily: { hi: 'दिहाड़ी (रोज़)', gu: 'રોજની મજૂરી', en: 'Daily wage' },
  half_day: { hi: 'आधा दिन', gu: 'અડધો દિવસ', en: 'Half-day' },
  hourly: { hi: 'घंटे के हिसाब', gu: 'કલાક મુજબ', en: 'Hourly' },
  shift: { hi: 'शिफ्ट', gu: 'શિફ્ટ', en: 'Shift' },
  piece: { hi: 'पीस रेट', gu: 'નંગ મુજબ', en: 'Piece-rate' },
};

const UNIT: Record<Arrangement, L10n> = {
  daily: { hi: 'दिन', gu: 'દિવસ', en: 'day(s)' },
  half_day: { hi: 'आधा दिन', gu: 'અડધો દિવસ', en: 'half-day(s)' },
  hourly: { hi: 'घंटे', gu: 'કલાક', en: 'hour(s)' },
  shift: { hi: 'शिफ्ट', gu: 'શિફ્ટ', en: 'shift(s)' },
  piece: { hi: 'पीस', gu: 'નંગ', en: 'piece(s)' },
};
const PER: Record<Arrangement, L10n> = {
  daily: { hi: 'दिन', gu: 'દિવસ', en: 'day' },
  half_day: { hi: 'आधा दिन', gu: 'અડધો દિવસ', en: 'half-day' },
  hourly: { hi: 'घंटा', gu: 'કલાક', en: 'hour' },
  shift: { hi: 'शिफ्ट', gu: 'શિફ્ટ', en: 'shift' },
  piece: { hi: 'पीस', gu: 'નંગ', en: 'piece' },
};
export const qtyLabel = (a: Arrangement, q: number, lang: Lang) => `${q} ${UNIT[a][lang]}`;
export const perLabel = (a: Arrangement, lang: Lang) => `/${PER[a][lang]}`;

export const KIND_LABEL: Record<RecordKind, L10n> = {
  work: { hi: 'काम', gu: 'કામ', en: 'Work' },
  payment: { hi: 'भुगतान मिला', gu: 'ચુકવણી મળી', en: 'Payment received' },
  advance: { hi: 'एडवांस मिला', gu: 'એડવાન્સ મળ્યો', en: 'Advance received' },
  deduction: { hi: 'कटौती (बताई गई)', gu: 'કપાત (જણાવેલ)', en: 'Deduction (reported)' },
};

export const METHOD_LABEL: Record<Method, L10n> = {
  cash: { hi: 'नकद', gu: 'રોકડા', en: 'Cash' },
  upi: { hi: 'UPI/ऑनलाइन', gu: 'UPI/ઓનલાઇન', en: 'UPI/Online' },
  bank: { hi: 'बैंक', gu: 'બેંક', en: 'Bank' },
};
