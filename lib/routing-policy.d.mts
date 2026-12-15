export const ESCALATION_APPROVAL_CREDITS: number;
export const ESCALATION_APPROVAL_TTL_MS: number;
export function brainOf(modelKey: string): 'rapide' | 'puissant' | 'autre';
export function routingRule(input?: {
  policy?: string; task?: string; tier?: string;
  escalation?: {reason: string}; modelKey?: string;
}): string;
export function escalationNeedsApproval(input?: {
  policy?: string; modelKey?: string; estimatedUnits?: number; thresholdCredits?: number;
}): boolean;
export function routingJournalEntry(input?: Record<string, unknown>): {
  brain: string; modelKey: string | null; task: string | null; tier: string | null;
  rule: string; escalationReason: string | null; inputEstimate: number | null;
  estimatedUnits: number | null; approvalRequired: boolean;
};
