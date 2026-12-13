import type { Lang } from '../types';
import type { NamedPeriod, Summary } from '../data/ledger';

export type AskField = 'employer' | 'dates' | 'rate' | 'paid' | 'paidAmount' | 'payDate' | 'amount' | 'forDates' | 'unloggedRate';

// All spoken/displayed assistant sentences, per language. Money/date values arrive pre-formatted.
export interface Messages {
  askEmployerWork: string;
  askEmployerPay: (amt: string) => string;
  askWorkDates: (count?: number) => string;
  askRate: string;
  askPaid: string;
  askPaidAmount: string;
  askPayDate: string;
  askPayDateWhen: string;
  askAmount: string;
  askForDates: string;
  askForDatesAgain: string;
  askUnloggedRate: (dates: string) => string;
  example: Record<AskField, string>;
  confirmApp: string;
  confirmIvr: string;
  saved: string;
  cancelled: string;
  notUnderstood: string;
  unsupported: string;
  retry: string;
  badDate: string;
  needed: string;
  changeWhat: string;
  ivrDigits: { date: string; amount: string };
  back: string;
  work: (emp: string, dates: string, n: number, rate: string, earn: string) => string;
  workPaid: (got: string | null, left: string | null) => string;
  pay: (emp: string, payDate: string, amt: string, forDates: string | null) => string;
  balanceAfter: (emp: string, pending: string | null, dates: string, extra: string | null) => string;
  payNewWork: (dates: string, rate: string) => string;
  payUnlinked: (dates: string) => string;
  alreadyLogged: (emp: string, dates: string) => string;
  dupPayment: string;
  checkAmount: (heard: string, alt: string | null) => string;
  moreDays: (n: number) => string;
  receivedLbl: string;
  pendingLbl: string;
  press: (label: string, n: number) => string;
  newEmp: string;
  period: Record<NamedPeriod, string>;
  at: (emp: string) => string;
  from: (emp: string) => string;
  qDays: (p: string, s: Summary) => string;
  qHoursNA: (p: string, s: Summary) => string;
  qEarn: (p: string, s: Summary, m: (n: number) => string) => string;
  qRecv: (p: string, s: Summary, m: (n: number) => string) => string;
  qBalance: (scope: string, s: Summary, m: (n: number) => string, dates: string) => string;
  qBalanceTop: (list: string) => string;
  qLast: (date: string, emp: string, amt: string, forDates: string | null) => string;
  qNoPay: string;
  qSummary: (p: string, s: Summary, m: (n: number) => string) => string;
  unknownEmp: (n: string) => string;
  noRecords: (p: string) => string;
  noWork: (p: string) => string;
  noPay: (p: string) => string;
}

const dayWord = { hi: (n: number) => `${n} दिन`, gu: (n: number) => `${n} દિવસ`, en: (n: number) => `${n} day${n === 1 ? '' : 's'}` };

export const M: Record<Lang, Messages> = {
  hi: {
    askEmployerWork: 'किसके यहाँ काम किया? मालिक या ठेकेदार का नाम बताइए।',
    askEmployerPay: (a) => `ये ${a} किसने दिए?`,
    askWorkDates: (n) => (n && n > 1 ? `ये ${n} दिन कौन-से थे? आखिरी दिन या तारीखें बताइए।` : 'किस दिन काम किया? आज, कल या तारीख बताइए।'),
    askRate: 'रोज़ की मज़दूरी कितनी तय थी?',
    askPaid: 'इस काम के पैसे मिल गए या बाकी हैं?',
    askPaidAmount: 'कितने पैसे मिले?',
    askPayDate: 'क्या ये पैसे आज मिले?',
    askPayDateWhen: 'ये पैसे किस दिन मिले? कल या तारीख बताइए।',
    askAmount: 'कितने रुपये मिले?',
    askForDates: 'ये किस दिन के काम के पैसे हैं? तारीख बताइए।',
    askForDatesAgain: "पैसे किस दिन के काम के हैं, यह बताना ज़रूरी है। जैसे: 'कल के', '12 और 13 तारीख के', या 'सब बाकी दिनों के'।",
    askUnloggedRate: (d) => `${d} का काम अभी दर्ज नहीं है। उस काम की रोज़ की मज़दूरी कितनी थी? न पता हो तो 'पता नहीं' बोलिए।`,
    example: { employer: 'जैसे: रमेश', dates: 'जैसे: 12 तारीख, या कल', rate: 'जैसे: 800', paid: "बोलिए 'मिल गए' या 'बाकी हैं'",
      paidAmount: 'जैसे: 500', payDate: "बोलिए 'हाँ' या तारीख", amount: 'जैसे: 1000 रुपये', forDates: 'जैसे: 12 और 13 तारीख', unloggedRate: 'जैसे: 800' },
    confirmApp: "क्या यह सही है? 'हाँ' या 'नहीं' बोलिए।",
    confirmIvr: 'सही है तो 1 दबाएँ, बदलने के लिए 2 दबाएँ।',
    saved: 'हो गया! आपका हिसाब सेव हो गया।',
    cancelled: 'ठीक है, रद्द कर दिया। जब चाहें फिर से बताइए।',
    notUnderstood: "समझ नहीं आया। बताइए: 'काम किया', या 'पैसे मिले' — या अपना हिसाब पूछिए।",
    unsupported: 'अभी सिर्फ़ रोज़ की दिहाड़ी वाला काम और मिले पैसे दर्ज होते हैं। बताइए: काम किया, या पैसे मिले।',
    retry: 'माफ़ कीजिए, समझ नहीं आया।',
    badDate: 'यह तारीख सही नहीं है। आज की या पहले की कोई तारीख बोलिए, जैसे 11 दिसंबर।',
    needed: 'इसके बिना यह दर्ज नहीं हो पाएगा। रद्द कर दूँ?',
    ivrDigits: { date: 'या तारीख का अंक दबाकर # दबाएँ।', amount: 'या रकम दबाकर # दबाएँ।' },
    changeWhat: "ठीक है, क्या बदलना है? जैसे 'तारीख कल की' या 'मज़दूरी 900'। या 'रद्द' बोलिए।",
    back: 'ठीक है, पिछला सवाल:',
    work: (e, d, n, r, x) => `${e} के यहाँ ${d} — ${dayWord.hi(n)} काम, ${r} रोज़ — कमाई ${x}।`,
    workPaid: (g, l) => (g ? `मिले ${g}${l ? `, बाकी ${l}` : ''}।` : 'पैसे अभी बाकी हैं।'),
    pay: (e, d, a, f) => `${d} ${e} से ${a} मिले${f ? ` — ${f} के काम के लिए` : ' — किसी तारीख से नहीं जुड़े'}।`,
    balanceAfter: (e, p, d, x) => [p ? `${e} से अब ${p} बाकी हैं${d ? ` (${d})` : ''}।` : `${e} से कुछ बाकी नहीं।`, x ? `${x} ज़्यादा मिले हैं।` : ''].join(' ').trim(),
    payNewWork: (d, r) => `${d} का काम भी ${r} रोज़ पर जुड़ेगा।`,
    payUnlinked: (d) => `${d} का काम दर्ज नहीं — उतने पैसे अलग से दर्ज रहेंगे।`,
    alreadyLogged: (e, d) => `${e} के यहाँ ${d} का काम पहले से दर्ज है, दोबारा नहीं जोड़ा।`,
    dupPayment: 'ये पैसे अभी-अभी दर्ज हो चुके हैं, दोबारा नहीं जोड़े।',
    checkAmount: (h, a) => `मैंने ${h} सुना।${a ? ` ${h} या ${a}?` : " क्या यह सही है? 'हाँ' बोलिए या रकम दोबारा बताइए।"}`,
    moreDays: (n) => ` और ${n} दिन`,
    receivedLbl: 'मिल गए',
    pendingLbl: 'बाकी हैं',
    press: (l, n) => `${l} के लिए ${n}`,
    newEmp: 'नया मालिक',
    period: { all: 'अब तक', month: 'इस महीने', week: 'इस हफ्ते', today: 'आज', lastMonth: 'पिछले महीने' },
    at: (e) => `${e} के यहाँ`,
    from: (e) => `${e} से`,
    qDays: (p, s) => `${p} आपने ${s.days} दिन काम किया — ${s.paidDays} दिन के पैसे मिले, ${s.pendingDays + s.partialDays} दिन के बाकी।`,
    qHoursNA: (p, s) => `अभी घंटे दर्ज नहीं होते, सिर्फ़ दिन। ${p} ${s.days} दिन काम दर्ज है।`,
    qEarn: (p, s, m) => `${p} आपकी कुल दर्ज कमाई ${m(s.earned)} है (${s.days} दिन)।`,
    qRecv: (p, s, m) => `${p} आपको कुल ${m(s.received)} मिले।${s.extra ? ` इसमें ${m(s.extra)} ज़्यादा मिले हैं।` : ''}`,
    qBalance: (sc, s, m, d) => (s.pending ? `दर्ज हिसाब के अनुसार ${sc ? `${sc} ` : ''}${m(s.pending)} बाकी हैं — ${d} के।` : `${sc ? `${sc} ` : ''}कुछ बाकी नहीं है।`)
      + (s.extra ? ` ${m(s.extra)} ज़्यादा मिले हैं।` : ''),
    qBalanceTop: (l) => `मालिक के हिसाब से: ${l}।`,
    qLast: (d, e, a, f) => `आखिरी बार ${/^(आज|कल)$/.test(d) ? d : `${d} को`} ${e} से ${a} मिले${f ? ` — ${f} के काम के` : ''}।`,
    qNoPay: 'अभी कोई भुगतान दर्ज नहीं है।',
    qSummary: (p, s, m) => `${p}: ${s.days} दिन काम, कमाई ${m(s.earned)}, मिले ${m(s.received)}, बाकी ${m(s.pending)}${s.extra ? `, ज़्यादा मिले ${m(s.extra)}` : ''}।`,
    unknownEmp: (n) => `"${n}" नाम का कोई मालिक आपके खाते में दर्ज नहीं है।`,
    noRecords: (p) => `${p} इसका कोई रिकॉर्ड दर्ज नहीं है।`,
    noWork: (p) => `${p} कोई काम दर्ज नहीं है।`,
    noPay: (p) => `${p} पैसे मिलने का कोई रिकॉर्ड नहीं है।`,
  },
  gu: {
    askEmployerWork: 'કોને ત્યાં કામ કર્યું? માલિક કે કોન્ટ્રાક્ટરનું નામ કહો.',
    askEmployerPay: (a) => `આ ${a} કોણે આપ્યા?`,
    askWorkDates: (n) => (n && n > 1 ? `આ ${n} દિવસ કયા હતા? છેલ્લો દિવસ કે તારીખો કહો.` : 'કયા દિવસે કામ કર્યું? આજે, ગઈકાલે કે તારીખ કહો.'),
    askRate: 'રોજની મજૂરી કેટલી નક્કી હતી?',
    askPaid: 'આ કામના પૈસા મળી ગયા કે બાકી છે?',
    askPaidAmount: 'કેટલા પૈસા મળ્યા?',
    askPayDate: 'શું આ પૈસા આજે મળ્યા?',
    askPayDateWhen: 'આ પૈસા કયા દિવસે મળ્યા? ગઈકાલે કે તારીખ કહો.',
    askAmount: 'કેટલા રૂપિયા મળ્યા?',
    askForDates: 'આ કયા દિવસના કામના પૈસા છે? તારીખ કહો.',
    askForDatesAgain: "પૈસા કયા દિવસના કામના છે, એ કહેવું જરૂરી છે. જેમ કે: 'ગઈકાલના', '12 અને 13 તારીખના', કે 'બધા બાકી દિવસોના'.",
    askUnloggedRate: (d) => `${d} નું કામ હજી નોંધાયું નથી. એ કામની રોજની મજૂરી કેટલી હતી? ખબર ન હોય તો 'ખબર નથી' બોલો.`,
    example: { employer: 'જેમ કે: રમેશ', dates: 'જેમ કે: 12 તારીખ, કે ગઈકાલે', rate: 'જેમ કે: 800', paid: "બોલો 'મળી ગયા' કે 'બાકી છે'",
      paidAmount: 'જેમ કે: 500', payDate: "બોલો 'હા' કે તારીખ", amount: 'જેમ કે: 1000 રૂપિયા', forDates: 'જેમ કે: 12 અને 13 તારીખ', unloggedRate: 'જેમ કે: 800' },
    confirmApp: "શું આ બરાબર છે? 'હા' કે 'ના' બોલો.",
    confirmIvr: 'બરાબર હોય તો 1 દબાવો, બદલવા માટે 2 દબાવો.',
    saved: 'થઈ ગયું! તમારો હિસાબ સેવ થઈ ગયો.',
    cancelled: 'ઠીક છે, રદ કર્યું. જ્યારે ઇચ્છો ફરી કહો.',
    notUnderstood: "સમજાયું નહીં. કહો: 'કામ કર્યું', કે 'પૈસા મળ્યા' — અથવા તમારો હિસાબ પૂછો.",
    unsupported: 'હમણાં ફક્ત રોજની મજૂરીનું કામ અને મળેલા પૈસા નોંધાય છે. કહો: કામ કર્યું, કે પૈસા મળ્યા.',
    retry: 'માફ કરશો, સમજાયું નહીં.',
    badDate: 'આ તારીખ બરાબર નથી. આજની કે પહેલાંની કોઈ તારીખ બોલો, જેમ કે 11 ડિસેમ્બર.',
    needed: 'આ વગર નોંધ નહીં થાય. રદ કરું?',
    ivrDigits: { date: 'અથવા તારીખનો અંક દબાવી # દબાવો.', amount: 'અથવા રકમ દબાવી # દબાવો.' },
    changeWhat: "ઠીક છે, શું બદલવું છે? જેમ કે 'તારીખ ગઈકાલની' કે 'મજૂરી 900'. અથવા 'રદ' બોલો.",
    back: 'ઠીક છે, પાછલો સવાલ:',
    work: (e, d, n, r, x) => `${e} ને ત્યાં ${d} — ${dayWord.gu(n)} કામ, રોજના ${r} — કમાણી ${x}.`,
    workPaid: (g, l) => (g ? `મળ્યા ${g}${l ? `, બાકી ${l}` : ''}.` : 'પૈસા હજી બાકી છે.'),
    pay: (e, d, a, f) => `${d} ${e} પાસેથી ${a} મળ્યા${f ? ` — ${f} ના કામ માટે` : ' — કોઈ તારીખ સાથે જોડાયેલા નથી'}.`,
    balanceAfter: (e, p, d, x) => [p ? `${e} પાસેથી હવે ${p} બાકી છે${d ? ` (${d})` : ''}.` : `${e} પાસેથી કંઈ બાકી નથી.`, x ? `${x} વધારે મળ્યા છે.` : ''].join(' ').trim(),
    payNewWork: (d, r) => `${d} નું કામ પણ રોજના ${r} પર ઉમેરાશે.`,
    payUnlinked: (d) => `${d} નું કામ નોંધાયું નથી — એટલા પૈસા અલગ નોંધાશે.`,
    alreadyLogged: (e, d) => `${e} ને ત્યાં ${d} નું કામ પહેલેથી નોંધાયેલું છે, ફરી ઉમેર્યું નથી.`,
    dupPayment: 'આ પૈસા હમણાં જ નોંધાઈ ગયા છે, ફરી ઉમેર્યા નથી.',
    checkAmount: (h, a) => `મેં ${h} સાંભળ્યું.${a ? ` ${h} કે ${a}?` : " શું આ બરાબર છે? 'હા' બોલો અથવા રકમ ફરી કહો."}`,
    moreDays: (n) => ` અને બીજા ${n} દિવસ`,
    receivedLbl: 'મળી ગયા',
    pendingLbl: 'બાકી છે',
    press: (l, n) => `${l} માટે ${n}`,
    newEmp: 'નવા માલિક',
    period: { all: 'અત્યાર સુધી', month: 'આ મહિને', week: 'આ અઠવાડિયે', today: 'આજે', lastMonth: 'ગયા મહિને' },
    at: (e) => `${e} ને ત્યાં`,
    from: (e) => `${e} પાસેથી`,
    qDays: (p, s) => `${p} તમે ${s.days} દિવસ કામ કર્યું — ${s.paidDays} દિવસના પૈસા મળ્યા, ${s.pendingDays + s.partialDays} દિવસના બાકી.`,
    qHoursNA: (p, s) => `હમણાં કલાક નોંધાતા નથી, ફક્ત દિવસ. ${p} ${s.days} દિવસ કામ નોંધાયેલું છે.`,
    qEarn: (p, s, m) => `${p} તમારી કુલ નોંધાયેલી કમાણી ${m(s.earned)} છે (${s.days} દિવસ).`,
    qRecv: (p, s, m) => `${p} તમને કુલ ${m(s.received)} મળ્યા.${s.extra ? ` તેમાં ${m(s.extra)} વધારે મળ્યા છે.` : ''}`,
    qBalance: (sc, s, m, d) => (s.pending ? `નોંધાયેલા હિસાબ મુજબ ${sc ? `${sc} ` : ''}${m(s.pending)} બાકી છે — ${d} ના.` : `${sc ? `${sc} ` : ''}કંઈ બાકી નથી.`)
      + (s.extra ? ` ${m(s.extra)} વધારે મળ્યા છે.` : ''),
    qBalanceTop: (l) => `માલિક મુજબ: ${l}.`,
    qLast: (d, e, a, f) => `છેલ્લે ${/^(આજે|ગઈકાલે)$/.test(d) ? d : `${d} ના રોજ`} ${e} પાસેથી ${a} મળ્યા${f ? ` — ${f} ના કામના` : ''}.`,
    qNoPay: 'હજી કોઈ ચુકવણી નોંધાયેલી નથી.',
    qSummary: (p, s, m) => `${p}: ${s.days} દિવસ કામ, કમાણી ${m(s.earned)}, મળ્યા ${m(s.received)}, બાકી ${m(s.pending)}${s.extra ? `, વધારે મળ્યા ${m(s.extra)}` : ''}.`,
    unknownEmp: (n) => `"${n}" નામના કોઈ માલિક તમારા ખાતામાં નોંધાયેલા નથી.`,
    noRecords: (p) => `${p} આનો કોઈ રેકોર્ડ નોંધાયેલો નથી.`,
    noWork: (p) => `${p} કોઈ કામ નોંધાયેલું નથી.`,
    noPay: (p) => `${p} કોઈ પૈસા મળ્યાની નોંધ નથી.`,
  },
  en: {
    askEmployerWork: "Who did you work for? Tell me the employer or contractor's name.",
    askEmployerPay: (a) => `Who gave you this ${a}?`,
    askWorkDates: (n) => (n && n > 1 ? `Which ${n} days were these? Say the last day or the dates.` : 'Which day did you work? Say today, yesterday or a date.'),
    askRate: 'What daily wage was agreed?',
    askPaid: 'Have you been paid for this work, or is it pending?',
    askPaidAmount: 'How much did you get?',
    askPayDate: 'Did you get this money today?',
    askPayDateWhen: 'Which day did you get this money? Say yesterday or a date.',
    askAmount: 'How much money did you get?',
    askForDates: "Which day's work was this payment for? Say the date.",
    askForDatesAgain: "I need to know which days' work this money is for. e.g. 'yesterday', '12th and 13th', or 'all pending days'.",
    askUnloggedRate: (d) => `No work is logged for ${d} yet. What was the daily wage for that work? If you don't know, say 'don't know'.`,
    example: { employer: 'e.g. Ramesh', dates: 'e.g. the 12th, or yesterday', rate: 'e.g. 800', paid: "Say 'received' or 'pending'",
      paidAmount: 'e.g. 500', payDate: "Say 'yes' or a date", amount: 'e.g. 1000 rupees', forDates: 'e.g. 12th and 13th', unloggedRate: 'e.g. 800' },
    confirmApp: 'Is this correct? Say yes or no.',
    confirmIvr: 'Press 1 to confirm, 2 to change.',
    saved: 'Done! Your record is saved.',
    cancelled: 'Okay, cancelled. Tell me again whenever you like.',
    notUnderstood: "I didn't understand. Say 'I worked', or 'I got paid' — or ask about your account.",
    unsupported: 'Right now only daily-wage work and money received can be recorded. Say: I worked, or I got paid.',
    retry: "Sorry, I didn't catch that.",
    badDate: "That date doesn't look right. Say today or an earlier date, like 11 December.",
    needed: "This can't be recorded without it. Shall I cancel?",
    ivrDigits: { date: 'Or key in the day number, then #.', amount: 'Or key in the amount, then #.' },
    changeWhat: "Okay, what should change? e.g. 'date yesterday' or 'wage 900'. Or say 'cancel'.",
    back: 'Okay, previous question:',
    work: (e, d, n, r, x) => `Work for ${e}, ${d} — ${dayWord.en(n)} at ${r} a day — earnings ${x}.`,
    workPaid: (g, l) => (g ? `Received ${g}${l ? `, pending ${l}` : ''}.` : 'Payment is pending.'),
    pay: (e, d, a, f) => `Received ${a} from ${e} ${d}${f ? ` — for work on ${f}` : ' — not linked to any date'}.`,
    balanceAfter: (e, p, d, x) => [p ? `${e} now owes you ${p}${d ? ` (${d})` : ''}.` : `Nothing is pending with ${e}.`, x ? `${x} extra received.` : ''].join(' ').trim(),
    payNewWork: (d, r) => `Work on ${d} will also be added at ${r} a day.`,
    payUnlinked: (d) => `No work is logged for ${d} — that money will be kept separately.`,
    alreadyLogged: (e, d) => `Work for ${e} on ${d} is already recorded, so it was not added again.`,
    dupPayment: 'This payment was just saved, so it was not added again.',
    checkAmount: (h, a) => `I heard ${h}.${a ? ` ${h} or ${a}?` : " Is that right? Say 'yes' or say the amount again."}`,
    moreDays: (n) => ` and ${n} more day(s)`,
    receivedLbl: 'Received',
    pendingLbl: 'Pending',
    press: (l, n) => `${n} for ${l}`,
    newEmp: 'new employer',
    period: { all: 'So far', month: 'This month', week: 'This week', today: 'Today', lastMonth: 'Last month' },
    at: (e) => `at ${e}`,
    from: (e) => `${e}`,
    qDays: (p, s) => `${p} you worked ${s.days} day(s) — paid for ${s.paidDays}, pending for ${s.pendingDays + s.partialDays}.`,
    qHoursNA: (p, s) => `Hours are not recorded yet, only days. ${p} ${s.days} day(s) of work are recorded.`,
    qEarn: (p, s, m) => `${p} your total recorded earnings are ${m(s.earned)} (${s.days} days).`,
    qRecv: (p, s, m) => `${p} you received ${m(s.received)} in total.${s.extra ? ` That includes ${m(s.extra)} extra.` : ''}`,
    qBalance: (sc, s, m, d) => (s.pending ? `As per your records, ${sc ? `${sc} owes you` : 'you are owed'} ${m(s.pending)} — for ${d}.` : `Nothing is pending${sc ? ` with ${sc}` : ''}.`)
      + (s.extra ? ` ${m(s.extra)} extra received.` : ''),
    qBalanceTop: (l) => `By employer: ${l}.`,
    qLast: (d, e, a, f) => `Your last payment was ${a} from ${e} ${/^(today|yesterday)$/.test(d) ? d : `on ${d}`}${f ? `, for work on ${f}` : ''}.`,
    qNoPay: 'No payment is recorded yet.',
    qSummary: (p, s, m) => `${p}: ${s.days} days worked, earned ${m(s.earned)}, received ${m(s.received)}, pending ${m(s.pending)}${s.extra ? `, extra received ${m(s.extra)}` : ''}.`,
    unknownEmp: (n) => `No employer named "${n}" is recorded in your khata.`,
    noRecords: (p) => `${p} there is no matching record.`,
    noWork: (p) => `${p} no work is recorded.`,
    noPay: (p) => `${p} no money received is recorded.`,
  },
};
