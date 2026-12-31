// Neurons a day for this site, out of the 10,000 free ones of the whole account. AI_DAILY_NEURONS can only lower it: the table refuses more than 9,000.
// Zero switches the model off; what is no number counts as zero.
export const dayCap = env => { const n = Number(env.AI_DAILY_NEURONS ?? 9000); return n > 0 ? Math.min(9000, n) : 0; };
export const iso = (ms = Date.now()) => new Date(ms).toISOString();
