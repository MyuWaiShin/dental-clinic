// Formats a date while it is being typed, so nobody has to type the "/":
//   "11112002"   → "11/11/2002"
//   "1111"       → "11/11"
//   "1/2/2026"   → "1/2/2026"   (typing the "/" yourself still works)
//   "11-11-2002" → "11/11/2002" ("-" and "." become "/")
// Day and month take at most 2 digits, the year 4; a full part moves on to
// the next one by itself. Letters and anything after the year are dropped.

const MAX = [2, 2, 4];

export function formatDateTyping(raw: string): string {
  const parts: string[] = [""];
  for (const ch of raw) {
    const i = parts.length - 1;
    if (/\d/.test(ch)) {
      if (parts[i].length === MAX[i]) {
        if (i === 2) break; // the year is complete
        parts.push(ch);
      } else {
        parts[i] += ch;
      }
    } else if (/[/.\-\s]/.test(ch) && parts[i].length > 0 && i < 2) {
      parts.push("");
    }
  }
  return parts.join("/");
}
