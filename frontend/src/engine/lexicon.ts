import type { L10n } from '../types';

// Vocabulary for intent detection (normalised: ँ→ं, nukta removed, lowercase).
const set = (...w: string[]) => new Set(w);

export const CURRENCY = set('₹', 'रुपये', 'रुपए', 'रुपया', 'रूपये', 'रूपए', 'रुपैया', 'रु', 'rs', 'rupees', 'rupee',
  'rupaye', 'rupay', 'rupiya', 'rupiye', 'inr', 'રૂપિયા', 'રૂપિયો', 'રૂ', 'રૂપિયાની', 'रुपयों');

export type UnitCat = 'day' | 'hour' | 'shift' | 'piece';
export const UNIT_WORDS: Record<UnitCat, Set<string>> = {
  day: set('दिन', 'दिनों', 'दिनो', 'day', 'days', 'डे', 'દિવસ', 'દિવસના', 'દિવસની', 'દિવસનો', 'ડે'),
  hour: set('घंटे', 'घंटा', 'घंटों', 'घंटो', 'hour', 'hours', 'hrs', 'hr', 'कलाक', 'કલાક', 'કલાકના', 'કલાકની', 'ઘંટા'),
  shift: set('शिफ्ट', 'shift', 'shifts', 'શિફ્ટ', 'પાળી', 'पाली'),
  piece: set('पीस', 'नग', 'बोरी', 'बोरियां', 'बोरियों', 'piece', 'pieces', 'pcs', 'units', 'unit', 'bags', 'bag',
    'boxes', 'box', 'પીસ', 'નંગ', 'બોરી', 'ટુકડા', 'साडी', 'साडियां', 'સાડી', 'सूट', 'पेटी'),
};
export const unitOf = (t: string): UnitCat | undefined =>
  (Object.keys(UNIT_WORDS) as UnitCat[]).find((k) => UNIT_WORDS[k].has(t));

// Words implying a per-unit rate ("रोज के 800", "800 per day").
export const RATE_MARKERS = set('रोज', 'रोजाना', 'रोजका', 'प्रतिदिन', 'प्रति', 'हर', 'दिहाडी', 'दिहाड़ी', 'तय', 'रेट', 'दर',
  'rate', 'per', 'daily', 'hourly', 'wage', 'wages', 'agreed', 'a', 'an', 'each', 'dihadi', 'roz', 'roj',
  'દરરોજ', 'રોજ', 'રોજના', 'રોજની', 'રોજનો', 'નક્કી', 'ભાવ', 'દર', 'રેટ', 'દહાડી', 'કલાકના', 'દિવસના', 'પ્રતિ');
export const DAY_RATE_HINT = set('रोज', 'रोजाना', 'प्रतिदिन', 'दिहाडी', 'दिहाड़ी', 'daily', 'dihadi', 'roz', 'roj',
  'દરરોજ', 'રોજ', 'રોજના', 'રોજની', 'રોજનો', 'દહાડી');
export const PER_LINK = set('के', 'का', 'की', 'ના', 'નો', 'ની', 'per', 'a', 'an', 'each', 'प्रति', 'પ્રતિ');

export const WORK_WORDS = set('काम', 'किया', 'की', 'करी', 'मजदूरी', 'दिहाडी', 'ड्यूटी', 'नौकरी', 'लेबर', 'work', 'worked',
  'working', 'duty', 'job', 'labour', 'labor', 'kaam', 'kiya', 'કામ', 'કર્યું', 'કર્યો', 'કર્યા', 'કરી', 'મજૂરી', 'નોકરી', 'ડ્યુટી');
export const STRONG_WORK = set('काम', 'मजदूरी', 'दिहाडी', 'ड्यूटी', 'नौकरी', 'work', 'worked', 'working', 'duty',
  'labour', 'kaam', 'કામ', 'મજૂરી', 'નોકરી', 'ડ્યુટી', 'किया', 'કર્યું');
export const PAY_WORDS = set('मिले', 'मिला', 'मिली', 'मिल', 'दिए', 'दिये', 'दिया', 'दी', 'भुगतान', 'पेमेंट', 'जमा', 'चुकाए',
  'payment', 'paid', 'received', 'got', 'gave', 'given', 'pay', 'mile', 'mila', 'diye', 'મળ્યા', 'મળ્યો', 'મળી', 'મળ્યું',
  'આપ્યા', 'આપ્યો', 'આપી', 'ચૂકવ્યા', 'પેમેન્ટ', 'ચુકવણી');
export const ADVANCE_WORDS = set('एडवांस', 'अग्रिम', 'उधार', 'पेशगी', 'advance', 'એડવાન્સ', 'ઉપાડ', 'ઉધાર');
export const DEDUCTION_WORDS = set('कटौती', 'काटे', 'काट', 'कटे', 'काटा', 'काटी', 'deduct', 'deducted', 'deduction', 'cut',
  'કાપ્યા', 'કપાત', 'કાપી', 'કપાયા');
export const TOTAL_WORDS = set('बने', 'बनते', 'बना', 'कमाए', 'कमाया', 'earned', 'total', 'कुल', 'કમાયા', 'બન્યા', 'કુલ');

export const QUESTION_WORDS = set('कितना', 'कितने', 'कितनी', 'क्या', 'कब', 'बताओ', 'बताइए', 'बताइये', 'बताना', 'बताएं',
  'बताओं', 'kitna', 'kitne', 'kitni', 'batao', 'how', 'what', 'when', 'show', 'tell', 'કેટલા', 'કેટલું', 'કેટલી',
  'કેટલો', 'ક્યારે', 'શું', 'બતાવો', 'કહો', 'જણાવો');

export const YES_WORDS = set('हां', 'हा', 'हंजी', 'सही', 'ठीक', 'ओके', 'बिलकुल', 'बिल्कुल', 'yes', 'yeah', 'yep', 'ok',
  'okay', 'correct', 'right', 'haan', 'han', 'ha', 'sahi', 'હા', 'હાં', 'બરાબર', 'સાચું', 'ચાલશે', 'confirm');
export const NO_WORDS = set('नहीं', 'नही', 'ना', 'गलत', 'मत', 'रद्द', 'no', 'nope', 'wrong', 'cancel', 'nahi', 'nahin',
  'ના', 'નહીં', 'નહિ', 'ખોટું', 'રદ');

export const TITLES = set('जी', 'भाई', 'सेठ', 'साहब', 'बाबू', 'मैडम', 'दीदी', 'मैम', 'ji', 'bhai', 'seth', 'sir', 'madam',
  'saab', 'ભાઈ', 'શેઠ', 'બેન', 'સાહેબ', 'જી', 'મેડમ');

export const STOP = set('आज', 'कल', 'परसों', 'मैं', 'मैंने', 'मुझे', 'मेरा', 'मेरे', 'मेरी', 'हम', 'हमने', 'उस', 'इस', 'उन्होंने',
  'उसने', 'किस', 'किसने', 'किसके', 'किसी', 'कौन', 'कितने', 'कितना', 'कितनी', 'दिन', 'दिनों', 'महीने', 'महीना', 'हफ्ते',
  'हफ्ता', 'सप्ताह', 'घंटे', 'काम', 'पैसे', 'पैसा', 'पहले', 'बाद', 'अब', 'तब', 'कब', 'सब', 'सबसे', 'रोज', 'आप', 'आपने',
  'भी', 'और', 'तो', 'ही', 'कुल', 'पिछली', 'पिछले', 'बार', 'मुझसे', 'उनसे', 'जिस', 'कहां', 'यहां', 'वहां', 'शिफ्ट',
  'today', 'yesterday', 'i', 'me', 'my', 'the', 'a', 'an', 'work', 'worked', 'day', 'days', 'money', 'site', 'him',
  'her', 'them', 'it', 'this', 'that', 'last', 'week', 'month', 'hours', 'and', 'also', 'how', 'much', 'many', 'what',
  'home', 'house', 'cash', 'per', 'aaj', 'kal', 'mujhe', 'maine',
  'આજે', 'કાલે', 'ગઈકાલે', 'મેં', 'મને', 'મારા', 'હું', 'અમે', 'તેણે', 'કોણે', 'કોને', 'કામ', 'દિવસ', 'પૈસા', 'આ', 'તે',
  'પણ', 'અને', 'કેટલા', 'કેટલું', 'મહિને', 'અઠવાડિયે', 'છેલ્લે', 'છેલ્લી', 'વાર', 'કુલ', 'રોજ', 'પાસેથી');

export const CASH = set('नकद', 'कैश', 'cash', 'नगद', 'રોકડા', 'રોકડ', 'કેશ');
export const UPI = set('upi', 'यूपीआई', 'फोनपे', 'phonepe', 'gpay', 'paytm', 'पेटीएम', 'गूगलपे', 'ऑनलाइन', 'online',
  'ઓનલાઇન', 'યુપીઆઈ', 'ફોનપે');
export const BANK = set('बैंक', 'bank', 'खाते', 'account', 'બેંક', 'ખાતામાં', 'चेक', 'cheque');

export const WORK_TYPES: [string[], L10n][] = [
  [['चिनाई', 'चुनाई', 'masonry', 'ચણતર'], { hi: 'चिनाई', gu: 'ચણતર', en: 'Masonry' }],
  [['प्लास्टर', 'plaster', 'પ્લાસ્ટર'], { hi: 'प्लास्टर', gu: 'પ્લાસ્ટર', en: 'Plastering' }],
  [['पेंट', 'पुताई', 'paint', 'painting', 'પેઇન્ટ'], { hi: 'पुताई/पेंट', gu: 'રંગકામ', en: 'Painting' }],
  [['लोडिंग', 'उतराई', 'चढाई', 'loading', 'unloading', 'લોડિંગ'], { hi: 'लोडिंग', gu: 'લોડિંગ', en: 'Loading' }],
  [['सफाई', 'झाडू', 'पोछा', 'cleaning', 'સફાઈ'], { hi: 'सफाई', gu: 'સફાઈ', en: 'Cleaning' }],
  [['खाना', 'रसोई', 'cooking', 'રસોઈ'], { hi: 'खाना बनाना', gu: 'રસોઈ', en: 'Cooking' }],
  [['बर्तन', 'dishes', 'વાસણ'], { hi: 'बर्तन', gu: 'વાસણ', en: 'Dishes' }],
  [['कपडे', 'प्रेस', 'ironing', 'laundry', 'કપડાં', 'ઇસ્ત્રી'], { hi: 'कपड़े/प्रेस', gu: 'કપડાં/ઇસ્ત્રી', en: 'Laundry/Ironing' }],
  [['खेत', 'खेती', 'कटाई', 'farm', 'harvest', 'ખેતર', 'કાપણી'], { hi: 'खेती', gu: 'ખેતી', en: 'Farm work' }],
  [['सिलाई', 'stitching', 'tailoring', 'સિલાઈ'], { hi: 'सिलाई', gu: 'સિલાઈ', en: 'Stitching' }],
  [['कढाई', 'embroidery', 'ભરતકામ', 'એમ્બ્રોઇડરી'], { hi: 'कढ़ाई', gu: 'ભરતકામ', en: 'Embroidery' }],
  [['पैकिंग', 'packing', 'પેકિંગ'], { hi: 'पैकिंग', gu: 'પેકિંગ', en: 'Packing' }],
  [['वेटर', 'कैटरिंग', 'waiter', 'catering', 'કેટરિંગ'], { hi: 'कैटरिंग', gu: 'કેટરિંગ', en: 'Catering' }],
];
