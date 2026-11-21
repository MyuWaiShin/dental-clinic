// Reads the PostgreSQL error code from a failed Prisma call, so we can turn
// "the database refused this" into a clear message for the user.
//   23505 = duplicate (a unique rule was broken)
//   23P01 = overlap (an "exclusion" rule was broken, e.g. overlapping shifts)
//   23514 = a check rule was broken (bad value)
export const PG_UNIQUE = "23505";
export const PG_OVERLAP = "23P01";
/** A check rule was broken, e.g. "paid more than the invoice total". */
export const PG_CHECK = "23514";

/**
 * The name of the database rule that refused a change, when PostgreSQL gives
 * it (e.g. "appointments_patient_no_overlap"), so the message can say which.
 */
export function pgErrorMentions(err: unknown, ruleName: string): boolean {
  const e = err as { meta?: { driverAdapterError?: { cause?: { originalMessage?: unknown; constraint?: { index?: unknown } } } } };
  const cause = e?.meta?.driverAdapterError?.cause;
  return (
    cause?.constraint?.index === ruleName ||
    (typeof cause?.originalMessage === "string" && cause.originalMessage.includes(ruleName))
  );
}

export function pgErrorCode(err: unknown): string | undefined {
  const e = err as { meta?: { driverAdapterError?: { cause?: { originalCode?: unknown } } } };
  const code = e?.meta?.driverAdapterError?.cause?.originalCode;
  return typeof code === "string" ? code : undefined;
}
