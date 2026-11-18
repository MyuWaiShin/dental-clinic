// Myanmar phone numbers.
// People type them many ways: "09 123 456 789", "+959123456789", "959-123-456789".
// We store ONE form: 09 followed by 7 to 9 digits, e.g. "09123456789".
// (The database refuses anything else; see the patients migration.)

const STORED_FORMAT = /^09\d{7,9}$/;

/** Returns the phone in stored form (09…), or null if it isn't a valid Myanmar number. */
export function normalizeMyanmarPhone(input: string): string | null {
  // Remove spaces, dashes, dots and brackets.
  let digits = input.trim().replace(/[\s\-.()]/g, "");
  if (digits.startsWith("+959")) digits = "09" + digits.slice(4);
  else if (digits.startsWith("959")) digits = "09" + digits.slice(3);
  return STORED_FORMAT.test(digits) ? digits : null;
}

/** For searching: turns what was typed into the start of a stored number, if it looks like one. */
export function phoneSearchPrefix(input: string): string | null {
  let digits = input.trim().replace(/[\s\-.()]/g, "");
  if (!/^\+?\d{3,}$/.test(digits)) return null;
  if (digits.startsWith("+959")) digits = "09" + digits.slice(4);
  else if (digits.startsWith("959")) digits = "09" + digits.slice(3);
  return digits;
}

/** A stored number (09…) as a "call" link: tel:+959… works on phones and calling apps. */
export function phoneCallHref(stored: string): string {
  return `tel:+95${stored.slice(1)}`;
}
