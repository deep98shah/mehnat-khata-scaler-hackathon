import { describe, expect, it } from 'vitest';
import { buildSeed } from '../data/seed';
import { summarize } from '../data/ledger';
import { handleTurn, PENDING_VALUE, RECEIVED_VALUE, type Session, type TurnContext, type TurnResult } from './dialog';
import { iso, addDays, parseUtterance } from './parser';
import { dateLabel } from './format';
import type { Employer, KhataRecord, Lang } from '../types';

const TODAY = new Date(2026, 10, 20);
const seed = buildSeed(TODAY);
const raju = seed.records.filter((r) => r.workerId === 'w-raju');
const day = (ago: number) => iso(addDays(TODAY, -ago));

function ctx(lang: Lang, records: KhataRecord[], channel: 'app' | 'ivr' = 'app'): TurnContext {
  return { lang, workerId: 'w-raju', employers: seed.employers.filter((e) => e.workerId === 'w-raju'), records, channel, today: TODAY };
}

function talk(lines: string[], lang: Lang = 'hi', channel: 'app' | 'ivr' = 'app') {
  let s: Session = {};
  let records = [...raju];
  const out: TurnResult[] = [];
  for (const l of lines) {
    const r = handleTurn(s, l, ctx(lang, records, channel));
    s = r.session;
    if (r.save) records = [...records, ...r.save.records];
    out.push(r);
  }
  return { out, records };
}

describe('ledger', () => {
  it('demo totals: earned, received, pending, extra', () => {
    const s = summarize(raju, 'all', TODAY);
    expect(s.earned).toBe(7700);
    expect(s.received).toBe(5850);
    expect(s.pending).toBe(2650);
    expect(s.extra).toBe(100);
    expect(s.unlinked).toBe(700);
    expect(s.partialDays).toBe(1);
    expect(s.unloggedDates).toEqual([day(5)]);
  });
});

describe('work flow', () => {
  it('work, pending', () => {
    const { out } = talk(['आज रमेश के यहाँ काम किया', '800', 'बाकी', 'हाँ']);
    expect(out[0].field).toBe('rate');
    expect(out[1].field).toBe('paid');
    expect(out[2].type).toBe('confirm');
    expect(out[3].type).toBe('saved');
    expect(out[3].save?.records).toHaveLength(1);
    expect(out[3].save?.records[0]).toMatchObject({ kind: 'work', amount: 800, date: day(0), employerId: 'e-ramesh' });
  });

  it('work, received partly: 800 earned, 500 received, 300 pending', () => {
    const { out } = talk(['आज रमेश के यहाँ काम किया', '800', 'पैसे मिल गए', '500', 'हाँ']);
    expect(out[3].type).toBe('confirm');
    const lines = Object.fromEntries(out[3].summary![0].lines);
    expect(lines['मिले']).toBe('₹500');
    expect(lines['बाकी']).toBe('₹300');
    const pay = out[4].save!.records.find((r) => r.kind === 'payment')!;
    expect(pay.amount).toBe(500);
    expect(pay.forDates).toEqual([day(0)]);
  });

  it('two days expands to yesterday + today, chips for paid', () => {
    const { out } = talk(['आज रमेश के यहाँ दो दिन काम किया। रोज के 800 रुपये तय हुए थे।', PENDING_VALUE, 'हाँ']);
    expect(out[0].field).toBe('paid');
    expect(out[0].choices?.map((c) => c.value)).toEqual([RECEIVED_VALUE, PENDING_VALUE]);
    expect(out[1].summary![0].amount).toBe(1600);
    expect(out[2].save!.records.map((r) => r.date)).toEqual([day(1), day(0)]);
  });

  it('work + money in one sentence asks only the rate', () => {
    const { out } = talk(['आज रमेश के यहाँ काम भी किया और 800 रुपये भी मिले।', '800', 'हां']);
    expect(out[0].field).toBe('rate');
    expect(out[1].type).toBe('confirm');
    expect(out[2].save?.records.map((r) => r.kind)).toEqual(['work', 'payment']);
  });

  it('asks employer and date when missing; no date chips', () => {
    const { out } = talk(['काम किया', 'रमेश', '12 तारीख', '800', 'बाकी']);
    expect(out[0].field).toBe('employer');
    expect(out[1].field).toBe('dates');
    expect(out[1].choices).toEqual([]);
    expect(out[4].type).toBe('confirm');
  });

  it('gujarati and english work', () => {
    const g = talk(['આજે રમેશ ને ત્યાં બે દિવસ કામ કર્યું, રોજના 800 રૂપિયા નક્કી થયા', 'બાકી'], 'gu').out;
    expect(g[1].summary![0].amount).toBe(1600);
    const e = talk(['Worked at Gupta today, 750 per day', 'pending'], 'en').out;
    expect(e[1].summary![0].amount).toBe(750);
  });
});

describe('payment flow', () => {
  it('payment later is linked to spoken dates', () => {
    const { out, records } = talk(['रमेश ने 1600 रुपये दिए', 'हाँ', '8 और 9 तारीख', 'हाँ']);
    expect(out[0].field).toBe('payDate');
    expect(out[0].yesNo).toBe(true);
    expect(out[1].field).toBe('forDates');
    expect(out[2].type).toBe('confirm');
    expect(out[3].save!.records[0].forDates).toEqual([day(12), day(11)]);
    expect(summarize(records.filter((r) => r.employerId === 'e-ramesh'), 'all', TODAY).pending).toBe(300);
  });

  it('range of dates fills earliest first', () => {
    const { out } = talk([`रमेश ने आज 1600 रुपये दिए, ${TODAY.getDate() - 12} से ${TODAY.getDate() - 11} तारीख के`, 'हाँ']);
    expect(out[0].type).toBe('confirm');
    expect(out[1].save!.records[0].forDates).toEqual([day(12), day(11)]);
  });

  it('payment for an unlogged day asks that day\'s wage and saves both with one confirmation', () => {
    const d = TODAY.getDate() - 4;
    const { out, records } = talk([`शर्मा जी ने आज 700 दिए, ${d} तारीख के`, '700', 'हाँ']);
    expect(out[0].field).toBe('unloggedRate');
    expect(out[0].text).toContain('दर्ज नहीं');
    expect(out[1].type).toBe('confirm');
    expect(out[1].summary!.map((c) => c.kind)).toEqual(['payment', 'work']);
    expect(out[2].save!.records.map((r) => r.kind)).toEqual(['work', 'payment']);
    const pay = out[2].save!.records[1];
    expect(pay.allocations).toEqual([expect.objectContaining({ workdayId: out[2].save!.records[0].id, amount: 700 })]);
    // Sharma before: 2 days paid, ₹100 extra, ₹700 unlinked (demo). The new day is paid in full; unlinked is unchanged.
    expect(summarize(records.filter((r) => r.employerId === 'e-sharma'), 'all', TODAY)).toMatchObject({ earned: 2100, pending: 0, unlinked: 700 });
  });

  it('"पता नहीं" for the wage keeps the payment unlinked; later work stays pending (no matching)', () => {
    const d = TODAY.getDate() - 4;
    const { out, records } = talk([`शर्मा जी ने आज 700 दिए, ${d} तारीख के`, 'पता नहीं', 'हाँ',
      `${d} तारीख को शर्मा जी के यहाँ काम किया`, '700', 'बाकी', 'हाँ']);
    expect(out[1].type).toBe('confirm');
    expect(out[2].save!.records).toHaveLength(1);
    expect(out[2].save!.records[0].unlinked).toBe(700);
    expect(out[6].type).toBe('saved');
    const s = summarize(records.filter((r) => r.employerId === 'e-sharma' && (r.date === day(4) || r.forDates?.includes(day(4)))), 'all', TODAY);
    expect(s).toMatchObject({ earned: 700, pending: 700, unlinked: 700 });
  });

  it('every payment needs dates: skip re-asks once, then offers cancel', () => {
    const { out } = talk(['आज मुझे 1,000 रुपये मिले।', 'गुप्ता', 'पता नहीं', 'पता नहीं', 'हाँ']);
    expect(out[0].field).toBe('employer');
    expect(out[1].field).toBe('forDates');
    expect(out[2].field).toBe('forDates');
    expect(out[2].text).toContain('सब बाकी दिनों');
    expect(out[3].yesNo).toBe(true);
    expect(out[4].type).toBe('cancel');
  });

  it('"सब बाकी दिनों के" links all pending days', () => {
    const { out } = talk(['रमेश ने आज 1900 रुपये दिए', 'सब बाकी दिनों के', 'हाँ']);
    expect(out[2].save!.records[0].forDates).toEqual([day(12), day(11), day(3)].sort());
    expect(out[2].text).toContain('कुछ बाकी नहीं');
  });

  it('repeated payment sentence is not saved twice', () => {
    const line = `रमेश ने आज 1600 रुपये दिए, ${TODAY.getDate() - 12} और ${TODAY.getDate() - 11} तारीख के`;
    const { out } = talk([line, 'हाँ', line, 'हाँ']);
    expect(out[1].type).toBe('saved');
    expect(out[3].type).toBe('answer');
    expect(out[3].save).toBeUndefined();
  });
});

describe('duplicates and corrections', () => {
  it('same employer + date workday is not saved twice', () => {
    const r = talk([`${TODAY.getDate() - 3} तारीख को रमेश के यहाँ काम किया`]).out[0];
    expect(r.type).toBe('answer');
    expect(r.text).toContain('पहले से दर्ज');
    expect(r.save).toBeUndefined();
  });

  it('two days where one is already logged keeps only the new day', () => {
    const { out } = talk([`${TODAY.getDate() - 4} और ${TODAY.getDate() - 3} तारीख को रमेश के यहाँ काम किया`, '800', 'बाकी', 'हाँ']);
    expect(out[0].text).toContain('पहले से दर्ज');
    expect(out[3].save!.records.map((r) => r.date)).toEqual([day(4)]);
  });

  it('work + money for an already-logged day becomes a payment for that day', () => {
    const { out } = talk([`${TODAY.getDate() - 3} तारीख को रमेश के यहाँ काम किया और 300 रुपये मिले`, 'हाँ']);
    expect(out[0].type).toBe('confirm');
    expect(out[0].text).toContain('पहले से दर्ज');
    const pay = out[1].save!.records;
    expect(pay.map((r) => r.kind)).toEqual(['payment']);
    expect(pay[0]).toMatchObject({ amount: 300, forDates: [day(3)], extra: 0, unlinked: 0 });
  });

  it('"हाँ, लेकिन 900" at confirmation is a correction, not a save', () => {
    const { out } = talk(['आज रमेश के यहाँ काम किया', '800', 'बाकी', 'ठीक है लेकिन 900', 'हाँ']);
    expect(out[3].type).toBe('confirm');
    expect(out[3].save).toBeUndefined();
    expect(out[4].save!.records[0].amount).toBe(900);
  });

  it('plain "हाँ" after "क्या बदलना है?" re-reads the summary instead of saving', () => {
    const { out } = talk(['आज रमेश के यहाँ काम किया', '800', 'बाकी', 'नहीं', 'हाँ', 'हाँ']);
    expect(out[4].type).toBe('confirm');
    expect(out[5].type).toBe('saved');
  });

  it('"800 नहीं 900" takes the corrected amount; spoken fractions are exact', () => {
    expect(talk(['आज रमेश के यहाँ काम किया', '800 नहीं 900', 'बाकी']).out[2].summary![0].amount).toBe(900);
    expect(talk(['आज रमेश के यहाँ काम किया', 'साढ़े आठ सौ', 'बाकी']).out[2].summary![0].amount).toBe(850);
    expect(talk(['आज रमेश के यहाँ काम किया', 'साढ़े आठ']).out[1].field).toBe('rate');
  });

  it('a similar name is a different employer', () => {
    const r = talk(['आज रमेशलाल के यहाँ काम किया', '800', 'बाकी']).out[2];
    expect(Object.fromEntries(r.summary![0].lines)['मालिक/ठेकेदार']).toContain('नया मालिक');
  });
});

describe('speech recognition mistakes (from the Shruti/Vosk benchmark)', () => {
  it('a wage that is too small is read back with both options; never guessed', () => {
    const { out } = talk(['आज रमेश के यहाँ काम किया', 'अट्ठारह', 'हाँ', '1800', 'बाकी']);
    expect(out[1].field).toBe('rate');
    expect(out[1].choices?.map((c) => c.label)).toEqual(['₹18', '₹1,800']);
    expect(out[2].text).toContain('₹18 या ₹1,800');
    expect(out[3].field).toBe('paid');
    expect(out[4].summary![0].amount).toBe(1800);
  });

  it('an unusual amount is kept when the worker confirms it', () => {
    const { out } = talk(['आज रमेश के यहाँ काम किया', 'साठ', 'हाँ', 'बाकी']);
    expect(out[1].yesNo).toBe(true);
    expect(out[3].summary![0].amount).toBe(60);
  });

  it('"चौदह रुपए" in a payment sentence is checked before it is used', () => {
    const r = talk(['शर्मा जी ने आज चौदह रुपए दिए']).out[0];
    expect(r.choices?.map((c) => c.value)).toEqual(['14', '1400']);
  });

  it('misheard amount answers are repaired only where an amount was asked', () => {
    expect(talk(['आज रमेश के यहाँ काम किया', 'no sir', 'बाकी']).out[2].summary![0].amount).toBe(900);
    expect(talk(['आज रमेश के यहाँ काम किया', 'russia के आज सौ रुपये तय हुए थे', 'बाकी']).out[2].summary![0].amount).toBe(800);
    const confirm = talk(['आज रमेश के यहाँ काम किया', '800', 'बाकी', 'no sir']).out[3];
    expect(confirm.text).toContain('क्या बदलना है');
  });

  it('"यहाँ" at a yes/no question is heard as "हाँ"', () => {
    expect(talk(['आज रमेश के यहाँ काम किया', '800', 'बाकी', 'यहाँ']).out[3].type).toBe('saved');
  });

  it('"X तारीख के काम के" names the work being paid for; it is not new work', () => {
    const ramesh = seed.employers.find((e) => e.workerId === 'w-raju' && e.name.startsWith('रमेश'))!;
    const [a, b] = raju.filter((r) => r.kind === 'work' && r.employerId === ramesh.id).map((r) => r.date).sort().slice(-2);
    const r = talk([`रमेश ने आज 1600 रुपये दिए, ${Number(a.slice(8))} और ${Number(b.slice(8))} तारीख के काम के`]).out[0];
    expect(r.type).toBe('confirm');
    expect(r.summary?.map((c) => c.kind)).toEqual(['payment']);
  });

  it('real-voice transcripts from Shruti', () => {
    const r = talk(['गुप्ता ने पंद्रह सौ रुपये दिए दस और ग्यारह तारीखें']).out[0];
    expect(r.text).not.toContain('किस दिन');
    const verma = { id: 'e-verma', workerId: 'w-raju', name: 'वर्मा जी', aliases: ['वर्मा'] };
    const heard = parseUtterance('कल परमाजी के यहाँ काम किया रोज के चार सौ', [...seed.employers.filter((e) => e.workerId === 'w-raju'), verma] as Employer[], 'hi', TODAY);
    expect(heard.employer?.id).toBe('e-verma');
    expect(talk(['आखिरी एमेंट अब मिला']).out[0].type).toBe('answer');
    expect(talk(['आखिरी पेमेंट कम मिला']).out[0].type).toBe('answer');
  });

  it('sound-alike spelling matches a known employer, but not a different name', () => {
    const r = talk(['आज रमेस के यहाँ काम किया', '800', 'बाकी']).out[2];
    expect(Object.fromEntries(r.summary![0].lines)['मालिक/ठेकेदार']).toBe('रमेश (ठेकेदार)');
    const v = talk(['आज वर्मा जी के यहाँ काम किया', '800', 'बाकी']).out[2];
    expect(Object.fromEntries(v.summary![0].lines)['मालिक/ठेकेदार']).toContain('नया मालिक');
  });
});

describe('voice sentences (PRODUCT.md §24)', () => {
  it('Hindi', () => {
    expect(talk(['आज रमेश के यहाँ काम किया।', 'रोज़ के आठ सौ रुपये तय हुए थे।']).out[1].field).toBe('paid');
    const pay = talk(['रमेश ने कल के पैसे दिए।', 'हाँ', '800', '800']).out;
    expect(pay[2].field).toBe('unloggedRate');
    expect(pay[3].type).toBe('confirm');
    expect(talk(['रमेश से कितने पैसे बाकी हैं?']).out[0].type).toBe('answer');
    const g = talk(['मुझे बारह और तेरह तारीख के पैसे मिले।', 'रमेश', 'हाँ', '1600']).out;
    expect(g[3].type).not.toBe('unknown');
  });

  it('Gujarati', () => {
    const w = talk(['આજે રમેશભાઈ પાસે કામ કર્યું.', 'રોજના આઠસો રૂપિયા નક્કી થયા હતા.', 'બાકી'], 'gu').out;
    expect(w[0].field).toBe('rate');
    expect(w[2].summary![0].amount).toBe(800);
    const p = talk(['રમેશભાઈએ ગઈકાલના પૈસા આપ્યા.', 'હા', '800', 'ખબર નથી'], 'gu').out;
    expect(p[0].field).toBe('payDate');
    expect(p[2].field).toBe('unloggedRate');
    expect(p[3].type).toBe('confirm');
    expect(talk(['મારા કેટલા પૈસા બાકી છે?'], 'gu').out[0].type).toBe('answer');
  });

  it('English', () => {
    const w = talk(['I worked for Ramesh today.', 'eight hundred', 'pending'], 'en').out;
    expect(w[2].summary![0].amount).toBe(800);
    expect(talk(['How much is pending from Ramesh?'], 'en').out[0].text).toContain('₹1,900');
  });
});

describe('gaps', () => {
  it('cancel, repeat, back, and re-ask with example', () => {
    expect(talk(['आज रमेश के यहाँ काम किया', 'रद्द करो']).out[1].type).toBe('cancel');
    const rep = talk(['आज रमेश के यहाँ काम किया', 'दोबारा बोलो']).out[1];
    expect(rep.field).toBe('rate');
    const back = talk(['काम किया', 'रमेश', 'पीछे']).out[2];
    expect(back.field).toBe('employer');
    const bad = talk(['आज रमेश के यहाँ काम किया', 'केला']).out[1];
    expect(bad.text).toContain('जैसे: 800');
  });

  it('"नहीं" at confirm asks what to change; correction applies', () => {
    const { out } = talk(['आज रमेश के यहाँ काम किया', '800', 'बाकी', 'नहीं', 'तारीख कल की', 'हाँ']);
    expect(out[3].text).toContain('क्या बदलना है');
    expect(out[4].type).toBe('confirm');
    expect(out[5].save!.records[0].date).toBe(day(1));
  });

  it('skip on paid question saves as pending', () => {
    const { out } = talk(['आज रमेश के यहाँ काम किया', '800', 'बाद में']);
    expect(out[2].type).toBe('confirm');
    expect(Object.fromEntries(out[2].summary![0].lines)['बाकी']).toBe('₹800');
  });

  it('unsupported and not-understood replies', () => {
    expect(talk(['आज 500 रुपये एडवांस मिले']).out[0].text).toContain('सिर्फ़');
    expect(talk(['आज मौसम कैसा है?']).out[0].text).toContain('समझ नहीं');
  });

  it('IVR: keyed day number + # works for dates', () => {
    const { out } = talk(['काम किया', 'रमेश', String(TODAY.getDate() - 1), '800', 'बाकी', 'हाँ'], 'hi', 'ivr');
    expect(out[0].text).toContain('1');
    expect(out[5].save!.records[0].date).toBe(day(1));
  });
});

describe('queries', () => {
  it('answers from stored records', () => {
    expect(talk(['रमेश से कितने पैसे बाकी हैं?']).out[0].text).toContain('₹1,900');
    expect(talk(['कुल कितनी कमाई हुई?']).out[0].text).toContain('₹7,700');
    expect(talk(['मुझे पिछली बार कितना भुगतान मिला?']).out[0].text).toContain('₹750');
    expect(talk(['How much does Ramesh owe me?'], 'en').out[0].text).toContain('₹1,900');
    expect(talk(['इस हफ्ते कितने घंटे काम किया?']).out[0].text).toContain('घंटे दर्ज नहीं');
    expect(talk(['इस महीने मैंने कितने दिन काम किया?']).out[0].type).toBe('answer');
  });
});

describe('dates with months, years and weekdays', () => {
  const dates = (s: string, lang: Lang = 'hi') => parseUtterance(s, [], lang, TODAY).dateGroups.flatMap((g) => g.dates);
  const cases: [string, Lang, string[]][] = [
    ['11 नवंबर को काम किया', 'hi', ['2026-11-11']],
    ['ग्यारह नवम्बर को काम किया', 'hi', ['2026-11-11']],
    ['11 दिसंबर को काम किया', 'hi', ['2025-12-11']],
    ['दिसंबर की 11 तारीख को काम किया', 'hi', ['2025-12-11']],
    ['15 जनवरी को काम किया', 'hi', ['2026-01-15']],
    ['15 जनवरी 2025 को काम किया', 'hi', ['2025-01-15']],
    ['28 अक्टूबर से 2 नवंबर तक काम किया', 'hi', ['2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']],
    ['28 से 2 नवंबर तक काम किया', 'hi', ['2026-10-28', '2026-10-29', '2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']],
    ['3 और 5 नवंबर को काम किया', 'hi', ['2026-11-03', '2026-11-05']],
    ['11/11 को काम किया', 'hi', ['2026-11-11']],
    ['5/11/2025 को काम किया', 'hi', ['2025-11-05']],
    ['5-11-2025 को काम किया', 'hi', ['2025-11-05']],
    ['सोमवार को काम किया', 'hi', ['2026-11-16']],
    ['पिछले सोमवार को काम किया', 'hi', ['2026-11-16']],
    ['शुक्रवार को काम किया', 'hi', ['2026-11-13']],
    ['worked on December 11', 'en', ['2025-12-11']],
    ['worked on the 11th of November', 'en', ['2026-11-11']],
    ['worked last monday', 'en', ['2026-11-16']],
    ['11 નવેમ્બરે કામ કર્યું', 'gu', ['2026-11-11']],
    ['નવેમ્બરની 11 તારીખે કામ કર્યું', 'gu', ['2026-11-11']],
    ['ગયા સોમવારે કામ કર્યું', 'gu', ['2026-11-16']],
  ];
  for (const [s, lang, want] of cases) it(s, () => expect(dates(s, lang)).toEqual(want));

  it('a month name is never taken as the employer', () => {
    const p = parseUtterance('11 नवंबर को रमेश के यहाँ काम किया', [], 'hi', TODAY);
    expect(p.work?.employer?.name).toBe('रमेश');
    expect(p.dateGroups[0].dates).toEqual(['2026-11-11']);
  });
  it('money after a month is not a year', () => {
    const p = parseUtterance('रमेश ने 11 नवंबर 2025 रुपये दिए', [], 'hi', TODAY);
    expect(p.dateGroups[0].dates).toEqual(['2026-11-11']);
    expect(p.numbers).toContain(2025);
    expect(parseUtterance('15 जनवरी 2025 को काम किया', [], 'hi', TODAY).numbers).not.toContain(2025);
  });
  it('a day that does not exist, or is still to come, is asked again', () => {
    expect(parseUtterance('31 फरवरी को काम किया', [], 'hi', TODAY).badDate).toBe(true);
    expect(parseUtterance('15 जनवरी 2027 को काम किया', [], 'hi', TODAY).badDate).toBe(true);
    const { out } = talk(['31 फरवरी को रमेश के यहाँ काम किया']);
    expect(out[0].text).toContain('तारीख सही नहीं');
  });
  it('labels show the year only when it is not this year', () => {
    expect(dateLabel('2025-12-11', 'hi', TODAY)).toBe('11 दिसंबर 2025');
    expect(dateLabel('2026-11-11', 'hi', TODAY)).toBe('11 नवंबर');
  });
  it('a wrong date mid-conversation keeps what was said', () => {
    const { out } = talk(['रमेश के यहाँ 800 रुपये रोज़ पर काम किया', '31 फरवरी', '12 नवंबर']);
    expect(out[1].text).toContain('तारीख सही नहीं');
    expect(out[1].session.awaiting?.field).toBe('dates');
    expect(out[2].session.awaiting?.field).toBe('paid');
    expect(JSON.stringify(out[2].session.draft)).toContain('2026-11-12');
  });
});

describe('questions about a period (Hindi)', () => {
  // Raju's demo record, today 20 Nov 2026 (Friday): work on 31 Oct; 1, 2, 8, 9, 11, 12, 14, 17, 18 Nov; payments 3, 13, 15, 17, 19 Nov.
  const ask = (q: string) => talk([q]).out[0].text;
  const cases: [string, string][] = [
    ['मैंने कितना कमाया', '₹7,700'],
    ['इस महीने कितना कमाया', '₹6,900'],
    ['पिछले महीने कितना कमाया', '₹800'],
    ['नवंबर में कितना कमाया', '₹6,900'],
    ['अक्टूबर में कितनी कमाई हुई', '₹800'],
    ['इस साल कितना कमाया', '₹7,700'],
    ['12 तारीख को कितना कमाया', '₹700'],
    ['12 नवंबर को कितना कमाया', '₹700'],
    ['10 से 15 तारीख तक कितना कमाया', '₹2,150'],
    ['इस हफ्ते कितना कमाया', '₹1,550'],
    ['पिछले हफ्ते कितना कमाया', '₹2,950'],
    ['रमेश के यहाँ इस महीने कितना कमाया', '₹4,000'],
    ['कल कितने पैसे मिले', '₹750'],
    ['इस महीने कितने दिन काम किया', '9 दिन'],
    ['12 नवंबर को कितना काम किया', '1 दिन'],
  ];
  for (const [q, want] of cases) it(q, () => expect(ask(q)).toContain(want));
  it('a period with nothing recorded says so; never falls back to all time', () => {
    expect(ask('कल कितना कमाया')).toBe('कल कोई काम दर्ज नहीं है।');
    expect(ask('सोमवार को कितना कमाया')).toBe('16 नवंबर को कोई काम दर्ज नहीं है।');
    expect(ask('आज कितने पैसे मिले')).toBe('आज पैसे मिलने का कोई रिकॉर्ड नहीं है।');
    expect(ask('पिछले साल कितना कमाया')).toBe('पिछले साल कोई काम दर्ज नहीं है।');
    expect(ask('सितंबर में कितना कमाया')).toContain('सितंबर में कोई काम');
  });
});
