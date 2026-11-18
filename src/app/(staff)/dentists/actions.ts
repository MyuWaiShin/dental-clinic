"use server";
// Server actions for dentists, their weekly shifts, and leave / extra shifts.
// Every action: 1) checks the login and role, 2) checks the input, 3) saves
// the change and its audit-log row together in one transaction.
//
// Who may do what:
// - Dentists and weekly hours: admin only.
// - Leave and extra shifts: any staff (the front desk is usually the first
//   to hear "Dr. A is ill today").

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { getStaff, requireAdmin } from "@/lib/auth/staff";
import { dentistAppointmentsBetween } from "@/lib/appointments/queries";
import { formatCalendarDate, todayInClinic } from "@/lib/dates";
import { formatInterval } from "@/lib/dentists/format";
import { prisma } from "@/lib/prisma";
import { diff, snapshot, writeAudit } from "@/lib/audit";
import { PG_OVERLAP, PG_UNIQUE, pgErrorCode } from "@/lib/db-errors";
import {
  readDentistForm,
  readExceptionForm,
  readShiftForm,
  validateDentist,
  validateException,
  validateShifts,
} from "@/lib/dentists/validation";
import type {
  DentistFormState,
  ExceptionFormState,
  ShiftFormState,
} from "@/lib/dentists/form-state";

class ChangedElsewhere extends Error {}
class Missing extends Error {}
class Overlap extends Error {
  constructor(public days: number[]) {
    super("overlap");
  }
}

/** Is there another dentist (not deleted) with this name? Ignores case. */
async function nameTaken(name: string, exceptId?: string) {
  const other = await prisma.dentist.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      archivedAt: null,
      id: exceptId ? { not: exceptId } : undefined,
    },
    select: { id: true },
  });
  return other !== null;
}

function refresh(dentistId?: string) {
  revalidatePath("/dentists");
  if (dentistId) revalidatePath(`/dentists/${dentistId}`);
}

// --------------------------------------------------------------- dentists ----

export async function createDentistAction(
  _prev: DentistFormState,
  formData: FormData,
): Promise<DentistFormState> {
  const staff = await requireAdmin();
  const values = readDentistForm(formData);
  const result = validateDentist(values);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;

  if (await nameTaken(data.name)) return { values, errors: { name: "nameTaken" } };

  let id: string;
  try {
    id = await prisma.$transaction(async (tx) => {
      const dentist = await tx.dentist.create({
        data: { ...data, createdById: staff.id, updatedById: staff.id },
      });
      await writeAudit(tx, staff, "CREATE", "dentists", dentist.id, snapshot(data));
      return dentist.id;
    });
  } catch (err) {
    // Two people adding the same name at the same moment: the database says no.
    if (pgErrorCode(err) === PG_UNIQUE) return { values, errors: { name: "nameTaken" } };
    console.error("Creating dentist failed:", err);
    return { values, formError: "saveFailed" };
  }

  refresh();
  redirect(`/dentists/${id}`);
}

export async function updateDentistAction(
  dentistId: string,
  _prev: DentistFormState,
  formData: FormData,
): Promise<DentistFormState> {
  const staff = await requireAdmin();
  const values = readDentistForm(formData);

  const current = await prisma.dentist.findUnique({ where: { id: dentistId } });
  if (!current) return { values, formError: "notFound" };
  if (current.archivedAt) return { values, formError: "isDeleted" };
  // Stop instead of overwriting a change someone else saved meanwhile.
  if (String(formData.get("version") ?? "") !== current.updatedAt.toISOString()) {
    return { values, formError: "changedElsewhere" };
  }

  const result = validateDentist(values);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;

  const changes = diff(current, data);
  if (Object.keys(changes).length === 0) redirect(`/dentists/${dentistId}`);

  // Made inactive while still booked? Say how many, and continue only once confirmed.
  if (current.active && !data.active && formData.get("inactiveOk") !== "on") {
    const upcoming = await dentistAppointmentsBetween(dentistId, todayInClinic());
    if (upcoming.length > 0) return { values, upcomingCount: upcoming.length };
  }
  if (changes.name && (await nameTaken(data.name, dentistId))) {
    return { values, errors: { name: "nameTaken" } };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.dentist.updateMany({
        where: { id: dentistId, updatedAt: current.updatedAt, archivedAt: null },
        data: { ...data, updatedById: staff.id },
      });
      if (count !== 1) throw new ChangedElsewhere();
      await writeAudit(tx, staff, "UPDATE", "dentists", dentistId, changes);
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return { values, formError: "changedElsewhere" };
    if (pgErrorCode(err) === PG_UNIQUE) return { values, errors: { name: "nameTaken" } };
    console.error("Updating dentist failed:", err);
    return { values, formError: "saveFailed" };
  }

  refresh(dentistId);
  redirect(`/dentists/${dentistId}`);
}

/** Removes the dentist from every screen. The record stays; the admin can restore it. */
export async function deleteDentistAction(dentistId: string): Promise<void> {
  const staff = await requireAdmin();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.dentist.updateMany({
      where: { id: dentistId, archivedAt: null },
      data: { archivedAt: new Date(), archivedById: staff.id, updatedById: staff.id },
    });
    if (count === 1) await writeAudit(tx, staff, "ARCHIVE", "dentists", dentistId);
  });
  refresh();
  redirect("/dentists");
}

export async function restoreDentistAction(dentistId: string): Promise<void> {
  const staff = await requireAdmin();
  const dentist = await prisma.dentist.findUnique({ where: { id: dentistId } });
  if (!dentist?.archivedAt) redirect("/admin/deleted-dentists");
  // Someone else may have been added with the same name since.
  if (await nameTaken(dentist.name, dentistId)) {
    redirect("/admin/deleted-dentists?error=nameTaken");
  }
  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.dentist.updateMany({
        where: { id: dentistId, archivedAt: { not: null } },
        data: { archivedAt: null, archivedById: null, updatedById: staff.id },
      });
      if (count === 1) await writeAudit(tx, staff, "RESTORE", "dentists", dentistId);
    });
  } catch (err) {
    if (pgErrorCode(err) === PG_UNIQUE) redirect("/admin/deleted-dentists?error=nameTaken");
    throw err;
  }
  refresh(dentistId);
  revalidatePath("/admin/deleted-dentists");
}

// ---------------------------------------------------------- weekly shifts ----

/** Adds the same hours on one or more weekdays (e.g. Mon, Wed, Fri 09:00-17:00). */
export async function addShiftsAction(
  dentistId: string,
  prev: ShiftFormState,
  formData: FormData,
): Promise<ShiftFormState> {
  const staff = await requireAdmin();
  const values = readShiftForm(formData);
  const keep = { values, savedCount: prev.savedCount };
  const result = validateShifts(values);
  if (!result.ok) return { ...keep, errors: result.errors };
  const { weekdays, startMinute, endMinute, validFrom, validUntil } = result.data;

  try {
    await prisma.$transaction(async (tx) => {
      const dentist = await tx.dentist.findUnique({ where: { id: dentistId } });
      if (!dentist || dentist.archivedAt) throw new Missing();

      // Overlaps with hours already set for the same period? Name the days,
      // so it's easy to fix. (The database checks this too.)
      const clashes = await tx.dentistShift.findMany({
        where: {
          dentistId,
          archivedAt: null,
          weekday: { in: weekdays },
          startMinute: { lt: endMinute },
          endMinute: { gt: startMinute },
          // the two periods share at least one day
          ...(validUntil ? { validFrom: { lte: validUntil } } : {}),
          OR: [{ validUntil: null }, { validUntil: { gte: validFrom } }],
        },
        select: { weekday: true },
      });
      if (clashes.length) throw new Overlap([...new Set(clashes.map((c) => c.weekday))].sort());

      for (const weekday of weekdays) {
        const shift = await tx.dentistShift.create({
          data: { dentistId, weekday, startMinute, endMinute, validFrom, validUntil, createdById: staff.id },
        });
        await writeAudit(tx, staff, "CREATE", "dentist_shifts", shift.id, {
          dentistId,
          ...snapshot({ weekday, startMinute, endMinute, validFrom, validUntil }),
        });
      }
    });
  } catch (err) {
    if (err instanceof Overlap) return { ...keep, overlapDays: err.days };
    if (err instanceof Missing) return { ...keep, formError: "notFound" };
    // Someone else added overlapping hours at the same moment.
    if (pgErrorCode(err) === PG_OVERLAP) return { ...keep, overlapDays: weekdays };
    console.error("Adding shifts failed:", err);
    return { ...keep, formError: "saveFailed" };
  }

  refresh(dentistId);
  return { savedCount: (prev.savedCount ?? 0) + 1 };
}

export async function removeShiftAction(dentistId: string, shiftId: string): Promise<void> {
  const staff = await requireAdmin();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.dentistShift.updateMany({
      where: { id: shiftId, dentistId, archivedAt: null },
      data: { archivedAt: new Date(), archivedById: staff.id },
    });
    if (count === 1) await writeAudit(tx, staff, "ARCHIVE", "dentist_shifts", shiftId, { dentistId });
  });
  refresh(dentistId);
}

// ------------------------------------------------ leave and extra shifts ----

export async function addExceptionAction(
  dentistId: string,
  prev: ExceptionFormState,
  formData: FormData,
): Promise<ExceptionFormState> {
  const staff = await getStaff();
  const values = readExceptionForm(formData);
  const keep = { values, savedCount: prev.savedCount };
  const result = validateException(values);
  if (!result.ok) return { ...keep, errors: result.errors };
  const data = result.data;

  // Leave over existing appointments? List them, and continue only once
  // "add the leave anyway" is ticked. (They are not moved automatically.)
  if (data.kind === "LEAVE") {
    const covered = (await dentistAppointmentsBetween(dentistId, data.startDate, data.endDate)).filter(
      (a) => data.startMinute === null || (a.start < data.endMinute! && data.startMinute < a.end),
    );
    if (covered.length > 0 && formData.get("conflictsOk") !== "on") {
      return {
        ...keep,
        conflicts: covered.map((a) => ({
          id: a.id,
          date: formatCalendarDate(a.date),
          time: formatInterval(a.start, a.end),
          patient: a.patient.fullName,
        })),
      };
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      const dentist = await tx.dentist.findUnique({ where: { id: dentistId } });
      if (!dentist || dentist.archivedAt) throw new Missing();
      const row = await tx.dentistException.create({
        data: { dentistId, ...data, createdById: staff.id },
      });
      await writeAudit(tx, staff, "CREATE", "dentist_exceptions", row.id, {
        dentistId,
        ...snapshot(data),
      });
    });
  } catch (err) {
    if (err instanceof Missing) return { ...keep, formError: "notFound" };
    if (pgErrorCode(err) === PG_OVERLAP) return { ...keep, formError: "overlapsExtra" };
    console.error("Adding leave / extra shift failed:", err);
    return { ...keep, formError: "saveFailed" };
  }

  refresh(dentistId);
  return { savedCount: (prev.savedCount ?? 0) + 1 };
}

export async function removeExceptionAction(dentistId: string, exceptionId: string): Promise<void> {
  const staff = await getStaff();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.dentistException.updateMany({
      where: { id: exceptionId, dentistId, archivedAt: null },
      data: { archivedAt: new Date(), archivedById: staff.id },
    });
    if (count === 1) {
      await writeAudit(tx, staff, "ARCHIVE", "dentist_exceptions", exceptionId, { dentistId });
    }
  });
  refresh(dentistId);
}
