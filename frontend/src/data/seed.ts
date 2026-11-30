import type { AppState, Employer, KhataRecord, Worker } from '../types';
import { addDays, iso } from '../engine/parser';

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

type R = [workerId: string, emp: string | null, kind: KhataRecord['kind'], daysAgo: number, amountOrRate: number,
  arr?: 'daily' | 'half_day' | 'hourly' | 'shift' | 'piece', qty?: number, extra?: Partial<KhataRecord> & { workType?: string; location?: string }];
const REC: R[] = [
  ['w-raju', 'e-ramesh', 'work', 20, 800, 'daily', 3, { workType: 'चिनाई', location: 'मालवीय नगर' }],
  ['w-raju', 'e-ramesh', 'work', 12, 800, 'daily', 2, { workType: 'चिनाई' }],
  ['w-raju', 'e-ramesh', 'payment', 10, 2000, undefined, undefined, { method: 'cash' }],
  ['w-raju', 'e-sharma', 'work', 9, 450, 'half_day', 2, { workType: 'प्लास्टर' }],
  ['w-raju', 'e-sharma', 'payment', 7, 1200, undefined, undefined, { method: 'upi' }],
  ['w-raju', 'e-gupta', 'work', 6, 110, 'hourly', 6, { workType: 'लोडिंग' }],
  ['w-raju', 'e-ramesh', 'advance', 5, 500, undefined, undefined, { method: 'cash' }],
  ['w-raju', 'e-ramesh', 'work', 3, 800, 'daily', 1, { workType: 'चिनाई' }],
  ['w-raju', 'e-gupta', 'work', 2, 900, 'shift', 1, { note: 'रात की शिफ्ट' }],
  ['w-raju', 'e-gupta', 'payment', 1, 1000, undefined, undefined, { method: 'cash' }],
  ['w-raju', 'e-gupta', 'deduction', 1, 200, undefined, undefined, { note: 'औज़ार टूटने की कटौती (बताई गई)' }],
  ['w-sunita', 'e-verma', 'work', 14, 120, 'hourly', 20, { workType: 'खाना बनाना' }],
  ['w-sunita', 'e-mehta', 'work', 13, 250, 'daily', 6, { workType: 'सफाई' }],
  ['w-sunita', 'e-verma', 'payment', 8, 2000, undefined, undefined, { method: 'upi' }],
  ['w-sunita', 'e-kapoor', 'work', 6, 10, 'piece', 120, { workType: 'कपड़े/प्रेस' }],
  ['w-sunita', 'e-mehta', 'advance', 4, 1000, undefined, undefined, { method: 'cash' }],
  ['w-sunita', 'e-mehta', 'work', 2, 250, 'daily', 4, { workType: 'सफाई' }],
  ['w-sunita', 'e-kapoor', 'payment', 1, 1200, undefined, undefined, { method: 'cash' }],
  ['w-mohan', 'e-patel', 'work', 18, 600, 'shift', 8, { workType: 'बुनाई', location: 'सचिन GIDC' }],
  ['w-mohan', 'e-patel', 'advance', 16, 1500, undefined, undefined, { method: 'cash' }],
  ['w-mohan', 'e-shah', 'work', 11, 12, 'piece', 250, { workType: 'कढ़ाई' }],
  ['w-mohan', 'e-patel', 'payment', 9, 3000, undefined, undefined, { method: 'bank' }],
  ['w-mohan', 'e-desai', 'work', 5, 700, 'daily', 2, { workType: 'लोडिंग' }],
  ['w-mohan', 'e-shah', 'payment', 3, 3500, undefined, undefined, { method: 'upi' }],
  ['w-mohan', 'e-patel', 'work', 1, 600, 'shift', 2, { workType: 'बुनाई' }],
];

export function buildSeed(today = new Date()): AppState {
  const employers: Employer[] = EMP.map(([id, workerId, hi, gu, en, aliases]) => ({ id, workerId, name: hi, names: { hi, gu, en }, aliases }));
  const records: KhataRecord[] = REC.map(([workerId, emp, kind, ago, val, arr, qty, extra], i) => {
    const { workType, location, ...rest } = extra ?? {};
    return {
      id: `demo-${i + 1}`, workerId, employerId: emp, kind, date: iso(addDays(today, -ago)),
      amount: kind === 'work' ? val * (qty ?? 1) : val,
      work: kind === 'work' ? { arrangement: arr!, quantity: qty!, rate: val, workType, location } : undefined,
      source: 'demo', createdAt: new Date(today.getTime() - ago * 86400000).toISOString(), ...rest,
    };
  });
  return { workers: WORKERS, employers, records };
}
