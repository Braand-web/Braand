// One grant per verified account; amounts use the wallet's hundredth-credit unit.
export const WELCOME_CREDITS = 15;
export const WELCOME_DAYS = 7;
export const WELCOME_UNITS = WELCOME_CREDITS * 100;
export const WELCOME_TTL = WELCOME_DAYS * 86400000;
// B-04 global daily cap for the automatic signup grant. FREE_DAILY_CREDITS
// raises the budget; when it is unset/zero (production today) a floor of
// 100 signups/day keeps the promised 15 welcome credits working while
// bounding multi-account abuse to a known daily cost.
export const WELCOME_DAILY_FLOOR_UNITS = WELCOME_UNITS * 100;
export function welcomeDailyCapUnits(freeDailyCredits) {
  const configured = Math.floor(Number(freeDailyCredits || 0) * 100);
  return Math.max(configured, WELCOME_DAILY_FLOOR_UNITS);
}
