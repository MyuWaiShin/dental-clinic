"use server";
// Server actions for booking types. Admin only.
// Every action: 1) checks the login and role, 2) checks the input, 3) saves
// the change and its audit-log row together in one transaction.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { Prisma } from "@/generated/prisma/client";
import { requireAdmin, type Staff } from "@/lib/auth/staff";
import { prisma } from "@/lib/prisma";
import { diff, snapshot, writeAudit } from "@/lib/audit";
import { PG_UNIQUE, pgErrorCode } from "@/lib/db-errors";
import { readBookingTypeForm, validateBookingType, type BookingTypeInput } from "@/lib/booking-types/validation";
import type { BookingTypeFormState } from "@/lib/booking-types/form-state";

class ChangedElsewhere extends Error {}
class UnknownDentist extends Error {}

type Tx = Prisma.TransactionClient;

/** Is there another booking type (not deleted) with this name? Ignores case. */
async function nameTaken(name: string, exceptId?: string) {
  const other = await prisma.bookingType.findFirst({
    where: {
      name: { equals: name, mode: "insensitive" },
      archivedAt: null,
      id: exceptId ? { not: exceptId } : undefined,
    },
    select: { id: true },
  });
  return other !== null;
}

/** The ticked dentists must exist and not be deleted. Returns their names, for the history. */
async function checkDentists(tx: Tx, ids: string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const found = await tx.dentist.findMany({
    where: { id: { in: ids }, archivedAt: null },
    select: { name: true },
    orderBy: { name: "asc" },
  });
  if (found.length !== ids.length) throw new UnknownDentist();
  return found.map((d) => d.name);
}

/**
 * Makes the list of linked dentists match `wanted`: links that are no longer
 * wanted are removed (the row is kept, with archived_at), new ones are added.
 */
async function syncDentists(tx: Tx, staff: Staff, bookingTypeId: string, wanted: string[]) {
  const current = await tx.bookingTypeDentist.findMany({
    where: { bookingTypeId, archivedAt: null },
    select: { id: true, dentistId: true },
  });
  const toRemove = current.filter((c) => !wanted.includes(c.dentistId));
  const toAdd = wanted.filter((id) => !current.some((c) => c.dentistId === id));
  if (toRemove.length) {
    await tx.bookingTypeDentist.updateMany({
      where: { id: { in: toRemove.map((r) => r.id) } },
      data: { archivedAt: new Date(), archivedById: staff.id },
    });
  }
  if (toAdd.length) {
    await tx.bookingTypeDentist.createMany({
      data: toAdd.map((dentistId) => ({ bookingTypeId, dentistId, createdById: staff.id })),
    });
  }
}

/** The fields stored on the booking_types row itself. */
function rowData(data: BookingTypeInput) {
  const { dentistIds: _ignored, ...row } = data;
  void _ignored;
  return row;
}

function refresh(id?: string) {
  revalidatePath("/booking-types");
  if (id) revalidatePath(`/booking-types/${id}/edit`);
}

export async function createBookingTypeAction(
  _prev: BookingTypeFormState,
  formData: FormData,
): Promise<BookingTypeFormState> {
  const staff = await requireAdmin();
  const values = readBookingTypeForm(formData);
  const result = validateBookingType(values);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;

  if (await nameTaken(data.name)) return { values, errors: { name: "nameTaken" } };

  try {
    await prisma.$transaction(async (tx) => {
      const dentistNames = await checkDentists(tx, data.dentistIds);
      const row = await tx.bookingType.create({
        data: { ...rowData(data), createdById: staff.id, updatedById: staff.id },
      });
      await syncDentists(tx, staff, row.id, data.dentistIds);
      await writeAudit(tx, staff, "CREATE", "booking_types", row.id, {
        ...snapshot(rowData(data)),
        dentists: dentistNames.join(", "),
      });
    });
  } catch (err) {
    if (err instanceof UnknownDentist) return { values, errors: { dentistIds: "invalidChoice" } };
    // Two people adding the same name at the same moment: the database says no.
    if (pgErrorCode(err) === PG_UNIQUE) return { values, errors: { name: "nameTaken" } };
    console.error("Creating booking type failed:", err);
    return { values, formError: "saveFailed" };
  }

  refresh();
  redirect("/booking-types");
}

export async function updateBookingTypeAction(
  id: string,
  _prev: BookingTypeFormState,
  formData: FormData,
): Promise<BookingTypeFormState> {
  const staff = await requireAdmin();
  const values = readBookingTypeForm(formData);

  const current = await prisma.bookingType.findUnique({
    where: { id },
    include: { dentists: { where: { archivedAt: null }, select: { dentist: { select: { id: true, name: true } } } } },
  });
  if (!current) return { values, formError: "notFound" };
  if (current.archivedAt) return { values, formError: "isDeleted" };
  // Stop instead of overwriting a change someone else saved meanwhile.
  if (String(formData.get("version") ?? "") !== current.updatedAt.toISOString()) {
    return { values, formError: "changedElsewhere" };
  }

  const result = validateBookingType(values);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;
  if (data.name.toLowerCase() !== current.name.toLowerCase() && (await nameTaken(data.name, id))) {
    return { values, errors: { name: "nameTaken" } };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const newNames = await checkDentists(tx, data.dentistIds);
      const oldNames = current.dentists.map((d) => d.dentist.name).sort();
      const changes: Record<string, unknown> = diff(current, rowData(data));
      if (oldNames.join(", ") !== newNames.join(", ")) changes.dentists = [oldNames.join(", "), newNames.join(", ")];
      if (Object.keys(changes).length === 0) return;

      const { count } = await tx.bookingType.updateMany({
        where: { id, updatedAt: current.updatedAt, archivedAt: null },
        data: { ...rowData(data), updatedById: staff.id },
      });
      if (count !== 1) throw new ChangedElsewhere();
      await syncDentists(tx, staff, id, data.dentistIds);
      await writeAudit(tx, staff, "UPDATE", "booking_types", id, changes);
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return { values, formError: "changedElsewhere" };
    if (err instanceof UnknownDentist) return { values, errors: { dentistIds: "invalidChoice" } };
    if (pgErrorCode(err) === PG_UNIQUE) return { values, errors: { name: "nameTaken" } };
    console.error("Updating booking type failed:", err);
    return { values, formError: "saveFailed" };
  }

  refresh(id);
  redirect("/booking-types");
}

/** Removes the booking type from every screen. The record stays; the admin can restore it. */
export async function deleteBookingTypeAction(id: string): Promise<void> {
  const staff = await requireAdmin();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.bookingType.updateMany({
      where: { id, archivedAt: null },
      data: { archivedAt: new Date(), archivedById: staff.id, updatedById: staff.id },
    });
    if (count === 1) await writeAudit(tx, staff, "ARCHIVE", "booking_types", id);
  });
  refresh();
  redirect("/booking-types");
}

export async function restoreBookingTypeAction(id: string): Promise<void> {
  const staff = await requireAdmin();
  const type = await prisma.bookingType.findUnique({ where: { id } });
  if (!type?.archivedAt) redirect("/admin/deleted-booking-types");
  // Another booking type may have been added with the same name since.
  if (await nameTaken(type.name, id)) redirect("/admin/deleted-booking-types?error=nameTaken");
  try {
    await prisma.$transaction(async (tx) => {
      const { count } = await tx.bookingType.updateMany({
        where: { id, archivedAt: { not: null } },
        data: { archivedAt: null, archivedById: null, updatedById: staff.id },
      });
      if (count === 1) await writeAudit(tx, staff, "RESTORE", "booking_types", id);
    });
  } catch (err) {
    if (pgErrorCode(err) === PG_UNIQUE) redirect("/admin/deleted-booking-types?error=nameTaken");
    throw err;
  }
  refresh(id);
  revalidatePath("/admin/deleted-booking-types");
}
