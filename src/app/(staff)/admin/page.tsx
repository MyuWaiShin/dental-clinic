// Admin-only area. A receptionist who types /admin is sent back home.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { buttonVariants } from "@/components/ui/button";
import { requireAdmin } from "@/lib/auth/staff";
import { StaffHeader } from "@/components/staff-header";

// Every staff page checks the login on the server before showing anything,
// so it waits for the server on purpose (no instant navigation).
export const instant = false;

export default async function AdminPage() {
  const staff = await requireAdmin();
  const t = await getTranslations("admin");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-2 p-4">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("placeholder")}</p>
        <Link href="/admin/deleted-patients" className={buttonVariants({ variant: "outline", className: "self-start" })}>
          {t("deletedPatients")}
        </Link>
      </main>
    </>
  );
}
