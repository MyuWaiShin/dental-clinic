"use server";
// Server actions for booking appointments. Any staff member can book.
// Every action checks the login first. The save checks everything again on
// the server (the form's dentist list is only a help), and the database
// itself refuses double bookings as a last line of defence.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaff, type Staff } from "@/lib/auth/staff";
import { prisma } from "@/lib/prisma";
import { diff, snapshot, writeAudit } from "@/lib/audit";
import { PG_OVERLAP, pgErrorCode, pgErrorMentions } from "@/lib/db-errors";
import { clinicDateAndMinute, clinicMoment, formatCalendarDate, parseDayMonthYear, todayInClinic } from "@/lib/dates";
import { MINUTES_PER_DAY } from "@/lib/dentists/schedule";
import { findDuplicates, searchPatients } from "@/lib/patients/queries";
import { readAlertRows, readPatientForm, validateAlertRows, validatePatient } from "@/lib/patients/validation";
import { createPatientRecord } from "@/lib/patients/create";
import { findNextSlots, getPatientForBooking, rankDentistsFor } from "@/lib/appointments/queries";
import { readAppointmentForm, START_CHOICES, validateAppointment } from "@/lib/appointments/validation";
import type { BookingFormError, BookingFormState, PatientChoice } from "@/lib/appointments/form-state";
import type { RankedDentist } from "@/lib/appointments/availability";
import { canCancel, canChange, canEdit, type Status } from "@/lib/appointments/status";
import { calendarDayHref } from "@/lib/appointments/links";
import { readFrom, withFrom } from "@/lib/back";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toChoice(p: NonNullable<Awaited<ReturnType<typeof getPatientForBooking>>>): PatientChoice {
  return { id: p.id, fullName: p.fullName, patientNumber: p.patientNumber, phone: p.phone, alerts: p.medicalAlerts };
}

/** Patient list for the booking form: everyone A–Z, or matches for name / phone / number (at most 50). */
export async function findPatientsAction(query: string): Promise<PatientChoice[]> {
  await getStaff();
  const q = String(query ?? "").slice(0, 100).trim();
  // Nothing typed: the patient list A–Z (first 50), so a patient can be picked without typing.
  const rows = await searchPatients(q, { sort: "name" });
  return rows.map((p) => ({
    id: p.id,
    fullName: p.fullName,
    patientNumber: p.patientNumber,
    phone: p.phone,
    alerts: [],
  }));
}

/** One patient with their medical alerts, after they are picked on the form. */
export async function patientForBookingAction(id: string): Promise<PatientChoice | null> {
  await getStaff();
  const p = await getPatientForBooking(String(id ?? ""));
  return p ? toChoice(p) : null;
}

/**
 * The dentist list for the form: every active dentist with whether they can
 * take this appointment (available / outside hours / busy / not allowed).
 * Returns null when the inputs aren't complete or valid yet.
 */
export async function dentistOptionsAction(input: {
  date: string;
  startMinute: string;
  bookingTypeId: string;
  patientId: string;
  /** When rescheduling: this appointment doesn't count as "busy" */
  exceptAppointmentId?: string;
}): Promise<RankedDentist[] | null> {
  await getStaff();
  const parsed = parseDayMonthYear(String(input.date ?? ""));
  const start = Number(input.startMinute);
  const typeId = String(input.bookingTypeId ?? "");
  if (!parsed.ok || !START_CHOICES.includes(start) || !UUID.test(typeId)) return null;
  const type = await prisma.bookingType.findFirst({
    where: { id: typeId, archivedAt: null, active: true },
    select: { durationMinutes: true },
  });
  if (!type) return null;
  const patientId = UUID.test(String(input.patientId ?? "")) ? input.patientId : null;
  return rankDentistsFor({
    date: parsed.date,
    start,
    end: start + type.durationMinutes,
    bookingTypeId: typeId,
    patientId,
    exceptAppointmentId: UUID.test(String(input.exceptAppointmentId ?? "")) ? input.exceptAppointmentId : undefined,
  });
}

export async function createAppointmentAction(
  _prev: BookingFormState,
  formData: FormData,
): Promise<BookingFormState> {
  const staff = await getStaff();
  const values = readAppointmentForm(formData);
  const isNew = values.patientMode === "new";

  // "New patient": the patient's details and alerts come with the booking.
  const patientValues = isNew ? readPatientForm(formData) : undefined;
  const alerts = isNew ? readAlertRows(formData) : undefined;
  // Everything typed goes back to the form on any problem, so nothing is lost.
  const keep: BookingFormState = { values, newPatient: patientValues, alerts };

  const result = validateAppointment(values, undefined, { newPatient: isNew });
  const patientResult = patientValues ? validatePatient(patientValues) : null;
  const alertResult = alerts ? validateAlertRows(alerts) : null;
  if (!result.ok || (patientResult && !patientResult.ok) || (alertResult && !alertResult.ok)) {
    return {
      ...keep,
      errors: result.ok ? undefined : result.errors,
      patientErrors: patientResult && !patientResult.ok ? patientResult.errors : undefined,
      alertErrors: alertResult && !alertResult.ok ? alertResult.errors : undefined,
    };
  }
  const data = result.data;
  const newPatient = patientResult?.ok ? patientResult.data : null;
  const newAlerts = alertResult?.ok ? alertResult.data : [];

  // A new patient who may already be registered: check before continuing.
  if (newPatient) {
    const duplicates = await findDuplicates(newPatient);
    const ack = new Set(String(formData.get("acknowledgedDuplicates") ?? "").split(",").filter(Boolean));
    if (duplicates.some((d) => !ack.has(d.id))) return { ...keep, duplicates };
  }

  const [patient, type, dentist] = await Promise.all([
    newPatient ? null : prisma.patient.findFirst({ where: { id: data.patientId, archivedAt: null }, select: { id: true } }),
    prisma.bookingType.findFirst({
      where: { id: data.bookingTypeId, archivedAt: null, active: true },
      select: { id: true, name: true, durationMinutes: true, priceKind: true, priceMin: true, priceMax: true },
    }),
    prisma.dentist.findFirst({ where: { id: data.dentistId, archivedAt: null, active: true }, select: { id: true } }),
  ]);
  if (!newPatient && !patient) return { ...keep, formError: "patientNotFound" };
  if (!type) return { ...keep, formError: "typeNotAvailable" };
  if (!dentist) return { ...keep, formError: "dentistNotAvailable" };

  const start = data.startMinute;
  const end = start + type.durationMinutes;
  if (end > MINUTES_PER_DAY) return { ...keep, formError: "endsAfterMidnight" };

  // The same checks the form showed, done again here with fresh data.
  const ranked = await rankDentistsFor({
    date: data.date,
    start,
    end,
    bookingTypeId: type.id,
    patientId: patient?.id ?? null,
  });
  const status = ranked.find((r) => r.id === dentist.id)?.status;
  if (status === "notAllowed") return { ...keep, formError: "notAllowed" };
  if (status === "busy") return { ...keep, formError: "dentistBusy" };
  if (status === "outsideHours" && !data.outsideOk) return { ...keep, needsOutsideOk: true };

  const startsAt = clinicMoment(data.date, start);
  const endsAt = clinicMoment(data.date, end);
  try {
    // One transaction: a new patient, their alerts and the appointment are
    // saved together, or (if anything is refused) none of them.
    await prisma.$transaction(async (tx) => {
      const patientId = newPatient ? await createPatientRecord(tx, staff, newPatient, newAlerts) : patient!.id;
      const row = await tx.appointment.create({
        data: {
          patientId,
          dentistId: dentist.id,
          bookingTypeId: type.id,
          startsAt,
          endsAt,
          durationMinutes: type.durationMinutes,
          priceKind: type.priceKind,
          priceMin: type.priceMin,
          priceMax: type.priceMax,
          outsideHours: status === "outsideHours",
          notes: data.notes,
          createdById: staff.id,
          updatedById: staff.id,
        },
      });
      await writeAudit(tx, staff, "CREATE", "appointments", row.id, {
        patientId,
        dentistId: dentist.id,
        bookingType: type.name,
        ...snapshot({ startsAt, endsAt, outsideHours: status === "outsideHours", notes: data.notes }),
      });
    });
  } catch (err) {
    // Someone else booked the same time a moment ago: the database said no.
    if (pgErrorCode(err) === PG_OVERLAP) {
      return { ...keep, formError: pgErrorMentions(err, "appointments_patient_no_overlap") ? "patientBusy" : "dentistBusy" };
    }
    console.error("Booking failed:", err);
    return { ...keep, formError: "saveFailed" };
  }

  revalidatePath("/calendar");
  if (newPatient) revalidatePath("/patients");
  redirect(calendarDayHref(data.date, todayInClinic()));
}

// ------------------------------------------------- status, cancel, edit ----

class ChangedElsewhere extends Error {}

/**
 * Moves an appointment one step (e.g. Booked → Arrived), or undoes a step.
 * Saved only if the appointment is still in the status shown on screen and
 * nobody changed it meanwhile. Returns a problem code, or null when saved.
 * Shared by the appointment page and the Today screen.
 */
async function applyStatusChange(id: string, from: Status, to: Status, version: string): Promise<string | null> {
  const staff = await getStaff();
  const current = await prisma.appointment.findUnique({
    where: { id },
    select: { status: true, startsAt: true, updatedAt: true },
  });
  if (!current) return "notAllowed";
  const { date } = clinicDateAndMinute(current.startsAt);
  if (current.status !== from || String(version ?? "") !== current.updatedAt.toISOString()) return "changedElsewhere";
  if (!canChange(from, to, date, todayInClinic())) return "notAllowed";

  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.appointment.updateMany({
        where: { id, status: from, updatedAt: current.updatedAt },
        data: { status: to, updatedById: staff.id },
      });
      if (count !== 1) throw new ChangedElsewhere();
      await writeAudit(tx, staff, "UPDATE", "appointments", id, { status: [from, to] });
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return "changedElsewhere";
    // Undoing a no-show when the time has been booked by someone else since.
    if (pgErrorCode(err) === PG_OVERLAP) return "slotTaken";
    console.error("Changing status failed:", err);
    return "saveFailed";
  }
  revalidatePath("/calendar");
  revalidatePath("/");
  return null;
}

/**
 * On the appointment page: change the status, then show the appointment
 * again (still knowing it was opened from the Today screen, if it was).
 */
export async function changeStatusAction(
  id: string,
  from: Status,
  to: Status,
  version: string,
  back: string = "",
): Promise<void> {
  const error = await applyStatusChange(id, from, to, version);
  const page = withFrom(`/calendar/appointments/${id}`, readFrom(back));
  redirect(error ? `${page}${page.includes("?") ? "&" : "?"}error=${error}` : page);
}

/** On the Today screen: change the status, then stay on the Today screen. */
export async function todayStatusAction(id: string, from: Status, to: Status, version: string): Promise<void> {
  const error = await applyStatusChange(id, from, to, version);
  redirect(error ? `/?error=${error}` : "/");
}

export type CancelState = {
  error?: "reasonRequired" | "reasonTooLong" | "notAllowed" | "changedElsewhere" | "saveFailed";
  reason?: string;
};

/** Cancels an appointment with a reason. The row is kept (status Cancelled); its time is free again. */
export async function cancelAppointmentAction(
  id: string,
  back: string,
  _prev: CancelState,
  formData: FormData,
): Promise<CancelState> {
  const staff = await getStaff();
  const reason = String(formData.get("reason") ?? "").trim();
  if (!reason) return { error: "reasonRequired", reason };
  if (reason.length > 300) return { error: "reasonTooLong", reason };

  const current = await prisma.appointment.findUnique({
    where: { id },
    select: { status: true, updatedAt: true },
  });
  if (!current) redirect("/calendar");
  if (!canCancel(current.status)) return { error: "notAllowed", reason };
  if (String(formData.get("version") ?? "") !== current.updatedAt.toISOString()) {
    return { error: "changedElsewhere", reason };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.appointment.updateMany({
        where: { id, status: current.status, updatedAt: current.updatedAt },
        data: { status: "CANCELLED", cancelReason: reason, updatedById: staff.id },
      });
      if (count !== 1) throw new ChangedElsewhere();
      await writeAudit(tx, staff, "UPDATE", "appointments", id, {
        status: [current.status, "CANCELLED"],
        cancelReason: reason,
      });
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return { error: "changedElsewhere", reason };
    console.error("Cancelling failed:", err);
    return { error: "saveFailed", reason };
  }
  revalidatePath("/calendar");
  redirect(withFrom(`/calendar/appointments/${id}`, readFrom(back)));
}

type Reschedule = {
  bookingTypeId: string;
  date: Date;
  startMinute: number;
  dentistId: string;
  outsideOk: boolean;
  notes: string | null;
};
type RescheduleResult = { ok: true } | { error: BookingFormError } | { needsOutsideOk: true };

/**
 * The checks and the save for moving or changing a booked appointment, used
 * by both Edit / reschedule and dragging on the calendar, so they always
 * follow the same rules: same checks as booking (the appointment itself
 * doesn't count as "busy"); a new booking type brings its own length and
 * price, the same type keeps the length and price it was booked with.
 */
async function reschedule(staff: Staff, id: string, version: string, data: Reschedule): Promise<RescheduleResult> {
  const current = await prisma.appointment.findUnique({ where: { id } });
  if (!current) return { error: "saveFailed" };
  if (!canEdit(current.status)) return { error: "notEditable" };
  if (version !== current.updatedAt.toISOString()) return { error: "changedElsewhere" };

  const sameTypeChosen = data.bookingTypeId === current.bookingTypeId;
  const [type, dentist] = await Promise.all([
    prisma.bookingType.findFirst({
      // The type it was booked with stays allowed even if made inactive since.
      where: { id: data.bookingTypeId, archivedAt: null, ...(sameTypeChosen ? {} : { active: true }) },
      select: { id: true, name: true, durationMinutes: true, priceKind: true, priceMin: true, priceMax: true },
    }),
    prisma.dentist.findFirst({ where: { id: data.dentistId, archivedAt: null, active: true }, select: { id: true } }),
  ]);
  if (!type) return { error: "typeNotAvailable" };
  if (!dentist) return { error: "dentistNotAvailable" };

  const duration = sameTypeChosen ? current.durationMinutes : type.durationMinutes;
  const start = data.startMinute;
  const end = start + duration;
  if (end > MINUTES_PER_DAY) return { error: "endsAfterMidnight" };

  const ranked = await rankDentistsFor({
    date: data.date,
    start,
    end,
    bookingTypeId: type.id,
    patientId: current.patientId,
    exceptAppointmentId: id,
  });
  const status = ranked.find((r) => r.id === dentist.id)?.status;
  if (status === "notAllowed") return { error: "notAllowed" };
  if (status === "busy") return { error: "dentistBusy" };
  if (status === "outsideHours" && !data.outsideOk) return { needsOutsideOk: true };

  const next = {
    bookingTypeId: type.id,
    dentistId: dentist.id,
    startsAt: clinicMoment(data.date, start),
    endsAt: clinicMoment(data.date, end),
    durationMinutes: duration,
    priceKind: sameTypeChosen ? current.priceKind : type.priceKind,
    priceMin: sameTypeChosen ? current.priceMin : type.priceMin,
    priceMax: sameTypeChosen ? current.priceMax : type.priceMax,
    outsideHours: status === "outsideHours",
    notes: data.notes,
  };
  const changes = diff(current, next);
  if (Object.keys(changes).length === 0) return { ok: true };

  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.appointment.updateMany({
        where: { id, status: "BOOKED", updatedAt: current.updatedAt },
        data: { ...next, updatedById: staff.id },
      });
      if (count !== 1) throw new ChangedElsewhere();
      await writeAudit(tx, staff, "UPDATE", "appointments", id, changes);
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return { error: "changedElsewhere" };
    if (pgErrorCode(err) === PG_OVERLAP) {
      return { error: pgErrorMentions(err, "appointments_patient_no_overlap") ? "patientBusy" : "dentistBusy" };
    }
    console.error("Changing appointment failed:", err);
    return { error: "saveFailed" };
  }
  revalidatePath("/calendar");
  return { ok: true };
}

/** Edit / reschedule form: date, time, dentist, booking type, notes. */
export async function updateAppointmentAction(
  id: string,
  _prev: BookingFormState,
  formData: FormData,
): Promise<BookingFormState> {
  const staff = await getStaff();
  const values = readAppointmentForm(formData);
  const keep: BookingFormState = { values };

  const current = await prisma.appointment.findUnique({ where: { id }, select: { patientId: true } });
  if (!current) redirect("/calendar");
  // The patient can't be changed here (cancel and book again instead).
  const result = validateAppointment({ ...values, patientId: current.patientId });
  if (!result.ok) return { ...keep, errors: result.errors };

  const r = await reschedule(staff, id, String(formData.get("version") ?? ""), result.data);
  if ("error" in r) return { ...keep, formError: r.error };
  if ("needsOutsideOk" in r) return { ...keep, needsOutsideOk: true };
  redirect(`/calendar/appointments/${id}?saved=1`);
}

export type MoveResult = { ok: true } | { error: BookingFormError } | { needsOutsideOk: true };

/**
 * Dragging an appointment on the calendar to another time or dentist (same
 * day). Same checks as Edit / reschedule; the booking type and notes stay.
 * Answers instead of going to another page, so the calendar stays open.
 */
export async function moveAppointmentAction(input: {
  id: string;
  version: string;
  date: string;
  startMinute: number;
  dentistId: string;
  outsideOk: boolean;
}): Promise<MoveResult> {
  const staff = await getStaff();
  const parsed = parseDayMonthYear(String(input.date ?? ""));
  if (!UUID.test(String(input.id)) || !UUID.test(String(input.dentistId)) || !parsed.ok) return { error: "saveFailed" };
  if (!START_CHOICES.includes(Number(input.startMinute))) return { error: "saveFailed" };
  if (parsed.date < todayInClinic()) return { error: "inThePast" };

  const current = await prisma.appointment.findUnique({
    where: { id: input.id },
    select: { bookingTypeId: true, notes: true },
  });
  if (!current) return { error: "saveFailed" };
  return reschedule(staff, input.id, String(input.version ?? ""), {
    bookingTypeId: current.bookingTypeId,
    date: parsed.date,
    startMinute: Number(input.startMinute),
    dentistId: input.dentistId,
    outsideOk: Boolean(input.outsideOk),
    notes: current.notes,
  });
}

/** One found time, as sent to the booking form. */
export type SlotChoice = { date: string; start: number; dentistId: string; dentistName: string; color: string };

/**
 * "Find next available slot" on the booking form: the 5 earliest free times
 * for the chosen booking type, from the date in the form (or today), for
 * any dentist or the one chosen.
 */
export async function findSlotsAction(input: {
  bookingTypeId: string;
  date: string;
  dentistId: string;
  patientId: string;
  exceptAppointmentId?: string;
}): Promise<SlotChoice[]> {
  await getStaff();
  if (!UUID.test(String(input.bookingTypeId ?? ""))) return [];
  const today = todayInClinic();
  const parsed = parseDayMonthYear(String(input.date ?? ""));
  const from = parsed.ok && parsed.date > today ? parsed.date : today;
  const slots = await findNextSlots({
    from,
    bookingTypeId: input.bookingTypeId,
    dentistId: UUID.test(String(input.dentistId ?? "")) ? input.dentistId : undefined,
    patientId: UUID.test(String(input.patientId ?? "")) ? input.patientId : null,
    exceptAppointmentId: UUID.test(String(input.exceptAppointmentId ?? "")) ? input.exceptAppointmentId : undefined,
  });
  return slots.map((s) => ({ ...s, date: formatCalendarDate(s.date) }));
}
