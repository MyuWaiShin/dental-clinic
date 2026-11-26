// Reading and saving the clinic's logo (one row in clinic_logo).
import "server-only";
import { prisma } from "@/lib/prisma";

// If the logo table isn't in the database yet (its migration not applied),
// the app shows no logo instead of failing, and says so once, not on every page.
let warnedMissingTable = false;
function couldNotRead(err: unknown) {
  if ((err as { code?: string }).code === "P2021") {
    if (!warnedMissingTable) {
      warnedMissingTable = true;
      console.warn("The clinic_logo table is missing: apply migration 20261123120000_clinic_logo. Showing no logo until then.");
    }
    return;
  }
  console.error("Could not read the clinic logo:", err);
}

/** Is there a logo, and which version (for the browser's cache)? Doesn't load the picture itself. */
export async function getLogoVersion(): Promise<string | null> {
  try {
    const row = await prisma.clinicLogo.findFirst({
      where: { id: 1, data: { not: null } },
      select: { updatedAt: true },
    });
    return row ? String(row.updatedAt.getTime()) : null;
  } catch (err) {
    couldNotRead(err);
    return null;
  }
}

/** The picture itself, for the /clinic-logo address. */
export async function getLogo(): Promise<{ data: Uint8Array; contentType: string } | null> {
  try {
    const row = await prisma.clinicLogo.findUnique({ where: { id: 1 }, select: { data: true, contentType: true } });
    return row?.data && row.contentType ? { data: row.data, contentType: row.contentType } : null;
  } catch (err) {
    couldNotRead(err);
    return null;
  }
}
