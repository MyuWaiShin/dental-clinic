// Checks the dentist, weekly-shift and leave forms. Runs on the server before
// anything is saved. Problems are short codes; the screen translates them.
import { addDays, parseDayMonthYear, todayInClinic } from "@/lib/dates";
import { isDentistColor } from "./colors";
import { timeChoices } from "./schedule";

export type DentistFieldError =
  | "required"
  | "tooLong"
  | "invalidChoice"
  | "dateFormat"
  | "dateInvalid"
  | "nameTaken"
  | "chooseDay"
  | "endBeforeStart"
  | "endDateBeforeStart"
  | "rangeTooLong"
  | "dateTooFar"
  | "dateInPast"
  | "timesOneDay";

type Errors<F extends string> = Partial<Record<F, DentistFieldError>>;
type Result<T, F extends string> = { ok: true; data: T } | { ok: false; errors: Errors<F> };

const VALID_TIMES = new Set(timeChoices());

/** Reads a time chosen from the list (sent as minutes, e.g. "540"). */
function readTime(raw: string): number | null {
  if (!/^\d{1,4}$/.test(raw)) return null;
  const n = Number(raw);
  return VALID_TIMES.has(n) ? n : null;
}

// ---- Dentist ----

export type DentistField = "name" | "color" | "active";
export type DentistInput = { name: string; color: string; active: boolean };

export function readDentistForm(formData: FormData): Record<DentistField, string> {
  return {
    name: String(formData.get("name") ?? ""),
    color: String(formData.get("color") ?? ""),
    // A checkbox sends "on" when ticked and nothing when not.
    active: formData.get("active") === "on" ? "on" : "",
  };
}

export function validateDentist(values: Record<DentistField, string>): Result<DentistInput, DentistField> {
  const errors: Errors<DentistField> = {};
  // Collapse repeated spaces, so "Dr.  Aye" and "Dr. Aye" are the same name.
  const name = values.name.trim().replace(/\s+/g, " ");
  if (!name) errors.name = "required";
  else if (name.length > 100) errors.name = "tooLong";
  if (!values.color) errors.color = "required";
  else if (!isDentistColor(values.color)) errors.color = "invalidChoice";
  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { name, color: values.color, active: values.active === "on" } };
}

// ---- Weekly shifts ----

export type ShiftField = "weekdays" | "startMinute" | "endMinute";
export type ShiftInput = { weekdays: number[]; startMinute: number; endMinute: number };

export function validateShifts(formData: FormData): Result<ShiftInput, ShiftField> {
  const errors: Errors<ShiftField> = {};
  const raw = formData.getAll("weekday").map(String);
  const weekdays = [...new Set(raw)].map(Number);
  if (weekdays.length === 0) errors.weekdays = "chooseDay";
  else if (weekdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7)) errors.weekdays = "invalidChoice";

  const start = readTime(String(formData.get("startMinute") ?? ""));
  const end = readTime(String(formData.get("endMinute") ?? ""));
  if (start === null) errors.startMinute = formData.get("startMinute") ? "invalidChoice" : "required";
  if (end === null) errors.endMinute = formData.get("endMinute") ? "invalidChoice" : "required";
  if (start !== null && end !== null && end <= start) errors.endMinute = "endBeforeStart";

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, data: { weekdays: weekdays.sort(), startMinute: start!, endMinute: end! } };
}

// ---- Leave and extra shifts ----

export type ExceptionField = "kind" | "startDate" | "endDate" | "startMinute" | "endMinute" | "note";
export type ExceptionInput = {
  kind: "LEAVE" | "EXTRA_SHIFT";
  startDate: Date;
  endDate: Date;
  startMinute: number | null;
  endMinute: number | null;
  note: string | null;
};

/** How far ahead leave can be entered (catches typing the wrong year). */
const MAX_DAYS_AHEAD = 731;
const MAX_LENGTH_DAYS = 366;

export function readExceptionForm(formData: FormData): Record<ExceptionField | "wholeDay", string> {
  const get = (k: string) => String(formData.get(k) ?? "");
  return {
    kind: get("kind"),
    startDate: get("startDate"),
    endDate: get("endDate"),
    wholeDay: formData.get("wholeDay") === "on" ? "on" : "",
    startMinute: get("startMinute"),
    endMinute: get("endMinute"),
    note: get("note"),
  };
}

export function validateException(
  values: Record<ExceptionField | "wholeDay", string>,
  today: Date = todayInClinic(),
): Result<ExceptionInput, ExceptionField> {
  const errors: Errors<ExceptionField> = {};
  const kind = values.kind;
  if (kind !== "LEAVE" && kind !== "EXTRA_SHIFT") errors.kind = kind ? "invalidChoice" : "required";

  const readDate = (field: "startDate" | "endDate"): Date | null => {
    const text = values[field].trim();
    if (!text) return null;
    const parsed = parseDayMonthYear(text);
    if (!parsed.ok) {
      errors[field] = parsed.error;
      return null;
    }
    return parsed.date;
  };

  const startDate = readDate("startDate");
  if (!startDate && !errors.startDate) errors.startDate = "required";
  // An extra shift is always one day. Leave may span several days;
  // an empty "last day" means a single day.
  let endDate = kind === "EXTRA_SHIFT" ? startDate : (readDate("endDate") ?? startDate);
  if (errors.endDate) endDate = null;

  if (startDate && endDate) {
    if (endDate < startDate) errors.endDate = "endDateBeforeStart";
    else if ((endDate.getTime() - startDate.getTime()) / 86_400_000 > MAX_LENGTH_DAYS) errors.endDate = "rangeTooLong";
    else if (endDate < today) errors[kind === "EXTRA_SHIFT" ? "startDate" : "endDate"] = "dateInPast";
    else if (startDate > addDays(today, MAX_DAYS_AHEAD)) errors.startDate = "dateTooFar";
  }

  // Times: always for an extra shift; for leave only when not the whole day.
  const needsTimes = kind === "EXTRA_SHIFT" || (kind === "LEAVE" && values.wholeDay !== "on");
  let startMinute: number | null = null;
  let endMinute: number | null = null;
  if (needsTimes) {
    startMinute = readTime(values.startMinute);
    endMinute = readTime(values.endMinute);
    if (startMinute === null) errors.startMinute = values.startMinute ? "invalidChoice" : "required";
    if (endMinute === null) errors.endMinute = values.endMinute ? "invalidChoice" : "required";
    if (startMinute !== null && endMinute !== null && endMinute <= startMinute) errors.endMinute = "endBeforeStart";
    // Times are for one day only.
    if (kind === "LEAVE" && startDate && endDate && endDate > startDate && !errors.endDate) {
      errors.endDate = "timesOneDay";
    }
  }

  const note = values.note.trim();
  if (note.length > 200) errors.note = "tooLong";

  if (Object.keys(errors).length) return { ok: false, errors };
  return {
    ok: true,
    data: {
      kind: kind as ExceptionInput["kind"],
      startDate: startDate!,
      endDate: endDate!,
      startMinute,
      endMinute,
      note: note || null,
    },
  };
}
