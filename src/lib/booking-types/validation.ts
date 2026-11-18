// Checks the booking-type form. Runs on the server before anything is saved.
// Problems are short codes; the screen translates them.
import { isBookingTypeColor } from "@/lib/dentists/colors";
import { parseKyat } from "@/lib/money";
import { isDurationChoice } from "./durations";

export type BookingTypeFieldError =
  | "required"
  | "tooLong"
  | "invalidChoice"
  | "nameTaken"
  | "priceInvalid"
  | "priceTooHigh"
  | "priceMaxNotAbove"
  | "chooseDentist";

export type BookingTypeField =
  | "name"
  | "durationMinutes"
  | "priceKind"
  | "priceMin"
  | "priceMax"
  | "color"
  | "active"
  | "restricted"
  | "dentistIds";

/** What the form sent, kept as text so it can be shown again after an error. */
export type BookingTypeFormValues = {
  name: string;
  durationMinutes: string;
  /** "FIXED" or "RANGE" */
  priceKind: string;
  /** The price (fixed) or the lowest price (range) */
  priceMin: string;
  /** Range only: the highest price, empty for "from …" */
  priceMax: string;
  color: string;
  active: string;
  /** "some" = only the ticked dentists; anything else = any dentist */
  restricted: string;
  dentistIds: string[];
};

export type BookingTypeInput = {
  name: string;
  durationMinutes: number;
  priceKind: "FIXED" | "RANGE";
  priceMin: number;
  /** null for a fixed price, or a range with no upper limit */
  priceMax: number | null;
  color: string;
  active: boolean;
  restricted: boolean;
  /** Empty when not restricted */
  dentistIds: string[];
};

export function readBookingTypeForm(formData: FormData): BookingTypeFormValues {
  const get = (k: string) => String(formData.get(k) ?? "");
  return {
    name: get("name"),
    durationMinutes: get("durationMinutes"),
    priceKind: get("priceKind"),
    priceMin: get("priceMin"),
    priceMax: get("priceMax"),
    color: get("color"),
    // A checkbox sends "on" when ticked and nothing when not.
    active: formData.get("active") === "on" ? "on" : "",
    restricted: get("restricted") === "some" ? "some" : "any",
    dentistIds: formData.getAll("dentistId").map(String),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function validateBookingType(
  values: BookingTypeFormValues,
): { ok: true; data: BookingTypeInput } | { ok: false; errors: Partial<Record<BookingTypeField, BookingTypeFieldError>> } {
  const errors: Partial<Record<BookingTypeField, BookingTypeFieldError>> = {};

  // Collapse repeated spaces, so "Root  canal" and "Root canal" are the same name.
  const name = values.name.trim().replace(/\s+/g, " ");
  if (!name) errors.name = "required";
  else if (name.length > 100) errors.name = "tooLong";

  const duration = /^\d{1,3}$/.test(values.durationMinutes) ? Number(values.durationMinutes) : NaN;
  if (!values.durationMinutes) errors.durationMinutes = "required";
  else if (!isDurationChoice(duration)) errors.durationMinutes = "invalidChoice";

  // Price: fixed (one amount) or a range (from, and an optional "to").
  const priceKind = values.priceKind;
  if (priceKind !== "FIXED" && priceKind !== "RANGE") errors.priceKind = priceKind ? "invalidChoice" : "required";

  let priceMin = 0;
  if (!values.priceMin.trim()) errors.priceMin = "required";
  else {
    const parsed = parseKyat(values.priceMin);
    if (parsed.ok) priceMin = parsed.value;
    else errors.priceMin = parsed.error;
  }

  let priceMax: number | null = null;
  if (priceKind === "RANGE" && values.priceMax.trim()) {
    const parsed = parseKyat(values.priceMax);
    if (!parsed.ok) errors.priceMax = parsed.error;
    else if (!errors.priceMin && parsed.value <= priceMin) errors.priceMax = "priceMaxNotAbove";
    else priceMax = parsed.value;
  }

  if (!values.color) errors.color = "required";
  else if (!isBookingTypeColor(values.color)) errors.color = "invalidChoice";

  const restricted = values.restricted === "some";
  const dentistIds = restricted ? [...new Set(values.dentistIds)] : [];
  if (restricted && dentistIds.length === 0) errors.dentistIds = "chooseDentist";
  else if (dentistIds.some((id) => !UUID.test(id))) errors.dentistIds = "invalidChoice";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name,
      durationMinutes: duration,
      priceKind: priceKind as "FIXED" | "RANGE",
      priceMin,
      priceMax,
      color: values.color,
      active: values.active === "on",
      restricted,
      dentistIds,
    },
  };
}
