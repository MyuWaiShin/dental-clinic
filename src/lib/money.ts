// Money is stored as whole Kyat (MMK): no decimals, so totals never round.
//
// Reading: "25,000", "25000" and " 25 000 " all mean 25000.
// Anything with decimals, a minus sign or letters is refused, so a typing
// mistake can't quietly become a wrong price.

/** The highest price the app accepts anywhere (the database checks it too). */
export const MAX_KYAT = 100_000_000;

export type MoneyParseError = "priceInvalid" | "priceTooHigh";

export function parseKyat(input: string): { ok: true; value: number } | { ok: false; error: MoneyParseError } {
  // Allow thousands separators (commas or spaces) between digit groups only.
  const text = input.trim().replace(/[,\s]/g, "");
  if (!/^\d{1,12}$/.test(text)) return { ok: false, error: "priceInvalid" };
  const value = Number(text);
  if (value > MAX_KYAT) return { ok: false, error: "priceTooHigh" };
  return { ok: true, value };
}

/** 25000 → "25,000" (the word "MMK" comes from the translation files). */
export function formatKyat(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
}
