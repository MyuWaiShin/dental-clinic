// Staff accounts (admin only). The accounts and passwords live in Neon Auth,
// not in our own tables, so these call Neon Auth's admin features, as the
// signed-in admin: Neon Auth itself refuses them for anyone else.
//
// Accounts are never removed (that would break the history of who did what):
// someone who leaves is "deactivated" and can be reactivated.
import "server-only";
import { auth } from "@/lib/auth/server";
import { parseRole, type StaffRole } from "@/lib/auth/staff";

export type StaffAccount = {
  id: string;
  name: string;
  email: string;
  /** null = no access yet (no admin / receptionist role) */
  role: StaffRole | null;
  active: boolean;
  createdAt: Date;
};

type RawUser = {
  id: string;
  name: string;
  email: string;
  role?: string | null;
  banned?: boolean | null;
  createdAt: string | Date;
};

/** What went wrong, as a short code the screen translates. */
export type AccountError = "emailTaken" | "notFound" | "saveFailed";

type Result<T = void> = { ok: true; value: T } | { ok: false; error: AccountError };

function toAccount(u: RawUser): StaffAccount {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    role: parseRole(u.role),
    active: !u.banned,
    createdAt: new Date(u.createdAt),
  };
}

type Reply = { data: unknown; error: { code?: string; message?: string; status?: number } | null };

function failed(what: string, reply: Reply): { ok: false; error: AccountError } {
  const code = reply.error?.code ?? "";
  if (code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" || code === "USER_ALREADY_EXISTS") {
    return { ok: false, error: "emailTaken" };
  }
  if (code === "USER_NOT_FOUND") return { ok: false, error: "notFound" };
  console.error(`Staff account: ${what} failed:`, reply.error);
  return { ok: false, error: "saveFailed" };
}

// The admin calls, typed loosely: we only rely on the fields used here.
const admin = auth.admin as unknown as Record<string, (args: object) => Promise<Reply>>;

/** Every account, oldest first (a small clinic: well under 100). */
export async function listStaffAccounts(): Promise<StaffAccount[]> {
  const reply = await admin.listUsers({ query: { limit: 200, sortBy: "createdAt", sortDirection: "asc" } });
  if (reply.error) throw new Error(`Could not list staff accounts: ${reply.error.message}`);
  return ((reply.data as { users: RawUser[] }).users ?? []).map(toAccount);
}

export async function getStaffAccount(id: string): Promise<StaffAccount | null> {
  if (!/^[\w-]{1,100}$/.test(id)) return null;
  const reply = await admin.listUsers({
    query: { filterField: "id", filterValue: id, filterOperator: "eq", limit: 1 },
  });
  if (reply.error) throw new Error(`Could not load the staff account: ${reply.error.message}`);
  const user = (reply.data as { users: RawUser[] }).users?.[0];
  return user && user.id === id ? toAccount(user) : null;
}

export async function createStaffAccount(input: {
  name: string;
  email: string;
  password: string;
  role: StaffRole;
}): Promise<Result<string>> {
  const reply = await admin.createUser(input);
  if (reply.error) return failed("create", reply);
  return { ok: true, value: (reply.data as { user: RawUser }).user.id };
}

/** Signs the person out everywhere, so a change applies straight away. */
async function signOutEverywhere(userId: string): Promise<Result> {
  const reply = await admin.revokeUserSessions({ userId });
  return reply.error ? failed("sign out", reply) : { ok: true, value: undefined };
}

export async function setStaffName(userId: string, name: string): Promise<Result> {
  const reply = await admin.updateUser({ userId, data: { name } });
  return reply.error ? failed("rename", reply) : { ok: true, value: undefined };
}

export async function setStaffRole(userId: string, role: StaffRole): Promise<Result> {
  const reply = await admin.setRole({ userId, role });
  if (reply.error) return failed("set role", reply);
  return signOutEverywhere(userId);
}

export async function setStaffPassword(userId: string, newPassword: string): Promise<Result> {
  const reply = await admin.setUserPassword({ userId, newPassword });
  if (reply.error) return failed("set password", reply);
  return signOutEverywhere(userId);
}

/** Deactivating also signs them out at once (checked on a test branch). */
export async function deactivateStaff(userId: string): Promise<Result> {
  const reply = await admin.banUser({ userId, banReason: "Deactivated by the clinic admin" });
  if (reply.error) return failed("deactivate", reply);
  return signOutEverywhere(userId);
}

export async function reactivateStaff(userId: string): Promise<Result> {
  const reply = await admin.unbanUser({ userId });
  return reply.error ? failed("reactivate", reply) : { ok: true, value: undefined };
}
