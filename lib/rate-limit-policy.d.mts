export const RATE_LIMITS: Readonly<Record<string, Readonly<{userMax: number; ipMax: number; periodMs: number}>>>;
export function rateLimitRule(category: string): {userMax: number; ipMax: number; periodMs: number};
export function rateLimitSlot(now: number, periodMs: number): {slot: number; expiresAt: number; retryAfterMs: number};
export function clientIp(headers: Headers): string | null;
