/** How long a pause ends the turn: a full sentence may have pauses in it; an answer ("हाँ", "800", "कल") is short. */
export interface ListenOptions { short?: boolean }
export const silenceMs = (o: ListenOptions = {}) => (o.short ? 1300 : 2000);
