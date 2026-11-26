// Checks the staff account forms. Problems are short codes; the screen
// translates them. Tested in validation.test.ts.
import type { StaffRole } from "@/lib/auth/staff";

export const MIN_PASSWORD = 10;
const MAX_PASSWORD = 128;
const MAX_NAME = 100;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type StaffField = "name" | "email" | "password" | "confirm" | "role";
export type StaffFieldError =
  | "required"
  | "tooLong"
  | "emailInvalid"
  | "emailTaken"
  | "passwordShort"
  | "passwordLong"
  | "passwordMismatch"
  | "invalidChoice";
export type StaffErrors = Partial<Record<StaffField, StaffFieldError>>;
export type NewStaffValues = { name: string; email: string; role: string };

/**
 * Only these two roles give access. Neon Auth would accept any word as a
 * role, so the app must never pass on anything else.
 */
export function readRole(value: unknown): StaffRole | null {
  return value === "admin" || value === "receptionist" ? value : null;
}

export function checkName(raw: string): { name: string; error?: StaffFieldError } {
  const name = raw.trim().replace(/\s+/g, " ");
  if (!name) return { name, error: "required" };
  if (name.length > MAX_NAME) return { name, error: "tooLong" };
  return { name };
}

/** The password and the same password typed again. */
export function checkPassword(password: string, confirm: string): StaffErrors {
  if (!password) return { password: "required" };
  if (password.length < MIN_PASSWORD) return { password: "passwordShort" };
  if (password.length > MAX_PASSWORD) return { password: "passwordLong" };
  if (password !== confirm) return { confirm: "passwordMismatch" };
  return {};
}

export function validateNewStaff(input: {
  name: string;
  email: string;
  password: string;
  confirm: string;
  role: string;
}):
  | { ok: true; data: { name: string; email: string; password: string; role: StaffRole } }
  | { ok: false; errors: StaffErrors } {
  const errors: StaffErrors = {};
  const { name, error: nameError } = checkName(input.name);
  if (nameError) errors.name = nameError;

  const email = input.email.trim().toLowerCase();
  if (!email) errors.email = "required";
  else if (email.length > 254 || !EMAIL.test(email)) errors.email = "emailInvalid";

  Object.assign(errors, checkPassword(input.password, input.confirm));

  const role = readRole(input.role);
  if (!role) errors.role = input.role ? "invalidChoice" : "required";

  if (Object.keys(errors).length > 0 || !role) return { ok: false, errors };
  return { ok: true, data: { name, email, password: input.password, role } };
}
