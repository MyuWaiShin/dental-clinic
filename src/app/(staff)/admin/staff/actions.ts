"use server";
// Staff accounts (admin only): add someone, change their name or role, set a
// new password, deactivate or reactivate. Each change is written to the
// history (never the password itself).
//
// The admin can't change their own role or deactivate themselves, so the
// clinic can never be left without an admin by mistake.
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin, type Staff } from "@/lib/auth/staff";
import { prisma } from "@/lib/prisma";
import { writeAudit } from "@/lib/audit";
import type { AuditAction } from "@/generated/prisma/enums";
import {
  createStaffAccount,
  deactivateStaff,
  getStaffAccount,
  reactivateStaff,
  setStaffName,
  setStaffPassword,
  setStaffRole,
  type AccountError,
} from "@/lib/staff/accounts";
import {
  checkName,
  checkPassword,
  readRole,
  validateNewStaff,
  type NewStaffValues,
  type StaffErrors,
} from "@/lib/staff/validation";

export type StaffFormState = {
  values?: NewStaffValues;
  errors?: StaffErrors;
  formError?: AccountError | "notYourself";
  saved?: boolean;
};

const get = (formData: FormData, key: string) => String(formData.get(key) ?? "");

async function audit(staff: Staff, action: AuditAction, userId: string, changes?: Record<string, unknown>) {
  // The account itself is in Neon Auth; the history is in our database.
  try {
    await prisma.$transaction((tx) => writeAudit(tx, staff, action, "staff", userId, changes));
  } catch (err) {
    console.error("Writing the staff history failed:", err);
  }
}

export async function createStaffAction(_prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  const staff = await requireAdmin();
  const values = { name: get(formData, "name"), email: get(formData, "email"), role: get(formData, "role") };
  const result = validateNewStaff({ ...values, password: get(formData, "password"), confirm: get(formData, "confirm") });
  if (!result.ok) return { values, errors: result.errors };

  const created = await createStaffAccount(result.data);
  if (!created.ok) {
    return created.error === "emailTaken"
      ? { values, errors: { email: "emailTaken" } }
      : { values, formError: created.error };
  }
  const { name, email, role } = result.data;
  await audit(staff, "CREATE", created.value, { name, email, role });
  revalidatePath("/admin/staff");
  redirect(`/admin/staff/${created.value}?saved=created`);
}

export async function updateStaffAction(userId: string, _prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  const staff = await requireAdmin();
  const account = await getStaffAccount(userId);
  if (!account) return { formError: "notFound" };

  const { name, error: nameError } = checkName(get(formData, "name"));
  const isSelf = userId === staff.id;
  // Your own role isn't on the form; keep it as it is.
  const role = isSelf ? account.role : readRole(get(formData, "role"));
  const errors: StaffErrors = {};
  if (nameError) errors.name = nameError;
  if (!role) errors.role = "required";
  if (Object.keys(errors).length > 0 || !role) return { errors };

  const changes: Record<string, [unknown, unknown]> = {};
  if (name !== account.name) {
    const r = await setStaffName(userId, name);
    if (!r.ok) return { formError: r.error };
    changes.name = [account.name, name];
  }
  if (role !== account.role) {
    if (isSelf) return { formError: "notYourself" };
    const r = await setStaffRole(userId, role);
    if (!r.ok) return { formError: r.error };
    changes.role = [account.role, role];
  }
  if (Object.keys(changes).length > 0) await audit(staff, "UPDATE", userId, changes);
  revalidatePath("/admin/staff");
  return { saved: Object.keys(changes).length > 0 };
}

export async function setPasswordAction(userId: string, _prev: StaffFormState, formData: FormData): Promise<StaffFormState> {
  const staff = await requireAdmin();
  const errors = checkPassword(get(formData, "password"), get(formData, "confirm"));
  if (Object.keys(errors).length > 0) return { errors };
  if (!(await getStaffAccount(userId))) return { formError: "notFound" };

  const r = await setStaffPassword(userId, get(formData, "password"));
  if (!r.ok) return { formError: r.error };
  await audit(staff, "UPDATE", userId, { password: "changed" });
  return { saved: true };
}

export async function setActiveAction(userId: string, active: boolean): Promise<void> {
  const staff = await requireAdmin();
  const page = `/admin/staff/${userId}`;
  if (userId === staff.id) redirect(`${page}?error=notYourself`);
  const account = await getStaffAccount(userId);
  if (!account) redirect(`${page}?error=notFound`);
  if (account.active !== active) {
    const r = active ? await reactivateStaff(userId) : await deactivateStaff(userId);
    if (!r.ok) redirect(`${page}?error=${r.error}`);
    await audit(staff, active ? "RESTORE" : "ARCHIVE", userId);
  }
  revalidatePath("/admin/staff");
  redirect(`${page}?saved=${active ? "reactivated" : "deactivated"}`);
}
