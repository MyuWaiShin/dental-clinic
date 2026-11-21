// Remembering where a page was opened from, so its "← back" link (and Done)
// lead back there. For now only the Today screen: links from it add
// ?from=today, and the pages opened from it pass that on to the next page
// (e.g. Today → appointment → invoice), so "back" still means Today.
// No server-only code: the invoice form in the browser uses it too.

export type From = "today";

/** Reads ?from=… (anything unknown is ignored). */
export function readFrom(value: unknown): From | null {
  return value === "today" ? "today" : null;
}

/** Adds ?from=… (or &from=…) to an address, when there is one to pass on. */
export function withFrom(href: string, from: From | null): string {
  if (!from) return href;
  return `${href}${href.includes("?") ? "&" : "?"}from=${from}`;
}
