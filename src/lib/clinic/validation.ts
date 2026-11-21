// Checks the Clinic details form. Problems are short codes; the screen
// translates them. Tested in validation.test.ts.

export type ClinicField = "name" | "address" | "phone" | "openingHours" | "receiptFooter";
export type ClinicFieldError = "required" | "tooLong" | "phoneInvalid";
export type ClinicValues = Record<ClinicField, string>;
export type ClinicInput = {
  name: string;
  address: string | null;
  phone: string | null;
  openingHours: string | null;
  receiptFooter: string | null;
};

const MAX: Record<ClinicField, number> = { name: 100, address: 300, phone: 60, openingHours: 200, receiptFooter: 200 };

export function readClinicForm(formData: FormData): ClinicValues {
  const get = (k: string) => String(formData.get(k) ?? "");
  return {
    name: get("name"),
    address: get("address"),
    phone: get("phone"),
    openingHours: get("openingHours"),
    receiptFooter: get("receiptFooter"),
  };
}

/**
 * Name is required; the rest are optional. The phone can be any clinic
 * number, landlines included, so only digits, spaces and + - ( ) / , are
 * allowed (e.g. "01 234 567, 09 123 456 789").
 */
export function validateClinic(
  values: ClinicValues,
): { ok: true; data: ClinicInput } | { ok: false; errors: Partial<Record<ClinicField, ClinicFieldError>> } {
  const errors: Partial<Record<ClinicField, ClinicFieldError>> = {};
  const tidy = (v: string) => v.trim().replace(/[ \t]+/g, " ");
  const name = tidy(values.name);
  const address = values.address.trim();
  const phone = tidy(values.phone);
  const openingHours = tidy(values.openingHours);
  const receiptFooter = tidy(values.receiptFooter);

  if (!name) errors.name = "required";
  for (const [field, v] of [
    ["name", name],
    ["address", address],
    ["phone", phone],
    ["openingHours", openingHours],
    ["receiptFooter", receiptFooter],
  ] as const) {
    if (v.length > MAX[field]) errors[field] = "tooLong";
  }
  if (phone && !errors.phone && !/^[0-9+\-\s(),/]+$/.test(phone)) errors.phone = "phoneInvalid";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      name,
      address: address || null,
      phone: phone || null,
      openingHours: openingHours || null,
      receiptFooter: receiptFooter || null,
    },
  };
}
