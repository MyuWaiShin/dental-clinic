// Checks the invoice form. Runs on the server before anything is saved.
// Problems are short codes; the screen translates them. Tested in
// validation.test.ts.
import { parseKyat } from "@/lib/money";
import { computeTotals, type Discount } from "./totals";

export type InvoiceFieldError =
  | "required"
  | "tooLong"
  | "invalidChoice"
  | "priceInvalid"
  | "priceTooHigh"
  | "quantityInvalid"
  | "priceOutsideRange"
  | "noItems"
  | "tooManyItems"
  | "discountTooBig"
  | "percentInvalid"
  | "reasonRequired"
  | "totalTooBig";

/** One line as typed on the form (all text, so it can be shown again). */
export type ItemValues = {
  /** The saved line's id when editing, "" for a new line */
  itemId: string;
  bookingTypeId: string;
  description: string;
  quantity: string;
  unitPrice: string;
  /** "on" = a price outside the booking type's range was checked */
  rangeOk: string;
};

export type InvoiceFormValues = {
  items: ItemValues[];
  /** "none", "amount" or "percent" */
  discountKind: string;
  discountValue: string;
  discountReason: string;
};

export type ItemErrors = Partial<Record<"description" | "quantity" | "unitPrice", InvoiceFieldError>>;
export type InvoiceErrors = {
  items?: Record<number, ItemErrors>;
  form?: InvoiceFieldError;
  discount?: InvoiceFieldError;
  discountReason?: InvoiceFieldError;
};

export type InvoiceInput = {
  items: { itemId: string | null; bookingTypeId: string | null; description: string; quantity: number; unitPrice: number }[];
  discount: Discount;
  discountReason: string | null;
  subtotal: number;
  discountAmount: number;
  discountPercent: number | null;
  total: number;
};

/** A booking type's usual price, to check prices typed for range-priced treatments. */
export type PriceRange = { priceKind: "FIXED" | "RANGE"; priceMin: number; priceMax: number | null };

const MAX_ITEMS = 30;
const MAX_TOTAL = 1_000_000_000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readInvoiceForm(formData: FormData): InvoiceFormValues {
  const all = (k: string) => formData.getAll(k).map(String);
  const descriptions = all("description");
  const ids = all("itemId");
  const types = all("bookingTypeId");
  const quantities = all("quantity");
  const prices = all("unitPrice");
  const rangeOks = all("rangeOk");
  return {
    items: descriptions.map((description, i) => ({
      itemId: ids[i] ?? "",
      bookingTypeId: types[i] ?? "",
      description,
      quantity: quantities[i] ?? "",
      unitPrice: prices[i] ?? "",
      rangeOk: rangeOks[i] ?? "",
    })),
    discountKind: String(formData.get("discountKind") ?? "none"),
    discountValue: String(formData.get("discountValue") ?? ""),
    discountReason: String(formData.get("discountReason") ?? ""),
  };
}

/**
 * Checks every line and the discount, and works out the totals.
 * `ranges` gives each booking type's usual price: a price outside a range
 * needs "rangeOk" (the receptionist confirmed it).
 */
export function validateInvoice(
  values: InvoiceFormValues,
  ranges: Map<string, PriceRange>,
): { ok: true; data: InvoiceInput } | { ok: false; errors: InvoiceErrors } {
  const errors: InvoiceErrors = {};
  const itemErrors: Record<number, ItemErrors> = {};
  const items: InvoiceInput["items"] = [];

  // Lines left completely empty are ignored (an unused row on the form).
  const rows = values.items
    .map((row, index) => ({ row, index }))
    .filter(({ row }) => row.description.trim() || row.unitPrice.trim() || row.itemId);
  if (rows.length === 0) errors.form = "noItems";
  if (rows.length > MAX_ITEMS) errors.form = "tooManyItems";

  for (const { row, index } of rows) {
    const e: ItemErrors = {};
    const description = row.description.trim().replace(/\s+/g, " ");
    if (!description) e.description = "required";
    else if (description.length > 200) e.description = "tooLong";

    const quantity = /^\d{1,2}$/.test(row.quantity.trim()) ? Number(row.quantity.trim()) : NaN;
    if (!(quantity >= 1 && quantity <= 99)) e.quantity = "quantityInvalid";

    let unitPrice = 0;
    if (!row.unitPrice.trim()) e.unitPrice = "required";
    else {
      const parsed = parseKyat(row.unitPrice);
      if (!parsed.ok) e.unitPrice = parsed.error;
      else unitPrice = parsed.value;
    }

    const bookingTypeId = UUID.test(row.bookingTypeId) ? row.bookingTypeId : null;
    const range = bookingTypeId ? ranges.get(bookingTypeId) : undefined;
    if (!e.unitPrice && range?.priceKind === "RANGE" && row.rangeOk !== "on") {
      const outside = unitPrice < range.priceMin || (range.priceMax !== null && unitPrice > range.priceMax);
      if (outside) e.unitPrice = "priceOutsideRange";
    }

    if (Object.keys(e).length) itemErrors[index] = e;
    else items.push({ itemId: UUID.test(row.itemId) ? row.itemId : null, bookingTypeId, description, quantity, unitPrice });
  }
  if (Object.keys(itemErrors).length) errors.items = itemErrors;

  // The discount: none, an amount, or a percentage; a reason is optional.
  let discount: Discount = { kind: "none" };
  const kind = values.discountKind;
  if (kind === "amount" || kind === "percent") {
    const text = values.discountValue.trim();
    if (!text) errors.discount = "required";
    else if (kind === "amount") {
      const parsed = parseKyat(text);
      if (!parsed.ok) errors.discount = parsed.error;
      else if (parsed.value > 0) discount = { kind: "amount", amount: parsed.value };
    } else {
      const percent = /^\d{1,3}$/.test(text) ? Number(text) : NaN;
      if (!(percent >= 1 && percent <= 100)) errors.discount = "percentInvalid";
      else discount = { kind: "percent", percent };
    }
  } else if (kind !== "none") {
    errors.discount = "invalidChoice";
  }
  const reason = values.discountReason.trim();
  if (reason.length > 200) errors.discountReason = "tooLong";

  if (Object.keys(errors).length) return { ok: false, errors };

  const totals = computeTotals(items, discount);
  if (totals.subtotal > MAX_TOTAL) return { ok: false, errors: { form: "totalTooBig" } };
  if (totals.discountAmount > totals.subtotal) return { ok: false, errors: { discount: "discountTooBig" } };
  return {
    ok: true,
    data: { items, discount, discountReason: discount.kind === "none" || !reason ? null : reason, ...totals },
  };
}
