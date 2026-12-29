export type Anchor = { quote: string; start: number; end: number };

/** Exact-match anchor lookup. Returns null when the quote is not found. */
export function findAnchor(source: string, quote: string): Anchor | null {
  if (!quote || quote.trim().length === 0) return null;
  const start = source.indexOf(quote);
  if (start === -1) return null;
  return { quote, start, end: start + quote.length };
}

export function anchorIsValid(source: string, anchor: Anchor | null): boolean {
  if (!anchor) return false;
  if (!source) return false;
  return source.slice(anchor.start, anchor.end) === anchor.quote;
}
