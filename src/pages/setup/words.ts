const MANY: Record<string, string> = { party: 'parties' };

/** "1 item", "17 items", "2 parties" */
export const countOf = (n: number, one: string): string =>
  `${n.toLocaleString('en-IN')} ${n === 1 ? one : (MANY[one] ?? `${one}s`)}`;

/** "5 items have", "1 item has" */
export const have = (n: number): string => (n === 1 ? 'has' : 'have');
