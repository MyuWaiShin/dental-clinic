// The audit log: who changed what, and when.
// Always write it in the SAME transaction as the change itself, so a change
// can never be saved without its audit row (or the other way round).
import "server-only";
import type { Prisma } from "@/generated/prisma/client";
import type { AuditAction } from "@/generated/prisma/enums";
import type { Staff } from "@/lib/auth/staff";

type Tx = Prisma.TransactionClient;
type Plain = string | number | boolean | null;

/** Turns values into plain JSON (dates become ISO text). */
function plain(value: unknown): Plain {
  if (value === undefined || value === null) return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  return String(value);
}

/** Lists the fields that changed: { field: [before, after] }. */
export function diff<T extends Record<string, unknown>>(
  before: T,
  after: Partial<T>,
): Record<string, [Plain, Plain]> {
  const changes: Record<string, [Plain, Plain]> = {};
  for (const key of Object.keys(after)) {
    const a = plain(before[key]);
    const b = plain(after[key]);
    if (a !== b) changes[key] = [a, b];
  }
  return changes;
}

export function snapshot(values: Record<string, unknown>): Record<string, Plain> {
  return Object.fromEntries(Object.entries(values).map(([k, v]) => [k, plain(v)]));
}

export async function writeAudit(
  tx: Tx,
  staff: Staff,
  action: AuditAction,
  entity: string,
  entityId: string,
  changes?: Record<string, unknown>,
) {
  await tx.auditLog.create({
    data: {
      actorId: staff.id,
      actorName: staff.name,
      action,
      entity,
      entityId,
      changes: (changes ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });
}
