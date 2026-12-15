export const CREDIT_RESULT_ESTIMATES: Readonly<{currentRequest:number;document:number;heavyLoop:number;puissantEscalation:number}>;
export function creditsToResults(credits:number):{currentRequests:number;documents:number;heavyLoops:number};
export function creditResultsLabel(credits:number):string;
