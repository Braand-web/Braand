export const SUPPORT_CATEGORIES: readonly {id: string; label: string; urgent: boolean}[];
export const SUPPORT_SLA: Readonly<{firstResponseBusinessDays: Readonly<{urgent: number; normal: number}>; refundDecisionBusinessDays: number; label: string}>;
export function supportCategory(id: string): {id: string; label: string; urgent: boolean} | null;
export function addBusinessDays(fromMs: number, days: number): number;
export function firstResponseDueAt(categoryId: string, fromMs?: number): number;
