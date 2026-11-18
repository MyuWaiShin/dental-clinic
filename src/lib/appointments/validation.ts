// Checks the booking form. Runs on the server before anything is saved.
// Problems are short codes; the screen translates them.
// (Whether the dentist is free, working and allowed is checked separately,
// with the database, in the save action.)
import { addDays, parseDayMonthYear, todayInClinic } from "@/lib/dates";
import { timeChoices } from "@/lib/dentists/schedule";

export type AppointmentFieldError =
  | "required"
  | "tooLong"
  | "invalidChoice"
  | "dateFormat"
  | "dateInvalid"
  | "dateInPast"
  | "dateTooFar";

export type AppointmentField = "patientId" | "bookingTypeId" | "date" | "startMinute" | "dentistId" | "notes";

export type AppointmentFormValues = {
  /** "existing" = pick a registered patient; "new" = register one on the same form */
  patientMode: string;
  patientId: string;
  bookingTypeId: string;
  /** DD/MM/YYYY */
  date: string;
  /** Minutes after midnight, e.g. "540" for 09:00 */
  startMinute: string;
  dentistId: string;
  /** "on" = book even though it's outside the dentist's working hours */
  outsideOk: string;
  notes: string;
};

export type AppointmentInput = {
  patientId: string;
  bookingTypeId: string;
  date: Date;
  startMinute: number;
  dentistId: string;
  outsideOk: boolean;
  notes: string | null;
};

export function readAppointmentForm(formData: FormData): AppointmentFormValues {
  const get = (k: string) => String(formData.get(k) ?? "");
  return {
    patientMode: get("patientMode") === "new" ? "new" : "existing",
    patientId: get("patientId"),
    bookingTypeId: get("bookingTypeId"),
    date: get("date"),
    startMinute: get("startMinute"),
    dentistId: get("dentistId"),
    outsideOk: formData.get("outsideOk") === "on" ? "on" : "",
    notes: get("notes"),
  };
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Start times offered: every 15 minutes, 06:00 to 21:45. */
export const START_CHOICES = timeChoices().slice(0, -1);

/** How far ahead bookings can be made (catches typing the wrong year). */
const MAX_DAYS_AHEAD = 731;

export function validateAppointment(
  values: AppointmentFormValues,
  today: Date = todayInClinic(),
  /** A new patient is being registered on the same form: there's no patient id yet. */
  { newPatient = false }: { newPatient?: boolean } = {},
): { ok: true; data: AppointmentInput } | { ok: false; errors: Partial<Record<AppointmentField, AppointmentFieldError>> } {
  const errors: Partial<Record<AppointmentField, AppointmentFieldError>> = {};
  const id = (field: "patientId" | "bookingTypeId" | "dentistId") => {
    const v = values[field];
    if (!v) errors[field] = "required";
    else if (!UUID.test(v)) errors[field] = "invalidChoice";
  };
  if (!newPatient) id("patientId");
  id("bookingTypeId");
  id("dentistId");

  let date: Date | null = null;
  if (!values.date.trim()) errors.date = "required";
  else {
    const parsed = parseDayMonthYear(values.date);
    if (!parsed.ok) errors.date = parsed.error;
    else if (parsed.date < today) errors.date = "dateInPast";
    else if (parsed.date > addDays(today, MAX_DAYS_AHEAD)) errors.date = "dateTooFar";
    else date = parsed.date;
  }

  const start = /^\d{1,4}$/.test(values.startMinute) ? Number(values.startMinute) : NaN;
  if (!values.startMinute) errors.startMinute = "required";
  else if (!START_CHOICES.includes(start)) errors.startMinute = "invalidChoice";

  const notes = values.notes.trim();
  if (notes.length > 500) errors.notes = "tooLong";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      patientId: values.patientId,
      bookingTypeId: values.bookingTypeId,
      date: date!,
      startMinute: start,
      dentistId: values.dentistId,
      outsideOk: values.outsideOk === "on",
      notes: notes || null,
    },
  };
}
