// Neurons a day for this site, out of the 10,000 free ones of the whole account. AI_DAILY_NEURONS can only lower it: the table refuses more than 9,000.
export const dayCap = env => Math.min(9000, Number(env.AI_DAILY_NEURONS) || 9000);
export const iso = (ms = Date.now()) => new Date(ms).toISOString();
