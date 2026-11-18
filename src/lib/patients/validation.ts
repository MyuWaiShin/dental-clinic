// Checks the patient form. Runs on the server before anything is saved.
// Each problem is a short code (e.g. "phoneInvalid"); the screen turns the
// code into a translated message, so no English text lives here.
import { z } from "zod";
import { Gender } from "@/generated/prisma/enums";
import { normalizeMyanmarPhone } from "@/lib/phone";
import { ageInYears, parseDayMonthYear, todayInClinic } from "@/lib/dates";

export const PATIENT_FIELDS = [
  "fullName",
  "dateOfBirth",
  "gender",
  "phone",
  "address",
  "emergencyContactName",
  "emergencyContactPhone",
  "notes",
] as const;

export type PatientField = (typeof PATIENT_FIELDS)[number];

export type FieldError =
  | "required"
  | "tooLong"
  | "phoneInvalid"
  | "dateFormat"
  | "dateInvalid"
  | "dateInFuture"
  | "dateTooOld"
  | "invalidChoice";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, "tooLong")
    .transform((s) => (s === "" ? null : s));

const requiredText = (max: number) =>
  z.string().trim().min(1, "required").max(max, "tooLong");

const myanmarPhone = z
  .string()
  .trim()
  .min(1, "required")
  .transform((value, ctx) => {
    const phone = normalizeMyanmarPhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "phoneInvalid" });
      return z.NEVER;
    }
    return phone;
  });

const optionalMyanmarPhone = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === "") return null;
    const phone = normalizeMyanmarPhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "phoneInvalid" });
      return z.NEVER;
    }
    return phone;
  });

const dateOfBirth = z
  .string()
  .trim()
  .transform((value, ctx) => {
    if (value === "") return null;
    const parsed = parseDayMonthYear(value);
    if (!parsed.ok) {
      ctx.addIssue({ code: "custom", message: parsed.error });
      return z.NEVER;
    }
    const today = todayInClinic();
    if (parsed.date > today) {
      ctx.addIssue({ code: "custom", message: "dateInFuture" });
      return z.NEVER;
    }
    if (ageInYears(parsed.date, today) > 130) {
      ctx.addIssue({ code: "custom", message: "dateTooOld" });
      return z.NEVER;
    }
    return parsed.date;
  });

const gender = z
  .string()
  .transform((value, ctx) => {
    if (value === "") return null;
    if (!(Object.values(Gender) as string[]).includes(value)) {
      ctx.addIssue({ code: "custom", message: "invalidChoice" });
      return z.NEVER;
    }
    return value as Gender;
  });

const patientSchema = z.object({
  fullName: requiredText(200),
  dateOfBirth,
  gender,
  phone: myanmarPhone,
  address: optionalText(500),
  emergencyContactName: optionalText(200),
  emergencyContactPhone: optionalMyanmarPhone,
  notes: optionalText(2000),
});

export type PatientInput = z.output<typeof patientSchema>;

/** Reads the form fields as text (missing fields become ""). */
export function readPatientForm(formData: FormData): Record<PatientField, string> {
  return Object.fromEntries(
    PATIENT_FIELDS.map((f) => [f, String(formData.get(f) ?? "")]),
  ) as Record<PatientField, string>;
}

export function validatePatient(
  values: Record<PatientField, string>,
):
  | { ok: true; data: PatientInput }
  | { ok: false; errors: Partial<Record<PatientField, FieldError>> } {
  const result = patientSchema.safeParse(values);
  if (result.success) return { ok: true, data: result.data };

  const errors: Partial<Record<PatientField, FieldError>> = {};
  for (const issue of result.error.issues) {
    const field = issue.path[0] as PatientField;
    if (!errors[field]) errors[field] = issue.message as FieldError;
  }
  return { ok: false, errors };
}

// ---- Medical alerts ----

export type AlertField = "kind" | "details";

// ---- Several medical alerts at once (on the New patient form) ----

export type AlertRow = { kind: string; details: string };
export type AlertRowErrors = Record<number, Partial<Record<AlertField, FieldError>>>;

/** The alert rows sent by the form, in order (alertKind[i] goes with alertDetails[i]). */
export function readAlertRows(formData: FormData): AlertRow[] {
  const kinds = formData.getAll("alertKind").map(String);
  const details = formData.getAll("alertDetails").map(String);
  return Array.from({ length: Math.max(kinds.length, details.length) }, (_, i) => ({
    kind: kinds[i] ?? "",
    details: details[i] ?? "",
  }));
}

/**
 * Checks each row. A row left completely empty is skipped (an unused row);
 * a half-filled row (type without details, or details without type) is an error.
 */
export function validateAlertRows(
  rows: AlertRow[],
): { ok: true; data: { kind: string; details: string }[] } | { ok: false; errors: AlertRowErrors } {
  const errors: AlertRowErrors = {};
  const data: { kind: string; details: string }[] = [];
  rows.slice(0, 20).forEach((row, i) => {
    const kind = row.kind;
    const details = row.details.trim();
    if (!kind && !details) return;
    const e: Partial<Record<AlertField, FieldError>> = {};
    if (!["ALLERGY", "CONDITION", "MEDICATION", "OTHER"].includes(kind)) e.kind = kind ? "invalidChoice" : "required";
    if (!details) e.details = "required";
    else if (details.length > 500) e.details = "tooLong";
    if (Object.keys(e).length) errors[i] = e;
    else data.push({ kind, details });
  });
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, data };
}
