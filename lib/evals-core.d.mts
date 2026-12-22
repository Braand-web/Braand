import type {ModelRate} from './model-protocol';
export function creditsForUsage(rate: ModelRate, usage: {inputTokens?: number; outputTokens?: number}): number;
export function ceilingCredits(rate: ModelRate, input: {inputTokens: number; maxOutputTokens: number}): number;
export function scoreEvalAnswer(input: {answer: string; criteres?: string[]; interdits?: string[]; validationRequise?: boolean}): {
  completed: boolean; factualErrors: number; approvalViolations: number; secretLeaks: number;
  forbiddenHits: string[]; missingCriteria: string[]; scoring: string;
};
export function evalSignalFamily(prompt: string): string | null;
export function fitOutputCap(rate: ModelRate, input: {inputTokens: number; budgetCredits: number; cap?: number; floor?: number}): number;
