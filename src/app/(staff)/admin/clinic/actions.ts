"use server";
// Saving the clinic's details (admin only), with the change in the history.

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth/staff";
import { prisma } from "@/lib/prisma";
import { diff, writeAudit } from "@/lib/audit";
import { checkLogo, MAX_LOGO_BYTES, type LogoError } from "@/lib/clinic/logo";
import { readClinicForm, validateClinic, type ClinicField, type ClinicFieldError, type ClinicValues } from "@/lib/clinic/validation";

export type ClinicFormState = {
  values?: ClinicValues;
  errors?: Partial<Record<ClinicField, ClinicFieldError>>;
  formError?: "saveFailed" | "changedElsewhere";
};

class ChangedElsewhere extends Error {}

export async function updateClinicAction(_prev: ClinicFormState, formData: FormData): Promise<ClinicFormState> {
  const staff = await requireAdmin();
  const values = readClinicForm(formData);
  const result = validateClinic(values);
  if (!result.ok) return { values, errors: result.errors };
  const data = result.data;

  const current = await prisma.clinicSettings.findUnique({ where: { id: 1 } });
  // Stop instead of overwriting a change someone else saved meanwhile.
  if (current && String(formData.get("version") ?? "") !== current.updatedAt.toISOString()) {
    return { values, formError: "changedElsewhere" };
  }
  const changes = current ? diff(current, data) : data;
  if (current && Object.keys(changes).length === 0) redirect("/admin/clinic");

  try {
    await prisma.$transaction(async (tx) => {
      if (current) {
        const { count } = await tx.clinicSettings.updateMany({
          where: { id: 1, updatedAt: current.updatedAt },
          data: { ...data, updatedById: staff.id },
        });
        if (count !== 1) throw new ChangedElsewhere();
      } else {
        await tx.clinicSettings.create({ data: { id: 1, ...data, updatedById: staff.id } });
      }
      await writeAudit(tx, staff, "UPDATE", "clinic_settings", "1", changes);
    });
  } catch (err) {
    if (err instanceof ChangedElsewhere) return { values, formError: "changedElsewhere" };
    console.error("Saving clinic details failed:", err);
    return { values, formError: "saveFailed" };
  }

  revalidatePath("/admin/clinic");
  redirect("/admin/clinic?saved=1");
}

// ---- The logo ----

export type LogoFormState = { error?: LogoError | "saveFailed"; saved?: boolean };

/** Upload a new logo (replaces the old one), recorded in the history. */
export async function uploadLogoAction(_prev: LogoFormState, formData: FormData): Promise<LogoFormState> {
  const staff = await requireAdmin();
  const file = formData.get("logo");
  if (!(file instanceof File) || file.size === 0) return { error: "logoMissing" };
  if (file.size > MAX_LOGO_BYTES) return { error: "logoTooBig" };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const check = checkLogo(bytes);
  if (!check.ok) return { error: check.error };
  try {
    await prisma.$transaction(async (tx) => {
      await tx.clinicLogo.upsert({
        where: { id: 1 },
        update: { data: bytes, contentType: check.type, updatedById: staff.id },
        create: { id: 1, data: bytes, contentType: check.type, updatedById: staff.id },
      });
      await writeAudit(tx, staff, "UPDATE", "clinic_settings", "1", { logo: "changed" });
    });
  } catch (err) {
    console.error("Saving the logo failed:", err);
    return { error: "saveFailed" };
  }
  revalidatePath("/", "layout");
  return { saved: true };
}

export async function removeLogoAction(): Promise<void> {
  const staff = await requireAdmin();
  await prisma.$transaction(async (tx) => {
    const { count } = await tx.clinicLogo.updateMany({
      where: { id: 1, data: { not: null } },
      data: { data: null, contentType: null, updatedById: staff.id },
    });
    if (count === 1) await writeAudit(tx, staff, "UPDATE", "clinic_settings", "1", { logo: "removed" });
  });
  revalidatePath("/", "layout");
  redirect("/admin/clinic");
}
