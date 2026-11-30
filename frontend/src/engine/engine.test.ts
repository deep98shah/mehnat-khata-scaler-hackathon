import { describe, expect, it } from 'vitest';
import { buildSeed } from '../data/seed';
import { handleTurn, type Session, type TurnContext } from './dialog';
import type { KhataRecord, Lang } from '../types';

const TODAY = new Date(2026, 10, 20);
const seed = buildSeed(TODAY);

function ctx(lang: Lang = 'hi', records: KhataRecord[] = seed.records): TurnContext {
  return { lang, workerId: 'w-raju', employers: seed.employers.filter((e) => e.workerId === 'w-raju'),
    records: records.filter((r) => r.workerId === 'w-raju'), channel: 'app', today: TODAY };
}

function talk(lines: string[], lang: Lang = 'hi') {
  let s: Session = {};
  const out = [];
  for (const l of lines) {
    const r = handleTurn(s, l, ctx(lang));
    s = r.session;
    out.push(r);
  }
  return out;
}

describe('intent engine', () => {
  it('work with rate in one utterance computes earnings', () => {
    const [r] = talk(['आज रमेश के यहाँ दो दिन काम किया। रोज के 800 रुपये तय हुए थे।']);
    expect(r.type).toBe('confirm');
    expect(r.summary?.[0].amount).toBe(1600);
  });

  it('asks for missing daily wage then saves after yes', () => {
    const [a, b, c] = talk(['आज रमेश के यहाँ दो दिन काम किया।', '800', 'हाँ']);
    expect(a.type).toBe('ask');
    expect(a.field).toBe('rate');
    expect(b.type).toBe('confirm');
    expect(c.type).toBe('saved');
    expect(c.save?.records[0].amount).toBe(1600);
    expect(c.save?.records[0].employerId).toBe('e-ramesh');
  });

  it('payment without employer asks who paid', () => {
    const [a, b] = talk(['आज मुझे 1,000 रुपये मिले।', 'रमेश']);
    expect(a.field).toBe('employer');
    expect(b.type).toBe('confirm');
    expect(b.summary?.[0].kind).toBe('payment');
  });

  it('work + payment in same utterance', () => {
    const [a, q, b, c] = talk(['आज रमेश के यहाँ काम भी किया और 800 रुपये भी मिले।', '1', '800', 'हां']);
    expect(a.field).toBe('quantity');
    expect(q.field).toBe('rate');
    expect(b.summary?.map((x) => x.kind)).toEqual(['work', 'payment']);
    expect(c.save?.records).toHaveLength(2);
  });

  it('advance and deduction are recognised separately', () => {
    const [a] = talk(['रमेश से आज 500 रुपये एडवांस मिले']);
    expect(a.summary?.[0].kind).toBe('advance');
    const [d] = talk(['गुप्ता ने कल 200 रुपये काट लिए']);
    expect(d.summary?.[0].kind).toBe('deduction');
  });

  it('payer via ने', () => {
    const [a] = talk(['रमेश ने आज 1,000 रुपये दिए।']);
    expect(a.type).toBe('confirm');
    expect(a.summary?.[0].lines[1][1]).toContain('रमेश');
  });

  it('answers queries from stored data', () => {
    expect(talk(['रमेश से कितने पैसे बाकी हैं?'])[0].text).toContain('₹2,300');
    expect(talk(['कुल कितनी कमाई हुई?'])[0].text).toContain('₹7,260');
    expect(talk(['मुझे पिछली बार कितना भुगतान मिला?'])[0].text).toContain('₹1,000');
    expect(talk(['शर्मा जी से कितने बाकी हैं?'])[0].text).toContain('₹300');
  });

  it('hours, shift and piece arrangements', () => {
    const [a] = talk(['आज गुप्ता के यहाँ 8 घंटे काम किया, घंटे के 100 रुपये']);
    expect(a.summary?.[0].amount).toBe(800);
    const [b] = talk(['worked 2 shifts at Gupta today, 900 rupees per shift'], 'en');
    expect(b.summary?.[0].amount).toBe(1800);
    const [c] = talk(['આજે રમેશ ને ત્યાં બે દિવસ કામ કર્યું, રોજના 800 રૂપિયા નક્કી થયા'], 'gu');
    expect(c.summary?.[0].amount).toBe(1600);
  });

  it('new employer, date clarification and cancel', () => {
    const [a, b, c] = talk(['सुरेश के यहाँ 3 दिन काम किया, 700 रोज', 'कल', 'नहीं']);
    expect(a.field).toBe('date');
    expect(b.summary?.[0].isNew).toBe(true);
    expect(b.summary?.[0].amount).toBe(2100);
    expect(c.type).toBe('cancel');
  });

  it('off-topic question is not answered as a summary', () => {
    expect(talk(['आज मौसम कैसा है?'])[0].type).toBe('answer');
    expect(talk(['आज मौसम कैसा है?'])[0].text).toContain('समझ नहीं');
  });

  it('english mixed query', () => {
    expect(talk(['How much does Ramesh owe me?'], 'en')[0].text).toContain('₹2,300');
    expect(talk(['इस हफ्ते कितने घंटे काम किया?'])[0].type).toBe('answer');
  });
});
