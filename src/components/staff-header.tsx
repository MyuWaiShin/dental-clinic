// The bar at the top of every signed-in page: who is signed in, links, sign out.
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { signOutAction } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import type { Staff } from "@/lib/auth/staff";

export async function StaffHeader({ staff }: { staff: Staff }) {
  const t = await getTranslations("nav");
  const tRoles = await getTranslations("roles");

  return (
    <header className="flex flex-wrap items-center gap-4 border-b px-4 py-3">
      <nav className="flex items-center gap-4 font-medium">
        <Link href="/">{t("home")}</Link>
        <Link href="/patients">{t("patients")}</Link>
        <Link href="/dentists">{t("dentists")}</Link>
        <Link href="/booking-types">{t("bookingTypes")}</Link>
        {staff.role === "admin" && <Link href="/admin">{t("admin")}</Link>}
      </nav>
      <div className="ml-auto flex items-center gap-3 text-sm">
        <span className="text-muted-foreground">
          {t("signedInAs", { name: staff.name, role: tRoles(staff.role) })}
        </span>
        <form action={signOutAction}>
          <Button type="submit" variant="outline" size="sm">
            {t("signOut")}
          </Button>
        </form>
      </div>
    </header>
  );
}
