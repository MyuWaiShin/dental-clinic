// Admin-only area. A receptionist who types /admin is sent back home.
import { getTranslations } from "next-intl/server";
import { requireAdmin } from "@/lib/auth/staff";
import { StaffHeader } from "@/components/staff-header";

export default async function AdminPage() {
  const staff = await requireAdmin();
  const t = await getTranslations("admin");

  return (
    <>
      <StaffHeader staff={staff} />
      <main className="flex flex-col gap-2 p-4">
        <h1 className="text-2xl font-semibold">{t("title")}</h1>
        <p className="text-muted-foreground">{t("placeholder")}</p>
      </main>
    </>
  );
}
