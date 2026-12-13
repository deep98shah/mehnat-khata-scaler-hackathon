import type { AppState, Employer, KhataRecord, Worker } from '../types';
import { addDays, iso } from '../engine/parser';
import { withAllocations } from './ledger';

// 3: payments carry stored allocations (PRODUCT.md §7–8).
export const SCHEMA = 3;

// Fictional demo workers. Dates are relative to "today" so month/week questions always have data.
export const WORKERS: Worker[] = [
  { id: 'w-raju', name: { hi: 'राजू कुमार', gu: 'રાજુ કુમાર', en: 'Raju Kumar' },
    occupation: { hi: 'निर्माण मज़दूर (राजमिस्त्री)', gu: 'બાંધકામ મજૂર (કડિયો)', en: 'Construction worker (Mason)' },
    place: { hi: 'जयपुर', gu: 'જયપુર', en: 'Jaipur' }, phone: '98XXXXX210' },
  { id: 'w-sunita', name: { hi: 'सुनीता देवी', gu: 'સુનીતા દેવી', en: 'Sunita Devi' },
    occupation: { hi: 'घरेलू कामगार', gu: 'ઘરેલુ કામદાર', en: 'Domestic worker' },
    place: { hi: 'दिल्ली', gu: 'દિલ્હી', en: 'Delhi' }, phone: '97XXXXX455' },
  { id: 'w-mohan', name: { hi: 'मोहन पटेल', gu: 'મોહન પટેલ', en: 'Mohan Patel' },
    occupation: { hi: 'कपड़ा फैक्ट्री कामगार', gu: 'કાપડ ફેક્ટરી કામદાર', en: 'Textile factory worker' },
    place: { hi: 'सूरत', gu: 'સુરત', en: 'Surat' }, phone: '99XXXXX781' },
];

type E = [id: string, workerId: string, hi: string, gu: string, en: string, aliases: string[]];
const EMP: E[] = [
  ['e-ramesh', 'w-raju', 'रमेश (ठेकेदार)', 'રમેશ (કોન્ટ્રાક્ટર)', 'Ramesh (contractor)', ['रमेश', 'રમેશ', 'ramesh']],
  ['e-sharma', 'w-raju', 'शर्मा जी', 'શર્માજી', 'Sharma ji', ['शर्मा', 'શર્મા', 'sharma']],
  ['e-gupta', 'w-raju', 'गुप्ता बिल्डर्स', 'ગુપ્તા બિલ્ડર્સ', 'Gupta Builders', ['गुप्ता', 'ગુપ્તા', 'gupta']],
  ['e-verma', 'w-sunita', 'वर्मा जी', 'વર્માજી', 'Verma ji', ['वर्मा', 'વર્મા', 'verma']],
  ['e-mehta', 'w-sunita', 'मेहता परिवार', 'મહેતા પરિવાર', 'Mehta family', ['मेहता', 'મહેતા', 'mehta']],
  ['e-kapoor', 'w-sunita', 'कपूर मैडम', 'કપૂર મેડમ', 'Kapoor madam', ['कपूर', 'કપૂર', 'kapoor']],
  ['e-patel', 'w-mohan', 'पटेल टेक्सटाइल्स', 'પટેલ ટેક્સટાઇલ્સ', 'Patel Textiles', ['पटेल', 'પટેલ', 'patel']],
  ['e-shah', 'w-mohan', 'शाह एम्ब्रॉयडरी', 'શાહ એમ્બ્રોઇડરી', 'Shah Embroidery', ['शाह', 'શાહ', 'shah']],
  ['e-desai', 'w-mohan', 'देसाई गोदाम', 'દેસાઈ ગોડાઉન', 'Desai Godown', ['देसाई', 'દેસાઈ', 'desai']],
];

// [worker, employer, daily wage, work days (days ago)]
const WORK: [string, string, number, number[]][] = [
  ['w-raju', 'e-ramesh', 800, [20, 19, 18, 12, 11, 3]],
  ['w-raju', 'e-sharma', 700, [9, 8]],
  ['w-raju', 'e-gupta', 750, [6, 2]],
  ['w-sunita', 'e-verma', 400, [14, 13, 12, 11, 6, 5]],
  ['w-sunita', 'e-mehta', 300, [8, 7, 1]],
  ['w-sunita', 'e-kapoor', 350, [4, 3]],
  ['w-mohan', 'e-patel', 650, [18, 17, 16, 15, 14, 6, 5, 4]],
  ['w-mohan', 'e-shah', 600, [10, 9]],
  ['w-mohan', 'e-desai', 700, [3]],
];

// [worker, employer, paid (days ago), amount, for work days (days ago), method]
const PAY: [string, string, number, number, number[], 'cash' | 'upi' | 'bank'][] = [
  ['w-raju', 'e-ramesh', 17, 2400, [20, 19, 18], 'cash'],
  ['w-raju', 'e-ramesh', 3, 500, [3], 'cash'],
  ['w-raju', 'e-sharma', 7, 1500, [9, 8], 'upi'],
  ['w-raju', 'e-sharma', 5, 700, [5], 'cash'],
  ['w-raju', 'e-gupta', 1, 750, [6], 'cash'],
  ['w-sunita', 'e-verma', 10, 1600, [14, 13, 12, 11], 'upi'],
  ['w-sunita', 'e-mehta', 1, 300, [1], 'cash'],
  ['w-sunita', 'e-kapoor', 3, 200, [3], 'cash'],
  ['w-mohan', 'e-patel', 13, 3250, [18, 17, 16, 15, 14], 'bank'],
  ['w-mohan', 'e-patel', 2, 1000, [6, 5], 'upi'],
  ['w-mohan', 'e-desai', 3, 700, [3], 'cash'],
];

export function buildSeed(today = new Date()): AppState {
  const employers: Employer[] = EMP.map(([id, workerId, hi, gu, en, aliases]) => ({ id, workerId, name: hi, names: { hi, gu, en }, aliases }));
  const day = (ago: number) => iso(addDays(today, -ago));
  const at = (ago: number, k: number) => new Date(today.getTime() - ago * 86400000 + k * 1000).toISOString();
  let n = 0;
  const records: KhataRecord[] = [];
  for (const [workerId, emp, rate, days] of WORK) {
    for (const ago of days) {
      records.push({ id: `demo-${++n}`, workerId, employerId: emp, kind: 'work', date: day(ago), amount: rate,
        work: { arrangement: 'daily', quantity: 1, rate }, source: 'demo', createdAt: at(ago, 0) });
    }
  }
  for (const [workerId, emp, ago, amount, forDays, method] of PAY) {
    records.push({ id: `demo-${++n}`, workerId, employerId: emp, kind: 'payment', date: day(ago), amount,
      forDates: forDays.map(day), method, source: 'demo', createdAt: at(ago, 1) });
  }
  return { workers: WORKERS, employers, records: withAllocations(records), schema: SCHEMA };
}

// Keeps the worker's own (non-demo) records when upgrading older saved data; their payments get allocations once, in recorded order.
export function migrate(old: AppState | null | undefined): AppState {
  if (old?.schema === SCHEMA) return old;
  const seed = buildSeed();
  if (!old) return seed;
  const own = old.records.filter((r) => r.source !== 'demo');
  const extraEmp = old.employers.filter((e) => !seed.employers.some((s) => s.id === e.id));
  return { ...seed, employers: [...seed.employers, ...extraEmp], records: [...seed.records, ...withAllocations(own)] };
}

export const DEMO_WORKER_ID = 'w-raju';

// The demo account's starting data (Raju Kumar), used by "Try demo account" and "Reset demo data".
export function demoState(today = new Date()): Pick<AppState, 'employers' | 'records'> {
  const seed = buildSeed(today);
  return {
    employers: seed.employers.filter((e) => e.workerId === DEMO_WORKER_ID),
    records: seed.records.filter((r) => r.workerId === DEMO_WORKER_ID),
  };
}
