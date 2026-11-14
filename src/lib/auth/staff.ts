// Who is signed in, and what are they allowed to do?
//
// Every page and every action that touches clinic data must start by calling
// getStaff() or requireAdmin(). These read the login on the server, so they
// can't be fooled by changing something in the browser.
import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "./server";

export type StaffRole = "admin" | "receptionist";

export type Staff = {
  id: string;
  name: string;
  email: string;
  role: StaffRole;
};

// Neon Auth stores roles as text, several separated by commas ("admin,user").
// Only the two roles below give access. Anything else (or no role) gets none,
// so an account is useless until the admin deliberately gives it a role.
export function parseRole(raw: unknown): StaffRole | null {
  if (typeof raw !== "string") return null;
  const roles = raw.split(",").map((r) => r.trim().toLowerCase());
  if (roles.includes("admin")) return "admin";
  if (roles.includes("receptionist")) return "receptionist";
  return null;
}

/** The signed-in staff member. Sends them to sign-in or "no access" otherwise. */
export async function getStaff(): Promise<Staff> {
  // A login only exists on a real visit, so wait for one. (Without this,
  // Next.js tries to prepare the page in advance, when there's no visitor.)
  await connection();

  const { data: session, error } = await auth.getSession();
  if (error) {
    // Couldn't reach Neon Auth: show an error rather than guessing.
    throw new Error(`Could not check the login: ${error.message}`);
  }
  const user = session?.user;
  if (!user) redirect("/auth/sign-in");

  const role = parseRole((user as { role?: unknown }).role);
  if (!role) redirect("/no-access");

  return { id: user.id, name: user.name, email: user.email, role };
}

/** Like getStaff(), but only admins may continue. */
export async function requireAdmin(): Promise<Staff> {
  const staff = await getStaff();
  if (staff.role !== "admin") redirect("/");
  return staff;
}
