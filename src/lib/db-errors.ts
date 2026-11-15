// Reads the PostgreSQL error code from a failed Prisma call, so we can turn
// "the database refused this" into a clear message for the user.
//   23505 = duplicate (a unique rule was broken)
//   23P01 = overlap (an "exclusion" rule was broken, e.g. overlapping shifts)
//   23514 = a check rule was broken (bad value)
export const PG_UNIQUE = "23505";
export const PG_OVERLAP = "23P01";

export function pgErrorCode(err: unknown): string | undefined {
  const e = err as { meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } } };
  const code = e?.meta?.driverAdapterError?.cause?.originalCode;
  return typeof code === "string" ? code : undefined;
}
