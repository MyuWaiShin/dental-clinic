// The bar at the top of every signed-in page: the menu (with the current
// section highlighted), the language switch, who is signed in, and sign out.
import { getTranslations } from "next-intl/server";
import { signOutAction } from "@/app/auth/actions";
import { Button } from "@/components/ui/button";
import { NavLinks } from "@/components/nav-links";
import { LanguageSwitch } from "@/components/language-switch";
import type { Staff } from "@/lib/auth/staff";

export async function StaffHeader({ staff }: { staff: Staff }) {
  const t = await getTranslations("nav");
  const tRoles = await getTranslations("roles");

  return (
    <header className="flex flex-wrap items-center gap-4 border-b px-4 py-3 print:hidden">
      <NavLinks
        label={t("menu")}
        items={[
          { href: "/", label: t("home") },
          { href: "/calendar", label: t("calendar") },
          { href: "/patients", label: t("patients") },
          { href: "/dentists", label: t("dentists") },
          { href: "/booking-types", label: t("bookingTypes") },
          ...(staff.role === "admin" ? [{ href: "/admin", label: t("admin") }] : []),
        ]}
      />
      <div className="ml-auto flex flex-wrap items-center gap-3 text-sm">
        <LanguageSwitch />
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
