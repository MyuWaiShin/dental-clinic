// Checks the booking-type form. Runs on the server before anything is saved.
// Problems are short codes; the screen translates them.
import { isDentistColor } from "@/lib/dentists/colors";
import { parseKyat } from "@/lib/money";
import { isDurationChoice } from "./durations";

export type BookingTypeFieldError =
  | "required"
  | "tooLong"
  | "invalidChoice"
  | "nameTaken"
  | "priceInvalid"
  | "priceTooHigh"
  | "chooseDentist";

export type BookingTypeField = "name" | "durationMinutes" | "price" | "color" | "active" | "restricted" | "dentistIds";

/** What the form sent, kept as text so it can be shown again after an error. */
export type BookingTypeFormValues = {
  name: string;
  durationMinutes: string;
  price: string;
  color: string;
  active: string;
  /** "some" = only the ticked dentists; anything else = any dentist */
  restricted: string;
  dentistIds: string[];
};

export type BookingTypeInput = {
  name: string;
  durationMinutes: number;
  price: number;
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
    price: get("price"),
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

  let price = 0;
  if (!values.price.trim()) errors.price = "required";
  else {
    const parsed = parseKyat(values.price);
    if (parsed.ok) price = parsed.value;
    else errors.price = parsed.error;
  }

  if (!values.color) errors.color = "required";
  else if (!isDentistColor(values.color)) errors.color = "invalidChoice";

  const restricted = values.restricted === "some";
  const dentistIds = restricted ? [...new Set(values.dentistIds)] : [];
  if (restricted && dentistIds.length === 0) errors.dentistIds = "chooseDentist";
  else if (dentistIds.some((id) => !UUID.test(id))) errors.dentistIds = "invalidChoice";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: { name, durationMinutes: duration, price, color: values.color, active: values.active === "on", restricted, dentistIds },
  };
}
