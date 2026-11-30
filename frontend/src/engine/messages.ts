import type { Arrangement, Lang, PayKind } from '../types';
import type { Period, Summary } from '../data/ledger';

// All spoken/displayed assistant sentences, per language. Money/date values arrive pre-formatted.
export interface Messages {
  askEmployerWork: string;
  askEmployerPay: (kind: PayKind, amt: string) => string;
  askDate: string;
  askQty: (a?: Arrangement) => string;
  askRate: (a: Arrangement) => string;
  askAmount: (k: PayKind) => string;
  confirmApp: string;
  confirmIvr: string;
  saved: string;
  cancelled: string;
  notUnderstood: string;
  retry: string;
  work: (emp: string, date: string, qty: string, rate: string, earn: string) => string;
  pay: (k: PayKind, emp: string, date: string, amt: string) => string;
  balanceAfter: (emp: string, out: string | null, credit: string | null) => string;
  none: string;
  press: (label: string, n: number) => string;
  newEmp: string;
  period: Record<Period, string>;
  at: (emp: string) => string;
  from: (emp: string) => string;
  qDays: (p: string, s: Summary) => string;
  qHours: (p: string, s: Summary) => string;
  qShifts: (p: string, s: Summary) => string;
  qEarn: (p: string, s: Summary, m: (n: number) => string) => string;
  qRecv: (p: string, s: Summary, m: (n: number) => string) => string;
  qBalance: (scope: string, s: Summary, m: (n: number) => string) => string;
  qBalanceTop: (list: string) => string;
  qLast: (date: string, emp: string, k: PayKind, amt: string) => string;
  qNoPay: string;
  qAdvance: (p: string, amt: string) => string;
  qDeduction: (p: string, amt: string) => string;
  qSummary: (p: string, s: Summary, m: (n: number) => string) => string;
  unknownEmp: (n: string) => string;
  noRecords: (p: string) => string;
  dedNote: (amt: string) => string;
}

const hiQty: Record<Arrangement, string> = { daily: 'कितने दिन काम किया?', half_day: 'कितने आधे दिन काम किया?',
  hourly: 'कितने घंटे काम किया?', shift: 'कितनी शिफ्ट कीं?', piece: 'कितने पीस/नग काम किया?' };
const hiRate: Record<Arrangement, string> = { daily: 'रोज़ की कितनी मज़दूरी तय हुई थी?', half_day: 'आधे दिन के कितने रुपये तय थे?',
  hourly: 'एक घंटे के कितने रुपये तय थे?', shift: 'एक शिफ्ट के कितने रुपये तय थे?', piece: 'एक पीस के कितने रुपये तय थे?' };
const guQty: Record<Arrangement, string> = { daily: 'કેટલા દિવસ કામ કર્યું?', half_day: 'કેટલા અડધા દિવસ કામ કર્યું?',
  hourly: 'કેટલા કલાક કામ કર્યું?', shift: 'કેટલી શિફ્ટ કરી?', piece: 'કેટલા નંગ કામ કર્યું?' };
const guRate: Record<Arrangement, string> = { daily: 'રોજના કેટલા રૂપિયા નક્કી થયા હતા?', half_day: 'અડધા દિવસના કેટલા રૂપિયા નક્કી હતા?',
  hourly: 'એક કલાકના કેટલા રૂપિયા નક્કી હતા?', shift: 'એક શિફ્ટના કેટલા રૂપિયા નક્કી હતા?', piece: 'એક નંગના કેટલા રૂપિયા નક્કી હતા?' };
const enQty: Record<Arrangement, string> = { daily: 'How many days did you work?', half_day: 'How many half-days did you work?',
  hourly: 'How many hours did you work?', shift: 'How many shifts did you do?', piece: 'How many pieces did you complete?' };
const enRate: Record<Arrangement, string> = { daily: 'What daily wage was agreed?', half_day: 'What was agreed for a half-day?',
  hourly: 'What was agreed per hour?', shift: 'What was agreed per shift?', piece: 'What was agreed per piece?' };

const join = (a: string[]) => a.filter(Boolean).join(' ');

export const M: Record<Lang, Messages> = {
  hi: {
    askEmployerWork: 'आपने किसके यहाँ काम किया? मालिक या ठेकेदार का नाम बताइए।',
    askEmployerPay: (k, a) => (k === 'deduction' ? `${a} किसने काटे?` : k === 'advance' ? `${a} का एडवांस किसने दिया?` : `ये ${a} किसने दिए?`),
    askDate: 'यह किस दिन की बात है? आज, कल या तारीख बताइए।',
    askQty: (a) => (a ? hiQty[a] : 'कितने दिन या घंटे काम किया?'),
    askRate: (a) => hiRate[a],
    askAmount: (k) => (k === 'advance' ? 'कितने रुपये एडवांस मिला?' : k === 'deduction' ? 'कितने रुपये काटे गए?' : 'कितने रुपये मिले?'),
    confirmApp: "क्या यह सही है? 'हाँ' या 'नहीं' बोलिए।",
    confirmIvr: 'सही है तो 1 दबाएँ, बदलने के लिए 2 दबाएँ।',
    saved: 'हो गया! आपका हिसाब सेव हो गया।',
    cancelled: 'ठीक है, यह रद्द कर दिया। फिर से बताइए।',
    notUnderstood: "माफ़ कीजिए, समझ नहीं आया। काम, मिले पैसे या हिसाब के बारे में बोलिए — जैसे 'आज रमेश के यहाँ काम किया'।",
    retry: 'समझ नहीं आया।',
    work: (e, d, q, r, x) => `${e} के यहाँ ${d} ${q} काम, ${r} के हिसाब से — कमाई ${x}।`,
    pay: (k, e, d, a) =>
      k === 'deduction' ? `${d} ${e} ने ${a} काटे — यह कटौती अलग दर्ज होगी, कमाई से नहीं घटेगी।`
        : k === 'advance' ? `${d} ${e} से ${a} एडवांस मिला।` : `${d} ${e} से ${a} भुगतान मिला।`,
    balanceAfter: (e, o, c) => (o ? `${e} से अब ${o} बाकी हैं।` : c ? `${e} से ${c} ज़्यादा मिल चुके हैं (एडवांस/क्रेडिट)।` : `${e} का हिसाब बराबर है।`),
    none: 'किसी मालिक से नहीं जुड़ा',
    press: (l, n) => `${l} के लिए ${n}`,
    newEmp: 'नया मालिक',
    period: { all: 'अब तक', month: 'इस महीने', week: 'इस हफ्ते', today: 'आज', lastMonth: 'पिछले महीने' },
    at: (e) => `${e} के यहाँ`,
    from: (e) => `${e} से`,
    qDays: (p, s) => join([`${p} आपने ${s.days} दिन काम किया।`, s.hours ? `साथ में ${s.hours} घंटे` : '', s.shifts ? `और ${s.shifts} शिफ्ट भी दर्ज हैं।` : '']),
    qHours: (p, s) => `${p} ${s.hours} घंटे का काम दर्ज है।`,
    qShifts: (p, s) => `${p} ${s.shifts} शिफ्ट दर्ज हैं।`,
    qEarn: (p, s, m) => `${p} आपकी कुल दर्ज कमाई ${m(s.earned)} है (${s.workEntries} काम की प्रविष्टियाँ)।`,
    qRecv: (p, s, m) => `${p} आपको कुल ${m(s.received)} मिले — ${m(s.payments)} भुगतान और ${m(s.advances)} एडवांस।`,
    qBalance: (sc, s, m) => (s.outstanding ? `दर्ज हिसाब के अनुसार ${sc} ${m(s.outstanding)} बाकी हैं।`
      : s.credit ? `${sc} आपको ${m(s.credit)} ज़्यादा मिल चुके हैं — यह एडवांस/क्रेडिट है।` : `${sc} हिसाब बराबर है, कुछ बाकी नहीं।`),
    qBalanceTop: (l) => `मालिक के हिसाब से: ${l}।`,
    qLast: (d, e, k, a) => `आखिरी बार ${/^(आज|कल)$/.test(d) ? d : `${d} को`} ${e} से ${a} ${k === 'advance' ? 'एडवांस' : 'भुगतान'} मिला।`,
    qNoPay: 'अभी कोई भुगतान दर्ज नहीं है।',
    qAdvance: (p, a) => `${p} कुल ${a} एडवांस मिला है।`,
    qDeduction: (p, a) => `${p} ${a} की कटौती बताई गई है। यह कमाई से घटाई नहीं गई है।`,
    qSummary: (p, s, m) => `${p}: कमाई ${m(s.earned)}, मिले ${m(s.received)}, ${s.credit ? `ज़्यादा मिले ${m(s.credit)}` : `बाकी ${m(s.outstanding)}`}।`,
    unknownEmp: (n) => `"${n}" नाम का कोई मालिक आपके खाते में दर्ज नहीं है।`,
    noRecords: (p) => `${p} इसका कोई रिकॉर्ड दर्ज नहीं है।`,
    dedNote: (a) => `(${a} की कटौती अलग से दर्ज है।)`,
  },
  gu: {
    askEmployerWork: 'તમે કોને ત્યાં કામ કર્યું? માલિક કે કોન્ટ્રાક્ટરનું નામ કહો.',
    askEmployerPay: (k, a) => (k === 'deduction' ? `${a} કોણે કાપ્યા?` : k === 'advance' ? `${a} એડવાન્સ કોણે આપ્યો?` : `આ ${a} કોણે આપ્યા?`),
    askDate: 'આ કયા દિવસની વાત છે? આજે, ગઈકાલે કે તારીખ કહો.',
    askQty: (a) => (a ? guQty[a] : 'કેટલા દિવસ કે કલાક કામ કર્યું?'),
    askRate: (a) => guRate[a],
    askAmount: (k) => (k === 'advance' ? 'કેટલા રૂપિયા એડવાન્સ મળ્યો?' : k === 'deduction' ? 'કેટલા રૂપિયા કાપ્યા?' : 'કેટલા રૂપિયા મળ્યા?'),
    confirmApp: "શું આ બરાબર છે? 'હા' કે 'ના' બોલો.",
    confirmIvr: 'બરાબર હોય તો 1 દબાવો, બદલવા માટે 2 દબાવો.',
    saved: 'થઈ ગયું! તમારો હિસાબ સેવ થઈ ગયો.',
    cancelled: 'ઠીક છે, રદ કર્યું. ફરીથી કહો.',
    notUnderstood: "માફ કરશો, સમજાયું નહીં. કામ, મળેલા પૈસા કે હિસાબ વિશે બોલો — જેમ કે 'આજે રમેશ ને ત્યાં કામ કર્યું'.",
    retry: 'સમજાયું નહીં.',
    work: (e, d, q, r, x) => `${e} ને ત્યાં ${d} ${q} કામ, ${r} ના હિસાબે — કમાણી ${x}.`,
    pay: (k, e, d, a) =>
      k === 'deduction' ? `${d} ${e} એ ${a} કાપ્યા — આ કપાત અલગ નોંધાશે, કમાણીમાંથી ઓછી નહીં થાય.`
        : k === 'advance' ? `${d} ${e} પાસેથી ${a} એડવાન્સ મળ્યો.` : `${d} ${e} પાસેથી ${a} ચુકવણી મળી.`,
    balanceAfter: (e, o, c) => (o ? `${e} પાસેથી હવે ${o} બાકી છે.` : c ? `${e} પાસેથી ${c} વધારે મળી ગયા છે (એડવાન્સ/ક્રેડિટ).` : `${e} નો હિસાબ સરખો છે.`),
    none: 'કોઈ માલિક સાથે જોડાયેલ નથી',
    press: (l, n) => `${l} માટે ${n}`,
    newEmp: 'નવા માલિક',
    period: { all: 'અત્યાર સુધી', month: 'આ મહિને', week: 'આ અઠવાડિયે', today: 'આજે', lastMonth: 'ગયા મહિને' },
    at: (e) => `${e} ને ત્યાં`,
    from: (e) => `${e} પાસેથી`,
    qDays: (p, s) => join([`${p} તમે ${s.days} દિવસ કામ કર્યું.`, s.hours ? `સાથે ${s.hours} કલાક` : '', s.shifts ? `અને ${s.shifts} શિફ્ટ પણ નોંધાયેલી છે.` : '']),
    qHours: (p, s) => `${p} ${s.hours} કલાકનું કામ નોંધાયેલું છે.`,
    qShifts: (p, s) => `${p} ${s.shifts} શિફ્ટ નોંધાયેલી છે.`,
    qEarn: (p, s, m) => `${p} તમારી કુલ નોંધાયેલી કમાણી ${m(s.earned)} છે (${s.workEntries} કામની નોંધ).`,
    qRecv: (p, s, m) => `${p} તમને કુલ ${m(s.received)} મળ્યા — ${m(s.payments)} ચુકવણી અને ${m(s.advances)} એડવાન્સ.`,
    qBalance: (sc, s, m) => (s.outstanding ? `નોંધાયેલા હિસાબ મુજબ ${sc} ${m(s.outstanding)} બાકી છે.`
      : s.credit ? `${sc} તમને ${m(s.credit)} વધારે મળ્યા છે — આ એડવાન્સ/ક્રેડિટ છે.` : `${sc} હિસાબ સરખો છે, કંઈ બાકી નથી.`),
    qBalanceTop: (l) => `માલિક મુજબ: ${l}.`,
    qLast: (d, e, k, a) => `છેલ્લે ${/^(આજે|ગઈકાલે)$/.test(d) ? d : `${d} ના રોજ`} ${e} પાસેથી ${a} ${k === 'advance' ? 'એડવાન્સ' : 'ચુકવણી'} મળી.`,
    qNoPay: 'હજી કોઈ ચુકવણી નોંધાયેલી નથી.',
    qAdvance: (p, a) => `${p} કુલ ${a} એડવાન્સ મળ્યો છે.`,
    qDeduction: (p, a) => `${p} ${a} ની કપાત જણાવેલ છે. તે કમાણીમાંથી બાદ કરી નથી.`,
    qSummary: (p, s, m) => `${p}: કમાણી ${m(s.earned)}, મળ્યા ${m(s.received)}, ${s.credit ? `વધારે મળ્યા ${m(s.credit)}` : `બાકી ${m(s.outstanding)}`}.`,
    unknownEmp: (n) => `"${n}" નામના કોઈ માલિક તમારા ખાતામાં નોંધાયેલા નથી.`,
    noRecords: (p) => `${p} આનો કોઈ રેકોર્ડ નોંધાયેલો નથી.`,
    dedNote: (a) => `(${a} ની કપાત અલગથી નોંધાયેલી છે.)`,
  },
  en: {
    askEmployerWork: "Who did you work for? Tell me the employer or contractor's name.",
    askEmployerPay: (k, a) => (k === 'deduction' ? `Who deducted ${a}?` : k === 'advance' ? `Who gave the ${a} advance?` : `Who gave you this ${a}?`),
    askDate: 'Which day was this? Say today, yesterday or a date.',
    askQty: (a) => (a ? enQty[a] : 'How many days or hours did you work?'),
    askRate: (a) => enRate[a],
    askAmount: (k) => (k === 'advance' ? 'How much advance did you get?' : k === 'deduction' ? 'How much was deducted?' : 'How much did you receive?'),
    confirmApp: 'Is this correct? Say yes or no.',
    confirmIvr: 'Press 1 to confirm, 2 to change.',
    saved: 'Done! Your record is saved.',
    cancelled: 'Okay, cancelled. Please tell me again.',
    notUnderstood: "Sorry, I didn't understand. Tell me about work, money received or your account — e.g. 'Worked at Ramesh's today'.",
    retry: "I didn't catch that.",
    work: (e, d, q, r, x) => `Work for ${e} ${d}: ${q} at ${r} — earnings ${x}.`,
    pay: (k, e, d, a) =>
      k === 'deduction' ? `${e} deducted ${a} ${d} — kept as a separate reported deduction, not subtracted from earnings.`
        : k === 'advance' ? `Advance of ${a} from ${e} ${d}.` : `Payment of ${a} received from ${e} ${d}.`,
    balanceAfter: (e, o, c) => (o ? `${e} now owes you ${o}.` : c ? `You have received ${c} extra from ${e} (advance/credit).` : `Your account with ${e} is settled.`),
    none: 'Not linked to an employer',
    press: (l, n) => `${n} for ${l}`,
    newEmp: 'new employer',
    period: { all: 'So far', month: 'This month', week: 'This week', today: 'Today', lastMonth: 'Last month' },
    at: (e) => `at ${e}'s`,
    from: (e) => `${e}`,
    qDays: (p, s) => join([`${p} you worked ${s.days} day(s).`, s.hours ? `Plus ${s.hours} hours` : '', s.shifts ? `and ${s.shifts} shift(s) are recorded.` : '']),
    qHours: (p, s) => `${p} ${s.hours} hours of work are recorded.`,
    qShifts: (p, s) => `${p} ${s.shifts} shift(s) are recorded.`,
    qEarn: (p, s, m) => `${p} your total recorded earnings are ${m(s.earned)} (${s.workEntries} work entries).`,
    qRecv: (p, s, m) => `${p} you received ${m(s.received)} in total — ${m(s.payments)} payments and ${m(s.advances)} advances.`,
    qBalance: (sc, s, m) => (s.outstanding ? `As per your records, ${sc ? `${sc} owes` : 'you are owed'} ${m(s.outstanding)}.`
      : s.credit ? `You have received ${m(s.credit)} extra${sc ? ` from ${sc}` : ''} — shown as advance/credit.` : `${sc ? `Account with ${sc}` : 'Your account'} is settled.`),
    qBalanceTop: (l) => `By employer: ${l}.`,
    qLast: (d, e, k, a) => `Your last ${k === 'advance' ? 'advance' : 'payment'} was ${a} from ${e} ${/^(today|yesterday)$/.test(d) ? d : `on ${d}`}.`,
    qNoPay: 'No payment is recorded yet.',
    qAdvance: (p, a) => `${p} you received ${a} as advance.`,
    qDeduction: (p, a) => `${p} ${a} of deductions were reported. They are not subtracted from earnings.`,
    qSummary: (p, s, m) => `${p}: earned ${m(s.earned)}, received ${m(s.received)}, ${s.credit ? `extra received ${m(s.credit)}` : `outstanding ${m(s.outstanding)}`}.`,
    unknownEmp: (n) => `No employer named "${n}" is recorded in your khata.`,
    noRecords: (p) => `${p} there is no matching record.`,
    dedNote: (a) => `(${a} of reported deductions are kept separately.)`,
  },
};
