export type Lang = 'hi' | 'gu' | 'en';
export type L10n = Record<Lang, string>;
export type Arrangement = 'daily' | 'half_day' | 'hourly' | 'shift' | 'piece';
export type RecordKind = 'work' | 'payment' | 'advance' | 'deduction';
export type PayKind = Exclude<RecordKind, 'work'>;
export type Method = 'cash' | 'upi' | 'bank';

export interface Worker {
  id: string;
  name: L10n;
  occupation: L10n;
  place: L10n;
  phone: string;
}

export interface Employer {
  id: string;
  workerId: string;
  name: string;
  names?: Partial<L10n>;
  aliases: string[];
}

export interface WorkDetails {
  arrangement: Arrangement;
  quantity: number;
  rate: number;
  workType?: string;
  location?: string;
}

// How much of a payment was applied to one workday. Stored when the payment is saved and never recomputed.
export interface Allocation {
  workdayId: string;
  amount: number;
  at: string;
}

export interface KhataRecord {
  id: string;
  workerId: string;
  employerId: string | null;
  kind: RecordKind;
  date: string;
  amount: number;
  work?: WorkDetails;
  method?: Method;
  forDates?: string[];
  // Payments only: fixed at save time (PRODUCT.md §7–8).
  allocations?: Allocation[];
  unlinked?: number;
  extra?: number;
  unloggedDates?: string[];
  note?: string;
  source: 'app' | 'ivr' | 'demo';
  createdAt: string;
}

export interface AppState {
  workers: Worker[];
  employers: Employer[];
  records: KhataRecord[];
  schema?: number;
  updatedAt?: string;
}
