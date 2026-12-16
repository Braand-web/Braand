export const INSPECT_QUERIES: readonly {id: string; title: string; sql: string}[];
export const FORBIDDEN_COLUMNS: readonly string[];
export function validateAggregateQuery(sql: string): string[];
export function formatRows(rows: Record<string, unknown>[], maxRows?: number): string;
