// How a booking type's price is shown: one price, a range, or "from".
// Returns which translation to use and its values, so the words stay in the
// translation files ("25,000 MMK", "1,500,000 – 4,000,000 MMK", "From 3,000,000 MMK").
import { formatKyat } from "@/lib/money";

export type PriceInfo = { priceKind: "FIXED" | "RANGE"; priceMin: number; priceMax: number | null };

export function priceText(p: PriceInfo):
  | { key: "amount"; values: { amount: string } }
  | { key: "amountRange"; values: { min: string; max: string } }
  | { key: "amountFrom"; values: { min: string } } {
  if (p.priceKind === "FIXED") return { key: "amount", values: { amount: formatKyat(p.priceMin) } };
  if (p.priceMax !== null) {
    return { key: "amountRange", values: { min: formatKyat(p.priceMin), max: formatKyat(p.priceMax) } };
  }
  return { key: "amountFrom", values: { min: formatKyat(p.priceMin) } };
}
