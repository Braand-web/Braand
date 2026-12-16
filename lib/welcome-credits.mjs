// One grant per verified account; amounts use the wallet's hundredth-credit unit.
export const WELCOME_CREDITS = 15;
export const WELCOME_DAYS = 7;
export const WELCOME_UNITS = WELCOME_CREDITS * 100;
export const WELCOME_TTL = WELCOME_DAYS * 86400000;
// B-04 optional global daily cap for the welcome grant, set by the
// FREE_DAILY_CREDITS var (units = credits * 100). When the var is unset
// (production today) the grant is unlimited: every signup gets the promised
// 15 credits, with no daily budget.
export function welcomeDailyCapUnits(freeDailyCredits) {
  if (freeDailyCredits === undefined || freeDailyCredits === null || freeDailyCredits === '') return Infinity;
  return Math.floor(Number(freeDailyCredits) * 100);
}
