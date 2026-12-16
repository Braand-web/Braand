export type GuidedStatus = 'waiting' | 'connected' | 'expired' | 'failed' | 'resumed';
export type GuidedProvider = 'github' | 'composio';
export type GuidedEvent =
  | 'provider_connected' | 'expired' | 'access_denied' | 'provider_failed'
  | 'authorization_pending' | 'slow_down' | 'regenerate' | 'claim_resume';

export const GUIDED_STATUSES: readonly GuidedStatus[];
export const MIN_POLL_INTERVAL_SECONDS: number;
export const MAX_POLL_INTERVAL_SECONDS: number;
export const SLOW_DOWN_STEP_SECONDS: number;
export const MAX_POLL_ATTEMPTS: number;
export const COMPOSIO_PENDING_TTL_MS: number;
export const GITHUB_PENDING_TTL_MS: number;
export const GUIDED_PROVIDERS: Readonly<Record<GuidedProvider, Readonly<{id: GuidedProvider; label: string; flow: string; note: string}>>>;
export const KNOWN_COMPOSIO_TOOLKITS: Readonly<Record<string, string>>;

export function isGuidedStatus(value: unknown): value is GuidedStatus;
export function providerLabel(provider?: string | null, toolkit?: string | null): string;
export function validatePendingConnectionInput(input: unknown):
  | {ok: true; value: {provider: GuidedProvider; toolkit: string; reason: string; resumePrompt: string; conversationId: string}}
  | {ok: false; code: string; field: string | null; message: string};
export function nextGuidedStatus(status: string, event: GuidedEvent): GuidedStatus | null;
export function canTransition(status: string, event: GuidedEvent): boolean;
export function canRegenerate(status: string): boolean;
export function claimResumeTransition(status: string):
  {ok: boolean; from: string; to: string; deliverResumePrompt: boolean; reason?: string};
export function isExpiredAt(expiresAt: unknown, now: number): boolean;
export function effectiveGuidedStatus(row: {status?: string; expiresAt?: number | null; expires_at?: number | null} | null | undefined, now?: number): GuidedStatus;
export function clampPollIntervalSeconds(value: unknown): number;
export function nextPollIntervalSeconds(currentSeconds: unknown, outcome: string): number;
export function pollDecision(input?: {
  status?: string; now?: number; expiresAt?: number | null; lastPolledAt?: number | null;
  intervalSeconds?: number; attempts?: number; maxAttempts?: number;
}): {shouldPoll: boolean; reason: string; retryAfterSeconds: number | null; intervalSeconds: number; effectiveStatus: GuidedStatus};
export function classifyGithubDevicePoll(payload: unknown):
  {outcome: 'connected' | 'pending' | 'slow_down' | 'expired' | 'denied' | 'failed'; error: string | null; scope?: string};
export function classifyComposioDiagnosis(diagnosis: unknown, toolkit: string):
  {outcome: 'connected' | 'waiting'; status: string};
export function buildResumeMessage(input?: {provider?: string; toolkit?: string; reason?: string; resumePrompt?: string}): string;
export function defaultResumePrompt(input?: {provider?: string; toolkit?: string; reason?: string}): string;
export function guidedConnectionNotice(input?: {provider?: string; toolkit?: string}): string;
export type PublicPendingConnection = {
  pendingId: string | null; provider: string | null; toolkit: string | null; label: string;
  conversationId: string | null; reason: string; status: string | null; userCode: string | null;
  verificationUrl: string | null; expiresAt: number | null; pollIntervalSeconds: number;
  attempts: number; createdAt: number | null; updatedAt: number | null;
  completedAt: number | null; resumedAt: number | null;
};
export function publicPendingConnection(row: Record<string, unknown> | null | undefined): PublicPendingConnection | null;
export function isSafeVerificationUrl(value: unknown): boolean;
export function isGithubUserCode(value: unknown): boolean;
