// B-31/B-32: every provider cost lands in provider_usage with a number, so
// the admin margin stops excluding media, browser and connector spend.
// Estimates use the approved ceiling (never below the real charge on the
// bounded inputs) and are labelled 'estimated', distinct from 'complete'.
export const estimatedCostXaf = ceilingXaf =>
  Number.isFinite(ceilingXaf) && ceilingXaf > 0 ? Math.ceil(ceilingXaf) : null;
/** Composio Instant charge: micro-USD -> XAF at the configured rate. */
export const microsToXaf = (micros, usdXaf) =>
  Number.isSafeInteger(micros) && micros >= 0 && Number.isFinite(usdXaf) && usdXaf > 0
    ? Math.ceil(micros / 1_000_000 * usdXaf) : null;
/** Browser credit units (100 units = 1 credit = 4 XAF) -> XAF cost. */
export const browserUnitsToXaf = units =>
  Number.isSafeInteger(units) && units >= 0 ? Math.ceil(units * 4 / 100) : null;

export const COST_ALERT_DAILY_XAF_DEFAULT = 50_000;
export const SIGNUP_ALERT_DAILY_DEFAULT = 100;
const threshold = (value, fallback) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : fallback;
};
/**
 * Pure threshold evaluation (simulated in tests): returns the alerts to
 * raise for the last 24 h of provider cost and signups.
 */
export function evaluateCostAlerts({costXaf24h = 0, signups24h = 0, config = {}} = {}) {
  const alerts = [];
  const costLimit = threshold(config.COST_ALERT_DAILY_XAF, COST_ALERT_DAILY_XAF_DEFAULT);
  if (Number.isFinite(costXaf24h) && costXaf24h >= costLimit)
    alerts.push({category: 'provider_cost_threshold', value: Math.round(costXaf24h), limit: costLimit});
  const signupLimit = threshold(config.SIGNUP_ALERT_DAILY, SIGNUP_ALERT_DAILY_DEFAULT);
  if (Number.isSafeInteger(signups24h) && signups24h >= signupLimit)
    alerts.push({category: 'signup_threshold', value: signups24h, limit: signupLimit});
  return alerts;
}
